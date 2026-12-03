import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { PixelSprite } from '../../shared/sprites/PixelSprite';
import { money, prettyDate, sum } from './ledger';

export function Metrics({ data }) {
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

export function SalesChart({ rows }) {
  const [period, setPeriod] = useState(30);
  const salesByDay = useMemo(() => {
    const totals = new Map();
    for (const { type, date, amount } of rows) {
      if (type === 'sale') totals.set(date, (totals.get(date) ?? 0) + amount);
    }
    return totals;
  }, [rows]);
  const days = Array.from({ length: period }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - period + index + 1);
    const key = date.toLocaleDateString('sv-SE');
    return { key, amount: salesByDay.get(key) ?? 0 };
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
