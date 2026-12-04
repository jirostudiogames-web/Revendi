import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Box, Pencil, ReceiptText, ShoppingBag, Wallet } from 'lucide-react';
import { useWorkspace } from '../../app/appStore';
import { money, prettyDate, sum, types, movementKind, movementLabel } from './ledger';

const icons = { contribution: Wallet, purchase: ShoppingBag, own: Box, sale: ArrowUpRight, expense: ReceiptText, withdrawal: ArrowDownLeft };
const newest = rows => [...rows].reverse().sort((a, b) => b.date.localeCompare(a.date));

export default function Activity({ rows, lots, compact, onAll, onEdit }) {
  const salesChannels = useWorkspace(state => state.salesChannels);
  const [filter, setFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const channelsById = new Map(salesChannels.map(channel => [channel.id, channel.name]));
  const sorted = useMemo(() => newest(rows), [rows]);
  const namesByLot = useMemo(() => new Map(lots.map(lot => [lot.id, lot.name])), [lots]);
  const filtered = sorted.filter(row => {
    if (filter && movementKind(row) !== filter) return false;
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
          <option value="">Todos los tipos</option><option value="order">Por encargo</option><option value="initial_stock">Inventario inicial</option>{Object.entries(types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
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
      const name = row.name || namesByLot.get(row.ref);
      const channelName = row.sales_channel_id ? channelsById.get(row.sales_channel_id) ?? 'Canal guardado' : 'Sin especificar';
      const out = !row.initial_stock && ['purchase', 'expense', 'withdrawal'].includes(row.type);
      return <div className="activity-row" key={row.id}>
        <span className={'activity-icon ' + (out ? 'out' : '')}><Icon size={17} /></span>
        <div><b>{name || row.note || movementLabel(row)}</b><small>{movementLabel(row)}{row.qty ? ' · ' + row.qty + ' pzas.' : ''} · {prettyDate(row.date)}{!compact && name && row.note ? ' · ' + row.note : ''}</small>
          {row.type === 'sale' && (!compact || row.sales_channel_id) && <small className="activity-channel">Canal · {channelName}</small>}
          {row.counts_as_profit && <small>Cuenta como ganancia</small>}
          {row.order_cost > 0 && <small>Costo del encargo · {money(row.order_cost)}</small>}
        </div>
        <div className="activity-amount">
          <strong className={out ? '' : 'positive'}>{row.initial_stock ? money(row.amount) : row.amount ? (out ? '−' : '+') + money(row.amount) : '—'}</strong>
          {onEdit && <button type="button" className="icon-button activity-edit" aria-label={'Editar ' + (name || movementLabel(row))}
            onClick={() => onEdit(row)}><Pencil size={16} /></button>}
        </div>
      </div>;
    })}{!visible.length && <p className="empty">No hay movimientos para mostrar.</p>}</div>
    {compact && <button className="text-button" onClick={onAll}>Ver movimientos</button>}
  </section>;
}
