// @ts-nocheck
import * as H from './hub.js';
import { sel, one, upd, ins, esc } from './env.js';
import { place, miles, localDT } from './geo.js';
const { num, isISO, addDaysISO, daysBetween } = H;
export const usd = (v, d) => { let n = num(v); const k = d ?? (Math.abs(n - Math.round(n)) > 0.004 ? 2 : 0); if (Math.abs(n) < 0.5 / 10 ** k) n = 0; return (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: k, maximumFractionDigits: k }); };
export const n0 = (v) => Math.round(num(v)).toLocaleString('en-US');
export const dm = (iso) => { const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '.' + p[1] : '—'; };
export const pl = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return n + ' ' + (y === 1 && x !== 11 ? a : y >= 2 && y <= 4 && (x < 12 || x > 14) ? b : c); };
export const blankLoad = (day) => ({ pickup: day, delivery: day, route: '', miles: 0, deadhead: 0, gross: 0, fromText: '', toText: '', fromGeo: null, toGeo: null, broker: '', loadNo: '', weight: 0, det: null, unpaid: false, partials: [] });
const clone = (x) => JSON.parse(JSON.stringify(x ?? null));

export async function getDraft(uid) {
  const r = await one('user_drafts', { user_id: uid, select: 'draft_json,updated_at' });
  const d = r?.draft_json || {}; if (!Array.isArray(d.loads)) d.loads = []; for (const k of ['fuelLogs', 'expenses', 'incomes', 'extras']) if (!Array.isArray(d[k])) d[k] = [];
  return { d, at: r?.updated_at || null };
}
/* change the current week safely: the write goes through only if nobody (the app on the phone) changed it since we read it */
export async function saveDraft(uid, fn) {
  for (let i = 0; i < 6; i++) {
    const { d, at } = await getDraft(uid); const out = await fn(d); if (out === false) return false;
    if (!d.loads.length) d.loads = [blankLoad(isISO(d.weekFrom) ? d.weekFrom : new Date().toISOString().slice(0, 10))];
    d.updatedAt = Date.now(); const now = new Date().toISOString();
    if (!at) { await ins('user_drafts', { user_id: uid, draft_json: d, updated_at: now }); return out ?? true; }
    if ((await upd('user_drafts', { user_id: uid, updated_at: 'eq.' + at, select: 'updated_at' }, { draft_json: d, updated_at: now })).length) return out ?? true;
  }
  throw new Error('draft busy');
}
export async function getWeeks(uid) {
  return (await sel('weekly_reports', { user_id: uid, select: 'id,week_end_date,full_payload', order: 'week_end_date.desc', limit: 300 })).map((r) => ({ ...(r.full_payload || {}), db_id: r.id, weekEndDate: r.week_end_date }));
}
export const stateOf = (d, weeks = []) => ({
  role: d.userRole === 'driver' ? 'driver' : 'owner', driverPct: num(d.driverPct) || 30, milesMode: d.milesMode === 'split' ? 'split' : 'simple', milesCalc: d.milesCalc === 'auto' ? 'auto' : 'manual', fuelMode: d.fuelMode === 'log' ? 'log' : 'mpg',
  loads: (d.loads || []).map((l) => H.brkSplit({ ...blankLoad(''), ...clone(l), partials: clone(l.partials) || [] })), fuel: clone(d.fuelLogs) || [], exps: clone(d.expenses) || [], incs: clone(d.incomes) || [], extras: clone(d.extras) || [],
  mpg: num(d.mpg) || 9, diesel: num(d.dieselPrice), label: d.weekLabel || '', trip: d.tripName || '', wFrom: isISO(d.weekFrom) ? d.weekFrom : '', wTo: isISO(d.weekTo) ? d.weekTo : '', detFree: d.detFree != null ? num(d.detFree) : 2, detRate: d.detRate != null ? num(d.detRate) : 50, archive: weeks, ed: null, goalKind: d.goalKind,
});
export const calcWeek = (d) => H.withState(stateOf(d), () => { const r = H.calc(); r.loads = clone(d.loads); return r; });
/* the same dates are the same week (the same rule is in the Hub and in Dispatch) */
export const sameWeek = (w, p) => (!!p.startDate && !!p.endDate && String(w.startDate || w.endDate || w.weekEndDate || '') === p.startDate && String(w.endDate || w.weekEndDate || '') === p.endDate) || (isISO(p.weekFrom) && isISO(p.weekTo) && w.weekFrom === p.weekFrom && w.weekTo === p.weekTo);
const sameSums = (w, p) => ['totalGross', 'totalMiles', 'netProfit'].every((k) => Math.abs(num(w[k]) - num(p[k])) < 0.5);
/* saved weeks + the one being filled in; a week changed after it was saved takes the place of the saved one, so it counts once */
export function allWeeks(d, weeks) {
  const p = calcWeek(d); if (!(num(p.totalGross) > 0)) return weeks.slice(); p.weekFrom = d.weekFrom || ''; p.weekTo = d.weekTo || '';
  if (weeks.some((w) => sameWeek(w, p) && sameSums(w, p))) return weeks.slice();
  p.db_id = 'live'; return [p, ...weeks.filter((w) => !sameWeek(w, p))];
}
/* the week on the Week page is in the archive already: new loads belong to a new week */
export const archived = (d, weeks) => isISO(d.weekFrom) && isISO(d.weekTo) && weeks.some((w) => w.db_id !== 'live' && sameWeek(w, { startDate: d.weekFrom, endDate: d.weekTo, weekFrom: d.weekFrom, weekTo: d.weekTo }));
export const real = (d) => (d.loads || []).map((l, i) => ({ l, i })).filter((x) => !H.isBlankLoad(x.l));
export const routeTxt = (l) => H.withState({}, () => H.loadLabel(l));
export const weekName = (d) => (isISO(d.weekFrom) && isISO(d.weekTo) ? dm(d.weekFrom) + '–' + dm(d.weekTo) : (d.weekLabel || 'текущая'));

