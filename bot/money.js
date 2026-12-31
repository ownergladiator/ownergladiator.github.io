// @ts-nocheck
/* MoneyGladiator in the bot: "еда 25" is written at once, no questions and no AI; the answer says how much is left.
   "еда 25 микки чейз" also says from which account; without it the account of the last purchase is taken, one tap changes it.
   A purchase from a credit card first brings the money to the card from its usual account ("via"), so it pays the statement and is not taken twice.
   A purchase for the truck goes to Accounting as well. The numbers are counted by the app's own file money/calc.js.
   syncMoney keeps the two apps together: statements, truck costs and trips go to MoneyGladiator, its truck purchases go to Accounting. */
import '../money/calc.js';
import { sel, one, ins, upd, del, say, editMsg, tg, esc, putFile, rmFile, newPath, claude, M_READ, aiTake, cfg, ctx } from './env.js';
import { usd, dm, pl } from './week.js';
import { localDT } from './geo.js';
import { loadFile } from './files.js';
const M = globalThis.MG2, APP = 'https://ownergladiator.github.io/money/';
const B = (text, act) => ({ text, callback_data: act }), today = (u) => localDT(u.tz).slice(0, 10), cash = (v) => usd(v, Math.abs(v - Math.round(v)) > 0.004 ? 2 : 0);
/* the money app belongs to one person: nobody else's purchases may get there */
export const mine = async (u) => u.uid === (await cfg('money_user'));
export async function call(op, body = {}) {
  if (ctx().dry && !['state', 'sync'].includes(op)) { await ins('tg_out', { run: ctx().dry, method: 'money:' + op, payload: body }); return { id: 'dry-' + Math.random().toString(36).slice(2, 8), ok: true }; }
  const r = await fetch((await cfg('money_url')) || 'https://uakuquntjcnvqcnxsdtr.supabase.co/functions/v1/tgmoney', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-bot-secret': await cfg('money_secret') }, body: JSON.stringify({ op, ...body }) }); const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error('money ' + op + ' ' + r.status); return j;
}
const accs = (x) => x.D.accounts.filter((a) => !a.archived).sort((a, b) => (+a.sort || 0) - (+b.sort || 0)), accN = (x, id) => (id && M.find(x.D.accounts, id)) || null;
/* what is on an account: "на счёте $274" or, for a card, "долг $960" */
const onAcc = (a, v) => (a.kind === 'credit' && v < -0.004 ? `долг ${cash(-v)}` : `на счёте ${v < 0 ? '−' : ''}${cash(Math.abs(v))}`);
/* a message written before the accounts came does not know its account */
const known = (c, x) => c.data.rows.forEach((r) => { if (r.acc === undefined) { const s = [...x.D.spends, ...x.D.moves].find((y) => y.id === r.id); if (s) { r.acc = s.acc || null; r.via = s.via || null; } } });
/* the account money usually comes to a card from: set with the card, else the last one used */
function viaDef(x, id) { const c = accN(x, id); if (c?.kind !== 'credit') return null; const v = accs(x).find((a) => a.id === c.via && a.kind !== 'credit'); if (v) return v.id; const l = x.D.spends.filter((s) => s.acc === id && s.via && accs(x).some((a) => a.id === s.via)).at(-1); return l?.via || null; }
/* takes the account out of the words of every line; one named account covers the lines without one; else the last used one */
function withAcc(x, L) {
  if (!accs(x).length) return L; const pa = accs(x).find((a) => a.id === x.P.payAcc)?.id || null;
  L.forEach((r) => { if (r.acc !== undefined) return; const s = M.splitAcc(r.note, x.D); r.note = s.note; if (s.acc) { r.acc = s.acc; if (s.via) r.via = s.via; } else if (s.many) r.many = s.many; });
  const said = L.find((r) => r.acc), some = L.find((r) => r.many); L.forEach((r) => { if (r.acc !== undefined || r.many) return; if (said) r.acc = said.acc; else if (some) r.many = some.many; else r.acc = r.income ? pa || M.lastAcc(x.D) : M.lastAcc(x.D); }); L.forEach((r) => { if (r.many) r.acc = null; if (!r.income && r.via === undefined) r.via = viaDef(x, r.acc); }); return L;
}
const load = async () => { const j = await call('state'); return { D: M.clean(j.d), P: j.prefs || {}, F: j.feed || {} }; };

/* ---------- how much is left ---------- */
function leftLine(x, td) {
  const s = M.state(x.D, x.P, x.F, td); if (s.before) return `Учёт начнётся ${dm(s.start)}, до этого дня записи не считаются.`;
  if (s.empty) return `С ${dm(s.start)} потрачено ${cash(M.periodSum(x.D, x.P, x.F, s.start, td).life)}. Сколько денег было в начале, можно указать в приложении.`;
  if (s.free < 0) return `Не хватает ${cash(-s.free)}: это взято из денег на платежи.`;
  return `Можно тратить <b>${usd(Math.floor(s.free))}</b>${s.next ? ` до ${dm(s.next.date)}${s.perDay >= 1 ? `, примерно ${usd(Math.floor(s.perDay))} в день` : ''}` : ''}`;
}
const cardLeft = (x, s, id, pre) => { if (accN(x, id)?.kind !== 'credit') return ''; const c = M.cardInfo(x.D, x.P, x.F, s, id); return c.item && c.left > 0.004 ? pre + cash(c.left) : ''; };
export async function moneyView(u) {
  const x = await load(), td = today(u), s = M.state(x.D, x.P, x.F, td), T = [];
  if (s.before) T.push(`💵 <b>Новый учёт начнётся ${dm(s.start)}</b>`, 'Пока можно внести в приложении платежи и сколько денег будет в начале.');
  else {
    T.push(s.free < 0 ? `💵 <b>Не хватает ${cash(-s.free)}</b>` : `💵 <b>Можно тратить ${usd(Math.floor(s.free))}</b>`); if (s.next && s.perDay >= 1) T.push(`До ${dm(s.next.date)} это примерно ${usd(Math.floor(s.perDay))} в день`);
    T.push('', `Денег всего ${cash(s.cash)}`); if (s.aside) T.push(`Отложено на платежи ${cash(s.aside)}`); if (s.truck) T.push(`Запас на трак ${cash(s.truck)}`);
    const bl = M.balances(x.D, x.P, x.F, td), AL = accs(x).filter((a) => Math.abs(bl[a.id]) > 0.004); if (AL.length) { T.push('', '<b>Счета</b>'); AL.forEach((a) => T.push(`• ${esc(a.name)}: ${a.kind === 'credit' && bl[a.id] < 0 ? 'долг ' + cash(-bl[a.id]) : cash(bl[a.id])}${cardLeft(x, s, a.id, ', по стейтменту осталось ')}`)); if (Math.abs(bl['']) > 0.004) T.push(`• Счёт не выбран: ${cash(bl[''])}`); }
    const day = M.periodSum(x.D, x.P, x.F, td, td), m = M.periodSum(x.D, x.P, x.F, M.monthOf(td) + '-01', td); T.push('', `Сегодня потрачено ${cash(day.life + day.credit)}, за месяц ${cash(m.life + m.credit)}`); m.cats.slice(0, 4).forEach((c) => T.push(`• ${esc(c.name || 'Без категории')}: ${cash(c.v)}`));
    const due = s.items.filter((i) => !i.paid && (i.late || i.days <= 10)).slice(0, 6); if (due.length) { T.push('', '<b>Скоро платить</b>'); due.forEach((i) => T.push(`• ${esc(i.name)}: ${cash(M.r2(i.need - i.done))}, ${i.late ? 'просрочено с ' : ''}${dm(i.due)}${i.left > 0.004 ? `, отложено ${cash(i.have)}` : ''}`)); }
    if (s.owed.length) { T.push('', '<b>Счета за трак, не оплачены</b>'); s.owed.slice(0, 6).forEach((o) => T.push(`• ${esc(o.title || 'Счёт сервиса')}: ${cash(o.amount)}, от ${dm(o.date)}`)); }
    if (s.next) T.push('', `Следующие деньги ${dm(s.next.date)}${s.next.amount ? (s.next.known ? `: ${cash(s.next.amount)}` : `, обычно около ${usd(Math.round(s.next.amount))}`) : ''}`);
  }
  const ex = accs(x)[0]; T.push('', `Трату просто напиши: «еда 25»${ex ? ` или сразу со счётом: «еда 25 ${esc(ex.name.toLowerCase())}»` : ''}`); return { text: T.join('\n'), extra: { reply_markup: { inline_keyboard: [[{ text: 'Открыть MoneyGladiator', url: APP }]] } } };
}
/* the same for the assistant */
export async function moneyFacts(u, a = {}) {
  const x = await load(), td = today(u), s = M.state(x.D, x.P, x.F, td), from = M.isISO(a.from) ? a.from : M.monthOf(td) + '-01', to = M.isISO(a.to) ? a.to : td, p = M.periodSum(x.D, x.P, x.F, from, to);
  const L = x.D.spends.filter((y) => y.date >= p.from && y.date <= to && (!a.query || String(a.query).toLowerCase().split('|').some((w) => (y.note + ' ' + y.cat).toLowerCase().includes(w.trim())))).sort((q, w) => (q.date < w.date ? 1 : -1));
  const bl = M.balances(x.D, x.P, x.F, td), nm = (id) => accN(x, id)?.name || '';
  return { accounts: accs(x).map((c) => ({ name: c.name, kind: c.kind, balance: bl[c.id] })), counting_starts: s.start, not_started_yet: s.before, can_spend_now: s.free, per_day_until_next_pay: s.perDay, next_pay: s.next, cash_total: s.cash, put_aside_for_bills: s.aside, truck_reserve: s.truck, period: { from: p.from, to }, personal_spent: M.r2(p.life + p.credit), by_category: p.cats, bills_unpaid: s.items.filter((i) => !i.paid && i.days <= 31).map((i) => ({ name: i.name, amount: i.need, already_paid_through_card: i.done, left_to_pay: M.r2(i.need - i.done), due: i.due, put_aside: i.have, from_account: nm(i.bill.acc) })), truck_invoices_not_paid_yet: s.owed.map((o) => ({ title: o.title, amount: o.amount, date: o.date })), purchases_found: L.length, purchases_sum: M.r2(L.reduce((t, y) => t + +y.amount, 0)), purchases: L.slice(0, 25).map((y) => ({ date: y.date, amount: +y.amount, category: y.truck ? 'трак' : y.cat, note: y.note || '', account: nm(y.acc), ...(y.via ? { money_put_on_card_from: nm(y.via) } : {}) })) };
}

/* ---------- writing ---------- */
const other = (L) => L.find((c) => M.norm(c) === 'другое') || L[L.length - 1] || 'Другое';
const rowOf = (r) => ({ date: r.date, amount: r.amount, cat: r.truck ? '' : r.cat, note: r.note || null, truck: !!r.truck, ...(r.acc !== undefined ? { acc: r.acc || null, via: r.via || null } : {}) });
/* rows: [{ amount, note, date, income, cat?, truck?, sure? }] */
export async function record(u, rows, o = {}) {
  const x = o.x || (await load()), L = M.cats(x.D, x.P), td = today(u), out = []; withAcc(x, rows);
  for (const r of rows) {
    if (r.income) { const j = await call('add', { kind: 'income', row: { date: r.date, amount: r.amount, note: r.note || null, acc: r.acc || null } }); out.push({ ...r, id: j.id }); x.D.moves.push({ id: j.id, kind: 'income', date: r.date, amount: r.amount, acc: r.acc || null }); continue; }
    const g = r.cat || r.truck ? { cat: r.cat || null, truck: !!r.truck, sure: r.sure !== false } : M.guess(r.note, x.D, x.P), y = { ...r, truck: g.truck, cat: g.truck ? '' : g.cat || other(L), sure: g.sure };
    const j = await call('add', { row: rowOf(y) }); y.id = j.id; out.push(y); x.D.spends.push({ id: j.id, ...rowOf(y), created_at: new Date().toISOString() });
  }
  const c = await ins('tg_cards', { user_id: u.uid, tg_id: u.tg, kind: 'spend', status: 'done', data: { rows: out, src: o.src || '' }, undo: { t: 'money', ids: out.map((r) => r.id) }, file: o.file || null });
  const v = view(c, x, td), old = o.msg ? await editMsg(u.chat, o.msg, v.text, v.kb) : await say(u.chat, v.text, { reply_markup: { inline_keyboard: v.kb } }); await upd('tg_cards', { id: c.id }, { msg_id: o.msg || old.message_id });
  if (out.some((r) => r.truck)) await syncMoney(u).catch((e) => console.error('money sync', e?.message));
  if (o.file && out[0]?.truck) await receipt(u, c, out[0]).catch((e) => console.error('receipt', e?.message));
  return { rows: out, left: leftLine(x, td).replace(/<[^>]+>/g, '') };
}
function view(c, x, td, pick) {
  const R = c.data.rows, r = R[0], id = c.id, name = (y) => (y.income ? 'Доход' : y.truck ? 'Трак' : y.cat), day = (y) => (y.date !== td ? ', ' + dm(y.date) : ''), AL = accs(x), ac = accN(x, r.acc), one1 = R.every((y) => (y.acc || '') === (r.acc || '')), ask = R.length === 1 && !r.income && !r.truck && r.sure === false;
  const same = (y) => !y.note || M.norm(y.note) === M.norm(name(y)), T = R.length > 1 ? [`✅ <b>Записал ${pl(R.length, 'запись', 'записи', 'записей')} на ${cash(R.reduce((s, y) => s + (y.income ? 0 : y.amount), 0))}</b>`, ...R.map((y) => `• ${esc(y.note || name(y))}: ${y.income ? '+' : ''}${cash(y.amount)} · ${esc(name(y))}${day(y)}`)] : [`✅ <b>${r.income ? '+' : ''}${cash(r.amount)}</b> · ${esc(name(r))}${same(r) ? '' : ' · ' + esc(r.note)}${day(r)}`];
  const askA = AL.length > 0 && !ask && R.some((y) => !y.acc), s0 = M.startOf(x.P);
  const card = ac?.kind === 'credit' && one1 && !r.income, vi = card && R.every((y) => (y.via || '') === (r.via || '')) ? accN(x, r.via) : null;
  if (vi) { T.push(`💳 ${esc(ac.name)}, деньги завёл с ${esc(vi.name)}`); if (td >= s0) { const q = M.cardInfo(x.D, x.P, x.F, M.state(x.D, x.P, x.F, td), ac.id); if (q.item) T.push(q.left > 0.004 ? `По кредитке осталось ${cash(q.left)} из ${cash(q.need)}` : 'Стейтмент по кредитке закрыт ✅'); } } else if (ac && one1) T.push(`💳 ${esc(ac.name)}${td >= s0 ? `, ${onAcc(ac, M.balances(x.D, x.P, x.F, td)[ac.id])}` : ''}`); else if (!askA && AL.length && !one1) T.push('💳 ' + [...new Set(R.map((y) => accN(x, y.acc)?.name).filter(Boolean))].map(esc).join(', '));
  if (R.some((y) => y.truck)) T.push('Рабочее, поэтому записал и в Accounting'); T.push(leftLine(x, td)); if (ask) T.push('', r.note ? 'Какая это категория? В следующий раз угадаю сам.' : 'Что это было?'); else if (askA) T.push('', r.income ? 'На какой счёт?' : 'С какого счёта?');
  const kb = [], pa = askA || pick === 'acc', PL = pa ? AL.filter((a) => pick === 'acc' || !r.many || r.many.includes(a.id)) : []; PL.forEach((a, i) => { const b = B((a.id === r.acc && one1 ? '✓ ' : '') + a.name.slice(0, 28), `M:a-${a.id.slice(0, 8)}:${id}`); if (i % 2) kb[kb.length - 1].push(b); else kb.push([b]); });
  if (R.length === 1 && !r.income && (ask || pick === 'cat')) M.cats(x.D, x.P).slice(0, 12).forEach((n, i) => { const b = B(n.slice(0, 28), `M:k${i}:${id}`); if (i % 3) kb[kb.length - 1].push(b); else kb.push([b]); });
  const bA = AL.length > 1 && !pa ? [B('💳 Счёт', 'M:acc:' + id)] : [];
  if (pick === 'via') accs(x).filter((a) => a.kind !== 'credit').map((a) => B((a.id === r.via ? '✓ ' : '') + a.name.slice(0, 28), `M:v-${a.id.slice(0, 8)}:${id}`)).concat([B((r.via ? '' : '✓ ') + 'Не заводил', 'M:v-0:' + id)]).forEach((b, i) => { if (i % 2) kb[kb.length - 1].push(b); else kb.push([b]); });
  else if (card && !ask && !pa) kb.push([B(vi ? `🔁 Деньги с: ${vi.name.slice(0, 24)}` : '🔁 Деньги на карту не заводил', 'M:via:' + id)]);
  if (R.length === 1 && !r.income) { const top = [...(ask || pick === 'cat' ? [] : [B('📂 Категория', 'M:cat:' + id)]), ...(ask ? [] : bA)]; if (top.length > 1) kb.push(top); kb.push([...(top.length === 1 ? top : []), r.truck ? B('🏠 Это личное', 'M:pe:' + id) : B('🚛 Это трак', 'M:tr:' + id), B('↩️ Отменить', 'undo:' + id)]); } else kb.push([...bA, B('↩️ Отменить', 'undo:' + id)]);
  return { text: T.join('\n'), kb };
}
/* the buttons under a written purchase */
export async function spendAct(u, data, msg, pop) {
  const [, a, id] = data.split(':'); if (!/^[0-9a-f-]{36}$/.test(id || '')) return pop(''); const c = await one('tg_cards', { id, tg_id: u.tg, kind: 'spend' }); if (!c || c.status !== 'done') return pop('Запись уже отменена');
  const x = await load(), r = c.data.rows[0], m = a.match(/^k(\d+)$/), was = !!r.truck; if (a === 'cat') { await pop(''); const v = view(c, x, today(u), 'cat'); return editMsg(u.chat, msg, v.text, v.kb); }
  if (a === 'acc') { await pop(''); const v = view(c, x, today(u), 'acc'); return editMsg(u.chat, msg, v.text, v.kb); }
  if (a === 'via') { await pop(''); const v = view(c, x, today(u), 'via'); return editMsg(u.chat, msg, v.text, v.kb); }
  if (/^v-(0|[0-9a-f]{8})$/.test(a)) { const y = a === 'v-0' ? null : accs(x).find((q) => q.id.startsWith(a.slice(2))); if (a !== 'v-0' && !y) return pop('Этого счёта уже нет, открой список ещё раз'); await pop(y ? y.name : 'Не заводил'); return await setAcc(u, c, x, r.acc, msg, y ? y.id : null); }
  if (/^a-[0-9a-f]{8}$/.test(a)) { const y = accs(x).find((q) => q.id.startsWith(a.slice(2))); if (!y) return pop('Этого счёта уже нет, открой список ещё раз'); await pop(y.name); return await setAcc(u, c, x, y.id, msg); }
  if (r.income) return pop('');
  if (m) { const n = M.cats(x.D, x.P)[+m[1]]; if (!n) return pop('Список изменился, открой ещё раз'); r.cat = n; r.truck = false; } else if (a === 'tr') { r.truck = true; r.cat = ''; } else if (a === 'pe') { r.truck = false; const g = M.guess(r.note, { ...x.D, spends: x.D.spends.filter((y) => !y.truck) }, x.P); r.cat = (!g.truck && g.cat) || other(M.cats(x.D, x.P)); r.sure = !!g.cat && !g.truck; } else return pop('');
  if (a !== 'pe') r.sure = true; await pop('Готово'); return await change(u, c, x, was, msg);
}
/* the account of everything that was written with this message */
async function setAcc(u, c, x, acc, msg, via) {
  for (const r of c.data.rows) { r.acc = acc; delete r.many; if (!r.income) r.via = via !== undefined ? via : viaDef(x, acc); if (r.income) { await call('set', { id: r.id, kind: 'income', row: { acc } }); const m = x.D.moves.find((y) => y.id === r.id); if (m) m.acc = acc; } else { await call('set', { id: r.id, row: rowOf(r) }); const s = x.D.spends.find((y) => y.id === r.id); if (s) { s.acc = acc; s.via = r.via; } } }
  await upd('tg_cards', { id: c.id }, { data: c.data }); const v = view(c, x, today(u)); return editMsg(u.chat, msg, v.text, v.kb);
}
async function change(u, c, x, was, msg) {
  const r = c.data.rows[0]; await call('set', { id: r.id, row: rowOf(r) }); const s = x.D.spends.find((y) => y.id === r.id); if (s) Object.assign(s, rowOf(r)); else if (ctx().dry) x.D.spends.push({ id: r.id, ...rowOf(r) }); await upd('tg_cards', { id: c.id }, { data: c.data });
  if (was || r.truck) { await syncMoney(u).catch((e) => console.error('money sync', e?.message)); if (r.truck && c.file) await receipt(u, c, r).catch((e) => console.error('receipt', e?.message)); }
  const v = view(c, x, today(u)); return editMsg(u.chat, msg, v.text, v.kb);
}
/* an answer to a written purchase corrects it: "35", "вчера", "продукты", "микки чейз" */
export async function spendFix(u, m, t) {
  const rep = m.reply_to_message?.message_id; if (!rep) return false; const c = await one('tg_cards', { tg_id: u.tg, msg_id: rep, kind: 'spend', status: 'done' }); if (!c) return false; const x = await load(); known(c, x); const sp = M.splitAcc(t, x.D);
  if (sp.acc && !sp.note) { await setAcc(u, c, x, sp.acc, rep, sp.via || undefined); await say(u.chat, '✏️ Поправил'); return true; } if (c.data.rows.length !== 1 || c.data.rows[0].income) return false;
  const r = c.data.rows[0], was = !!r.truck, td = today(u), n = t.trim().match(/^\$?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:\$|бакс\S*|долл\S*)?$/i), cat = M.cats(x.D, x.P).find((y) => M.norm(y) === M.norm(t)), day = { вчера: -1, позавчера: -2, сегодня: 0 }[M.norm(t)];
  if (n) r.amount = M.r2(n[1].replace(',', '.')); else if (cat) { r.cat = cat; r.truck = false; r.sure = true; } else if (day !== undefined) r.date = M.addDays(td, day); else { const p = M.parseSpend(t, r.date); if (!p || p.income) return false; r.amount = p.amount; const q = M.splitAcc(p.note, x.D); p.note = q.note; if (q.acc) { r.acc = q.acc; r.via = q.via || viaDef(x, q.acc); delete r.many; } if (p.note) { r.note = p.note; const g = M.guess(p.note, x.D, x.P); if (g.sure) { r.truck = g.truck; r.cat = g.truck ? '' : g.cat; r.sure = true; } } }
  if (!(r.amount > 0)) return false; await change(u, c, x, was, rep); await say(u.chat, '✏️ Поправил'); return true;
}
export async function spendUndo(u, n) { for (const id of n.ids || [n.id]) await call('del', { id }); await syncMoney(u).catch((e) => console.error('money sync', e?.message)); }

