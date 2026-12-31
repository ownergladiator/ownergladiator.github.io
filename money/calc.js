/* MoneyGladiator 2 - all the money logic, no screen code. The page and the Telegram bot count with this same file.
   Idea: money comes in payouts (statements). Every payout is divided: a part of each bill, a reserve for the truck, the rest is free to spend.
   cash   = everything that came in minus everything that went out since the start day
   free   = cash - what is already put aside for unpaid bills - the truck reserve
   A credit card is not cash. Money moved to the card pays its bill (the statement). A purchase from the card with "via" is both at once:
   the money goes from the bank account "via" to the card, pays the statement, and the purchase itself is written once.
   Dates are "yyyy-mm-dd" strings. */
(function (G) {
'use strict';
function num(v) { v = +v; return isFinite(v) ? v : 0; }
function r2(v) { return Math.round(num(v) * 100) / 100; }
function norm(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/ё/g, 'е'); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0); }
function today() { return iso(new Date()); }
function isISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s == null ? '' : s)); }
function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
function days(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
function monthOf(s) { return String(s).slice(0, 7); }
function addMonth(m, n) { var y = +m.slice(0, 4), k = +m.slice(5, 7) - 1 + n; y += Math.floor(k / 12); k = ((k % 12) + 12) % 12; return y + '-' + pad(k + 1); }
function monthEnd(m) { return m + '-' + pad(new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate()); }
function dow(s) { return parse(s).getDay(); }
function max(a, b) { return a > b ? a : b; }
function min(a, b) { return a < b ? a : b; }
function byDate(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }

/* ---------- settings ---------- */
var START = '2027-01-01';
function startOf(P) { return P && isISO(P.start) ? P.start : START; }

/* ---------- what comes from Accounting ---------- */
/* the carrier pays on the check date; without it, the next payday after the statement */
function payDate(d, wd) { if (isISO(d.pay)) return d.pay; var x = addDays(d.date, 1); while (dow(x) !== wd) x = addDays(x, 1); return x; }
function payday(P, F) {
  if (P && P.payday != null && P.payday !== '') return +P.payday;
  var c = {}, best = null; ((F && F.docs) || []).forEach(function (d) { if (d.kind === 'statement' && isISO(d.pay)) { var k = dow(d.pay); c[k] = (c[k] || 0) + 1; if (best == null || c[k] > c[best]) best = k; } });
  return best == null ? 3 : +best;
}
function statements(P, F) {
  var wd = payday(P, F);
  return ((F && F.docs) || []).filter(function (d) { return (d.kind === 'statement' || d.kind === 'income') && isISO(d.date) && num(d.amount) > 0; })
    .map(function (d) { return { key: 'st:' + d.id, date: d.kind === 'income' ? d.date : payDate(d, wd), work: d.date, amount: r2(d.amount), ref: d.ref || d.title || '', kind: d.kind }; }).sort(byDate);
}
/* average of the last eight statements */
function usual(P, F) { var L = statements(P, F).filter(function (x) { return x.kind === 'statement'; }).slice(-8), s = 0; L.forEach(function (x) { s += x.amount; }); return L.length ? r2(s / L.length) : 0; }
/* a shop invoice that is not paid yet: the money is still here, so it is only shown as owed; a paid one counts on the day it was paid */
function owed(F) { return ((F && F.docs) || []).filter(function (d) { return d.kind === 'invoice' && d.paid === false && num(d.amount) > 0; }).map(function (d) { return { id: 'ag:' + d.id, date: d.date, amount: r2(d.amount), title: d.title || '' }; }).sort(byDate); }
/* own costs of the truck: shop invoices, expenses typed in Accounting, and truck purchases written here that have not got there yet */
function truckCosts(D, P, F) {
  var skip = (P && P.skip) || [], how = (P && P.costs) || {}, seen = {}, out = [];
  ((F && F.docs) || []).forEach(function (d) {
    if ((d.kind !== 'invoice' && d.kind !== 'expense') || d.paid === false || !isISO(d.date) || !(num(d.amount) > 0)) return;
    var q = null; if (d.mg) { seen[d.mg] = 1; q = find(D.spends || [], d.mg); } if (!q) q = how['ag:' + d.id] || { acc: (P && P.payAcc) || null };
    out.push({ acc: q.acc || null, via: q.via || null, id: 'ag:' + d.id, date: isISO(d.paidOn) ? d.paidOn : d.date, amount: r2(d.amount), title: d.title || '', cat: d.cat || '', off: skip.indexOf('ag:' + d.id) >= 0, src: 'ag', mg: d.mg || null });
  });
  D.spends.forEach(function (s) { if (s.truck && !seen[s.id]) out.push({ id: s.id, date: s.date, amount: r2(s.amount), title: s.note || '', cat: '', off: false, src: 'my', acc: s.acc || null, via: s.via || null }); });
  return out.sort(byDate);
}
/* what repairs and small things for the truck usually take in a week (payments for the truck itself are not here) */
function truckWeek(D, P, F, td) {
  var cr = cards(D);
  var from = null, s = 0; ((F && F.docs) || []).forEach(function (d) { if (isISO(d.date) && (d.kind === 'invoice' || d.kind === 'expense' || d.kind === 'statement') && (!from || d.date < from)) from = d.date; });
  if (!from) return 0; from = max(from, addDays(td, -84));
  truckCosts(D, P, F).forEach(function (c) { if (c.cat !== 'pay' && !c.off && !cr[c.acc] && c.date >= from && c.date <= td) s += c.amount; });
  var w = Math.max(4, days(from, td) / 7); return Math.round(s / w / 5) * 5;
}
function truckShare(D, P, F, td) { return P && P.truckRes != null && P.truckRes !== '' ? Math.max(0, num(P.truckRes)) : truckWeek(D, P, F, td); }

/* ---------- paydays ahead ---------- */
/* a trip brings its first money on the first payday 8 days after the start and the last one 3 days after the end */
function firstPay(d, wd) { while (dow(d) !== wd) d = addDays(d, 1); return d; }
function trips(F) { return ((F && F.trips) || []).filter(function (t) { return isISO(t.start); }).map(function (t) { return { id: t.id, name: t.name || '', start: t.start, end: isISO(t.end) ? t.end : addDays(t.start, 32) }; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; }); }
function expected(D, P, F, from, to) {
  var wd = payday(P, F), T = trips(F), out = [], real = payouts(D, P, F).map(function (x) { return x.date; }), nx = P && P.next && isISO(P.next.date) ? P.next.date : null;
  var last = T.length ? firstPay(addDays(T[T.length - 1].end, 3), wd) : null;
  for (var d = firstPay(from, wd); d <= to; d = addDays(d, 7)) {
    var ok = !T.length || d >= addDays(last, 14) || T.some(function (t) { return d >= firstPay(addDays(t.start, 8), wd) && d <= firstPay(addDays(t.end, 3), wd); });
    if (nx && d < nx) ok = false;
    if (ok) out.push(d);
  }
  if (nx && nx >= from && nx <= to && out.indexOf(nx) < 0) { out = out.filter(function (d) { return Math.abs(days(d, nx)) > 3; }); out.push(nx); }
  return out.filter(function (d) { return !real.some(function (x) { return Math.abs(days(x, d)) <= 3; }); }).sort();
}
/* money that is divided when it comes: statements and what he marked as pay himself */
function payouts(D, P, F) {
  var st = startOf(P), off = (P && P.skip) || [];
  var L = statements(P, F).filter(function (x) { return x.date >= st && off.indexOf(x.key) < 0; });
  D.moves.forEach(function (m) { if (m.kind === 'income' && m.pay && m.date >= st) L.push({ key: 'mv:' + m.id, date: m.date, work: m.date, amount: r2(m.amount), ref: m.note || '', kind: 'income' }); });
  return L.sort(byDate);
}

/* ---------- credit cards ---------- */
function cards(D) { var o = {}; (D.accounts || []).forEach(function (a) { if (a.kind === 'credit') o[a.id] = 1; }); return o; }
/* everything that brought money to a card: transfers and purchases with "via"; I - bills by month, used - truck costs that are bills themselves */
function topUps(D, P, F, I, used) {
  var cr = cards(D), st = startOf(P), L = [], by = {};
  function add(key, date, at, card, from, amount, o) { if (date >= st && cr[card] && !cr[from]) L.push({ key: key, date: date, at: String(at || ''), o: o, card: card, from: from || null, amount: r2(amount), rest: r2(amount), parts: [] }); }
  D.moves.forEach(function (m) { if (m.kind === 'transfer') add('mv:' + m.id, m.date, m.created_at, m.to_acc, m.acc, m.amount, 0); });
  D.spends.forEach(function (s) { if (!s.truck && s.via) add('s:' + s.id, s.date, s.created_at, s.acc, s.via, s.amount, 1); });
  truckCosts(D, P, F).forEach(function (c) { if (c.via && !c.off && !used[c.id]) add('c:' + c.id, c.date, '', c.acc, c.via, c.amount, 1); });
  L.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.o - b.o || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0); });
  /* the oldest statement that is not paid yet goes first; what is over it is simply spent */
  L.forEach(function (t) {
    by[t.key] = t; I.forEach(function (x) {
      if (x.bill.card !== t.card || x.open > t.date || t.rest <= 0.004) return; var v = r2(Math.min(t.rest, x.need - (x.pay ? num(x.pay.amount) : 0) - x.sent)); if (!(v > 0.004)) return;
      x.sent = r2(x.sent + v); x.tops.push({ key: t.key, date: t.date, v: v }); t.parts.push({ x: x, v: v }); t.rest = r2(t.rest - v);
    });
  });
  return by;
}
/* one card on a day: how much of the statement is still to pay and what was bought with the card since it is being paid */
function cardInfo(D, P, F, s, id) {
  D = clean(D); var x = null, b = 0; s.items.forEach(function (i) { if (i.bill.card === id && i.open <= s.today && (!x || x.paid)) x = i; }); var from = x ? x.open : s.start;
  D.spends.forEach(function (y) { if (!y.truck && y.acc === id && y.date >= from && y.date <= s.today) b += num(y.amount); }); truckCosts(D, P, F).forEach(function (c) { if (!c.off && c.acc === id && c.date >= from && c.date <= s.today) b += c.amount; });
  return { item: x, need: x ? x.need : 0, done: x ? r2(x.paid ? x.need : x.done) : 0, left: x && !x.paid ? r2(x.need - x.done) : 0, bought: r2(b), from: from };
}

