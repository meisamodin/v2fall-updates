// 🧰 More from the roadmap (round 31m–31n):
//  «بهترین ساعت اینترنت ایرانسل»      — from the radar's last 14 days: the hours a config connects most often
//  /slots («نوبت‌دهی»)                 — appointments: the admin opens times, members book with a button, a reminder an hour before
//  «چقدر تو گروه وقت گذاشتم؟»         — one's own messages here, turned into an estimate of time, with a break nudge
//  «ستاره هفته»                       — a poll of the week's most active members (Telegram's own anonymous poll)
//  «کیک تولد برای …» (reply)          — a virtual birthday cake; each member adds a layer with a button
//  «فشار ۱۲ روی ۸» · «قند ۱۱۰»         — a private health log with a chart to show the doctor (private chat only)
//  «کلاهبرداری های رایج»              — the common scams in Iran right now and how to spot them
//  /netvote («نظرسنجی اینترنت»)       — the monthly internet poll; every group's votes add up to one national card
import { rlOver } from './rl.js'
import { isAdmin } from './groupbot.js'
import { link } from './ghelp.js'
import { ISP } from './radar.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.')
const B = (text, data) => ({ text, callback_data: data })
const nm = u => String((u && (u.first_name || u.username)) || '').slice(0, 24)
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const opFind = t => { for (const [a, v] of Object.entries(ISP)) if (t.includes(v[0]) || t.toLowerCase().includes(String(v[1]).toLowerCase())) return +a; if (/همراه ?اول|mci/i.test(t)) return 197207; if (/مخابرات/.test(t)) return 58224; return 0 }

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS wk_slot (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, at INTEGER, label TEXT, uid INTEGER DEFAULT 0, n TEXT DEFAULT \'\', reminded INTEGER DEFAULT 0)'),
      d.prepare('CREATE INDEX IF NOT EXISTS wk_slot_c ON wk_slot (chat, at)'),
      d.prepare('CREATE TABLE IF NOT EXISTS wk_health (uid INTEGER, at INTEGER, k TEXT, a REAL, b REAL)'),
      d.prepare('CREATE TABLE IF NOT EXISTS wk_vote (ym TEXT, chat INTEGER, uid INTEGER, v INTEGER, PRIMARY KEY (ym, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS wk_kv (k TEXT PRIMARY KEY, v TEXT)')])
    READY = true
  }
  return d
}

export const WORK_CMDS = ['slots', 'netvote']
export function workWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  const bh = /^بهترین (?:ساعت|زمان)(?: اینترنت| وصل شدن| دانلود)?(?: برای)?\s*(.{2,25}?)[؟?]*$/.exec(t); if (bh && opFind(bh[1])) return ['besthour', bh[1]]
  if (/^(نوبت ?دهی|نوبت ها|نوبت‌ها)$/.test(t)) return ['slots', '']
  if (/^چقدر (تو|توی|در) (این )?گروه وقت (گذاشتم|می ?ذارم)[؟?]*$/.test(t)) return ['mytime', '']
  if (/^ستاره ?(ی )?هفته$/.test(t)) return ['star', '']
  const ck = /^کیک تولد(?: برای)?\s*(.{0,30})$/.exec(t); if (ck) return ['cake', ck[1]]
  const bp = /^فشار(?:م)?\s*([\d۰-۹]{1,3}(?:[.٫][\d۰-۹])?)\s*(?:روی|\/|بر|-)\s*([\d۰-۹]{1,3}(?:[.٫][\d۰-۹])?)$/.exec(t); if (bp) return ['bp', bp[1] + '/' + bp[2]]
  const sg = /^قند(?:م| خون)?\s*([\d۰-۹]{2,3})$/.exec(t); if (sg) return ['sugar', sg[1]]
  if (/^(نمودار|گزارش) (فشار|قند|سلامت)(م)?$/.test(t)) return ['health', '']
  if (/^(کلاهبرداری ?های رایج|کلاهبرداری‌های رایج|ترفندهای کلاهبرداری)$/.test(t)) return ['scams', '']
  if (/^نظرسنجی اینترنت$/.test(t)) return ['netvote', '']
  return null
}

