import { supabase } from '../../shared/api/supabase';

export const resalePathId = 'mago-0-100k';
const wallpaperBucket = 'revendi-wallpapers';

export async function loadResalePath(userId, signal) {
  let levels = supabase.from('revendi_path_achievements')
    .select('level,chest_seen_at,revendi_path_levels!inner(has_chest)')
    .eq('user_id', userId).eq('path_id', resalePathId).order('level');
  let claims = supabase.from('revendi_path_claims').select('reward_id')
    .eq('user_id', userId).eq('path_id', resalePathId);
  let path = supabase.from('revendi_paths').select('title,end_profit').eq('id', resalePathId).single();
  if (signal) {
    path = path.abortSignal(signal);
    levels = levels.abortSignal(signal);
    claims = claims.abortSignal(signal);
  }
  const [progress, wallpapers, catalog] = await Promise.all([levels, claims, path]);
  if (progress.error || wallpapers.error || catalog.error) throw progress.error || wallpapers.error || catalog.error;
  return {
    path: catalog.data,
    highestLevel: progress.data.at(-1)?.level ?? 1,
    pending: progress.data.filter(item => item.revendi_path_levels.has_chest && !item.chest_seen_at).map(item => item.level),
    claimedWallpapers: wallpapers.data.map(item => item.reward_id),
  };
}

export async function markResaleChestsSeen(levels) {
  const { error } = await supabase.rpc('revendi_see_chests', { requested_path: resalePathId, seen_levels: levels });
  if (error) throw error;
}

export async function claimResaleWallpaper(id) {
  const { error } = await supabase.rpc('revendi_claim_wallpaper', { requested_path: resalePathId, requested_reward: id });
  if (error) throw error;
}

export async function downloadResaleWallpaper(id, format, filename) {
  const file = resalePathId + '/' + id + '/' + format + '.png';
  const { data, error } = await supabase.storage.from(wallpaperBucket).createSignedUrl(file, 60, { download: filename });
  if (error) throw new Error('No se pudo descargar el fondo. Intenta de nuevo.');
  const link = document.createElement('a');
  link.href = data.signedUrl;
  document.body.append(link);
  link.click();
  link.remove();
}
