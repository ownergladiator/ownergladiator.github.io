// @ts-nocheck
/* Accounting Gladiator — reading documents (no DOM). Works in the browser and in Node tests.
   Input: the text pieces of a PDF with their positions (from pdf.js). Output: a plain object with what the document says.
   Known formats: a carrier settlement made by datatruck.io ("Truck Owner Settlement" + fuel card report)
   and a shop invoice made by Tekmetric ("Invoice for RO #"). Anything else comes back as type 'unknown' with best guesses. */
(function (G) {
'use strict';
var P = {};

/* ligature glyphs that pdf.js returns as private-use characters in datatruck.io statements */
var LIG = { '': 'ff', '': 'tt' };
function clean(s) {
  return String(s == null ? '' : s)
    .replace(/[-]/g, function (c) { return LIG[c] || ''; })
    .replace(/ﬀ/g, 'ff').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/ﬃ/g, 'ffi').replace(/ﬄ/g, 'ffl')
    .replace(/[   ]/g, ' ');
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function r2(n) { return Math.round((+n + Number.EPSILON) * 100) / 100; }
/* "$1,234.56", "-$5.00", "$-5.00", "(123.45)" -> number */
function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = String(v == null ? '' : v).replace(/[−–]/g, '-').trim();
  var neg = /^\(.*\)$/.test(s) || /^[^0-9]*-/.test(s);
  var n = parseFloat(s.replace(/[^0-9.]/g, ''));
  if (!isFinite(n)) return 0;
  return neg ? -n : n;
}
var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/* 10/26/2026, 10/31/26, 2026-10-31, Oct 31, 2026 -> 2026-10-31 ('' when there is no date) */
function isoDate(s) {
  s = String(s || '');
  var m = s.match(/(?:^|[^\d])(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/);
  if (m) {
    var y = +m[3], mo = +m[1], d = +m[2]; if (y < 100) y += 2000;
    return (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) ? y + '-' + pad(mo) + '-' + pad(d) : '';
  }
  m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = s.match(/\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (m && MONTHS[m[1].toLowerCase()]) return m[3] + '-' + pad(MONTHS[m[1].toLowerCase()]) + '-' + pad(+m[2]);
  return '';
}
function eq(a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); }
function grab(text, rx) { var m = text.match(rx); return m ? String(m[1]).trim() : ''; }

/* ---------- layout: pieces -> lines -> cells ---------- */
/* items: [{p: page (1..), s: text, x, y (from the top), w}] */
function layout(items) {
  var its = [];
  (items || []).forEach(function (it) {
    var s = clean(it.s);
    if (!s.trim()) return;
    its.push({ p: it.p || 1, s: s, x: +it.x || 0, y: +it.y || 0, w: +it.w || 0 });
  });
  its.sort(function (a, b) { return a.p - b.p || a.y - b.y || a.x - b.x; });
  var lines = [], cur = null;
  its.forEach(function (it) {
    if (!cur || cur.p !== it.p || it.y - cur.y > 2.5) { cur = { p: it.p, y: it.y, Y: it.p * 100000 + it.y, raw: [] }; lines.push(cur); }
    cur.raw.push(it);
  });
  lines.forEach(function (ln) {
    ln.raw.sort(function (a, b) { return a.x - b.x; });
    ln.cells = [];
    var c = null;
    ln.raw.forEach(function (it) {
      /* pieces that touch are one word split by the PDF (ligatures, "$" + amount) */
      if (c && it.x - (c.x + c.w) < 0.8 && Math.abs(it.y - c.y) < 1.5) { c.s += it.s; c.w = it.x + it.w - c.x; }
      else { c = { s: it.s, x: it.x, w: it.w, y: it.y, p: it.p, Y: it.p * 100000 + it.y }; ln.cells.push(c); }
    });
    ln.cells.forEach(function (x) { x.s = x.s.replace(/\s+/g, ' ').trim(); });
    ln.text = ln.cells.map(function (x) { return x.s; }).join(' ').replace(/\s+/g, ' ').trim();
    delete ln.raw;
  });
  return { lines: lines, text: lines.map(function (l) { return l.text; }).join('\n') };
}

/* a table header: the line that has a cell named `first` and cells for every name in `need` */
function findHeader(L, first, need, afterY) {
  for (var i = 0; i < L.lines.length; i++) {
    var ln = L.lines[i]; if (afterY && ln.Y <= afterY) continue;
    var k = -1;
    for (var j = 0; j < ln.cells.length; j++) if (eq(ln.cells[j].s, first)) { k = j; break; }
    if (k < 0) continue;
    var ok = (need || []).every(function (n) { return ln.cells.some(function (c) { return eq(c.s, n); }); });
    if (!ok) continue;
    return { Y: ln.Y, cols: ln.cells.slice(k).map(function (c) { return { name: c.s, x: c.x }; }) };
  }
  return null;
}
function colIndex(hdr, name) { for (var i = 0; i < hdr.cols.length; i++) if (eq(hdr.cols[i].name, name)) return i; return -1; }
/* rows under a header. Every row has one cell in the anchor column that passes anchorOk;
   the other cells (a cell may wrap onto 2-3 short lines) go to the nearest anchor. */
function tableRows(L, hdr, anchor, o) {
  o = o || {};
  var ai = colIndex(hdr, anchor), cols = hdr.cols, cells = [], stopLine = null;
  if (ai < 0) return { rows: [], stop: null };
  for (var i = 0; i < L.lines.length; i++) {
    var ln = L.lines[i]; if (ln.Y <= hdr.Y + 1) continue;
    if (o.stop && o.stop(ln, cols)) { stopLine = ln; break; }
    ln.cells.forEach(function (c) {
      var ci = -1;
      for (var k = 0; k < cols.length; k++) if (cols[k].x <= c.x + 2) ci = k;
      if (ci < 0 || eq(c.s, cols[ci].name)) return;          /* left of the table, or a repeated header */
      cells.push({ ci: ci, c: c });
    });
  }
  var anchors = cells.filter(function (q) { return q.ci === ai && (!o.anchorOk || o.anchorOk(q.c.s)); });
  var rows = anchors.map(function (a) { return { Y: a.c.Y, parts: [] }; });
  var maxDist = o.maxDist || 13;
  cells.forEach(function (q) {
    var best = -1, bd = 1e9;
    for (var k = 0; k < rows.length; k++) { var d = Math.abs(rows[k].Y - q.c.Y); if (d < bd) { bd = d; best = k; } }
    if (best < 0 || bd > maxDist) return;
    (rows[best].parts[q.ci] = rows[best].parts[q.ci] || []).push(q.c);
  });
  return {
    stop: stopLine,
    rows: rows.map(function (r) {
      var out = {};
      cols.forEach(function (col, ci) {
        var ps = (r.parts[ci] || []).sort(function (a, b) { return a.Y - b.Y || a.x - b.x; });
        out[col.name.toLowerCase()] = ps.map(function (c) { return c.s; }).join(' ').replace(/-\s+(?=\d)/g, '-').trim();
      });
      return out;
    })
  };
}
function isTotalLine(ln, cols) { return ln.cells.length && /^total:?$/i.test(ln.cells[0].s) && Math.abs(ln.cells[0].x - cols[0].x) < 6; }
var DATE_RX = /^\d{1,2}\/\d{1,2}\/(\d{4}|\d{2})\b/;
function isDateCell(s) { return DATE_RX.test(s); }
function isMoneyCell(s) { return /^-?\(?\$?-?[\d,]*\.\d{2}\)?$/.test(String(s).replace(/\s/g, '')); }

/* ---------- carrier settlement (datatruck.io) ---------- */
/* which bucket a deduction goes to: fuel, pct (the carrier's percent of gross), ins, eld, tax, lease, escrow, advance, maint, other */
function dedKey(type, desc) {
  var s = (String(type) + ' ' + String(desc)).toLowerCase(), t = String(type).toLowerCase();
  if (/fuel|def\b/.test(t)) return 'fuel';
  if (/from_gross|\d\s*%/.test(s) && !/fuel/.test(s)) return 'pct';
  if (/insur/.test(s)) return 'ins';
  if (/log\s*book|\beld\b|logbook/.test(s)) return 'eld';
  if (/escrow/.test(s)) return 'escrow';
  if (/lease|rent|truck payment|trailer payment/.test(s)) return 'lease';
  if (/advance|cash/.test(s)) return 'advance';
  if (/repair|maint|service|parts|tire/.test(s)) return 'maint';
  if (/tax|ifta|hut|toll|permit|ucr|irp|plate|registration/.test(s)) return 'tax';
  if (/fuel/.test(s)) return 'fuel';
  return 'other';
}
function parseStatement(L) {
  var T = L.text, o = { type: 'statement', warn: [] };
  o.company = grab(T, /MC number:\s*(.+?)\s+Units?:/) || grab(T, /Transaction Report\s*-\s*(.+)/);
  o.vendor = grab(T, /Vendor name:\s*(.+?)\s+ID:/) || grab(T, /Driver Name:\s*(.+?)\s+Settlement/);
  o.billId = grab(T, /\bID:\s*(\S+)/);
  o.unit = grab(T, /Unit Number:\s*(\S+)/) || grab(T, /Units?:\s*(\S+)/);
  o.settlementNo = grab(T, /Settlement Number:\s*(\S+)/);
  o.billDate = isoDate(grab(T, /Bill Date:\s*(\S+)/));
  o.periodStart = isoDate(grab(T, /Period Start:\s*(\S+)/));
  o.periodEnd = isoDate(grab(T, /Period End:\s*(\S+)/));
  o.checkDate = isoDate(grab(T, /Check Date:\s*(\S+)/));
  o.trips = parseInt(grab(T, /Trips:\s*(\d+)/), 10) || 0;
  o.gross = r2(num(grab(T, /Total gross bill:\s*(\S+)/)));
  var dedTxt = grab(T, /Deductions:\s*(\S+)/), netTxt = grab(T, /Net Pay:\s*(\S+)/) || grab(T, /Total net bill:\s*(\S+)/);
  o.deductions = r2(Math.abs(num(dedTxt)));
  o.net = r2(num(netTxt));
  o.hasNet = !!netTxt;

  /* loads */
  o.loads = [];
  var h = findHeader(L, 'Load number', ['DEL date', 'Gross']);
  if (h) {
    var tr = tableRows(L, h, 'DEL date', { anchorOk: isDateCell, stop: isTotalLine });
    o.loads = tr.rows.map(function (r) {
      return {
        no: r['load number'] || '', pu: r.pu || '', del: r.del || '', date: isoDate(r['del date']),
        loaded: r2(num(r['loaded miles'])), empty: r2(num(r['empty miles'])), miles: r2(num(r['total miles'])),
        gross: r2(num(r.gross)), pay: r2(num(r.payment))
      };
    });
  }
  o.miles = { loaded: 0, empty: 0, total: 0 };
  var lg = 0;
  o.loads.forEach(function (l) { o.miles.loaded += l.loaded; o.miles.empty += l.empty; o.miles.total += l.miles || (l.loaded + l.empty); lg += l.gross; });
  o.miles.loaded = r2(o.miles.loaded); o.miles.empty = r2(o.miles.empty); o.miles.total = r2(o.miles.total);

  /* what the bill is made of (normally one line: Total Gross) */
  o.bill = [];
  var hb = findHeader(L, 'Nature', ['Description', 'Total amount']);
  if (hb) o.bill = tableRows(L, hb, 'Total amount', { anchorOk: isMoneyCell, stop: isTotalLine }).rows.map(function (r) {
    return { nature: r.nature || '', desc: r.description || '', qty: num(r.quantity), rate: num(r.rate), total: r2(num(r['total amount'])) };
  });

  /* deductions */
  o.ded = [];
  var titleY = 0;
  L.lines.forEach(function (ln) { if (!titleY && ln.cells.length === 1 && eq(ln.cells[0].s, 'Deductions')) titleY = ln.Y; });
  var hd = findHeader(L, 'Type', ['Description', 'Total amount'], titleY) || findHeader(L, 'Type', ['Description', 'Total amount']);
  if (hd) o.ded = tableRows(L, hd, 'Total amount', { anchorOk: isMoneyCell, stop: isTotalLine }).rows.map(function (r) {
    var d = { type: r.type || '', desc: r.description || '', qty: num(r.quantity), rate: num(r.rate), total: r2(Math.abs(num(r['total amount']))) };
    d.key = dedKey(d.type, d.desc);
    return d;
  });
  var ds = 0; o.dedBy = {};
  o.ded.forEach(function (d) { ds += d.total; o.dedBy[d.key] = r2((o.dedBy[d.key] || 0) + d.total); });

  /* fuel card report */
  o.fuel = { from: '', to: '', tx: [], diesel: { gal: 0, total: 0 }, def: { gal: 0, total: 0 }, other: 0, total: 0, saved: 0 };
  var fm = T.match(/Date:\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})/);
  if (fm) { o.fuel.from = isoDate(fm[1]); o.fuel.to = isoDate(fm[2]); }
  var hf = findHeader(L, 'Date', ['Product', 'Qty', 'Total']);
  if (hf) {
    o.fuel.tx = tableRows(L, hf, 'Date', { anchorOk: isDateCell }).rows.map(function (r) {
      var tm = String(r.date || '').match(/(\d{1,2}:\d{2}\s*[AP]M)/i);
      return {
        date: isoDate(r.date), time: tm ? tm[1].replace(/\s/g, '') : '', loc: r.location || '', city: r.city || '', state: r.state || '',
        product: r.product || '', qty: num(r.qty), amt: r2(num(r['gross amt'])), saved: r2(num(r.saved)), total: r2(num(r.total))
      };
    }).filter(function (x) { return x.date && (x.total || x.qty); });
    o.fuel.tx.forEach(function (x) {
      var b = /diesel/i.test(x.product) ? o.fuel.diesel : /def/i.test(x.product) ? o.fuel.def : null;
      if (b) { b.gal += x.qty; b.total += x.total; } else o.fuel.other += x.total;
      o.fuel.total += x.total; o.fuel.saved += x.saved;
    });
    ['diesel', 'def'].forEach(function (k) { o.fuel[k].gal = Math.round(o.fuel[k].gal * 1000) / 1000; o.fuel[k].total = r2(o.fuel[k].total); });
    o.fuel.other = r2(o.fuel.other); o.fuel.total = r2(o.fuel.total); o.fuel.saved = r2(o.fuel.saved);
  }

  /* fill gaps and check that the document adds up */
  if (!o.gross && lg) o.gross = r2(lg);
  if (!o.deductions && ds) o.deductions = r2(ds);
  if (!o.hasNet) o.net = r2(o.gross - o.deductions);
  delete o.hasNet;
  if (!o.trips) o.trips = o.loads.length;
  var dates = o.loads.map(function (l) { return l.date; }).filter(Boolean).sort();
  o.firstDel = dates[0] || ''; o.lastDel = dates[dates.length - 1] || '';
  /* the day this statement belongs to: the last delivery, else the end of the period */
  o.date = o.lastDel && (!o.periodEnd || o.lastDel <= o.periodEnd) ? o.lastDel : (o.periodEnd || o.lastDel || o.billDate || o.checkDate || '');
  if (o.loads.length && Math.abs(lg - o.gross) > 0.011) o.warn.push('loads');
  if (o.ded.length && Math.abs(ds - o.deductions) > 0.011) o.warn.push('ded');
  if (Math.abs(o.gross - o.deductions - o.net) > 0.011) o.warn.push('net');
  if (!o.loads.length) o.warn.push('noloads');
  if (!o.date) o.warn.push('nodate');
  o.ref = o.settlementNo || o.billId || '';
  return o;
}

