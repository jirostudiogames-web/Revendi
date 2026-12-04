import { useState } from 'react';
import { X } from 'lucide-react';
import { useWorkspace } from '../../app/appStore';
import { canSellLot, isLot, lotCost, maxLotPrice, money, prettyDate, readLotPrices, sum, today, types } from './ledger';
import LotPriceFields from './LotPriceFields';

export default function Movement({ initial, editing, data, rows, onSave, onEdit, onClose }) {
  const salesChannels = useWorkspace(state => state.salesChannels);
  const salesChannelsStatus = useWorkspace(state => state.salesChannelsStatus);
  const activeChannels = salesChannels.filter(channel => !channel.archived || channel.id === editing?.sales_channel_id);
  const [choice, setChoice] = useState(initial.type);
  const initialStock = choice === 'initial_stock';
  const order = choice === 'order';
  const type = order ? 'own' : initialStock ? 'purchase' : choice;
  const [ref, setRef] = useState(editing?.ref ?? initial.ref ?? '');
  const [quantity, setQuantity] = useState(String(editing?.qty ?? 1));
  const [amount, setAmount] = useState(editing ? String(editing.amount / (editing.qty ?? 1) / 100) : '');
  const [saving, setSaving] = useState(false);
  const [costMode, setCostMode] = useState('lot');
  const [shipping, setShipping] = useState('');
  const [other, setOther] = useState('');
  const [orderCost, setOrderCost] = useState(editing ? String((editing.order_cost ?? 0) / 100) : '');
  const [published, setPublished] = useState('');
  const [minimum, setMinimum] = useState('');
  const [error, setError] = useState('');
  const adding = isLot({ type });
  const sale = type === 'sale';
  const linked = sale || type === 'expense';
  const showQty = (adding && !order) || sale;
  const lot = data.lots.find(item => item.id === ref);
  const orderSale = sale && !!lot?.unlimited_stock;
  const previousQuantity = editing?.ref === ref ? editing.qty ?? 0 : 0;
  const available = lot && !lot.unlimited_stock ? lot.stock + previousQuantity : null;
  const orderCostCents = orderSale ? Math.round(Number(orderCost) * 100) : 0;
  const cents = Math.round(Number(amount) * 100);
  const qty = Number(quantity);
  const purchase = type === 'purchase';
  const total = type === 'own' ? 0 : cents * (sale || (purchase && costMode === 'unit') ? qty : 1);
  const shippingCost = adding ? Math.round(Number(shipping) * 100) : 0;
  const otherCost = adding ? Math.round(Number(other) * 100) : 0;
  const lotOutlay = total + shippingCost + otherCost;
  const price = adding ? Math.round(Number(published) * 100) : 0;
  const showLotCost = adding && !order && Number.isSafeInteger(qty) && qty > 0 && (!purchase || cents > 0);
  const fullUnitCost = showLotCost ? lotOutlay / qty : 0;
  const estimate = sale && lot && Number.isSafeInteger(qty) && qty > 0 && (orderSale || qty <= available) && cents > 0;
  const estimateCost = estimate && !orderSale ? lotCost(lot, lot.sold - previousQuantity + qty) - lotCost(lot, lot.sold - previousQuantity) : 0;
  const expenses = estimate && !orderSale ? sum(rows.filter(row => row.type === 'expense' && row.ref === ref)) : 0;
  const expenseShare = estimate && !orderSale ? lotCost(lot, lot.sold - previousQuantity + qty, expenses) - lotCost(lot, lot.sold - previousQuantity, expenses) : 0;
  return <dialog open className="movement" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <div className="panel-head"><div><h2>{editing ? 'Editar movimiento' : 'Nuevo movimiento'}</h2><p>{editing ? 'Corrige los datos del movimiento registrado.' : 'Registra una entrada o salida del negocio.'}</p></div><button className="icon-button" aria-label="Cerrar" onClick={onClose}><X size={21} /></button></div>
    <form onSubmit={async event => {
      event.preventDefault();
      if (saving) return;
      const fields = new FormData(event.currentTarget);
      const name = fields.get('name')?.trim();
      const salesChannelId = sale ? fields.get('salesChannelId') ?? editing?.sales_channel_id : null;
      if (adding && !name) return setError('Escribe el nombre del producto.');
      let prices;
      try { if (adding && !order) prices = readLotPrices(fields); }
      catch (cause) { return setError(cause.message); }
      if (showQty && (!Number.isInteger(qty) || qty < 1 || qty > 2147483647)) return setError('Revisa la cantidad.');
      if (sale && (!lot || (!orderSale && qty > available))) return setError('No hay suficientes piezas en ese lote.');
      if (orderSale && (orderCost.trim() === '' || !Number.isSafeInteger(orderCostCents) || orderCostCents < 0 || orderCostCents > maxLotPrice)) {
        return setError('Ingresa el costo total estimado del encargo. Puedes poner cero.');
      }
      if (!editing && orderSale && orderCostCents - total > Math.max(0, data.cash)) {
        return setError('El costo del encargo supera el cobro más el saldo disponible en caja.');
      }
      if (![total, price, shippingCost, otherCost, lotOutlay].every(Number.isSafeInteger) || shippingCost < 0 || otherCost < 0) {
        return setError('Revisa los importes.');
      }
      if (!editing && !initialStock && (adding || ['expense', 'withdrawal'].includes(type)) && lotOutlay > data.cash) {
        return setError(purchase
          ? 'No hay saldo suficiente en caja. Si ya tenías el lote, cambia el tipo a Inventario inicial. Si acabas de poner dinero en el negocio, registra una aportación.'
          : 'El importe supera el saldo disponible en caja.');
      }
      const countsAsProfit = type === 'contribution' && fields.has('countsAsProfit');
      if (editing) {
        const date = fields.get('date');
        if (sale && (date !== editing.date || ref !== editing.ref) && date < lot.date) {
          return setError('La fecha de la venta no puede ser anterior al lote.');
        }
        if (!Number.isSafeInteger(total) || total < 1 || total > maxLotPrice) return setError('Revisa el importe.');
        const direction = sale || type === 'contribution' ? 1 : -1;
        const cashDifference = direction * (editing.amount - total) + orderCostCents - (editing.order_cost ?? 0);
        if (cashDifference > Math.max(0, data.cash)) return setError('El cambio supera el saldo disponible en caja.');
        setSaving(true);
        setError('');
        try {
          await onEdit(editing, {
            date, amount: total, qty: sale ? qty : null, note: fields.get('note').trim(),
            ref: linked && ref ? ref : null, sales_channel_id: salesChannelId || null,
            order_cost: orderCostCents, counts_as_profit: countsAsProfit,
          });
        } catch (cause) {
          setError(cause.message || 'No se pudo editar el movimiento.');
        } finally {
          setSaving(false);
        }
        return;
      }
      const movement = { id: crypto.randomUUID(), type, date: today(), amount: initialStock ? lotOutlay : total, note: fields.get('note').trim(),
        ...(initialStock ? { initial_stock: true } : {}),
        ...(countsAsProfit ? { counts_as_profit: true } : {}),
        ...(salesChannelId ? { sales_channel_id: salesChannelId } : {}),
        ...(order ? { unlimited_stock: true } : {}),
        ...(orderSale ? { order_cost: orderCostCents } : {}),
        ...(showQty ? { qty } : {}), ...(adding ? { name, ...prices } : {}), ...(linked && ref ? { ref } : {}) };
      const extraExpenses = initialStock ? [] : [['Envío o transporte', shippingCost], ['Otros gastos', otherCost]]
        .filter(([, amount]) => amount > 0)
        .map(([note, amount]) => ({ id: crypto.randomUUID(), type: 'expense', date: movement.date, ref: movement.id, note, amount }));
      setSaving(true);
      setError('');
      try { await onSave([movement, ...extraExpenses]); }
      catch (error) { setError(error.message || 'No se pudo guardar el movimiento.'); }
      finally { setSaving(false); }
    }}>
      <label>Tipo<select autoFocus={!editing} disabled={!!editing} value={choice} onChange={event => {
        const next = event.target.value;
        setChoice(next);
        setError('');
        if (purchase && (next === 'purchase' || next === 'initial_stock')) return;
        setRef(''); setAmount(''); setQuantity('1');
        setCostMode('lot'); setShipping(''); setOther(''); setPublished(''); setMinimum(''); setOrderCost('');
      }}>
        <option value="order">Por encargo (existencias ilimitadas)</option>
        <option value="initial_stock">Inventario inicial (ya lo tenía)</option>
        {Object.entries(types).map(([key, label]) => <option key={key} value={key}>
          {key === 'purchase' ? 'Compra con dinero de caja' : key === 'own' ? 'Artículo de casa (sin costo de compra)' : label}
        </option>)}
      </select></label>
      {editing && <label>Fecha<input autoFocus name="date" type="date" defaultValue={editing.date} required /></label>}
      {purchase && <p className="estimate">{initialStock
        ? 'Ingresa lo que pagaste por este lote, incluidos sus gastos anteriores. Se guardará como costo del inventario sin descontarlo de caja.'
        : 'Si ya tenías este lote al empezar, elige Inventario inicial.'}</p>}
      {adding && <label>Producto<input name="name" maxLength="100" required /></label>}
      {linked && <label>Lote<select required={sale} value={ref} onChange={e => { setRef(e.target.value); setOrderCost(''); }}>
        <option value="">{sale ? 'Elige un lote' : 'Gasto general'}</option>
        {data.lots.filter(item => !sale || item.id === editing?.ref || canSellLot(item)).map(item => <option key={item.id} value={item.id}>
          {item.name} · {item.unlimited_stock ? 'Por encargo' : item.stock + ' disp. · ' + prettyDate(item.date) + ' · ' + money(item.amount / item.qty) + ' c/u'}
        </option>)}
      </select></label>}
      {sale && <label>Canal de venta<select name="salesChannelId" defaultValue={editing?.sales_channel_id ?? ''} disabled={salesChannelsStatus === 'loading'}>
        <option value="">Sin especificar</option>
        {editing?.sales_channel_id && !activeChannels.some(channel => channel.id === editing.sales_channel_id) &&
          <option value={editing.sales_channel_id}>Canal guardado</option>}
        {activeChannels.map(channel => <option key={channel.id} value={channel.id}>
          {channel.name}{channel.archived ? ' (archivado)' : ''}
        </option>)}
      </select>
        {salesChannelsStatus === 'loading' && <small>Cargando canales…</small>}
        {salesChannelsStatus === 'error' && <small>No pudimos cargar tus canales. Puedes reintentar en Inventario → Canales de venta.</small>}
        {salesChannelsStatus === 'ready' && !activeChannels.length && <small>Puedes agregar canales en Inventario → Canales de venta.</small>}
      </label>}
      {purchase && <label>Cómo capturar el costo<select value={costMode} onChange={event => { setCostMode(event.target.value); setAmount(''); }}>
        <option value="lot">Costo total del lote</option><option value="unit">Costo por pieza</option>
      </select></label>}
      <div className="form-pair">{showQty && <label>Cantidad<input required type="number" min="1" max={sale && available != null ? available : 2147483647} step="1" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>}
        {type !== 'own' && <label>{sale ? 'Precio final por pieza' : purchase ? (costMode === 'unit' ? 'Costo por pieza' : 'Costo total del lote') : 'Importe'}<input required type="number" min=".01" step=".01" value={amount} onChange={e => setAmount(e.target.value)} /></label>}</div>
      {order && <p className="estimate">El precio y el costo se capturan en cada venta.</p>}
      {orderSale && <label>Costo total estimado del encargo<input required type="number" min="0" max={maxLotPrice / 100}
        step=".01" inputMode="decimal" value={orderCost} onChange={event => setOrderCost(event.target.value)} /></label>}
      {adding && !order && <>
        <div className="form-pair">
          <label>Envío o transporte<input type="number" min="0" step=".01" placeholder="0.00" value={shipping} onChange={e => setShipping(e.target.value)} /></label>
          <label>Otros gastos<input type="number" min="0" step=".01" placeholder="0.00" value={other} onChange={e => setOther(e.target.value)} /></label>
        </div>
        <LotPriceFields publishedProps={{ value: published, onChange: event => setPublished(event.target.value) }}
          minimumProps={{ value: minimum, onChange: event => setMinimum(event.target.value) }} />
      </>}
      {type === 'contribution' && <label className="movement-profit-checkbox">
        <input type="checkbox" name="countsAsProfit" defaultChecked={editing?.counts_as_profit ?? false} />
        <span>Contar como ganancia<small>Márcalo para propinas u otros ingresos del negocio.</small></span>
      </label>}
      <label>Nota opcional<input name="note" maxLength="200" defaultValue={editing?.note} /></label>
      {showLotCost && <div className="estimate">
        Total del lote con gastos <b>{money(lotOutlay)}</b><br />
        Costo por pieza con gastos <b>{money(fullUnitCost)}</b>
        {price > 0 && <><br />{purchase ? 'Ganancia estimada por pieza' : 'Recuperación estimada por pieza'} <b>{money(price - fullUnitCost)}</b></>}
      </div>}
      {estimate && orderSale && orderCost !== '' && <div className="estimate">
        Total de venta <b>{money(total)}</b><br />Ganancia estimada <b>{money(total - orderCostCents)}</b>
      </div>}
      {estimate && !orderSale && <div className="estimate">Total de venta <b>{money(total)}</b><br />{lot.type === 'own' ? 'Recuperación estimada' : 'Ganancia estimada'} <b>{money(total - estimateCost - expenseShare)}</b><small>Incluye la parte de los gastos registrados para este lote.</small></div>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary" disabled={saving}>{saving ? "Guardando…" : editing ? "Guardar cambios" : "Guardar movimiento"}</button></div>
    </form>
  </dialog>;
}
