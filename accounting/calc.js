/* Accounting Gladiator — the numbers (no DOM). Works in the browser and in Node tests.
   A document row (table ag_docs): kind = statement | invoice | expense | income, doc_date, amount, title, ref, category, data.
     statement: amount = Net Pay (what the carrier sent), data = what the PDF says (gross, deductions, loads, ded, fuel ...)
     invoice:   amount = grand total, data = jobs, fees, paid, vehKind ...
     expense / income: typed by hand, data = { vehKind, note } */
(function (G) {
'use strict';
var C = {};
function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
  return isNaN(n) ? 0 : n;
}
function r2(n) { return Math.round((+n + Number.EPSILON) * 100) / 100; }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function isISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseISO(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0); }
function today() { return iso(new Date()); }
function addDays(s, n) { var d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); }
/* what a person typed in a money field: "1,234.56", "1234,56", "$ 12" */
function parseMoney(s) {
  s = String(s == null ? '' : s).replace(/[\s$]/g, '').replace(/−/g, '-');
  if (!s) return NaN;
  if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/,/g, '');
  else if (/,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  var n = parseFloat(s);
  return isFinite(n) ? r2(n) : NaN;
}

var DED_KEYS = ['fuel', 'pct', 'ins', 'eld', 'tax', 'lease', 'escrow', 'advance', 'maint', 'other'];
var CATS = ['maint', 'parts', 'tires', 'equip', 'fuel', 'ins', 'pay', 'reg', 'tolls', 'phone', 'wash', 'office', 'road', 'other'];

/* the day a statement belongs to: the last delivery inside the period, else the end of the period */
function stDate(d) {
  d = d || {};
  if (isISO(d.lastDel) && (!isISO(d.periodEnd) || d.lastDel <= d.periodEnd) && (!isISO(d.periodStart) || d.lastDel >= d.periodStart)) return d.lastDel;
  return isISO(d.periodEnd) ? d.periodEnd : isISO(d.lastDel) ? d.lastDel : isISO(d.checkDate) ? d.checkDate : isISO(d.billDate) ? d.billDate : '';
}

/* one row, flattened for sums and lists */
function norm(r) {
  var d = r.data && typeof r.data === 'object' ? r.data : {}, k = r.kind;
  var o = { id: r.id, kind: k, date: String(r.doc_date || ''), amount: r2(num(r.amount)), title: r.title || '', ref: r.ref || '', cat: r.category || '',
    veh: d.vehKind || '', note: d.note || '', file: r.file_path || '', fileName: r.file_name || '', d: d, at: r.created_at || '' };
  if (k === 'statement') {
    o.net = o.amount; o.gross = r2(num(d.gross));
    o.ded = d.deductions != null ? r2(Math.abs(num(d.deductions))) : r2(o.gross - o.net);
    o.loadsN = Array.isArray(d.loads) && d.loads.length ? d.loads.length : Math.round(num(d.trips));
    var m = d.miles || {};
    o.miles = r2(num(m.total)); o.loaded = r2(num(m.loaded)); o.empty = r2(num(m.empty));
    o.dedBy = {}; var s = 0;
    DED_KEYS.forEach(function (key) { var v = d.dedBy ? num(d.dedBy[key]) : 0; if (v) { o.dedBy[key] = r2(v); s += v; } });
    if (Math.abs(s - o.ded) > 0.011) o.dedBy.other = r2((o.dedBy.other || 0) + o.ded - s);      /* edited by hand: keep the sum honest */
    var f = d.fuel || {};
    o.gal = num(f.diesel && f.diesel.gal); o.defGal = num(f.def && f.def.gal);
    o.fuelDiesel = r2(num(f.diesel && f.diesel.total)); o.fuelTotal = r2(num(f.total)); o.saved = r2(num(f.saved));
    o.fills = Array.isArray(f.tx) ? f.tx.filter(function (x) { return /diesel/i.test(x.product || ''); }).length : 0;
    o.pStart = d.periodStart || ''; o.pEnd = d.periodEnd || ''; o.check = d.checkDate || '';
  } else if (k === 'invoice') {
    o.total = o.amount; o.paid = d.paid !== false;
    o.labor = r2(num(d.labor)); o.parts = r2(num(d.parts)); o.fees = r2(num(d.feesTotal) + num(d.tax));
    if (!o.cat) o.cat = 'maint';
  } else if (k === 'expense') {
    if (!o.cat) o.cat = 'other';
  }
  return o;
}

