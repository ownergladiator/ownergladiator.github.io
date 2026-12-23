// @ts-nocheck
import { AsyncLocalStorage } from 'node:async_hooks';
export const als = new AsyncLocalStorage();
export const ctx = () => als.getStore() || {};
export const env = (k) => (Deno.env.get(k) ?? '').trim();
export const URL_ = env('SUPABASE_URL');
export function serviceKey() {
  const k = env('SUPABASE_SERVICE_ROLE_KEY'); if (k) return k;
  try { const o = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); return o.default ?? Object.values(o)[0] ?? ''; } catch { return ''; }
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/* ---------- database (service role) ---------- */
async function rest(method, path, body, prefer) {
  const k = serviceKey();
  const h = { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' }; if (prefer) h.Prefer = prefer;
  const r = await fetch(`${URL_}/rest/v1/${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) { const e = new Error(`db ${method} ${path.split('?')[0]} ${r.status} ${t.slice(0, 300)}`); e.code = (t.match(/"code":"(\w+)"/) || [])[1] || ''; throw e; }
  return t ? JSON.parse(t) : null;
}
export const q = (o) => Object.entries(o).map(([k, v]) => `${k}=${/^(order|limit|select|or|offset)$/.test(k) ? encodeURIComponent(v) : /^(eq|gt|gte|lt|lte|neq|in|is|like|ilike)\./.test(String(v)) ? encodeURIComponent(v) : 'eq.' + encodeURIComponent(v)}`).join('&');
export const sel = (t, o = {}) => rest('GET', `${t}?${q(o)}`);
export const one = async (t, o = {}) => (await sel(t, { ...o, limit: 1 }))[0] || null;
export const ins = async (t, row) => (await rest('POST', t, row, 'return=representation'))[0];
export const insIgnore = async (t, row) => (await rest('POST', t, row, 'return=representation,resolution=ignore-duplicates'))[0] || null;
export const upsert = async (t, row) => (await rest('POST', t, row, 'return=representation,resolution=merge-duplicates'))[0];
export const upd = (t, o, patch) => rest('PATCH', `${t}?${q(o)}`, patch, 'return=representation');
export const del = (t, o) => rest('DELETE', `${t}?${q(o)}`, undefined, 'return=representation');
export const rpc = (fn, args) => rest('POST', `rpc/${fn}`, args);
let CFG = null;
/* one shared request: messages that come together right after a cold start all wait for the same answer */
export async function cfg(k) { CFG = CFG || sel('tg_config', { select: 'key,val' }).then((L) => Object.fromEntries(L.map((r) => [r.key, r.val]))).catch((e) => { CFG = null; throw e; }); return (await CFG)[k] || ''; }

/* ---------- storage ---------- */
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');
export async function putFile(bucket, path, bytes, mime) {
  const k = serviceKey();
  const r = await fetch(`${URL_}/storage/v1/object/${bucket}/${encPath(path)}`, { method: 'POST', headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': mime || 'application/octet-stream' }, body: bytes });
  if (!r.ok) throw new Error('storage ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
export async function getStored(bucket, path) {
  const k = serviceKey();
  const r = await fetch(`${URL_}/storage/v1/object/${bucket}/${encPath(path)}`, { headers: { apikey: k, Authorization: `Bearer ${k}` } });
  if (!r.ok) throw new Error('storage get ' + r.status); return new Uint8Array(await r.arrayBuffer());
}
export async function rmFile(bucket, path) {
  const k = serviceKey();
  await fetch(`${URL_}/storage/v1/object/${bucket}/${encPath(path)}`, { method: 'DELETE', headers: { apikey: k, Authorization: `Bearer ${k}` } }).catch(() => {});
}
export function newPath(uid, name, mime) {
  const ext = ((String(name || '').match(/\.([A-Za-z0-9]{1,5})$/) || [])[1] || (/pdf/.test(mime) ? 'pdf' : /png/.test(mime) ? 'png' : 'jpg')).toLowerCase();
  return `${uid}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
}
export function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
export function unb64(s) { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }

/* ---------- Telegram ---------- */
const TOKEN = () => env('TELEGRAM_BOT_TOKEN');
export async function tg(method, payload = {}) {
  if (ctx().dry) { const r = await ins('tg_out', { run: ctx().dry, method, payload }); return { message_id: 900000 + r.id, id: 1, username: 'dry' }; }
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => null);
    if (j?.ok) return j.result;
    const d = String(j?.description || r.status);
    if (r.status === 429) { await sleep(Math.min(20, (j?.parameters?.retry_after || 1)) * 1000 + 200); continue; }
    if (/message is not modified/i.test(d)) return null;
    if (/can't parse entities/i.test(d) && payload.parse_mode) { payload = { ...payload, text: payload.text?.replace(/<[^>]+>/g, ''), parse_mode: undefined }; continue; }
    const e = new Error(`tg ${method}: ${d}`); e.tg = d; throw e;
  }
  throw new Error(`tg ${method}: retries`);
}
export async function tgForm(method, form) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, { method: 'POST', body: form });
  const j = await r.json().catch(() => null); if (!j?.ok) throw new Error(`tg ${method}: ${j?.description || r.status}`); return j.result;
}
const cut = (s) => (s.length > 4000 ? s.slice(0, 3990) + '…' : s);
export const say = (chat, text, extra = {}) => tg('sendMessage', { chat_id: chat, text: cut(text), parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...extra });
export async function editMsg(chat, id, text, kb) {
  try { return await tg('editMessageText', { chat_id: chat, message_id: id, text: cut(text), parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: kb || [] } }); }
  catch (e) { if (/message to edit not found|can't be edited/i.test(e.tg || '')) return await say(chat, text, kb?.length ? { reply_markup: { inline_keyboard: kb } } : {}); throw e; }
}
export const typing = (chat, a = 'typing') => tg('sendChatAction', { chat_id: chat, action: a }).catch(() => {});
export async function tgFile(file) {
  if (file._b64 && ctx().dry) return unb64(file._b64);
  if (ctx().dry && String(file.file_id).startsWith('st:')) { const [b, ...p] = file.file_id.slice(3).split('/'); return await getStored(b, p.join('/')); }
  const f = await tg('getFile', { file_id: file.file_id });
  const r = await fetch(`https://api.telegram.org/file/bot${TOKEN()}/${f.file_path}`); if (!r.ok) throw new Error('tg file ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}

/* ---------- Claude ---------- */
export const M_READ = env('TG_READ_MODEL') || 'claude-haiku-5-5', M_CHAT = env('TG_CHAT_MODEL') || 'claude-haiku-5-5';
export async function claude(body, ms = 70000) {
  const KEY = env('ANTHROPIC_API_KEY'); if (!KEY) throw new Error('no_key');
  for (let i = 0; ; i++) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: c.signal, headers: { 'x-api-key': KEY, 'anthropic-version': '2026-10-21', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => null);
      if (r.ok) return j;
      const m = String(j?.error?.message || '');
      console.error('anthropic', r.status, j?.error?.type, m.slice(0, 400));
      if ((r.status === 429 || r.status >= 500) && i < 2) { await sleep(1500 * (i + 1)); continue; }
      const e = new Error('ai ' + r.status); e.ai = /credit balance|billing/i.test(m) ? 'no_money' : r.status === 401 || r.status === 403 ? 'bad_key' : 'ai'; throw e;
    } finally { clearTimeout(t); }
  }
}
export async function aiTake(uid, kind, lim) {
  const n = await rpc('og_ai_take', { p_user: uid, p_kind: kind, p_limit: lim, p_total: 1000 }); if (n < 0) { const e = new Error('limit'); e.ai = 'limit'; throw e; }
}
export const aiWhy = (e) => ({ no_money: 'На счёте Anthropic кончились деньги, ИИ не отвечает. Пополни баланс в консоли Anthropic.', bad_key: 'Ключ Anthropic не подходит, ИИ не отвечает.', limit: 'На сегодня лимит чтений ИИ исчерпан, завтра снова заработает.' }[e?.ai] || '');
