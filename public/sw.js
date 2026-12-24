const CACHE = 'cj-__VERSION__';
const ARCHIVOS = __ARCHIVOS__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/salud') return;
  const clave = e.request.mode === 'navigate' ? '/index.html' : u.pathname;
  e.respondWith(caches.match(clave).then((r) => r || fetch(e.request)));
});

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* aviso sin contenido */ }
  e.waitUntil(self.registration.showNotification(m.titulo || 'ComprasJuntos', {
    body: m.cuerpo || 'Hay cambios en la lista de la compra.', lang: 'es',
    icon: '/iconos/icono-192.png', badge: '/iconos/insignia-96.png', vibrate: [120, 60, 120],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('/'))));
});
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    const s = e.newSubscription || await self.registration.pushManager.subscribe(e.oldSubscription.options);
    await fetch('/api/suscripcion', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ suscripcion: s }) });
  })());
});