const SCAMS = '🚨 <b>کلاهبرداری‌های رایج این روزها</b>\n\n1️⃣ <b>ابلاغیه‌ی جعلی</b>: پیامک «ابلاغیه برای شما صادر شد» با لینک یا فایل APK. ابلاغیه‌ی واقعی فقط در سامانه‌ی ثنا (adliran.ir) است.\n2️⃣ <b>یارانه، سهام عدالت، کالابرگ</b>: لینک «ثبت‌نام» یا «دریافت مبلغ» که اطلاعات کارت می‌گیرد.\n3️⃣ <b>«اشتباهی واریز کردم»</b>: پیامک واریز جعلی و درخواست برگرداندن پول. همیشه موجودی را در خود اپ بانک ببین.\n4️⃣ <b>کد تأیید</b>: «کد را اشتباهی برایت فرستادم، بفرست». کد تلگرام، واتس‌اپ و بانک را به هیچ‌کس نده.\n5️⃣ <b>آگهی دیوار</b>: «پول را از درگاه من بفرست» یا لینک پرداخت در چت. فقط حضوری یا از درگاه رسمی.\n6️⃣ <b>سود تضمینی و ارز دیجیتال</b>: «روزی ۵٪ سود». سود تضمینی بالا یعنی کلاهبرداری.\n7️⃣ <b>آشنای جعلی</b>: پیام از اکانت دوستت «پول لازم دارم». اول زنگ بزن.\n\nبررسی خودکار: روی پیام بنویس «این پیام کلاهبرداریه؟» یا «این لینک امنه؟»'

