const CACHE_NAME = 'seniorflow-flyer-gestion-20261221-224';
const ASSETS = [
  './',
  './index.html',
  './stock-app.html',
  './stock-app.js?v=seniorflow-stock-mobile-20260807-08',
  './app.js?v=seniorflow-flyer-gestion-20261221-224',
  './firebase-config.js?v=seniorflow-online-firestore-20260825-36',
  './manifest.json',
  './manifest-stock-app.json?v=seniorflow-stock-mobile-20260807-08',
  './sw-stock-app.js?v=seniorflow-stock-mobile-20260807-08',
  './ofertas.html?v=seniorflow-flyer-gestion-20260903-51',
  './oferta-template-base.jpg',
  './logo-empresa-mundoled.png',
  './logo-ofertas-mundoled-white.png',
  './icons/stock-app.svg',
  './icons/stock-app-192.png',
  './icons/stock-app-512.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/sf-mark.png',
  './assets/seniorflow-white.png',
  './sf-fluent.css?v=sf-fluent-20261214-199',
  './tailwind-sf.css?v=tw-20261214-196'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(ASSETS.map((asset) => cache.add(asset)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
    const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clientes.forEach((cliente) => cliente.postMessage({ type: 'SENIORFLOW_UPDATE_READY', version: CACHE_NAME }));
  })());
});

self.addEventListener('message', (event) => {
  if (event?.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const esShellDinamico = (
    url.pathname.endsWith('/app.js')
    || url.pathname.endsWith('/stock-app.js')
    || url.pathname.endsWith('/firebase-config.js')
    || url.pathname.endsWith('/index.html')
    || url.pathname.endsWith('/stock-app.html')
    || url.pathname.endsWith('/manifest-stock-app.json')
    || url.pathname.endsWith('/ofertas.html')
    || url.pathname === '/'
  );

  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(event.request, { cache: 'no-store' });
        const cache = await caches.open(CACHE_NAME);
        if (fresh.ok) cache.put(
          url.pathname.endsWith('/stock-app.html')
            ? './stock-app.html'
            : url.pathname.endsWith('/ofertas.html')
              ? './ofertas.html?v=seniorflow-flyer-gestion-20260903-51'
              : './index.html',
          fresh.clone()
        );
        return fresh;
      } catch {
        return (await caches.match(event.request))
          || (await caches.match(url.pathname.endsWith('/stock-app.html')
            ? './stock-app.html'
            : url.pathname.endsWith('/ofertas.html')
              ? './ofertas.html?v=seniorflow-flyer-gestion-20260903-51'
              : './index.html'));
      }
    })());
    return;
  }

  if (esShellDinamico) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(event.request, { cache: 'no-store' });
        const cache = await caches.open(CACHE_NAME);
        if (fresh.ok) cache.put(event.request, fresh.clone());
        return fresh;
      } catch {
      return (await caches.match(event.request))
        || (await caches.match(url.pathname.endsWith('/firebase-config.js')
          ? './firebase-config.js?v=seniorflow-online-firestore-20260825-36'
          : url.pathname.endsWith('/stock-app.js')
            ? './stock-app.js?v=seniorflow-stock-mobile-20260807-08'
            : url.pathname.endsWith('/ofertas.html')
            ? './ofertas.html?v=seniorflow-flyer-gestion-20260903-51'
            : './app.js?v=seniorflow-flyer-gestion-20261221-224'));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    const cache = await caches.open(CACHE_NAME);
    if (response.ok) cache.put(event.request, response.clone());
    return response;
  })());
});
