import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { PixelSprite } from '../../shared/sprites/PixelSprite';
import { money, prettyDate, profitForPeriod, sum } from './ledger';

const profitPeriods = [
  ['history', 'Histórico'],
  ['week', 'Esta semana'],
  ['month', 'Este mes'],
];

const profitCaptions = {
  history: 'Ganancia histórica',
  week: 'Ganancia de la semana',
  month: 'Ganancia del mes',
};

const inventoryPrices = [
  ['minimum', 'Precio mínimo'],
  ['published', 'Precio publicado'],
];

function MetricFilter({ label, options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const filter = useRef(null);
  const trigger = useRef(null);
  const currentOption = useRef(null);

  useEffect(() => {
    if (!open) return;
    currentOption.current?.focus({ preventScroll: true });

    function closeOutside(event) {
      if (!filter.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  function closeAndFocusTrigger() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return <div className="metric-filter" ref={filter}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || !open) return;
      event.stopPropagation();
      closeAndFocusTrigger();
    }}>
    <button ref={trigger} type="button" className="metric-filter-trigger"
      aria-label={label + ' · ' + options.find(([id]) => id === value)?.[1]} aria-expanded={open} aria-controls={id}
      onClick={() => setOpen(value => !value)}>
      <ChevronDown size={17} aria-hidden="true" />
    </button>
    <div className="metric-filter-options" id={id} role="group" aria-label={label} hidden={!open}>
      {options.map(([id, name]) => {
        const selected = id === value;
        return <button key={id} type="button" ref={selected ? currentOption : null} aria-pressed={selected}
          onClick={() => { onChange(id); closeAndFocusTrigger(); }}>
          {selected && <Check size={14} aria-hidden="true" />}{name}
        </button>;
      })}
    </div>
  </div>;
}

function InventoryPriceMetric({ data }) {
  const [priceType, setPriceType] = useState('minimum');
  const showPublished = priceType === 'published';
  const missing = data.stockWithoutMinimum;
  const hasMinimumTotal = data.stock === 0 || missing < data.stock;
  const amount = showPublished ? money(data.inventoryPublished) : hasMinimumTotal ? money(data.inventoryMinimum) : '—';

  return <article className="metric blue published-inventory-metric">
    <PixelSprite name="stall" />
    <div aria-live="polite">
      <h2>{showPublished ? 'Inventario a precio publicado' : 'Inventario a precio mínimo'}</h2>
      <strong>{amount}</strong>
      <small>{showPublished ? 'Venta estimada de las piezas disponibles' : missing > 0
        ? (missing === 1 ? '1 pieza sin mínimo' : missing + ' piezas sin mínimo')
        : 'Venta estimada al mínimo de cada lote'}</small>
    </div>
    <MetricFilter label="Precio de inventario" options={inventoryPrices} value={priceType} onChange={setPriceType} />
  </article>;
}

function MobileInventoryRange({ data }) {
  const missing = data.stockWithoutMinimum;
  const hasMinimum = data.stock === 0 || missing < data.stock;

  return <article className="metric purple mobile-inventory-range">
    <PixelSprite name="crate" />
    <h2>Inventario</h2>
    <dl>
      <div>
        <dt aria-label="Precio mínimo">Mín.</dt>
        <dd><strong>{hasMinimum ? money(data.inventoryMinimum) : '—'}</strong></dd>
      </div>
      <div>
        <dt aria-label="Precio máximo (publicado)">Máx.</dt>
        <dd><strong>{money(data.inventoryPublished)}</strong></dd>
      </div>
    </dl>
    {missing > 0 && <small>{missing === 1 ? '1 pieza sin mínimo' : missing + ' piezas sin mínimo'}</small>}
  </article>;
}

function ProfitMetric({ rows, historicalProfit }) {
  const [period, setPeriod] = useState('history');
  const profit = period === 'history' ? historicalProfit : profitForPeriod(rows, period);

  return <article className="metric green profit-metric">
    <PixelSprite name="heart" />
    <h2>Ganancia</h2>
    <div aria-live="polite" aria-atomic="true">
      <strong>{money(profit)}</strong>
      <small>{profitCaptions[period]}</small>
    </div>
    <MetricFilter label="Periodo de ganancia" options={profitPeriods} value={period} onChange={setPeriod} />
  </article>;
}

function Metric({ label, amount, caption, sprite, color }) {
  return <article className={'metric ' + color}>
    <PixelSprite name={sprite} /><h2>{label}</h2>
    <strong>{money(amount)}</strong><small>{caption}</small>
  </article>;
}

export function Metrics({ data, rows }) {
  return <div className="metrics">
    <Metric label="Efectivo en caja" amount={data.cash} caption="Saldo disponible del negocio" sprite="register" color="featured" />
    <ProfitMetric rows={rows} historicalProfit={data.profit} />
    <Metric label="Inventario al costo" amount={data.inventory} caption={data.stock + ' piezas disponibles'} sprite="crate" color="purple desktop-inventory-cost" />
    <MobileInventoryRange data={data} />
    <Metric label="Retiros personales" amount={data.withdrawn} caption="Total retirado para uso personal" sprite="bills" color="amber" />
    <InventoryPriceMetric data={data} />
  </div>;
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