function totals(list) {
  var t = { n: 0, stN: 0, invN: 0, expN: 0, incN: 0, gross: 0, ded: 0, net: 0, income: 0, service: 0, manual: 0, own: 0, profit: 0,
    miles: 0, loaded: 0, empty: 0, loads: 0, gal: 0, defGal: 0, fuelDiesel: 0, fuelTotal: 0, saved: 0, fills: 0,
    dedBy: {}, ownBy: {}, unpaid: 0, unpaidN: 0, labor: 0, parts: 0, fees: 0, truck: 0, trailer: 0, general: 0 };
  (list || []).forEach(function (o) {
    t.n++;
    if (o.kind === 'statement') {
      t.stN++; t.gross += o.gross; t.ded += o.ded; t.net += o.net; t.miles += o.miles; t.loaded += o.loaded; t.empty += o.empty; t.loads += o.loadsN;
      t.gal += o.gal; t.defGal += o.defGal; t.fuelDiesel += o.fuelDiesel; t.fuelTotal += o.fuelTotal; t.saved += o.saved; t.fills += o.fills;
      Object.keys(o.dedBy).forEach(function (k) { t.dedBy[k] = (t.dedBy[k] || 0) + o.dedBy[k]; });
    } else if (o.kind === 'income') { t.incN++; t.income += o.amount; }
    else {
      if (o.kind === 'invoice') { t.invN++; t.service += o.amount; t.labor += o.labor; t.parts += o.parts; t.fees += o.fees; if (!o.paid) { t.unpaid += o.amount; t.unpaidN++; } }
      else { t.expN++; t.manual += o.amount; }
      t.ownBy[o.cat] = (t.ownBy[o.cat] || 0) + o.amount;
      if (o.veh === 'truck') t.truck += o.amount; else if (o.veh === 'trailer') t.trailer += o.amount; else t.general += o.amount;
    }
  });
  t.own = t.service + t.manual;
  t.profit = t.net + t.income - t.own;
  ['gross', 'ded', 'net', 'income', 'service', 'manual', 'own', 'profit', 'miles', 'loaded', 'empty', 'fuelDiesel', 'fuelTotal', 'saved', 'unpaid', 'labor', 'parts', 'fees', 'truck', 'trailer', 'general']
    .forEach(function (k) { t[k] = r2(t[k]); });
  Object.keys(t.dedBy).forEach(function (k) { t.dedBy[k] = r2(t.dedBy[k]); });
  Object.keys(t.ownBy).forEach(function (k) { t.ownBy[k] = r2(t.ownBy[k]); });
  t.rpm = t.miles > 0 ? t.gross / t.miles : null;                 /* gross per mile, all miles */
  t.netPm = t.miles > 0 ? t.net / t.miles : null;
  t.profitPm = t.miles > 0 ? t.profit / t.miles : null;
  t.margin = t.gross > 0 ? t.profit / t.gross * 100 : null;
  t.netPct = t.gross > 0 ? t.net / t.gross * 100 : null;
  t.dedPct = t.gross > 0 ? t.ded / t.gross * 100 : null;
  t.mpg = t.gal > 0 && t.miles > 0 ? t.miles / t.gal : null;
  t.fuelPrice = t.gal > 0 ? t.fuelDiesel / t.gal : null;
  t.perLoad = t.loads > 0 ? t.gross / t.loads : null;
  t.dhPct = t.miles > 0 ? t.empty / t.miles * 100 : null;
  t.fuelPm = t.miles > 0 && t.dedBy.fuel ? t.dedBy.fuel / t.miles : null;
  return t;
}

/* where the gross went: the carrier's deductions, then the owner's own costs, then what is left */
function breakdown(t) {
  var out = [];
  DED_KEYS.forEach(function (k) { if (t.dedBy[k] > 0.005) out.push({ grp: 'ded', key: k, v: t.dedBy[k] }); });
  Object.keys(t.ownBy).sort(function (a, b) { return t.ownBy[b] - t.ownBy[a]; }).forEach(function (k) { if (t.ownBy[k] > 0.005) out.push({ grp: 'own', key: k, v: t.ownBy[k] }); });
  var base = t.gross + t.income;
  if (t.profit > 0.005) out.push({ grp: 'profit', key: 'profit', v: t.profit });
  out.forEach(function (x) { x.pct = base > 0 ? x.v / base * 100 : null; });
  return out;
}

