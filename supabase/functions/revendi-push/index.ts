import { createClient } from 'npm:@supabase/supabase-js@2';
import webPush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const json = (data: object, status = 200) => Response.json(data, { status, headers: cors });
const providers = new Set(['fcm.googleapis.com', 'android.googleapis.com', 'updates.push.services.mozilla.com']);

function validEndpoint(input: unknown) {
  if (typeof input !== 'string' || input.length > 2048) return false;
  try {
    const dest = new URL(input);
    const apple = /(^|\.)push\.apple\.com$/.test(dest.hostname);
    const windows = /(^|\.)notify\.windows\.com$/.test(dest.hostname);
    return dest.protocol === 'https:' && !dest.port && !dest.username && !dest.password &&
      !dest.hash && (providers.has(dest.hostname) || apple || windows);
  } catch { return false; }
}

async function getKeys() {
  let result = await admin.rpc('revendi_push_keys');
  if (result.error) throw result.error;
  if (!result.data) result = await admin.rpc('revendi_push_keys', { candidate: webPush.generateVAPIDKeys() });
  if (result.error || !result.data) throw new Error('Missing Web Push keys');
  return result.data as { publicKey: string; privateKey: string };
}

async function deliver(subscription: { endpoint: string; p256dh: string; auth: string; app_origin?: string }, title: string, message: string, vapid: { publicKey: string; privateKey: string }, topic: string) {
  let notification: Record<string, string> = { title, body: message };
  const origin = appOrigin(subscription.app_origin);
  if (origin) notification = { ...notification, navigate: origin + '/?avisos=1' };
  const payload = JSON.stringify(origin ? { web_push: 8030, notification } : { notification });
  const { endpoint, p256dh, auth } = subscription;
  if (!validEndpoint(endpoint)) return 400;
  const send = webPush.generateRequestDetails({ endpoint, keys: { p256dh, auth } }, payload, {
    TTL: 300, urgency: 'normal', topic, contentEncoding: 'aes128gcm',
    vapidDetails: { subject: url, ...vapid },
  });
  const headers = new Headers(send.headers as Record<string, string>);
  headers.delete('content-length');
  const response = await fetch(send.endpoint, {
    method: 'POST', headers, body: new Uint8Array(send.body), redirect: 'error', signal: AbortSignal.timeout(7000),
  });
  await response.body?.cancel();
  return response.status;
}

function appOrigin(input: unknown) {
  if (typeof input !== 'string') return null;
  try {
    const address = new URL(input);
    return address.protocol === 'https:' || (address.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(address.hostname))
      ? address.origin : null;
  } catch { return null; }
}

