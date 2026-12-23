/* OwnerGladiator Hub: opens without signal. The page is always taken from the network first; the saved copy is used only
   when there is no answer in 4 seconds. Requests to Supabase are never touched or stored here.
   Only the Hub's own page and files are handled; the other Gladiator apps (their own folders) are left alone. */
const C = 'hub-shell-1';
const ROOT = new URL(self.registration.scope).pathname;
const LIBS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const PRE = [
  'https://cdn.jsdelivr.net/npm/chart.js@4', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
  'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@400;500;600;700&display=swap'
];
const get = u => fetch(u, { mode: 'cors', credentials: 'omit' });
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(async c => {
    await c.add('./').catch(() => {});
    await Promise.all(PRE.map(u => get(u).then(r => r.ok ? c.put(u, r) : null).catch(() => {})));
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hub-shell-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function page(req) {
  const c = await caches.open(C);
  const net = fetch(req).then(r => { if (r.ok) c.put('./', r.clone()); return r; });
  net.catch(() => {});
  const late = new Promise(res => setTimeout(async () => { const h = await c.match('./'); if (h) res(h); }, 4000));
  try { return await Promise.race([net, late]); }
  catch (e) { const h = await c.match('./'); if (h) return h; throw e; }
}
async function lib(q, own) {
  const c = await caches.open(C), hit = await c.match(q.url);
  const net = (own ? fetch(q) : get(q.url)).then(r => { if (r.ok) c.put(q.url, r.clone()); return r; });
  if (hit) { net.catch(() => {}); return hit; }
  return net.catch(e => { if (own) throw e; return fetch(q); });
}
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return;
  const u = new URL(q.url);
  if (u.origin === self.location.origin) {
    if (q.mode === 'navigate') { if (u.pathname === ROOT || u.pathname === ROOT + 'index.html') e.respondWith(page(q)); return; }
    if (u.pathname === ROOT + 'map-us.json') e.respondWith(lib(q, true));
    return;
  }
  if (LIBS.includes(u.hostname)) e.respondWith(lib(q, false));
});