/* ---------- bills ---------- */
/* is this truck cost the payment for that bill? The same sum is not enough: tools for $577 are not the trailer payment of $577.
   The words have to be about the same thing, or it is a truck / trailer payment by its category and the words do not say otherwise. */
var ABOUT = [/трейлер|прицеп|trailer|gooseneck|гуснек/, /(^|[^a-zа-я])(трак|truck|пикап|pickup|(ram|ford)(?![a-z]))/, /страхов|insur/, /аренд|лизинг|lease|leasing|(^|[^a-zа-я])rent/, /(^|[^a-z])eld|logbook|логбук|samsara/, /парковк|parking|стоянк|(^|[^a-z])yard/];
function about(s) { s = norm(s); return ABOUT.map(function (re) { return re.test(s); }); }
var OTHER = /^(fuel|tires|equip|tolls|wash|maint|parts|phone|office|road)$/;
/* marked: he has marked the bill as paid himself, so a cost of the same sum without a telling name is most likely the same payment */
function fits(bill, c, marked) {
  if (OTHER.test(c.cat)) return false; var a = about(bill.name), b = about(c.title), any = false, common = false; for (var i = 0; i < a.length; i++) { if (b[i]) any = true; if (a[i] && b[i]) common = true; }
  if (common) return true; if (any && a.indexOf(true) >= 0) return false;
  var w = norm(bill.name).split(/[^a-zа-я0-9]+/).filter(function (x) { return x.length > 3 && !/^(плат|оплат|paym|кред|loan|month)/.test(x); }), t = norm(c.title); if (w.some(function (x) { return t.indexOf(x.slice(0, 5)) >= 0; })) return true;
  return !!marked || c.cat === 'pay' || (c.cat === 'ins' && a[2]);
}
function near(b, i, c) { return !c.off && Math.abs(c.amount - num(i.pay ? i.pay.amount : b.amount)) <= Math.max(1, num(b.amount) * 0.02) && c.date >= addDays(i.due, -25) && c.date <= addDays(i.due, 20); }
/* costs of the same sum around the due day that are not taken for the payment by themselves: he says himself whether it is the one (P.link) */
function maybe(D, P, F, i, used) { return i.doc || !i.truck ? [] : truckCosts(clean(D), P, F).filter(function (c) { return c.src === 'ag' && !(used || {})[c.id] && c.date >= startOf(P) && near(i.bill, i, c); }); }
function dueIn(b, m) { var e = monthEnd(m), d = num(b.day); return !d || d > +e.slice(8) ? e : m + '-' + pad(d); }
/* one bill in one month: need, when it is due and since when money is collected for it */
function instances(D, P, F, upto, till) {
  var st = startOf(P), out = [], sm = monthOf(st), um = monthOf(upto);
  D.bills.forEach(function (b) {
    if (b.month) { out.push(inst(b, b.month, max(st, isISO(b.since) ? b.since : st))); return; }
    var m = b.from_month && b.from_month > sm ? b.from_month : sm;
    for (; m <= um; m = addMonth(m, 1)) { if (b.till_month && m > b.till_month) break; var prev = addDays(dueIn(b, addMonth(m, -1)), 1); out.push(inst(b, m, max(st, prev))); }
  });
  function inst(b, m, open) {
    var p = null; D.pays.forEach(function (x) { if (x.bill_id === b.id && x.month === m) p = x; });
    return { key: b.id + '|' + m, bill: b, name: b.name, month: m, due: dueIn(b, m), open: open, need: r2(p ? (p.need != null ? p.need : p.amount) : b.amount), pay: p, paid: !!p, truck: !!b.truck, have: 0, done: 0, sent: 0, tops: [], parts: [] };
  }
  /* a payment for the truck that is already in Accounting counts once: the document pays the bill */
  var used = {}, link = (P && P.link) || {}, held = {}, TC = truckCosts(D, P, F); Object.keys(link).forEach(function (k) { if (link[k] !== '-') held[link[k]] = k; });
  out.filter(function (i) { return i.truck; }).sort(function (a, b) { return a.due < b.due ? -1 : 1; }).forEach(function (i) {
    var hit = null, say = link[i.key]; TC.forEach(function (c) {
      if (c.src !== 'ag' || c.off || used[c.id] || c.date < st) return;
      if (say && say !== '-') { if (c.id === say) hit = c; return; }
      if (say === '-' || held[c.id] || !near(i.bill, i, c) || !fits(i.bill, c, !!i.pay)) return;
      if (!hit || Math.abs(days(c.date, i.due)) < Math.abs(days(hit.date, i.due))) hit = c;
    });
    if (hit) { used[hit.id] = 1; i.doc = hit; if (!i.pay) { i.paid = true; i.need = hit.amount; i.pay = { amount: hit.amount, date: hit.date, auto: true, acc: null }; } }
  });
  out.used = used; out.sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : num(a.bill.sort) - num(b.bill.sort); }); out.tops = topUps(D, P, F, out, used);
  /* a statement that was paid piece by piece */
  out.forEach(function (x) { var v = 0, last = null; x.tops.forEach(function (t) { if (!till || t.date <= till) { v += t.v; last = t.date; } }); if (!x.paid && last && v >= x.need - 0.004) { x.paid = true; x.pay = { amount: 0, date: last, acc: null, via: true }; } });
  return out;
}

