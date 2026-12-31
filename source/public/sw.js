// Keeps the app opening with no signal. Scores themselves are saved in IndexedDB by the app.
const V = 'gf-__BUILD__', SHELL = __FILES__
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x.startsWith('gf-')).map(x => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return
  const fresh = e.request.mode === 'navigate' || u.pathname.endsWith('/config.js')
  const save = r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(fresh ? u.pathname : e.request, c)) } return r }
  if (fresh) e.respondWith(Promise.race([fetch(e.request).then(save), new Promise((_, n) => setTimeout(n, 3500))]).catch(() => caches.match(u.pathname).then(r => r || caches.match('./index.html'))))
  else e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(save)))
})
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c.length ? c[0].focus() : self.clients.openWindow('./'))) })
