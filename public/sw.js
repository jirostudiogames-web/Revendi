const build = null;
const scope = new URL(self.registration.scope);
// Cache the canonical URL. Cloudflare Pages redirects /index.html to /.
const shell = scope.href;
const assetRoot = new URL('assets/', scope).pathname;
const cachePrefix = 'revendi-shell-';
const cacheName = build && cachePrefix + build.version;

function expectedType(url) {
  const path = new URL(url).pathname;
  if (path.endsWith('.css')) return /text\/css/i;
  if (path.endsWith('.js')) return /(?:java|ecma)script/i;
  if (path.endsWith('.png')) return /image\/png/i;
  if (path.endsWith('.jpg')) return /image\/jpeg/i;
  return /text\/html/i;
}

async function precacheRelease() {
  const cache = await caches.open(cacheName);
  const files = [shell, ...build.assets.map(file => new URL(file, scope).href)];
  const results = await Promise.allSettled(files.map(async url => {
    const response = await fetch(url, { cache: 'reload', redirect: 'error' });
    if (!response.ok || !expectedType(url).test(response.headers.get('content-type'))) {
      throw new Error('Missing release file: ' + url);
    }
    if (url === shell && !(await response.clone().text()).includes(
      '<meta name="revendi-build" content="' + build.version + '"',
    )) {
      throw new Error('Revendi changed releases during installation');
    }
    await cache.put(url, response);
  }));
  const failure = results.find(result => result.status === 'rejected');
  if (failure) {
    await caches.delete(cacheName);
    throw failure.reason;
  }
}

self.addEventListener('install', event => {
  event.waitUntil(build ? precacheRelease() : self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    if (build) {
      const releases = (await caches.keys()).filter(name => name.startsWith(cachePrefix));
      // Keep the previous release available to tabs still running its code.
      const older = Math.max(0, releases.indexOf(cacheName) - 1);
      await Promise.all(releases.slice(0, older).map(name => caches.delete(name)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'revendi-apply-update') event.waitUntil(self.skipWaiting());
});

async function appPage(request) {
  if (build) {
    const cached = await caches.match(shell, { cacheName }).catch(() => undefined);
    if (cached && !cached.redirected) return cached;
  }
  try {
    return await fetch(request);
  } catch {
    return new Response(
      '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Revendi</title><h1>Sin conexión</h1><p>Vuelve a conectarte y recarga Revendi.</p><a href="">Reintentar</a></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

async function appAsset(request) {
  const cached = await caches.match(request).catch(() => undefined);
  if (cached && !cached.redirected) return cached;
  const response = await fetch(request);
  if (response.ok && !expectedType(request.url).test(response.headers.get('content-type'))) {
    return new Response('Archivo de Revendi no disponible', { status: 502 });
  }
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  if (request.mode === 'navigate' && url.pathname.startsWith(scope.pathname) &&
      !/\.[^/]+$/.test(url.pathname) && !url.pathname.startsWith(assetRoot)) {
    event.respondWith(appPage(request));
    return;
  }
  if (build && url.pathname.startsWith(assetRoot) &&
      (/\.(?:css|js)$/.test(url.pathname) || /\/(?:cofre-apertura|llave-cofre|market-(?:actors|plaza))-[^/]+\.(?:png|jpg)$/.test(url.pathname))) {
    event.respondWith(appAsset(request));
  }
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