/* a message that is just a purchase: true when it was written here */
export async function quick(u, t, asked) {
  if (!t || !(await mine(u))) return false; const L = M.parseSpends(t, today(u)); if (!L) return false; const x = await load(); withAcc(x, L); const bare = L.length === 1 && !L[0].note;
  /* no dollar sign and an unknown word, or the bot has just asked something: let the assistant think */
  const clear = /[$＄]|бакс|долл|\busd\b|bucks/i.test(t); if (!clear && (asked ? !L.every((r) => r.note && M.guess(r.note, x.D, x.P).sure) : L.some((r) => !r.income && r.note && !M.guess(r.note, x.D, x.P).sure))) return false;
  if (bare && asked) return false; await record(u, L, { x }); return true;
}
const accSaid = (t, x) => { const s = t ? M.splitAcc(String(t), x.D) : {}; return s.acc ? { acc: s.acc, ...(s.via ? { via: s.via } : {}) } : s.many ? { many: s.many, acc: null } : {}; };
/* a purchase the assistant or a receipt photo brought: the category is picked by the known words, else by AI */
export async function fromReceipt(u, e, o = {}) {
  const x = await load(), L = M.cats(x.D, x.P); let g = M.guess(e.title, x.D, x.P); if (g.truck) g = { cat: null, sure: false }; if (!g.cat) for (const w of [e.what, e.merchant]) { const y = M.guess(w, x.D, x.P); if (y.cat) { g = y; break; } }
  if (!g.cat) try { await aiTake(u.uid, 'tgchat', 200); const j = await claude({ model: M_READ, max_tokens: 1200, tools: [{ name: 'pick', description: 'Pick the spending category that fits the purchase best.', input_schema: { type: 'object', required: ['category'], properties: { category: { type: 'string', enum: L } } } }], tool_choice: { type: 'tool', name: 'pick' }, messages: [{ role: 'user', content: `Purchase: ${e.title}, $${e.amount}. ${u.settings.moneyHint || ''}` }] }); const k = j.content.find((y) => y.type === 'tool_use')?.input?.category; if (L.includes(k)) g = { cat: k, sure: true }; } catch { /* he picks it himself */ }
  return await record(u, [{ amount: M.r2(e.amount), note: String(e.title || '').slice(0, 80), date: M.isISO(e.date) ? e.date : today(u), cat: g.cat || other(L), sure: !!g.cat, ...accSaid(e.account, x) }], { ...o, x });
}

