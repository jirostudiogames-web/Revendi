export const types = {
  contribution: 'Aportación', purchase: 'Compra', own: 'Artículo propio',
  sale: 'Venta', expense: 'Gasto', withdrawal: 'Retiro personal',
};
export const movementKind = row => row.unlimited_stock ? 'order' : row.initial_stock ? 'initial_stock' : row.type;
export const movementLabel = row => row.unlimited_stock ? 'Por encargo' : row.initial_stock ? 'Inventario inicial' : types[row.type];
export const isLot = ({ type }) => type === 'purchase' || type === 'own';
export const canSellLot = lot => !!lot && (lot.unlimited_stock || lot.stock > 0);
export const maxLotPrice = 1_000_000_000_000;

export function readLotPrices(fields) {
  const price = Math.round(Number(fields.get('publishedPrice')) * 100);
  const minimum = fields.get('minimumSalePrice');
  const minimumSalePrice = minimum ? Math.round(Number(minimum) * 100) : null;
  if (!Number.isSafeInteger(price) || price < 1 || price > maxLotPrice) {
    throw new Error('Revisa el precio publicado.');
  }
  if (minimumSalePrice !== null) {
    if (!Number.isSafeInteger(minimumSalePrice) || minimumSalePrice < 1) throw new Error('Revisa el precio mínimo.');
    if (minimumSalePrice > price) throw new Error('El precio mínimo no puede superar el precio publicado.');
  }
  return { price, minimum_sale_price: minimumSalePrice };
}
const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const movementDate = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
export const money = cents => currency.format(cents / 100);
export const unit = (amount, count) => Math.round(amount * 100) / (100 * count);
export const sum = rows => rows.reduce((total, row) => total + row.amount, 0);
export function lotCost(lot, qty, amount = lot.amount) {
  // Redondea a centavos con la misma regla de Postgres, sin errores de punto flotante.
  const pieces = BigInt(lot.qty);
  const total = BigInt(amount) * BigInt(qty);
  return Number((2n * total + pieces) / (2n * pieces));
}
export const today = () => new Date().toLocaleDateString('sv-SE');
export const prettyDate = date => movementDate.format(new Date(date + 'T12:00:00'));

export function summarize(rows) {
  const salesByLot = new Map();
  const totals = { contribution: 0, sale: 0, expense: 0, withdrawal: 0 };
  let orderCosts = 0;
  let profitContributions = 0;
  for (const row of rows) {
    if (Object.hasOwn(totals, row.type)) totals[row.type] += row.amount;
    if (row.type === 'contribution' && row.counts_as_profit) profitContributions += row.amount;
    if (row.type === 'sale') {
      orderCosts += row.order_cost ?? 0;
      const sale = salesByLot.get(row.ref) ?? { sold: 0, revenue: 0 };
      sale.sold += row.qty;
      sale.revenue += row.amount;
      salesByLot.set(row.ref, sale);
    }
  }

  const result = {
    lots: [], cash: totals.contribution + totals.sale - totals.expense - orderCosts - totals.withdrawal,
    profit: totals.sale + profitContributions - totals.expense - orderCosts, inventory: 0, inventoryPublished: 0, inventoryMinimum: 0, stockWithoutMinimum: 0,
    stock: 0, withdrawn: totals.withdrawal,
  };
  for (const lot of rows) {
    if (!isLot(lot)) continue;
    const { sold, revenue } = salesByLot.get(lot.id) ?? { sold: 0, revenue: 0 };
    if (lot.unlimited_stock) {
      result.lots.push({ ...lot, sold, stock: null, costSold: 0, revenue });
      continue;
    }
    const costSold = lotCost(lot, sold);
    const stock = lot.qty - sold;
    result.lots.push({ ...lot, sold, stock, costSold, revenue });
    result.stock += stock;
    result.inventoryPublished += stock * lot.price;
    if (lot.minimum_sale_price == null) result.stockWithoutMinimum += stock;
    else result.inventoryMinimum += stock * lot.minimum_sale_price;
    if (lot.type === 'purchase') {
      if (!lot.initial_stock) result.cash -= lot.amount;
      result.profit -= costSold;
      result.inventory += lot.amount - costSold;
    }
  }
  return result;
}

export function profitForPeriod(rows, period, referenceDate = new Date()) {
  const end = referenceDate.toLocaleDateString('sv-SE');
  const startDate = new Date(referenceDate);
  if (period === 'week') startDate.setDate(startDate.getDate() - (startDate.getDay() + 6) % 7);
  else startDate.setDate(1);
  const start = startDate.toLocaleDateString('sv-SE');

  let profit = 0;
  const quantitiesByLot = new Map();
  for (const row of rows) {
    if (row.date > end) continue;
    if (row.type === 'sale') {
      const quantities = quantitiesByLot.get(row.ref) ?? { before: 0, during: 0 };
      if (row.date < start) {
        quantities.before += row.qty;
      } else {
        quantities.during += row.qty;
        profit += row.amount - (row.order_cost ?? 0);
      }
      quantitiesByLot.set(row.ref, quantities);
    } else if (row.type === 'expense' && row.date >= start) {
      profit -= row.amount;
    } else if (row.type === 'contribution' && row.counts_as_profit && row.date >= start) {
      profit += row.amount;
    }
  }
  for (const lot of rows) {
    if (lot.type !== 'purchase') continue;
    const quantities = quantitiesByLot.get(lot.id);
    if (!quantities?.during) continue;
    // Imputa el costo acumulado para repartir el redondeo entre ventas parciales.
    profit -= lotCost(lot, quantities.before + quantities.during) - lotCost(lot, quantities.before);
  }
  return profit;
}

const demo = (day, id, type, amount, fields = {}) => {
  const date = new Date();
  date.setDate(date.getDate() - day);
  return { id, type, amount: amount * 100, date: date.toLocaleDateString('sv-SE'), ...fields };
};
export const sample = [
  demo(27, 'initial', 'contribution', 3500, { note: 'Capital inicial' }),
  demo(25, 'pad', 'purchase', 500, { name: 'Mousepad XL', qty: 10, price: 9500 }),
  demo(23, 'keys', 'purchase', 1200, { name: 'Teclado mecánico', qty: 4, price: 52000 }),
  demo(19, 's1', 'sale', 270, { ref: 'pad', qty: 3 }),
  demo(16, 'head', 'purchase', 840, { name: 'Audífonos inalámbricos', qty: 4, price: 38000 }),
  demo(14, 's2', 'sale', 980, { ref: 'keys', qty: 2 }),
  demo(12, 'lamp', 'own', 0, { name: 'Lámpara de escritorio', qty: 1, price: 35000 }),
  demo(9, 's3', 'sale', 340, { ref: 'head', qty: 1 }),
  demo(7, 's4', 'sale', 300, { ref: 'lamp', qty: 1 }),
  demo(5, 'w1', 'withdrawal', 250, { note: 'Retiro para uso personal' }),
  demo(3, 'e1', 'expense', 65, { ref: 'pad', note: 'Pasajes para entrega' }),
  demo(1, 's5', 'sale', 170, { ref: 'pad', qty: 2 }),
];