export async function workCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  if (cmd === 'scams') { await say(env, m, SCAMS); return true }
  if (cmd === 'besthour') {
    const a = opFind(arg), dd = env.STATS; if (!a || !dd) return false
    const h0 = Math.floor(Date.now() / 3600000) - 24 * 14
    const r = ((await dd.prepare('SELECT h, SUM(n) AS n, SUM(ok) AS ok FROM radar_tag WHERE a = ? AND h > ? GROUP BY h').bind(a, h0).all().catch(() => ({ results: [] }))).results) || []
    const by = Array.from({ length: 24 }, () => [0, 0])
    for (const x of r) { const hh = Math.floor(((x.h * 60 + 210) / 60)) % 24; by[hh][0] += x.n; by[hh][1] += x.ok }
    const rows = by.map((v, h) => [h, v[0], v[0] ? v[1] / v[0] : null]).filter(x => x[1] >= 5)
    if (rows.length < 6) { await say(env, m, `⏰ برای ${esc(ISP[a][0])} هنوز داده‌ی کافی در دو هفته‌ی اخیر نیست.`); return true }
    const best = rows.slice().sort((p, q) => q[2] - p[2]).slice(0, 3), worst = rows.slice().sort((p, q) => p[2] - q[2]).slice(0, 2)
    const bar = p => '▰'.repeat(Math.round(p * 8)) + '▱'.repeat(8 - Math.round(p * 8))
    await say(env, m, `⏰ <b>بهترین ساعت‌ها برای ${esc(ISP[a][0])}</b> (۱۴ روز اخیر، به وقت تهران)\n\n✅ بهترین:\n` + best.map(x => `• ساعت ${fa(x[0])} تا ${fa((x[0] + 1) % 24)}: ${bar(x[2])} ${fa(Math.round(x[2] * 100))}٪ وصل`).join('\n') + '\n\n⚠️ بدترین:\n' + worst.map(x => `• ساعت ${fa(x[0])} تا ${fa((x[0] + 1) % 24)}: ${fa(Math.round(x[2] * 100))}٪`).join('\n') + '\n\n<i>از گزارش ناشناس اتصال کاربران اپ V2Fall؛ برای دانلود سنگین ساعت‌های بالا را امتحان کن.</i>')
    return true
  }
  if (cmd === 'mytime') {
    if (priv) return false
    const dd = env.STATS; const r = dd ? await dd.prepare('SELECT COUNT(*) AS n, SUM(length(t)) AS c, COUNT(DISTINCT CAST((at + 12600) / 86400 AS INTEGER)) AS d FROM gmsg WHERE chat = ? AND uid = ? AND at > ?').bind(chat, u.id, now() - 30 * 86400).first().catch(() => null) : null
    if (!r || !r.n) { await say(env, m, '⏱ در ۳۰ روز اخیر اینجا چیزی ننوشته‌ای.'); return true }
    const min = Math.round(r.n * 0.5 + (r.c || 0) / 200 + r.n * 1.5), perDay = Math.round(min / Math.max(1, r.d))
    await say(env, m, `⏱ <b>${esc(nm(u))} در ۳۰ روز اخیر</b>\n💬 ${fa(r.n)} پیام در ${fa(r.d)} روز\n⌛ حدود ${fa(Math.round(min / 60 * 10) / 10)} ساعت (روزی ${fa(perDay)} دقیقه) نوشتن و خواندن\n\n${perDay > 90 ? '😅 یک استراحت کوتاه بد نیست؛ «تنفس» را بزن یا کمی قدم بزن.' : '👌 متعادل.'}\n<i>تخمین از تعداد و طول پیام‌هاست، نه زمان واقعی.</i>`)
    return true
  }
  if (cmd === 'star') {
    if (priv) return false
    if (await rlOver('star:' + chat, 1, 86400 * 3)) { await say(env, m, '⭐ نظرسنجی ستاره‌ی هفته همین تازگی ساخته شد.'); return true }
    const dd = env.STATS; const r = dd ? ((await dd.prepare('SELECT MAX(n) AS n, COUNT(*) AS k FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY uid ORDER BY k DESC LIMIT 8').bind(chat, now() - 7 * 86400).all().catch(() => ({ results: [] }))).results || []) : []
    if (r.length < 3) { await say(env, m, '⭐ این هفته هنوز آدم فعال کافی نیست.'); return true }
    await call(env, 'sendPoll', Object.assign({ chat_id: chat, question: '⭐ ستاره‌ی این هفته‌ی گروه کیست؟', options: r.map(x => ({ text: String(x.n).slice(0, 90) })), is_anonymous: true }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {}))
    return true
  }
  const d = await db(env); if (!d) return false
  if (cmd === 'cake') {
    if (priv) return false
    const who = m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot ? m.reply_to_message.from : null
    const name = who ? nm(who) : arg.replace(/^@/, '').slice(0, 24)
    if (!name) { await say(env, m, '🎂 روی پیام صاحب تولد ریپلای کن و بنویس «کیک تولد».'); return true }
    const id = 'cake:' + chat + ':' + Date.now().toString(36)
    await d.prepare('INSERT OR REPLACE INTO wk_kv (k, v) VALUES (?, ?)').bind(id, JSON.stringify({ name, uid: who ? who.id : 0, l: [] })).run()
    await say(env, m, cakeText({ name, uid: who ? who.id : 0, l: [] }), [[B('🍰 یک طبقه اضافه کن', 'wk:ck:' + id)]])
    return true
  }
  if (cmd === 'bp' || cmd === 'sugar' || cmd === 'health') {
    if (!priv) { await say(env, m, '🩺 این را فقط در پیوی ربات بنویس؛ اطلاعات سلامت جای گروه نیست.'); return true }
    if (cmd === 'bp') { let [a, b] = arg.split('/').map(x => +en(x)); if (a < 30) { a *= 10; b *= 10 } if (!(a >= 60 && a <= 260 && b >= 30 && b <= 160)) { await say(env, m, 'عدد فشار درست نیست. مثال: «فشار ۱۲ روی ۸» یا «فشار ۱۲۵/۸۲»'); return true } await d.prepare("INSERT INTO wk_health (uid, at, k, a, b) VALUES (?, ?, 'bp', ?, ?)").bind(u.id, now(), a, b).run(); await say(env, m, `🩺 ثبت شد: ${fa(a)}/${fa(b)}${a >= 140 || b >= 90 ? '\n⚠️ از حد معمول بالاتر است؛ اگر تکرار شد یا سردرد و سرگیجه داری، به پزشک بگو.' : a < 90 ? '\n⚠️ پایین است؛ اگر سرگیجه داری با پزشک مشورت کن.' : ''}\nنمودار: «نمودار فشار»`); return true }
    if (cmd === 'sugar') { const v = +en(arg); if (!(v >= 30 && v <= 600)) { await say(env, m, 'مثال: «قند ۱۱۰»'); return true } await d.prepare("INSERT INTO wk_health (uid, at, k, a, b) VALUES (?, ?, 'sg', ?, 0)").bind(u.id, now(), v).run(); await say(env, m, `🩸 ثبت شد: ${fa(v)}${v >= 180 ? '\n⚠️ بالاست؛ طبق برنامه‌ی پزشکت عمل کن.' : v < 70 ? '\n⚠️ پایین است؛ اگر علامت داری فوراً قند بخور و به پزشک خبر بده.' : ''}\nنمودار: «نمودار قند»`); return true }
    const rows = ((await d.prepare('SELECT at, k, a, b FROM wk_health WHERE uid = ? AND at > ? ORDER BY at').bind(u.id, now() - 60 * 86400).all()).results) || []
    if (rows.length < 2) { await say(env, m, '🩺 دست‌کم دو اندازه لازم است. «فشار ۱۲ روی ۸» یا «قند ۱۱۰»'); return true }
    const bp = rows.filter(x => x.k === 'bp'), sg = rows.filter(x => x.k === 'sg'), lab = x => new Date((x.at + 12600) * 1000).toISOString().slice(5, 10)
    const ds = []; if (bp.length) ds.push({ label: 'سیستول', data: bp.map(x => ({ x: lab(x), y: x.a })), borderColor: '#e5484d', fill: false }, { label: 'دیاستول', data: bp.map(x => ({ x: lab(x), y: x.b })), borderColor: '#4f8cff', fill: false }); if (sg.length) ds.push({ label: 'قند', data: sg.map(x => ({ x: lab(x), y: x.a })), borderColor: '#f5a524', fill: false })
    const cfg = { type: 'line', data: { labels: [...new Set(rows.map(lab))], datasets: ds } }
    await call(env, 'sendPhoto', { chat_id: chat, photo: 'https://quickchart.io/chart?w=900&h=500&bkg=white&f=png&c=' + encodeURIComponent(JSON.stringify(cfg)), caption: `🩺 ۶۰ روز اخیر — ${bp.length ? 'فشار: ' + fa(bp.length) + ' بار ' : ''}${sg.length ? 'قند: ' + fa(sg.length) + ' بار' : ''}\nبرای پزشکت نشانش بده؛ این جای تشخیص را نمی‌گیرد.` })
    return true
  }
  if (cmd === 'slots') {
    if (priv) { await say(env, m, 'نوبت‌دهی در گروه یا کانال کسب‌وکار انجام می‌شود.'); return true }
    const mm = /^([\d۰-۹]{1,2})[\/\-]([\d۰-۹]{1,2})\s+([\d۰-۹:،,\s]+)$/.exec(arg)
    if (mm) {
      if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ باز کردن نوبت با ادمین‌هاست.'); return true }
      // Jalali month/day of this year (or next, if already passed) → times
      const { g2j, j2g } = await import('./gfun.js'), t0 = new Date(Date.now() + 12600000), [jy] = g2j(t0.getUTCFullYear(), t0.getUTCMonth() + 1, t0.getUTCDate())
      const jm = +en(mm[1]), jd = +en(mm[2]); let [gy, gm, gd] = j2g(jy, jm, jd); let base = Date.UTC(gy, gm - 1, gd) - 12600000; if (base < Date.now() - 86400000) { [gy, gm, gd] = j2g(jy + 1, jm, jd); base = Date.UTC(gy, gm - 1, gd) - 12600000 }
      const times = en(mm[3]).split(/[،,\s]+/).filter(Boolean).slice(0, 16).map(x => { const [h, mi] = x.split(':').map(Number); return h >= 0 && h < 24 ? [h, mi || 0] : null }).filter(Boolean)
      if (!times.length) { await say(env, m, 'ساعت‌ها را درست بنویس.'); return true }
      await d.batch(times.map(([h, mi]) => d.prepare('INSERT INTO wk_slot (chat, at, label) VALUES (?, ?, ?)').bind(chat, Math.floor(base / 1000) + h * 3600 + mi * 60, `${fa(jm)}/${fa(jd)} ساعت ${fa(h)}:${String(mi).padStart(2, '0').replace(/\d/g, z => '۰۱۲۳۴۵۶۷۸۹'[z])}`)))
    }
    if (!mm && arg) { await say(env, m, '📅 مثال برای ادمین: <code>/slots 10/5 10 11 12:30 17</code> (ماه/روز شمسی و ساعت‌ها)'); return true }
    const v = await slotsView(d, chat); await say(env, m, v.text, v.rows); return true
  }
  if (cmd === 'netvote') {
    const ym = new Date(Date.now() + 12600000).toISOString().slice(0, 7)
    await say(env, m, await voteText(d, ym), [[1, 2, 3, 4, 5].map(v => B(['😡', '😕', '😐', '🙂', '😍'][v - 1], 'wk:nv:' + v))])
    return true
  }
  return false
}
const cakeText = s => `🎂 <b>کیک تولد ${esc(s.name)}</b>${s.uid ? ' ' + link({ id: s.uid, first_name: '🎉' }) : ''}\n\n` + (s.l.length ? '🕯🕯🕯\n' + s.l.slice().reverse().map(x => `🟫🟫 ${esc(x)} 🟫🟫`).join('\n') + '\n🍽🍽🍽🍽🍽\n\n' + `${fa(s.l.length)} طبقه از طرف بچه‌های گروه ❤️` : 'هر کس یک طبقه اضافه کند 🍰')
async function slotsView(d, chat) {
  const r = ((await d.prepare('SELECT id, label, uid, n FROM wk_slot WHERE chat = ? AND at > ? ORDER BY at LIMIT 30').bind(chat, now()).all()).results) || []
  if (!r.length) return { text: '📅 <b>نوبت‌دهی</b>\nفعلاً نوبت خالی نیست.\nادمین: <code>/slots 10/5 10 11 12:30</code> (ماه/روز شمسی و ساعت‌ها)' }
  return { text: '📅 <b>نوبت‌ها</b> — روی ساعت خالی بزن تا رزرو شود (یک ساعت قبل در پیوی یادآوری می‌شود)\n\n' + r.map(x => `${x.uid ? '🔴' : '🟢'} ${x.label}${x.uid ? ' — ' + esc(x.n) : ''}`).join('\n'), rows: r.filter(x => !x.uid).slice(0, 12).reduce((a, x, i) => { if (i % 3 === 0) a.push([]); a[a.length - 1].push(B('🟢 ' + x.label.replace(/^.+ساعت /, ''), 'wk:sb:' + x.id)); return a }, []).concat([[B('❌ لغو نوبت من', 'wk:sx')]]) }
}
async function voteText(d, ym) {
  const r = (await d.prepare('SELECT v, COUNT(*) AS n FROM wk_vote WHERE ym = ? GROUP BY v').bind(ym).all()).results || []
  const tot = r.reduce((a, x) => a + x.n, 0), avg = tot ? r.reduce((a, x) => a + x.v * x.n, 0) / tot : 0
  return `🗳 <b>نظرسنجی اینترنت این ماه</b> (همه‌ی گروه‌ها)\nاز اینترنت این ماه چقدر راضی بودی؟\n\n` + [5, 4, 3, 2, 1].map(v => { const n = (r.find(x => x.v === v) || { n: 0 }).n; return `${['😡', '😕', '😐', '🙂', '😍'][v - 1]} ${'▇'.repeat(tot ? Math.round(n / tot * 12) : 0)} ${fa(n)}` }).join('\n') + (tot ? `\n\nمیانگین کشور: <b>${fa(+avg.toFixed(1))} از ۵</b> (${fa(tot)} رأی)` : '\n\nهنوز رأیی نیست.')
}

