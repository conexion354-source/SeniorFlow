// SeniorFlow en Hostinger: sin caché de archivos, siempre se usa la última versión subida.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()));
