// Service worker mínimo: solo permite instalar la app. No guarda nada en caché
// (los datos y el código siempre vienen de la red).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