/* which week a load belongs to: by its delivery day, as he keeps his weeks and as the carrier's statements go */
export function weekFit(d, o) {
  if (!isISO(d.weekFrom) || !isISO(d.weekTo)) return 'now'; const day = o.delivery || o.pickup; if (!isISO(day)) return 'now';
  return day > d.weekTo ? 'next' : day < d.weekFrom ? 'past' : 'now';
}
export function findByNo(d, no) {
  const k = H.noKey(no); if (!k) return null;
  for (const { l, i } of real(d)) { if (H.noKey(H.brkSplit({ broker: l.broker, loadNo: l.loadNo }).loadNo) === k) return { i, p: -1, x: l }; const ps = H.ptList(l); for (let p = 0; p < ps.length; p++) if (H.noKey(ps[p].loadNo) === k) return { i, p, x: ps[p] }; } return null;
}
export function inArchive(weeks, no) { const k = H.noKey(no); return k ? weeks.find((w) => w.db_id !== 'live' && (w.loads || []).some((l) => [l, ...H.ptList(l)].some((x) => H.noKey(H.brkSplit({ broker: x.broker, loadNo: x.loadNo }).loadNo) === k))) : null; }
const prevGeo = (d, i) => { for (let k = i - 1; k >= 0; k--) if (!H.isBlankLoad(d.loads[k])) return d.loads[k].toGeo || null; return d.startGeo?.lat != null ? d.startGeo : null; };
const insertAt = (d, pickup) => { let at = d.loads.length; while (at > 0 && String(d.loads[at - 1].pickup || '') > String(pickup || '')) at--; return at; };
/* where the truck will be before this pickup, and the empty miles from there */
export async function deadheadFor(d, o, geo) {
  const ls = { ...d, loads: d.loads.filter((l) => !H.isBlankLoad(l)) }, p = prevGeo(ls, insertAt(ls, o.pickup)); const r = p && geo ? await miles(p, geo) : null; return { from: p, mi: r ? r.mi : null, approx: !!r?.approx };
}
const det0 = (o, was) => {
  const x = clone(was) || {}; if (num(o.free) > 0) x.free = num(o.free); if (num(o.rate) > 0) x.rate = num(o.rate);
  for (const [k, day] of [['pu', o.pickup], ['de', o.delivery]]) { const ap = o.ap?.[k]; if (ap && ap.slice(0, 10) === day) x[k] = { ...(x[k] || {}), ap }; }
  return H.detOut({ det: x });
};
/* writes a read load into the week; returns what is needed to take it back */
export async function putLoad(d, o, t) {
  const g1 = await place(o.fromQ || o.from), g2 = await place(o.toQ || o.to);
  const set = (x, side, txt, g) => { if (!txt) return; x[side + 'Text'] = g?.city ? g.label : txt; x[side + 'Geo'] = g ? { city: g.city, st: g.st, zip: g.zip || '', lat: g.lat, lon: g.lon, label: g.label, ...(g.approx ? { approx: true } : {}) } : null; };
  if (t.mode === 'part' || (t.mode === 'upd' && t.p >= 0)) {
    const l = d.loads[t.i]; if (!l) throw new Error('gone'); l.partials = H.ptList(l); const was = t.mode === 'upd' ? clone(l.partials[t.p]) : null, x = was ? l.partials[t.p] : { fromText: '', toText: '', fromGeo: null, toGeo: null, miles: 0, pay: 0, broker: '', loadNo: '', unpaid: false, mAuto: true };
    if (o.gross > 0) x.pay = o.gross; if (o.broker) x.broker = o.broker; if (o.loadNo) x.loadNo = o.loadNo; set(x, 'from', o.from, g1); set(x, 'to', o.to, g2);
    if ((x.mAuto || !num(x.miles)) && l.fromGeo && l.toGeo && x.fromGeo && x.toGeo) { const m = async (a, b) => (await miles(a, b))?.mi || 0; x.miles = Math.max(0, Math.round(await m(l.fromGeo, x.fromGeo) + await m(x.fromGeo, x.toGeo) + await m(x.toGeo, l.toGeo) - await m(l.fromGeo, l.toGeo))); x.mAuto = true; }
    if (!was) l.partials.push(x); return { t: was ? 'ptupd' : 'pt', x: clone(x), was, key: [l.pickup, l.fromText, l.toText, l.loadNo].join('|') };
  }
  if (t.mode === 'upd') {
    const l = d.loads[t.i]; if (!l) throw new Error('gone'); const was = clone(l), moved = (o.from && o.from !== l.fromText) || (o.to && o.to !== l.toText);
    if (o.pickup) l.pickup = o.pickup; if (o.delivery) l.delivery = o.delivery; if (o.gross > 0) l.gross = o.gross; if (o.broker) l.broker = o.broker; if (o.loadNo) l.loadNo = o.loadNo; if (o.weight > 0) l.weight = o.weight; l.det = det0(o, l.det);
    if (moved) { set(l, 'from', o.from, g1); set(l, 'to', o.to, g2); l.route = [l.fromText, l.toText].filter(Boolean).join(' -> '); await fillMiles(d, t.i); }
    return { t: 'upd', x: clone(l), was };
  }
  if (d.loads.length && d.loads.every(H.isBlankLoad)) d.loads = [];
  const l = { ...blankLoad(o.pickup), delivery: o.delivery, gross: num(o.gross), broker: o.broker || '', loadNo: o.loadNo || '', weight: num(o.weight), det: det0(o, null) };
  set(l, 'from', o.from, g1); set(l, 'to', o.to, g2); l.route = [l.fromText, l.toText].filter(Boolean).join(' -> ');
  const at = insertAt(d, o.pickup), next = d.loads[at], old = next ? clone(next) : null; const pBefore = prevGeo(d, at); d.loads.splice(at, 0, l); await fillMiles(d, at);
  let nextWas = null;
  /* the load after it: its empty miles were counted from the drop that is no longer the previous one */
  if (next?.fromGeo && d.milesMode === 'split' && l.toGeo) { const e = pBefore ? (await miles(pBefore, next.fromGeo))?.mi : null; if (!num(next.deadhead) || (e != null && Math.abs(num(next.deadhead) - e) <= Math.max(5, e * 0.03))) { const m = await miles(l.toGeo, next.fromGeo); if (m) { next.deadhead = m.mi; nextWas = old; } } }
  return { t: 'new', x: clone(l), next: nextWas };
}
async function fillMiles(d, i) {
  const l = d.loads[i], p = prevGeo(d, i), a = l.fromGeo && l.toGeo ? await miles(l.fromGeo, l.toGeo) : null, b = p && l.fromGeo ? await miles(p, l.fromGeo) : null;
  if (d.milesMode === 'split') { if (a) l.miles = a.mi; if (b) l.deadhead = b.mi; } else if (a) l.miles = a.mi + (b ? b.mi : 0);
}
const same = (a, b) => ['pickup', 'fromText', 'toText', 'loadNo'].every((k) => String(a[k] || '') === String(b[k] || ''));
export function undoLoad(d, u) {
  if (u.t === 'new') { const i = d.loads.findIndex((l) => same(l, u.x)); if (i < 0) return false; d.loads.splice(i, 1); if (u.next) { const n = d.loads.find((l) => same(l, u.next)); if (n) n.deadhead = u.next.deadhead; } return true; }
  if (u.t === 'upd') { const i = d.loads.findIndex((l) => same(l, u.x)); if (i < 0) return false; d.loads[i] = u.was; return true; }
  const l = d.loads.find((x) => [x.pickup, x.fromText, x.toText, x.loadNo].join('|') === u.key); if (!l) return false; const p = H.ptList(l), i = p.findIndex((x) => ['fromText', 'toText', 'loadNo'].every((k) => String(x[k] || '') === String(u.x[k] || '')) && Math.abs(num(x.pay) - num(u.x.pay)) < 0.01); if (i < 0) return false;
  if (u.t === 'pt') p.splice(i, 1); else p[i] = u.was; return true;
}

