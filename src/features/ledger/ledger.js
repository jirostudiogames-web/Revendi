export const types = {
  contribution: 'Aportación', purchase: 'Compra', own: 'Artículo propio',
  sale: 'Venta', expense: 'Gasto', withdrawal: 'Retiro personal',
};
export const movementLabel = row => row.initial_stock ? 'Inventario inicial' : types[row.type];
export const isLot = ({ type }) => type === 'purchase' || type === 'own';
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
  for (const row of rows) {
    if (Object.hasOwn(totals, row.type)) totals[row.type] += row.amount;
    if (row.type === 'sale') {
      const sale = salesByLot.get(row.ref) ?? { sold: 0, revenue: 0 };
      sale.sold += row.qty;
      sale.revenue += row.amount;
      salesByLot.set(row.ref, sale);
    }
  }

  const result = {
    lots: [], cash: totals.contribution + totals.sale - totals.expense - totals.withdrawal,
    profit: 0 - totals.expense, inventory: 0, stock: 0, withdrawn: totals.withdrawal, ownSales: 0,
  };
  for (const lot of rows) {
    if (!isLot(lot)) continue;
    const { sold, revenue } = salesByLot.get(lot.id) ?? { sold: 0, revenue: 0 };
    const costSold = lotCost(lot, sold);
    const stock = lot.qty - sold;
    result.lots.push({ ...lot, sold, stock, costSold, revenue });
    result.stock += stock;
    if (lot.type === 'purchase') {
      if (!lot.initial_stock) result.cash -= lot.amount;
      result.profit += revenue - costSold;
      result.inventory += lot.amount - costSold;
    } else {
      result.ownSales += revenue;
    }
  }
  return result;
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
