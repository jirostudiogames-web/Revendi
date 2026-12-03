import { supabase } from '../../shared/api/supabase';

const fields = 'id,name,archived';
const table = 'revendi_sales_channels';
const demoStorage = 'revendi.demo.salesChannels';

export async function fetchSalesChannels(userId, signal) {
  const channels = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    let query = supabase.from(table).select(fields).eq('owner_id', userId)
      .order('id').range(offset, offset + pageSize - 1);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    channels.push(...data);
    if (data.length < pageSize) return channels;
  }
}

export async function persistSalesChannel(userId, id, updates) {
  const channels = supabase.from(table);
  const query = id ? channels.update(updates).eq('owner_id', userId).eq('id', id)
    : channels.insert({ id: crypto.randomUUID(), name: updates.name });
  const { data, error } = await query.select(fields).single();
  if (error?.code === '23505') throw new Error('Ya tienes un canal con ese nombre.');
  if (error) throw error;
  return data;
}

export const sortSalesChannels = items => [...items].sort((a, b) => a.name.localeCompare(b.name, 'es'));

export function readDemoChannels() {
  try {
    const channels = JSON.parse(localStorage.getItem(demoStorage));
    return Array.isArray(channels) ? sortSalesChannels(channels) : [];
  } catch {
    return [];
  }
}

export function writeDemoChannels(channels) {
  try { localStorage.setItem(demoStorage, JSON.stringify(channels)); }
  catch { throw new Error('El navegador no pudo guardar el canal.'); }
}