async function dispatchDaily() {
  const { data: batch, error } = await admin.rpc('revendi_claim_push');
  if (error) throw error;
  if (!batch.length) return 0;
  const vapid = await getKeys();
  // Send in small concurrent groups to keep the Edge Function within its runtime window.
  for (let offset = 0; offset < batch.length; offset += 10) {
    await Promise.allSettled(batch.slice(offset, offset + 10).map(async item => {
      const { data: subscriptions, error: subscriptionError } = await admin.from('push_subscriptions')
        .select('endpoint,p256dh,auth,app_origin').eq('owner_id', item.owner_id);
      if (subscriptionError) throw subscriptionError;
      const results = await Promise.allSettled(subscriptions.map(async sub => {
        const status = await deliver(sub, item.title, item.body, vapid, item.id.replaceAll('-', ''));
        if (status === 404 || status === 410) {
          await admin.from('push_subscriptions').delete().eq('owner_id', item.owner_id).eq('endpoint', sub.endpoint);
        }
        return status;
      }));
      // Once any device accepted it, avoid resending to that device on a retry.
      const statuses = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
      if (statuses.some(status => status >= 200 && status < 300) ||
          results.every(result => result.status === 'fulfilled' && [400, 404, 410].includes(result.value))) {
        await admin.from('revendi_inbox').update({ push_done_at: new Date().toISOString() }).eq('id', item.id);
      }
    }));
  }
  return batch.length;
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json({ message: 'Método no permitido.' }, 405);
  const cron = request.headers.get('x-revendi-cron');
  if (cron) {
    try {
      const { data, error } = await admin.rpc('revendi_daily_dispatch_allowed', { candidate: cron });
      if (error || !data) return json({ message: 'No autorizado.' }, 401);
      return json({ processed: await dispatchDaily() });
    } catch { return json({ message: 'No se pudo ejecutar el envío diario.' }, 500); }
  }
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({ message: 'Inicia sesión para continuar.' }, 401);
  try {
    const { data: { user }, error: authError } = await admin.auth.getUser(token);
    if (authError || !user) return json({ message: 'Inicia sesión para continuar.' }, 401);
    let body;
    try { body = JSON.parse(await request.text()); } catch { return json({ message: 'Solicitud inválida.' }, 400); }
    if (!body || typeof body !== 'object') return json({ message: 'Solicitud inválida.' }, 400);
    const { action, endpoint, keys } = body;
    const ownerId = user.id;
    const owned = () => admin.from('push_subscriptions');
    if (action === 'status') {
      const { publicKey } = await getKeys();
      let enabled = false;
      if (validEndpoint(endpoint)) {
        const { data, error } = await owned().select('endpoint').eq('owner_id', ownerId).eq('endpoint', endpoint).maybeSingle();
        if (error) throw error;
        enabled = !!data;
      }
      return json({ publicKey, enabled });
    }
    if (!validEndpoint(endpoint)) return json({ message: 'El servicio push de este navegador no es compatible.' }, 400);
    if (action === 'enable') {
      if (!/^[A-Za-z0-9_-]{87}$/.test(keys?.p256dh ?? '') || !/^[A-Za-z0-9_-]{22}$/.test(keys?.auth ?? '')) {
        return json({ message: 'La suscripción no es válida.' }, 400);
      }
      let timeZone = 'America/Mexico_City';
      try { timeZone = new Intl.DateTimeFormat('es-MX', { timeZone: body.timeZone }).resolvedOptions().timeZone; } catch { /* use the default */ }
      const { error } = await owned().upsert({ owner_id: ownerId, endpoint, p256dh: keys.p256dh, auth: keys.auth, app_origin: appOrigin(request.headers.get('origin')) });
      if (error) throw error;
      const preference = await admin.from('revendi_notification_preferences').upsert(
        { owner_id: ownerId, time_zone: timeZone }, { onConflict: 'owner_id', ignoreDuplicates: true },
      );
      if (preference.error) throw preference.error;
      return json({ enabled: true });
    }
    if (action === 'disable') {
      const { error } = await owned().delete().eq('owner_id', ownerId).eq('endpoint', endpoint);
      if (error) throw error;
      return json({ enabled: false });
    }
    if (action !== 'test') return json({ message: 'Acción no disponible.' }, 400);
    const { data: subscription, error } = await owned().update({ last_test_at: new Date().toISOString() })
      .eq('owner_id', ownerId).eq('endpoint', endpoint)
      .or('last_test_at.is.null,last_test_at.lt.' + new Date(Date.now() - 15_000).toISOString())
      .select('p256dh,auth,app_origin').maybeSingle();
    if (error) throw error;
    if (!subscription) return json({ message: 'Activa las notificaciones en este dispositivo o espera 15 segundos antes de repetir la prueba.' }, 409);
    const vapid = await getKeys();
    const title = 'Revendi';
    const message = '¡Llegó tu notificación de prueba! 🔔';
    const status = await deliver({ ...subscription, endpoint, app_origin: appOrigin(request.headers.get('origin')) ?? subscription.app_origin },
      title, message, vapid, crypto.randomUUID().replaceAll('-', ''));
    if (status === 404 || status === 410) {
      await owned().delete().eq('owner_id', ownerId).eq('endpoint', endpoint);
      return json({ message: 'La suscripción venció. Vuelve a activar las notificaciones.', expired: true }, 410);
    }
    if (status < 200 || status >= 300) {
      console.error('Push provider status:', status);
      return json({ message: 'El proveedor no aceptó la prueba. Intenta en un momento.' }, 502);
    }
    const inbox = await admin.from('revendi_inbox').insert({ owner_id: ownerId, kind: 'test', title, body: message })
      .select('id,kind,title,body,created_at,read_at').single();
    if (inbox.error) throw inbox.error;
    return json({ sent: true, notification: inbox.data });

  } catch {
    return json({ message: 'No se pudo completar la operación de notificaciones.' }, 500);
  }
});
