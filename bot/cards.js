// @ts-nocheck
import { sel, one, ins, upd, del, say, editMsg, tg, esc, putFile, rmFile, newPath, claude, M_READ, aiTake, cfg, ctx } from './env.js';
import { H, num, isISO, addDaysISO, daysBetween, usd, n0, dm, pl, getDraft, saveDraft, getWeeks, allWeeks, calcWeek, real, routeTxt, weekName, weekFit, findByNo, inArchive, deadheadFor, putLoad, undoLoad, fuelDup, fuelRow, sortFuel, evaluate, wEnd, localDT } from './week.js';
import { place, miles, road, frost, toLine, nameOf, sample, tzOf, wall } from './geo.js';
import { loadFile } from './files.js';
import { CATS, AG, cleanStr, cleanDay, cleanTime, cleanNum, nice } from './docs.js';

const B = (text, act) => ({ text, callback_data: act });
const FIX = { from: 'откуда', to: 'куда', pickup: 'дата погрузки', delivery: 'дата выгрузки', gross: 'ставка', weight: 'вес', broker: 'брокер', loadNo: 'номер груза' };
const KINDN = { ratecon: 'Rate con', bol: 'BOL', pod: 'POD', scale: 'Весовая', photo: 'Фото', other: 'Документ' };
export const today = (u) => localDT(u.tz).slice(0, 10);

export async function newCard(u, kind, data, file) {
  const c = await ins('tg_cards', { user_id: u.uid, tg_id: u.tg, kind, data, file: file || null });
  if (kind === 'load' || kind === 'offer') await prepLoad(u, c.data);
  /* everything is read clearly and he asked not to be asked */
  if (kind === 'load' && u.settings.auto) { const v = await loadView(u, c.data); if (v.simple) { await upd('tg_cards', { id: c.id }, { data: c.data }); const m = await say(u.chat, '⏳ Вношу груз…'); await upd('tg_cards', { id: c.id }, { msg_id: m.message_id }); return await act(u, { ...c, msg_id: m.message_id }, 'ok'); } }
  const r = await render(u, c), m = await say(u.chat, r.text, { reply_markup: { inline_keyboard: r.kb } });
  await upd('tg_cards', { id: c.id }, { msg_id: m.message_id, data: c.data }); return { ...c, msg_id: m.message_id };
}
async function redraw(u, c) { const r = await render(u, c); await editMsg(u.chat, c.msg_id, r.text, r.kb); }
const save = (c) => upd('tg_cards', { id: c.id }, { data: c.data, kind: c.kind, updated_at: new Date().toISOString() });

/* road miles and the empty leg for a load that is not in the week yet */
async function prepLoad(u, x) {
  const o = x.o, { d } = await getDraft(u.uid), g1 = await place(o.fromQ || o.from), g2 = await place(o.toQ || o.to); x.place = { from: !!g1 && !g1.approx, to: !!g2 && !g2.approx };
  if (g1?.city && o.from) o.from = g1.label; if (g2?.city && o.to) o.to = g2.label;
  const r = g1 && g2 ? await miles(g1, g2) : null; x.mi = r ? r.mi : num(o.miles); x.miApprox = !!r?.approx;
  if (!o.gross && o.rpmOffer && x.mi) { o.gross = Math.round(o.rpmOffer * x.mi); x.byMile = true; }
  const dh = await deadheadFor(d, o, g1); x.dh = dh.mi; x.dhFrom = dh.from?.label || ''; x.toGeo = g2 ? { lat: g2.lat, lon: g2.lon, st: g2.st, approx: g2.approx } : null;
}
async function loadView(u, x) {
  const o = x.o, { d } = await getDraft(u.uid), weeks = await getWeeks(u.uid), hit = findByNo(d, o.loadNo), arch = hit ? null : inArchive(weeks, o.loadNo), fit = weekFit(d, o), miss = ['from', 'to', 'pickup', 'delivery', 'gross'].filter((k) => !o[k]);
  return { d, weeks, hit, arch, fit, miss, simple: !hit && !arch && fit === 'now' && !miss.length && !o.un.length && x.place?.from && x.place?.to };
}
const when = (day, ap, till) => (day ? dm(day) + (ap ? ', ' + ap.slice(11) + (till ? '–' + till : '') : '') : '—');
function loadLines(x, u) {
  const o = x.o, L = [`<b>${esc(o.from || '?')} → ${esc(o.to || '?')}</b>`]; if (o.pickup || o.delivery) L.push(`Погрузка ${when(o.pickup, o.ap?.pu, o.till?.pu)} · выгрузка ${when(o.delivery, o.ap?.de, o.till?.de)}`);
  const mi = num(x.mi), dh = x.dh; L.push(`💵 <b>${o.gross ? usd(o.gross) : 'ставки нет'}</b>` + (mi ? ` · ${n0(mi)} mi${x.miApprox ? ' (примерно)' : ''}${dh ? ' + ' + n0(dh) + ' порожних' : ''}` + (o.gross ? ` · $${(o.gross / (mi + num(dh))).toFixed(2)}/mi` : '') : ''));
  const b = [o.broker && '🏢 ' + esc(o.broker), o.loadNo && '№ ' + esc(o.loadNo)].filter(Boolean).join(' · '); if (b) L.push(b);
  const w = [o.weight && n0(o.weight) + ' lb', o.commodity && esc(o.commodity)].filter(Boolean).join(' · '); if (w) L.push('⚖️ ' + w); return L;
}
async function overWeight(u, w) {
  if (!(w > 0)) return ''; const r = (await one('wg_state', { user_id: u.uid, select: 'rig' }))?.rig; if (!r) return '';
  const t = r.tare?.mode === 'cat' && num(r.tare.cat?.steer) ? num(r.tare.cat.steer) + num(r.tare.cat.drive) + num(r.tare.cat.trl) : num(r.tare?.est?.tf) + num(r.tare?.est?.tr) + num(r.tare?.est?.pin) + num(r.tare?.est?.trl), gc = num(r.lim?.gc); if (!t || !gc) return '';
  const cap = gc - t; return w > cap ? `⚠️ Вес ${n0(w)} lb больше запаса до ${n0(gc)} lb общего веса: свободно около ${n0(cap)} lb` : '';
}

