// 📊 Group stats from the messages the bot already keeps (D1 gmsg, 90 days): no new storage, nothing more about people.
//  /top10 /top15 /top20 («تاپ ۱۵»، «تاپ ۱۰ هفته») — the most active members of today / the week / the month, with a picture
//  /mystats («آمار من») — one's own messages, rank, busiest hours, streak of active days, medals
//  /busy («ساعت شلوغی») — a heat map of the group by weekday and hour (Tehran time), so admins know when to post
//  /helpers («کمک‌کننده‌ها») — who answered others most (replies), not only who wrote most
//  /compare («مقایسه هفته») — this week against last week
//  /medals («مدال‌ها») — night owl, early bird, chatterbox, helper, newcomer of the week
//  /drawactive [N] («قرعه فعال‌ها») — a draw among members with at least N messages this week (admins)
import { isAdmin } from './groupbot.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const TZ = 3.5 * 3600 // Tehran
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return { ok: false } }
}
const say = (env, chat, text, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, extra || {}))
const chartUrl = (cfg, w = 800, h = 600) => `https://quickchart.io/chart?v=4&w=${w}&h=${h}&bkg=%23101418&c=` + encodeURIComponent(JSON.stringify(cfg))

export const STATS_CMDS = ['top10', 'top15', 'top20', 'mystats', 'busy', 'helpers', 'compare', 'medals', 'drawactive']
// Persian words: «تاپ ۱۵»، «تاپ ۱۰ هفته»، «آمار من»...
export function statsWord(t) {
  t = String(t || '').trim().replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  let m = t.match(/^(?:تاپ|برترین‌?ها|برترین ها)\s*(10|15|20)?\s*(امروز|هفته|ماه)?$/)
  if (m) return ['top' + (m[1] || '10'), m[2] || '']
  if (/^آمار من$/.test(t)) return ['mystats', '']
  if (/^ساعت(?: های| ‌?های)? شلوغی$/.test(t)) return ['busy', '']
  if (/^کمک[‌ ]?کننده[‌ ]?ها$/.test(t)) return ['helpers', '']
  if (/^مقایسه(?: هفته)?$/.test(t)) return ['compare', '']
  if (/^مدال[‌ ]?ها$/.test(t)) return ['medals', '']
  m = t.match(/^قرعه(?:[‌ ]?کشی)? فعال[‌ ]?ها\s*(\d+)?$/)
  if (m) return ['drawactive', m[1] || '']
  return null
}

const periodOf = a => /امروز|today|day/i.test(a) ? ['امروز', 86400, 'today'] : /ماه|month/i.test(a) ? ['این ماه', 30 * 86400, 'month'] : ['این هفته', 7 * 86400, 'week']
const now = () => Math.floor(Date.now() / 1000)

async function rows(env, sql, ...b) {
  try { const d = env.STATS; if (!d || !d.prepare) return []; const r = await d.prepare(sql).bind(...b).all(); return r.results || [] } catch (e) { return [] }
}

