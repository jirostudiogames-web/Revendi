import { useNavigate, useOutletContext } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { Plus } from 'lucide-react';
import { useWorkspace } from './appStore';
import { PixelSprite } from '../shared/sprites/PixelSprite';
import { money } from '../features/ledger/ledger';
import { financialSections, pageInfo } from './navigation';
import { Metrics, SalesChart } from '../features/ledger/Dashboard';
import Activity from '../features/ledger/Activity';
import Inventory from '../features/ledger/Inventory';
import { StoryAvatarBust } from '../features/progression/StoryAvatar';

export default function WorkspacePage({ page, View }) {
  const { account, rows, data, activeStoryIndex, highestStoryLevel } = useOutletContext();
  const navigate = useNavigate();
  const {
    loadState, retryLedger, profile, profileStatus, retryProfile, storyProgress, chooseStoryLevel,
    useRealLevel, claimWallpaper, setMovement, removeLot, storyStatus, storyPath, loadStory,
  } = useWorkspace(useShallow(state => ({
    loadState: state.loadState, retryLedger: state.retryLedger, profile: state.profile, profileStatus: state.profileStatus,
    retryProfile: state.retryProfile, storyProgress: state.storyProgress,
    chooseStoryLevel: state.chooseStoryLevel, useRealLevel: state.useRealLevel, claimWallpaper: state.claimWallpaper,
    setMovement: state.setMovement, removeLot: state.removeLot,
    storyStatus: state.storyStatus, storyPath: state.storyPath, loadStory: state.loadStory,
  })));
  const isFinancial = financialSections.has(page);
  const showLedgerStatus = isFinancial && page !== 'inventario';
  const isStoryTesting = storyProgress.activeIndex !== null;
  const newMovementButton = (
    <button className="primary" onClick={() => setMovement({ type: 'sale' })}><Plus size={19} /> Nuevo movimiento</button>
  );
  return <>
      {page === 'resumen' && loadState === 'ready' && (
        <section className="mobile-profit" aria-labelledby="mobile-profit-label">
          <PixelSprite name="coins" />
          <div className="mobile-profit-copy">
            <h2 id="mobile-profit-label">{data.profit < 0 ? 'Pérdida histórica' : 'Ganancia histórica'}</h2>
            <strong className={data.profit < 0 ? 'mobile-profit-loss' : undefined}>{money(data.profit)}</strong>
          </div>
        </section>
      )}
      {page !== 'camino' && page !== 'trofeos' && page !== 'laboratorio' && (
        <div className={isFinancial ? 'page-head' : page === 'amigos' ? 'page-head friends-head' : 'page-head gallery-head'}>
          <div><h1>{pageInfo[page][0]}</h1><p>{pageInfo[page][1]}</p></div>
          {page === 'resumen' ? loadState === 'ready' && <>
            <span className="home-wizard-level">Mago nivel {activeStoryIndex + 1}</span>
            <div className="home-wizard-actions">
              {newMovementButton}
              <StoryAvatarBust level={activeStoryIndex + 1} />
            </div>
          </> : <>
            {page !== 'amigos' && <PixelSprite name={page === 'inventario' ? 'crate' : page === 'movimientos' ? 'coins' : 'stall'} />}
            {isFinancial && loadState === 'ready' && newMovementButton}
          </>}
        </div>
      )}
      {showLedgerStatus && loadState === 'loading' && <p role="status">Cargando tus movimientos…</p>}
      {showLedgerStatus && loadState === 'error' && <section className="panel"><p role="alert">No pudimos cargar tu historial.</p><button className="text-button" onClick={retryLedger}>Reintentar</button></section>}
      {loadState === 'ready' && page === 'resumen' && <><Metrics data={data} rows={rows} /><div className="dashboard"><SalesChart rows={rows} /><Activity rows={rows} lots={data.lots} compact onAll={() => navigate('/movimientos')} /></div></>}
      {page === 'inventario' && <Inventory lots={data.lots} status={loadState} onRetry={retryLedger}
        onDelete={removeLot} onAdd={() => setMovement({ type: 'purchase' })} onSell={ref => setMovement({ type: 'sale', ref })} />}
      {loadState === 'ready' && page === 'movimientos' && <Activity rows={rows} lots={data.lots} onEdit={edit => setMovement({ type: edit.type, edit })} />}
      {page === 'galeria' && <View signedIn={!!account} claimedWallpapers={storyProgress.claimedWallpapers} />}
      {page === 'camino' && <>
        {storyStatus === 'error' && <section className="panel"><p role="alert">No pudimos actualizar tu Camino.</p><button type="button" className="text-button" onClick={() => loadStory()}>Reintentar</button></section>}
        {storyStatus === 'loading' ? <p role="status">Cargando tu recorrido…</p> :
        <View path={storyPath} demo={!account} activeIndex={activeStoryIndex} highestLevel={highestStoryLevel}
          claimedWallpapers={storyProgress.claimedWallpapers} isTesting={isStoryTesting}
          onLevelChange={chooseStoryLevel} onUseRealLevel={useRealLevel}
          onOpenTrophies={() => navigate('/trofeos')} onClaimWallpaper={claimWallpaper} />}
      </>}
      {page === 'trofeos' && <View highestLevel={highestStoryLevel} onOpenStory={() => navigate('/camino')} />}
      {page === 'laboratorio' && <View />}
      {page === 'amigos' && <View account={account} profile={profile} profileStatus={profileStatus} onRetry={retryProfile} />}
      {page === 'configuracion' && <View account={account} />}
  </>;
}
