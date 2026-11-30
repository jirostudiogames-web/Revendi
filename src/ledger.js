export const types = {
  contribution: 'Aportación', purchase: 'Compra', own: 'Artículo propio',
  sale: 'Venta', expense: 'Gasto', withdrawal: 'Retiro personal',
};
export const isLot = ({ type }) => type === 'purchase' || type === 'own';
export const money = cents => new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: 'MXN',
}).format(cents / 100);
export const unit = (amount, count) => Math.round(amount * 100) / (100 * count);
export const sum = rows => rows.reduce((total, row) => total + row.amount, 0);
export function lotCost(lot, qty, amount = lot.amount) {
  // Redondea a centavos con la misma regla de Postgres, sin errores de punto flotante.
  const pieces = BigInt(lot.qty);
  const total = BigInt(amount) * BigInt(qty);
  return Number((2n * total + pieces) / (2n * pieces));
}
export const today = () => new Date().toLocaleDateString('sv-SE');
export const prettyDate = date => new Intl.DateTimeFormat('es-MX', {
  day: 'numeric', month: 'short', year: 'numeric',
}).format(new Date(date + 'T12:00:00'));

export function summarize(rows) {
  const lots = rows.filter(isLot).map(lot => {
    const sales = rows.filter(row => row.type === 'sale' && row.ref === lot.id);
    const sold = sales.reduce((total, row) => total + row.qty, 0);
    const costSold = lotCost(lot, sold);
    return { ...lot, sold, stock: lot.qty - sold, costSold, revenue: sum(sales) };
  });
  const total = type => sum(rows.filter(row => row.type === type));
  const purchases = lots.filter(lot => lot.type === 'purchase');
  return {
    lots,
    cash: total('contribution') + total('sale') - sum(purchases.filter(lot => !lot.initial_stock)) - total('expense') - total('withdrawal'),
    profit: purchases.reduce((value, lot) => value + lot.revenue - lot.costSold, 0) - total('expense'),
    inventory: purchases.reduce((value, lot) => value + lot.amount - lot.costSold, 0),
    stock: lots.reduce((value, lot) => value + lot.stock, 0),
    withdrawn: total('withdrawal'),
    ownSales: lots.filter(lot => lot.type === 'own').reduce((value, lot) => value + lot.revenue, 0),
  };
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