async function render(u, c) {
  const x = c.data, id = c.id, tail = (a, b) => [B('✏️ Исправить', 'fix:' + id), B('✖️ Отмена', 'no:' + id)], src = x.src ? `<i>${esc(x.src)}</i>\n` : '';
  if (c.kind === 'load') {
    const o = x.o, v = await loadView(u, x), L = loadLines(x, u), W = [], kb = [];
    if (v.miss.length) W.push('⚠️ Не нашёл: ' + v.miss.map((k) => FIX[k]).join(', ')); const un = o.un.filter((k) => !v.miss.includes(k)); if (un.length) W.push('⚠️ Проверь: ' + un.map((k) => FIX[k]).join(', '));
    if (o.stops?.length) W.push(`🔀 Остановок ${o.stops.length}: ${esc(o.stops.join(' → '))}. Мили считаю от первой до последней`);
    const ow = await overWeight(u, num(o.weight)); if (ow) W.push(ow);
    if (v.arch) W.push(`⚠️ Груз с этим номером уже есть в закрытой неделе ${esc(v.arch.weekLabel || dm(wEnd(v.arch)))}`);
    let head = '📦 <b>Новый груз</b>', foot = `🗓 Неделя ${weekName(v.d)}`; const others = real(v.d);
    if (v.hit) {
      head = '♻️ <b>Этот груз уже в неделе</b>'; const h = v.hit.x, pay = v.hit.p >= 0 ? num(h.pay) : num(h.gross), ch = []; if (o.gross && Math.abs(o.gross - pay) > 0.5) ch.push(`ставка ${usd(pay)} → ${usd(o.gross)}`); if (o.from && h.fromText !== o.from) ch.push(`откуда ${esc(h.fromText || '—')} → ${esc(o.from)}`); if (o.to && h.toText !== o.to) ch.push(`куда ${esc(h.toText || '—')} → ${esc(o.to)}`); if (v.hit.p < 0 && ((o.pickup && h.pickup !== o.pickup) || (o.delivery && h.delivery !== o.delivery))) ch.push(`даты ${dm(h.pickup)}–${dm(h.delivery)} → ${dm(o.pickup || h.pickup)}–${dm(o.delivery || h.delivery)}`);
      W.push(ch.length ? '✏️ Изменится: ' + ch.join('; ') : 'Изменений нет'); kb.push(ch.length ? [B('♻️ Обновить', 'ok:' + id), B('➕ Внести ещё раз', 'dup:' + id)] : [B('➕ Всё равно внести', 'dup:' + id)]);
    } else if (v.fit === 'next') { foot = `🗓 Выгрузка ${dm(o.delivery)} уже после текущей недели (${weekName(v.d)})`; kb.push([B('⏳ Отложить до новой недели', 'wait:' + id)], [B('Внести в эту', 'ok:' + id)]); }
    else if (v.fit === 'past') { foot = `🗓 Выгрузка ${dm(o.delivery)} раньше текущей недели (${weekName(v.d)})`; kb.push([B('Внести в текущую', 'ok:' + id)]); }
    else kb.push([B('✅ Внести', 'ok:' + id)]);
    if (!v.hit && others.length) kb.push([B('🧩 Это partial к грузу…', 'pick:' + id)]); kb.push(tail());
    return { text: src + [head, ...L, ...W, foot].join('\n'), kb };
  }
  if (c.kind === 'offer') {
    const o = x.o, { d } = await getDraft(u.uid), weeks = await getWeeks(u.uid), L = loadLines(x, u).slice(0, 5), kb = [], e = evaluate(d, weeks, { gross: num(o.gross), loaded: num(x.mi), dh: num(x.dh), days: isISO(o.pickup) && isISO(o.delivery) ? daysBetween(o.pickup, o.delivery) + 1 : 0, toGeo: x.toGeo, broker: o.broker });
    x.verdict = e ? { cls: e.cls, net: Math.round(e.net), nrpm: +e.nrpm.toFixed(2) } : null; let head = '🔎 <b>Груз на оценку</b>'; const W = [];
    if (!e) W.push(!o.gross ? 'Напиши ставку, и я посчитаю, стоит ли брать. Например: «ставка 2000».' : 'Не смог посчитать мили: уточни, откуда и куда.');
    else {
      head = { g: '🟢 <b>Стоит брать</b>', y: '🟡 <b>Средний груз</b>', r: '🔴 <b>Невыгодно</b>' }[e.cls];
      W.push('', `Чистыми <b>${usd(Math.round(e.net))}</b> · ${usd(e.nrpm, 2)}/mi · ${usd(Math.round(e.day))} в день (${pl(e.days, 'день', 'дня', 'дней')})`);
      W.push(`Это после ${e.pct.toFixed(0)}% компании, топлива и твоих расходов ($${e.cpm.toFixed(2)}/mi)`);
      W.push(`Твоё среднее: $${e.target.toFixed(2)}/mi${e.avgDay > 0 ? ' и ' + usd(Math.round(e.avgDay)) + ' в день' : ''}`);
      if (e.minG > e.gross * 1.01) W.push(`💬 Чтобы вышло не хуже среднего, проси от <b>${usd(Math.ceil(e.minG / 25) * 25)}</b>`);
      if (e.market?.n > 1) W.push(`🧭 Из района выгрузки ты брал ${pl(e.market.n, 'груз', 'груза', 'грузов')}, в среднем $${e.market.r.toFixed(2)}/mi (по всем $${e.A.toFixed(2)})`); else if (e.market?.n === 0) W.push('🧭 Из района выгрузки ты ещё грузов не брал');
      if (e.broker?.n) W.push(`🤝 ${esc(e.broker.name)}: ${pl(e.broker.n, 'груз', 'груза', 'грузов')}, в среднем $${e.broker.r.toFixed(2)}/mi${e.broker.unp > 0 ? ', ждёт оплаты ' + usd(e.broker.unp) : ''}`);
    }
    if (x.dh == null) W.push('⚠️ Порожние не посчитаны: не знаю, где трак. Напиши, например, «трак в Reno, NV».'); else if (x.dh > 0) W.push(`Порожние от ${esc(x.dhFrom)}`); if (x.byMile) W.push('Ставку посчитал из цены за милю');
    if (o.un.includes('gross')) W.push('⚠️ Проверь ставку'); const ow = await overWeight(u, num(o.weight)); if (ow) W.push(ow);
    kb.push([B('✅ Взял, внести в неделю', 'take:' + id)], tail()); return { text: src + [head, ...L, ...W].join('\n'), kb };
  }
  if (c.kind === 'statement') {
    const s = x.st, old = s.ref ? await one('ag_docs', { user_id: u.uid, kind: 'statement', ref: s.ref, select: 'id' }) : null, L = [`🧾 <b>Стейтмент ${esc(s.ref)}</b>`, [esc(nice(s.company)), s.periodStart && s.periodEnd ? dm(s.periodStart) + '–' + dm(s.periodEnd) : ''].filter(Boolean).join(' · '), `Gross ${usd(s.gross, 2)} − удержания ${usd(s.deductions, 2)} = <b>${usd(s.net, 2)}</b>`, `${pl((s.loads || []).length, 'груз', 'груза', 'грузов')}${s.miles?.total ? ', ' + n0(s.miles.total) + ' mi' : ''}${s.fuel?.diesel?.gal ? ', ' + n0(s.fuel.diesel.gal) + ' gal дизеля' : ''}`];
    if (s.warn?.some((w) => ['loads', 'ded', 'net'].includes(w))) L.push('⚠️ Суммы в документе не сходятся между собой, проверь'); if (!s.date) L.push('⚠️ Не нашёл даты'); if (old) L.push('♻️ Такой уже есть в бухгалтерии, заменю его');
    x.old = old?.id || null; return { text: src + L.filter(Boolean).join('\n'), kb: [[B(old ? '♻️ Заменить' : '✅ Внести в Accounting', 'ok:' + id)], tail()] };
  }
  if (c.kind === 'invoice') {
    const s = x.inv, old = s.ref ? await one('ag_docs', { user_id: u.uid, kind: 'invoice', ref: s.ref, select: 'id,title' }) : null, L = [`🔧 <b>${esc(nice(s.shop) || 'Счёт за ремонт')}</b>${s.ref ? ' · ' + esc(s.ref) : ''}`, `${dm(s.date)} · ${s.vehKind === 'trailer' ? 'трейлер' : s.vehKind === 'truck' ? 'трак' : 'трак или трейлер не указан'} · ${CATS[s.category] || ''}`, s.summary ? esc(s.summary) : ''];
    const li = (s.jobs || []).flatMap((j) => j.lines).filter((l) => l.total).slice(0, 8); li.forEach((l) => L.push(`• ${esc(l.desc.slice(0, 60))}: ${usd(l.total, 2)}`)); L.push([s.labor && 'работа ' + usd(s.labor, 2), s.parts && 'запчасти ' + usd(s.parts, 2), s.tax && 'налог ' + usd(s.tax, 2)].filter(Boolean).join(', '), `<b>Итого ${usd(s.total, 2)}</b>${s.paid === false ? ' · не оплачен' : ''}`);
    if (s.warn?.includes('sum') || s.warn?.includes('nototal')) L.push('⚠️ Проверь сумму'); if (s.warn?.includes('nodate')) L.push('⚠️ Дату не нашёл, поставил сегодня'); const dup = old && (x.old = old.id); if (dup) L.push('♻️ Такой счёт уже есть, заменю его'); else x.old = null;
    return { text: src + L.filter(Boolean).join('\n'), kb: [[B(dup ? '♻️ Заменить' : '✅ Внести в Accounting', 'ok:' + id)], [B(s.vehKind === 'trailer' ? '→ Это трак' : '→ Это трейлер', 'veh:' + id)], tail()] };
  }
  if (c.kind === 'fuel') {
    const { d } = await getDraft(u.uid), a = x.fuel, L = [`⛽ <b>${a.length > 1 ? pl(a.length, 'заправка', 'заправки', 'заправок') : 'Заправка'}</b>`]; let ok = 0, out = 0, dup = 0, sum = 0;
    a.forEach((f) => { const dp = fuelDup(d, f), o = !dp && isISO(f.date) && isISO(d.weekFrom) && (f.date < d.weekFrom || (isISO(d.weekTo) && f.date > d.weekTo)); if (dp) dup++; else if (o) out++; else { ok++; sum += num(f.dieselCost) + num(f.defCost); } L.push(`${dp ? '☑️' : o ? '🗓' : '•'} ${f.date ? dm(f.date) + ' ' : ''}${esc(f.loc || '?')}: ${f.dieselGal ? f.dieselGal.toFixed(1) + ' gal, ' : ''}${usd(f.dieselCost, 2)}${f.defCost ? ' + DEF ' + usd(f.defCost, 2) : ''}${f.dieselGal && f.dieselCost ? ` ($${(f.dieselCost / f.dieselGal).toFixed(2)}/gal)` : ''}`); });
    if (dup) L.push(`☑️ ${dup === a.length ? 'Уже внесено' : 'уже внесено: ' + dup}`); if (out) L.push(`🗓 не из текущей недели (${weekName(d)}): ${out}`); if (x.un?.length) L.push('⚠️ Часть чека читалась плохо, проверь цифры'); if (d.fuelMode !== 'log') L.push('ℹ️ В приложении топливо сейчас считается по MPG, поэтому чеки на итог не повлияют');
    const kb = []; if (ok) kb.push([B(`✅ Внести ${ok < a.length ? ok + ' из ' + a.length : ''} на ${usd(sum, 2)}`.replace(/\s+/g, ' '), 'ok:' + id)]); if (out) kb.push([B('Внести все, и не из этой недели', 'all:' + id)]); kb.push(tail()); return { text: src + L.join('\n'), kb };
  }
  if (c.kind === 'expense') {
    const e = x.e, L = [`🧾 <b>${esc(e.title)}</b>`, `${dm(e.date)} · <b>${usd(e.amount, 2)}</b>`]; if (!e.amount) L.push('⚠️ Сумму не нашёл'); else if (x.un?.includes('total')) L.push('⚠️ Проверь сумму');
    L.push('Куда записать?'); const w = B(`🚛 Рабочее: ${CATS[e.category] || 'другое'}`, 'ok:' + id), p = B('🏠 Личное: MoneyGladiator', 'mon:' + id); return { text: src + L.join('\n'), kb: [...(e.personal ? [[p], [w]] : [[w], [p]]), tail()] };
  }
  if (c.kind === 'money') {
    const e = x.e, m = x.m || {}, acc = (m.accounts || []).find((a) => a.id === x.acc), L = [`🏠 <b>${e.income ? 'Доход' : 'Личная трата'}: ${usd(e.amount, 2)}</b>`, `${esc(e.title)} · ${dm(e.date)}`, `Категория: ${esc(x.cat || 'Другое')}`, `Счёт: ${esc(acc?.name || 'не выбран')}`];
    return { text: src + L.join('\n'), kb: [[B('✅ Записать', 'ok:' + id)], [B('📂 Категория', 'cat:' + id), B('💳 Счёт', 'acc:' + id)], tail()] };
  }
  if (c.kind === 'paper') {
    const p = x.p, { d } = await getDraft(u.uid), ls = x.ls || []; const L = [`📎 <b>${KINDN[p.kind]}</b>${p.no ? ' · № ' + esc(p.no) : ''}`, [p.from, p.to].filter(Boolean).map(esc).join(' → '), p.weight ? n0(p.weight) + ' lb' : '', p.note ? '⚠️ ' + esc(p.note) : '', x.pick != null && ls[x.pick] ? `К грузу: <b>${esc(ls[x.pick].label)}</b>` : 'К какому грузу прикрепить?'];
    const kb = x.pick != null && ls[x.pick] ? [[B('✅ В архив', 'ok:' + id)], [B('Другой груз', 'pp:' + id), B(p.kind === 'pod' ? '→ Это BOL' : '→ Это POD', 'pk:' + id)]] : [...ls.map((l, i) => [B(l.label.slice(0, 60), `p${i}:` + id)]), [B('Без груза', 'p99:' + id)]]; kb.push([B('✖️ Отмена', 'no:' + id)]); return { text: src + L.filter(Boolean).join('\n'), kb };
  }
  if (c.kind === 'ice') { const a = x.marks, L = [`🧊 <b>${a.length > 1 ? pl(a.length, 'отметка', 'отметки', 'отметок') : 'Отметка'} на карту Ice Gladiator</b>`, ...a.slice(0, 10).map((m) => `• ${esc(m.title)}${m.state ? ', ' + esc(m.state) : ''}${m.approx_km ? ` (±${m.approx_km} км)` : ''}`)]; return { text: src + L.join('\n'), kb: [[B('✅ Поставить', 'ok:' + id)], ...(x.here ? [[B('📍 Нет, это трак стоит здесь', 'here:' + id)]] : []), [B('✖️ Отмена', 'no:' + id)]] }; }
  if (c.kind === 'start') return { text: `📍 Поставить <b>${esc(x.g.label)}</b> точкой старта недели?\nОт неё считаются порожние до первого груза.`, kb: [[B('✅ Да', 'ok:' + id), B('✖️ Отмена', 'no:' + id)]] };
  if (c.kind === 'bonus') return { text: `➕ <b>${esc(x.name)}</b>: ${usd(x.amount, 2)}\nДобавить в бонусы текущей недели?`, kb: [[B('✅ Добавить', 'ok:' + id)], tail()] };
  return { text: '…', kb: [] };
}