/* ---------- the whole picture on a day ---------- */
function state(D, P, F, tdIn) {
  P = P || {}; F = F || {}; D = clean(D);
  var st = startOf(P), before = tdIn < st, td = before ? st : tdIn, horizon = addDays(td, 62);
  var I = instances(D, P, F, horizon, td), used = I.used, TU = I.tops, credit = cards(D), i;
  var pays = payouts(D, P, F), exp = expected(D, P, F, addDays(td, 1), horizon), share = truckShare(D, P, F, tdIn);
  var costs = truckCosts(D, P, F).filter(function (c) { return !c.off && !used[c.id] && c.date >= st; });
  /* everything that moves cash, in time order */
  var ev = [];
  D.moves.forEach(function (m) {
    if (m.date < st) return; var a = num(m.amount);
    if (m.kind === 'income' && !m.pay) ev.push({ date: m.date, o: 1, cash: credit[m.acc] ? 0 : a });
    else if (m.kind === 'adjust') ev.push({ date: m.date, o: 0, cash: credit[m.acc] ? 0 : a });
    else if (m.kind === 'transfer') ev.push({ date: m.date, o: 2, cash: (credit[m.to_acc] ? 0 : a) - (credit[m.acc] ? 0 : a), top: TU['mv:' + m.id] });
  });
  pays.forEach(function (p) { ev.push({ date: p.date, o: 1, cash: p.amount, payout: p }); });
  I.forEach(function (x) { if (x.pay && x.pay.date >= st) ev.push({ date: x.pay.date, o: 3, cash: credit[x.pay.acc] ? 0 : -num(x.pay.amount), bill: x }); });
  costs.forEach(function (c) { var t = TU['c:' + c.id]; if (t) ev.push({ date: c.date, o: 4, cash: -c.amount, cost: t.rest, top: t }); else ev.push({ date: c.date, o: 4, cash: credit[c.acc] ? 0 : -c.amount, cost: credit[c.acc] ? 0 : c.amount }); });
  D.spends.forEach(function (s) { if (s.truck || s.date < st) return; var t = TU['s:' + s.id]; if (t) ev.push({ date: s.date, o: 5, cash: -num(s.amount), life: t.rest, top: t }); else ev.push({ date: s.date, o: 5, cash: credit[s.acc] ? 0 : -num(s.amount), life: credit[s.acc] ? 0 : num(s.amount) }); });
  ev.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.o - b.o; });
  var cash = 0, res = 0, future = [], lifeSince = 0, lastPay = null, freeAt = null, got = 0;
  function aside() { var s = 0; I.forEach(function (x) { if (!(x.paid && x.pay.date <= (aside.d || td))) s += x.have; }); return s; }
  for (i = 0; i < ev.length; i++) {
    var e = ev[i]; if (e.date > td) { if (e.payout) future.push(e.payout); continue; }
    cash += e.cash;
    /* the statement is paid from its envelope first; what is not there yet comes from the free money */
    if (e.top) e.top.parts.forEach(function (q) { q.x.have = r2(Math.max(0, q.x.have - q.v)); q.x.done = r2(q.x.done + q.v); });
    if (e.cost) res -= Math.min(res, e.cost);
    if (e.life) lifeSince += e.life;
    if (e.payout) {
      got++; aside.d = e.date; var bf = {}; I.forEach(function (x) { bf[x.key] = r2(x.have + x.done); });
      var sp = split(e.payout, r2(cash - aside() - res));
      Object.keys(sp.parts).forEach(function (k) { if (k === 'truck') { res += sp.parts[k]; return; } I.forEach(function (x) { if (x.key === k) { x.have = r2(x.have + sp.parts[k]); x.parts.push({ key: e.payout.key, date: e.payout.date, v: sp.parts[k] }); } }); });
      sp.before = bf; e.payout.split = sp; lastPay = e.payout; lifeSince = 0; freeAt = r2(cash - aside() - res);
    }
  }
  aside.d = td;
  /* what a payout gives to every envelope: saved by him, or the even share that is left until the due day */
  function split(p, freeAfter) {
    var saved = null; D.splits.forEach(function (s) { if (s.key === p.key) saved = s; });
    if (saved) { var q = {}; Object.keys(saved.parts || {}).forEach(function (k) { if (num(saved.parts[k]) > 0) q[k] = r2(saved.parts[k]); }); return { parts: q, saved: true }; }
    var left = Math.max(0, Math.min(p.amount, freeAfter)), parts = {};
    var dates = pays.map(function (x) { return x.date; }).concat(exp).filter(function (d) { return d > p.date; });
    I.forEach(function (x) {
      if (x.paid && x.pay.date <= p.date) return; if (x.open > p.date) return;
      var rest = r2(x.need - x.have - x.done); if (rest <= 0.004) return;
      var n = 1 + dates.filter(function (d) { return d <= x.due; }).length, v = n > 1 ? Math.min(rest, Math.ceil(rest / n)) : rest;
      v = r2(Math.min(v, left)); if (v > 0) { parts[x.key] = v; left = r2(left - v); }
    });
    var t = Math.min(truckShare(D, P, F, p.date), left); if (t > 0) parts.truck = r2(t);
    return { parts: parts, saved: false };
  }
  I.forEach(function (x) {
    if (x.paid && x.pay.date <= td) x.have = x.need;
    x.left = x.paid ? 0 : r2(Math.max(0, x.need - x.done - x.have));
    x.late = !x.paid && x.due < td; x.days = days(td, x.due);
    var ds = future.map(function (p) { return p.date; }).concat(exp).filter(function (d) { return d <= x.due && d > td; }).sort();
    x.more = ds.length; x.ready = ds.length ? ds[ds.length - 1] : null;
    x.short = !x.paid && !ds.length && x.left > 0.004 && x.open <= td;
  });
  var put = 0; I.forEach(function (x) { if (!x.paid) put += x.have; });
  cash = r2(cash); res = r2(res); put = r2(put);
  var free = r2(cash - put - res), nextA = future[0] ? future[0].date : null, nextE = exp[0] || null, next = null;
  if (nextA && (!nextE || nextA <= nextE)) next = { date: nextA, amount: future[0].amount, known: true }; else if (nextE) next = { date: nextE, amount: (P.next && P.next.date === nextE && num(P.next.amount)) || usual(P, F), known: false };
  var n = next ? Math.max(1, days(td, next.date)) : null;
  return {
    today: td, before: before, start: st, cash: cash, aside: put, truck: res, free: free, next: next, days: n, perDay: n && free > 0 ? r2(free / n) : null,
    items: I, payouts: pays.filter(function (p) { return p.date <= td; }), future: future, expected: exp, waiting: before ? null : expected(D, P, F, addDays(td, -3), td)[0] || null, share: share, usual: usual(P, F),
    lastPay: lastPay, spentSince: r2(lifeSince), lifeSince: freeAt == null ? null : r2(freeAt), costs: costs, owed: owed(F), used: used, empty: !got && !ev.some(function (e2) { return e2.o === 0 || e2.o === 1; })
  };
}
function clean(D) { D = D || {}; return { accounts: D.accounts || [], bills: D.bills || [], pays: D.pays || [], spends: D.spends || [], moves: D.moves || [], splits: D.splits || [] }; }

