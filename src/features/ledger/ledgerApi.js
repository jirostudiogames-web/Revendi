import { supabase } from '../../shared/api/supabase';

const ledgerColumns = 'id,type,date,amount,qty,name,price,note,ref,created_at,initial_stock,sales_channel_id,unlimited_stock,order_cost,counts_as_profit';
const minimumPriceColumn = 'minimum_sale_price';

function missingMinimumPriceColumn(error) {
  return ['42703', 'PGRST204'].includes(error?.code) && error.message?.includes(minimumPriceColumn);
}

function minimumPriceUnavailable() {
  return new Error('El precio mínimo aún no está disponible. Falta actualizar la base de datos.');
}

export async function loadMovements(userId, signal) {
  const result = [];
  const size = 500;
  let last;
  let includeMinimumPrice = true;

  async function loadPage() {
    const columns = includeMinimumPrice ? ledgerColumns + ',' + minimumPriceColumn : ledgerColumns;
    let query = supabase.from('movements').select(columns)
      .eq('owner_id', userId).order('created_at').order('id').limit(size);
    if (signal) query = query.abortSignal(signal);
    if (last) query = query.or(`created_at.gt.${last.created_at},and(created_at.eq.${last.created_at},id.gt.${last.id})`);
    return query;
  }

  while (true) {
    let { data, error } = await loadPage();
    if (includeMinimumPrice && missingMinimumPriceColumn(error)) {
      includeMinimumPrice = false;
      ({ data, error } = await loadPage());
    }
    if (error) throw error;
    result.push(...data);
    if (data.length < size) return result;
    last = data.at(-1);
  }
}

export async function saveMovements(rows) {
  const { error } = await supabase.from('movements').insert(rows.map(({ minimum_sale_price, ...row }) => ({
    ...row, qty: row.qty ?? null, name: row.name ?? null, price: row.price ?? null, ref: row.ref ?? null,
    ...(minimum_sale_price == null ? {} : { minimum_sale_price }),
    initial_stock: row.initial_stock ?? false,
    sales_channel_id: row.sales_channel_id ?? null,
  })));
  if (missingMinimumPriceColumn(error)) throw minimumPriceUnavailable();
  if (error) throw error;
}

const editableMovement = row => ({
  date: row.date, amount: row.amount, qty: row.qty ?? null, note: row.note ?? '',
  ref: row.ref ?? null, sales_channel_id: row.sales_channel_id ?? null,
  order_cost: row.order_cost ?? 0, counts_as_profit: row.counts_as_profit ?? false,
});

export async function updateMovement(row, changes) {
  const { data, error } = await supabase.rpc('revendi_update_movement', {
    movement_id: row.id, expected: editableMovement(row), changes,
  });
  if (error) throw error;
  return data;
}

export async function updateLot(lot, changes) {
  const { name, date, type, qty, amount, price, note } = lot;
  const expected = { name, date, type, qty, amount, price, note,
    initial_stock: lot.initial_stock ?? false, minimum_sale_price: lot.minimum_sale_price ?? null };
  const { data, error } = await supabase.rpc('revendi_update_lot', {
    lot_id: lot.id, expected, changes,
  });
  if (error) throw error;
  return data;
}

export async function deleteLot(id) {
  const { error } = await supabase.rpc('revendi_delete_lot', { lot_id: id });
  if (error) throw error;
}
