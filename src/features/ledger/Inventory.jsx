import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { money, prettyDate, movementLabel } from './ledger';
import './inventory.css';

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

export default function Inventory({ lots, onAdd, onSell, onDelete }) {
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
