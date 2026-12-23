// @ts-nocheck
import { say, editMsg, tg, esc } from './env.js';
import { H, num, isISO, addDaysISO, usd, dm, getDraft, saveDraft, stateOf, real, routeTxt } from './week.js';
import { tzOf, localDT, wall } from './geo.js';
import { B, newCard, today } from './cards.js';
const SIDE = { pu: 'погрузка', de: 'выгрузка' }, AT = { pu: 'на погрузке', de: 'на выгрузке' };
export const hash = (l) => { let h = 7; for (const c of [l.pickup, l.fromText, l.toText].join('|')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36).slice(0, 6); };
export const dur = (ms) => { const m = Math.floor(ms / 6e4), h = Math.floor(m / 60); return ((h ? h + ' ч ' : '') + (m % 60 || !h ? (m % 60) + ' мин' : '')).trim(); };
const geoOf = (l, k) => (k === 'pu' ? l.fromGeo : l.toGeo), placeOf = (l, k) => String((k === 'pu' ? l.fromText : l.toText) || '').trim();
export async function sideTz(u, l, k) { return (await tzOf(geoOf(l, k))) || u.tz; }
/* where he is now or goes next: a stop he is at, else the first one not visited yet */
export function current(d, t0) {
  const S = []; for (const { l, i } of real(d)) for (const k of ['pu', 'de']) S.push({ l, i, k, s: l.det?.[k] || {} }); const live = S.find((x) => H.isDT(x.s.in) && !H.isDT(x.s.out)); if (live) return live;
  let last = -1; S.forEach((x, n) => { if (H.isDT(x.s.in)) last = n; }); const rest = S.slice(last + 1).filter((x) => { const day = x.k === 'pu' ? x.l.pickup : x.l.delivery; return !isISO(day) || day >= addDaysISO(t0, -1); }); return rest[0] || S[S.length - 1] || null;
}
export function calcSide(d, l, k, nowMs) { return H.withState(stateOf(d), () => H.detCalc(l, k, nowMs)); }
export function textFor(d, l, k, nowMs) { return H.withState(stateOf(d), () => { const was = Date.now; Date.now = () => nowMs; try { return H.detMsg(l, k); } finally { Date.now = was; } }); }
export async function view(u, d, x) {
  const { l, i, k } = x, z = await sideTz(u, l, k), now = wall(localDT(z)), s = l.det?.[k] || {}, c = calcSide(d, l, k, now), free = H.withState(stateOf(d), () => H.detFree(l)), rate = H.withState(stateOf(d), () => H.detRate(l)), id = `${i}:${k}:${hash(l)}`, L = [`⏱ <b>${SIDE[k][0].toUpperCase() + SIDE[k].slice(1)}: ${esc(placeOf(l, k) || routeTxt(l))}</b>`, esc(routeTxt(l)) + (l.loadNo ? ' · № ' + esc(l.loadNo) : '')], kb = []; const hhmm = (t) => t.slice(11), at = (ms) => new Date(ms).toISOString().slice(11, 16);
  if (s.ap) L.push('Аппойнтмент: ' + dm(s.ap) + ', ' + hhmm(s.ap));
  if (!c) { L.push(`Бесплатно ${free} ч, потом $${rate}/ч`); kb.push([B('⏱ Приехал', 'D:in:' + id)]); }
  else if (c.live) { L.push(`Приехал в ${hhmm(s.in)} (местное время)`); L.push(c.left > 0 ? `Стоишь ${dur(c.on)}, бесплатно до ${at(c.from)}` : `Стоишь ${dur(c.on)}. Detention: ${c.h} ч × $${rate} = <b>${usd(c.amt)}</b>`); kb.push([B('🏁 Уехал', 'D:out:' + id)], [B('📝 Текст брокеру', 'D:txt:' + id), B('🔄 Обновить', 'D:see:' + id)]); }
  else { L.push(`${hhmm(s.in)} – ${hhmm(s.out)}, ${dur(c.on)}`); L.push(c.h > 0 ? `Detention: ${c.h} ч × $${rate} = <b>${usd(c.amt)}</b>` : 'Уложились в бесплатное время'); if (c.amt > 0) kb.push([B(`➕ ${usd(c.amt)} в бонусы недели`, 'D:bon:' + id)]); kb.push([B('📝 Текст брокеру', 'D:txt:' + id)]); if (k === 'pu') kb.push([B('→ К выгрузке', `D:see:${i}:de:${hash(l)}`)]); }
  kb.push([B(k === 'pu' ? 'Это выгрузка' : 'Это погрузка', `D:see:${i}:${k === 'pu' ? 'de' : 'pu'}:${hash(l)}`), ...(real(d).length > 1 ? [B('Другой груз', 'D:list')] : [])]); if (H.isDT(s.in)) kb.push([B('↩️ Сбросить время', 'D:clr:' + id)]); return { text: L.join('\n'), kb };
}
export async function detMenu(u) { const { d } = await getDraft(u.uid), x = current(d, today(u)); if (!x) return say(u.chat, 'В текущей неделе пока нет грузов. Скинь rate con, и таймер появится.'); const v = await view(u, d, x); return say(u.chat, v.text, { reply_markup: { inline_keyboard: v.kb } }); }
export async function detAct(u, data, msgId, pop) {
  const p = data.split(':'), a = p[1], { d } = await getDraft(u.uid); if (a === 'list') { await pop(''); return editMsg(u.chat, msgId, 'Какой груз?', real(d).map(({ l, i }) => [B(`${dm(l.pickup)} ${routeTxt(l)}`.slice(0, 60), `D:see:${i}:pu:${hash(l)}`)])); }
  const i = +p[2], k = p[3], find = (q) => { const l = q.loads[i]; return l && hash(l) === p[4] ? l : q.loads.find((y) => hash(y) === p[4]); }, l = find(d); if (!l || !SIDE[k]) return pop('Этот груз уже изменён, открой таймер заново', true);
  const z = await sideTz(u, l, k), now = localDT(z), show = async () => { const q = (await getDraft(u.uid)).d, y = find(q); const v = await view(u, q, { l: y, i: q.loads.indexOf(y), k }); return editMsg(u.chat, msgId, v.text, v.kb); };
  if (a === 'see') { await pop(''); return show(); }
  if (a === 'in' || a === 'out' || a === 'clr') { await saveDraft(u.uid, (q) => { const y = find(q); if (!y) return false; y.det = y.det || {}; const s = (y.det[k] = y.det[k] || {}); if (a === 'in') { s.in = now; delete s.out; } else if (a === 'out') s.out = now; else { delete s.in; delete s.out; } y.det = H.detOut({ det: y.det }); return true; }); await pop({ in: 'Записал время приезда', out: 'Записал время отъезда', clr: 'Сбросил' }[a]); return show(); }
  if (a === 'txt') { await pop(''); if (!H.isDT(l.det?.[k]?.in)) return; return say(u.chat, '<pre>' + esc(textFor(d, l, k, wall(now))) + '</pre>\nНажми на текст, он скопируется.'); }
  if (a === 'bon') { const c = calcSide(d, l, k, wall(now)); await pop(''); if (!(c?.amt > 0)) return; return newCard(u, 'bonus', { name: `Detention: ${l.loadNo ? '#' + l.loadNo : routeTxt(l)} · ${SIDE[k]}`, amount: c.amt, ref: l.det[k].ref || 'det-' + hash(l) + k, det: { pickup: l.pickup, from: l.fromText, to: l.toText, k } }); }
}
export { SIDE, AT, placeOf };
