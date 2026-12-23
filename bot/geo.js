// @ts-nocheck
import { STATE_NAMES, NAME2ST, CENTROID, parseCityState, ERIE, ONT, inPoly, viaCanada, polyDec, osrmUrl, hav } from './hub.js';
export async function getJson(url, ms = 9000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'OwnerGladiatorBot/1.0 (ownergladiator.github.io)' } }); if (!r.ok) throw new Error('http ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
const GEO = new Map();
async function byZip(z) { try { const p = (await getJson('https://api.zippopotam.us/us/' + z))?.places?.[0]; if (p) return { city: p['place name'], st: p['state abbreviation'], zip: z, lat: +p.latitude, lon: +p.longitude }; } catch { /* next way */ } return null; }
async function byCity(city, st) {
  const j = await getJson('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=30&language=en&format=json');
  const res = (j?.results || []).filter((r) => r.country_code === 'US'), pick = st ? res.find((r) => r.admin1 === STATE_NAMES[st]) : res[0];
  if (!pick) return null; const code = st || NAME2ST[String(pick.admin1 || '').toLowerCase()] || '';
  return { city: pick.name, st: code, zip: '', lat: pick.latitude, lon: pick.longitude };
}
/* the same lookup as in the Hub: ZIP first, then the city, then the middle of the state */
export async function place(raw) {
  raw = String(raw || '').replace(/\s+/g, ' ').trim(); if (!raw) return null;
  const key = raw.toLowerCase(); if (GEO.has(key)) return GEO.get(key);
  let res = null; const z = raw.match(/(\d{5})(?:-\d{4})?\s*$/), rest = z ? raw.replace(/[\s,]*\d{5}(?:-\d{4})?\s*$/, '').trim() : raw, ps = parseCityState(rest);
  if (z) { res = await byZip(z[1]); if (res && ps.st && res.st !== ps.st) res = null; if (res && ps.city) res.city = ps.city === ps.city.toUpperCase() ? ps.city.toLowerCase().replace(/(^|[\s\-.])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : ps.city; }
  if (!res && ps.city) { try { res = await byCity(ps.city.replace(/\bSt\.?\s/i, 'St. '), ps.st) || await byCity(ps.city, ps.st); } catch { res = null; } }
  if (!res && ps.st && CENTROID[ps.st]) res = { city: ps.city || '', st: ps.st, zip: '', lat: CENTROID[ps.st][0], lon: CENTROID[ps.st][1], approx: true };
  if (res) { res.label = res.city ? res.city + ', ' + res.st : res.st; GEO.set(key, res); }
  return res;
}
const RT = new Map();
export async function road(a, b, full = false) {
  if (!a || !b) return null; const k = [a.lat, a.lon, b.lat, b.lon].map((x) => (+x).toFixed(3)).join() + full; if (RT.has(k)) return RT.get(k);
  const url = (l) => osrmUrl(l).replace('overview=simplified', full ? 'overview=full' : 'overview=simplified');
  try {
    let r = (await getJson(url([a, b]), 12000))?.routes?.[0]; if (!r || !isFinite(r.distance)) throw new Error('no route'); let line = polyDec(r.geometry);
    if (viaCanada(line) && !inPoly(+a.lon, +a.lat, ONT) && !inPoly(+b.lon, +b.lat, ONT)) { try { const r2 = (await getJson(url([a, ERIE, b]), 12000))?.routes?.[0], l2 = r2 && polyDec(r2.geometry); if (r2 && !viaCanada(l2)) { r = r2; line = l2; } } catch { /* keep the first */ } }
    const o = { mi: Math.round(r.distance / 1609.344), line, approx: !!(a.approx || b.approx) }; RT.set(k, o); return o;
  } catch { return { mi: Math.round(hav(a, b) * 1.2), line: [[+a.lon, +a.lat], [+b.lon, +b.lat]], approx: true, est: true }; }
}
/* miles between two places; near ones count as no trip, as in the Hub */
export async function miles(a, b) { if (!a || !b) return null; if (hav(a, b) < 8) return { mi: 0, approx: false }; return await road(a, b); }

/* ---------- time zones ---------- */
const ST_TZ = { E: 'CT DE DC FL GA IN KY ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV', C: 'AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI', M: 'CO ID MT NM UT WY', P: 'CA NV OR WA' };
const TZN = { E: 'America/New_York', C: 'America/Chicago', M: 'America/Denver', P: 'America/Los_Angeles' };
export function tzGuess(g) { const st = g?.st || ''; if (st === 'AZ') return 'America/Phoenix'; if (st === 'AK') return 'America/Anchorage'; if (st === 'HI') return 'Pacific/Honolulu'; for (const k in ST_TZ) if (ST_TZ[k].split(' ').includes(st)) return TZN[k]; return ''; }
const TZC = new Map();
export async function tzOf(g) {
  if (!g || g.lat == null) return ''; const k = (+g.lat).toFixed(1) + ',' + (+g.lon).toFixed(1); if (TZC.has(k)) return TZC.get(k);
  let z = ''; try { z = (await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${(+g.lat).toFixed(3)}&longitude=${(+g.lon).toFixed(3)}&daily=temperature_2m_min&forecast_days=1&timezone=auto`, 6000))?.timezone || ''; } catch { /* by state */ }
  z = z || tzGuess(g); if (z) TZC.set(k, z); return z;
}
export function localDT(tz, at = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/* the wall clock of a place as if it were UTC: the Hub's detention formulas work on it as is */
export const wall = (dt) => Date.parse(dt + ':00Z');

/* ---------- weather along the road ---------- */
export async function frost(line, from, to) {
  const pts = sample(line, 220).slice(0, 12); if (!pts.length) return null;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${pts.map((p) => p[1].toFixed(3)).join()}&longitude=${pts.map((p) => p[0].toFixed(3)).join()}&daily=temperature_2m_min&start_date=${from}&end_date=${to}&timezone=auto&temperature_unit=celsius`;
  let j = await getJson(u, 12000); if (!Array.isArray(j)) j = [j]; let best = null;
  j.forEach((x, i) => (x?.daily?.temperature_2m_min || []).forEach((v, d) => { if (v != null && (!best || v < best.t)) best = { t: v, day: x.daily.time[d], lat: pts[i][1], lon: pts[i][0] }; }));
  return best;
}
export function sample(line, step) {
  const o = []; let acc = step; for (let i = 0; i < line.length; i++) { if (i) acc += hav({ lon: line[i - 1][0], lat: line[i - 1][1] }, { lon: line[i][0], lat: line[i][1] }); if (acc >= step || i === line.length - 1) { o.push(line[i]); acc = 0; } } return o;
}
export async function nameOf(lat, lon) {
  try { const a = (await getJson(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=${lat}&lon=${lon}`, 7000))?.address || {}; const st = (a['ISO3166-2-lvl4'] || '').replace('US-', ''), c = a.city || a.town || a.village || a.hamlet || a.county || ''; return { st, label: c ? c + (st ? ', ' + st : '') : st }; } catch { return { st: '', label: '' }; }
}
/* miles from a point to the road */
export function toLine(lat, lon, line) {
  const kx = 69.17 * Math.cos(lat * Math.PI / 180), ky = 69.05; let b = 1e18;
  for (let i = 0; i < line.length - 1; i++) { const ax = (line[i][0] - lon) * kx, ay = (line[i][1] - lat) * ky, dx = (line[i + 1][0] - lon) * kx - ax, dy = (line[i + 1][1] - lat) * ky - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0, x = ax + t * dx, y = ay + t * dy, d = x * x + y * y; if (d < b) b = d; }
  return Math.sqrt(b);
}