/* ---------- accounts ---------- */
function balances(D, P, F, tdIn) {
  D = clean(D); P = P || {}; var st = startOf(P), td = max(tdIn, st), b = { '': 0 }; D.accounts.forEach(function (a) { b[a.id] = 0; });
  function add(acc, v) { var k = acc && b[acc] != null ? acc : ''; b[k] += v; }
  function on(d) { return d >= st && d <= td; }
  payouts(D, P, F).forEach(function (p) { if (!on(p.date)) return; var m = p.kind === 'income' ? find(D.moves, p.key.slice(3)) : null; add(m ? m.acc : P.payAcc, p.amount); });
  D.moves.forEach(function (m) { if (!on(m.date)) return; var a = num(m.amount); if (m.kind === 'income' && !m.pay) add(m.acc, a); else if (m.kind === 'adjust') add(m.acc, a); else if (m.kind === 'transfer') { add(m.acc, -a); add(m.to_acc, a); } });
  var I = instances(D, P, F, addDays(td, 62)), cr = cards(D);
  function buy(acc, via, v) { if (via && cr[acc] && !cr[via]) add(via, -v); else add(acc, -v); }
  I.forEach(function (x) { if (!x.pay || !on(x.pay.date)) return; add(x.pay.auto ? x.bill.acc || P.payAcc : x.pay.acc, -num(x.pay.amount)); if (x.bill.card && b[x.bill.card] != null) add(x.bill.card, num(x.pay.amount)); });
  truckCosts(D, P, F).forEach(function (c) { if (!c.off && !I.used[c.id] && on(c.date)) buy(c.acc, c.via, c.amount); });
  D.spends.forEach(function (s) { if (!s.truck && on(s.date)) buy(s.acc, s.via, num(s.amount)); });
  Object.keys(b).forEach(function (k) { b[k] = r2(b[k]); });
  return b;
}
function find(a, id) { for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
function open(D) { return (D.accounts || []).filter(function (a) { return !a.archived; }); }
/* the account of the newest purchase: the next one is most likely from there too */
function lastAcc(D) {
  var A = open(D), best = null; if (A.length === 1) return A[0].id;
  (D.spends || []).forEach(function (s) { if (s.acc && find(A, s.acc) && (!best || String(s.created_at || '') >= String(best.created_at || ''))) best = s; }); return best ? best.acc : null;
}
/* unpaid bills of every account for the next month: { id: { sum, by, n } }, each bill once */
function needs(s, ahead) {
  var o = {}, seen = {}; s.items.forEach(function (i) { var a = i.bill.acc; if (!a || i.paid || seen[i.bill.id] || i.days > (ahead || 31)) return; seen[i.bill.id] = 1; o[a] = o[a] || { sum: 0, by: i.due, n: 0 }; o[a].sum = r2(o[a].sum + i.need - i.done); o[a].n++; if (i.due > o[a].by) o[a].by = i.due; }); return o;
}
/* an account said in a line, in Russian or in English: "еда микки чейз" -> { note: 'еда', acc: id }; several fit -> { note, many: [ids] } */
var TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'u', я: 'a' };
var BANK = [['chas', /^(chase|ч[еэ][ий]?[зс])/], ['bof', /^(bofa|boa$|боф|боа$)/], ['kredit', /^(credit|кредит)/], ['vels', /^(wells|вел+с)/], ['siti', /^(citi$|сити$)/], ['kash', /^(cash$|кеш|кэш|налич|нал$|налом$)/]];
function stem(w) {
  w = norm(w).replace(/^([а-я]{3,})ин(а|ой|ы|у|ую|ом)?$/, '$1'); for (var i = 0; i < BANK.length; i++) if (BANK[i][1].test(w)) return BANK[i][0];
  return w.split('').map(function (c) { return TR[c] == null ? c : TR[c]; }).join('').replace(/c(?!h)/g, 'k').replace(/y/g, 'i').replace(/w/g, 'v').replace(/(.)\1+/g, '$1').replace(/[aeiou]+$/, '');
}
function splitAcc(text, D) {
  var A = open(D).map(function (a) { return { id: a.id, t: a.name.split(/[^a-zа-яё0-9]+/i).filter(Boolean).map(stem) }; }), W = String(text || '').split(/\s+/).filter(Boolean), none = { note: String(text || ''), acc: null, many: null, via: null }; if (!A.length || !W.length) return none;
  var K = W.map(function (w) { var k = stem(w.replace(/[^a-zа-яё0-9]/gi, '')); return k.length > 1 && A.some(function (a) { return a.t.indexOf(k) >= 0; }) ? k : /^(с|со|из|через|по|via|карта|карты|карту|картой|счет|счёт|счета|счёта|from|card)$/i.test(w) ? '-' : null; });
  function fit(k) {
    k = k.filter(function (x) { return x !== '-'; }); if (!k.length) return null; var L = A.filter(function (a) { return k.every(function (x) { return a.t.indexOf(x) >= 0; }); }), m = Infinity; L.forEach(function (a) { m = min(m, a.t.length); });
    if (k.length > 1) L = L.filter(function (a) { return a.t.length === m; }); return { L: L, n: k.length, bank: k.every(function (x) { return BANK.some(function (b) { return b[0] === x; }); }) };
  }
  var i = W.length; while (i > 0 && K[i - 1]) i--; var f = i < W.length ? fit(K.slice(i)) : null, rest = W.slice(0, i), cr = cards(D);
  /* "через кредитку с микки чейза": the card and the account the money came from */
  if (f && !f.L.length) for (var j = i + 1; j < W.length; j++) { var x = fit(K.slice(i, j)), y = fit(K.slice(j)); if (x && y && x.L.length === 1 && y.L.length === 1 && !!cr[x.L[0].id] !== !!cr[y.L[0].id]) { var c = cr[x.L[0].id] ? x : y, v = c === x ? y : x; return { note: rest.join(' '), acc: c.L[0].id, many: null, via: v.L[0].id }; } }
  if (!f || !f.L.length) { for (i = 0; i < W.length && K[i];) i++; f = i ? fit(K.slice(0, i)) : null; rest = W.slice(i); if (!f || f.n < 2) return none; }
  if (f.L.length === 1) return { note: rest.join(' '), acc: f.L[0].id, many: null, via: null };
  /* only a person's name fits several accounts: it may be a present for her, not a card */
  return f.L.length && f.bank ? { note: rest.join(' '), acc: null, many: f.L.map(function (a) { return a.id; }), via: null } : none;
}

