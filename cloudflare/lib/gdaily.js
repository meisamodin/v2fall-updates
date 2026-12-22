// 🗓 Everyday group tools (round 31l–31n):
//  /santa («بابانوئل مخفی»)      — sign up with a button; an admin draws; each person gets their giftee in private
//  /nowruz («چقدر تا نوروز»)      — the countdown to the new Persian year (the exact moment of the equinox)
//  /steps 8000 («قدم ۸۰۰۰»)       — a step challenge: today's steps, the week's table
//  /stock («انبار»)               — simple stock for sellers: /stock add کفش 10 · /stock sell کفش 2 · low-stock warning
//  /when («کی وقت داریم؟»)        — everyone ticks the hours that suit them; the best time is shown
//  /twotruths a | b | c          — two truths and a lie: the group votes, the author reveals
//  /attend («حضور و غیاب»)        — «in» and «out» buttons, a report for admins
//  «خوابیدم» · «بیدار شدم»       — a personal sleep log with the week's average
import { rlOver } from './rl.js'
import { isAdmin } from './groupbot.js'
import { link } from './ghelp.js'
import { addPts } from './games.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,](?=\d{3})/g, '')
const B = (text, data) => ({ text, callback_data: data })
const day = t => Math.floor((t + 12600) / 86400)
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const edit = (env, msg, text, rows) => call(env, 'editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: rows || [] } })
const nm = u => String((u && (u.first_name || u.username)) || '').slice(0, 24)

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS dl_kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS dl_steps (chat INTEGER, uid INTEGER, n TEXT, d INTEGER, steps INTEGER, PRIMARY KEY (chat, uid, d))'),
      d.prepare('CREATE TABLE IF NOT EXISTS dl_stock (chat INTEGER, item TEXT, qty INTEGER, low INTEGER DEFAULT 2, PRIMARY KEY (chat, item))'),
      d.prepare('CREATE TABLE IF NOT EXISTS dl_att (chat INTEGER, uid INTEGER, n TEXT, k TEXT, at INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS dl_att_c ON dl_att (chat, at)'),
      d.prepare('CREATE TABLE IF NOT EXISTS dl_sleep (uid INTEGER, a INTEGER, b INTEGER)')])
    READY = true
  }
  return d
}
const kget = async (d, k) => { const r = await d.prepare('SELECT v FROM dl_kv WHERE k = ?').bind(k).first(); try { return r ? JSON.parse(r.v) : null } catch (e) { return null } }
const kput = (d, k, v) => d.prepare('INSERT OR REPLACE INTO dl_kv (k, v, at) VALUES (?, ?, ?)').bind(k, JSON.stringify(v), now()).run()

export const DAILY_CMDS = ['santa', 'nowruz', 'steps', 'stock', 'when', 'twotruths', 'attend']
export function dailyWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  if (/^(بابا ?نوئل مخفی|سکرت سانتا|secret santa)$/i.test(t)) return ['santa', '']
  if (/^(چقدر|چند روز) (تا|مونده تا|مانده تا) (نوروز|عید|سال تحویل)[؟?]*$|^(سال تحویل|تحویل سال) (کیه|کی هست|چه ساعتیه)[؟?]*$/.test(t)) return ['nowruz', '']
  const st = /^(?:قدم|قدمام|قدم‌هام|امروز) ([\d۰-۹,٬]{3,6})(?: قدم(?: رفتم| زدم)?)?$/.exec(t); if (st) return ['steps', st[1]]
  if (/^(انبار|موجودی انبار)$/.test(t)) return ['stock', '']
  if (/^کی (همه )?وقت (داریم|دارید)[؟?]*$/.test(t)) return ['when', '']
  if (/^حضور (و )?غیاب$/.test(t)) return ['attend', '']
  if (/^(خوابیدم|شب بخیر می ?خوابم|رفتم بخوابم)$/.test(t)) return ['sleep', 'a']
  if (/^(بیدار شدم|صبح بخیر بیدار شدم)$/.test(t)) return ['sleep', 'b']
  return null
}

