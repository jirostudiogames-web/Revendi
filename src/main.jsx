import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createBrowserRouter, Navigate, NavLink, Outlet, RouterProvider, ScrollRestoration, useLocation, useMatches, useNavigate, useNavigation, useOutletContext } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useAuth, useWorkspace, WorkspaceProvider } from './appStore';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownLeft, ArrowUpRight, Box, ChevronDown, FlaskConical,
  Menu, Plus, ReceiptText, ShoppingBag, Wallet, X,
} from 'lucide-react';
import { isLot, lotCost, money, prettyDate, sum, summarize, today, types } from './ledger';
import './styles.css';
import './arcade.css';
import './inventory.css';
import Settings from './Settings';
import PwaUpdateNotice from './PwaUpdateNotice';
import { activateUpdate } from './pwa';
import ProfileSettings from './ProfileSettings';
import SalesChannelSettings from './SalesChannelSettings';
import DangerZone from './DangerZone';
import TopbarQuote from './TopbarQuote';
import SidebarMusicPlayer from './SidebarMusicPlayer';
import { enableButtonSounds } from './buttonSounds';
import { StoryAvatarBust } from './StoryAvatar';
import { getStoryLevel } from './storyLevels';
import { DailySettings, NotificationCenter } from './Notifications';
import { supabase } from './supabase';
import SectionLoading from './SectionLoading';
import { preloadImage, preloadSectionAssets } from './sectionAssets';
import ChestCelebration from './ChestCelebration';

const sectionViews = {
  galeria: () => import('./Gallery'),
  camino: () => import('./StoryPath'),
  trofeos: () => import('./TrophyRoom'),
  amigos: () => import('./Friends'),
  laboratorio: () => import('./SpriteLab'),
};
const showSpriteLab = import.meta.env.VITE_SPRITE_LAB !== 'false';


const entries = [
  ['resumen', 'Resumen'],
  ['inventario', 'Inventario'],
  ['movimientos', 'Movimientos'],
  ['camino', 'Camino'],
  ['trofeos', 'Trofeos'],
  ['amigos', 'Amigos'],
  ['galeria', 'Galería'],
  ['configuracion', 'Configuración'],
  ...(showSpriteLab ? [['laboratorio', 'Laboratorio']] : []),
];
const sectionNames = new Map(entries);
const financialSections = new Set(['resumen', 'inventario', 'movimientos']);
const movementLabel = row => row.initial_stock ? 'Inventario inicial' : types[row.type];
const icons = { contribution: Wallet, purchase: ShoppingBag, own: Box, sale: ArrowUpRight, expense: ReceiptText, withdrawal: ArrowDownLeft };
const pageInfo = {
  resumen: ['Resumen del negocio', 'Consulta tus ventas, tu caja y lo que tienes en inventario.'],
  inventario: ['Inventario', 'Consulta existencias y costos de cada lote.'],
  movimientos: ['Movimientos', 'Revisa el historial de compras, ventas, gastos y retiros.'],
  amigos: ['Amigos', 'Encuentra a otros magos, compara niveles y comparte tus trofeos.'],
  galeria: ['Galería', 'Fondos en pixel art para tu escritorio o celular.'],
  configuracion: ['Configuración', 'Administra los avisos de Revendi en este dispositivo.'],
};
const newest = rows => [...rows].reverse().sort((a, b) => b.date.localeCompare(a.date));

function SidebarSprite({ name }) {
  if (name === 'laboratorio') return <FlaskConical size={22} className="sidebar-lab-icon" aria-hidden="true" />;
  return <span className={'sidebar-sprite sidebar-sprite-' + name} aria-hidden="true" />;
}

function PixelSprite({ name }) {
  return <span className={'pixel-sprite pixel-' + name} aria-hidden="true" />;
}

function Brand() {
  return <div className="brand"><PixelSprite name="coins" /><div>revendi<small>CONTROL DE REVENTA</small></div></div>;
}

