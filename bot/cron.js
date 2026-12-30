// @ts-nocheck
import { sel, insIgnore, del, say, esc, one, upd } from './env.js';
import { H, num, isISO, addDaysISO, daysBetween, usd, n0, dm, pl, getDraft, getWeeks, allWeeks, calcWeek, real, routeTxt, weekName, sumWeeks, wEnd, wStart } from './week.js';
import { localDT, wall, road } from './geo.js';
import { applyWaiting, frostFor, SERV, B } from './cards.js';
import { calcSide, hash, sideTz, SIDE, placeOf, dur } from './det.js';
import { serviceStatus } from './agent.js';
import { asks } from './ask.js';
import { syncMoney, nudge, mine } from './money.js';
const once = async (u, key) => !!(await insIgnore('tg_sent', { user_id: u.uid, key }));
const kb = (rows) => ({ reply_markup: { inline_keyboard: rows } });
export async function tick(u) {
  const run = async (n, f) => { try { await f(); } catch (e) { console.error('cron', n, e?.message); } };
  const { d } = await getDraft(u.uid), L = real(d), on = (k) => u.settings[k] !== false;
  await run('ask', () => asks(u));
  await run('money', () => syncMoney(u));
  await run('wait', () => applyWaiting(u));
  await run('stops', async () => {
    for (const { l, i } of L) for (const k of ['pu', 'de']) {
      const s = l.det?.[k]; if (!s) continue; const z = await sideTz(u, l, k), now = wall(localDT(z)), id = `${i}:${k}:${hash(l)}`;
      if (on('appt') && H.isDT(s.ap) && !H.isDT(s.in)) { const left = wall(s.ap) - now; if (left > 0 && left <= 2 * 36e5 && await once(u, `ap:${hash(l)}:${k}:${s.ap}`)) await say(u.chat, `⏰ Через ${dur(left)} ${SIDE[k]}: <b>${esc(placeOf(l, k))}</b> в ${s.ap.slice(11)} (местное время)${l.loadNo ? '\n№ ' + esc(l.loadNo) : ''}`, kb([[B('⏱ Приехал', 'D:in:' + id)]])); }
      if (on('det') && H.isDT(s.in) && !H.isDT(s.out)) { const c = calcSide(d, l, k, now); if (!c || c.bad || c.on > 48 * 36e5) continue; const b = kb([[B('🏁 Уехал', 'D:out:' + id), B('📝 Текст брокеру', 'D:txt:' + id)]]);
        if (c.left > 0 && c.left <= 30 * 6e4) { if (await once(u, `d30:${hash(l)}:${k}:${s.in}`)) await say(u.chat, `⏱ ${esc(placeOf(l, k))}: бесплатное время кончится через ${dur(c.left)}. Самое время предупредить брокера.`, b); }
        else if (c.left === 0 && await once(u, `d0:${hash(l)}:${k}:${s.in}`)) await say(u.chat, `💰 ${esc(placeOf(l, k))}: пошёл detention. Когда поедешь, нажми «Уехал».`, b); }
    }
  });
  /* everything below comes at a fixed hour of the place where he is */
  const t0 = localDT(u.tz).slice(0, 10), act = L.find(({ l }) => l.pickup <= t0 && l.delivery >= t0), z = act ? await sideTz(u, act.l, act.l.delivery === t0 ? 'de' : 'pu') : u.tz, now = localDT(z), td = now.slice(0, 10), h = +now.slice(11, 13), at = (a, b = a + 3) => h >= a && h < b;
  if (on('appt') && at(19, 22)) await run('tomorrow', async () => { const tm = addDaysISO(td, 1), S = []; for (const { l } of L) for (const k of ['pu', 'de']) if ((k === 'pu' ? l.pickup : l.delivery) === tm && !H.isDT(l.det?.[k]?.in)) S.push(`• ${SIDE[k]}: <b>${esc(placeOf(l, k))}</b>${l.det?.[k]?.ap ? ' в ' + l.det[k].ap.slice(11) : ''}${l.loadNo ? ', № ' + esc(l.loadNo) : ''}`); if (S.length && await once(u, 'tm:' + tm)) await say(u.chat, '🗓 <b>Завтра</b>\n' + S.join('\n')); });
  if (u.settings.money === true && at(20, 22)) await run('nudge', async () => { if (!(await mine(u)) || await one('tg_sent', { user_id: u.uid, key: 'mn:' + td, select: 'key' })) return; const t = await nudge(u, td); if (await once(u, 'mn:' + td) && t) await say(u.chat, '💵 ' + t); });
  if (on('pti') && act && at(6, 10)) await run('pti', async () => { if (await one('pti_reports', { user_id: u.uid, day: td, kind: 'pti', status: 'done', select: 'id' })) return; if (await once(u, 'pti:' + td)) await say(u.chat, '🔦 Доброе утро! PTI за сегодня ещё не сделан.', kb([[{ text: 'Открыть PTI', url: 'https://ownergladiator.github.io/pti/' }]])); });
  if (on('frost') && (at(7, 10) || at(18, 21))) await run('frost', async () => { const x = L.find(({ l }) => l.fromGeo && l.toGeo && l.delivery >= td && l.pickup <= addDaysISO(td, 1)); if (!x) return; const key = `fr:${hash(x.l)}:${td}`; if (await one('tg_sent', { user_id: u.uid, key, select: 'key' })) return; const r = await road(x.l.fromGeo, x.l.toGeo); if (r.est) return; const f = await frostFor({ ...u, tz: z }, x.l, r.line); if (f && await once(u, key)) await say(u.chat, f); });
  if (on('maint') && at(10, 13)) await run('maint', async () => { const W = allWeeks(d, await getWeeks(u.uid)), s = await serviceStatus(u, W); for (const k in s) { const v = s[k]; if (!v.last || v.miles_since < v.every * 0.9) continue; const lv = v.miles_since >= v.every ? 100 + Math.floor((v.miles_since - v.every) / 2000) : 90, sn = u.settings.service?.[k]?.snooze; if (sn && sn > td) continue; if (await once(u, `sv:${k}:${v.last}:${lv}`)) await say(u.chat, `🔧 <b>${SERV[k].n[0].toUpperCase() + SERV[k].n.slice(1)}</b>: с ${dm(v.last)} проехал около ${n0(v.miles_since)} mi, интервал ${n0(v.every)} mi.${v.miles_since >= v.every ? ' Пора менять.' : ' Скоро менять.'}`, kb([[B('✅ Поменял сегодня', `S:done:${k}`)], [B('Поменял раньше', `S:when:${k}`), B('Через неделю', `S:later:${k}`)]])); } });
  if (on('week') && isISO(d.weekTo) && td >= d.weekTo && td <= addDaysISO(d.weekTo, 2) && at(19, 23)) await run('week', async () => {
    const w = calcWeek(d); if (!(num(w.totalGross) > 0) || !(await once(u, `wk:${d.weekFrom}:${d.weekTo}`))) return; const W = await getWeeks(u.uid), av = sumWeeks(W.slice(0, 8)), me = sumWeeks([w]), T = [`🏁 <b>Неделя ${weekName(d)}</b>`, `Gross ${usd(w.totalGross)} · ${n0(w.totalMiles)} mi · ${pl(L.length, 'груз', 'груза', 'грузов')}`, `Топливо ${usd(Math.round(w.fuelCost))}`, `Чистыми <b>${usd(Math.round(w.netProfit))}</b> · $${me.net_per_mile.toFixed(2)}/mi`]; if (av.weeks > 1) { const a = av.net / av.weeks, p = a > 0 ? Math.round((w.netProfit / a - 1) * 100) : null; T.push(`Обычно ${usd(Math.round(a))} за неделю и $${av.net_per_mile.toFixed(2)}/mi${p != null ? `, сейчас ${p >= 0 ? '+' : ''}${p}%` : ''}`); }
    const miss = L.filter(({ l }) => !num(l.miles)).length; if (miss) T.push(`⚠️ Без миль: ${pl(miss, 'груз', 'груза', 'грузов')}`); if (d.fuelMode === 'log' && !d.fuelLogs.length) T.push('⚠️ Ни одного чека за топливо'); T.push('Проверь и закрой неделю в приложении.'); await say(u.chat, T.join('\n'), kb([[{ text: 'Открыть OwnerGladiator', url: 'https://ownergladiator.github.io/' }]]));
  });
  if (on('stmt') && at(10, 13)) await run('stmt', async () => {
    const W = (await getWeeks(u.uid)).filter((w) => num(w.totalGross) > 0 && isISO(wEnd(w)) && daysBetween(wEnd(w), td) >= 9 && daysBetween(wEnd(w), td) <= 45); if (!W.length) return; const S = await sel('ag_docs', { user_id: u.uid, kind: 'statement', select: 'doc_date,ps:data->>periodStart,pe:data->>periodEnd' }); const no = W.filter((w) => !S.some((s) => { const e = wEnd(w); return (isISO(s.ps) && isISO(s.pe) && s.ps < e && addDaysISO(s.pe, 1) >= e) || Math.abs(daysBetween(s.doc_date, e)) <= 2; })); if (!no.length) return;
    const key = 'st:' + no.map(wEnd).sort().join() + ':' + Math.floor(daysBetween(wEnd(no[0]), td) / 14); if (await once(u, key)) await say(u.chat, `🧾 Нет стейтментов за ${pl(no.length, 'неделю', 'недели', 'недель')}: ${no.map((w) => dm(wStart(w)) + '–' + dm(wEnd(w))).reverse().join(', ')}.\nПришли PDF сюда, я внесу и сверю с грузами.`);
  });
}
export async function clean() { const old = (n) => 'lt.' + new Date(Date.now() - n * 864e5).toISOString(); await del('tg_updates', { at: old(3) }); await del('tg_out', { at: old(1) }); await del('tg_chat', { at: old(14) }); await del('tg_sent', { at: old(120) }); await upd('tg_cards', { status: 'busy', updated_at: old(0.01) }, { status: 'open' }); }