export async function statsCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (!STATS_CMDS.includes(cmd)) return false
  const reply = { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }
  if (cmd === 'top10' || cmd === 'top15' || cmd === 'top20') {
    const n = +(cmd.slice(3) || 10), [pn, sec] = periodOf(arg)
    const r = await rows(env, 'SELECT uid, MAX(n) n, COUNT(*) c FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 AND uid > 0 GROUP BY uid ORDER BY c DESC LIMIT ?', +chat, now() - sec, n)
    if (!r.length) { await say(env, chat, `📊 ${pn} هنوز پیامی ثبت نشده. (ربات پیام‌هایی را می‌شمارد که از وقتی در گروه است آمده‌اند.)`, reply); return true }
    const medal = i => ['🥇', '🥈', '🥉'][i] || `${fa(i + 1)}.`
    const text = `🏆 <b>${fa(r.length)} نفر برتر ${pn}</b> — ${esc(m.chat.title || '')}\n\n` + r.map((x, i) => `${medal(i)} <a href="tg://user?id=${x.uid}">${esc(String(x.n).slice(0, 22))}</a> — ${fa(x.c)} پیام`).join('\n') + `\n\n<i>/top10 · /top15 · /top20 — با «امروز»، «هفته» یا «ماه»</i>`
    const cfg = { type: 'bar', data: { labels: r.map(x => String(x.n).slice(0, 16)).reverse(), datasets: [{ data: r.map(x => x.c).reverse(), backgroundColor: r.map((x, i) => i === 0 ? '#F5C542' : i < 3 ? '#3DD68C' : '#2AA8F2').reverse(), borderRadius: 6 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, title: { display: true, text: `Top ${r.length} — ${periodOf(arg)[2]}`, color: '#fff', font: { size: 20 } } }, scales: { x: { ticks: { color: '#ccc' }, grid: { color: '#ffffff14' } }, y: { ticks: { color: '#fff', font: { size: 14 } }, grid: { display: false } } } } }
    const p = await call(env, 'sendPhoto', Object.assign({ chat_id: chat, photo: chartUrl(cfg, 800, Math.max(360, 60 + r.length * 34)), caption: text.slice(0, 1024), parse_mode: 'HTML' }, reply))
    if (!p || !p.ok) await say(env, chat, text, reply) // the picture service did not answer: the list alone
    return true
  }
  if (cmd === 'mystats') {
    const t7 = now() - 7 * 86400, t30 = now() - 30 * 86400
    const mine = await rows(env, 'SELECT at, rn FROM gmsg WHERE chat = ? AND uid = ? AND at > ? AND bot = 0', +chat, u.id, t30)
    if (!mine.length) { await say(env, chat, '📈 در ۳۰ روز گذشته پیامی از تو ثبت نشده.', reply); return true }
    const all = await rows(env, 'SELECT uid, COUNT(*) c FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 AND uid > 0 GROUP BY uid ORDER BY c DESC', +chat, t7)
    const rank = all.findIndex(x => x.uid === u.id) + 1, week = mine.filter(x => x.at > t7).length, replies = mine.filter(x => x.rn).length
    const hours = new Array(24).fill(0); mine.forEach(x => hours[Math.floor(((x.at + TZ) % 86400) / 3600)]++)
    const peak = hours.indexOf(Math.max(...hours))
    const days = new Set(mine.map(x => Math.floor((x.at + TZ) / 86400))); let streak = 0; for (let d = Math.floor((now() + TZ) / 86400); days.has(d); d--) streak++
    const meds = medalsOf(mine)
    await say(env, chat, `📈 <b>آمار ${esc(u.first_name || 'تو')}</b>\n\n✉️ این هفته: ${fa(week)} پیام${rank ? ` · رتبه ${fa(rank)} از ${fa(all.length)}` : ''}\n📅 ۳۰ روز: ${fa(mine.length)} پیام در ${fa(days.size)} روز\n↩️ جواب به بقیه: ${fa(replies)}\n🕐 فعال‌ترین ساعت: ${fa(peak)} تا ${fa((peak + 1) % 24)}\n🔥 روزهای پشت سر هم: ${fa(streak)}` + (meds.length ? `\n🎖 ${meds.join(' · ')}` : ''), reply)
    return true
  }
  if (cmd === 'busy') {
    const r = await rows(env, 'SELECT at FROM gmsg WHERE chat = ? AND at > ? AND bot = 0', +chat, now() - 28 * 86400)
    if (r.length < 30) { await say(env, chat, '🔥 هنوز پیام کافی برای نقشه‌ی شلوغی نیست (۴ هفته‌ی اخیر).', reply); return true }
    const grid = Array.from({ length: 7 }, () => new Array(24).fill(0))
    r.forEach(x => { const t = x.at + TZ, wd = (Math.floor(t / 86400) + 5) % 7, h = Math.floor((t % 86400) / 3600); grid[wd][h]++ }) // 0 = Saturday
    const DAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
    const hourTot = new Array(24).fill(0); grid.forEach(d => d.forEach((c, h) => hourTot[h] += c))
    const best = hourTot.map((c, h) => [c, h]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1])
    const dayTot = grid.map(d => d.reduce((a, b) => a + b, 0)), bd = dayTot.indexOf(Math.max(...dayTot))
    const cfg = { type: 'bar', data: { labels: hourTot.map((c, h) => String(h)), datasets: [{ data: hourTot, backgroundColor: hourTot.map(c => c >= hourTot[best[2]] ? '#F59E0B' : '#2AA8F2'), borderRadius: 4 }] },
      options: { plugins: { legend: { display: false }, title: { display: true, text: 'Messages by hour (Tehran), last 4 weeks', color: '#fff', font: { size: 18 } } }, scales: { x: { ticks: { color: '#ccc' }, grid: { display: false } }, y: { ticks: { color: '#ccc' }, grid: { color: '#ffffff14' } } } } }
    const cap = `🔥 <b>ساعت‌های شلوغی گروه</b> (۴ هفته‌ی اخیر)\n\n⏰ شلوغ‌ترین ساعت‌ها: ${best.map(h => fa(h) + ':۰۰').join('، ')}\n📅 شلوغ‌ترین روز: ${DAYS[bd]}\n\nبرای دیده شدن پست، همین ساعت‌ها بگذار.`
    const p = await call(env, 'sendPhoto', Object.assign({ chat_id: chat, photo: chartUrl(cfg, 900, 450), caption: cap, parse_mode: 'HTML' }, reply))
    if (!p || !p.ok) await say(env, chat, cap, reply)
    return true
  }
  if (cmd === 'helpers') {
    const r = await rows(env, "SELECT uid, MAX(n) n, COUNT(*) c FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 AND uid > 0 AND rn != '' AND rn != n GROUP BY uid ORDER BY c DESC LIMIT 10", +chat, now() - 7 * 86400)
    await say(env, chat, r.length ? '🤝 <b>کمک‌کننده‌های این هفته</b> (بیشترین جواب به بقیه)\n\n' + r.map((x, i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${esc(String(x.n).slice(0, 22))} — ${fa(x.c)} جواب`).join('\n') : '🤝 این هفته هنوز جوابی ثبت نشده.', reply)
    return true
  }
  if (cmd === 'compare') {
    const w1 = now() - 7 * 86400, w2 = now() - 14 * 86400
    const a = await rows(env, 'SELECT COUNT(*) c, COUNT(DISTINCT uid) p FROM gmsg WHERE chat = ? AND at > ? AND bot = 0', +chat, w1)
    const b = await rows(env, 'SELECT COUNT(*) c, COUNT(DISTINCT uid) p FROM gmsg WHERE chat = ? AND at > ? AND at <= ? AND bot = 0', +chat, w2, w1)
    const j = await rows(env, 'SELECT SUM(j) j, SUM(l) l FROM gstat WHERE chat = ? AND day >= ?', +chat, new Date((now() - 7 * 86400) * 1000).toISOString().slice(0, 10))
    const c1 = (a[0] || {}).c || 0, c2 = (b[0] || {}).c || 0, pct = c2 ? Math.round((c1 - c2) / c2 * 100) : 0
    const arrow = pct > 0 ? '📈' : pct < 0 ? '📉' : '➖'
    await say(env, chat, `🧮 <b>این هفته در برابر هفته‌ی قبل</b>\n\n${arrow} پیام‌ها: ${fa(c1)} (${c2 ? (pct > 0 ? '+' : '') + fa(pct) + '٪' : 'هفته‌ی قبل داده نبود'})\n👥 کسانی که حرف زدند: ${fa((a[0] || {}).p || 0)} (قبل: ${fa((b[0] || {}).p || 0)})` + (j[0] && (j[0].j || j[0].l) ? `\n➕ آمدند: ${fa(j[0].j || 0)} · ➖ رفتند: ${fa(j[0].l || 0)}` : ''), reply)
    return true
  }
  if (cmd === 'medals') {
    const r = await rows(env, 'SELECT uid, n, at, rn FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 AND uid > 0', +chat, now() - 7 * 86400)
    if (r.length < 20) { await say(env, chat, '🎖 این هفته هنوز پیام کافی برای مدال‌ها نیست.', reply); return true }
    const by = {}; r.forEach(x => { (by[x.uid] = by[x.uid] || { n: x.n, list: [] }).list.push(x) })
    const pick = f => Object.entries(by).map(([id, v]) => [id, v.n, f(v.list)]).filter(x => x[2] > 0).sort((a, b) => b[2] - a[2])[0]
    const hr = x => Math.floor(((x.at + TZ) % 86400) / 3600)
    const M = [['🦉 جغد شب (۰ تا ۵ صبح)', pick(l => l.filter(x => hr(x) < 5).length)], ['🌅 سحرخیز (۵ تا ۸ صبح)', pick(l => l.filter(x => hr(x) >= 5 && hr(x) < 8).length)], ['🗣 پرحرف‌ترین', pick(l => l.length)], ['🤝 کمک‌کننده', pick(l => l.filter(x => x.rn).length)]]
    await say(env, chat, '🎖 <b>مدال‌های این هفته</b>\n\n' + M.filter(x => x[1]).map(([t, x]) => `${t}: <a href="tg://user?id=${x[0]}">${esc(String(x[1]).slice(0, 22))}</a> (${fa(x[2])})`).join('\n'), reply)
    return true
  }
  if (cmd === 'drawactive') {
    if (!(await isAdmin(env, chat, u.id))) { await say(env, chat, 'قرعه‌کشی مال ادمین‌هاست 🙂', reply); return true }
    const min = Math.max(1, Math.min(500, parseInt(String(arg).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10) || 5))
    const r = await rows(env, 'SELECT uid, MAX(n) n, COUNT(*) c FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 AND uid > 0 GROUP BY uid HAVING c >= ?', +chat, now() - 7 * 86400, min)
    const ok = []; for (const x of r) if (!(await isAdmin(env, chat, x.uid))) ok.push(x)
    if (!ok.length) { await say(env, chat, `🎲 کسی این هفته ${fa(min)} پیام نداده.`, reply); return true }
    const w = ok[crypto.getRandomValues(new Uint32Array(1))[0] % ok.length]
    await say(env, chat, `🎲 <b>قرعه بین فعال‌ها</b> (حداقل ${fa(min)} پیام این هفته، ${fa(ok.length)} نفر)\n\n🎉 برنده: <a href="tg://user?id=${w.uid}">${esc(String(w.n).slice(0, 22))}</a>`, reply)
    return true
  }
  return false
}

function medalsOf(list) {
  const hr = x => Math.floor(((x.at + TZ) % 86400) / 3600), n = list.length || 1, out = []
  if (list.filter(x => hr(x) < 5).length / n > 0.3) out.push('🦉 جغد شب')
  if (list.filter(x => hr(x) >= 5 && hr(x) < 8).length / n > 0.2) out.push('🌅 سحرخیز')
  if (list.filter(x => x.rn).length / n > 0.4) out.push('🤝 کمک‌کننده')
  if (list.length >= 300) out.push('🗣 پرحرف')
  return out
}