/* ---------- shop invoice (Tekmetric) ---------- */
var KIND = { labor: 'labor', parts: 'part', part: 'part', fee: 'fee', fees: 'fee', sublet: 'sublet', sublets: 'sublet', tire: 'tire', tires: 'tire', discount: 'discount', discounts: 'discount' };
var MONEY = '-?\\$\\s?-?[\\d,]*\\.\\d{2}';
var RX_FULL = new RegExp('^(.*?)\\s+(-?\\d+(?:\\.\\d+)?)\\s*(hrs?)?\\s+(' + MONEY + ')\\s+(' + MONEY + ')$', 'i');
var RX_SHORT = new RegExp('^(.*?)\\s+(' + MONEY + ')$');
function vehKindOf(v) { return !v ? '' : /trailer|gooseneck|flatbed|dry van|reefer|step ?deck|lowboy/i.test(v) ? 'trailer' : 'truck'; }
function parseInvoice(L) {
  var T = L.text, o = { type: 'invoice', warn: [] };
  o.ro = grab(T, /Invoice for RO\s*#\s*(\w+)/i) || grab(T, /\bRO\s*#\s*(\d+)/);
  o.shop = grab(T, /^(.+?)\s+-\s+RO#\s*\w+\s+Printed on/m);
  if (!o.shop && L.lines.length && L.lines[0].cells.length) o.shop = L.lines[0].cells[0].s;
  o.date = isoDate(grab(T, /Posted Date:\s*([^\n]+)/)) || isoDate(grab(T, /Date Created:\s*([^\n]+)/)) || isoDate(grab(T, /Time-In:\s*([^\n]+)/));
  o.posted = /Posted Date:/.test(T);
  o.client = grab(T, /Client:\s*([^\n]+)/);
  o.vehicle = grab(T, /Vehicle:\s*([^\n]+)/);
  o.vin = grab(T, /VIN:\s*([A-HJ-NPR-Z0-9]{11,17})/);
  o.unit = grab(T, /Unit #:\s*(\S+)/);
  o.advisor = grab(T, /Service Advisor:\s*([^\n]+)/);
  o.vehKind = vehKindOf(o.vehicle);

  o.jobs = []; o.fees = [];
  var job = null, kind = '', inFees = false, last = null, started = false;
  for (var i = 0; i < L.lines.length; i++) {
    var ln = L.lines[i], s = ln.text, x0 = ln.cells[0].x, m;
    if (started && /^(PLEASE SEND|Work Authorization|Total Jobs:|Payment History)|Warranty Statement|\bPrinted on\b/i.test(s)) {
      if (/Printed on/i.test(s)) continue;          /* page footer: the list may go on overleaf */
      break;
    }
    if (x0 < 70 && (m = s.match(/^(\d{1,2})\s+-\s+(.+)$/))) { job = { name: m[2], tech: '', lines: [], total: 0 }; o.jobs.push(job); started = true; inFees = false; kind = ''; last = null; continue; }
    if (x0 < 70 && /^RO Fees$/i.test(s)) { inFees = true; started = true; job = null; kind = 'fee'; last = null; continue; }
    if (!started) continue;
    if ((m = s.match(/^Tech:\s*(.+)$/i)) && job) { job.tech = m[1]; continue; }
    if (/Approved on|Declined on/i.test(s)) { if (job && (m = s.match(new RegExp('(' + MONEY + ')$')))) job.total = r2(num(m[1])); if (/Declined/i.test(s) && job) job.declined = true; last = null; continue; }
    if (/^Subtotal\b/i.test(s)) { last = null; continue; }
    var body = s;
    if ((m = s.match(/^([A-Za-z]{3,9}):\s*(.*)$/)) && KIND[m[1].toLowerCase()]) { kind = KIND[m[1].toLowerCase()]; body = m[2]; }
    var it = null;
    if ((m = body.match(RX_FULL))) it = { kind: kind || 'part', desc: m[1], qty: num(m[2]), unit: m[3] ? 'hrs' : '', price: r2(num(m[4])), total: r2(num(m[5])) };
    else if ((m = body.match(RX_SHORT))) it = { kind: kind || 'fee', desc: m[1], qty: 0, unit: '', price: 0, total: r2(num(m[2])) };
    if (it) {
      if (it.kind === 'discount' && it.total > 0) it.total = -it.total;
      if (inFees || it.kind === 'fee' && !job) o.fees.push({ desc: it.desc, total: it.total });
      else if (job) job.lines.push(it);
      last = it;
    } else if (last && x0 > 90 && body) last.desc += ' ' + body;      /* a long description that wrapped */
  }
  o.jobs = o.jobs.filter(function (j) { return !j.declined; });
  o.labor = 0; o.parts = 0; var jl = 0;
  o.jobs.forEach(function (j) {
    var sum = 0;
    j.lines.forEach(function (l) { sum += l.total; if (l.kind === 'labor') o.labor += l.total; else o.parts += l.total; });
    if (!j.total) j.total = r2(sum);
    jl += j.total;
  });
  o.labor = r2(o.labor); o.parts = r2(o.parts);
  var fs = 0; o.fees.forEach(function (f) { fs += f.total; });
  function tot(rx) { var v = grab(T, rx); return v ? r2(num(v)) : null; }
  o.totalJobs = tot(new RegExp('Total Jobs:\\s*(' + MONEY + ')', 'i'));
  o.feesTotal = tot(new RegExp('Total Fees:\\s*(' + MONEY + ')', 'i'));
  o.tax = tot(new RegExp('(?:Sales\\s+)?Tax(?:es)?(?:\\s*\\([^)]*\\))?:\\s*(' + MONEY + ')', 'i')) || 0;
  o.discount = tot(new RegExp('Discounts?:\\s*(' + MONEY + ')', 'i')) || 0;
  o.total = tot(new RegExp('Grand Total:\\s*(' + MONEY + ')', 'i'));
  var bal = tot(new RegExp('BALANCE DUE:\\s*(' + MONEY + ')', 'i'));
  if (o.totalJobs == null) o.totalJobs = r2(jl);
  if (o.feesTotal == null) o.feesTotal = r2(fs);
  if (o.total == null) { o.total = r2(o.totalJobs + o.feesTotal + o.tax); o.warn.push('nototal'); }
  o.balance = bal == null ? null : bal;
  o.paid = bal != null ? bal <= 0.005 : /(^|\n)\W*PAID\s*($|\n)/.test(T);

  /* payments */
  o.payments = [];
  var hp = findHeader(L, 'Date', ['Payment Method', 'Amount']);
  if (hp) o.payments = tableRows(L, hp, 'Date', { anchorOk: isDateCell }).rows.map(function (r) {
    var info = r['payment info'] || '', c = info.match(/(Visa|Master\s?card|Amex|American Express|Discover)\s*\*+\s*(\d{4})/i);
    return { date: isoDate(r.date), method: r['payment method'] || '', amount: r2(num(r.amount)), card: c ? c[1] + ' ••••' + c[2] : '' };
  }).filter(function (p) { return p.date; });
  if (o.payments.length) o.paidDate = o.payments[o.payments.length - 1].date;

  var names = o.jobs.map(function (j) { return j.name; });
  o.summary = names.join(', ');
  o.category = names.length && names.every(function (n) { return /equip/i.test(n); }) ? 'equip' : names.some(function (n) { return /\btires?\b/i.test(n); }) ? 'tires' : 'maint';
  if (Math.abs(jl + fs + o.tax - o.total) > 0.011 && Math.abs(o.totalJobs + o.feesTotal + o.tax - o.total) > 0.011) o.warn.push('sum');
  if (!o.date) o.warn.push('nodate');
  o.ref = o.ro ? 'RO ' + o.ro : '';
  return o;
}

/* ---------- anything else: best guesses for the form ---------- */
function parseGeneric(L) {
  var T = L.text, o = { type: 'unknown', warn: [] };
  o.title = L.lines.length ? L.lines[0].text.slice(0, 60) : '';
  o.date = '';
  var dm = T.match(/(?:invoice date|date of service|date|dated)\s*:?\s*([^\n]{6,24})/i);
  if (dm) o.date = isoDate(dm[1]);
  if (!o.date) o.date = isoDate(T);
  var best = null, rx = /(grand total|total due|amount due|balance due|invoice total|total amount|net pay|total)\s*:?\s*\(?(-?\$?\s?-?[\d,]+\.\d{2})/ig, m;
  var rank = { 'grand total': 5, 'net pay': 5, 'invoice total': 4, 'total due': 4, 'amount due': 3, 'total amount': 3, 'balance due': 2, 'total': 1 };
  while ((m = rx.exec(T))) {
    var k = rank[m[1].toLowerCase()] || 0, v = Math.abs(num(m[2]));
    if (!v) continue;
    if (!best || k > best.k || (k === best.k && v > best.v)) best = { k: k, v: v };
  }
  o.total = best ? r2(best.v) : 0;
  o.kindGuess = /settlement|net pay|statement/i.test(T) ? 'statement' : 'invoice';
  o.hasText = T.replace(/\s/g, '').length > 20;
  return o;
}

/* ---------- entry points ---------- */
P.parseItems = function (items) {
  var L;
  try { L = layout(items); } catch (e) { return { type: 'unknown', warn: ['error'], title: '', date: '', total: 0, hasText: false }; }
  if (!L.lines.length) return { type: 'unknown', warn: [], title: '', date: '', total: 0, hasText: false };
  try {
    if (/Invoice for RO\s*#/i.test(L.text)) return parseInvoice(L);
    if (/Truck Owner Settlement/i.test(L.text) || (/Net Pay:/i.test(L.text) && /Load number/i.test(L.text))) return parseStatement(L);
  } catch (e) { /* fall through to the generic reader */ }
  try { return parseGeneric(L); } catch (e2) { return { type: 'unknown', warn: ['error'], title: '', date: '', total: 0, hasText: true }; }
};
/* read a PDF with pdf.js (the library is passed in) and return the positioned text pieces */
P.itemsFromPdf = async function (pdfjs, data) {
  var doc = await pdfjs.getDocument({ data: data, verbosity: 0 }).promise, out = [];
  try {
    for (var p = 1; p <= doc.numPages; p++) {
      var page = await doc.getPage(p), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
      for (var i = 0; i < tc.items.length; i++) {
        var it = tc.items[i]; if (!it.str || !it.str.trim()) continue;
        var tr = pdfjs.Util && pdfjs.Util.transform ? pdfjs.Util.transform(vp.transform, it.transform) : [0, 0, 0, 0, it.transform[4], vp.height - it.transform[5]];
        out.push({ p: p, s: it.str, x: tr[4], y: tr[5], w: it.width || 0 });
      }
    }
  } finally { try { await doc.destroy(); } catch (e) { /* ignore */ } }
  return out;
};
P.layout = layout; P.num = num; P.isoDate = isoDate; P.clean = clean; P.r2 = r2; P.dedKey = dedKey; P.vehKindOf = vehKindOf;
G.AGParse = P;
})(typeof window !== 'undefined' ? window : globalThis);

export default globalThis.AGParse;
