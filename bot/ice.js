// @ts-nocheck
import IG from './iceparse.js';
import { one } from './env.js';
import { getJson, place, nameOf } from './geo.js';
import { newCard } from './cards.js';
async function find(a) {
  if (a.kind === 'street') {
    try { const f = (await getJson('https://photon.komoot.io/api/?limit=1&lat=39&lon=-96&q=' + encodeURIComponent(a.q), 9000))?.features?.[0], p = f?.properties || {}; if (f && p.countrycode === 'US') return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], ax: p.type === 'house' ? 0 : 2 }; } catch { /* next */ }
    try { const r = (await getJson('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=us&limit=1&q=' + encodeURIComponent(a.q), 9000))?.[0]; if (r) return { lat: +r.lat, lon: +r.lon, ax: 0 }; } catch { /* next */ }
  }
  const g = await place(a.kind === 'street' ? (a.q.match(/,\s*([^,]+,\s*[A-Z]{2}\.?\s*(?:\d{5})?)\s*$/) || [])[1] || a.q : a.q); return g && !g.approx ? { lat: g.lat, lon: g.lon, ax: 10 } : null;
}
/* the same keys as the app's import, so that a channel exported later does not double the marks */
export function keyOf(m) { const o = m.forward_origin; if (o?.type === 'channel') return IG.chatKey(o.chat?.title || '', o.message_id); return 'p:' + IG.shortHash((m.text || m.caption || '') + '|' + (m.location ? m.location.latitude + ',' + m.location.longitude : '') + '|' + (o?.date || '')); }
export const isIceChat = (m) => /ice\s*locations|\bice\b/i.test(m.forward_origin?.chat?.title || m.forward_origin?.sender_chat?.title || '');
export const looksIce = (t) => /(^|[^a-z])(ice|айс\w*|cbp|border patrol|рейд\w*)([^a-z]|$)/i.test(t || '');
export async function iceCard(u, m, force = false) {
  const text = m.text || m.caption || '', links = [...(m.entities || []), ...(m.caption_entities || [])].map((e) => e.url).filter(Boolean); if (m.location) links.push(`https://maps.google.com/?q=${m.location.latitude.toFixed(6)},${m.location.longitude.toFixed(6)}`);
  const when = new Date(((m.forward_origin?.date || m.date) ?? Date.now() / 1000) * 1000), r = IG.fromMessage({ text, links, date: when, key: keyOf(m) }); let P = r.places;
  if (!P.length && r.addr) { const g = await find(r.addr.addr); if (g) P = [{ ...r.addr, ...g }]; } if (!P.length && force) { const g = await place(text); if (g && !g.approx) P = [{ title: text.slice(0, 90), state: g.st, kind: 'ice', text, date: when, key: keyOf(m), lat: g.lat, lon: g.lon, ax: 10 }]; } if (!P.length) return false;
  const marks = []; for (const p of P.slice(0, 40)) { let { title, state } = p; if ((!title || title === 'Отметка' || !state) && P.length < 6) { const nm = await nameOf(p.lat, p.lon); state = state || nm.st; if ((!title || title === 'Отметка') && nm.label) title = 'около ' + nm.label; } marks.push({ lat: +(+p.lat).toFixed(6), lon: +(+p.lon).toFixed(6), kind: p.kind === 'check' ? 'check' : 'ice', approx_km: Math.round(p.ax || 0), title: String(title || 'Отметка').slice(0, 160), state: String(state || '').slice(0, 12), note: String(p.text || '').slice(0, 2000), seen_at: when.toISOString(), source: 'telegram', src_key: p.key ? String(p.key).slice(0, 120) : null }); }
  await newCard(u, 'ice', { marks, here: !!m.location && !isIceChat(m) }); return true;
}
