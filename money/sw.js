/* MoneyGladiator: opens and takes purchases without signal. The page is always taken from the network first; the saved copy is used
   when there is no answer in 3 seconds. Requests to Supabase are never touched or stored here. */
const C = 'money-shell-2', ROOT = new URL(self.registration.scope).pathname;
const LIBS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const PRE = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@400;500;600;700&display=swap'];
const get = (u) => fetch(u, { mode: 'cors', credentials: 'omit' });
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then(async (c) => {
  const r = await fetch('./', { cache: 'no-cache' }).catch(() => null);
  if (r && r.ok) { const t = await r.clone().text(); await c.put('./', r); const m = t.match(/calc\.js\?v=\w+/); if (m) await c.add(m[0]).catch(() => {}); }
  await Promise.all(PRE.map((u) => get(u).then((x) => (x.ok ? c.put(u, x) : null)).catch(() => {})));
}).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('money-shell-') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
/* a new page is saved only together with its own calc.js, so that the copy always works as a pair */
async function keep(r) { const c = await caches.open(C), t = await r.clone().text(), m = t.match(/calc\.js\?v=\w+/); if (m && !(await c.match(m[0]))) { const x = await fetch(m[0]); if (!x.ok) return; await c.put(m[0], x); } await c.put('./', r); }
async function page(req, e) {
  const net = fetch(req).then((r) => { if (r.ok) e.waitUntil(keep(r.clone()).catch(() => {})); return r; }); net.catch(() => {});
  const saved = () => caches.open(C).then((c) => c.match('./')), late = new Promise((res) => setTimeout(async () => { const h = await saved(); if (h) res(h); }, 3000));
  try { return await Promise.race([net, late]); } catch (x) { const h = await saved(); if (h) return h; throw x; }
}
async function lib(q, own) { const c = await caches.open(C), hit = await c.match(q.url); if (hit && own) return hit; const net = (own ? fetch(q) : get(q.url)).then((r) => { if (r.ok) c.put(q.url, r.clone()); return r; }); if (hit) { net.catch(() => {}); return hit; } return net.catch((x) => { if (own) throw x; return fetch(q); }); }
self.addEventListener('fetch', (e) => {
  const q = e.request; if (q.method !== 'GET') return; const u = new URL(q.url);
  if (u.origin === self.location.origin) { if (q.mode === 'navigate') { if (u.pathname === ROOT || u.pathname === ROOT + 'index.html') e.respondWith(page(q, e)); return; } if (u.pathname === ROOT + 'calc.js') e.respondWith(lib(q, true)); return; }
  if (LIBS.includes(u.hostname)) e.respondWith(lib(q, false));
});
