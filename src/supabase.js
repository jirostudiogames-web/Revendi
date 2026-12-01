import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key ? createClient(url, key) : null;

export async function loadMovements(userId, signal) {
  const result = [];
  const size = 500;
  let last;
  while (true) {
    let query = supabase.from('movements').select('id,type,date,amount,qty,name,price,note,ref,created_at,initial_stock,sales_channel_id')
      .eq('owner_id', userId).order('created_at').order('id').limit(size).abortSignal(signal);
    if (last) query = query.or(`created_at.gt.${last.created_at},and(created_at.eq.${last.created_at},id.gt.${last.id})`);
    const { data, error } = await query;
    if (error) throw error;
    result.push(...data);
    if (data.length < size) return result;
    last = data.at(-1);
  }
}

export async function saveMovements(rows) {
  const { error } = await supabase.from('movements').insert(rows.map(row => ({
    ...row, qty: row.qty ?? null, name: row.name ?? null, price: row.price ?? null, ref: row.ref ?? null,
    initial_stock: row.initial_stock ?? false,
    sales_channel_id: row.sales_channel_id ?? null,
  })));
  if (error) throw error;
}

export async function deleteLot(id) {
  const { error } = await supabase.rpc('revendi_delete_lot', { lot_id: id });
  if (error) throw error;
}