/* ---------- pressing the buttons ---------- */
const doneKb = (id, extra = []) => [...extra, [B('↩️ Отменить', 'undo:' + id)]];
async function finish(u, c, text, undo, extra) { await upd('tg_cards', { id: c.id }, { status: 'done', undo, data: c.data, kind: c.kind, updated_at: new Date().toISOString() }); await editMsg(u.chat, c.msg_id, text, undo ? doneKb(c.id, extra) : extra || []); }
export async function act(u, c, a, cbId) {
  const x = c.data, pop = (t, alert) => (cbId ? tg('answerCallbackQuery', { callback_query_id: cbId, text: t, show_alert: !!alert }).catch(() => {}) : null);
  if (a === 'undo') { if (c.status !== 'done' || !c.undo) return pop('Отменять нечего'); await pop('Отменяю…'); return await undoCard(u, c); }
  if (a === 'wgt') { await pop('Готово'); return await toWeight(u, c); }
  if (c.status === 'wait' && a === 'no') { await upd('tg_cards', { id: c.id }, { status: 'cancel' }); await pop('Убрал'); return editMsg(u.chat, c.msg_id, '✖️ Отложенный груз убран: ' + esc(routeOf(x.o)), []); }
  if (c.status === 'wait' && a === 'ok') { /* put it in now */ } else if (c.status !== 'open') return pop({ done: 'Уже внесено', cancel: 'Уже отменено', busy: 'Ещё записываю…', undone: 'Уже отменено', wait: 'Груз ждёт новой недели' }[c.status] || '');
  if (a === 'no') { await upd('tg_cards', { id: c.id }, { status: 'cancel' }); await pop('Отменено'); return editMsg(u.chat, c.msg_id, '✖️ Отменено' + (x.o ? ': ' + esc(routeOf(x.o)) : ''), []); }
  if (a === 'fix') { await setState(u, { await: { card: c.id, at: Date.now() } }); await pop(''); return say(u.chat, 'Напиши, что поправить, обычными словами. Например: «ставка 2500, выгрузка 24 декабря».', { reply_to_message_id: c.msg_id }); }
  if (a === 'pick') { const { d } = await getDraft(u.uid); await pop(''); return editMsg(u.chat, c.msg_id, '🧩 К какому грузу добавить partial?', [...real(d).map(({ l, i }) => [B(`${dm(l.pickup)} ${routeTxt(l)}`.slice(0, 60), `t${i}:` + c.id)]), [B('← Назад', 'back:' + c.id)]]); }
  if (a === 'back') { await pop(''); return redraw(u, c); }
  if (a === 'take') { c.kind = 'load'; await save(c); await pop('Отлично'); const v = await loadView(u, x); if (!v.simple) return redraw(u, c); a = 'ok'; cbId = null; }
  if (a === 'veh') { x.inv.vehKind = x.inv.vehKind === 'trailer' ? 'truck' : 'trailer'; await save(c); await pop(''); return redraw(u, c); }
  if (a === 'mon') { await pop(''); c.kind = 'money'; await prepMoney(u, x); await save(c); return redraw(u, c); }
  if (a === 'cat' || a === 'acc') { await pop(''); const L = a === 'cat' ? x.m.cats : x.m.accounts.map((y) => y.name); const kb = []; L.slice(0, 40).forEach((n, i) => { const b = B(n.slice(0, 28), `${a === 'cat' ? 'k' : 'n'}${i}:` + c.id); if (i % 2) kb[kb.length - 1].push(b); else kb.push([b]); }); return editMsg(u.chat, c.msg_id, a === 'cat' ? '📂 Категория' : '💳 Счёт', [...kb, [B('← Назад', 'back:' + c.id)]]); }
  let m; if ((m = a.match(/^([kn])(\d+)$/)) && c.kind === 'money') { if (m[1] === 'k') x.cat = x.m.cats[+m[2]]; else x.acc = x.m.accounts[+m[2]]?.id; await save(c); await pop(''); return redraw(u, c); }
  if (c.kind === 'paper' && (m = a.match(/^p(\d+)$/))) { x.pick = +m[1]; if (x.pick === 99) { x.ls = [...(x.ls || [])]; x.none = true; a = 'ok'; } else { x.none = false; await save(c); await pop(''); return redraw(u, c); } }
  if (c.kind === 'paper' && a === 'pp') { x.pick = null; await save(c); await pop(''); return redraw(u, c); }
  if (c.kind === 'paper' && a === 'pk') { x.p.kind = x.p.kind === 'pod' ? 'bol' : 'pod'; await save(c); await pop(''); return redraw(u, c); }
  if (a === 'wait') { await upd('tg_cards', { id: c.id }, { status: 'wait', data: x }); await pop('Отложил'); return editMsg(u.chat, c.msg_id, `⏳ <b>Отложил до новой недели</b>\n${loadLines(x, u).join('\n')}\nВнесу сам, как только начнёшь неделю, в которую попадает ${dm(x.o.delivery || x.o.pickup)}.`, [[B('Внести сейчас', 'ok:' + c.id), B('✖️ Убрать', 'no:' + c.id)]]); }
  if (a === 'here' && c.kind === 'ice') { c.kind = 'start'; const g0 = x.marks[0], nm = await nameOf(g0.lat, g0.lon); c.data = { g: { city: (nm.label || '').split(',')[0], st: nm.st, zip: '', lat: g0.lat, lon: g0.lon, label: nm.label || 'Точка' } }; await save(c); await pop(''); return redraw(u, c); }

  /* one tap = one write */
  const lock = await upd('tg_cards', { id: c.id, status: 'eq.' + c.status }, { status: 'busy' }); if (!lock.length) return pop('Уже записываю…'); await pop('Записываю…');
  try { await write(u, c, a); }
  catch (e) { console.error('card', c.kind, e?.message); await upd('tg_cards', { id: c.id }, { status: c.status, data: c.data }); await say(u.chat, '⚠️ Не получилось записать. Попробуй ещё раз через минуту.' + (/23505|duplicate/i.test(e?.message || '') ? ' Похоже, такой документ уже есть.' : '')); }
}
const routeOf = (o) => [o.from, o.to].filter(Boolean).join(' → ');