function Login({ onLogin }) {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  return <main className="login"><div className="login-card">
    <Brand />
    <PixelSprite name="stall" />
    <h1>{register ? 'Crea tu cuenta' : 'Inicia sesión'}</h1>
    <p>{supabase ? 'Usa tu correo y contraseña.' : 'Entra con la cuenta de demostración de Revendi.'}</p>
    <form onSubmit={async event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const email = data.get('email').trim().toLowerCase();
      const password = data.get('password');
      setError(''); setMessage('');
      if (!supabase) {
        if (email === 'demo@revendi.mx' && password === 'Revendi123') onLogin();
        else setError('El correo o la contraseña no coinciden con la cuenta demo.');
        return;
      }
      setBusy(true);
      try {
        const result = register
          ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href } })
          : await supabase.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        if (register && !result.data.session) setMessage('Revisa tu bandeja y confirma el correo para entrar a Revendi.');
      } catch (error) {
        setError(error.code === 'email_not_confirmed' ? 'Confirma tu correo antes de entrar.' :
          error.code === 'invalid_credentials' ? 'Revisa tu correo y contraseña.' :
          'No se pudo ' + (register ? 'crear la cuenta' : 'iniciar sesión') + '. ' + error.message);
      } finally { setBusy(false); }
    }}>
      <label>Correo electrónico<input name="email" type="email" autoComplete="username" required /></label>
      <label>Contraseña<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required /></label>
      {error && <p role="alert" className="error">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Un momento…' : register ? 'Registrarme' : 'Iniciar sesión'}</button>
    </form>
    {supabase
      ? <button type="button" className="text-button" disabled={busy} onClick={() => { setRegister(!register); setError(''); setMessage(''); }}>
          {register ? 'Ya tengo cuenta' : 'Crear una cuenta'}
        </button>
      : <div className="demo-help"><b>Cuenta demo</b><br />demo@revendi.mx · Revendi123</div>}
  </div></main>;
}

function Metrics({ data }) {
  const metrics = [
    ['Efectivo en caja', data.cash, 'Saldo disponible del negocio', 'register', 'featured'],
    ['Resultado de reventa', data.profit, 'Ganancia o pérdida histórica', 'heart', 'green'],
    ['Inventario al costo', data.inventory, data.stock + ' piezas disponibles', 'crate', 'purple'],
    ['Retiros personales', data.withdrawn, 'Total retirado para uso personal', 'bills', 'amber'],
    ['Ventas de cosas propias', data.ownSales, 'Ingresos por artículos de casa', 'stall', 'blue own-sales-metric'],
  ];
  return <div className="metrics">{metrics.map(([label, amount, caption, sprite, color]) =>
    <article className={'metric ' + color} key={label}>
      <PixelSprite name={sprite} /><h2>{label}</h2>
      <strong>{money(amount)}</strong><small>{caption}</small>
    </article>
  )}</div>;
}

function SalesChart({ rows }) {
  const [period, setPeriod] = useState(30);
  const days = Array.from({ length: period }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - period + index + 1);
    const key = date.toLocaleDateString('sv-SE');
    return { key, amount: sum(rows.filter(row => row.type === 'sale' && row.date === key)) };
  });
  const groupSize = period === 30 ? 5 : 1;
  const groups = days.filter((_, i) => i % groupSize === 0).map((day, i) => ({
    ...day, amount: sum(days.slice(i * groupSize, (i + 1) * groupSize)),
  }));
  const peak = Math.max(...groups.map(group => group.amount));
  const step = Math.max(1000, Math.ceil(peak / 40000) * 10000);
  return <section className="panel chart-panel">
    <div className="panel-head"><div><h2>Actividad de ventas</h2><p>Ingresos cobrados por ventas</p></div>
      <div className="select-wrap"><select aria-label="Periodo de ventas" value={period} onChange={e => setPeriod(Number(e.target.value))}>
        <option value="30">Últimos 30 días</option><option value="7">Últimos 7 días</option>
      </select><ChevronDown size={14} /></div>
    </div>
    <div className="chart-value">{money(sum(groups))}<small> en el periodo</small></div>
    <div className="chart">
      <div className="axis" aria-hidden="true">{[4, 3, 2, 1, 0].map(i => <span key={i}>${i * step / 100}</span>)}</div>
      <div className="plot">{groups.map(({ key, amount }) =>
        <div className="plot-col" key={key}>
          <div className="bar-space"><div tabIndex={0} className="bar" style={{ height: Math.max(1, amount * 25 / step) + '%' }} aria-label={prettyDate(key) + ': ' + money(amount)}>
            <span>{money(amount)}</span></div></div>
          <small>{key.slice(8)}/{key.slice(5, 7)}</small>
        </div>)}</div>
    </div>
    <p className="chart-foot">{period === 30 ? 'Cada barra agrupa cinco días.' : 'Cada barra representa un día.'}</p>
  </section>;
}