/* ---------- totals of a period: a trip or a month ---------- */
function periodSum(D, P, F, from, to, byWork) {
  D = clean(D); var st = startOf(P), a = max(from, st), o = { from: a, to: to, income: 0, other: 0, truck: 0, bills: 0, life: 0, credit: 0, n: 0, cats: [] }, cr = cards(D), c = {}, card = 0;
  function on(d) { return d >= a && d <= to; }
  payouts(D, P, F).forEach(function (p) { if (on(byWork ? p.work : p.date)) o.income += p.amount; });
  D.moves.forEach(function (m) { if (m.kind === 'income' && !m.pay && on(m.date)) o.other += num(m.amount); });
  var I = instances(D, P, F, addDays(max(to, a), 62)), TU = I.tops;
  I.forEach(function (x) { if (x.pay && on(x.pay.date)) { if (x.truck) o.truck += num(x.pay.amount); else o.bills += num(x.pay.amount); } });
  /* money that went to a card is a payment; the part of a purchase over the statement is a usual purchase */
  Object.keys(TU).forEach(function (k) { var t = TU[k]; if (on(t.date)) o.bills += k.slice(0, 3) === 'mv:' ? t.amount : t.amount - t.rest; });
  truckCosts(D, P, F).forEach(function (t) { if (t.off || I.used[t.id] || !on(t.date)) return; o.truck += t.amount; var u = TU['c:' + t.id]; card += u ? u.amount - u.rest : cr[t.acc] ? t.amount : 0; });
  D.spends.forEach(function (s) { if (s.truck || !on(s.date)) return; var v = num(s.amount), k = norm(s.cat) || '-'; o.n++; var u = TU['s:' + s.id]; if (u) { o.life += u.rest; o.credit += v - u.rest; } else if (cr[s.acc]) o.credit += v; else o.life += v; c[k] = c[k] || { name: s.cat || '', v: 0, n: 0 }; c[k].v += v; c[k].n++; });
  o.cats = Object.keys(c).map(function (k) { c[k].v = r2(c[k].v); return c[k]; }).sort(function (x, y) { return y.v - x.v; });
  ['income', 'other', 'truck', 'bills', 'life', 'credit'].forEach(function (k) { o[k] = r2(o[k]); });
  o.home = r2(o.income + o.other - o.truck); o.left = r2(o.home + card - o.bills - o.life); o.days = Math.max(1, days(a, to) + 1);
  return o;
}
/* a trip lasts until the next one starts, days at home included */
function tripPeriods(P, F, td) {
  var st = startOf(P), T = trips(F), out = [];
  T.forEach(function (t, i) { var nx = T[i + 1] ? addDays(T[i + 1].start, -1) : null, to = nx || max(td, t.end); if (to < st || t.start > td || (t.start < st && nx)) return; out.push({ name: t.name, from: max(t.start, st), start: t.start, to: min(to, max(td, st)), full: to, end: t.end }); });
  return out.reverse();
}
function months(P, td) { var st = startOf(P), out = [], m = monthOf(max(td, st)); while (m >= monthOf(st)) { out.push(m); m = addMonth(m, -1); } return out; }