/* ---------- fuel ---------- */
export const fuelDup = (d, o) => d.fuelLogs.some((f) => { const c = String(o.code || ''); if (c && f.code) return String(f.code) === c; return !!o.date && f.date === o.date && Math.abs(num(f.dieselGal) - num(o.dieselGal)) < 0.02 && Math.abs(num(f.dieselCost) - num(o.dieselCost)) < 0.02 && Math.abs(num(f.defCost) - num(o.defCost)) < 0.02; });
export const fuelRow = (f) => { const o = { loc: f.loc || '', dieselGal: num(f.dieselGal), dieselCost: num(f.dieselCost), defGal: num(f.defGal), defCost: num(f.defCost) }; if (isISO(f.date)) o.date = f.date; if (f.code) o.code = String(f.code); return o; };
export const sortFuel = (d) => { d.fuelLogs = d.fuelLogs.map((f, i) => ({ f, i })).sort((a, b) => String(a.f.date || '').localeCompare(String(b.f.date || '')) || a.i - b.i).map((x) => x.f); };

/* ---------- is a load worth taking: the Hub's own costs per mile ---------- */
export function evaluate(d, weeks, o) {
  return H.withState(stateOf(d, weeks), () => {
    const st = H.evStats(), mi = num(o.loaded) + num(o.dh), days = Math.max(1, num(o.days) || Math.ceil(mi / 550) || 1); if (!(mi > 0) || !(o.gross > 0)) return null;
    let k, c, target; const isD = d.userRole === 'driver';
    if (st) { k = isD ? (num(d.driverPct) || 30) / 100 : 1 - st.p; c = mi * (isD ? st.cpm : st.cpmNoPct); target = st.nrpm > 0.05 ? st.nrpm : 0.5; }
    else { const pct = (d.expenses || []).filter((e) => e.type === 'percent').reduce((a, e) => a + num(e.val), 0); k = 1 - pct / 100; c = mi / (num(d.mpg) || 9) * (num(d.dieselPrice) || 4); target = 1; }
    const net = o.gross * k - c, avgDay = H.evDayAvg(), HL = H.evHist(), A = H.rateOf(HL), nrpm = net / mi, day = net / days;
    const lv = (v, g) => (v >= g ? 2 : v >= g * 0.65 ? 1 : 0), sR = net <= 0 ? 0 : lv(nrpm, target), sD = avgDay > 0 ? (net <= 0 ? 0 : lv(day, avgDay)) : null;
    const cls = net <= 0 ? 'r' : sD == null ? ['r', 'y', 'g'][sR] : sR === 2 && sD >= 1 ? 'g' : sR + sD <= 1 ? 'r' : 'y';
    return { mi, days, net, nrpm, day, target, avgDay, A, cls, gross: o.gross, pct: (1 - k) * 100, cost: c, cpm: c / mi, minG: (target * mi + c) / k, rpm: o.gross / mi, market: H.evMarket(o.toGeo, HL), broker: H.evBroker(o.broker, HL), n: st?.n || 0 };
  });
}