async function write(u, c, a) {
  const x = c.data, id = c.id;
  if (c.kind === 'load') {
    const o = x.o; if (!isISO(o.pickup)) o.pickup = isISO(o.delivery) ? o.delivery : today(u); if (!isISO(o.delivery) || o.delivery < o.pickup) o.delivery = o.pickup;
    const m = a.match(/^t(\d+)$/); let hit = null; const un = await saveDraft(u.uid, async (d) => { hit = m || a === 'dup' ? null : findByNo(d, o.loadNo); return await putLoad(d, o, m ? { mode: 'part', i: +m[1] } : hit ? { mode: 'upd', i: hit.i, p: hit.p } : { mode: 'new' }); });
    let paper = null; if (c.file) paper = await archivePaper(u, c.file, { kind: 'ratecon', no: o.loadNo, label: routeOf(o), day: o.pickup }).catch((e) => (console.error('paper', e?.message), null));
    const l = un.x, part = un.t === 'pt' || un.t === 'ptupd', { d } = await getDraft(u.uid), w = calcWeek(d);
    const L = [`✅ <b>${un.t === 'upd' || un.t === 'ptupd' ? 'Груз обновлён' : part ? 'Partial добавлен' : 'Груз внесён'}</b>`, `<b>${esc(routeTxt(l))}</b>`, `${usd(part ? l.pay : l.gross)}${num(l.miles) ? ` · ${n0(l.miles)} mi${!part && num(l.deadhead) ? ' + ' + n0(l.deadhead) + ' порожних' : ''}` : ''}${o.loadNo ? ' · № ' + esc(o.loadNo) : ''}`, `Неделя ${weekName(d)}: gross ${usd(w.totalGross)}, ${n0(w.totalMiles)} mi, чистыми ${usd(Math.round(w.netProfit))}`];
    if (!part && !num(l.miles)) L.push('⚠️ Мили не посчитались, впиши их в приложении'); const extra = o.pieces?.length ? [[B('⚖️ Разложить в WeightGladiator', 'wgt:' + id)]] : [];
    await finish(u, c, L.join('\n'), { ...un, paper }, extra); if (!part) await afterLoad(u, l).catch((e) => console.error('after', e?.message)); return;
  }
  if (c.kind === 'statement' || c.kind === 'invoice' || c.kind === 'expense') {
    let row; if (c.kind === 'statement') { const { type, ...data } = x.st; row = { kind: 'statement', doc_date: x.st.date || today(u), amount: x.st.net, title: nice(x.st.company), ref: x.st.ref || '', category: '', data }; }
    else if (c.kind === 'invoice') { const { type, ...data } = x.inv; row = { kind: 'invoice', doc_date: x.inv.date || today(u), amount: x.inv.total, title: nice(x.inv.shop) || 'Сервис', ref: x.inv.ref || '', category: x.inv.category || 'maint', data }; }
    else row = { kind: 'expense', doc_date: x.e.date || today(u), amount: x.e.amount, title: x.e.title, ref: '', category: x.e.category || 'other', data: { manual: true, vehKind: '', ...(x.e.note ? { note: x.e.note } : {}) } };
    let up = null; if (c.file) { const f = await fileBytes(c.file); if (f) { up = newPath(u.uid, f.name, f.mime); await putFile('ag-docs', up, f.bytes, f.mime); row.file_path = up; row.file_name = f.name.slice(0, 180); } }
    let was = null, r; const old = (c.kind !== 'expense' && row.ref && (await one('ag_docs', { user_id: u.uid, kind: row.kind, ref: row.ref }))) || null;
    try { if (old) { was = old; r = (await upd('ag_docs', { id: old.id }, { ...row, updated_at: new Date().toISOString() }))[0]; } else r = await ins('ag_docs', { user_id: u.uid, ...row }); } catch (e) { if (up) await rmFile('ag-docs', up); throw e; }
    const head = c.kind === 'statement' ? `✅ <b>Стейтмент ${esc(row.ref)} в бухгалтерии</b>\nНа счёт ${usd(row.amount, 2)}` : c.kind === 'invoice' ? `✅ <b>Счёт в бухгалтерии</b>\n${esc(row.title)}: ${usd(row.amount, 2)}` : `✅ <b>Расход в бухгалтерии</b>\n${esc(row.title)}: ${usd(row.amount, 2)}`;
    await finish(u, c, head, { t: 'ag', id: r.id, was, file: up });
    if (c.kind === 'statement') await checkStatement(u, r).catch((e) => console.error('rec', e?.message)); if (c.kind === 'invoice') await noteService(u, x.inv); return;
  }
  if (c.kind === 'fuel') {
    const un = await saveDraft(u.uid, (d) => { const add = x.fuel.filter((f) => !fuelDup(d, f) && (a === 'all' || !isISO(f.date) || !isISO(d.weekFrom) || (f.date >= d.weekFrom && (!isISO(d.weekTo) || f.date <= d.weekTo)))).map(fuelRow); d.fuelLogs.push(...add); sortFuel(d); return { t: 'fuel', add }; });
    const { d } = await getDraft(u.uid), w = calcWeek(d), sum = un.add.reduce((s, f) => s + f.dieselCost + f.defCost, 0); return finish(u, c, `✅ <b>Топливо внесено</b>: ${pl(un.add.length, 'заправка', 'заправки', 'заправок')} на ${usd(sum, 2)}\nЗа неделю топлива ${usd(d.fuelLogs.reduce((s, f) => s + num(f.dieselCost) + num(f.defCost), 0), 2)}, чистыми ${usd(Math.round(w.netProfit))}`, un);
  }
  if (c.kind === 'bonus') { const row = { name: x.name, type: 'fixed', val: x.amount, ref: x.ref || 'tg-' + id.slice(0, 8) }; await saveDraft(u.uid, (d) => { d.incomes = d.incomes.filter((i) => i.ref !== row.ref); d.incomes.push(row); if (x.det) { const l = d.loads.find((q) => q.pickup === x.det.pickup && q.fromText === x.det.from && q.toText === x.det.to); if (l?.det?.[x.det.k]) l.det[x.det.k].ref = row.ref; } return true; }); return finish(u, c, `✅ В бонусах недели: ${esc(x.name)}, ${usd(x.amount, 2)}`, { t: 'bonus', ref: row.ref }); }
  if (c.kind === 'start') { const was = await saveDraft(u.uid, async (d) => { const w = { startText: d.startText || '', startGeo: d.startGeo || null }; d.startText = x.g.label; d.startGeo = x.g; const f = real(d)[0]; if (f && f.l.fromGeo && d.milesMode === 'split') { w.dh = num(f.l.deadhead); w.k = f.l.pickup + f.l.fromText; const m = await miles(x.g, f.l.fromGeo); if (m) f.l.deadhead = m.mi; } return w; }); return finish(u, c, `✅ Старт недели: <b>${esc(x.g.label)}</b>`, { t: 'start', was }); }
  if (c.kind === 'ice') { const ids = []; let dup = 0; for (const m of x.marks) { try { ids.push((await ins('ice_marks', { user_id: u.uid, ...m })).id); } catch (e) { if (e.code === '23505') dup++; else throw e; } } return finish(u, c, ids.length ? `✅ На карте: ${esc(x.marks.map((m) => m.title).join('; ').slice(0, 300))}` : dup ? '☑️ Эта отметка уже на карте' : '⚠️ Не получилось', ids.length ? { t: 'ice', ids } : null); }
  if (c.kind === 'money') { const r = await money('add', { row: { date: x.e.date, kind: x.e.income ? 'income' : 'expense', category: x.cat || x.e.title, amount: x.e.amount, account_id: x.acc || null, note: x.e.title } }); const acc = x.m.accounts.find((y) => y.id === x.acc); return finish(u, c, `✅ <b>Записал в MoneyGladiator</b>\n${esc(x.e.title)}: ${usd(x.e.amount, 2)} · ${esc(x.cat || '')}${acc ? ' · ' + esc(acc.name) : ''}`, { t: 'money', id: r.id }); }
  if (c.kind === 'paper') { const l = x.none ? null : x.ls[x.pick], r = await archivePaper(u, c.file, { kind: x.p.kind, no: l?.no || x.p.no || '', label: l?.label || [x.p.from, x.p.to].filter(Boolean).join(' → '), day: l?.day || x.p.date || today(u), note: x.p.note || '' }); return finish(u, c, `✅ <b>${KINDN[x.p.kind]} в архиве</b>${l ? '\n' + esc(l.label) : ''}\nЧтобы достать: «дай ${KINDN[x.p.kind]} ${l?.no || (l?.label || '').split(' → ').pop() || ''}»`, { t: 'paper', ids: r }); }
}
async function undoCard(u, c) {
  const n = c.undo; let ok = true;
  if (['new', 'upd', 'pt', 'ptupd'].includes(n.t)) { ok = await saveDraft(u.uid, (d) => (undoLoad(d, n) ? true : false)); if (ok && n.paper) await dropPapers(u, n.paper); }
  else if (n.t === 'ag') { if (n.was) { const { id, created_at, ...w } = n.was; await upd('ag_docs', { id: n.id }, w); if (n.file && n.file !== n.was.file_path) await rmFile('ag-docs', n.file); } else { await del('ag_docs', { id: n.id, user_id: u.uid }); if (n.file) await rmFile('ag-docs', n.file); } }
  else if (n.t === 'fuel') await saveDraft(u.uid, (d) => { for (const f of n.add) { const i = d.fuelLogs.findIndex((g) => (f.code && g.code ? String(g.code) === String(f.code) : g.date === f.date && g.loc === f.loc && Math.abs(num(g.dieselCost) - f.dieselCost) < 0.01 && Math.abs(num(g.defCost) - f.defCost) < 0.01)); if (i >= 0) d.fuelLogs.splice(i, 1); } return true; });
  else if (n.t === 'bonus') await saveDraft(u.uid, (d) => { d.incomes = d.incomes.filter((i) => i.ref !== n.ref); return true; });
  else if (n.t === 'start') await saveDraft(u.uid, (d) => { d.startText = n.was.startText; d.startGeo = n.was.startGeo; const f = real(d)[0]; if (n.was.k && f && f.l.pickup + f.l.fromText === n.was.k) f.l.deadhead = n.was.dh; return true; });
  else if (n.t === 'ice') for (const i of n.ids) await del('ice_marks', { id: i, user_id: u.uid });
  else if (n.t === 'money') await money('del', { id: n.id });
  else if (n.t === 'paper') await dropPapers(u, n.ids);
  if (!ok) return say(u.chat, '⚠️ Не нашёл эту запись в неделе: похоже, её уже изменили или убрали в приложении.');
  await upd('tg_cards', { id: c.id }, { status: 'undone' }); return editMsg(u.chat, c.msg_id, '↩️ Отменено, всё как было' + (c.data.o ? ': ' + esc(routeOf(c.data.o)) : ''), []);
}