/* ---------- categories: what he uses most comes first; a word he has already used finds its category by itself ---------- */
var CATS = ['Продукты', 'Еда в дороге', 'Кафе', 'Машина', 'Дом', 'Покупки', 'Здоровье', 'Связь', 'Развлечения', 'Другое'];
/* word lists: "abc" - a word that begins with abc, "=abc" - exactly this word */
function words(list) { var W = 'a-zа-я0-9'; return new RegExp('(?:^|[^' + W + '])(?:' + list.split('|').map(function (x) { return x.charAt(0) === '=' ? x.slice(1) + '(?![' + W + '])' : x; }).join('|') + ')', 'i'); }
var WORDS = [
  ['Еда в дороге', words('кофе|coffee|starbucks|старбакс|dunkin|данкин|завтрак|обед|ужин|перекус|снек|snack|=вода|=воды|=воду|водичк|=кола|=колу|=coke|энергетик|red ?bull|monster|mcdonald|макдон|=мак|burger|бургер|wendy|subway|сабвей|taco|тако|chipotle|чипотле|pizza|пицц|шаурм|kfc|chick|panda|=еда|=еду|=еды|=food|покушал|поел|love.?s|лавс|pilot|пилот|flying j|petro|truck ?stop|тракстоп|=душ|shower|ice cream|морожен')],
  ['Продукты', words('продукт|grocer|walmart|волмарт|уолмарт|costco|костко|aldi|алди|kroger|trader joe|ralphs|vons|whole foods|sprouts|safeway|food ?4 ?less|молоко|хлеб|мясо|овощ|фрукт|магазин')],
  ['Кафе', words('кафе|ресторан|restaurant|=бар|=суши|sushi')],
  ['Машина', words('парковк|parking|uber|убер|lyft|такси|taxi|мойк|car ?wash|бензин|=gas')],
  ['Дом', words('=дом|=дома|для дома|мебел|ikea|икеа|home ?depot|хоум|посуд|стирк|прачечн|laundry|квартир')],
  ['Покупки', words('одежд|обув|кроссов|куртк|штаны|футболк|носки|amazon|амазон|ebay|target|таргет|подарок|подарк|temu|shein|nike')],
  ['Здоровье', words('аптек|pharmacy|cvs|walgreens|лекарств|таблет|врач|доктор|стоматолог|зубн|витамин|=зал|=gym|фитнес')],
  ['Связь', words('verizon|веризон|t-?mobile|starlink|старлинк|интернет|телефон|=sim|связь')],
  ['Развлечения', words('кино|movie|netflix|нетфликс|spotify|спотифай|youtube|ютуб|=игра|=игры|=игру|=game|steam|playstation|подписк|концерт|бильярд|боулинг')]
];
var TRUCK = words('cat ?scale|кэт ?скейл|кат ?скейл|=весы|взвес|=def|=деф|присадк|additive|антигел|anti-?gel|howes|дизел|diesel|солярк|масло для трак|масло в трак|oil change|замена масла|=шина|=шины|=шину|=tires?|стреп|strap|тарп|tarp|=цепь|=цепи|=цепей|chain|биндер|binder|трейлер|trailer|трак|truck ?wash|=tolls?|=толл|=толлы|пермит|permit|prepass|фильтр|тормоз|лампочк|=dot');
function cats(D, P) {
  var base = P && P.cats && P.cats.length ? P.cats : CATS, c = {}, order = {}; base.forEach(function (n, i) { c[norm(n)] = { name: n, n: 0 }; order[norm(n)] = i; });
  (D.spends || []).forEach(function (s) { if (s.truck || !s.cat) return; var k = norm(s.cat); if (!c[k]) { c[k] = { name: s.cat, n: 0 }; order[k] = 50; } c[k].n++; });
  return Object.keys(c).sort(function (a, b) { if ((a === 'другое') !== (b === 'другое')) return a === 'другое' ? 1 : -1; return c[b].n - c[a].n || order[a] - order[b]; }).map(function (k) { return c[k].name; });
}
function has(list, n) { for (var i = 0; i < list.length; i++) if (norm(list[i]) === norm(n)) return list[i]; return null; }
/* { cat, truck, sure } for the words of a purchase */
function guess(text, D, P) {
  var t = norm(text), L = cats(D, P), hit = null; if (!t) return { cat: null, truck: false, sure: false };
  L.forEach(function (n) { var k = norm(n); if (k === t) hit = { cat: n, truck: false, sure: true }; }); if (hit) return hit;
  if (/^(трак|truck)$/.test(t)) return { cat: null, truck: true, sure: true };
  var S = (D.spends || []).slice().sort(function (a, b) { return String(b.created_at || b.date) < String(a.created_at || a.date) ? -1 : 1; });
  for (var i = 0; i < S.length; i++) if (norm(S[i].note) === t) return { cat: S[i].truck ? null : S[i].cat, truck: !!S[i].truck, sure: true };
  L.forEach(function (n) { var k = norm(n); if (!hit && k !== 'другое' && k.length > 3 && (' ' + t + ' ').indexOf(' ' + k + ' ') >= 0) hit = { cat: n, truck: false, sure: true }; }); if (hit) return hit;
  if (TRUCK.test(t)) return { cat: null, truck: true, sure: true };
  for (i = 0; i < WORDS.length; i++) if (WORDS[i][1].test(t)) { var n = has(L, WORDS[i][0]); if (n) return { cat: n, truck: false, sure: true }; }
  return { cat: null, truck: false, sure: false };
}
/* "еда 25", "25.40 walmart", "кофе 6 баксов вчера", "+500 тим вернул": one purchase in one line; null when it is something else */
var NOT = /\?|\d\s*%|\d{1,2}:\d{2}/, NOTW = words('=mi|=миль|=мили|=миля|груз|=рейс|=рейса|ставк|=rate|broker|брокер|диспетч|галлон|=gal|=gallons?|=lbs?|фунт|недел|=pod|=bol|=pti|=ice(?! ?cream)|айс|сколько|покажи|=дай|пришли|посчитай|какой|какая|когда|почему|выгруз|погруз|январ|феврал|=марта|апрел|=мая|июн|июл|август|сентябр|октябр|ноябр|декабр|стейтмент|statement|паллет|pallet');
function parseSpend(line, td) {
  var s = String(line || '').trim().replace(/\s+/g, ' '); if (!s || s.length > 70 || NOT.test(s) || NOTW.test(s)) return null;
  var date = td; s = s.replace(/(^|\s)(позавчера|вчера|сегодня|yesterday|today)(?=\s|$|[,.!])/i, function (m, a, w) { w = w.toLowerCase(); date = addDays(td, w === 'позавчера' ? -2 : w === 'вчера' || w === 'yesterday' ? -1 : 0); return ' '; }).replace(/\s+/g, ' ').trim();
  var N = s.match(/\d[\d.,]*/g) || []; if (N.length !== 1) return null;
  var m = s.match(/([+＋]\s*)?(\$\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d)\s*(k|к|тыс\S*)?(?=\s|$|\$|б|д|u|,|\.|!)\s*(\$|бакс\S*|доллар\S*|долл?\.?|usd|bucks)?/i); if (!m) return null;
  var raw = m[3].replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.'), v = parseFloat(raw) * (m[4] ? 1000 : 1), money = !!(m[2] || m[5]);
  var rest = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/^[\s,.;:\-–—]+|[\s,.;:!\-–—]+$/g, '').replace(/\s+/g, ' ').trim();
  if (!(v > 0) || v >= 100000 || (!money && v > 3000)) return null; if (rest.split(' ').length > 6 || /\d/.test(rest)) return null;
  var inc = !!m[1] || /^(пришло|получил|вернули|вернул|доход|аванс)(\s|$)/i.test(rest); if (/^(потратил|купил|заплатил|отдал|трата|минус|внеси|запиши|добавь)\s+/i.test(rest)) rest = rest.replace(/^\S+\s+(на\s+|за\s+)?/i, '');
  rest = rest.replace(/^(на|за|в|for)\s+(?!дорог)/i, '').replace(/\s+(на|за|в)$/i, '');
  if (!rest && !money && !/^[+＋]?\s*\d+([.,]\d{1,2})?$/.test(s)) return null;
  return { amount: r2(v), note: rest.slice(0, 80), date: date, income: inc };
}
/* several at once: every line, or "еда 25, кофе 6 и такси 20" */
function parseSpends(text, td) {
  var L = String(text || '').split(/\n|;/).map(function (x) { return x.trim(); }).filter(Boolean), out = []; if (!L.length || L.length > 12) return null;
  for (var i = 0; i < L.length; i++) {
    var x = parseSpend(L[i], td), many = null;
    if (!x) { var q = L[i].split(/,\s+|\s+(?:и|and|плюс)\s+/); if (q.length > 1 && q.length < 9) { many = q.map(function (y) { return parseSpend(y, td); }); if (!many.every(Boolean)) many = null; else if (many[0].date !== td) many.forEach(function (y) { if (y.date === td) y.date = many[0].date; }); } if (!many) return null; }
    out = out.concat(many || [x]);
  }
  return out;
}

G.MG2 = { START: START, CATS: CATS, num: num, r2: r2, norm: norm, iso: iso, parse: parse, today: today, isISO: isISO, addDays: addDays, days: days, monthOf: monthOf, addMonth: addMonth, monthEnd: monthEnd, dow: dow, startOf: startOf,
  payday: payday, statements: statements, usual: usual, truckCosts: truckCosts, owed: owed, maybe: maybe, fits: fits, truckWeek: truckWeek, truckShare: truckShare, trips: trips, expected: expected, payouts: payouts, dueIn: dueIn, instances: instances, state: state, balances: balances,
  periodSum: periodSum, tripPeriods: tripPeriods, months: months, cats: cats, guess: guess, parseSpend: parseSpend, parseSpends: parseSpends, find: find, clean: clean, lastAcc: lastAcc, needs: needs, splitAcc: splitAcc, cards: cards, cardInfo: cardInfo };
})(typeof window !== 'undefined' ? window : globalThis);
