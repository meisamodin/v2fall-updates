// Round 32, ideas 51–100 (the ones the bot did not have yet):
//  «کدوم اپراتور بخرم؟» · «الان وقت دانلوده؟ ایرانسل» · «حجمم کجا رفت؟» · «گزارش ماه رادار»
//  «کلمه سازی» (7 letters) · «من کی ام» (everyone but one knows a name) · «حساب ذهنی» (for kids)
//  /track («پیگیری ABC») · /points (loyalty points) · «نظرسنجی رضایت» · /shopinfo
//  «حال گروه امروز» · «این اکانت فیکه؟» · «چک امنیت گروه» · /backup and /restore (group settings as a file)
import { runChain } from './llm.js'
import { rlOver } from './rl.js'
import { isAdmin, memRead, tgFile } from './groupbot.js'
import { ghGet, ghSave, link } from './ghelp.js'
import { load, save, mutate, drop, addPts } from './games.js'
import { ISP } from './radar.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
const norm = t => String(t || '').trim().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u200c\u200d]/g, '').replace(/\s+/g, ' ')
const pick = a => a[Math.floor(Math.random() * a.length)]
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const B = (text, data) => ({ text, callback_data: data })
const nm = u => String((u && (u.first_name || u.username)) || '').slice(0, 20)
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const opFind = t => { for (const [a, v] of Object.entries(ISP)) if (t.includes(v[0]) || t.toLowerCase().includes(String(v[1]).toLowerCase())) return +a; if (/همراه ?اول|mci/i.test(t)) return 197207; if (/مخابرات/.test(t)) return 58224; return 0 }
const MAIN = [197207, 44244, 57218, 58224, 31549, 43754, 16322]

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) { await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS n2_kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER)'), d.prepare('CREATE TABLE IF NOT EXISTS n2_pts (chat INTEGER, uid INTEGER, n TEXT, p INTEGER, PRIMARY KEY (chat, uid))'), d.prepare('CREATE TABLE IF NOT EXISTS n2_rate (chat INTEGER, uid INTEGER, v INTEGER, at INTEGER, PRIMARY KEY (chat, uid))')]); READY = true }
  return d
}
const kget = async (d, k) => { const r = await d.prepare('SELECT v FROM n2_kv WHERE k = ?').bind(k).first(); try { return r ? JSON.parse(r.v) : null } catch (e) { return null } }
const kput = (d, k, v) => d.prepare('INSERT OR REPLACE INTO n2_kv (k, v, at) VALUES (?, ?, ?)').bind(k, JSON.stringify(v), now()).run()

async function opRates(env, hours) {
  const h0 = Math.floor(Date.now() / 3600000) - hours
  const r = ((await env.STATS.prepare('SELECT a, SUM(n) AS n, SUM(ok) AS ok FROM radar_tag WHERE h > ? GROUP BY a').bind(h0).all().catch(() => ({ results: [] }))).results) || []
  return r.filter(x => ISP[x.a] && x.n >= 20).map(x => [x.a, x.ok / x.n, x.n]).sort((a, b) => b[1] - a[1])
}

const WORDS7 = ['کتابخانه', 'آشپزخانه', 'دانشگاه', 'بیمارستان', 'روزنامه', 'تلویزیون', 'فرودگاه', 'آسمانخراش', 'کامپیوتر', 'رستوران', 'پرستاران', 'مسافرخانه', 'دبیرستان', 'نمایشگاه', 'کارخانه']
const WHO = ['حافظ', 'رستم', 'مسی', 'انیشتین', 'کوروش', 'مریم میرزاخانی', 'علی دایی', 'چارلی چاپلین', 'شرلوک هلمز', 'باب اسفنجی', 'سیندرلا', 'گاندی', 'ناپلئون', 'مونالیزا', 'هری پاتر', 'سعدی', 'تام و جری']