/* ---------- totals over any set of weeks ---------- */
export function sumWeeks(ws) {
  const o = { weeks: ws.length, gross: 0, net: 0, miles: 0, loaded: 0, deadhead: 0, fuel: 0, expenses: 0, bonus: 0, days: 0, loads: 0, gal: 0 };
  for (const w of ws) { o.gross += num(w.totalGross); o.net += num(w.netProfit); o.miles += num(w.totalMiles); o.loaded += num(w.loadedMiles); o.deadhead += num(w.deadheadMiles); o.fuel += num(w.fuelCost); o.expenses += num(w.totalExpenses); o.bonus += num(w.bonusTotal); o.days += H.weekDays(w); o.loads += (w.loads || []).filter((l) => num(l.gross) > 0).length; o.gal += (w.fuelLogs || []).reduce((a, f) => a + num(f.dieselGal), 0); }
  for (const k of Object.keys(o)) o[k] = Math.round(o[k] * 100) / 100;
  o.gross_per_mile = o.miles ? +(o.gross / o.miles).toFixed(2) : 0; o.net_per_mile = o.miles ? +(o.net / o.miles).toFixed(2) : 0; o.net_per_day = o.days ? Math.round(o.net / o.days) : 0; o.mpg = o.gal ? +(o.miles / o.gal).toFixed(1) : null; return o;
}
export const wEnd = (w) => String(w.endDate || w.weekEndDate || ''), wStart = (w) => String(w.startDate || w.endDate || w.weekEndDate || '');
export { H, num, isISO, addDaysISO, daysBetween, localDT };