/* ---------- what follows a new load: marks on the road and frost ---------- */
export async function afterLoad(u, l) {
  if (!l.fromGeo || !l.toGeo) return; const L = [], r = await road(l.fromGeo, l.toGeo, true); if (r.est) return;
  if (u.settings.ice !== false) { const h = await iceNear(r.line); if (h.length) L.push(`🧊 На маршруте ${pl(h.length, 'свежая отметка', 'свежие отметки', 'свежих отметок')}:\n` + h.slice(0, 6).map((m) => `• ${esc(m.title)}${m.state ? ', ' + m.state : ''}, ${dm(m.seen_at)}`).join('\n')); }
  if (u.settings.frost !== false) { const f = await frostFor(u, l, r.line); if (f) L.push(f); } if (L.length) await say(u.chat, L.join('\n\n'));
}
export async function iceNear(line, days = 14, mi = 5) {
  const ms = await sel('ice_marks', { select: 'lat,lon,title,state,approx_km,seen_at', seen_at: 'gte.' + new Date(Date.now() - days * 864e5).toISOString(), order: 'seen_at.desc', limit: 400 }); return ms.filter((m) => toLine(m.lat, m.lon, line) <= mi + num(m.approx_km) * 0.6214);
}
export async function frostFor(u, l, line) {
  const t0 = today(u), a = l.pickup > t0 ? l.pickup : t0, b = (l.delivery || l.pickup) < a ? a : l.delivery; if (daysBetween(t0, a) > 5) return ''; const b2 = daysBetween(t0, b) > 6 ? addDaysISO(t0, 6) : b;
  const lim = u.settings.frostAt ?? -7, f = await frost(line, a, b2).catch(() => null); if (!f || f.t > lim) return ''; const nm = await nameOf(f.lat, f.lon); return `🥶 По маршруту до <b>${String(Math.round(f.t)).replace('-', '−')} °C</b>${nm.label ? ' у ' + esc(nm.label) : ''}, ${dm(f.day)}. Залей антигель до того, как въедешь в холод.`;
}
/* ---------- statement against the weeks, by the Hub's own rules ---------- */
export async function checkStatement(u, row) {
  const { d } = await getDraft(u.uid), W = allWeeks(d, await getWeeks(u.uid)), sts = (await sel('ag_docs', { user_id: u.uid, kind: 'statement', select: 'id,doc_date,ref,data', order: 'doc_date.desc' })).map((r) => ({ id: r.id, ref: r.ref || '', date: r.doc_date, ps: isISO(r.data?.periodStart) ? r.data.periodStart : '', pe: isISO(r.data?.periodEnd) ? r.data.periodEnd : '', loads: r.data?.loads || [], ded: r.data?.ded || [], bill: r.data?.bill || [] }));
  const R = H.withState({}, () => H.recBuild(sts, W)), s = R.list.find((y) => y.id === row.id); if (!s) return; const bad = s.q.filter((y) => !y.info);
  if (s.none) return say(u.chat, 'Сверить не с чем: в OwnerGladiator нет недели за этот период.');
  const catN = { comm: 'комиссия', ins: 'страховка', eld: 'ELD и связь', fuel: 'топливо', truck: 'платёж за трак', maint: 'ремонт', road: 'дорога', other: 'другое' };
  const line = (y) => (y.t === 'less' ? `• ${esc(y.r)}: в стейтменте ${usd(y.a)}, у тебя ${usd(y.b)} (<b>${y.d > 0 ? '+' : ''}${usd(y.d)}</b>)` : y.t === 'miss' ? `• <b>Нет в стейтменте:</b> ${esc(y.r)}, ${usd(y.a)}` : y.t === 'extra' ? `• Нет в твоей неделе: ${esc(y.r)}, ${usd(y.a)}` : y.t === 'bon' ? `• Бонус не выплачен: ${esc(y.r)}, ${usd(y.a)}` : `• Удержание «${catN[y.c] || y.c}»${y.n?.length ? ' (' + esc(y.n.join(', ')) + ')' : ''}: ${usd(y.a, 2)} вместо ${usd(y.b, 2)}`);
  const lost = bad.filter((y) => (y.t === 'less' || y.t === 'miss') && y.d < 0).reduce((t, y) => t - y.d, 0);
  return say(u.chat, bad.length ? `🔍 <b>Сверка: сошлось грузов ${s.ok} из ${s.n}</b>\n${bad.map(line).join('\n')}${lost > 0 ? `\n\nНедоплата: <b>${usd(lost)}</b>` : ''}` : `🔍 Сверка: сошлось всё, и грузы (${s.ok} из ${s.n}), и удержания ✅`);
}