export const N2_CMDS = ['track', 'points', 'shopinfo', 'backup', 'restore', 'wordbuild', 'whoami', 'mathkid']
export function n2Word(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim()
  if (/^کدوم اپراتور (بخرم|بهتره|خوبه)[؟?]*$/.test(t)) return ['buyop', '']
  let m = /^الان وقت دانلوده[؟?]*\s*(.{0,20})$/.exec(t); if (m) return ['dlnow', m[1]]
  if (/^حجمم کجا (رفت|میره)[؟?]*$|^چرا حجمم زود تموم میشه[؟?]*$/.test(t)) return ['data', '']
  if (/^گزارش ماه(انه)? رادار$/.test(t)) return ['radarmonth', '']
  if (/^کلمه ?سازی$/.test(t)) return ['wordbuild', '']
  if (/^من کی ?ام[؟?]*$|^بازی من کیم$/.test(t)) return ['whoami', '']
  if (/^حساب ذهنی$/.test(t)) return ['mathkid', '']
  m = /^پیگیری (?:سفارش )?([A-Za-z0-9-]{3,16})$/.exec(t); if (m) return ['trackq', m[1]]
  if (/^نظرسنجی رضایت$/.test(t)) return ['satisfy', '']
  if (/^(اطلاعات|ساعت کاری|آدرس) فروشگاه$/.test(t)) return ['shopinfo', '']
  if (/^حال گروه( امروز)?[؟?]*$/.test(t)) return ['mood', '']
  if (/^(این )?اکانت فیکه[؟?]*$|^پروفایل جعلی$/.test(t)) return ['fake', '']
  if (/^چک امنیت گروه$/.test(t)) return ['seccheck', '']
  return null
}

