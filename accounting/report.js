/* Accounting Gladiator — the package for the accountant: what goes in, the PDF, the Excel workbook and the ZIP with the originals.
   Used by the app (index.html, page "acc") and by the accountant's own page (r/index.html). Needs calc.js. No DOM here except canvas for photos.
   Libraries (vendor/): pdf-lib + fontkit for the PDF, fflate for .xlsx and .zip, pdf.js only for PDFs that pdf-lib cannot copy. Loaded on first use. */
(function (G) {
'use strict';
var C = G.AGCalc, R = {};
var BASE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^\/]*$/, '') : '';
var num = C.num, r2 = C.r2, isISO = C.isISO;

/* ---------------- words RU / EN ---------------- */
var TX = {
  'c.fuel': ['Топливо', 'Fuel'], 'c.pct': ['Процент компании (комиссия)', 'Carrier percentage (commission)'], 'c.ins': ['Страховка', 'Insurance'], 'c.maint': ['Ремонт и обслуживание', 'Repairs & maintenance'],
  'c.parts': ['Запчасти', 'Parts'], 'c.tires': ['Шины', 'Tires'], 'c.equip': ['Оборудование и крепёж', 'Equipment & securement'], 'c.pay': ['Платежи за трак / трейлер', 'Truck / trailer payments'],
  'c.lease': ['Аренда / лизинг', 'Lease / rent'], 'c.reg': ['Налоги, регистрация, пермиты', 'Taxes, registration & permits'], 'c.eld': ['Логбук (ELD)', 'Logbook (ELD)'], 'c.tolls': ['Толлы и парковка', 'Tolls & parking'],
  'c.phone': ['Связь и подписки', 'Phone & subscriptions'], 'c.wash': ['Мойка', 'Truck wash'], 'c.office': ['Бухгалтер, юрист, офис', 'Accounting, legal & office'], 'c.road': ['Еда и ночёвки в рейсе', 'Meals & lodging on the road'],
  'c.escrow': ['Эскроу', 'Escrow'], 'c.advance': ['Авансы', 'Advances'], 'c.other': ['Прочее', 'Other'],
  'v.truck': ['Трак', 'Truck'], 'v.trailer': ['Трейлер', 'Trailer'], 'v.gen': ['Общее', 'General'],
  title: ['Доходы и расходы', 'Income & expense report'], prepared: ['Подготовлено {d}', 'Prepared {d}'],
  gross: ['Доход (gross)', 'Gross income'], exp: ['Расходы', 'Expenses'], profit: ['Прибыль до налогов', 'Net profit before tax'], loss: ['Убыток', 'Net loss'],
  heldS: ['Удержано компанией', 'Withheld by the carrier'], ownS: ['Оплачено самим', 'Paid by the owner'], leftS: ['Осталось', 'Left'],
  ofGross: ['{p} от дохода', '{p} of income'], flow: ['Куда ушёл доход', 'Where the income went'],
  bank: ['Пришло на счёт от компании: {a}', 'Received on the bank account from the carrier: {a}'], bankInc: [' + другой доход {a}', ' + other income {a}'],
  byCat: ['Расходы по категориям', 'Expenses by category'], cat: ['Категория', 'Category'], total: ['Итого', 'Total'], share: ['Доля', 'Share'],
  byMonth: ['По месяцам', 'By month'], month: ['Месяц', 'Month'], heldH: ['Удержано', 'Withheld'], recv: ['На счёт', 'Received'], own: ['Свои расходы', 'Own expenses'], profH: ['Прибыль', 'Profit'],
  facts: ['Работа за период', 'Work in this period'], fMiles: ['Мили', 'Miles'], fLoads: ['Грузы', 'Loads'], fGal: ['Дизель, галлоны', 'Diesel, gallons'], fDays: ['Дни в рейсах', 'Days on the road'], fSt: ['Стейтменты', 'Statements'],
  notes: ['На что обратить внимание', 'Notes for the accountant'],
  nBasisPay: ['Стейтменты стоят по дате выплаты, расходы — по дате оплаты или чека.', 'Statements are dated by the day they were paid out, expenses by the day of payment or of the receipt.'],
  nBasisDoc: ['Стейтменты стоят по неделе работы, а не по дате выплаты. Дата выплаты указана в списке доходов.', 'Statements are dated by the week worked, not by the payout date. The payout date is shown in the income list.'],
  nPct: ['«{c}» в стейтментах напечатан как «{s}».', '“{c}” is printed on the statements as “{s}”.'],
  nPay: ['Платежи за трак / трейлер ({a}): покупка, кредит или аренда — уточнить по договору.', 'Truck / trailer payments ({a}): purchase, loan or lease — please check the agreement.'],
  nEscrow: ['Эскроу и авансы ({a}) удержаны из выплат, но сами по себе могут не быть расходом.', 'Escrow and advances ({a}) were withheld from pay but may not be an expense by themselves.'],
  nUnpaid: ['Неоплаченные инвойсы ({a}) показаны отдельно и в итоги не входят.', 'Unpaid invoices ({a}) are listed separately and are not in the totals.'],
  nUnpaidIn: ['Неоплаченные инвойсы ({a}) входят в расходы.', 'Unpaid invoices ({a}) are included in the expenses.'],
  nNoFile: ['Без чека: {n} на сумму {a}. В списке они отмечены.', 'Without a receipt: {n}, {a} in total. They are marked in the list.'],
  nNoCheck: ['У {n} нет даты выплаты, взята дата последней доставки.', '{n} without a payout date: the last delivery date is used.'],
  inc: ['Доходы', 'Income'], incS: ['Каждая строка — стейтмент компании: доход, что удержано и что пришло на счёт.', 'One line per carrier statement: income, what was withheld and what was received.'],
  doc: ['№', 'No.'], paidOn: ['Выплата', 'Paid on'], period: ['Период работы', 'Work period'], from: ['От кого', 'From'], grossH: ['Доход', 'Gross'], file: ['Документ', 'Document'],
  ded: ['Что удержала компания', 'What the carrier withheld'], otherInc: ['Другой доход', 'Other income'],
  ownT: ['Расходы, оплаченные самим', 'Expenses paid by the owner'], ownTS: ['По категориям. Номер слева — это номер чека в конце отчёта.', 'By category. The number on the left is the number of the receipt at the end of this report.'],
  ownTSz: ['По категориям. Номер слева совпадает с номером файла чека.', 'By category. The number on the left matches the name of the receipt file.'],
  date: ['Дата', 'Date'], to: ['Кому и за что', 'Paid to and for'], amount: ['Сумма', 'Amount'], noFile: ['нет чека', 'no receipt'], noFileS: ['нет файла', 'no file'], page: ['стр. {n}', 'p. {n}'], yes: ['есть', 'on file'],
  unpaidT: ['Ещё не оплачено — в итоги не входит', 'Not paid yet — not in the totals'], unpaid: ['не оплачен', 'unpaid'],
  tripsT: ['Время в рейсах', 'Time on the road'], tripsS: ['Календарные дни от выезда до возвращения, из OwnerGladiator Hub.', 'Calendar days from departure to return, from OwnerGladiator Hub.'], trip: ['Рейс', 'Trip'], left: ['Выезд', 'Left'], back: ['Возвращение', 'Back'], days: ['Дней', 'Days'],
  docs: ['Документы', 'Documents'], pg: ['Стр. {a} из {b}', 'Page {a} of {b}'], docPg: ['лист {a} из {b}', 'sheet {a} of {b}'], failed: ['Файл не удалось вставить в отчёт. Он открывается в приложении.', 'This file could not be placed in the report. It opens in the app.'],
  shop: ['Сервис', 'Repair shop'], none: ['За этот период записей нет', 'Nothing in this period'],
  sSum: ['Итоги', 'Summary'], sInc: ['Доходы', 'Income'], sDed: ['Удержания', 'Withheld'], sExp: ['Расходы', 'Expenses'], sLoads: ['Грузы', 'Loads'],
  xKind: ['Вид', 'Type'], xStmt: ['Стейтмент', 'Statement'], xInv: ['Инвойс', 'Invoice'], xExp: ['Чек / расход', 'Receipt / expense'], xVendor: ['Кому', 'Paid to'], xWhat: ['За что', 'What for'], xNo: ['Номер документа', 'Document no.'], xFor: ['На что', 'For'],
  xNote: ['Заметка', 'Note'], xPaid: ['Оплачен', 'Paid'], xReceipt: ['Чек', 'Receipt'], xLine: ['Строка', 'Line'], xPu: ['Погрузка', 'Pickup'], xDel: ['Выгрузка', 'Delivery'], xPStart: ['Период с', 'Period from'], xPEnd: ['Период по', 'Period to'], xY: ['да', 'yes'], xN: ['нет', 'no'], xStNo: ['Стейтмент', 'Statement'],
  fIncome: ['Доходы', 'Income'], fExp: ['Расходы', 'Expenses'], fUnpaid: ['Не оплачено', 'Unpaid'], fRep: ['Отчёт', 'Report'],
  'pl.st.1': ['стейтмент', 'statement'], 'pl.st.2': ['стейтмента', 'statements'], 'pl.st.5': ['стейтментов', 'statements'],
  'pl.stg.1': ['стейтмента', 'statement'], 'pl.stg.2': ['стейтментов', 'statements'], 'pl.stg.5': ['стейтментов', 'statements'],
  'pl.rec.1': ['запись', 'entry'], 'pl.rec.2': ['записи', 'entries'], 'pl.rec.5': ['записей', 'entries']
};
var MON = { ru: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
var MONF = { ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
function words(lang) {
  var i = lang === 'en' ? 1 : 0, w = {};
  w.lang = i ? 'en' : 'ru';
  w.t = function (k, v) { var s = TX[k] ? TX[k][i] : k; if (v) s = s.replace(/\{(\w+)\}/g, function (m, n) { return v[n] != null ? v[n] : m; }); return s; };
  w.cat = function (k) { return TX['c.' + k] ? w.t('c.' + k) : String(k || w.t('c.other')); };
  w.veh = function (k) { return k === 'truck' ? w.t('v.truck') : k === 'trailer' ? w.t('v.trailer') : ''; };
  w.pl = function (n, k) { var a = Math.abs(n), d = a % 10, h = a % 100, f = i ? (a === 1 ? 1 : 5) : (d === 1 && h !== 11) ? 1 : (d >= 2 && d <= 4 && (h < 12 || h > 14)) ? 2 : 5; return n + ' ' + w.t('pl.' + k + '.' + f); };
  w.d = function (s, y) { if (!isISO(s)) return ''; var p = s.split('-'), m = MON[w.lang][+p[1] - 1]; return (i ? m + ' ' + (+p[2]) : (+p[2]) + ' ' + m) + (y === false ? '' : (i ? ', ' : ' ') + p[0]); };
  w.range = function (a, b) {
    if (!isISO(a) || !isISO(b)) return w.d(a || b);
    if (a === b) return w.d(a);
    if (a.slice(5) === '01-01' && b.slice(5) === '12-31' && a.slice(0, 4) === b.slice(0, 4)) return a.slice(0, 4);
    if (a.slice(8) === '01' && a.slice(0, 7) === b.slice(0, 7) && C.addDays(b, 1).slice(8) === '01') return w.mon(a.slice(0, 7));
    return w.d(a, a.slice(0, 4) !== b.slice(0, 4)) + ' – ' + w.d(b);
  };
  w.mon = function (ym) { return MONF[w.lang][+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4); };
  return w;
}
function usd(v) { var n = r2(num(v)), a = Math.abs(n); return (n < 0 ? '−' : '') + '$' + a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function int(v) { return Math.round(num(v)).toLocaleString('en-US'); }
function pct(v) { if (v > 0 && v < 0.05) return '<0.1%'; return (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%'; }
var CYR = /[\u0400-\u04FF]/;
function cap(s) { s = String(s || '').trim(); return s.charAt(0).toUpperCase() + s.slice(1); }
/* who was paid and for what, in the language of the report when the document allows it */
function vendor(o, w) {
  var s = o.title;
  if (o.kind === 'invoice' && !String(o.d.shop || '').trim() && (!s || /^(сервис|service|инвойс|invoice)$/i.test(s))) return w.t('shop');
  return s || (o.kind === 'income' ? w.t('otherInc') : w.cat(o.cat));
}
function what(o, w) {
  var s = o.kind === 'invoice' ? String(o.d.summary || '') : '';
  if (w.lang === 'en' && CYR.test(s)) {
    var j = (Array.isArray(o.d.jobs) ? o.d.jobs : []).map(function (x) { return String((x && x.name) || '').trim(); }).filter(function (x) { return x && !CYR.test(x); });
    if (j.length) s = j.join(', ');
  }
  return cap(s);
}
function tripName(n, w) { return w.lang === 'en' ? String(n).replace(/^рейс(?=\s|$)/i, 'Trip') : String(n); }
R.words = words; R.usd = usd; R.int = int; R.pct = pct; R.vendor = vendor; R.what = what; R.tripName = tripName;

/* ---------------- what goes into the report ---------------- */
var ORDER = ['fuel', 'pct', 'ins', 'pay', 'lease', 'maint', 'parts', 'tires', 'equip', 'reg', 'eld', 'tolls', 'phone', 'wash', 'office', 'road', 'other', 'escrow', 'advance'];
function dedCat(k) { return k === 'tax' ? 'reg' : k; }
/* the day a document counts for. pay: the day the money moved (a statement by its payout), doc: as on the Summary page of the app */
function repDate(o, basis) {
  if (basis === 'pay') {
    if (o.kind === 'statement' && isISO(o.check)) return o.check;
    if (o.kind === 'invoice') {
      var p = (Array.isArray(o.d.payments) ? o.d.payments : []).map(function (x) { return x && x.date; }).filter(isISO).sort();
      if (p.length) return p[p.length - 1];
      if (o.paid && isISO(o.d.paidDate)) return o.d.paidDate;      /* marked as paid by hand */
    }
  }
  return o.date;
}
/* docs: C.norm rows; weeks: saved weeks of OwnerGladiator Hub; o: { from, to, basis: 'pay'|'doc', lang, name, co, note, today } */
function build(docs, weeks, draft, o) {
  var w = words(o.lang), basis = o.basis === 'doc' ? 'doc' : 'pay', from = o.from, to = o.to;
  var all = (docs || []).map(function (x) { var y = Object.assign({}, x); y.rd = repDate(x, basis); return y; })
    .filter(function (x) { return isISO(x.rd) && (!from || x.rd >= from) && (!to || x.rd <= to); })
    .sort(function (a, b) { return a.rd < b.rd ? -1 : a.rd > b.rd ? 1 : a.date < b.date ? -1 : a.date > b.date ? 1 : a.at < b.at ? -1 : 1; });
  var unpaid = basis === 'pay' ? all.filter(function (x) { return x.kind === 'invoice' && !x.paid; }) : [];
  var used = all.filter(function (x) { return unpaid.indexOf(x) < 0; });
  var st = used.filter(function (x) { return x.kind === 'statement'; }), oth = used.filter(function (x) { return x.kind === 'income'; }),
    own = used.filter(function (x) { return x.kind === 'invoice' || x.kind === 'expense'; });
  st.forEach(function (x, i) { x.code = 'S' + (i + 1); }); oth.forEach(function (x, i) { x.code = 'I' + (i + 1); });
  own.forEach(function (x, i) { x.code = 'E' + (i + 1); }); unpaid.forEach(function (x, i) { x.code = 'U' + (i + 1); });
  var T = C.totals(used), by = {};
  function c(k) { return by[k] || (by[k] = { key: k, held: 0, own: 0, list: [] }); }
  Object.keys(T.dedBy).forEach(function (k) { c(dedCat(k)).held += T.dedBy[k]; });
  own.forEach(function (x) { var y = c(x.cat); y.own += x.amount; y.list.push(x); });
  var cats = Object.keys(by).map(function (k) { var y = by[k]; y.held = r2(y.held); y.own = r2(y.own); y.sum = r2(y.held + y.own); return y; }).filter(function (y) { return Math.abs(y.sum) > 0.004 || y.list.length; });
  cats.sort(function (a, b) { return b.sum - a.sum || ORDER.indexOf(a.key) - ORDER.indexOf(b.key); });
  var months = C.groupBy(used, function (x) { return x.rd.slice(0, 7); });
  var trips = [];
  C.trips(weeks, draft).forEach(function (t) {
    if (t.live) t = Object.assign({}, t, { b: o.today && t.b > o.today ? o.today : t.b });
    var a = from && t.a < from ? from : t.a, b = to && t.b > to ? to : t.b;
    if (a <= b) trips.push({ name: tripName(t.name, w), a: a, b: b, days: Math.round((C.parseISO(b) - C.parseISO(a)) / 864e5) + 1, live: t.live });
  });
  var dayset = {}; trips.forEach(function (t) { for (var d = t.a, n = 0; d <= t.b && n < 800; d = C.addDays(d, 1), n++) dayset[d] = 1; });
  var ds = used.concat(unpaid).map(function (x) { return x.rd; }).sort();
  var rep = { w: w, lang: w.lang, basis: basis, from: from || ds[0] || '', to: to || ds[ds.length - 1] || '', today: o.today || C.today(), name: o.name || '', co: o.co || '', note: String(o.note || '').trim(),
    T: T, income: T.gross + T.income, held: T.ded, own: T.own, exp: r2(T.ded + T.own), profit: T.profit, received: T.net,
    st: st, oth: oth, ownList: own, unpaid: unpaid, cats: cats, months: months, trips: trips, days: Object.keys(dayset).length, n: used.length,
    gal: st.every(function (x) { return !x.dedBy.fuel || x.gal > 0; }) ? T.gal : 0 };      /* gallons only when every statement has them, else the sum would mislead */
  rep.income = r2(rep.income);
  rep.unpaidSum = r2(unpaid.reduce(function (s, x) { return s + x.amount; }, 0));
  rep.all = st.concat(oth, own, unpaid);
  rep.issues = issues(rep, docs, weeks);
  rep.notes = notes(rep);
  return rep;
}
/* what the accountant would ask about: shown to the owner before he sends the package */
function issues(rep, docs, weeks) {
  var out = [], noFile = rep.ownList.concat(rep.unpaid).filter(function (x) { return !x.file; }), stNo = rep.st.filter(function (x) { return !x.file; }),
    due = rep.unpaid.length ? rep.unpaid : rep.ownList.filter(function (x) { return x.kind === 'invoice' && !x.paid; }),
    other = rep.ownList.filter(function (x) { return x.cat === 'other'; });
  function sum(l) { return r2(l.reduce(function (s, x) { return s + x.amount; }, 0)); }
  if (due.length) out.push({ k: 'due', list: due, sum: sum(due) });
  if (noFile.length) out.push({ k: 'noFile', list: noFile, sum: sum(noFile) });
  if (stNo.length) out.push({ k: 'stNo', list: stNo });
  /* weeks worked in the Hub that have no statement here (a fresh week is still waiting for its statement) */
  var sts = (docs || []).filter(function (x) { return x.kind === 'statement'; }), miss = [];
  (weeks || []).forEach(function (x) {
    if (x.gross == null || !(num(x.gross) > 0)) return;
    var b = isISO(x.weekTo) ? x.weekTo : isISO(x.endDate) ? x.endDate : x.week_end_date, a = isISO(x.weekFrom) ? x.weekFrom : isISO(x.startDate) ? x.startDate : (isISO(b) ? C.addDays(b, -7) : '');
    if (!isISO(a) || !isISO(b) || b < rep.from || a > rep.to || b > C.addDays(rep.today, -9)) return;
    if (!sts.some(function (s) { return s.date >= a && s.date <= b; })) miss.push({ a: a, b: b, gross: num(x.gross) });
  });
  if (miss.length) out.push({ k: 'weeks', weeks: miss });
  if (other.length) out.push({ k: 'other', list: other, sum: sum(other) });
  return out;
}
function notes(rep) {
  var w = rep.w, n = [w.t(rep.basis === 'pay' ? 'nBasisPay' : 'nBasisDoc')], seen = {};
  rep.st.forEach(function (o) { (Array.isArray(o.d.ded) ? o.d.ded : []).forEach(function (x) { if (x && x.key === 'pct') { var s = String(x.desc || x.type || '').replace(/^from_gross:\s*/i, '').trim(); if (s) seen[s] = 1; } }); });
  var ps = Object.keys(seen); if (ps.length) n.push(w.t('nPct', { c: w.cat('pct'), s: ps.slice(0, 3).join(', ') }));
  function s(k) { var x = 0; rep.cats.forEach(function (c) { if (c.key === k) x += c.sum; }); return r2(x); }
  if (s('pay')) n.push(w.t('nPay', { a: usd(s('pay')) }));
  if (s('escrow') + s('advance') > 0) n.push(w.t('nEscrow', { a: usd(s('escrow') + s('advance')) }));
  if (rep.unpaid.length) n.push(w.t('nUnpaid', { a: usd(rep.unpaidSum) })); else if (rep.T.unpaidN) n.push(w.t('nUnpaidIn', { a: usd(rep.T.unpaid) }));
  var nf = rep.ownList.filter(function (x) { return !x.file; }); if (nf.length) n.push(w.t('nNoFile', { n: w.pl(nf.length, 'rec'), a: usd(nf.reduce(function (q, x) { return q + x.amount; }, 0)) }));
  if (rep.basis === 'pay') { var nc = rep.st.filter(function (x) { return !isISO(x.check); }); if (nc.length) n.push(w.t('nNoCheck', { n: w.pl(nc.length, w.lang === 'ru' ? 'stg' : 'st') })); }
  return n;
}
R.build = build; R.repDate = repDate;
/* a name for the files: only characters every computer accepts */
function safe(s, n) { return String(s || '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N} ._\-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 80).replace(/[. ]+$/, ''); }
R.fileName = function (rep, ext) { return safe([rep.co || rep.name, rep.w.t('title'), rep.w.range(rep.from, rep.to).replace(/–/g, '-').replace(/,/g, '')].filter(Boolean).join(' - '), 120) + '.' + ext; };
function extOf(o) { return ((String(o.file || '').match(/\.([A-Za-z0-9]{1,5})$/) || [])[1] || 'pdf').toLowerCase(); }
R.docName = function (o, w) { return safe([o.code, o.rd, vendor(o, w), r2(o.amount).toFixed(2)].join(' '), 110) + '.' + extOf(o); };

/* ---------------- libraries, on first use ---------------- */
var libs = {};
function script(name, test) {
  if (test()) return Promise.resolve();
  return libs[name] || (libs[name] = new Promise(function (ok, bad) {
    var s = document.createElement('script'); s.src = BASE + 'vendor/' + name; s.onload = function () { ok(); };
    s.onerror = function () { delete libs[name]; s.remove(); bad(new Error('load failed: ' + name)); }; document.head.appendChild(s);
  }));
}
async function bytes(url) { var r = await fetch(url); if (!r.ok) throw new Error('load failed: ' + r.status); return new Uint8Array(await r.arrayBuffer()); }
var fonts = null;
async function loadPdf() {
  await Promise.all([script('pdf-lib.min.js', function () { return !!G.PDFLib; }), script('fontkit.umd.min.js', function () { return !!G.fontkit; })]);
  if (!fonts) { var n = ['sans-400', 'sans-700', 'cond-700', 'cond-800'], f = await Promise.all(n.map(function (x) { return bytes(BASE + 'vendor/fonts/' + x + '.ttf'); })); fonts = { r: f[0], b: f[1], c: f[2], h: f[3] }; }
}
function loadZip() { return script('fflate.min.js', function () { return !!G.fflate; }); }
var pdfjs = null;
async function rasterPdf(data) {
  if (!pdfjs) { var m = await import(BASE + 'vendor/pdf.min.js'); m.GlobalWorkerOptions.workerSrc = BASE + 'vendor/pdf.worker.min.js'; pdfjs = m; }
  var doc = await pdfjs.getDocument({ data: data.slice() }).promise, out = [];
  for (var i = 1; i <= Math.min(doc.numPages, 40); i++) {
    var p = await doc.getPage(i), v = p.getViewport({ scale: 1 }), k = Math.min(1700 / Math.max(v.width, v.height), 3), vp = p.getViewport({ scale: k }), cv = document.createElement('canvas');
    cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    await p.render({ canvasContext: cv.getContext('2d'), viewport: vp, background: '#ffffff' }).promise;
    out.push(await toJpeg(cv));
  }
  return out;
}
function toJpeg(cv) { return new Promise(function (ok, bad) { cv.toBlob(function (b) { if (!b) return bad(new Error('image')); b.arrayBuffer().then(function (a) { ok({ data: new Uint8Array(a), w: cv.width, h: cv.height }); }, bad); }, 'image/jpeg', 0.82); }); }
/* a photo of a receipt: turned the right way up and small enough to mail */
async function photo(blob) {
  var im;
  try { im = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch (e) {
    im = await new Promise(function (ok, bad) { var x = new Image(), u = URL.createObjectURL(blob); x.onload = function () { ok(x); setTimeout(function () { URL.revokeObjectURL(u); }, 3000); }; x.onerror = function () { URL.revokeObjectURL(u); bad(new Error('image')); }; x.src = u; });
  }
  var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = Math.min(1, 1700 / Math.max(iw, ih)), cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(iw * k)); cv.height = Math.max(1, Math.round(ih * k));
  var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height);
  return toJpeg(cv);
}

/* ---------------- PDF ---------------- */
var EM = {
  b: 'M 256 172 C 326 172 378 220 380 292 C 381 336 377 364 372 390 C 380.8 406 390.4 420 397.2 432 C 385.6 436 372 434 362 428 C 348 446 330 456 306 460 L 302 458 L 265 330 L 256 330 L 247 330 L 210 458 L 206 460 C 182 456 164 446 150 428 C 140 434 126.4 436 114.8 432 C 121.6 420 131.2 406 140 390 C 135 364 131 336 132 292 C 134 220 186 172 256 172 Z M 211.6 170.9 L 163.9 73.2 Q 154.3 53.5 167.2 47.7 A 232 232 0 0 1 344.8 47.7 Q 357.7 53.5 348.1 73.2 L 300.4 170.9 L 295 169 L 289.5 167.4 L 284 166.1 L 278.4 165 L 272.8 164.1 L 267.2 163.5 L 261.6 163.1 L 256 163 L 250.4 163.1 L 244.8 163.5 L 239.2 164.1 L 233.6 165 L 228 166.1 L 222.5 167.4 L 217 169 L 211.6 170.9 Z',
  v: 'M 256 320 L 264 306 L 266 299 L 346 277 Q 356 274 354 285 L 350 298 Q 348 303 342 304 L 271 327 Q 265 329 265 332 L 302 459 L 256 459 L 210 459 L 247 332 Q 247 329 241 327 L 170 304 Q 164 303 162 298 L 158 285 Q 156 274 166 277 L 246 299 L 248 306 L 256 320 Z'
};
/* getFile(doc) -> Blob; onStep(done, all) */
async function pdf(rep, o) {
  o = o || {}; await loadPdf();
  var L = G.PDFLib, w = rep.w, t = w.t, doc = await L.PDFDocument.create(); doc.registerFontkit(G.fontkit);
  var F = {}; for (var fk in fonts) F[fk] = await doc.embedFont(fonts[fk], { subset: false });
  var has = {}; F.r.getCharacterSet().forEach(function (c) { has[c] = 1; });
  function clean(s) { return Array.from(String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').normalize('NFC')).map(function (c) { return has[c.codePointAt(0)] ? c : c === '\u202f' || c === '\u2009' ? ' ' : ''; }).join('').replace(/ {2,}/g, ' '); }
  function rgb(h) { return L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255); }
  var K = { ink: rgb('#14181e'), mut: rgb('#5d6773'), dim: rgb('#8b95a1'), line: rgb('#dfe3e9'), soft: rgb('#f4f6f8'), acc: rgb('#ffc400'), amb: rgb('#e0962e'), red: rgb('#cc3a42'), grn: rgb('#12875a'), white: rgb('#ffffff'), warn: rgb('#fff4e0') };
  var W = 612, H = 792, M = 42, CW = W - 2 * M, BOT = 742, p = null, y = 0, pages = [], marks = [], later = [];
  doc.setTitle(clean([rep.co || rep.name, t('title'), w.range(rep.from, rep.to)].filter(Boolean).join(' · '))); doc.setCreator('Accounting Gladiator'); doc.setProducer('Accounting Gladiator'); doc.setLanguage(w.lang);
  function newPage() { p = doc.addPage([W, H]); pages.push(p); y = M; return p; }
  function wid(s, f, z) { return F[f].widthOfTextAtSize(s, z); }
  function fit(s, f, z, max) { s = clean(s); if (!max || wid(s, f, z) <= max) return s; while (s.length > 1 && wid(s + '…', f, z) > max) s = s.slice(0, -1); return s.replace(/[ ,.·]+$/, '') + '…'; }
  function put(pg, s, x, yy, q) { q = q || {}; var f = q.f || 'r', z = q.z || 9.5; s = fit(s, f, z, q.max); if (!s) return 0; var ww = wid(s, f, z); pg.drawText(s, { x: q.a === 'r' ? x - ww : q.a === 'c' ? x - ww / 2 : x, y: H - yy, size: z, font: F[f], color: q.c || K.ink }); return ww; }
  function txt(s, x, yy, q) { return put(p, s, x, yy, q); }
  function wrap(s, f, z, max, lines) {
    var ws = clean(s).trim().split(' '), out = [], cur = '';
    ws.forEach(function (x) { var n = cur ? cur + ' ' + x : x; if (cur && wid(n, f, z) > max) { out.push(cur); cur = x; } else cur = n; }); if (cur) out.push(cur);
    if (lines && out.length > lines) { out = out.slice(0, lines - 1).concat([out.slice(lines - 1).join(' ')]); }
    return out.map(function (x) { return fit(x, f, z, max); });
  }
  function rect(x, yy, ww, h, c) { if (ww > 0 && h > 0) p.drawRectangle({ x: x, y: H - yy - h, width: ww, height: h, color: c }); }
  function line(yy, c, th) { p.drawLine({ start: { x: M, y: H - yy }, end: { x: W - M, y: H - yy }, thickness: th || 0.6, color: c || K.line }); }
  function link(pg, x, yy, ww, h, target) { pg.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, H - yy - h, x + ww, H - yy], Border: [0, 0, 0], Dest: [target.ref, 'XYZ', null, null, null] }))); }
  function need(h) { if (y + h > BOT) { newPage(); return true; } return false; }
  function h2(s, sub, keep) { need((keep || 70) + (sub ? 14 : 0)); y += 20; txt(s, M, y, { f: 'c', z: 15 }); if (sub) { y += 13; txt(sub, M, y, { z: 9, c: K.mut, max: CW }); } y += 9; }
  function mark(s, lvl) { marks.push({ s: clean(s), page: p, lvl: lvl || 0 }); }

  /* a table that carries its header to the next page. cols: { w, a, t }; rows: { c: [cell], k: 'row' | 'grp' | 'sum' }; cell: string | { t, s, c, b, doc } */
  function table(cols, rows) {
    var xs = [], x = M; cols.forEach(function (c) { xs.push(x); x += c.w; });
    function hd() { rect(M, y, CW, 17, K.soft); cols.forEach(function (c, i) { txt(c.t || '', c.a === 'r' ? xs[i] + c.w - 6 : xs[i] + 6, y + 11.6, { f: 'b', z: 7.8, c: K.mut, a: c.a, max: c.w - 8 }); }); y += 17; }
    if (y + 17 + 22 > BOT) newPage(); hd();
    rows.forEach(function (r, ri) {
      var two = r.c.some(function (c) { return c && c.s; }), h = r.k === 'grp' ? 21 : two ? 27 : 18, next = r.k === 'grp' ? 28 : 0;
      if (y + h + next > BOT) { newPage(); hd(); }
      if (r.k === 'sum') rect(M, y, CW, h, K.soft);
      if (r.k !== 'sum' && ri && r.k !== 'grp') line(y, K.line, 0.5);
      r.c.forEach(function (c, i) {
        if (c == null || c === '') return; if (typeof c !== 'object') c = { t: c };
        var col = cols[i], span = r.k === 'grp' && i === 0 ? CW - 110 : col.w, rx = col.a === 'r' || (r.k === 'grp' && i > 0), x0 = rx ? xs[i] + col.w - 6 : xs[i] + 6, f = r.k ? 'b' : c.b ? 'b' : 'r', z = r.k === 'grp' ? 9.6 : 9, by = y + (two && r.k !== 'grp' ? 11.5 : h / 2 + 3.2) + (r.k === 'grp' ? 2 : 0);
        if (c.bar != null) { rect(xs[i] + 6, y + h / 2 - 3, (col.w - 48) * Math.min(1, c.bar), 6, c.col || K.acc); txt(c.t, xs[i] + col.w - 6, by, { z: 8.5, a: 'r', c: K.mut }); return; }
        if (c.doc) { later.push({ page: p, x: x0, y: by, id: c.doc.id, a: rx ? 'r' : '', f: f, h: h, y0: y }); return; }
        txt(c.t, x0, by, { f: f, z: z, a: rx ? 'r' : '', c: c.c || (r.k === 'grp' ? K.ink : null), max: span - 10 });
        if (c.s) txt(c.s, x0, by + 10.4, { z: 7.9, a: rx ? 'r' : '', c: K.mut, max: span - 10 });
      });
      y += h;
    });
    line(y, K.line, 0.6);
  }

  /* ---- page 1: the answer ---- */
  newPage(); mark(t('sSum'));
  var k = 0.088;
  p.drawSvgPath(EM.b, { x: M - 112 * k, y: H - M + 46 * k - 4, scale: k, color: K.acc }); p.drawSvgPath(EM.v, { x: M - 112 * k, y: H - M + 46 * k - 4, scale: k, color: K.ink });
  var per = w.range(rep.from, rep.to), pw = Math.max(wid(clean(per), 'h', 19), 90);
  txt(rep.co || rep.name || t('title'), M + 36, M + 17, { f: 'h', z: 21, max: CW - 36 - pw - 18 });
  txt([rep.co && rep.name ? rep.name : '', t('title')].filter(Boolean).join(' · '), M + 36, M + 32, { z: 10, c: K.mut, max: CW - 36 - 130 });
  txt(per, W - M, M + 17, { f: 'h', z: 19, a: 'r' }); txt(t('prepared', { d: w.d(rep.today) }), W - M, M + 32, { z: 9, c: K.mut, a: 'r' });
  y = M + 44; rect(M, y, CW, 2, K.acc); y += 2;
  if (!rep.all.length) { y += 40; txt(t('none'), M, y, { z: 12, c: K.mut }); }
  else {
    var T = rep.T, base = rep.income, neg = rep.profit < 0, bw = (CW - 2 * 26) / 3, bx = [M, M + bw + 26, M + 2 * (bw + 26)];
    y += 14;
    [[t('gross'), usd(rep.income), T.stN ? w.pl(T.stN, 'st') : '', K.ink], [t('exp'), usd(rep.exp), base > 0 ? t('ofGross', { p: pct(rep.exp / base * 100) }) : '', K.ink], [t(neg ? 'loss' : 'profit'), usd(rep.profit), base > 0 ? t('ofGross', { p: pct(rep.profit / base * 100) }).replace('-', '−') : '', neg ? K.red : K.grn]].forEach(function (q, i) {
      txt(q[0], bx[i], y + 9, { f: 'b', z: 9, c: K.mut, max: bw }); txt(q[1], bx[i], y + 34, { f: 'h', z: 25, c: q[3], max: bw }); txt(q[2], bx[i], y + 47, { z: 8.8, c: K.mut, max: bw });
      if (i) txt(i === 1 ? '−' : '=', bx[i] - 15, y + 33, { f: 'c', z: 18, c: K.dim, a: 'c' });
    });
    y += 60;
    if (base > 0) {
      var segs = [[t('heldS'), rep.held, K.amb], [t('ownS'), rep.own, K.red], [t('leftS'), Math.max(rep.profit, 0), K.grn]].filter(function (s) { return s[1] > 0.004; }), tot = segs.reduce(function (s, q) { return s + q[1]; }, 0), sx = M;
      segs.forEach(function (s, i) { var sw = s[1] / tot * CW; rect(sx, y, sw - (i < segs.length - 1 ? 1.5 : 0), 13, s[2]); sx += sw; });
      y += 13; sx = M;
      segs.forEach(function (s) { rect(sx, y + 9, 7, 7, s[2]); txt(s[0], sx + 11, y + 15.4, { z: 9, c: K.mut }); txt(usd(s[1]) + ' · ' + pct(s[1] / base * 100), sx + 11, y + 28, { f: 'c', z: 12 }); sx += CW / 3; });
      y += 34;
      if (T.stN) { rect(M, y + 4, CW, 22, K.soft); txt(t('bank', { a: usd(rep.received) }) + (T.income ? t('bankInc', { a: usd(T.income) }) : ''), M + 8, y + 18.4, { f: 'b', z: 9.6, max: CW - 16 }); y += 26; }
    }
    if (rep.note) { var nl = wrap(rep.note, 'r', 9.6, CW - 20, 12); y += 10; need(nl.length * 13 + 14); rect(M, y, CW, nl.length * 13 + 12, K.warn); rect(M, y, 3, nl.length * 13 + 12, K.acc); nl.forEach(function (s, i) { txt(s, M + 12, y + 15 + i * 13, { z: 9.6 }); }); y += nl.length * 13 + 12; }
    if (rep.cats.length) {
      var mx = rep.cats[0].sum || 1;
      h2(t('byCat'));
      table([{ w: 186, t: t('cat') }, { w: 92, a: 'r', t: t('heldS') }, { w: 84, a: 'r', t: t('ownS') }, { w: 74, a: 'r', t: t('total') }, { w: 92, t: t('share') }],
        rep.cats.map(function (c) { return { c: [w.cat(c.key), c.held ? usd(c.held) : '', c.own ? usd(c.own) : '', { t: usd(c.sum), b: 1 }, { t: pct(rep.exp ? c.sum / rep.exp * 100 : 0), bar: Math.max(0, c.sum / mx), col: K.acc }] }; })
          .concat([{ k: 'sum', c: [t('total'), usd(rep.held), usd(rep.own), usd(rep.exp), ''] }]));
    }
    if (rep.months.length > 1) {
      h2(t('byMonth'));
      table([{ w: 128, t: t('month') }, { w: 80, a: 'r', t: t('grossH') }, { w: 80, a: 'r', t: t('heldH') }, { w: 80, a: 'r', t: t('recv') }, { w: 80, a: 'r', t: t('own') }, { w: 80, a: 'r', t: t('profH') }],
        rep.months.map(function (m) { var q = m.t; return { c: [w.mon(m.key), usd(q.gross + q.income), usd(q.ded), usd(q.net + q.income), usd(q.own), { t: usd(q.profit), b: 1, c: q.profit < 0 ? K.red : null }] }; })
          .concat([{ k: 'sum', c: [t('total'), usd(rep.income), usd(rep.held), usd(r2(T.net + T.income)), usd(rep.own), usd(rep.profit)] }]));
    }
    h2(t('notes'), '', 36 + rep.notes.length * 16);
    rep.notes.forEach(function (n) { var ls = wrap(n, 'r', 9.3, CW - 14); need(ls.length * 12.5 + 4); ls.forEach(function (s, i) { if (!i) rect(M + 2, y + 5.4, 3.4, 3.4, K.amb); txt(s, M + 12, y + 10.5, { z: 9.3 }); y += 12.5; }); y += 3; });

    /* ---- income ---- */
    if (rep.st.length || rep.oth.length) {
      if (y > M + 150) newPage(); mark(t('inc')); if (y < M + 4) y -= 8; else y += 8; h2(t('inc'), rep.st.length ? t('incS') : '');
      if (rep.st.length) {
        table([{ w: 32, t: t('doc') }, { w: 72, t: t('paidOn') }, { w: 98, t: t('period') }, { w: 118, t: t('from') }, { w: 70, a: 'r', t: t('grossH') }, { w: 70, a: 'r', t: t('heldH') }, { w: 68, a: 'r', t: t('recv') }],
          rep.st.map(function (x) { return { c: [{ t: x.code, b: 1 }, w.d(x.check) || '—', { t: isISO(x.pStart) && isISO(x.pEnd) ? w.range(x.pStart, x.pEnd).replace(/,? \d{4}$/, '') : '… – ' + w.d(x.pEnd || x.date, false), s: [x.loadsN ? t('fLoads') + ': ' + x.loadsN : '', x.miles ? int(x.miles) + ' mi' : ''].filter(Boolean).join(' · ') }, { t: x.title, s: x.ref }, usd(x.gross), usd(x.ded), { t: usd(x.net), b: 1 }] }; })
            .concat([{ k: 'sum', c: ['', t('total'), '', '', usd(T.gross), usd(T.ded), usd(T.net)] }]));
        var dk = C.DED_KEYS.filter(function (q) { return T.dedBy[q]; }), rest = [];
        if (dk.length > 7) { rest = dk.slice(6); dk = dk.slice(0, 6); }
        if (dk.length) {
          h2(t('ded'), '', 90);
          var cw = (CW - 32 - 72 - 62) / (dk.length + (rest.length ? 1 : 0)), sh = { pct: ['Процент', 'Commission'], eld: ['Логбук', 'Logbook'], reg: ['Налоги', 'Taxes, permits'], maint: ['Ремонт', 'Repairs'] };
          var nm = function (q) { q = dedCat(q); return sh[q] ? sh[q][w.lang === 'en' ? 1 : 0] : w.cat(q); };
          table([{ w: 32, t: t('doc') }].concat(dk.map(function (q) { return { w: cw, a: 'r', t: nm(q) }; }), rest.length ? [{ w: cw, a: 'r', t: t('c.other') }] : [], [{ w: 72, a: 'r', t: t('total') }, { w: 62, a: 'r', t: t('file') }]),
            rep.st.map(function (x) { return { c: [{ t: x.code, b: 1 }].concat(dk.map(function (q) { return x.dedBy[q] ? usd(x.dedBy[q]) : '—'; }), rest.length ? [usd(rest.reduce(function (s, q) { return s + (x.dedBy[q] || 0); }, 0))] : [], [{ t: usd(x.ded), b: 1 }, { doc: x }]) }; })
              .concat([{ k: 'sum', c: [''].concat(dk.map(function (q) { return usd(T.dedBy[q]); }), rest.length ? [usd(rest.reduce(function (s, q) { return s + T.dedBy[q]; }, 0))] : [], [usd(T.ded), '']) }]));
        }
      }
      if (rep.oth.length) {
        h2(t('otherInc'));
        table([{ w: 32, t: t('doc') }, { w: 78, t: t('date') }, { w: 268, t: t('from') }, { w: 80, a: 'r', t: t('amount') }, { w: 70, a: 'r', t: t('file') }], rep.oth.map(function (x) { return { c: [{ t: x.code, b: 1 }, w.d(x.rd), { t: vendor(x, w), s: x.note }, { t: usd(x.amount), b: 1 }, { doc: x }] }; })
          .concat([{ k: 'sum', c: ['', t('total'), '', usd(T.income), ''] }]));
      }
    }
    /* ---- own expenses, by category ---- */
    var EC = [{ w: 32, t: t('doc') }, { w: 78, t: t('date') }, { w: 268, t: t('to') }, { w: 80, a: 'r', t: t('amount') }, { w: 70, a: 'r', t: t('xReceipt') }];
    var er = function (x) { var wh = what(x, w); return { c: [{ t: x.code, b: 1 }, w.d(x.rd), { t: vendor(x, w) + (wh ? ' — ' + wh : ''), s: [w.veh(x.veh), x.ref, x.note, x.kind === 'invoice' && !x.paid ? t('unpaid') : ''].filter(Boolean).join(' · ') }, { t: usd(x.amount), b: 1 }, { doc: x }] }; };
    if (rep.ownList.length) {
      newPage(); mark(t('ownT')); y -= 8; h2(t('ownT'), t(o.files === false ? 'ownTSz' : 'ownTS'));
      var rows = []; rep.cats.filter(function (c) { return c.list.length; }).sort(function (a, b) { return b.own - a.own; }).forEach(function (c) { rows.push({ k: 'grp', c: [w.cat(c.key), '', '', usd(c.own)] }); c.list.forEach(function (x) { rows.push(er(x)); }); });
      rows.push({ k: 'sum', c: ['', t('total'), '', usd(rep.own), ''] }); table(EC, rows);
    }
    if (rep.unpaid.length) { h2(t('unpaidT')); table(EC, rep.unpaid.map(er).concat([{ k: 'sum', c: ['', t('total'), '', usd(rep.unpaidSum), ''] }])); }
    var fc = [[t('fSt'), T.stN ? int(T.stN) : ''], [t('fLoads'), T.loads ? int(T.loads) : ''], [t('fMiles'), T.miles ? int(T.miles) : ''], [t('fGal'), rep.gal ? int(rep.gal) : ''], [t('fDays'), rep.days ? int(rep.days) : '']].filter(function (q) { return q[1]; });
    if (fc.length && !(rep.trips.length || T.stN)) fc = [];
    if (fc.length) { h2(t('facts'), '', 70); var fw = CW / fc.length; rect(M, y, CW, 38, K.soft); fc.forEach(function (q, i) { txt(q[0], M + 8 + i * fw, y + 13, { z: 8.3, c: K.mut, max: fw - 12 }); txt(q[1], M + 8 + i * fw, y + 29, { f: 'c', z: 14 }); }); y += 38; }
    if (rep.trips.length) {
      h2(t('tripsT'), t('tripsS'));
      table([{ w: 208, t: t('trip') }, { w: 120, t: t('left') }, { w: 120, t: t('back') }, { w: 80, a: 'r', t: t('days') }], rep.trips.map(function (x) { return { c: [x.name, w.d(x.a), x.live ? '…' : w.d(x.b), { t: int(x.days), b: 1 }] }; }).concat([{ k: 'sum', c: [t('total'), '', '', int(rep.days)] }]));
    }
  }

  /* ---- the documents themselves ---- */
  var at = {}, list = o.files === false || !o.getFile ? [] : rep.all.filter(function (x) { return x.file && !(o.statements === false && x.kind === 'statement'); }), done = 0, bad = [], first = true;
  if (o.onStep) o.onStep(0, list.length);
  for (var li = 0; li < list.length; li++) {
    var x = list[li], sheets = null;
    try { sheets = await sheetsOf(L, doc, await o.getFile(x), extOf(x)); } catch (e) { sheets = null; bad.push(x); }
    if (o.stop && o.stop()) throw new Error('stopped');
    var n = sheets ? sheets.length : 1;
    for (var si = 0; si < n; si++) {
      newPage(); if (first) { mark(t('docs')); first = false; }
      if (!si) { at[x.id] = p; mark(x.code + ' · ' + vendor(x, w) + ' · ' + usd(x.kind === 'statement' ? x.net : x.amount), 1); }
      rect(0, 0, W, 34, K.soft); rect(0, 34, W, 1.4, K.acc);
      var cwid = wid(x.code, 'h', 15) + 14; rect(M - 18, 7, cwid, 20, K.ink); txt(x.code, M - 11, 22.4, { f: 'h', z: 15, c: K.white });
      var am = usd(x.kind === 'statement' ? x.net : x.amount), aw = txt(am, W - M + 18, 22, { f: 'c', z: 14, a: 'r' });
      txt([w.d(x.rd), vendor(x, w), x.ref, what(x, w), n > 1 ? t('docPg', { a: si + 1, b: n }) : ''].filter(Boolean).join(' · '), M - 18 + cwid + 9, 21.4, { z: 9.4, max: W - 2 * M + 36 - cwid - aw - 24 });
      if (sheets) sheets[si].draw(p, { x: 24, y: 28, w: W - 48, h: H - 34 - 10 - 28 }); else txt(t('failed'), M, 80, { z: 11, c: K.mut });
    }
    sheets = null; done++; if (o.onStep) o.onStep(done, list.length);
    await new Promise(function (r) { setTimeout(r, 0); });
  }
  /* now the page numbers are known: write them into the lists, with a jump to the receipt */
  later.forEach(function (q) {
    var d = null; rep.all.forEach(function (z) { if (z.id === q.id) d = z; }); if (!d) return;
    var pg = at[q.id], s, c = K.mut;
    if (pg) { s = t('page', { n: pages.indexOf(pg) + 1 }); c = rgb('#0b6aa8'); } else if (!d.file) { s = t(d.kind === 'statement' || d.kind === 'income' ? 'noFileS' : 'noFile'); c = d.kind === 'statement' || d.kind === 'income' ? K.dim : K.red; } else s = t('yes');
    var ww = put(q.page, s, q.x, q.y, { z: 8.8, a: q.a, c: c, f: pg ? 'b' : 'r' }); if (pg) link(q.page, q.x - ww - 8, q.y0, ww + 14, q.h, pg);
  });
  var foot = [rep.co || rep.name, t('title'), per].filter(Boolean).join(' · ');
  pages.forEach(function (pg, i) { put(pg, foot, M, 772, { z: 7.8, c: K.dim, max: CW - 90 }); put(pg, t('pg', { a: i + 1, b: pages.length }), W - M, 772, { z: 7.8, c: K.dim, a: 'r' }); });
  outline(L, doc, marks);
  var out = await doc.save({ useObjectStreams: true });
  return { data: out, pages: pages.length, docs: list.length - bad.length, bad: bad };
}
/* one uploaded file as drawable sheets */
async function sheetsOf(L, doc, blob, ext) {
  var isPdf = ext === 'pdf' || /pdf/i.test(blob.type || '');
  function img(e) { return { draw: function (pg, b) { var k = Math.min(b.w / e.width, b.h / e.height, 1.2); pg.drawImage(e, { x: b.x + (b.w - e.width * k) / 2, y: b.y + b.h - e.height * k, width: e.width * k, height: e.height * k }); } }; }
  if (!isPdf) return [img(await doc.embedJpg((await photo(blob)).data))];
  var data = new Uint8Array(await blob.arrayBuffer());
  try {
    var src = await L.PDFDocument.load(data), ps = src.getPages(), out = [];
    ps.forEach(function (q) { var a = q.node.Annots(); if (a) for (var i = 0; i < a.size(); i++) { var z = a.lookup(i), sb = z && z.get && z.get(L.PDFName.of('Subtype')); if (sb && String(sb) !== '/Link') throw new Error('annotations'); } });   /* filled forms and notes would be lost: draw such files as pictures */
    for (var i = 0; i < ps.length; i++) {
      var q = ps[i], cb = q.getCropBox(), rot = ((q.getRotation().angle % 360) + 360) % 360, em = await doc.embedPage(q, { left: cb.x, bottom: cb.y, right: cb.x + cb.width, top: cb.y + cb.height });
      out.push(sheet(em, cb.width, cb.height, rot));
    }
    await doc.flush();
    return out;
  } catch (e) {
    var im = await rasterPdf(data), r = []; for (var j = 0; j < im.length; j++) r.push(img(await doc.embedJpg(im[j].data))); return r;
  }
  function sheet(em, w0, h0, rot) {
    return { draw: function (pg, b) {
      var side = rot === 90 || rot === 270, vw = side ? h0 : w0, vh = side ? w0 : h0, k = Math.min(b.w / vw, b.h / vh, 1.6), x = b.x + (b.w - vw * k) / 2, yy = b.y + b.h - vh * k, sw = w0 * k, s2 = h0 * k;
      var pos = rot === 90 ? [x, yy + sw, -90] : rot === 180 ? [x + sw, yy + s2, 180] : rot === 270 ? [x + s2, yy, 90] : [x, yy, 0];
      pg.drawPage(em, { x: pos[0], y: pos[1], width: sw, height: s2, rotate: L.degrees(pos[2]) });
    } };
  }
}
/* bookmarks on the side of the PDF: two levels */
function outline(L, doc, marks) {
  if (!marks.length) return;
  var cx = doc.context, N = L.PDFName.of, root = cx.nextRef(), it = marks.map(function (m) { return { m: m, ref: cx.nextRef(), kids: [] }; }), top = [], cur = null;
  it.forEach(function (x) { if (x.m.lvl && cur) cur.kids.push(x); else { top.push(x); cur = x; } });
  function chain(list, parent) {
    list.forEach(function (x, i) {
      var d = cx.obj({ Dest: [x.m.page.ref, 'XYZ', null, null, null] }); d.set(N('Title'), L.PDFHexString.fromText(x.m.s)); d.set(N('Parent'), parent);
      if (i) d.set(N('Prev'), list[i - 1].ref); if (i < list.length - 1) d.set(N('Next'), list[i + 1].ref);
      if (x.kids.length) { d.set(N('First'), x.kids[0].ref); d.set(N('Last'), x.kids[x.kids.length - 1].ref); d.set(N('Count'), L.PDFNumber.of(x.kids.length)); chain(x.kids, x.ref); }
      cx.assign(x.ref, d);
    });
  }
  chain(top, root);
  var r = cx.obj({ Type: 'Outlines', Count: marks.length }); r.set(N('First'), top[0].ref); r.set(N('Last'), top[top.length - 1].ref); cx.assign(root, r); doc.catalog.set(N('Outlines'), root);
}
R.pdf = pdf;

/* ---------------- Excel (.xlsx written by hand: small, with real dates, money formats and live totals) ---------------- */
var XS = { n: 0, head: 1, money: 2, date: 3, int: 4, bold: 5, sum: 6, title: 7, mut: 8, sumT: 9, dec: 10, wrap: 11, headR: 12, ind: 13 };
function xe(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function colN(i) { var s = ''; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; }
function serial(iso) { var p = iso.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5) + 25569; }
/* cell: null | string | { v, s, f } — v number or string, d ISO date, f formula */
function sheetXml(sh) {
  var rows = sh.rows.map(function (r, ri) {
    return '<row r="' + (ri + 1) + '"' + (r.h ? ' ht="' + r.h + '" customHeight="1"' : '') + '>' + (r.c || r).map(function (c, ci) {
      if (c == null || c === '') return ''; var ref = colN(ci) + (ri + 1);
      if (typeof c !== 'object') c = { v: c };
      if (c.d != null) return isISO(c.d) ? '<c r="' + ref + '" s="' + XS.date + '"><v>' + serial(c.d) + '</v></c>' : '';
      if (c.f) return '<c r="' + ref + '" s="' + (c.s || 0) + '"><f>' + xe(c.f) + '</f><v>' + c.v + '</v></c>';
      if (typeof c.v === 'number') return '<c r="' + ref + '" s="' + (c.s || 0) + '"><v>' + c.v + '</v></c>';
      return c.v === '' ? '<c r="' + ref + '" s="' + (c.s || 0) + '"/>' : '<c r="' + ref + '" s="' + (c.s || 0) + '" t="inlineStr"><is><t xml:space="preserve">' + xe(c.v) + '</t></is></c>';
    }).join('') + '</row>';
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"' + (sh.grid === false ? ' showGridLines="0"' : '') + (sh.first ? ' tabSelected="1"' : '') + '>' +
    (sh.freeze ? '<pane ySplit="' + sh.freeze + '" topLeftCell="A' + (sh.freeze + 1) + '" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>' +
    sh.w.map(function (x, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + x + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' + rows + '</sheetData>' + (sh.filter ? '<autoFilter ref="' + sh.filter + '"/>' : '') +
    '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
}
var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00;[Red]\\-&quot;$&quot;#,##0.00;&quot;–&quot;"/><numFmt numFmtId="165" formatCode="mm/dd/yyyy"/><numFmt numFmtId="166" formatCode="#,##0.0"/></numFmts>' +
  '<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF5D6773"/><name val="Calibri"/></font></fonts>' +
  '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF20262E"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF1C2"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="2"><border/><border><left/><right/><top style="thin"><color rgb="FF20262E"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="14">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left" indent="1"/></xf>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
/* r: which columns hold numbers */
function hdr(a, r, h) { return { h: h || 32, c: a.map(function (x, i) { return { v: x, s: r && r.indexOf(i) >= 0 ? XS.headR : XS.head }; }) }; }
function m$(v) { return { v: r2(v), s: XS.money }; }
/* names: { docId: 'Income/S1 ...pdf' } adds a column with the file's place in the ZIP */
async function xlsx(rep, names) {
  await loadZip();
  var w = rep.w, t = w.t, T = rep.T, sh = [], qn = function (n) { return "'" + n.replace(/'/g, "''") + "'"; };
  function total(rows, label, at, cols, ncol, hd) {      /* the sum line under a list */
    var a = hd + 1, b = rows.length, r = []; for (var i = 0; i < ncol; i++) r.push({ v: '', s: XS.sumT });
    r[at] = { v: label, s: XS.sumT }; cols.forEach(function (c) { var L = colN(c.i); r[c.i] = { f: 'SUM(' + L + a + ':' + L + b + ')', v: r2(c.v), s: XS.sum }; }); rows.push(r);
  }
  /* income */
  var I = [hdr([t('doc'), t('paidOn'), t('xPStart'), t('xPEnd'), t('from'), t('xNo'), t('fLoads'), t('fMiles'), t('gross'), t('heldS'), t('recv')].concat(names ? [t('file')] : []), [6, 7, 8, 9, 10])];
  rep.st.forEach(function (x) { I.push([x.code, { d: x.check }, { d: x.pStart }, { d: x.pEnd }, x.title, x.ref, { v: x.loadsN, s: XS.int }, { v: Math.round(x.miles), s: XS.int }, m$(x.gross), m$(x.ded), m$(x.net)].concat(names ? [{ v: names[x.id] || t('noFileS'), s: XS.ind }] : [])); });
  rep.oth.forEach(function (x) { I.push([x.code, { d: x.rd }, null, null, vendor(x, w), x.note, null, null, m$(x.amount), null, m$(x.amount)].concat(names ? [{ v: names[x.id] || t('noFileS'), s: XS.ind }] : [])); });
  var iEnd = I.length; if (iEnd > 1) total(I, t('total'), 0, [{ i: 8, v: rep.income }, { i: 9, v: T.ded }, { i: 10, v: r2(T.net + T.income) }], I[0].c.length, 1);
  /* withheld lines */
  var Dd = [hdr([t('doc'), t('paidOn'), t('cat'), t('xLine'), t('amount')], [4])], dSum = 0;
  rep.st.forEach(function (x) {
    var ls = !x.d.edited && Array.isArray(x.d.ded) ? x.d.ded : [], s = r2(ls.reduce(function (q, z) { return q + num(z.total); }, 0));
    if (!ls.length || Math.abs(s - x.ded) > 0.011) ls = Object.keys(x.dedBy).map(function (q) { return { key: q, desc: '', total: x.dedBy[q] }; });     /* edited by hand: the lines of the PDF no longer add up */
    ls.forEach(function (z) { dSum += num(z.total); Dd.push([x.code, { d: x.rd }, w.cat(dedCat(z.key || 'other')), [z.type, String(z.desc || '').replace(/^from_gross:\s*/i, '')].filter(Boolean).join(': '), m$(num(z.total))]); });
  });
  var dEnd = Dd.length; if (dEnd > 1) total(Dd, t('total'), 0, [{ i: 4, v: dSum }], 5, 1);
  /* expenses */
  var E = [hdr([t('doc'), t('date'), t('cat'), t('xVendor'), t('xWhat'), t('xNo'), t('xFor'), t('xNote'), t('amount'), t('xReceipt')], [8])];
  rep.ownList.forEach(function (x) { E.push([x.code, { d: x.rd }, w.cat(x.cat), vendor(x, w), what(x, w), x.ref, w.veh(x.veh) || t('v.gen'), [x.note, x.kind === 'invoice' && !x.paid ? t('unpaid') : ''].filter(Boolean).join(' · '), m$(x.amount), { v: names ? names[x.id] || t('noFile') : t(x.file ? 'yes' : 'noFile'), s: XS.ind }]); });
  var eEnd = E.length; if (eEnd > 1) total(E, t('total'), 0, [{ i: 8, v: rep.own }], 10, 1);
  if (rep.unpaid.length) { E.push([]); E.push([{ v: t('unpaidT'), s: XS.bold }]); rep.unpaid.forEach(function (x) { E.push([x.code, { d: x.rd }, w.cat(x.cat), vendor(x, w), what(x, w), x.ref, w.veh(x.veh) || t('v.gen'), x.note, m$(x.amount), { v: names ? names[x.id] || t('noFile') : t(x.file ? 'yes' : 'noFile'), s: XS.ind }]); }); }
  /* loads */
  var Q = [hdr([t('xStNo'), t('date'), t('xNo'), t('xPu'), t('xDel'), t('fMiles'), t('grossH')], [5, 6])];
  rep.st.forEach(function (x) { (Array.isArray(x.d.loads) ? x.d.loads : []).forEach(function (l) { Q.push([x.code, { d: l.date }, String(l.no || ''), String(l.pu || '').replace(/,(?=\S)/g, ', '), String(l.del || '').replace(/,(?=\S)/g, ', '), { v: Math.round(num(l.miles)), s: XS.int }, m$(num(l.gross))]); }); });
  /* summary: live formulas over the lists */
  var S = [], si = qn(t('sInc')), sd = qn(t('sDed')), se = qn(t('sExp'));
  S.push({ h: 24, c: [{ v: rep.co || rep.name || t('title'), s: XS.title }] }); S.push([{ v: [rep.co && rep.name ? rep.name : '', t('title'), w.range(rep.from, rep.to)].filter(Boolean).join(' · '), s: XS.mut }]); S.push([{ v: t('prepared', { d: w.d(rep.today) }), s: XS.mut }]); S.push([]);
  var r0 = S.length + 1;
  S.push([{ v: t('gross'), s: XS.bold }, iEnd > 1 ? { f: 'SUM(' + si + '!I2:I' + iEnd + ')', v: rep.income, s: XS.money } : m$(0)]);
  S.push([t('heldS'), iEnd > 1 ? { f: 'SUM(' + si + '!J2:J' + iEnd + ')', v: rep.held, s: XS.money } : m$(0)]);
  S.push([t('ownS'), eEnd > 1 ? { f: 'SUM(' + se + '!I2:I' + eEnd + ')', v: rep.own, s: XS.money } : m$(0)]);
  S.push([{ v: t(rep.profit < 0 ? 'loss' : 'profit'), s: XS.sumT }, { f: 'B' + r0 + '-B' + (r0 + 1) + '-B' + (r0 + 2), v: rep.profit, s: XS.sum }]);
  S.push([t('recv'), { f: 'B' + r0 + '-B' + (r0 + 1), v: r2(rep.income - rep.held), s: XS.money }]); S.push([]);
  S.push(hdr([t('byCat'), t('heldS'), t('ownS'), t('total')], [1, 2, 3], 22)); var c0 = S.length;
  rep.cats.forEach(function (c) {
    var n = S.length + 1, nm = 'A' + n;
    S.push([w.cat(c.key), dEnd > 1 ? { f: 'SUMIF(' + sd + '!C2:C' + dEnd + ',' + nm + ',' + sd + '!E2:E' + dEnd + ')', v: c.held, s: XS.money } : m$(c.held), eEnd > 1 ? { f: 'SUMIF(' + se + '!C2:C' + eEnd + ',' + nm + ',' + se + '!I2:I' + eEnd + ')', v: c.own, s: XS.money } : m$(c.own), { f: 'B' + n + '+C' + n, v: c.sum, s: XS.money }]);
  });
  if (rep.cats.length) total(S, t('total'), 0, [{ i: 1, v: rep.held }, { i: 2, v: rep.own }, { i: 3, v: rep.exp }], 4, c0);
  if (rep.months.length > 1) { S.push([]); S.push(hdr([t('byMonth'), t('grossH'), t('heldH'), t('recv'), t('own'), t('profH')], [1, 2, 3, 4, 5], 22)); var m0 = S.length; rep.months.forEach(function (m) { var q = m.t; S.push([w.mon(m.key), m$(q.gross + q.income), m$(q.ded), m$(q.net + q.income), m$(q.own), m$(q.profit)]); }); total(S, t('total'), 0, [{ i: 1, v: rep.income }, { i: 2, v: rep.held }, { i: 3, v: r2(T.net + T.income) }, { i: 4, v: rep.own }, { i: 5, v: rep.profit }], 6, m0); }
  if (rep.trips.length) { S.push([]); S.push(hdr([t('tripsT'), t('left'), t('back'), t('days')], [3], 22)); rep.trips.forEach(function (x) { S.push([x.name, { d: x.a }, x.live ? '…' : { d: x.b }, { v: x.days, s: XS.int }]); }); }
  S.push([]); S.push([{ v: t('notes'), s: XS.bold }]); (rep.note ? [rep.note] : []).concat(rep.notes).forEach(function (n) { S.push(['• ' + n]); });

  sh.push({ n: t('sSum'), rows: S, w: [38, 21, 19, 17, 17, 17], grid: false, first: 1 });
  sh.push({ n: t('sInc'), rows: I, w: [7, 12, 12, 12, 28, 16, 8, 10, 15, 17, 15].concat(names ? [54] : []), freeze: 1, filter: iEnd > 1 ? 'A1:' + colN(I[0].c.length - 1) + iEnd : '' });
  if (dEnd > 1) sh.push({ n: t('sDed'), rows: Dd, w: [7, 12, 34, 44, 14], freeze: 1, filter: 'A1:E' + dEnd });
  sh.push({ n: t('sExp'), rows: E, w: [7, 12, 30, 34, 38, 15, 11, 28, 14, names ? 58 : 13], freeze: 1, filter: eEnd > 1 ? 'A1:J' + eEnd : '' });
  if (Q.length > 1) sh.push({ n: t('sLoads'), rows: Q, w: [11, 12, 18, 26, 26, 9, 13], freeze: 1, filter: 'A1:G' + Q.length });
  var enc = G.fflate.strToU8, f = {}, ns = 'http://schemas.openxmlformats.org/', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  f['[Content_Types].xml'] = enc(X + '<Types xmlns="' + ns + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sh.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>');
  f['_rels/.rels'] = enc(X + '<Relationships xmlns="' + ns + 'package/2006/relationships"><Relationship Id="rId1" Type="' + ns + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  f['xl/workbook.xml'] = enc(X + '<workbook xmlns="' + ns + 'spreadsheetml/2006/main" xmlns:r="' + ns + 'officeDocument/2006/relationships"><sheets>' + sh.map(function (s, i) { return '<sheet name="' + xe(s.n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
    (sh.some(function (s) { return s.filter; }) ? '<definedNames>' + sh.map(function (s, i) { return s.filter ? '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">' + xe(qn(s.n)) + '!' + s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2') + '</definedName>' : ''; }).join('') + '</definedNames>' : '') + '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
  f['xl/_rels/workbook.xml.rels'] = enc(X + '<Relationships xmlns="' + ns + 'package/2006/relationships">' + sh.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + ns + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (sh.length + 1) + '" Type="' + ns + 'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  f['xl/styles.xml'] = enc(STYLES); sh.forEach(function (s, i) { f['xl/worksheets/sheet' + (i + 1) + '.xml'] = enc(sheetXml(s)); });
  return { data: G.fflate.zipSync(f, { level: 6 }) };
}
R.xlsx = xlsx;

/* ---------------- ZIP: the report, the workbook and every original under a readable name ---------------- */
async function zip(rep, o) {
  o = o || {}; await loadZip();
  var w = rep.w, t = w.t, f = {}, names = {}, bad = [], list = rep.all.filter(function (x) { return x.file && !(o.statements === false && x.kind === 'statement'); }), done = 0;
  if (o.onStep) o.onStep(0, list.length);
  for (var i = 0; i < list.length; i++) {
    var x = list[i], dir = x.code.charAt(0) === 'E' ? t('fExp') : x.code.charAt(0) === 'U' ? t('fUnpaid') : t('fIncome');
    try { var b = await o.getFile(x), n = dir + '/' + R.docName(x, w); f[n] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }]; names[x.id] = n; } catch (e) { bad.push(x); }
    if (o.stop && o.stop()) throw new Error('stopped');
    done++; if (o.onStep) o.onStep(done, list.length);
  }
  var p = await pdf(rep, { files: false }), q = await xlsx(rep, names);
  f[R.fileName(rep, 'pdf')] = [p.data, { level: 0 }]; f[R.fileName(rep, 'xlsx')] = [q.data, { level: 0 }];
  return { data: G.fflate.zipSync(f), docs: Object.keys(names).length, bad: bad };
}
R.zip = zip;
R.MIME = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip: 'application/zip' };
G.AGReport = R;
})(typeof window !== 'undefined' ? window : globalThis);
