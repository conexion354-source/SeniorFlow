// SeniorFlow en Hostinger: permite instalar la app, sin guardar archivos en caché.
// Versión: __SF_VERSION__
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:system-ui;padding:32px;text-align:center"><h2>Sin conexión</h2><p>SeniorFlow necesita internet. Revisá la conexión y volvé a intentar.</p><button onclick="location.reload()">Reintentar</button></body>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
