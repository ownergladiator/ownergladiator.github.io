// @ts-nocheck
/* Questions of the accountant (Accounting Gladiator, table ag_share_notes). He asks on his page next to a receipt; the edge function ag-share wakes the
   bot at once, the five-minute tick is the safety net. An answer is only what is sent as a reply to the question itself, so an ordinary message
   never reaches the accountant. A photo or a PDF sent as a reply is attached to that very document. */
import { sel, one, ins, insIgnore, upd, del, say, editMsg, esc, putFile, rmFile, newPath, tg } from './env.js';
import { dm } from './week.js';
import { B } from './cards.js';
import { loadFile } from './files.js';
const APP = 'https://ownergladiator.github.io/accounting/', MAX = 1000;
const kb = (rows) => ({ reply_markup: { inline_keyboard: rows } });
const cash = (n) => '$' + (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const docOf = (u, id) => (id ? one('ag_docs', { id, user_id: u.uid }) : null);
const docLine = (o) => [o.kind === 'statement' ? 'Стейтмент ' + (o.ref || '') : o.title || 'Расход', cash(o.amount), dm(o.doc_date)].join(' · ');
const noFile = (o) => (o.kind === 'statement' ? 'Файла к этому стейтменту нет.' : 'Чека к этой записи нет.');

/* bring what has not been brought yet */
export async function asks(u) {
  if (u.settings.ask === false) return 0; let k = 0;
  const N = await sel('ag_share_notes', { user_id: u.uid, created_at: 'gte.' + new Date(Date.now() - 2 * 864e5).toISOString(), order: 'id.asc', limit: 200 });
  for (const n of N) {
    if (n.author !== 'acc' || n.done || !n.share_id || N.some((x) => x.thread === n.thread && x.author === 'owner' && x.id > n.id)) continue;      /* closed, or already answered in the app */
    const key = 'ask:' + n.id; if (!(await insIgnore('tg_sent', { user_id: u.uid, key }))) continue;
    try {
      const o = await docOf(u, n.doc_id), T = [`❓ <b>Вопрос бухгалтера</b>${n.who ? ' · ' + esc(n.who) : ''}`, o ? '📄 ' + esc(docLine(o)) : n.about ? '📄 ' + esc(n.about) : '📄 Обо всём отчёте', '', esc(n.body)];
      if (o && !o.file_path) T.push('', `${noFile(o)} Ответь на это сообщение фото или PDF, и я прикреплю.`);
      const c = await ins('tg_cards', { user_id: u.uid, tg_id: u.tg, kind: 'ask', data: { note: n.id } }), m = await say(u.chat, T.join('\n'), kb([[B('✍️ Ответить', 'A:re:' + c.id), { text: 'Открыть в приложении', url: APP }]]));
      await upd('tg_cards', { id: c.id }, { msg_id: m.message_id }); k++;
    } catch (e) { await del('tg_sent', { user_id: u.uid, key }).catch(() => {}); throw e; }      /* not delivered: the next tick tries again */
  }
  return k;
}
/* is this message a reply to a question (or to "write the answer")? */
export async function askOf(u, m) { const id = m.reply_to_message?.message_id; return id ? await one('tg_cards', { tg_id: u.tg, kind: 'ask', or: `(msg_id.eq.${+id},data->>pid.eq.${+id})` }) : null; }
/* the question itself, if it can still be answered */
async function open(u, c) {
  const n = await one('ag_share_notes', { id: c.data.note, user_id: u.uid }); if (!n) { await say(u.chat, 'Этого вопроса уже нет.'); return null; }
  const s = n.share_id ? await one('ag_shares', { id: n.share_id, user_id: u.uid }) : null; if (!s || (s.expires_at && new Date(s.expires_at) < new Date())) { await say(u.chat, 'Ссылка бухгалтера уже не работает, ответ до него не дойдёт. Создай новую в приложении.', kb([[{ text: 'Открыть приложение', url: APP }]])); return null; }
  return { n, s };
}
export async function answer(u, c, text) {
  const t = String(text || '').trim(); if (!t) return; if (t.length > MAX) return say(u.chat, `Слишком длинно: помещается до ${MAX} знаков, а здесь ${t.length}. Сократи и ответь ещё раз.`);
  const x = await open(u, c); if (!x) return; const { n } = x;
  const a = await ins('ag_share_notes', { user_id: u.uid, share_id: n.share_id, who: n.who, doc_id: n.doc_id, thread: n.thread, about: n.about, author: 'owner', body: t });
  await say(u.chat, `✅ Отправлено бухгалтеру:\n«${esc(t)}»\n\nОн увидит ответ, когда откроет свою ссылку.`, kb([[B('↩️ Убрать ответ', 'A:un:' + a.id), { text: 'Скопировать ссылку', copy_text: { text: `${APP}r/#${n.share_id}` } }]]));
}
/* a photo or a PDF as a reply: the missing receipt */
export async function attach(u, c, files, text) {
  const x = await open(u, c); if (!x) return; const o = await docOf(u, x.n.doc_id);
  if (!o) return say(u.chat, 'Этот вопрос не про конкретный чек, прикрепить файл не к чему. Ответь текстом, а файл пришли отдельным сообщением, я внесу его как обычно.');
  if (o.file_path) return say(u.chat, `К записи «${esc(docLine(o))}» файл уже приложен. Заменить его можно в приложении.`, kb([[{ text: 'Открыть приложение', url: APP }]]));
  if (files.length > 1) return say(u.chat, 'К записи прикрепляется один файл. Пришли одно фото или один PDF.');
  const f = await loadFile(files[0]); if (!f || !/^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/.test(f.mime)) return say(u.chat, 'Такой файл не подойдёт. Пришли фото или PDF.');
  if (f.bytes.length > 15 * 1048576) return say(u.chat, 'Файл больше 15 МБ, в Accounting он не поместится. Пришли поменьше.');
  const p = newPath(u.uid, f.name, f.mime); await putFile('ag-docs', p, f.bytes, f.mime); let r = [];
  try { r = await upd('ag_docs', { id: o.id, user_id: u.uid, file_path: 'is.null' }, { file_path: p, file_name: f.name.slice(0, 180), updated_at: new Date().toISOString() }); } finally { if (!r.length) await rmFile('ag-docs', p); }
  if (!r.length) return say(u.chat, 'К этой записи файл только что приложили в приложении, второй не добавил.');
  await say(u.chat, `📎 Прикрепил к записи «${esc(docLine(o))}».${o.kind === 'statement' && x.s.opts?.stm === false ? '' : ' Бухгалтер уже видит файл по своей ссылке.'}`, text ? {} : kb([[B('Ответить «Чек приложен»', 'A:ok:' + c.id)]]));
  if (text) return answer(u, c, text);
}
/* buttons: A:re:<card> write an answer, A:ok:<card> the receipt is there, A:un:<note> take the answer back */
export async function askAct(u, data, msg, pop) {
  const [, a, id] = data.split(':');
  if (a === 'un') { if (!/^\d{1,15}$/.test(id)) return pop(''); const r = await del('ag_share_notes', { id, user_id: u.uid, author: 'owner' }); await pop(r.length ? 'Убрал' : 'Уже убрано'); return editMsg(u.chat, msg, r.length ? `↩️ Ответ убран, бухгалтер его больше не видит:\n«${esc(r[0].body)}»` : '↩️ Этот ответ уже убран.', []); }
  if (!/^[0-9a-f-]{36}$/.test(id || '')) return pop(''); const c = await one('tg_cards', { id, tg_id: u.tg, kind: 'ask' }); if (!c) return pop('Вопрос устарел'); await pop('');
  if (a === 'ok') { const x = await open(u, c); if (!x) return; await tg('editMessageReplyMarkup', { chat_id: u.chat, message_id: msg, reply_markup: { inline_keyboard: [] } }).catch(() => {}); return answer(u, c, x.s.opts?.lang === 'ru' ? 'Чек приложен.' : 'The receipt is attached.'); }
  if (a === 're') { const x = await open(u, c); if (!x) return; const m = await say(u.chat, `Напиши ответ на вопрос:\n«${esc(x.n.body.length > 200 ? x.n.body.slice(0, 199) + '…' : x.n.body)}»`, { reply_markup: { force_reply: true, input_field_placeholder: 'Ответ бухгалтеру' } }); await upd('tg_cards', { id: c.id }, { data: { ...c.data, pid: m.message_id } }); }
}
