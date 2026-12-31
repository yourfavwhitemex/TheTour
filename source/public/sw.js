// Keeps the app opening with no signal. Scores themselves are saved in IndexedDB by the app.
const V = 'gf-__BUILD__', SHELL = __FILES__
// Everything without a version in its name comes straight from the server: a saved old page with new files is a broken app.
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => u.includes('/assets/') ? u : new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x.startsWith('gf-')).map(x => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /\/(rest|auth|realtime|storage|functions)\/v1\//.test(u.pathname)) return   // live scores are never answered from the saved copy
  const fresh = e.request.mode === 'navigate' || u.pathname.endsWith('/config.js')
  const save = r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(fresh ? u.pathname : e.request, c)) } return r }
  // open from the saved copy at once, and refresh it behind the scenes for next time
  if (fresh) { const net = fetch(e.request, { cache: 'no-cache' }).then(save); e.waitUntil(net.catch(() => {})); e.respondWith(caches.open(V).then(c => c.match(u.pathname).then(r => r || c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }))).then(r => r || net)) }
  else e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(save)))
})
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c.length ? c[0].focus() : self.clients.openWindow('./'))) })
