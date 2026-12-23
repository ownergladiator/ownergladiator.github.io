/* PTI Gladiator: opens without signal. The page itself is always taken from the network first; the saved copy is used only
   when there is no answer in 4 seconds. Requests to Supabase (data, photos, sign-in) are never touched or stored here. */
const C = 'pti-shell-1';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'apple-touch-icon.png'];
const LIBS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pti-shell-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function page(req) {
  const c = await caches.open(C);
  const net = fetch(req).then(r => { if (r.ok) c.put('./', r.clone()); return r; });
  net.catch(() => {});
  const late = new Promise(res => setTimeout(async () => { const h = await c.match('./'); if (h) res(h); }, 4000));
  try { return await Promise.race([net, late]); }
  catch (e) { const h = await c.match('./'); if (h) return h; throw e; }
}
async function lib(req) {
  const c = await caches.open(C), hit = await c.match(req);
  const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
  if (hit) { net.catch(() => {}); return hit; }
  return net;
}
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return;
  const u = new URL(q.url);
  if (q.mode === 'navigate') { if (u.pathname.startsWith(new URL(self.registration.scope).pathname)) e.respondWith(page(q)); return; }
  if (LIBS.includes(u.hostname) || u.href.startsWith(self.registration.scope)) e.respondWith(lib(q));
});
