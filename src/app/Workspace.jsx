import { useEffect, useMemo } from 'react';
import { NavLink, Outlet, useMatches } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../features/auth/authStore';
import { useWorkspace } from './appStore';
import { isLot, summarize } from '../features/ledger/ledger';
import { getStoryLevel } from '../features/progression/storyLevels';
import { Brand, SidebarSprite } from '../shared/sprites/PixelSprite';
import SidebarMusicPlayer from '../features/music/SidebarMusicPlayer';
import TopbarQuote from '../features/notifications/TopbarQuote';
import { NotificationCenter } from '../features/notifications/Notifications';
import SectionLoading from '../shared/ui/SectionLoading';
import Movement from '../features/ledger/Movement';
import { LotDetails } from '../features/ledger/Inventory';
import ChestCelebration from '../features/progression/ChestCelebration';
import { entries, financialSections, sectionNames, usePendingSectionName } from './navigation';

export default function Workspace({ account }) {
  const userId = account?.id;
  const pendingName = usePendingSectionName();
  const logout = useAuth(state => state.logout);
  const page = useMatches().at(-1).handle?.page ?? 'resumen';
  const sectionTheme = {
    resumen: 'home', inventario: 'inventory', movimientos: 'activity',
    camino: 'story', trofeos: 'trophy', amigos: 'friends', configuracion: 'settings', galeria: 'gallery',
  }[page];
  const {
    rows, loadState, ledgerRevision, loadLedger, loadChannels, profile, profileRevision, loadProfile, storyProgress,
    storyStatus, profileStatus,
    syncStoryLevel, chestCelebration, dismissChest, claimWallpaper, drawer, setDrawer, movement, setMovement,
    notice, notify, clearNotice, incomingNotification, setIncomingNotification, saveEntries, saveEditedMovement, removeLot, loadStory,
  } = useWorkspace(useShallow(state => ({
    rows: state.rows, loadState: state.loadState, ledgerRevision: state.ledgerRevision, loadLedger: state.loadLedger,
    loadChannels: state.loadChannels,
    storyStatus: state.storyStatus, profileStatus: state.profileStatus,
    profile: state.profile, profileRevision: state.profileRevision, loadProfile: state.loadProfile,
    storyProgress: state.storyProgress, syncStoryLevel: state.syncStoryLevel,
    chestCelebration: state.chestQueue[0], dismissChest: state.dismissChest, claimWallpaper: state.claimWallpaper,
    drawer: state.drawer, setDrawer: state.setDrawer, movement: state.movement, setMovement: state.setMovement,
    notice: state.notice, notify: state.notify, clearNotice: state.clearNotice, incomingNotification: state.incomingNotification,
    setIncomingNotification: state.setIncomingNotification, saveEntries: state.saveEntries, saveEditedMovement: state.saveEditedMovement, removeLot: state.removeLot, loadStory: state.loadStory,
  })));
  useEffect(() => {
    const controller = new AbortController();
    void loadLedger(controller.signal);
    return () => controller.abort();
  }, [ledgerRevision, loadLedger]);
  useEffect(() => {
    const controller = new AbortController();
    void loadChannels(controller.signal);
    return () => controller.abort();
  }, [loadChannels]);
  useEffect(() => {
    const controller = new AbortController();
    void loadProfile(controller.signal);
    return () => controller.abort();
  }, [profileRevision, loadProfile]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(clearNotice, 5000);
    return () => window.clearTimeout(timer);
  }, [notice, clearNotice]);
  useEffect(() => { setDrawer(false); }, [page, setDrawer]);

  const greeting = profile?.wizard_name ? 'Bienvenido, ' + profile.wizard_name : 'Bienvenido a Revendi';
  const data = useMemo(() => summarize(rows), [rows]);
  const editedMovement = movement?.edit;
  const editedLot = editedMovement && isLot(editedMovement) ? data.lots.find(lot => lot.id === editedMovement.id) : null;
  const highestStoryLevel = storyProgress.highestLevel;
  const activeStoryIndex = storyProgress.activeIndex ?? highestStoryLevel - 1;
  useEffect(() => {
    if (!userId && loadState === 'ready') syncStoryLevel(getStoryLevel(rows, data.profit));
  }, [userId, loadState, rows, data.profit, syncStoryLevel]);
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const refresh = () => { if (document.visibilityState === 'visible') void loadStory(controller.signal); };
    void loadStory(controller.signal);
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('focus', refresh);
    };
  }, [userId, loadStory]);

  const viewContext = useMemo(() => ({ account, rows, data, activeStoryIndex, highestStoryLevel }),
    [account, rows, data, activeStoryIndex, highestStoryLevel]);
  const waitingForData = (page !== 'inventario' && financialSections.has(page) && loadState === 'loading')
    || (page === 'camino' && storyStatus === 'loading')
    || (page === 'amigos' && profileStatus === 'loading')
    || (page === 'configuracion' && profileStatus === 'loading');

  return <>
  <div className={page === 'resumen' && loadState === 'ready' ? 'app home-fit' : 'app'}>
    {notice && <aside className="feedback-toast">
      <span role="status">{notice.message}</span>
      <button type="button" className="icon-button" aria-label="Cerrar aviso" onClick={clearNotice}><X size={18} /></button>
    </aside>}
    {drawer && <button className="scrim" aria-label="Cerrar navegación" onClick={() => setDrawer(false)} />}
    <aside className={'sidebar' + (drawer ? ' expanded' : '')}>
      <Brand /><nav aria-label="Navegación principal">{entries.map(([id, label]) =>
        <NavLink key={id} to={'/' + id} onClick={() => setDrawer(false)}><SidebarSprite name={id} />{label}</NavLink>
      )}</nav>
      <div className="sidebar-bottom"><SidebarMusicPlayer /><div className="account"><span className="avatar">{account?.email?.[0].toUpperCase() || 'D'}</span><div style={{ minWidth: 0, overflowWrap: 'anywhere' }}><b>{account ? 'Mi cuenta' : 'Cuenta demo'}</b><small>{account?.email || 'demo@revendi.mx'}</small></div></div>
      <button onClick={async () => { try { await logout(); } catch { notify('No se pudo cerrar sesión. Intenta de nuevo.'); } }}><SidebarSprite name="salir" /> Cerrar sesión</button></div>
    </aside>
    <div className={sectionTheme ? 'workspace ' + sectionTheme + '-workspace' : 'workspace'}
      inert={pendingName || waitingForData ? true : undefined}><header className="topbar">
      <div className="topbar-greeting">
        <button className="icon-button mobile-menu" aria-label={drawer ? 'Cerrar navegación' : 'Abrir navegación'}
          aria-expanded={drawer} onClick={() => setDrawer(!drawer)}><Menu size={22} /></button>
        <div className="wizard-greeting" title={greeting}>
          <span className="wizard-greeting-label">{profile?.wizard_name ? 'Bienvenido' : 'Bienvenido a'}</span>
          <b>{profile?.wizard_name || 'Revendi'}</b>
        </div>
      </div>
      <TopbarQuote userId={userId} onOpen={setIncomingNotification} />
      <div className="topbar-controls">
        <NotificationCenter account={account} incoming={incomingNotification} onIncoming={setIncomingNotification} paused={!!pendingName || waitingForData || !!movement || !!chestCelebration} />
        <span className="badge demo-badge">{account ? 'MXN' : 'Datos demo · MXN'}</span>
      </div>
    </header>
    <main className={sectionTheme ? 'content ' + sectionTheme + '-content' : 'content'}>
      <Outlet context={viewContext} />
    </main></div>
    {editedLot ? <LotDetails key={editedLot.id} lot={editedLot} startEditing onDelete={removeLot}
      onClose={() => setMovement(null)} onSell={ref => setMovement({ type: 'sale', ref })} /> :
      movement && <div className="modal-layer"><Movement key={editedMovement?.id} initial={movement}
        editing={editedMovement} data={data} rows={rows} onClose={() => setMovement(null)}
        onSave={saveEntries} onEdit={saveEditedMovement} /></div>}
    {!pendingName && !waitingForData && !movement && chestCelebration &&
      <ChestCelebration key={chestCelebration.id} celebration={chestCelebration}
        claimedWallpapers={storyProgress.claimedWallpapers} onClaimWallpaper={claimWallpaper} onClose={dismissChest} />}

  </div>
  {(pendingName || waitingForData) && <SectionLoading name={pendingName || sectionNames.get(page)} workspace />}
  </>;
}