/* a work purchase with a named account: it is his money too, so it goes to both apps */
export async function truckBuy(u, e, o = {}) {
  const x = await load(), a = accSaid(e.account, x); if (!a.acc && !a.many) return null; return await record(u, [{ amount: M.r2(e.amount), note: String(e.title || '').slice(0, 80), date: M.isISO(e.date) ? e.date : today(u), truck: true, cat: '', sure: true, ...a }], { ...o, x });
}

/* ---------- the bridge between MoneyGladiator and Accounting ---------- */
const kindOf = (t) => (/def|деф|присад|additive|антиг|gel|howes|дизел|diesel|соляр/i.test(t) ? 'fuel' : /scale|скейл|вес|toll|толл|парков|parking|prepass/i.test(t) ? 'tolls' : /шин|tire/i.test(t) ? 'tires' : /стреп|strap|тарп|tarp|цеп|chain|binder|биндер/i.test(t) ? 'equip' : /мойк|wash/i.test(t) ? 'wash' : /масл|oil|фильтр|filter|тормоз|brake|ремонт|repair/i.test(t) ? 'maint' : 'other');
const ver = (s) => [s.date, M.r2(s.amount), s.note || ''].join('|');
const agRow = (s) => ({ doc_date: s.date, amount: M.r2(s.amount), title: s.note || 'Расход по траку' });
let busy = null;
export function syncMoney(u) { const run = async () => { if (!(await mine(u))) return null; return await sync(u); }; busy = (busy || Promise.resolve()).catch(() => {}).then(run); return busy; }
/* every document, a thousand at a time: the database gives no more than that in one answer, and a short list must never look like "he deleted the rest" */
async function agDocs(u) {
  const out = []; for (let i = 0; ; i += 1000) { const r = await sel('ag_docs', { user_id: u.uid, select: 'id,kind,doc_date,amount,title,ref,category,file_path,cd:data->>checkDate,mg:data->>mg,mgv:data->>mgv,pd:data->>paid,pdt:data->>paidDate,pm:data->payments', order: 'doc_date.asc,id.asc', limit: 1000, offset: i }); out.push(...r); if (r.length < 1000) return out; }
}
/* an unpaid invoice is not a cost yet; a paid one counts on the day of the payment (the same rule as repDate in accounting/report.js) */
const payOf = (d) => { if (d.kind !== 'invoice') return {}; if (d.pd === 'false') return { paid: false }; const L = (Array.isArray(d.pm) ? d.pm : []).map((x) => x?.date).filter(M.isISO).sort(), on = L.at(-1) || d.pdt; return M.isISO(on) ? { paidOn: on } : {}; };
async function sync(u) {
  const docs = await agDocs(u), j = await call('sync'), dry = !!ctx().dry; let ch = false;
  if (Array.isArray(j.truck)) {
    const by = new Map(docs.filter((d) => d.mg).map((d) => [d.mg, d])), ids = new Set(j.truck.map((s) => s.id));
    for (const s of j.truck) {
      const d = by.get(s.id);
      /* he deleted it in Accounting: asked once more about this very record before anything is deleted here */
      if (!d && s.sent) { if (!(await one('ag_docs', { user_id: u.uid, 'data->>mg': s.id, select: 'id' }))) await call('del', { id: s.id }); continue; }
      if (dry) continue;
      if (!d) { await ins('ag_docs', { user_id: u.uid, kind: 'expense', ref: '', category: kindOf(s.note || ''), ...agRow(s), data: { manual: true, vehKind: '', mg: s.id, mgv: ver(s) } }); await call('sent', { id: s.id }); ch = true; }
      else if (d.mgv !== ver(s)) { const q = await one('ag_docs', { id: d.id, select: 'data' }); await upd('ag_docs', { id: d.id, user_id: u.uid }, { ...agRow(s), data: { ...q.data, mgv: ver(s) }, updated_at: new Date().toISOString() }); ch = true; }
    }
    const gone = dry ? [] : [...by].filter(([mg]) => !ids.has(mg));
    /* deleted or made personal in MoneyGladiator: checked against a second full reading, because a receipt file cannot be brought back */
    if (gone.length) { const now = await call('state'), L = now?.d?.spends; if (Array.isArray(L)) for (const [mg, d] of gone) if (!L.some((s) => s.id === mg && s.truck)) { await del('ag_docs', { id: d.id, user_id: u.uid }); if (d.file_path) await rmFile('ag-docs', d.file_path); ch = true; } }
  }
  const now = ch ? await agDocs(u) : docs, trips = await sel('dg_trips', { owner_id: u.uid, select: 'id,name,start_date,end_date', order: 'start_date.asc' });
  const data = { docs: now.map((d) => ({ id: d.id, kind: d.kind, date: d.doc_date, amount: +d.amount, title: d.title || '', ref: d.ref || '', cat: d.category || '', ...(M.isISO(d.cd) ? { pay: d.cd } : {}), ...(d.mg ? { mg: d.mg } : {}), ...payOf(d) })), trips: trips.map((t) => ({ id: t.id, name: t.name, start: t.start_date, end: t.end_date })) };
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data))))].map((b) => b.toString(16).padStart(2, '0')).join(''); if (h !== j.hash) await call('feed', { data, hash: h }); return { docs: data.docs.length, trips: data.trips.length, sent: h !== j.hash };
}
/* the photo of a receipt goes to the Accounting record of the same purchase */
async function receipt(u, c, r) {
  if (ctx().dry) return; const d = (await sel('ag_docs', { user_id: u.uid, 'data->>mg': r.id }))[0]; if (!d || d.file_path) return; const f = await loadFile(Array.isArray(c.file) ? c.file[0] : c.file); if (!f) return;
  const p = newPath(u.uid, f.name, f.mime); await putFile('ag-docs', p, f.bytes, f.mime); await upd('ag_docs', { id: d.id }, { file_path: p, file_name: f.name.slice(0, 180) });
}
/* in the evening, only if he has switched it on */
export async function nudge(u, td) { const x = await load(); if (td < M.startOf(x.P) || x.D.spends.some((s) => s.date === td)) return null; return 'Были сегодня траты? Напиши одной строкой, например: «еда 25, кофе 6».\n' + leftLine(x, td); }