/* ---------- periods ---------- */
function tripKey(n) { return String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, 60).toLowerCase(); }
/* trips (рейсы) come from OwnerGladiator Hub: the weeks that carry the same trip name.
   weeks: [{ week_end_date, tripName, weekFrom, weekTo, startDate, endDate }], draft: the week in progress (same fields) */
function trips(weeks, draft) {
  var by = {}, list = [];
  function add(w, live) {
    if (!w) return;
    var key = tripKey(w.tripName); if (!key) return;
    var b = isISO(w.weekTo) ? w.weekTo : isISO(w.endDate) ? w.endDate : isISO(w.week_end_date) ? w.week_end_date : '';
    var a = isISO(w.weekFrom) ? w.weekFrom : isISO(w.startDate) ? w.startDate : (b ? addDays(b, -7) : '');
    if (live && !b && a) b = addDays(a, 7);
    if (!a || !b) return;
    if (b < a) { var x = a; a = b; b = x; }
    var tr = by[key];
    if (!tr) { tr = by[key] = { id: key, name: String(w.tripName).replace(/\s+/g, ' ').trim(), a: a, b: b, weeks: 0, live: false }; list.push(tr); }
    if (a < tr.a) tr.a = a; if (b > tr.b) tr.b = b;
    tr.weeks++; if (live && !ended[key]) tr.live = true;
  }
  /* trips finished in the Hub with 🏁 are no longer "ongoing" */
  var ended = draft && draft.tripsEnded && typeof draft.tripsEnded === 'object' ? draft.tripsEnded : {};
  if (typeof ended === 'string') { try { ended = JSON.parse(ended) || {}; } catch (e) { ended = {}; } }
  var e2 = {}; Object.keys(ended).forEach(function (k) { e2[tripKey(k)] = ended[k]; }); ended = e2;
  (weeks || []).forEach(function (w) { add(w, false); });
  if (draft && tripKey(draft.tripName)) add(draft, true);
  list.sort(function (x, y) { return x.a < y.a ? -1 : x.a > y.a ? 1 : 0; });
  /* costs paid while getting ready (up to 3 weeks before leaving, never reaching into the previous trip) count for the trip */
  list.forEach(function (tr, i) {
    var from = addDays(tr.a, -21);
    if (i > 0 && list[i - 1].b >= from) from = addDays(list[i - 1].b, 1);
    tr.from = from > tr.a ? tr.a : from;
  });
  return list;
}
function inTrip(o, tr) {
  if (!o.date) return false;
  if (o.kind === 'statement') return o.date >= tr.a && o.date <= tr.b;
  return o.date >= tr.from && o.date <= tr.b;
}
function months(docs) { var s = {}; docs.forEach(function (o) { if (o.date) s[o.date.slice(0, 7)] = 1; }); return Object.keys(s).sort(); }
function years(docs) { var s = {}; docs.forEach(function (o) { if (o.date) s[o.date.slice(0, 4)] = 1; }); return Object.keys(s).sort(); }
/* per = { mode: 'all' | 'trip' | 'month' | 'year', id } */
function pick(docs, per, tripList) {
  if (!per || per.mode === 'all') return docs.slice();
  if (per.mode === 'trip') {
    var tr = null; (tripList || []).forEach(function (x) { if (x.id === per.id) tr = x; });
    return tr ? docs.filter(function (o) { return inTrip(o, tr); }) : [];
  }
  var n = per.mode === 'month' ? 7 : 4;
  return docs.filter(function (o) { return o.date.slice(0, n) === per.id; });
}
/* the rows of the table under the totals: by month for a year or all time, by statement inside a month or a trip */
function groupBy(list, keyFn) {
  var by = {}, keys = [];
  list.forEach(function (o) { var k = keyFn(o); if (k == null) return; if (!by[k]) { by[k] = []; keys.push(k); } by[k].push(o); });
  keys.sort();
  return keys.map(function (k) { return { key: k, t: totals(by[k]) }; });
}

C.num = num; C.r2 = r2; C.pad = pad; C.isISO = isISO; C.iso = iso; C.parseISO = parseISO; C.today = today; C.addDays = addDays; C.parseMoney = parseMoney;
C.DED_KEYS = DED_KEYS; C.CATS = CATS; C.stDate = stDate; C.norm = norm; C.totals = totals; C.breakdown = breakdown;
C.tripKey = tripKey; C.trips = trips; C.inTrip = inTrip; C.months = months; C.years = years; C.pick = pick; C.groupBy = groupBy;
G.AGCalc = C;
})(typeof window !== 'undefined' ? window : globalThis);