export async function n2Cmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  if (cmd === 'buyop') {
    const r = await opRates(env, 24 * 7); if (r.length < 3) { await say(env, m, 'هنوز داده‌ی کافی نیست.'); return true }
    await say(env, m, '📶 <b>کدوم اپراتور؟</b> (۷ روز اخیر، درصد اتصال موفق کانفیگ‌ها)\n\n' + r.slice(0, 7).map(([a, p], i) => `${['🥇', '🥈', '🥉'][i] || '•'} ${esc(ISP[a][0])}: ${fa(Math.round(p * 100))}٪`).join('\n') + '\n\n💡 برای بازی پینگ مهم‌تر است، برای دانلود سرعت؛ «بهترین ساعت اینترنت ایرانسل» و «مشکل از منه؟» را هم ببین.\n<i>از گزارش ناشناس کاربران اپ V2Fall؛ آنتن‌دهی محله‌ات را هم در نظر بگیر.</i>')
    return true
  }
  if (cmd === 'dlnow') {
    const a = opFind(arg) || MAIN[1], h = Math.floor(Date.now() / 3600000)
    const q = async (from, to) => ((await env.STATS.prepare('SELECT SUM(n) AS n, SUM(ok) AS ok FROM radar_tag WHERE a = ? AND h > ? AND h <= ?').bind(a, from, to).first().catch(() => null)) || {})
    const [nw, base] = await Promise.all([q(h - 2, h), q(h - 24 * 14, h - 2)])
    if (!nw.n || !base.n) { await say(env, m, `⏬ برای ${esc(ISP[a][0])} داده‌ی کافی در این ساعت نیست.`); return true }
    const pn = nw.ok / nw.n, pb = base.ok / base.n
    await say(env, m, `⏬ <b>${esc(ISP[a][0])}</b>: ${pn >= pb ? '✅ <b>بله</b>، الان از معمول بهتر است' : pn >= pb - 0.1 ? '🟡 معمولی؛ اگر عجله نداری صبر کن' : '❌ <b>نه</b>، الان از معمول بدتر است'}\nالان ${fa(Math.round(pn * 100))}٪ اتصال موفق · میانگین دو هفته ${fa(Math.round(pb * 100))}٪\nبهترین ساعت‌ها: «بهترین ساعت اینترنت ${esc(ISP[a][0])}»`)
    return true
  }
  if (cmd === 'data') { await say(env, m, '📦 <b>حجمم کجا رفت؟</b>\n1. اندروید: تنظیمات › شبکه › مصرف داده: برنامه‌های پرمصرف را ببین.\n2. در اپ V2Fall: ابزارها › «حجم برنامه‌ها» نشان می‌دهد کدام برنامه از راه VPN چقدر مصرف کرده؛ می‌توانی برنامه‌ی پرمصرف را از VPN جدا کنی.\n3. پخش خودکار ویدیو در اینستاگرام و تلگرام را خاموش کن (تنظیمات › داده).\n4. آپدیت خودکار برنامه‌ها و پشتیبان‌گیری گالری را فقط روی وای‌فای بگذار.\n5. کیفیت ویدیوی یوتیوب را روی ۴۸۰ ثابت کن.\n6. حالت «صرفه‌جویی داده» گوشی را روشن کن.'); return true }
  if (cmd === 'radarmonth') {
    if (await rlOver('rmonth:' + chat, 2, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
    const r = await opRates(env, 24 * 30); if (r.length < 3) { await say(env, m, 'داده‌ی کافی نیست.'); return true }
    const cfg = { type: 'horizontalBar', data: { labels: r.slice(0, 8).map(x => ISP[x[0]][1]), datasets: [{ data: r.slice(0, 8).map(x => Math.round(x[1] * 100)), backgroundColor: '#3dd68c' }] }, options: { legend: { display: false }, title: { display: true, text: 'V2Fall radar — 30 days, % successful connections' }, scales: { xAxes: [{ ticks: { min: 0, max: 100 } }] } } }
    await call(env, 'sendPhoto', Object.assign({ chat_id: chat, photo: 'https://quickchart.io/chart?w=900&h=500&bkg=white&f=png&c=' + encodeURIComponent(JSON.stringify(cfg)), caption: '📡 گزارش ماه رادار: ' + r.slice(0, 3).map(x => ISP[x[0]][0] + ' ' + fa(Math.round(x[1] * 100)) + '٪').join(' · ') + '\nنقشه: v2fall.com/radar' }, rp(m)))
    return true
  }
  if (cmd === 'fake') { await say(env, m, '🕵️ <b>نشانه‌های اکانت جعلی</b> (بدون جستجوی شخص)\n• عکس پروفایل خیلی حرفه‌ای یا عکس سلبریتی؛ با «جستجوی تصویر» گوگل چک کن\n• یوزرنیم شبیه یک نفر دیگر با یک حرف فرق (v2fal1bot)\n• تازه ساخته شده و بی‌مقدمه پیشنهاد پول، کار یا رابطه\n• عجله: «همین الان»، «فقط امروز»\n• درخواست کد، رمز، عکس مدارک یا واریز «برای تأیید»\n• از تماس تصویری فرار می‌کند\n\nاگر شک داری: «این پیام کلاهبرداریه؟» روی پیامش.'); return true }
  if (cmd === 'mood') {
    if (priv) return false
    if (await rlOver('gmood:' + chat, 3, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
    const rows = (await memRead(chat, env, 120)).filter(x => x.t && !x.bot)
    if (rows.length < 20) { await say(env, m, 'امروز هنوز حرف کافی نزده‌اید.'); return true }
    const a = await runChain(env, 'Read these recent messages of a Persian Telegram group and describe the group mood today in Persian, without any names: one emoji weather line (e.g. ☀️ آفتابی و شاد), the 2–3 main moods, and one friendly suggestion. Max 5 lines.', [{ role: 'user', content: rows.map(x => String(x.t).slice(0, 160)).join('\n').slice(0, 9000) }], { role: 'bg', budget: 12000, maxTokens: 300 }).catch(() => null)
    await say(env, m, a && a.answer ? '🌡 <b>حال گروه امروز</b>\n\n' + esc(a.answer.trim().slice(0, 1200)) : 'الان نشد.')
    return true
  }
  if (cmd === 'seccheck') {
    if (priv) return false
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const s = await ghGet(env, chat), me = await call(env, 'getChatMember', { chat_id: chat, user_id: +String(env.TELEGRAM_BOT_TOKEN).split(':')[0] }), r = me && me.result || {}
    const ok = (b, t) => `${b ? '✅' : '⬜'} ${t}`
    await say(env, m, '🛡 <b>چک امنیت گروه</b>\n\n' + [ok(r.status === 'administrator', 'ربات ادمین است'), ok(r.can_delete_messages, 'ربات می‌تواند پیام پاک کند'), ok(r.can_restrict_members, 'ربات می‌تواند محدود کند'), ok(s.cap && s.cap.on, 'کپچای تازه‌واردها'), ok(s.flood && s.flood.on, 'ضد فلود'), ok(s.locks && s.locks.link, 'قفل لینک'), ok(s.locks && s.locks.bots, 'جلوگیری از ربات‌های دیگر'), ok(s.guard && s.guard.raid, 'محافظ هجوم'), ok(s.guard && s.guard.cas, 'لیست سیاه اسپمرها (CAS)'), ok(s.bad && s.bad.on, 'فیلتر فحش'), ok(s.rules, 'قوانین نوشته شده')].join('\n') + '\n\nتنظیم همه: /panel · حالت اضطراری: «حالت اضطراری»')
    return true
  }
  if (cmd === 'wordbuild') {
    if (priv) return false
    const w = pick(WORDS7), letters = shuffle(norm(w).replace(/ /g, '').split(''))
    await save(env, 'wb' + chat, { w: norm(w), L: letters, found: {}, at: Date.now() })
    await say(env, m, `🔠 <b>کلمه‌سازی</b>\nبا این حروف کلمه بساز (هر حرف به تعداد موجود):\n<b>${letters.join(' ')}</b>\n\nهر کلمه‌ی ۳ حرف به بالا امتیاز = تعداد حروف. کلمه‌ی کامل (همه‌ی حروف) ۱۰ امتیاز! ۳ دقیقه.`)
    return true
  }
  if (cmd === 'whoami') {
    if (priv) return false
    const t = m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot ? m.reply_to_message.from : null
    if (!t) { await say(env, m, '🎭 روی پیام کسی که می‌خواهد حدس بزند ریپلای کن و بنویس «من کی ام». بقیه اسم را در پیوی می‌گیرند (ربات را استارت کرده باشند) و او با سؤال بله/نه حدس می‌زند.'); return true }
    const who = pick(WHO), id = 'wa' + chat
    await save(env, id, { w: who, t: t.id, tn: nm(t), at: Date.now() })
    await say(env, m, `🎭 <b>من کی‌ام؟</b> — ${link(t)} باید حدس بزند کیست!\nبقیه «🤫 ببین» را بزنند تا اسم را ببینند (فقط خودشان). ${esc(nm(t))} سؤال بله/نه بپرسد؛ حدس: «من … هستم؟»`, [[B('🤫 ببین (فقط بقیه)', 'n2:wa')]])
    return true
  }
  if (cmd === 'mathkid') {
    const a = 2 + Math.floor(Math.random() * 12), b = 2 + Math.floor(Math.random() * 12), op = pick(['+', '-', '×']), ans = op === '+' ? a + b : op === '-' ? Math.max(a, b) - Math.min(a, b) : a * b
    const q = op === '-' ? `${fa(Math.max(a, b))} - ${fa(Math.min(a, b))}` : `${fa(a)} ${op} ${fa(b)}`
    const opts = shuffle([ans, ans + 1, ans - 1 > 0 ? ans - 1 : ans + 2, ans + 10].filter((v, i, x) => x.indexOf(v) === i)).slice(0, 4)
    await say(env, m, `🧮 <b>حساب ذهنی</b>\n${q} = ؟`, [opts.map(o => B(fa(o), `n2:mk:${o}:${ans}`))])
    return true
  }
  const d = await db(env); if (!d) return false
  const admin = () => priv ? Promise.resolve(true) : isAdmin(env, chat, u.id)
  if (cmd === 'track' || cmd === 'trackq') {
    const mm = /^([A-Za-z0-9-]{3,16})\s+([\s\S]{2,200})$/.exec(arg)
    if (cmd === 'track' && mm) {
      if (!(await admin())) { await say(env, m, '⛔ فقط فروشنده (ادمین).'); return true }
      const k = 'trk:' + chat + ':' + mm[1].toUpperCase(), o = (await kget(d, k)) || { h: [] }; o.h.push([now(), mm[2]]); await kput(d, k, o)
      await say(env, m, `📦 وضعیت سفارش <code>${esc(mm[1].toUpperCase())}</code> ثبت شد: ${esc(mm[2])}\nمشتری می‌نویسد: «پیگیری ${esc(mm[1].toUpperCase())}»`); return true
    }
    const code = (cmd === 'trackq' ? arg : arg.split(/\s+/)[0] || '').toUpperCase()
    if (!code) { await say(env, m, '📦 فروشنده: <code>/track ABC123 ارسال شد با پست</code> · مشتری: «پیگیری ABC123»'); return true }
    const o = await kget(d, 'trk:' + chat + ':' + code)
    await say(env, m, o ? `📦 <b>سفارش ${esc(code)}</b>\n` + o.h.map(([t, s]) => `• ${new Date((t + 12600) * 1000).toISOString().slice(5, 16).replace('T', ' ')} — ${esc(s)}`).join('\n') : `کدی با «${esc(code)}» پیدا نشد.`)
    return true
  }
  if (cmd === 'points') {
    if (priv) return false
    const r = m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot ? m.reply_to_message.from : null, n = parseInt(en(arg), 10)
    if (r && n) {
      if (!(await admin())) { await say(env, m, '⛔ فقط فروشنده (ادمین).'); return true }
      await d.prepare('INSERT INTO n2_pts (chat, uid, n, p) VALUES (?, ?, ?, ?) ON CONFLICT(chat, uid) DO UPDATE SET p = MAX(0, p + excluded.p), n = excluded.n').bind(chat, r.id, nm(r), n).run()
      const v = await d.prepare('SELECT p FROM n2_pts WHERE chat = ? AND uid = ?').bind(chat, r.id).first()
      await say(env, m, `⭐ ${link(r)}: ${n > 0 ? '+' : ''}${fa(n)} امتیاز · موجودی: <b>${fa(v ? v.p : 0)}</b>`); return true
    }
    const me = await d.prepare('SELECT p FROM n2_pts WHERE chat = ? AND uid = ?').bind(chat, u.id).first(), top = (await d.prepare('SELECT n, p FROM n2_pts WHERE chat = ? ORDER BY p DESC LIMIT 5').bind(chat).all()).results || []
    await say(env, m, `⭐ <b>باشگاه مشتریان</b>\nامتیاز تو: <b>${fa(me ? me.p : 0)}</b>\n\n` + (top.length ? top.map((x, i) => `${['🥇', '🥈', '🥉'][i] || '•'} ${esc(x.n)} — ${fa(x.p)}`).join('\n') : '') + '\n\nفروشنده: روی پیام مشتری <code>/points 50</code> (یا ‎-50 برای خرج امتیاز)')
    return true
  }
  if (cmd === 'satisfy') {
    if (priv) return false
    await say(env, m, await rateText(d, chat), [[1, 2, 3, 4, 5].map(v => B('⭐'.repeat(v), 'n2:rt:' + v)).slice(0, 3), [4, 5].map(v => B('⭐'.repeat(v), 'n2:rt:' + v))])
    return true
  }
  if (cmd === 'shopinfo') {
    const k = 'shop:' + chat
    if (arg) { if (!(await admin())) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true } await kput(d, k, arg.slice(0, 800)) }
    const v = await kget(d, k)
    await say(env, m, v ? '🏪 <b>اطلاعات فروشگاه</b>\n\n' + esc(v) : '🏪 هنوز ثبت نشده. ادمین: <code>/shopinfo ساعت کاری: ۱۰ تا ۲۲ | آدرس: … | تلفن: …</code>\nمشتری: «ساعت کاری فروشگاه»')
    return true
  }
  if (cmd === 'backup') {
    if (priv) return false
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const s = await ghGet(env, chat), fd = new FormData()
    fd.append('chat_id', String(u.id)); fd.append('caption', `🗄 پشتیبان تنظیمات «${m.chat.title || ''}» — برای برگرداندن، این فایل را در همان گروه بفرست و روی آن /restore بزن.`); fd.append('document', new Blob([JSON.stringify({ v2fall: 1, chat, at: now(), s }, null, 1)], { type: 'application/json' }), 'v2fall-settings.json')
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendDocument`, { method: 'POST', body: fd }).then(x => x.json()).catch(() => null)
    await say(env, m, r && r.ok ? '🗄 فایل پشتیبان در پیوی‌ات است.' : '🗄 اول ربات را در پیوی استارت کن.'); return true
  }
  if (cmd === 'restore') {
    if (priv) return false
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const doc = m.reply_to_message && m.reply_to_message.document; if (!doc) { await say(env, m, 'روی فایل v2fall-settings.json ریپلای کن و /restore بزن.'); return true }
    const b = await tgFile(env, doc.file_id, 200000); let j = null; try { j = JSON.parse(new TextDecoder().decode(b)) } catch (e) {}
    if (!j || j.v2fall !== 1 || !j.s || typeof j.s !== 'object') { await say(env, m, 'این فایل پشتیبان V2Fall نیست.'); return true }
    await ghSave(env, chat, j.s); await say(env, m, '✅ تنظیمات برگردانده شد. ببین: /panel'); return true
  }
  return false
}
async function rateText(d, chat) {
  const r = await d.prepare('SELECT AVG(v) AS a, COUNT(*) AS n FROM n2_rate WHERE chat = ?').bind(chat).first()
  return `⭐ <b>رضایت مشتری‌ها</b>\nاز خرید و برخورد ما چقدر راضی بودی؟\n\n${r && r.n ? `میانگین: <b>${fa(+r.a.toFixed(1))} از ۵</b> (${fa(r.n)} نظر)` : 'هنوز نظری ثبت نشده.'}`
}

export async function n2Cb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'n2') return false
  const { env } = ctx, msg = c.message, u = c.from, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!msg) return ans(), true
  const chat = msg.chat.id
  if (p[1] === 'wa') { const s = await load(env, 'wa' + chat); if (!s) return ans('بازی تمام شده'), true; if (u.id === s.t) return ans('تو نباید ببینی! 🙈', true), true; return ans('🤫 ' + s.w, true), true }
  if (p[1] === 'mk') { const ok = p[2] === p[3]; if (ok && !(await rlOver('mk:' + msg.message_id, 1, 600))) { await addPts(env, chat, [[u.id, nm(u), 1]], 'mathkid'); await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: `🧮 ${esc(msg.text.split('\n')[1] || '')} → <b>${fa(+p[3])}</b>\n✅ ${esc(nm(u))} زودتر درست زد (+۱) · بعدی: «حساب ذهنی»` }) } return ans(ok ? '✅ درسته!' : '❌ نه'), true }
  if (p[1] === 'rt') { const d = await db(env); await d.prepare('INSERT OR REPLACE INTO n2_rate (chat, uid, v, at) VALUES (?, ?, ?, ?)').bind(chat, u.id, +p[2], now()).run(); await ans('ممنون از نظرت 🙏'); await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: await rateText(d, chat), reply_markup: msg.reply_markup }); return true }
  await ans(); return true
}

// group messages: word building answers, «من … هستم؟» guesses
export async function n2Msg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, raw = String(m.text || '').trim(); if (!raw || raw.startsWith('/') || raw.length > 40) return false
  const t = norm(raw)
  if (/^[\u0621-\u06cc]{3,12}$/.test(t)) {
    const s0 = await load(env, 'wb' + chat)
    if (s0 && Date.now() - s0.at < 180000) {
      const pool = s0.L.slice(); if (![...t].every(ch => { const i = pool.indexOf(ch); if (i < 0) return false; pool.splice(i, 1); return true })) return false
      if (s0.found[t]) return false
      const full = t === s0.w, pts = full ? 10 : t.length
      const { r } = await mutate(env, 'wb' + chat, s => { if (s.found[t]) return false; s.found[t] = nm(u); return true })
      if (r !== true) return false
      await addPts(env, chat, [[u.id, nm(u), pts]], 'wordbuild')
      await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: full ? '🏆' : '👍' }] })
      if (full) { await drop(env, 'wb' + chat); await call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `🏆 <b>${esc(nm(u))}</b> کلمه‌ی کامل را پیدا کرد: «${esc(s0.w)}» (+۱۰)\nکلمه‌های پیداشده: ${Object.keys(s0.found).concat(t).map(esc).join('، ')}` }) }
      return true
    }
  }
  const g = /^من (.{2,30}) هستم[؟?]*$/.exec(raw)
  if (g) {
    const s = await load(env, 'wa' + chat); if (!s || s.t !== u.id) return false
    if (norm(g[1]) === norm(s.w)) { await drop(env, 'wa' + chat); await addPts(env, chat, [[u.id, nm(u), 5]], 'whoami'); await call(env, 'sendMessage', Object.assign({ chat_id: chat, parse_mode: 'HTML', text: `🎉 درسته! تو <b>${esc(s.w)}</b> بودی (+۵)` }, rp(m))) }
    else await call(env, 'sendMessage', Object.assign({ chat_id: chat, text: '❌ نه! بیشتر بپرس.' }, rp(m)))
    return true
  }
  return false
}
