self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Revendi</title><h1>Sin conexión</h1><p>Vuelve a conectarte y recarga Revendi.</p></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )));
});

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { /* A notification must still be shown. */ }
  const notice = payload?.notification;
  event.waitUntil(Promise.all([
    self.registration.showNotification(notice?.title || 'Revendi', {
      body: notice?.body || 'Tienes una notificación nueva.',
      icon: new URL('icons/revendi-192.png', self.registration.scope).href,
    }),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(tabs => {
      for (const tab of tabs) tab.postMessage({ type: 'revendi-notification' });
    }),
  ]));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = self.registration.scope;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const current = tabs.find(tab => tab.url.startsWith(url));
    if (current) {
      current.postMessage({ type: 'revendi-notification-open' });
      await current.focus();
    } else await self.clients.openWindow(new URL('?avisos=1', url).href);
  })());
});