/* ---------- papers ---------- */
const fileBytes = (f) => loadFile(Array.isArray(f) ? f[0] : f);
export async function archivePaper(u, file, m) {
  const list = Array.isArray(file) ? file : [file], ids = []; for (const f of list) { const y = await fileBytes(f); if (!y) continue; const p = newPath(u.uid, y.name, y.mime); await putFile('load-docs', p, y.bytes, y.mime); ids.push((await ins('og_load_docs', { user_id: u.uid, kind: m.kind, day: m.day, load_no: m.no || '', load_label: m.label || '', file_path: p, file_name: y.name, mime: y.mime, tg_file: f.photo ? 'p:' + f.file_id : 'd:' + f.file_id, note: m.note || '' })).id); } return ids;
}
async function dropPapers(u, ids) { for (const i of ids || []) { const r = (await del('og_load_docs', { id: i, user_id: u.uid }))[0]; if (r) await rmFile('load-docs', r.file_path); } }
/* loads a paper can belong to: this week and the last two saved ones, the best match first */
export async function paperLoads(u, p) {
  const { d } = await getDraft(u.uid), W = [{ loads: d.loads, live: 1 }, ...(await getWeeks(u.uid)).slice(0, 2)], L = []; const nk = [p.no, ...(p.nos || [])].map(H.noKey).filter((k) => k.length >= 4);
  for (const w of W) for (const l of w.loads || []) { if (H.isBlankLoad(l)) continue; for (const y of [l, ...H.ptList(l)]) { const no = H.brkSplit({ broker: y.broker, loadNo: y.loadNo }).loadNo, k = H.noKey(no), lab = [y.fromText, y.toText].filter(Boolean).join(' → ') || routeTxt(l); let sc = w.live ? 2 : 0; if (k && nk.some((q) => q === k || (k.length > 4 && (q.includes(k) || k.includes(q))))) sc += 100; const near = (t, v) => v && t && H.recCity(t).c === H.recCity(v).c && H.recCity(t).s === H.recCity(v).s; if (near(y.fromText, p.from)) sc += 20; if (near(y.toText, p.to)) sc += 25; if (p.date && [l.pickup, l.delivery].includes(p.date)) sc += 8; L.push({ no: no || '', label: lab, day: l.pickup || today(u), sc }); } }
  L.sort((a, b) => b.sc - a.sc || String(b.day).localeCompare(a.day)); return L.slice(0, 7);
}
export { KINDN };