function Activity({ rows, lots, compact, onAll }) {
  const salesChannels = useWorkspace(state => state.salesChannels);
  const [filter, setFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const channelsById = new Map(salesChannels.map(channel => [channel.id, channel.name]));
  const filtered = newest(rows).filter(row => {
    if (filter && (row.initial_stock ? 'initial_stock' : row.type) !== filter) return false;
    if (!channelFilter) return true;
    if (row.type !== 'sale') return false;
    return channelFilter === 'unspecified' ? !row.sales_channel_id : row.sales_channel_id === channelFilter;
  });
  const visible = compact ? filtered.slice(0, 4) : filtered;
  return <section className="panel">
    <div className="panel-head"><div><h2>{compact ? 'Actividad reciente' : 'Historial'}</h2><p>{compact ? 'Últimos movimientos registrados' : filtered.length + ' movimientos'}</p></div>
      {!compact && <div className="sale-history-filters">
        <select aria-label="Filtrar por movimiento" value={filter} onChange={event => {
          setFilter(event.target.value);
          if (event.target.value && event.target.value !== 'sale') setChannelFilter('');
        }}>
          <option value="">Todos los tipos</option><option value="initial_stock">Inventario inicial</option>{Object.entries(types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select aria-label="Filtrar por canal de venta" value={channelFilter} onChange={event => {
          setChannelFilter(event.target.value);
          if (event.target.value) setFilter('sale');
        }}>
          <option value="">Todos los canales</option>
          <option value="unspecified">Sin especificar</option>
          {salesChannels.map(channel => <option value={channel.id} key={channel.id}>{channel.name}{channel.archived ? ' (archivado)' : ''}</option>)}
        </select>
      </div>}
    </div>
    {channelFilter && <p className="chart-foot">Total cobrado en estas ventas <strong>{money(sum(filtered))}</strong></p>}
    <div className="activity">{visible.map(row => {
      const Icon = icons[row.type];
      const name = row.name || lots.find(lot => lot.id === row.ref)?.name;
      const channelName = row.sales_channel_id ? channelsById.get(row.sales_channel_id) ?? 'Canal guardado' : 'Sin especificar';
      const out = !row.initial_stock && ['purchase', 'expense', 'withdrawal'].includes(row.type);
      return <div className="activity-row" key={row.id}>
        <span className={'activity-icon ' + (out ? 'out' : '')}><Icon size={17} /></span>
        <div><b>{name || row.note || movementLabel(row)}</b><small>{movementLabel(row)}{row.qty ? ' · ' + row.qty + ' pzas.' : ''} · {prettyDate(row.date)}{!compact && name && row.note ? ' · ' + row.note : ''}</small>
          {row.type === 'sale' && (!compact || row.sales_channel_id) && <small className="activity-channel">Canal · {channelName}</small>}</div>
        <strong className={out ? '' : 'positive'}>{row.initial_stock ? money(row.amount) : row.amount ? (out ? '−' : '+') + money(row.amount) : '—'}</strong>
      </div>;
    })}{!visible.length && <p className="empty">No hay movimientos para mostrar.</p>}</div>
    {compact && <button className="text-button" onClick={onAll}>Ver movimientos</button>}
  </section>;
}

function LotDetails({ lot, onClose, onSell, onDelete }) {
  const dialog = useRef(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  return <dialog ref={dialog} className="movement inventory-details" aria-labelledby="lot-details-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="panel-head">
      <div><h2 id="lot-details-title">{lot.name}</h2><p>{movementLabel(lot)} · {prettyDate(lot.date)}</p></div>
      <button className="icon-button" aria-label="Cerrar detalles" onClick={onClose} disabled={busy}><X size={21} /></button>
    </div>
    <dl className="inventory-fields">
      <div><dt>Disponibles</dt><dd>{lot.stock} de {lot.qty}</dd></div>
      <div><dt>Costo por pieza</dt><dd>{money(lot.amount / lot.qty)}</dd></div>
      <div><dt>Precio publicado por pieza</dt><dd>{money(lot.price)}</dd></div>
      <div><dt>Valor restante al costo</dt><dd>{money(lot.amount - lot.costSold)}</dd></div>
    </dl>
    {lot.note && <p className="inventory-note">{lot.note}</p>}
    {lot.sold > 0 && <p className="inventory-delete-note">Este lote tiene ventas registradas y no se puede eliminar.</p>}
    {confirming && <p className="inventory-delete-note">Se eliminará el lote y sus gastos asociados del historial. Esta acción es definitiva.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="form-actions">
      {confirming ? <>
        <button className="secondary" disabled={busy} onClick={() => { setConfirming(false); setError(''); }}>Cancelar</button>
        <button className="secondary inventory-delete" disabled={busy} onClick={async () => {
          setBusy(true); setError('');
          try { await onDelete(lot.id); onClose(); }
          catch (cause) { setError(cause.message || 'No pudimos eliminar el lote.'); }
          finally { setBusy(false); }
        }}>{busy ? 'Eliminando…' : 'Confirmar eliminación'}</button>
      </> : <>
        {lot.sold === 0 && <button className="secondary inventory-delete" onClick={() => setConfirming(true)}>Eliminar lote</button>}
        {lot.stock > 0 && <button className="primary" onClick={() => { onClose(); onSell(lot.id); }}>Registrar venta</button>}
      </>}
    </div>
  </dialog>;
}

function Inventory({ lots, onAdd, onSell, onDelete }) {
  const [selected, setSelected] = useState(null);
  const selectedLot = lots.find(lot => lot.id === selected);
  return <section className="panel">
    <div className="panel-head"><div><h2>Lotes registrados</h2><p>{lots.length} {lots.length === 1 ? 'lote' : 'lotes'} en el inventario</p></div><button className="secondary" onClick={onAdd}><Plus size={16} /> Agregar lote</button></div>
    <div className="table-wrap"><table className="inventory-table">
      <thead><tr><th>Producto</th><th className="inventory-stock">Disponibles</th><th className="inventory-extra">Costo por pieza</th><th className="inventory-extra">Precio publicado</th><th className="inventory-extra">Valor restante</th><th className="inventory-extra">Acción</th></tr></thead>
      <tbody>{lots.map(lot => <tr key={lot.id}>
        <td><button className="inventory-name" aria-haspopup="dialog" onClick={() => setSelected(lot.id)}>{lot.name}</button>
          <small className="inventory-extra">{prettyDate(lot.date)} · {movementLabel(lot)}</small></td>
        <td className="inventory-stock"><span className={'badge ' + (!lot.stock ? 'muted' : '')}>{lot.stock} de {lot.qty}</span></td>
        <td className="inventory-extra">{money(lot.amount / lot.qty)}</td>
        <td className="inventory-extra">{money(lot.price)}</td>
        <td className="inventory-extra">{money(lot.amount - lot.costSold)}</td>
        <td className="inventory-extra">{lot.stock > 0 && <button className="text-button" onClick={() => onSell(lot.id)}>Vender</button>}</td>
      </tr>)}</tbody>
    </table></div>
    {!lots.length && <p className="empty">Todavía no tienes lotes.</p>}
    {selectedLot && <LotDetails key={selectedLot.id} lot={selectedLot} onClose={() => setSelected(null)} onSell={onSell} onDelete={onDelete} />}
  </section>;
}

function Movement({ initial, data, rows, onSave, onClose }) {
  const salesChannels = useWorkspace(state => state.salesChannels);
  const salesChannelsStatus = useWorkspace(state => state.salesChannelsStatus);
  const activeChannels = salesChannels.filter(channel => !channel.archived);
  const [choice, setChoice] = useState(initial.type);
  const initialStock = choice === 'initial_stock';
  const type = initialStock ? 'purchase' : choice;
  const [ref, setRef] = useState(initial.ref || '');
  const [quantity, setQuantity] = useState('1');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [costMode, setCostMode] = useState('lot');
  const [shipping, setShipping] = useState('');
  const [other, setOther] = useState('');
  const [published, setPublished] = useState('');
  const [error, setError] = useState('');
  const adding = isLot({ type });
  const sale = type === 'sale';
  const linked = sale || type === 'expense';
  const showQty = adding || sale;
  const lot = data.lots.find(item => item.id === ref);
  const cents = Math.round(Number(amount) * 100);
  const qty = Number(quantity);
  const purchase = type === 'purchase';
  const total = type === 'own' ? 0 : cents * (sale || (purchase && costMode === 'unit') ? qty : 1);
  const shippingCost = adding ? Math.round(Number(shipping) * 100) : 0;
  const otherCost = adding ? Math.round(Number(other) * 100) : 0;
  const lotOutlay = total + shippingCost + otherCost;
  const price = adding ? Math.round(Number(published) * 100) : 0;
  const showLotCost = adding && Number.isSafeInteger(qty) && qty > 0 && (!purchase || cents > 0);
  const fullUnitCost = showLotCost ? lotOutlay / qty : 0;
  const estimate = sale && lot && Number.isSafeInteger(qty) && qty > 0 && qty <= lot.stock && cents > 0;
  const estimateCost = estimate ? lotCost(lot, lot.sold + qty) - lot.costSold : 0;
  const expenses = estimate ? sum(rows.filter(row => row.type === 'expense' && row.ref === ref)) : 0;
  const expenseShare = estimate ? lotCost(lot, lot.sold + qty, expenses) - lotCost(lot, lot.sold, expenses) : 0;
  return <dialog open className="movement" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <div className="panel-head"><div><h2>Nuevo movimiento</h2><p>Registra una entrada o salida del negocio.</p></div><button className="icon-button" aria-label="Cerrar" onClick={onClose}><X size={21} /></button></div>
    <form onSubmit={async event => {
      event.preventDefault();
      if (saving) return;
      const fields = new FormData(event.currentTarget);
      const name = fields.get('name')?.trim();
      const salesChannelId = sale ? fields.get('salesChannelId') : null;
      if (adding && !name) return setError('Escribe el nombre del producto.');
      if (showQty && (!Number.isSafeInteger(qty) || qty < 1)) return setError('Revisa la cantidad.');
      if (sale && (!lot || qty > lot.stock)) return setError('No hay suficientes piezas en ese lote.');
      if (![total, price, shippingCost, otherCost, lotOutlay].every(Number.isSafeInteger) || shippingCost < 0 || otherCost < 0) {
        return setError('Revisa los importes.');
      }
      if (!initialStock && (adding || ['expense', 'withdrawal'].includes(type)) && lotOutlay > data.cash) {
        return setError(purchase
          ? 'No hay saldo suficiente en caja. Si ya tenías el lote, cambia el tipo a Inventario inicial. Si acabas de poner dinero en el negocio, registra una aportación.'
          : 'El importe supera el saldo disponible en caja.');
      }
      const movement = { id: crypto.randomUUID(), type, date: today(), amount: initialStock ? lotOutlay : total, note: fields.get('note').trim(),
        ...(initialStock ? { initial_stock: true } : {}),
        ...(salesChannelId ? { sales_channel_id: salesChannelId } : {}),
        ...(showQty ? { qty } : {}), ...(adding ? { name, price } : {}), ...(linked && ref ? { ref } : {}) };
      const extraExpenses = initialStock ? [] : [['Envío o transporte', shippingCost], ['Otros gastos', otherCost]]
        .filter(([, amount]) => amount > 0)
        .map(([note, amount]) => ({ id: crypto.randomUUID(), type: 'expense', date: movement.date, ref: movement.id, note, amount }));
      setSaving(true);
      setError('');
      try { await onSave([movement, ...extraExpenses]); }
      catch (error) { setError(error.message || 'No se pudo guardar el movimiento.'); }
      finally { setSaving(false); }
    }}>
      <label>Tipo<select autoFocus value={choice} onChange={event => {
        const next = event.target.value;
        setChoice(next);
        setError('');
        if (purchase && (next === 'purchase' || next === 'initial_stock')) return;
        setRef(''); setAmount(''); setQuantity('1');
        setCostMode('lot'); setShipping(''); setOther(''); setPublished('');
      }}>
        <option value="initial_stock">Inventario inicial (ya lo tenía)</option>
        {Object.entries(types).map(([key, label]) => <option key={key} value={key}>
          {key === 'purchase' ? 'Compra con dinero de caja' : key === 'own' ? 'Artículo de casa (sin costo de compra)' : label}
        </option>)}
      </select></label>
      {purchase && <p className="estimate">{initialStock
        ? 'Ingresa lo que pagaste por este lote, incluidos sus gastos anteriores. Se guardará como costo del inventario sin descontarlo de caja.'
        : 'Si ya tenías este lote al empezar, elige Inventario inicial.'}</p>}
      {adding && <label>Producto<input name="name" maxLength="100" required /></label>}
      {linked && <label>Lote<select required={sale} value={ref} onChange={e => setRef(e.target.value)}>
        <option value="">{sale ? 'Elige un lote' : 'Gasto general'}</option>
        {data.lots.filter(item => !sale || item.stock > 0).map(item => <option key={item.id} value={item.id}>{item.name} · {item.stock} disp. · {prettyDate(item.date)} · {money(item.amount / item.qty)} c/u</option>)}
      </select></label>}
      {sale && <label>Canal de venta<select name="salesChannelId" defaultValue="" disabled={salesChannelsStatus === 'loading'}>
        <option value="">Sin especificar</option>
        {activeChannels.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
      </select>
        {salesChannelsStatus === 'loading' && <small>Cargando canales…</small>}
        {salesChannelsStatus === 'error' && <small>No pudimos cargar tus canales. Puedes reintentar en Configuración.</small>}
        {salesChannelsStatus === 'ready' && !activeChannels.length && <small>Puedes agregar canales en Configuración → Canales de venta.</small>}
      </label>}
      {purchase && <label>Cómo capturar el costo<select value={costMode} onChange={event => { setCostMode(event.target.value); setAmount(''); }}>
        <option value="lot">Costo total del lote</option><option value="unit">Costo por pieza</option>
      </select></label>}
      <div className="form-pair">{showQty && <label>Cantidad<input required type="number" min="1" max={sale ? lot?.stock : undefined} step="1" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>}
        {type !== 'own' && <label>{sale ? 'Precio final por pieza' : purchase ? (costMode === 'unit' ? 'Costo por pieza' : 'Costo total del lote') : 'Importe'}<input required type="number" min=".01" step=".01" value={amount} onChange={e => setAmount(e.target.value)} /></label>}</div>
      {adding && <>
        <div className="form-pair">
          <label>Envío o transporte<input type="number" min="0" step=".01" placeholder="0.00" value={shipping} onChange={e => setShipping(e.target.value)} /></label>
          <label>Otros gastos<input type="number" min="0" step=".01" placeholder="0.00" value={other} onChange={e => setOther(e.target.value)} /></label>
        </div>
        <label>Precio publicado por pieza<input required type="number" min=".01" step=".01" value={published} onChange={e => setPublished(e.target.value)} /></label>
      </>}
      <label>Nota opcional<input name="note" maxLength="200" /></label>
      {showLotCost && <div className="estimate">
        Total del lote con gastos <b>{money(lotOutlay)}</b><br />
        Costo por pieza con gastos <b>{money(fullUnitCost)}</b>
        {price > 0 && <><br />{purchase ? 'Ganancia estimada por pieza' : 'Recuperación estimada por pieza'} <b>{money(price - fullUnitCost)}</b></>}
      </div>}
      {estimate && <div className="estimate">Total de venta <b>{money(total)}</b><br />{lot.type === 'own' ? 'Recuperación estimada' : 'Ganancia estimada'} <b>{money(total - estimateCost - expenseShare)}</b><small>Incluye la parte de los gastos registrados para este lote.</small></div>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary" disabled={saving}>{saving ? "Guardando…" : "Guardar movimiento"}</button></div>
    </form>
  </dialog>;
}

function sectionName(pathname) {
  return sectionNames.get(pathname?.split('/').filter(Boolean).at(-1)?.toLowerCase());
}

function usePendingSectionName() {
  const navigation = useNavigation();
  return navigation.state === 'loading' ? sectionName(navigation.location?.pathname) : null;
}

function AuthLayout() {
  useEffect(enableButtonSounds, []);
  const setAccount = useAuth(state => state.setAccount);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setAccount(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, [setAccount]);
  const pendingName = usePendingSectionName();
  const currentSection = sectionName(useLocation().pathname);
  const loadingWithoutWorkspace = pendingName && !currentSection;
  return <>
    <div inert={loadingWithoutWorkspace ? true : undefined}><Outlet /></div>
    <ScrollRestoration />
    {loadingWithoutWorkspace && <SectionLoading name={pendingName} />}
  </>;
}

function Connecting() {
  return <SectionLoading />;
}

function LoginRoute() {
  const { account, demoLoggedIn, loginDemo } = useAuth(useShallow(state => ({
    account: state.account, demoLoggedIn: state.demoLoggedIn, loginDemo: state.loginDemo,
  })));
  const location = useLocation();
  if (supabase && account === undefined) return <Connecting />;
  if (account || demoLoggedIn) {
    return <Navigate replace to={location.state?.returnTo || { pathname: '/resumen', search: location.search }} />;
  }
  return <Login onLogin={loginDemo} />;
}

function RequireAccount() {
  const { account, demoLoggedIn } = useAuth(useShallow(state => ({
    account: state.account, demoLoggedIn: state.demoLoggedIn,
  })));
  const { pathname, search } = useLocation();
  if (supabase && account === undefined) return <Connecting />;
  if (!account && !demoLoggedIn) {
    return <Navigate replace to="/login" state={{ returnTo: { pathname, search } }} />;
  }
  return <WorkspaceProvider key={account?.id ?? 'demo'} userId={account?.id}>
    <Workspace account={account} />
  </WorkspaceProvider>;
}

function Workspace({ account }) {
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
    storyStatus, profileStatus, salesChannelsStatus,
    syncStoryLevel, chestCelebration, dismissChest, claimWallpaper, drawer, setDrawer, movement, setMovement,
    notice, notify, clearNotice, incomingNotification, setIncomingNotification, saveEntries, loadStory,
  } = useWorkspace(useShallow(state => ({
    rows: state.rows, loadState: state.loadState, ledgerRevision: state.ledgerRevision, loadLedger: state.loadLedger,
    loadChannels: state.loadChannels,
    storyStatus: state.storyStatus, profileStatus: state.profileStatus, salesChannelsStatus: state.salesChannelsStatus,
    profile: state.profile, profileRevision: state.profileRevision, loadProfile: state.loadProfile,
    storyProgress: state.storyProgress, syncStoryLevel: state.syncStoryLevel,
    chestCelebration: state.chestQueue[0], dismissChest: state.dismissChest, claimWallpaper: state.claimWallpaper,
    drawer: state.drawer, setDrawer: state.setDrawer, movement: state.movement, setMovement: state.setMovement,
    notice: state.notice, notify: state.notify, clearNotice: state.clearNotice, incomingNotification: state.incomingNotification,
    setIncomingNotification: state.setIncomingNotification, saveEntries: state.saveEntries, loadStory: state.loadStory,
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

  const waitingForData = (financialSections.has(page) && loadState === 'loading')
    || (page === 'camino' && storyStatus === 'loading')
    || (page === 'amigos' && profileStatus === 'loading')
    || (page === 'configuracion' && (profileStatus === 'loading' || salesChannelsStatus === 'loading'));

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
      <Outlet context={{ account, rows, data, activeStoryIndex, highestStoryLevel }} />
    </main></div>
    {movement && <div className="modal-layer"><Movement initial={movement} data={data} rows={rows}
      onClose={() => setMovement(null)} onSave={saveEntries} /></div>}
    {!pendingName && !waitingForData && !movement && chestCelebration &&
      <ChestCelebration key={chestCelebration.id} celebration={chestCelebration}
        claimedWallpapers={storyProgress.claimedWallpapers} onClaimWallpaper={claimWallpaper} onClose={dismissChest} />}

  </div>
  {(pendingName || waitingForData) && <SectionLoading name={pendingName || sectionNames.get(page)} workspace />}
  </>;
}

function WorkspacePage({ page, View }) {
  const { account, rows, data, activeStoryIndex, highestStoryLevel } = useOutletContext();
  const navigate = useNavigate();
  const {
    loadState, retryLedger, profile, profileStatus, setProfile, retryProfile, storyProgress, chooseStoryLevel,
    useRealLevel, claimWallpaper, setMovement, removeLot, notify, setIncomingNotification, storyStatus, storyPath, loadStory,
  } = useWorkspace(useShallow(state => ({
    loadState: state.loadState, retryLedger: state.retryLedger, profile: state.profile, profileStatus: state.profileStatus,
    setProfile: state.setProfile, retryProfile: state.retryProfile, storyProgress: state.storyProgress,
    chooseStoryLevel: state.chooseStoryLevel, useRealLevel: state.useRealLevel, claimWallpaper: state.claimWallpaper,
    setMovement: state.setMovement, removeLot: state.removeLot, notify: state.notify,
    setIncomingNotification: state.setIncomingNotification, storyStatus: state.storyStatus, storyPath: state.storyPath, loadStory: state.loadStory,
  })));
  const isFinancial = financialSections.has(page);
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
      {isFinancial && loadState === 'loading' && <p role="status">Cargando tus movimientos…</p>}
      {isFinancial && loadState === 'error' && <section className="panel"><p role="alert">No pudimos cargar tu historial.</p><button className="text-button" onClick={retryLedger}>Reintentar</button></section>}
      {loadState === 'ready' && page === 'resumen' && <><Metrics data={data} /><div className="dashboard"><SalesChart rows={rows} /><Activity rows={rows} lots={data.lots} compact onAll={() => navigate('/movimientos')} /></div></>}
      {loadState === 'ready' && page === 'inventario' && <Inventory lots={data.lots} onDelete={removeLot} onAdd={() => setMovement({ type: 'purchase' })} onSell={ref => setMovement({ type: 'sale', ref })} />}
      {loadState === 'ready' && page === 'movimientos' && <Activity rows={rows} lots={data.lots} />}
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
      {page === 'configuracion' && <>
        <ProfileSettings account={account} profile={profile} status={profileStatus}
          onSaved={setProfile} onRetry={retryProfile} />
        <SalesChannelSettings />
        <Settings signedIn={!!account} onTestToast={() => notify('Este es un aviso de prueba.')} onNotification={setIncomingNotification} />
        <DailySettings account={account} onQuote={setIncomingNotification} />
        <DangerZone account={account} />
      </>}
  </>;
}

function ResumeRedirect() {
  const { search } = useLocation();
  return <Navigate replace to={{ pathname: '/resumen', search }} />;
}

const base = import.meta.env.BASE_URL;
const legacyPath = window.location.hash.match(/^#\/?([a-z]+)(\?.*)?$/);
if (legacyPath && (legacyPath[1] === 'login' || entries.some(([id]) => id === legacyPath[1]))) {
  const target = new URL(legacyPath[1], new URL(base, window.location.origin));
  target.search = legacyPath[2] ?? window.location.search;
  window.history.replaceState(window.history.state, '', target);
}

function SectionLoadError() {
  const [retrying, setRetrying] = useState(false);
  async function retry() {
    setRetrying(true);
    try {
      await activateUpdate();
    } catch {
      setRetrying(false);
    }
  }
  return <section className="panel" role="alert">
    <h2>No pudimos cargar esta sección</h2>
    <p>Revisa tu conexión y vuelve a intentarlo.</p>
    <button type="button" className="primary" onClick={retry} disabled={retrying}>
      {retrying ? 'Reintentando…' : 'Reintentar'}
    </button>
  </section>;
}

function sectionRoute([page]) {
  const route = { path: page, handle: { page }, errorElement: <SectionLoadError />, loader: () => preloadSectionAssets(page) };
  const loadView = sectionViews[page];
  if (!loadView) return { ...route, element: <WorkspacePage key={page} page={page} /> };
  return {
    ...route,
    lazy: async () => {
      const { default: View, initialSectionImage } = await loadView();
      if (initialSectionImage) await preloadImage(initialSectionImage);
      return { Component: () => <WorkspacePage page={page} View={View} /> };
    },
  };
}

const router = createBrowserRouter([{
  element: <AuthLayout />,
  HydrateFallback: SectionLoading,
  errorElement: <SectionLoadError />,
  children: [
    { path: 'login', element: <LoginRoute /> },
    {
      element: <RequireAccount />,
      children: [
        { index: true, element: <ResumeRedirect /> },
        ...entries.map(sectionRoute),
        { path: '*', element: <ResumeRedirect /> },
      ],
    },
  ],
}], { basename: base });

function hasInitialStyles() {
  return [...document.querySelectorAll('head link[rel="stylesheet"]')].every(link =>
    link.sheet?.cssRules.length > 0,
  );
}

function startApp() {
  if (!hasInitialStyles()) {
    window.revendiStartup.fail();
    return;
  }
  createRoot(document.getElementById('root')).render(<>
    <RouterProvider router={router} />
    <PwaUpdateNotice />
  </>);
  window.revendiStartup.ready();
}

if (!hasInitialStyles() && document.readyState !== 'complete') {
  window.addEventListener('load', startApp, { once: true });
} else {
  startApp();
}