// the March equinox (Nowruz moment) in Tehran time: a simple fit good to a few minutes for 2020–2050
const EQX = { 2027: Date.UTC(2027, 2, 20, 20, 24), 2028: Date.UTC(2028, 2, 20, 2, 17), 2029: Date.UTC(2029, 2, 20, 8, 1), 2030: Date.UTC(2030, 2, 20, 13, 51), 2031: Date.UTC(2031, 2, 20, 19, 40) }
function nowruzAt(y) { if (EQX[y]) return EQX[y]; const base = Date.UTC(2000, 2, 20, 7, 35), yr = 365.24219 * 864e5; let t = base + (y - 2000) * yr; return t }
export async function dailyCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  const d = await db(env); if (!d) return false
  const grp = async () => { if (priv) { await say(env, m, 'این برای گروه‌هاست.'); return true } return false }
  if (cmd === 'nowruz') {
    let y = new Date().getUTCFullYear(), t = nowruzAt(y); if (t < Date.now()) t = nowruzAt(++y)
    const left = t - Date.now(), dd = Math.floor(left / 864e5), hh = Math.floor(left % 864e5 / 36e5), mm = Math.floor(left % 36e5 / 6e4)
    const tt = new Date(t + 12600000), hm = tt.toISOString().slice(11, 16).replace(/\d/g, z => '۰۱۲۳۴۵۶۷۸۹'[z])
    await say(env, m, `🌸 <b>تا نوروز ${fa(y - 621).replace(/٬/g, '')}</b>\n\n⏳ ${fa(dd)} روز، ${fa(hh)} ساعت و ${fa(mm)} دقیقه\n🕰 لحظه‌ی تحویل سال حدود ساعت ${hm} به وقت تهران (${tt.toISOString().slice(0, 10)})\n\n<i>ساعت دقیق را تقویم رسمی اعلام می‌کند؛ این محاسبه چند دقیقه خطا دارد.</i>`)
    return true
  }
  if (cmd === 'santa') {
    if (await grp()) return true
    const k = 'santa:' + chat, s = await kget(d, k)
    if (/^(draw|قرعه)$/.test(arg)) {
      if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ قرعه با ادمین‌هاست.'); return true }
      if (!s || s.p.length < 3) { await say(env, m, '🎅 دست‌کم ۳ نفر باید ثبت‌نام کنند.'); return true }
      const order = shuffle(s.p.slice()), fail = []
      for (let i = 0; i < order.length; i++) { const g = order[(i + 1) % order.length]; const r = await call(env, 'sendMessage', { chat_id: order[i][0], parse_mode: 'HTML', text: `🎅 <b>بابانوئل مخفی «${esc(m.chat.title || '')}»</b>\nتو بابانوئل مخفی ${link({ id: g[0], first_name: g[1] })} هستی! 🎁\nبه کسی نگو 🤫` }); if (!r || !r.ok) fail.push(order[i][1]) }
      await d.prepare('DELETE FROM dl_kv WHERE k = ?').bind(k).run()
      await say(env, m, `🎅 قرعه کشیده شد! ${fa(order.length)} نفر اسم کسی را که باید برایش هدیه بگیرند در پیوی ربات گرفتند.` + (fail.length ? `\n⚠️ به این‌ها نرسید (ربات را استارت نکرده‌اند): ${fail.map(esc).join('، ')}` : ''))
      return true
    }
    const ppl = (s && s.p) || []
    await say(env, m, `🎅 <b>بابانوئل مخفی</b>\nهر کس می‌خواهد شرکت کند «من هستم» را بزند (ربات را هم در پیوی استارت کنید). ادمین با <code>/santa draw</code> قرعه می‌کشد و هر نفر در پیوی می‌فهمد برای چه کسی هدیه بگیرد.\n\nشرکت‌کننده‌ها (${fa(ppl.length)}): ${ppl.map(p => esc(p[1])).join('، ') || '—'}`, [[B('🙋 من هستم', 'dy:sj'), B('🚪 انصراف', 'dy:sl')]])
    return true
  }
  if (cmd === 'steps') {
    if (await grp()) return true
    const n = parseInt(en(arg), 10), today = day(now())
    if (n > 0 && n < 100000) await d.prepare('INSERT OR REPLACE INTO dl_steps (chat, uid, n, d, steps) VALUES (?, ?, ?, ?, ?)').bind(chat, u.id, nm(u), today, n).run()
    const rows = (await d.prepare('SELECT uid, MAX(n) AS n, SUM(steps) AS s, COUNT(*) AS k FROM dl_steps WHERE chat = ? AND d > ? GROUP BY uid ORDER BY s DESC LIMIT 15').bind(chat, today - 7).all()).results || []
    await say(env, m, (n > 0 ? `👟 ثبت شد: امروز ${fa(n)} قدم${n >= 10000 ? ' — عالی! 🔥' : ''}\n\n` : '') + '🏆 <b>جدول قدم‌های این هفته</b>\n' + (rows.length ? rows.map((x, i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${esc(x.n)} — ${fa(x.s)} (${fa(x.k)} روز)`).join('\n') : '—') + '\n\nثبت: «قدم ۸۰۰۰» یا <code>/steps 8000</code>')
    return true
  }
  if (cmd === 'stock') {
    const mm = /^(add|اضافه|sell|فروش|set|low|del|حذف)\s+(.+?)\s+([\d۰-۹]+)?\s*$/.exec(arg + ' ')
    if (mm && !priv && !(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ تغییر انبار با ادمین‌هاست.'); return true }
    if (mm) {
      const op = mm[1], item = mm[2].trim().slice(0, 40), q = parseInt(en(mm[3] || '1'), 10) || 1
      if (/add|اضافه/.test(op)) await d.prepare('INSERT INTO dl_stock (chat, item, qty) VALUES (?, ?, ?) ON CONFLICT(chat, item) DO UPDATE SET qty = qty + excluded.qty').bind(chat, item, q).run()
      else if (/set/.test(op)) await d.prepare('INSERT OR REPLACE INTO dl_stock (chat, item, qty, low) VALUES (?, ?, ?, COALESCE((SELECT low FROM dl_stock WHERE chat = ? AND item = ?), 2))').bind(chat, item, q, chat, item).run()
      else if (/low/.test(op)) await d.prepare('UPDATE dl_stock SET low = ? WHERE chat = ? AND item = ?').bind(q, chat, item).run()
      else if (/del|حذف/.test(op)) await d.prepare('DELETE FROM dl_stock WHERE chat = ? AND item = ?').bind(chat, item).run()
      else { const r = await d.prepare('SELECT qty, low FROM dl_stock WHERE chat = ? AND item = ?').bind(chat, item).first(); if (!r) { await say(env, m, `«${esc(item)}» در انبار نیست.`); return true } await d.prepare('UPDATE dl_stock SET qty = MAX(0, qty - ?) WHERE chat = ? AND item = ?').bind(q, chat, item).run() }
    }
    const rows = (await d.prepare('SELECT item, qty, low FROM dl_stock WHERE chat = ? ORDER BY qty LIMIT 60').bind(chat).all()).results || []
    const low = rows.filter(x => x.qty <= x.low)
    await say(env, m, '📦 <b>انبار</b>\n' + (rows.length ? rows.map(x => `${x.qty === 0 ? '⛔' : x.qty <= x.low ? '⚠️' : '•'} ${esc(x.item)}: ${fa(x.qty)}`).join('\n') : 'خالی است.') + (low.length ? `\n\n⚠️ رو به اتمام: ${low.map(x => esc(x.item)).join('، ')}` : '') + '\n\n<code>/stock add کفش 10</code> · <code>/stock sell کفش 2</code> · <code>/stock low کفش 3</code> (هشدار) · <code>/stock del کفش</code>')
    return true
  }
  if (cmd === 'when') {
    if (await grp()) return true
    const id = 'when:' + chat + ':' + Date.now().toString(36)
    await kput(d, id, { v: {} })
    await say(env, m, whenText({ v: {} }, arg), whenRows(id))
    return true
  }
  if (cmd === 'twotruths') {
    if (await grp()) return true
    const parts = arg.split(/\s*\|\s*|\n/).map(x => x.trim()).filter(Boolean)
    if (parts.length !== 3 || parts.filter(x => x.startsWith('*')).length !== 1) { await say(env, m, '🤥 <b>دو حقیقت و یک دروغ</b>\nبنویس: <code>/twotruths جمله۱ | جمله۲ | *جمله‌ی دروغ</code>\nجلوی دروغ یک * بگذار؛ ربات قاطی‌شان می‌کند و گروه رأی می‌دهد. (بهتر است در پیوی ربات آماده کنی و اینجا بفرستی.)'); return true }
    const lie = parts.findIndex(x => x.startsWith('*')), list = parts.map((x, i) => [x.replace(/^\*/, ''), i === lie]), order = shuffle([0, 1, 2])
    const id = 'tt:' + chat + ':' + Date.now().toString(36)
    await kput(d, id, { by: u.id, n: nm(u), s: order.map(i => list[i]), v: {} })
    await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
    await call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `🤥 <b>${esc(nm(u))}: کدام دروغ است؟</b>\n\n` + order.map((i, k) => `${['1️⃣', '2️⃣', '3️⃣'][k]} ${esc(list[i][0])}`).join('\n'), reply_markup: { inline_keyboard: [[0, 1, 2].map(k => B(['1️⃣', '2️⃣', '3️⃣'][k], `dy:tv:${id}:${k}`)), [B('🔓 رو کن (فقط نویسنده)', `dy:tr:${id}`)]] } })
    return true
  }
  if (cmd === 'attend') {
    if (await grp()) return true
    if (/^(report|گزارش)$/.test(arg)) {
      if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ گزارش با ادمین‌هاست.'); return true }
      const rows = (await d.prepare("SELECT uid, MAX(n) AS n, SUM(CASE WHEN k = 'in' THEN 1 ELSE 0 END) AS i, COUNT(DISTINCT CAST((at + 12600) / 86400 AS INTEGER)) AS dd FROM dl_att WHERE chat = ? AND at > ? GROUP BY uid ORDER BY dd DESC LIMIT 40").bind(chat, now() - 30 * 86400).all()).results || []
      await say(env, m, '🗒 <b>حضور ۳۰ روز اخیر</b>\n' + (rows.length ? rows.map(x => `• ${esc(x.n)}: ${fa(x.dd)} روز`).join('\n') : '—')); return true
    }
    await say(env, m, '🗒 <b>حضور و غیاب</b> — امروز ' + new Date(Date.now() + 12600000).toISOString().slice(0, 10) + '\nورود و خروجت را بزن. گزارش ماه برای ادمین: <code>/attend report</code>', [[B('✅ ورود', 'dy:ai'), B('🚪 خروج', 'dy:ao')]])
    return true
  }
  if (cmd === 'sleep') {
    if (arg === 'a') { await d.prepare('INSERT INTO dl_sleep (uid, a, b) VALUES (?, ?, 0)').bind(u.id, now()).run(); await say(env, m, '🌙 شب بخیر! وقتی بیدار شدی بنویس «بیدار شدم».'); return true }
    const r = await d.prepare('SELECT rowid AS id, a FROM dl_sleep WHERE uid = ? AND b = 0 AND a > ? ORDER BY a DESC LIMIT 1').bind(u.id, now() - 20 * 3600).first()
    if (!r) { await say(env, m, '☀️ صبح بخیر! اول شب بنویس «خوابیدم» تا خوابت را حساب کنم.'); return true }
    await d.prepare('UPDATE dl_sleep SET b = ? WHERE rowid = ?').bind(now(), r.id).run()
    const h = (now() - r.a) / 3600, w = (await d.prepare('SELECT AVG(b - a) AS av, COUNT(*) AS n FROM dl_sleep WHERE uid = ? AND b > 0 AND a > ?').bind(u.id, now() - 7 * 86400).first()) || {}
    await say(env, m, `☀️ صبح بخیر! ${fa(Math.floor(h))} ساعت و ${fa(Math.round(h % 1 * 60))} دقیقه خوابیدی ${h >= 7 ? '😴👍' : h >= 5.5 ? '🙂' : '😵 کمه!'}\nمیانگین هفته: ${fa(+((w.av || 0) / 3600).toFixed(1))} ساعت (${fa(w.n || 0)} شب)`)
    return true
  }
  return false
}
const HRS = [8, 10, 12, 14, 16, 18, 20, 22]
const whenText = (s, t) => { const c = h => Object.values(s.v).filter(x => x[1].includes(h)).length, best = HRS.slice().sort((a, b) => c(b) - c(a))[0], tot = Object.keys(s.v).length
  return `🕐 <b>کی همه وقت داریم؟</b>${t ? ' — ' + esc(t) : ''}\nساعت‌هایی که می‌توانی را بزن (چندتایی).\n\n` + HRS.map(h => `${fa(h)}:۰۰ ${'🟩'.repeat(c(h))} ${c(h) ? fa(c(h)) : ''}`).join('\n') + (tot ? `\n\n✅ بهترین: ساعت ${fa(best)} (${fa(c(best))} از ${fa(tot)} نفر)` : '') }
const whenRows = id => [HRS.slice(0, 4).map(h => B(fa(h), `dy:wh:${id}:${h}`)), HRS.slice(4).map(h => B(fa(h), `dy:wh:${id}:${h}`))]

export async function dailyCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'dy') return false
  const { env } = ctx, d = await db(env), msg = c.message, u = c.from, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!d || !msg) return ans(), true
  const chat = msg.chat.id
  if (p[1] === 'sj' || p[1] === 'sl') {
    const k = 'santa:' + chat, s = (await kget(d, k)) || { p: [] }
    s.p = s.p.filter(x => x[0] !== u.id); if (p[1] === 'sj') s.p.push([u.id, nm(u)]); if (s.p.length > 200) return ans('ظرفیت پر است'), true
    await kput(d, k, s); await ans(p[1] === 'sj' ? '🎅 ثبت شدی' : 'انصراف ثبت شد')
    await edit(env, msg, `🎅 <b>بابانوئل مخفی</b>\nهر کس می‌خواهد شرکت کند «من هستم» را بزند (ربات را هم در پیوی استارت کنید). ادمین با <code>/santa draw</code> قرعه می‌کشد.\n\nشرکت‌کننده‌ها (${fa(s.p.length)}): ${s.p.map(x => esc(x[1])).join('، ') || '—'}`, [[B('🙋 من هستم', 'dy:sj'), B('🚪 انصراف', 'dy:sl')]])
    return true
  }
  if (p[1] === 'wh') {
    const id = p.slice(2, 5).join(':'), h = +p[5], s = await kget(d, id); if (!s) return ans('تمام شده'), true
    const mine = (s.v[u.id] || [nm(u), []])[1]; s.v[u.id] = [nm(u), mine.includes(h) ? mine.filter(x => x !== h) : mine.concat(h)]
    await kput(d, id, s); await ans(); await edit(env, msg, whenText(s, ''), whenRows(id)); return true
  }
  if (p[1] === 'tv' || p[1] === 'tr') {
    const id = p.slice(2, 5).join(':'), s = await kget(d, id); if (!s) return ans('تمام شده'), true
    if (p[1] === 'tv') { if (u.id === s.by) return ans('خودت که می‌دانی 😄'), true; s.v[u.id] = [nm(u), +p[5]]; await kput(d, id, s); return ans('رأیت ثبت شد 🤫'), true }
    if (u.id !== s.by) return ans('فقط نویسنده رو می‌کند.', true), true
    const lie = s.s.findIndex(x => x[1]), right = Object.entries(s.v).filter(([, v]) => v[1] === lie)
    if (right.length) await addPts(env, chat, right.map(([id2, v]) => [+id2, v[0], 2]), 'twotruths')
    await d.prepare('DELETE FROM dl_kv WHERE k = ?').bind(id).run(); await ans()
    await edit(env, msg, `🤥 <b>${esc(s.n)}</b>\n\n` + s.s.map((x, k) => `${['1️⃣', '2️⃣', '3️⃣'][k]} ${esc(x[0])} ${x[1] ? '❌ <b>دروغ</b>' : '✅'}`).join('\n') + `\n\n${right.length ? '🎯 درست گفتند (+۲): ' + right.map(([, v]) => esc(v[0])).join('، ') : 'هیچ‌کس نفهمید! 😎'} · رأی‌ها: ${fa(Object.keys(s.v).length)}`)
    return true
  }
  if (p[1] === 'ai' || p[1] === 'ao') {
    const k = p[1] === 'ai' ? 'in' : 'out', last = await d.prepare('SELECT at FROM dl_att WHERE chat = ? AND uid = ? AND k = ? ORDER BY at DESC LIMIT 1').bind(chat, u.id, k).first()
    if (last && day(last.at) === day(now())) return ans(k === 'in' ? 'امروز ورودت ثبت شده' : 'امروز خروجت ثبت شده'), true
    await d.prepare('INSERT INTO dl_att (chat, uid, n, k, at) VALUES (?, ?, ?, ?, ?)').bind(chat, u.id, nm(u), k, now()).run()
    const t = new Date(Date.now() + 12600000).toISOString().slice(11, 16)
    await ans((k === 'in' ? '✅ ورود ' : '🚪 خروج ') + t)
    const rows = (await d.prepare('SELECT n, k, at FROM dl_att WHERE chat = ? AND at > ? ORDER BY at').bind(chat, (day(now()) * 86400) - 12600).all()).results || []
    await edit(env, msg, '🗒 <b>حضور و غیاب</b> — امروز\n' + rows.slice(-40).map(x => `${x.k === 'in' ? '✅' : '🚪'} ${esc(x.n)} ${new Date((x.at + 12600) * 1000).toISOString().slice(11, 16)}`).join('\n') + '\n\nگزارش ماه: <code>/attend report</code>', [[B('✅ ورود', 'dy:ai'), B('🚪 خروج', 'dy:ao')]])
    return true
  }
  await ans(); return true
}