/* ---------- WeightGladiator, MoneyGladiator, service, state ---------- */
async function toWeight(u, c) {
  const o = c.data.o, st = await one('wg_state', { user_id: u.uid, select: 'rig' }), deck = num(st?.rig?.trailer?.deck) || 480, it = []; let k = 0, pos = 12; const total = o.pieces.reduce((a, p) => a + p.q, 0);
  for (const p of o.pieces) for (let i = 0; i < p.q && k < 40; i++) { const len = Math.min(p.len, deck), w = p.w || Math.round(num(o.weight) / total) || 0, uu = Math.max(0, Math.min(pos, deck - len)); it.push({ c: k % 8, n: p.q > 1 ? `${p.n} ${i + 1}` : p.n, u: uu, v: Math.max(0, Math.round((102 - p.wid) / 2)), w, cg: 50, id: 'tg' + k, len, wid: p.wid, hgt: p.hgt || 48 }); pos += len + 2; k++; }
  await ins('wg_loads', { user_id: u.uid, name: `${o.loadNo ? '№' + o.loadNo + ' ' : ''}${routeOf(o)}`.slice(0, 80), items: it }); return say(u.chat, `⚖️ Груз сохранён в WeightGladiator: ${pl(k, 'место', 'места', 'мест')}. Открой его в сохранённых и подвинь по палубе.\nhttps://ownergladiator.github.io/weight/`);
}
export async function money(op, body = {}) {
  if (ctx().dry && op !== 'meta') return { id: 'dry' };
  const r = await fetch((await cfg('money_url')) || 'https://uakuquntjcnvqcnxsdtr.supabase.co/functions/v1/tgmoney', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-bot-secret': await cfg('money_secret') }, body: JSON.stringify({ op, ...body }) }); const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error('money ' + r.status); return j;
}
export async function prepMoney(u, x) {
  const m = await money('meta', { date: x.e.date }); x.m = { accounts: m.accounts, cats: (x.e.income ? m.income : m.cats).length ? (x.e.income ? m.income : m.cats) : ['Другое'] }; x.acc = (x.e.income ? m.last?.income : m.last?.expense) || m.last?.any || m.accounts[0]?.id; const want = String(x.e.moneyCat || '').toLowerCase(); x.cat = x.m.cats.find((c) => c.toLowerCase() === want) || null;
  if (!x.cat) { try { await aiTake(u.uid, 'tgchat', 200); const j = await claude({ model: M_READ, max_tokens: 1200, tools: [{ name: 'pick', description: 'Pick the budget category that fits the purchase best.', input_schema: { type: 'object', required: ['category'], properties: { category: { type: 'string', enum: x.m.cats } } } }], tool_choice: { type: 'tool', name: 'pick' }, messages: [{ role: 'user', content: `Purchase: ${x.e.title}, $${x.e.amount}. ${u.settings.moneyHint || ''}` }] }); x.cat = j.content.find((y) => y.type === 'tool_use')?.input?.category; } catch { /* the default below */ } }
  if (!x.m.cats.includes(x.cat)) x.cat = x.m.cats.includes('Другое') ? 'Другое' : x.m.cats[0];
}
/* an oil change or brake pads in an invoice moves the service counter */
export const SERV = { oil: { n: 'масло', re: /oil\s*(change|filter)|масл/i, every: 10000 }, pads: { n: 'тормозные колодки', re: /brake\s*pad|колодк/i, every: 40000 } };
async function noteService(u, inv) { const t = [inv.summary, ...(inv.jobs || []).flatMap((j) => [j.name, ...j.lines.map((l) => l.desc)])].join('\n'), sv = { ...(u.settings.service || {}) }; let ch = false; for (const k in SERV) if (SERV[k].re.test(t) && inv.vehKind !== 'trailer' && isISO(inv.date) && inv.date > (sv[k]?.date || '')) { sv[k] = { ...(sv[k] || {}), date: inv.date }; ch = true; } if (ch) await setSettings(u, { service: sv }); }
export async function setSettings(u, patch) { u.settings = { ...u.settings, ...patch }; await upd('tg_links', { tg_id: u.tg }, { settings: u.settings }); }
export async function setState(u, patch) { u.state = { ...u.state, ...patch }; await upd('tg_links', { tg_id: u.tg }, { state: u.state }); }

/* ---------- "fix it" in plain words ---------- */
const S1 = { type: ['string', 'null'] }, N1 = { type: ['number', 'null'] };
const FX = {
  load: { from: { ...S1, description: 'City, ST' }, to: { ...S1, description: 'City, ST' }, pickup: { ...S1, description: 'YYYY-MM-DD' }, delivery: { ...S1, description: 'YYYY-MM-DD' }, pickup_time: { ...S1, description: 'HH:MM' }, delivery_time: { ...S1, description: 'HH:MM' }, gross: N1, weight: N1, broker: S1, loadNo: S1 },
  expense: { title: S1, amount: N1, date: { ...S1, description: 'YYYY-MM-DD' }, category: { type: ['string', 'null'], enum: [...Object.keys(CATS), null], description: JSON.stringify(CATS) } },
  statement: { date: S1, gross: N1, deductions: N1, net: N1, ref: S1 }, invoice: { shop: S1, date: S1, total: N1, labor: N1, parts: N1, tax: N1, summary: S1, paid: { type: ['boolean', 'null'] }, vehicle: { type: ['string', 'null'], enum: ['truck', 'trailer', null] }, category: { type: ['string', 'null'], enum: ['maint', 'parts', 'tires', 'equip', null] } },
  fuel: { stops: { type: ['array', 'null'], description: 'The full corrected list.', items: { type: 'object', properties: { date: S1, loc: { ...S1, description: 'City, ST' }, dieselGal: N1, dieselCost: N1, defGal: N1, defCost: N1, code: S1 } } } }, bonus: { name: S1, amount: N1 },
}; FX.offer = FX.load; FX.money = { title: S1, amount: N1, date: S1 };
export async function fixCard(u, c, text) {
  const F = FX[c.kind]; if (!F || c.status !== 'open') return false; const x = c.data, cur = x.o ? { ...x.o, pickup_time: x.o.ap?.pu?.slice(11) || null, delivery_time: x.o.ap?.de?.slice(11) || null, pieces: undefined, stops: undefined, un: undefined } : x.e || (x.st ? { date: x.st.date, gross: x.st.gross, deductions: x.st.deductions, net: x.st.net, ref: x.st.ref } : null) || (x.inv ? { shop: x.inv.shop, date: x.inv.date, total: x.inv.total, labor: x.inv.labor, parts: x.inv.parts, tax: x.inv.tax, summary: x.inv.summary, paid: x.inv.paid, vehicle: x.inv.vehKind, category: x.inv.category } : null) || (x.fuel ? { stops: x.fuel } : { name: x.name, amount: x.amount });
  await aiTake(u.uid, 'tgchat', 200);
  const j = await claude({ model: M_READ, max_tokens: 2500, system: `You correct a record by the user's short note (Russian or English). Call fix with only the fields the note changes; all the others null. Today is ${today(u)}. If the note is not a correction of this record, set not_a_fix to true.`, tools: [{ name: 'fix', description: 'The corrected fields.', input_schema: { type: 'object', required: ['not_a_fix'], properties: { not_a_fix: { type: 'boolean' }, ...F } } }], tool_choice: { type: 'tool', name: 'fix' }, messages: [{ role: 'user', content: `Record: ${JSON.stringify(cur)}\nNote: ${text}` }] });
  const f = j.content.find((y) => y.type === 'tool_use')?.input; if (!f || f.not_a_fix) return false; const has = (k) => f[k] !== null && f[k] !== undefined && f[k] !== '';
  if (x.o) {
    const o = x.o, un = (k) => { o.un = o.un.filter((q) => q !== k); }; for (const k of ['from', 'to', 'broker', 'loadNo']) if (has(k)) { o[k] = cleanStr(f[k], 80); if (k === 'from' || k === 'to') { o[k + 'Q'] = o[k]; o.stops = []; } un(k); }
    for (const [k, side] of [['pickup', 'pu'], ['delivery', 'de']]) { if (has(k) && cleanDay(f[k])) { o[k] = cleanDay(f[k]); if (o.ap?.[side]) o.ap[side] = o[k] + o.ap[side].slice(10); un(k); } if (has(k + '_time') && cleanTime(f[k + '_time']) && o[k]) { o.ap = { ...(o.ap || {}), [side]: o[k] + 'T' + cleanTime(f[k + '_time']) }; if (o.till) o.till[side] = ''; } }
    if (has('gross')) { o.gross = cleanNum(f.gross, 0, 2e5); x.byMile = false; un('gross'); } if (has('weight')) { o.weight = cleanNum(f.weight, 0, 2e5); un('weight'); } await prepLoad(u, x);
  } else if (x.e) { if (has('title')) x.e.title = cleanStr(f.title, 90); if (has('amount')) x.e.amount = cleanNum(f.amount, 0, 1e6); if (has('date') && cleanDay(f.date)) x.e.date = cleanDay(f.date); if (has('category') && CATS[f.category]) x.e.category = f.category; x.un = []; }
  else if (x.st) { const s = x.st; if (has('date') && cleanDay(f.date)) s.date = cleanDay(f.date); for (const k of ['gross', 'deductions', 'net']) if (has(k)) s[k] = AG.r2(f[k]); if (has('ref')) { s.ref = cleanStr(f.ref, 40); s.settlementNo = s.ref; } s.warn = s.warn.filter((w) => w !== 'nodate' && w !== 'net'); if (Math.abs(s.gross - s.deductions - s.net) > 0.02) s.warn.push('net'); }
  else if (x.inv) { const s = x.inv; if (has('shop')) s.shop = cleanStr(f.shop, 80); if (has('date') && cleanDay(f.date)) s.date = cleanDay(f.date); for (const k of ['total', 'labor', 'parts', 'tax']) if (has(k)) s[k] = AG.r2(f[k]); if (has('summary')) s.summary = cleanStr(f.summary, 90); if (typeof f.paid === 'boolean') s.paid = f.paid; if (has('vehicle')) s.vehKind = f.vehicle; if (has('category')) s.category = f.category; s.warn = []; }
  else if (x.fuel) { if (Array.isArray(f.stops) && f.stops.length) x.fuel = f.stops.slice(0, 40).map((y) => ({ date: cleanDay(y.date), loc: cleanStr(y.loc, 60), dieselGal: cleanNum(y.dieselGal, 0, 500), dieselCost: cleanNum(y.dieselCost, 0, 5000), defGal: cleanNum(y.defGal, 0, 100), defCost: cleanNum(y.defCost, 0, 1000), code: cleanStr(y.code, 40) })); x.un = []; }
  else { if (has('name')) x.name = cleanStr(f.name, 80); if (has('amount')) x.amount = cleanNum(f.amount, 0, 1e5); }
  await save(c); await redraw(u, c); return true;
}
/* loads put off until the next week: written as soon as that week is opened in the app */
export async function applyWaiting(u) {
  const L = await sel('tg_cards', { user_id: u.uid, tg_id: u.tg, status: 'wait', order: 'created_at.asc', limit: 20 }); if (!L.length) return; const { d } = await getDraft(u.uid); if (!isISO(d.weekFrom) || !isISO(d.weekTo)) return;
  for (const c of L) if (weekFit(d, c.data.o) === 'now') { await say(u.chat, `🗓 Началась неделя ${weekName(d)}: вношу отложенный груз.`); await act(u, c, 'ok'); }
}
export { render, B, routeOf };
