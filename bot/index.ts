// @ts-nocheck
/* Gladiator Telegram bot. Every request carries a secret: Telegram's webhook secret or the scheduler's.
   Only linked Telegram accounts are answered; everybody else is ignored. Files and AI live behind the same check. */
import { als, cfg, one, sel, ins, insIgnore, upd, upsert, del, say, editMsg, tg, tgForm, esc, typing, aiWhy, env, sleep, rpc } from './env.js';
import { getDraft, getWeeks, allWeeks, calcWeek, real, routeTxt, weekName, usd, n0, dm, pl, sumWeeks, num, H } from './week.js';
import { newCard, act, fixCard, setState, setSettings, today, paperLoads, B, SERV } from './cards.js';
import { readDoc } from './docs.js';
import { loadFile, fileOf } from './files.js';
import { chat } from './agent.js';
import { detMenu, detAct } from './det.js';
import { iceCard, isIceChat } from './ice.js';
import { tick, clean } from './cron.js';
import { asks, askOf, answer, attach, askAct } from './ask.js';
import { mine, quick, fromReceipt, spendAct, spendFix, moneyView, syncMoney } from './money.js';

const userOf = (r) => ({ uid: r.user_id, tg: r.tg_id, chat: r.tg_id, tz: r.tz || 'America/Los_Angeles', name: r.name, settings: r.settings || {}, state: r.state || {} });
const KB = { reply_markup: { keyboard: [[{ text: '💵 Деньги' }, { text: '📊 Неделя' }, { text: '📦 Грузы' }], [{ text: '⏱ Приехал / Уехал' }, { text: '⚙️ Настройки' }]], resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Например: еда 25' } };
const HELLO = (n) => `Привет${n ? ', ' + esc(n) : ''}! Я Gladiator, помощник по твоим приложениям.

<b>Личная трата</b>
Просто напиши «еда 25» или «кофе 6, такси 20». Запишу сразу и скажу, сколько осталось. Фото чека тоже подойдёт.

<b>Ещё кидай сюда:</b>
• rate con (PDF, фото, текст): внесу груз в неделю
• стейтмент: внесу в Accounting и сверю с грузами
• счёт за ремонт, чек за топливо или покупку
• BOL и POD: уберу в архив и достану по просьбе
• предложение диспетчера: скажу, стоит ли брать
• отметку ICE из канала: поставлю на карту

<b>Или пиши словами:</b>
«сколько чистыми за рейс?», «сколько я потратил на еду?», «дай POD по последнему грузу», «трак в Reno, NV», «поменял масло вчера»

Любую запись можно отменить кнопкой.`;
const SET = [['auto', 'Вносить понятные грузы сразу, без кнопки', false], ['appt', 'Погрузки и выгрузки', true], ['det', 'Detention', true], ['pti', 'PTI утром', true], ['frost', 'Мороз по маршруту', true], ['ice', 'Отметки ICE на маршруте', true], ['maint', 'Масло и колодки', true], ['week', 'Итог недели', true], ['stmt', 'Нет стейтмента', true], ['ask', 'Вопросы бухгалтера', true], ['money', 'Вечером спросить про траты', false]];
const setView = (u) => ({ text: '⚙️ <b>Настройки</b>\nНажми, чтобы включить или выключить.', kb: SET.map(([k, n, d]) => [B(`${(u.settings[k] ?? d) ? '✅' : '⬜️'} ${n}`, 'S:t:' + k)]) });

async function week(u) {
  const { d } = await getDraft(u.uid), w = calcWeek(d), L = real(d), T = [`📊 <b>Неделя ${weekName(d)}</b>${d.tripName ? ' · ' + esc(d.tripName) : ''}`];
  if (!L.length && !d.fuelLogs.length) T.push('Пока пусто. Скинь rate con, и я внесу груз.');
  else { T.push(`Gross <b>${usd(w.totalGross)}</b> · ${pl(L.length, 'груз', 'груза', 'грузов')}`, `${n0(w.totalMiles)} mi, порожних ${n0(w.deadheadMiles)}`, `Топливо ${usd(Math.round(w.fuelCost))}, остальные расходы ${usd(Math.round(w.totalExpenses - w.fuelCost))}`); if (num(w.bonusTotal)) T.push(`Бонусы ${usd(w.bonusTotal)}`); T.push(`Чистыми <b>${usd(Math.round(w.netProfit))}</b>${w.totalMiles ? ` · ${usd(w.netProfit / w.totalMiles, 2)}/mi` : ''}`); }
  const wait = await sel('tg_cards', { user_id: u.uid, status: 'wait', select: 'id' }); if (wait.length) T.push(`⏳ Отложено до новой недели: ${wait.length}`); return say(u.chat, T.join('\n'), KB);
}
async function loads(u) {
  const { d } = await getDraft(u.uid), L = real(d), T = [`📦 <b>Грузы недели ${weekName(d)}</b>`]; if (!L.length) T.push('Пока нет.');
  L.forEach(({ l }, i) => { T.push(`\n<b>${i + 1}. ${esc(routeTxt(l))}</b>\n${dm(l.pickup)}–${dm(l.delivery)} · ${usd(l.gross)} · ${n0(l.miles)} mi${num(l.deadhead) ? ' + ' + n0(l.deadhead) + ' порожних' : ''}\n${[l.broker, l.loadNo && '№ ' + l.loadNo].filter(Boolean).map(esc).join(' · ')}`.trimEnd()); H.ptList(l).forEach((q) => T.push(`   🧩 ${esc(H.ptRoute(q))}: ${usd(q.pay)}`)); });
  const wait = await sel('tg_cards', { user_id: u.uid, status: 'wait', order: 'created_at.asc' }); if (wait.length) { T.push('\n⏳ <b>Ждут новой недели</b>'); wait.forEach((c) => T.push(`• ${esc(c.data.o.from)} → ${esc(c.data.o.to)}, ${usd(c.data.o.gross)}, ${dm(c.data.o.pickup)}`)); } return say(u.chat, T.join('\n'), KB);
}

/* ---------- a file or a load text ---------- */
async function take(u, files, text, src, quiet) {
  const big = files.find((f) => f.size > 19.5e6); if (big) return quiet ? null : say(u.chat, 'Файл больше 20 МБ, Telegram не даёт мне его скачать. Пришли поменьше или фото.');
  const parts = []; for (const f of files) { const y = await loadFile(f); if (/pdf|jpeg|png|webp|gif/.test(y.mime)) parts.push(y); } if (files.length && !parts.length) return quiet ? null : say(u.chat, 'Такой файл я не читаю. Пришли PDF или фото.');
  const r = await readDoc(u.uid, { parts, text, today: today(u) }), file = files.length > 1 ? files : files[0] || null;
  if (quiet && !['load', 'offer', 'paper'].includes(r.kind)) return null; if (quiet && r.kind === 'paper' && !['bol', 'pod'].includes(r.paper.kind)) return null;
  if (r.kind === 'load') return newCard(u, 'load', { o: r.o, src }, file); if (r.kind === 'offer') return newCard(u, 'offer', { o: r.o, src }, file);
  if (r.kind === 'statement') return newCard(u, 'statement', { st: r.st, src }, file); if (r.kind === 'invoice') return newCard(u, 'invoice', { inv: r.inv, src }, file);
  if (r.kind === 'expense' && r.e.personal && r.e.amount > 0 && !(r.un || []).includes('total') && !quiet && await mine(u)) return fromReceipt(u, r.e, { file, src });
  if (r.kind === 'fuel') return newCard(u, 'fuel', { fuel: r.fuel, un: r.un, src }, file); if (r.kind === 'expense') return newCard(u, 'expense', { e: r.e, un: r.un, src }, file);
  const p = r.paper, ls = await paperLoads(u, p); if (r.kind === 'other') { if (text) return chat(u, text, src); if (!files.length) return null; p.kind = 'other'; }
  return newCard(u, 'paper', { p, ls: ls.map(({ sc, ...y }) => y), pick: ls[0] && (ls[0].sc >= 40 || ls.length === 1) ? 0 : null, src }, file);
}
const whoFrom = (m) => { const o = m.forward_origin; if (!o) return ''; const n = o.sender_user ? [o.sender_user.first_name, o.sender_user.last_name].filter(Boolean).join(' ') : o.sender_user_name || o.chat?.title || o.sender_chat?.title || ''; return n ? 'Переслано от: ' + n : 'Переслано'; };
/* photos sent as one album arrive one by one: the first of them waits for the rest and reads them together */
async function album(u, m, f) {
  const key = `alb:${u.tg}:${m.media_group_id}`, c = await ins('tg_cards', { user_id: u.uid, tg_id: u.tg, kind: 'album', status: 'busy', msg_id: m.message_id, data: { key, f, text: m.caption || '' } }); await sleep(2500);
  const L = await sel('tg_cards', { tg_id: u.tg, kind: 'album', 'data->>key': key, order: 'msg_id.asc' }); if (L[0]?.id !== c.id) return null; await del('tg_cards', { tg_id: u.tg, kind: 'album', 'data->>key': key }); return { files: L.map((x) => x.data.f), text: L.map((x) => x.data.text).filter(Boolean).join('\n') };
}
const loadish = (t) => t.length > 25 && /\$\s?\d|\d{3,}\s?\$|\b\d{1,2}[.,]\d{3}\b|\brate\b|\bmi(les)?\b/i.test(t) && (t.match(/\b[A-Z]{2}\b/g) || []).filter((x) => H.STATE_NAMES[x]).length >= 2;

async function voice(u, m) {
  const g = env('GROQ_API_KEY'), o = env('OPENAI_API_KEY'); if (!g && !o) return say(u.chat, '🎙 Голосовые пока не подключены: нужен ключ сервиса распознавания речи. Пока можно надиктовать текст через микрофон на клавиатуре телефона.');
  const v = m.voice || m.audio, y = await loadFile({ file_id: v.file_id, mime: v.mime_type || 'audio/ogg', name: 'voice.ogg' }), fd = new FormData(); fd.append('file', new Blob([y.bytes], { type: 'audio/ogg' }), 'voice.ogg'); fd.append('model', g ? 'whisper-large-v3-turbo' : 'whisper-1'); fd.append('prompt', 'Водитель трака говорит по-русски: rate con, detention, порожние мили, галлоны, диспетчер, груз, Лейквилл, Рино.');
  const r = await fetch(g ? 'https://api.groq.com/openai/v1/audio/transcriptions' : 'https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + (g || o) }, body: fd }), j = await r.json().catch(() => null); if (!r.ok || !j?.text) { console.error('stt', r.status, JSON.stringify(j).slice(0, 200)); return say(u.chat, 'Не разобрал голосовое, попробуй ещё раз.'); }
  await say(u.chat, '🎙 <i>' + esc(j.text.trim()) + '</i>'); return onText(u, { ...m, text: j.text.trim() });
}
async function onText(u, m) {
  const t = (m.text || '').trim(), src = whoFrom(m); if (!t) return;
  if (/^\/start/.test(t)) return say(u.chat, HELLO(u.name), KB); if (/^\/help/.test(t) || t === '❓ Помощь') return say(u.chat, HELLO(''), KB);
  if (/^\/week/.test(t) || t === '📊 Неделя') return week(u); if (/^\/loads/.test(t) || t === '📦 Грузы') return loads(u);
  if (/^\/money/.test(t) || t === '💵 Деньги') { if (!(await mine(u))) return say(u.chat, 'MoneyGladiator подключён только у владельца.'); typing(u.chat); const v = await moneyView(u); return say(u.chat, v.text, v.extra); }
  if (/^\/detention/.test(t) || t === '⏱ Приехал / Уехал') return detMenu(u);
  if (/^\/settings/.test(t) || t === '⚙️ Настройки') { const v = setView(u); return say(u.chat, v.text, { reply_markup: { inline_keyboard: v.kb } }); }
  if (!src) { const c = await askOf(u, m); if (c) return answer(u, c, t); }
  /* a correction: an answer to a card, or the next message after "fix it" */
  if (!src) {
    const rep = m.reply_to_message?.message_id, aw = u.state.await; let c = null; if (aw?.sv && Date.now() - aw.at < 9e5) { await setState(u, { await: null }); return chat(u, `Поменял ${SERV[aw.sv].n}: ${t}`); }
    if (aw?.card && Date.now() - aw.at < 15 * 6e4) c = await one('tg_cards', { id: aw.card, status: 'open' }); if (!c && rep) c = await one('tg_cards', { tg_id: u.tg, msg_id: rep, status: 'open' }); if (aw) await setState(u, { await: null }); if (c) { typing(u.chat); if (await fixCard(u, c, t)) return; }
  }
  /* "еда 25": a purchase is written at once, without AI; a number right after the bot's own question is an answer to it */
  if (!src) { if (await spendFix(u, m, t)) return; if (/\d/.test(t)) { const l = (await sel('tg_chat', { tg_id: u.tg, order: 'id.desc', limit: 1 }))[0], asked = l?.role === 'assistant' && /\?\s*$/.test(l.content) && Date.now() - new Date(l.at) < 6e5; if (await quick(u, t, asked)) return; } }
  if (src && isIceChat(m)) { if (await iceCard(u, m)) return; return say(u.chat, 'Не нашёл в этом сообщении места. Добавь адрес или город и штат.'); }
  if (src && loadish(t)) { typing(u.chat); return take(u, [], t, src); }
  return chat(u, t, src);
}
async function onMessage(u, m) {
  if (m.voice || m.audio) return voice(u, m);
  if (m.location) { if (!(await iceCard(u, m))) await say(u.chat, 'Эта точка не в США.'); return; }
  const f = fileOf(m); if (!f) return m.text ? onText(u, m) : say(u.chat, 'Такое я пока не понимаю. Пришли PDF, фото или текст.');
  typing(u.chat); let files = [f], text = m.caption || ''; if (m.media_group_id) { const a = await album(u, m, f); if (!a) return; files = a.files; text = a.text; }
  if (!m.forward_origin) { const c = await askOf(u, m); if (c) return attach(u, c, files, text); }
  if (isIceChat(m) && await iceCard(u, m)) return; return take(u, files, text, whoFrom(m));
}
/* a chat with the dispatcher: silent there, the card goes to the owner */
async function onGroup(m) {
  const g = await one('tg_groups', { chat_id: m.chat.id, active: 'is.true' }); if (!g) return; const r = await one('tg_links', { tg_id: g.tg_id }); if (!r) return; const u = userOf(r), f = fileOf(m), t = (m.text || m.caption || '').trim(); if (!f && !loadish(t)) return; if (f && !/pdf|image/.test(f.mime)) return;
  let files = f ? [f] : [], text = t; if (f && m.media_group_id) { const a = await album(u, m, f); if (!a) return; files = a.files; text = a.text; } const who = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' '); return take(u, files, text, `${who}, чат «${m.chat.title || ''}»`, true);
}
async function onCallback(q) {
  const r = await one('tg_links', { tg_id: q.from.id }); const pop = (t, a) => tg('answerCallbackQuery', { callback_query_id: q.id, text: t || undefined, show_alert: !!a }).catch(() => {}); if (!r || q.message?.chat?.id !== r.tg_id) return pop(''); const u = userOf(r), data = String(q.data || '');
  if (data.startsWith('D:')) return detAct(u, data, q.message.message_id, pop); if (data.startsWith('A:')) return askAct(u, data, q.message.message_id, pop); if (data.startsWith('M:')) return spendAct(u, data, q.message.message_id, pop);
  if (data.startsWith('S:')) {
    const [, a, k] = data.split(':'); if (a === 't') { const s = SET.find((x) => x[0] === k); if (!s) return pop(''); await setSettings(u, { [k]: !(u.settings[k] ?? s[2]) }); await pop(''); const v = setView(u); return editMsg(u.chat, q.message.message_id, v.text, v.kb); }
    if (!SERV[k]) return pop(''); const sv = { ...(u.settings.service || {}) }, td = today(u); await pop(''); if (a === 'done') { sv[k] = { ...(sv[k] || {}), date: td, snooze: '' }; await setSettings(u, { service: sv }); return editMsg(u.chat, q.message.message_id, `✅ Записал: ${SERV[k].n}, ${dm(td)}. Есть чек? Пришли, внесу в Accounting.`, []); }
    if (a === 'later') { sv[k] = { ...(sv[k] || {}), snooze: H.addDaysISO(td, 7) }; await setSettings(u, { service: sv }); return editMsg(u.chat, q.message.message_id, `⏳ Напомню про ${SERV[k].n} через неделю.`, []); } if (a === 'when') { await setState(u, { await: { sv: k, at: Date.now() } }); return say(u.chat, 'Когда менял? Напиши дату, например «5 декабря».'); } return;
  }
  const [a, id] = data.split(':'); if (!/^[0-9a-f-]{36}$/.test(id || '')) return pop(''); const c = await one('tg_cards', { id, tg_id: u.tg }); if (!c) return pop('Карточка устарела'); return act(u, c, a, q.id);
}
async function onMember(e) {
  const st = e.new_chat_member?.status; if (e.chat.type === 'private') return; const r = await one('tg_links', { tg_id: e.from.id });
  if (['member', 'administrator'].includes(st)) { if (!r) { await tg('leaveChat', { chat_id: e.chat.id }).catch(() => {}); return; } const was = await one('tg_groups', { chat_id: e.chat.id }); await upsert('tg_groups', { chat_id: e.chat.id, user_id: r.user_id, tg_id: r.tg_id, title: e.chat.title || '', active: true }); if (!was?.active) await say(r.tg_id, `👥 Я в чате «${esc(e.chat.title)}». Там я молчу: увижу rate con, предложение груза, BOL или POD, и пришлю карточку тебе сюда.`); }
  else if (['left', 'kicked'].includes(st)) await upd('tg_groups', { chat_id: e.chat.id }, { active: false });
}
async function linkCode(m) {
  const code = (String(m.text || '').match(/^\/start\s+([A-Za-z0-9_-]{16,64})$/) || [])[1]; if (!code) return null; const c = (await upd('tg_codes', { code, used_at: 'is.null', expires_at: 'gt.' + new Date().toISOString() }, { used_at: new Date().toISOString() }))[0]; if (!c) return null;
  return await upsert('tg_links', { tg_id: m.from.id, user_id: c.user_id, name: m.from.first_name || '' });
}
async function update(x) {
  if (x.update_id && !(await insIgnore('tg_updates', { update_id: x.update_id }))) return;
  if (x.my_chat_member) return onMember(x.my_chat_member); if (x.callback_query) return onCallback(x.callback_query); const m = x.message; if (!m || m.from?.is_bot) return;
  if (m.chat.type !== 'private') { if (m.migrate_to_chat_id) return upd('tg_groups', { chat_id: m.chat.id }, { chat_id: m.migrate_to_chat_id }); return onGroup(m); }
  let r = await one('tg_links', { tg_id: m.from.id }); if (!r) { r = await linkCode(m); if (!r) return; } const u = userOf(r);
  try { await onMessage(u, m); } catch (e) { console.error('message', e?.message, e?.stack?.split('\n')[1]); await say(u.chat, aiWhy(e) || '⚠️ Что-то сломалось, пока я это разбирал. Попробуй ещё раз, а если повторится, перешли это сообщение позже.'); }
}

/* ---------- set-up: webhook, commands, description ---------- */
async function setup(url) {
  const out = {}; out.me = await tg('getMe'); out.hook = await tg('setWebhook', { url, secret_token: await cfg('webhook_secret'), allowed_updates: ['message', 'callback_query', 'my_chat_member'], max_connections: 10, drop_pending_updates: false });
  await tg('setMyCommands', { commands: [['money', 'Сколько можно тратить'], ['week', 'Текущая неделя'], ['loads', 'Грузы недели'], ['detention', 'Приехал / уехал'], ['settings', 'Напоминания и настройки'], ['help', 'Что я умею']].map(([command, description]) => ({ command, description })) });
  await tg('setMyDescription', { description: 'Помощник по приложениям Gladiator: грузы из rate con, стейтменты, счета, топливо, BOL и POD, detention и напоминания. Личные траты: просто напиши «еда 25». Отвечает только владельцу.' }); await tg('setMyShortDescription', { short_description: 'Личный помощник по приложениям Gladiator' });
  try { const p = await fetch('https://ownergladiator.github.io/bot/avatar.jpg'); if (p.ok) { const fd = new FormData(); fd.append('photo', JSON.stringify({ type: 'static', photo: 'attach://f' })); fd.append('f', new Blob([await p.arrayBuffer()], { type: 'image/jpeg' }), 'f.jpg'); out.photo = await tgForm('setMyProfilePhoto', fd); } } catch (e) { out.photo = e.message; } out.info = await tg('getWebhookInfo'); return out;
}
/* does the way of a file from Telegram work: his own profile picture is downloaded and thrown away */
async function check() { const r = (await sel('tg_links', { limit: 1 }))[0], p = await tg('getUserProfilePhotos', { user_id: r.tg_id, limit: 1 }), f = p.photos?.[0]?.at(-1); if (!f) return { file: 'no photo' }; const y = await loadFile({ file_id: f.file_id, mime: 'image/jpeg' }); return { file: y.mime, bytes: y.bytes.length, stt: !!(env('GROQ_API_KEY') || env('OPENAI_API_KEY')) }; }
const J = (s, b) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
const eq = (a, b) => { if (!a || !b || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
Deno.serve(async (req) => {
  if (req.method !== 'POST') return J(200, { ok: true }); const hook = req.headers.get('x-telegram-bot-api-secret-token'), cron = req.headers.get('x-cron-secret');
  try {
    if (hook && eq(hook, await cfg('webhook_secret'))) { const x = await req.json(), dry = req.headers.get('x-dry') || '', job = als.run({ dry }, () => update(x).catch((e) => console.error('update', e?.message))); if (dry) { await job; return J(200, { ok: true }); } EdgeRuntime.waitUntil(job); return J(200, { ok: true }); }
    if (cron && eq(cron, await cfg('cron_secret'))) { const b = await req.json().catch(() => ({})), dry = req.headers.get('x-dry') || ''; if (b.op === 'setup') return J(200, await setup(env('SUPABASE_URL') + '/functions/v1/tgbot')); if (b.op === 'check') return J(200, await check());
      /* the accountant has just asked something: bring it now, not at the next tick */
      if (b.op === 'ask') { const L = /^[0-9a-f-]{36}$/.test(b.user || '') ? await sel('tg_links', { user_id: b.user }) : [], go = als.run({ dry }, async () => { let n = 0; for (const r of L) n += await asks(userOf(r)).catch((e) => { console.error('ask', e?.message); return 0; }); return n; }); if (dry) return J(200, { ok: true, sent: await go }); EdgeRuntime.waitUntil(go); return J(200, { ok: true }); }
      /* something has changed in Accounting or in the trips: MoneyGladiator gets it right away */
      if (b.op === 'money') { const go = als.run({ dry }, async () => { const o = []; for (const r of await sel('tg_links', {})) o.push(await syncMoney(userOf(r)).catch((e) => { console.error('money sync', e?.message); return { error: e?.message }; })); return o; }); if (dry || b.wait) return J(200, { ok: true, out: await go }); EdgeRuntime.waitUntil(go); return J(200, { ok: true }); }
      const job = als.run({ dry }, async () => { for (const r of await sel('tg_links', {})) await tick(userOf(r)).catch((e) => console.error('tick', e?.message)); await clean(); }); if (dry) { await job; return J(200, { ok: true }); } EdgeRuntime.waitUntil(job); return J(200, { ok: true }); }
  } catch (e) { console.error('serve', e?.message); return J(500, { error: 'failed', why: cron ? e?.message : undefined }); }
  return J(401, { error: 'no' });
});
