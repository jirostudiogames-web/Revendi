import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { canSellLot, maxLotPrice, money, prettyDate, movementLabel, readLotPrices } from './ledger';
import { useWorkspace } from '../../app/appStore';
import LotPriceFields from './LotPriceFields';
import SalesChannelPanel from './SalesChannelPanel';
import './inventory.css';

export function LotDetails({ lot, onClose, onSell, onDelete, startEditing = false }) {
  const dialog = useRef(null);
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(startEditing);
  const [origin, setOrigin] = useState(lot.initial_stock ? 'initial' : lot.type);
  const saveLot = useWorkspace(state => state.saveLot);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function saveDetails(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const name = fields.get('name').trim();
      const qty = lot.unlimited_stock ? null : Number(fields.get('quantity'));
      const amount = origin === 'own' ? 0 : Math.round(Number(fields.get('amount')) * 100);
      if (!name) throw new Error('Escribe el nombre del producto.');
      if (!lot.unlimited_stock && (!Number.isInteger(qty) || qty < Math.max(1, lot.sold) || qty > 2147483647)) {
        throw new Error('La cantidad debe cubrir las piezas ya vendidas.');
      }
      if (origin !== 'own' && (!Number.isSafeInteger(amount) || amount < 1 || amount > maxLotPrice)) {
        throw new Error('Revisa el costo total del lote.');
      }
      await saveLot(lot, {
        name, qty, amount, date: fields.get('date'), note: fields.get('note').trim(),
        type: origin === 'own' ? 'own' : 'purchase', initial_stock: origin === 'initial',
        ...(lot.unlimited_stock ? { price: null, minimum_sale_price: null } : readLotPrices(fields)),
      });
      setEditing(false);
    } catch (cause) {
      setError(cause.message || 'No pudimos guardar el lote.');
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="movement inventory-details" aria-labelledby="lot-details-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="panel-head">
      <div><h2 id="lot-details-title">{lot.name}</h2><p>{movementLabel(lot)} · {prettyDate(lot.date)}</p></div>
      <button className="icon-button" aria-label="Cerrar detalles" onClick={onClose} disabled={busy}><X size={21} /></button>
    </div>
    {editing ? <form className="inventory-lot-editor" onSubmit={saveDetails}>
      <label>Producto<input name="name" defaultValue={lot.name} maxLength={100} required autoFocus /></label>
      {!lot.unlimited_stock && <label>Origen<select value={origin} onChange={event => setOrigin(event.target.value)}>
        <option value="purchase">Compra con dinero de caja</option>
        <option value="initial">Inventario inicial (ya lo tenía)</option>
        <option value="own">Artículo de casa (sin costo de compra)</option>
      </select></label>}
      <div className="form-pair">
        <label>Fecha<input name="date" type="date" defaultValue={lot.date} required /></label>
        {!lot.unlimited_stock && <label>Cantidad total<input name="quantity" type="number" min={Math.max(1, lot.sold)}
          max={2147483647} step={1} defaultValue={lot.qty} required /></label>}
      </div>
      <label hidden={origin === 'own'}>Costo total del lote<input name="amount" type="number" min=".01"
        max={maxLotPrice / 100} step=".01" inputMode="decimal" defaultValue={lot.amount ? lot.amount / 100 : ''}
        disabled={origin === 'own'} required={origin !== 'own'} /></label>
      {!lot.unlimited_stock && <LotPriceFields publishedProps={{ defaultValue: lot.price / 100 }}
        minimumProps={{ defaultValue: lot.minimum_sale_price == null ? '' : lot.minimum_sale_price / 100 }} />}
      <label>Nota opcional<input name="note" maxLength={200} defaultValue={lot.note} /></label>
      {lot.sold > 0 && !lot.unlimited_stock && <p className="estimate">{lot.sold} {lot.sold === 1 ? 'pieza vendida' : 'piezas vendidas'}.
        Los cambios de costo o cantidad recalculan el costo por pieza y la ganancia del lote.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="secondary" disabled={busy} onClick={() => { setOrigin(lot.initial_stock ? 'initial' : lot.type); setEditing(false); setError(''); }}>Cancelar</button>
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>
    </form> : <>
      <dl className="inventory-fields">
        {lot.unlimited_stock ? <>
          <div><dt>Disponibles</dt><dd>Sin límite</dd></div>
          <div><dt>Vendidos</dt><dd>{lot.sold}</dd></div>
          <div><dt>Precio y costo</dt><dd>Se registran en cada venta</dd></div>
        </> : <>
          <div><dt>Disponibles</dt><dd>{lot.stock} de {lot.qty}</dd></div>
          <div><dt>Costo por pieza</dt><dd>{money(lot.amount / lot.qty)}</dd></div>
          <div><dt>Precio publicado por pieza</dt><dd>{money(lot.price)}</dd></div>
          <div><dt>Precio mínimo por pieza</dt><dd>{lot.minimum_sale_price == null ? 'Sin definir' : money(lot.minimum_sale_price)}</dd></div>
          <div><dt>Valor restante al costo</dt><dd>{money(lot.amount - lot.costSold)}</dd></div>
        </>}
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
          <button type="button" className="secondary" onClick={() => { setOrigin(lot.initial_stock ? 'initial' : lot.type); setEditing(true); setError(''); }}>Editar lote</button>
          {lot.sold === 0 && <button className="secondary inventory-delete" onClick={() => setConfirming(true)}>Eliminar lote</button>}
          {canSellLot(lot) && <button className="primary" onClick={() => { onClose(); onSell(lot.id); }}>Registrar venta</button>}
        </>}
      </div>
    </>}
  </dialog>;
}

function InventoryLots({ lots, onAdd, onSell, onDelete }) {
  const [selected, setSelected] = useState(null);
  const selectedLot = lots.find(lot => lot.id === selected);
  const sortedLots = [...lots].sort((a, b) => Number(a.stock === 0) - Number(b.stock === 0));
  return <section className="panel">
    <div className="panel-head"><div><h2>Lotes registrados</h2><p>{lots.length} {lots.length === 1 ? 'lote' : 'lotes'} en el inventario</p></div><button className="secondary" onClick={onAdd}><Plus size={16} /> Agregar lote</button></div>
    <div className="table-wrap"><table className="inventory-table">
      <thead><tr><th>Producto</th><th className="inventory-stock">Disponibles</th><th className="inventory-extra">Costo por pieza</th><th className="inventory-extra">Precio publicado</th><th className="inventory-extra">Precio mínimo</th><th className="inventory-extra">Valor restante</th><th className="inventory-extra">Acción</th></tr></thead>
      <tbody>{sortedLots.map(lot => <tr key={lot.id} className={lot.stock === 0 ? 'inventory-sold-out' : undefined}>
        <td><button className="inventory-name" aria-haspopup="dialog" onClick={() => setSelected(lot.id)}>{lot.name}</button>
          <small className="inventory-extra">{prettyDate(lot.date)} · {movementLabel(lot)}</small></td>
        <td className="inventory-stock"><span className={'badge' + (lot.stock === 0 ? ' inventory-sold-badge' : '')}>{lot.unlimited_stock ? 'Sin límite' : lot.stock === 0 ? 'Agotado' : lot.stock + ' de ' + lot.qty}</span></td>
        <td className="inventory-extra">{lot.unlimited_stock ? 'Por venta' : money(lot.amount / lot.qty)}</td>
        <td className="inventory-extra">{lot.unlimited_stock ? 'Por venta' : money(lot.price)}</td>
        <td className="inventory-extra">{lot.minimum_sale_price == null ? '—' : money(lot.minimum_sale_price)}</td>
        <td className="inventory-extra">{lot.unlimited_stock ? '—' : money(lot.amount - lot.costSold)}</td>
        <td className="inventory-extra">{canSellLot(lot) && <button className="text-button" onClick={() => onSell(lot.id)}>Vender</button>}</td>
      </tr>)}</tbody>
    </table></div>
    {!lots.length && <p className="empty">Todavía no tienes lotes.</p>}
    {selectedLot && <LotDetails key={selectedLot.id} lot={selectedLot} onClose={() => setSelected(null)} onSell={onSell} onDelete={onDelete} />}
  </section>;
}

const tabs = [
  { id: 'lotes', label: 'Lotes' },
  { id: 'canales', label: 'Canales de venta' },
];

export default function Inventory({ status, onRetry, ...lotsProps }) {
  const [activeTab, setActiveTab] = useState('lotes');
  const tabButtons = useRef([]);

  function navigateTabs(event, index) {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    const last = tabs.length - 1;
    const next = key === 'Home' ? 0 : key === 'End' ? last :
      (index + (key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
    event.preventDefault();
    setActiveTab(tabs[next].id);
    tabButtons.current[next]?.focus();
  }

  return <>
    <div className="inventory-tabs" role="tablist" aria-label="Inventario">
      {tabs.map(({ id, label }, index) => <button
        key={id} ref={element => { tabButtons.current[index] = element; }}
        type="button" role="tab" id={'inventory-tab-' + id} aria-controls={'inventory-panel-' + id}
        aria-selected={activeTab === id} tabIndex={activeTab === id ? 0 : -1}
        onClick={() => setActiveTab(id)} onKeyDown={event => navigateTabs(event, index)}
      >{label}</button>)}
    </div>
    <div role="tabpanel" id="inventory-panel-lotes" aria-labelledby="inventory-tab-lotes"
      hidden={activeTab !== 'lotes'} tabIndex={0}>
      {status === 'loading' && <section className="panel"><p role="status">Cargando tus lotes…</p></section>}
      {status === 'error' && <section className="panel"><p role="alert">No pudimos cargar tu inventario.</p>
        <button type="button" className="text-button" onClick={onRetry}>Reintentar</button>
      </section>}
      {status === 'ready' && <InventoryLots {...lotsProps} />}
    </div>
    <div role="tabpanel" id="inventory-panel-canales" aria-labelledby="inventory-tab-canales"
      hidden={activeTab !== 'canales'} tabIndex={0}>
      <SalesChannelPanel />
    </div>
  </>;
}