export async function workCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'wk') return false
  const { env } = ctx, d = await db(env), msg = c.message, u = c.from, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!d || !msg) return ans(), true
  const chat = msg.chat.id
  if (p[1] === 'ck') {
    const id = p.slice(2).join(':'), r = await d.prepare('SELECT v FROM wk_kv WHERE k = ?').bind(id).first(); if (!r) return ans('تمام شده'), true
    const s = JSON.parse(r.v); if (s.l.includes(nm(u))) return ans('تو یک طبقه گذاشتی 🍰'), true
    if (s.l.length >= 25) return ans('کیک خیلی بلند شد! 😄'), true
    s.l.push(nm(u)); await d.prepare('UPDATE wk_kv SET v = ? WHERE k = ?').bind(JSON.stringify(s), id).run(); await ans('🍰')
    await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: cakeText(s), reply_markup: { inline_keyboard: [[B('🍰 یک طبقه اضافه کن', 'wk:ck:' + id)]] } })
    return true
  }
  if (p[1] === 'sb' || p[1] === 'sx') {
    if (p[1] === 'sb') {
      const mine = await d.prepare('SELECT COUNT(*) AS n FROM wk_slot WHERE chat = ? AND uid = ? AND at > ?').bind(chat, u.id, now()).first()
      if (mine && mine.n >= 2) return ans('دو نوبت داری؛ اول یکی را لغو کن.', true), true
      const r = await d.prepare('UPDATE wk_slot SET uid = ?, n = ? WHERE id = ? AND chat = ? AND uid = 0').bind(u.id, nm(u), +p[2], chat).run()
      if (!r.meta || !r.meta.changes) return ans('این نوبت پر شد', true), true
      const s = await d.prepare('SELECT label FROM wk_slot WHERE id = ?').bind(+p[2]).first()
      await ans('✅ رزرو شد'); await call(env, 'sendMessage', { chat_id: u.id, text: `📅 نوبتت ثبت شد: ${s ? s.label : ''} (${msg.chat.title || ''}). یک ساعت قبل یادآوری می‌کنم.` })
    } else { await d.prepare('UPDATE wk_slot SET uid = 0, n = \'\' WHERE chat = ? AND uid = ? AND at > ?').bind(chat, u.id, now()).run(); await ans('نوبت‌هایت لغو شد') }
    const v = await slotsView(d, chat); await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: v.text, reply_markup: { inline_keyboard: v.rows || [] } })
    return true
  }
  if (p[1] === 'nv') {
    const ym = new Date(Date.now() + 12600000).toISOString().slice(0, 7)
    await d.prepare('INSERT OR REPLACE INTO wk_vote (ym, chat, uid, v) VALUES (?, ?, ?, ?)').bind(ym, chat, u.id, +p[2]).run(); await ans('رأیت ثبت شد')
    await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: await voteText(d, ym), reply_markup: { inline_keyboard: [[1, 2, 3, 4, 5].map(v => B(['😡', '😕', '😐', '🙂', '😍'][v - 1], 'wk:nv:' + v))] } })
    return true
  }
  await ans(); return true
}

// the cron: appointment reminders an hour before
export async function workCron(env) {
  const d = await db(env); if (!d) return
  const r = ((await d.prepare('SELECT id, uid, label, chat FROM wk_slot WHERE uid > 0 AND reminded = 0 AND at BETWEEN ? AND ? LIMIT 100').bind(now(), now() + 3600).all()).results) || []
  for (const x of r) { await d.prepare('UPDATE wk_slot SET reminded = 1 WHERE id = ?').bind(x.id).run(); await call(env, 'sendMessage', { chat_id: x.uid, text: `⏰ یادآوری نوبت: ${x.label}` }) }
  if (Math.random() < 0.02) await d.prepare('DELETE FROM wk_slot WHERE at < ?').bind(now() - 7 * 86400).run()
}
