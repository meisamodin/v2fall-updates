// ⚡ Quick helpers and small games (round 31k–31n):
//  «۱۵ درصد تخفیف ۲.۳ میلیون؟» / «۲۰ درصد ۵۰۰ هزار»  — percent sums in words
//  «نمودار: شنبه 5، یکشنبه 8، …»                      — a chart picture from text (QuickChart)
//  /burn 60 متن                                       — the bot reposts the text and removes it (and the original) after N seconds
//  «امنیت تلگرام» · «اکانتم هک شد»                    — the right steps, offline
//  /wheel پیتزا، کباب، سوشی («گردونه: …»)              — a spinning decision wheel
//  /deepq («سوال عمیق»)                               — tonight's deep question for the group
//  /wrapped («سال ما» / «گروه ما در یک نگاه»)          — the group's last 90 days in numbers, like Wrapped
//  /mastermind («مسترمایند»)                          — guess the hidden four-colour code
//  /race («مسابقه اسب»)                               — an emoji horse race; pick a horse, points only, never money
import { rlOver } from './rl.js'
import { load, save, mutate, drop, addPts, later } from './games.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫/]/g, '.').replace(/[٬,](?=\d{3})/g, '')
const pick = a => a[Math.floor(Math.random() * a.length)]
const B = (text, data) => ({ text, callback_data: data })
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const sleep = ms => new Promise(r => setTimeout(r, ms))

const UNIT = { میلیارد: 1e9, میلیون: 1e6, ملیون: 1e6, هزار: 1e3, تومان: 1, تومن: 1 }
const num = s => { const m = /(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|ملیون|هزار|تومان|تومن)?/.exec(en(s)); return m ? +m[1] * (UNIT[m[2]] || 1) : NaN }
const money = n => n >= 1e9 ? fa(+(n / 1e9).toFixed(3)) + ' میلیارد' : n >= 1e6 ? fa(+(n / 1e6).toFixed(3)) + ' میلیون' : n >= 1e3 ? fa(+(n / 1e3).toFixed(2)) + ' هزار' : fa(+n.toFixed(2))

export const QUICK_CMDS = ['burn', 'wheel', 'deepq', 'wrapped', 'mastermind', 'race']
export function quickWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  let m = /^([\d۰-۹.٫/]+)\s*(?:درصد|٪|%)\s*(تخفیف|سود|مالیات|افزایش|کاهش|اضافه|کم|از)?\s*(?:روی|از)?\s*([\d۰-۹.٫,٬]+\s*(?:میلیارد|میلیون|ملیون|هزار|تومان|تومن)?)\s*(?:چقدر|چند|چنده|میشه|می ?شود)?\s*(?:میشه|می ?شود)?[؟?]*$/.exec(t)
  if (m) return ['percent', [m[1], m[2] || '', m[3]]]
  if (/^نمودار[:：]\s*\S/.test(t)) return ['chart', t.replace(/^نمودار[:：]\s*/, '')]
  if (/^(امنیت (اکانت|حساب)? ?تلگرام|تلگرامم امنه[؟?]*)$/.test(t)) return ['tgsafe', '']
  if (/^(اکانتم|حسابم|تلگرامم|اینستام|اینستاگرامم|ایمیلم|جیمیلم) هک شد[!.؟?]*$/.test(t)) return ['hacked', t]
  if (/^(گردونه|چرخونه)[:：]\s*\S/.test(t)) return ['wheel', t.replace(/^(گردونه|چرخونه)[:：]\s*/, '')]
  if (/^سوال ?(ی )?عمیق$|^سؤال ?(ی )?عمیق$/.test(t)) return ['deepq', '']
  if (/^(سال ما|گروه ما در یک نگاه|کارنامه ?(ی )?گروه)$/.test(t)) return ['wrapped', '']
  if (/^مستر ?مایند$/.test(t)) return ['mastermind', '']
  if (/^مسابقه ?(ی )?اسب$/.test(t)) return ['race', '']
  return null
}

const DEEP = ['بهترین خاطره‌ی بچگی‌ات چیه؟', 'اگه می‌تونستی یه نامه به خود ده سال پیشت بنویسی، اولین جمله‌اش چی بود؟', 'چه چیزی هست که دیر فهمیدی ولی کاش زودتر می‌فهمیدی؟', 'آخرین باری که واقعاً به خودت افتخار کردی کی بود؟',
  'یه آدم معمولی که زندگیت رو عوض کرد کی بود؟', 'اگه فردا هیچ ترسی نداشتی، چه کاری می‌کردی؟', 'یه عادت کوچیک که حالت رو خوب می‌کنه چیه؟', 'کدوم کتاب، فیلم یا آهنگ یه جایی از زندگیت رو نجات داد؟', 'از کدوم اشتباهت بیشتر از همه یاد گرفتی؟',
  'اگه یه روز کامل وقت آزاد و پول داشتی، چطوری می‌گذروندیش؟', 'چه چیزی تو این گروه هست که بیرون پیدا نمی‌کنی؟', 'یه حرف خوب که یه نفر بهت زد و هیچ‌وقت یادت نرفت؟', 'به نظرت خوشبختی تو یه جمله یعنی چی؟', 'بزرگ‌ترین شجاعتی که تا حالا کردی چی بود؟',
  'اگه می‌تونستی یه مهارت رو یه شبه یاد بگیری، کدوم بود؟', 'چه کسی رو باید امروز ازش تشکر کنی ولی هنوز نکردی؟', 'یه جای ایران که دوست داری حتماً یه بار ببینی؟', 'ده سال دیگه دوست داری کجا باشی؟', 'کوچیک‌ترین چیزی که امروز خوشحالت کرد چی بود؟', 'اگه یه قانون برای دنیا می‌نوشتی، چی بود؟']
const COLORS = ['🔴', '🟢', '🔵', '🟡', '🟣', '🟠']
const HORSES = ['🐎', '🦄', '🐴', '🦓']

export async function quickCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  if (cmd === 'percent') {
    const [p0, kind, base0] = arg, p = +en(p0), base = num(base0)
    if (!(p >= 0) || !(base > 0)) return false
    const part = base * p / 100, down = /تخفیف|کاهش|کم/.test(kind), up = /سود|مالیات|افزایش|اضافه/.test(kind)
    await say(env, m, `🧮 ${fa(p)}٪ از ${money(base)} = <b>${money(part)}</b>` + (down ? `\nبعد از ${kind}: <b>${money(base - part)}</b>` : up ? `\nبا ${kind}: <b>${money(base + part)}</b>` : `\n${fa(p)}٪ کمتر: ${money(base - part)} · ${fa(p)}٪ بیشتر: ${money(base + part)}`))
    return true
  }
  if (cmd === 'chart') {
    const pts = String(arg).split(/[،,\n؛]+/).map(x => { const mm = /^(.+?)[\s:：=]+([\d۰-۹.٫,٬]+)\s*$/.exec(x.trim()); return mm ? [mm[1].trim().slice(0, 16), +en(mm[2])] : null }).filter(Boolean).slice(0, 24)
    if (pts.length < 2) { await say(env, m, '📊 بنویس: «نمودار: شنبه 5، یکشنبه 8، دوشنبه 3»'); return true }
    const cfg = { type: 'bar', data: { labels: pts.map(p => p[0]), datasets: [{ data: pts.map(p => p[1]), backgroundColor: '#4f8cff' }] }, options: { legend: { display: false }, scales: { yAxes: [{ ticks: { beginAtZero: true } }] } } }
    const url = 'https://quickchart.io/chart?w=800&h=450&bkg=white&f=png&c=' + encodeURIComponent(JSON.stringify(cfg))
    const tot = pts.reduce((a, p) => a + p[1], 0), mx = pts.reduce((a, p) => p[1] > a[1] ? p : a)
    const r = await call(env, 'sendPhoto', Object.assign({ chat_id: chat, photo: url, caption: `📊 جمع: ${fa(tot)} · میانگین: ${fa(+(tot / pts.length).toFixed(1))} · بیشترین: ${mx[0]} (${fa(mx[1])})` }, rp(m)))
    if (!r || !r.ok) await say(env, m, 'الان نمودار ساخته نشد؛ دوباره بزن.')
    return true
  }
  if (cmd === 'burn') {
    const mm = /^([\d۰-۹]{1,4})\s+([\s\S]{1,1500})$/.exec(String(arg).trim())
    if (!mm) { await say(env, m, '🔥 بنویس: <code>/burn 60 متن</code> — متن را می‌گذارم و بعد از ۶۰ ثانیه (حداکثر یک ساعت) پاکش می‌کنم؛ پیام خودت هم پاک می‌شود.'); return true }
    const sec = Math.max(10, Math.min(3600, +en(mm[1])))
    await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
    const r = await call(env, 'sendMessage', Object.assign({ chat_id: chat, parse_mode: 'HTML', text: `🔥 <b>${esc(u.first_name || '')}</b> (تا ${fa(sec)} ثانیه):\n<tg-spoiler>${esc(mm[2])}</tg-spoiler>` }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {}))
    if (r && r.ok && env.STATS) { try { await env.STATS.prepare('CREATE TABLE IF NOT EXISTS adel (chat INTEGER, mid INTEGER, at INTEGER)').run(); await env.STATS.prepare('INSERT INTO adel (chat, mid, at) VALUES (?, ?, ?)').bind(chat, r.result.message_id, Date.now() + sec * 1000).run() } catch (e) {} }
    if (sec <= 25 && r && r.ok && ctx.waitUntil) ctx.waitUntil(sleep(sec * 1000).then(() => call(env, 'deleteMessage', { chat_id: chat, message_id: r.result.message_id })))
    return true
  }
  if (cmd === 'tgsafe') {
    await say(env, m, '🔐 <b>امنیت حساب تلگرام در ۵ قدم</b>\n\n1️⃣ <b>رمز دو مرحله‌ای</b>: تنظیمات › حریم خصوصی و امنیت › تأیید دو مرحله‌ای — یک رمز بگذار و ایمیل بازیابی بده.\n2️⃣ <b>نشست‌های فعال</b>: تنظیمات › دستگاه‌ها — هر دستگاهی که نمی‌شناسی را «پایان» بزن.\n3️⃣ <b>شماره</b>: حریم خصوصی › شماره تلفن › «هیچ‌کس» و «چه کسانی با شماره پیدایم کنند: مخاطبین».\n4️⃣ <b>کد ورود را به هیچ‌کس نده</b>؛ حتی «پشتیبانی تلگرام». تلگرام هیچ‌وقت کد نمی‌خواهد.\n5️⃣ <b>قفل برنامه</b> (Passcode) و حذف خودکار حساب اگر مدتی نبودی.\n\nاگر هک شدی: بنویس «اکانتم هک شد»')
    return true
  }
  if (cmd === 'hacked') {
    const w = String(arg), ig = /اینستا/.test(w), mail = /ایمیل|جیمیل/.test(w)
    await say(env, m, ig ? '🚨 <b>اینستاگرام هک شد؟</b>\n1. در ایمیلت دنبال پیام «security@mail.instagram.com» بگرد و «revert this change» را بزن.\n2. در صفحه‌ی ورود: «Forgot password» › «Need more help?» — تأیید هویت با سلفی ویدیویی.\n3. بعد از برگشتن: رمز تازه، تأیید دو مرحله‌ای با برنامه (نه پیامک)، و «Login activity» را پاک کن.\n4. به دوستانت بگو اگر پیام پول یا لینک از تو گرفتند، باز نکنند.'
      : mail ? '🚨 <b>ایمیل هک شد؟</b>\n1. g.co/recover (برای جیمیل) و بازیابی با شماره یا ایمیل پشتیبان.\n2. رمز تازه و تأیید دو مرحله‌ای.\n3. Security › Your devices: همه‌ی دستگاه‌های ناشناس را بیرون کن.\n4. قانون‌های فوروارد و فیلتر ایمیل را نگاه کن؛ هکرها فوروارد مخفی می‌گذارند.\n5. رمز هر سایتی که با همین ایمیل ساختی را هم عوض کن.'
      : '🚨 <b>تلگرام هک شد؟</b>\n1. اگر هنوز روی یک دستگاه واردی: تنظیمات › دستگاه‌ها › «پایان همه‌ی نشست‌های دیگر».\n2. فوراً رمز دو مرحله‌ای بگذار یا عوضش کن و ایمیل بازیابی را چک کن.\n3. اگر بیرونت کرده‌اند: با شماره‌ات دوباره وارد شو؛ اگر رمز دو مرحله‌ای ناشناس می‌خواهد، «فراموشی رمز» را بزن تا به ایمیلت کد بیاید (یا بعد از ۷ روز حساب ریست می‌شود).\n4. به recover@telegram.org ایمیل بزن و ماجرا را بگو.\n5. به مخاطبانت خبر بده که پیام پول یا کد از طرف تو را جواب ندهند.\n\nبرای پیشگیری: «امنیت تلگرام»')
    return true
  }
  if (cmd === 'wheel') {
    const ops = String(arg).split(/[،,\n؛]+|\s+یا\s+/).map(x => x.trim()).filter(Boolean).slice(0, 12)
    if (ops.length < 2) { await say(env, m, '🎡 بنویس: <code>/wheel پیتزا، کباب، سوشی</code> یا «گردونه: …»'); return true }
    const r = await say(env, m, '🎡 می‌چرخد…\n\n' + ops.map(o => '▫️ ' + esc(o)).join('\n'))
    if (r && r.ok) {
      const win = Math.floor(Math.random() * ops.length), mid = r.result.message_id, steps = [0, 1, 2, 3].map(i => (win + ops.length * 3 - (3 - i) * 1) % ops.length)
      for (const s of steps.slice(0, 3)) { await sleep(700); await call(env, 'editMessageText', { chat_id: chat, message_id: mid, parse_mode: 'HTML', text: '🎡 می‌چرخد…\n\n' + ops.map((o, i) => (i === s ? '👉 ' : '▫️ ') + esc(o)).join('\n') }) }
      await sleep(900)
      await call(env, 'editMessageText', { chat_id: chat, message_id: mid, parse_mode: 'HTML', text: `🎡 <b>${esc(ops[win])}</b> انتخاب شد! 🎉\n\n` + ops.map((o, i) => (i === win ? '✅ ' : '▫️ ') + esc(o)).join('\n') })
    }
    return true
  }
  if (cmd === 'deepq') { await say(env, m, '🌙 <b>سؤال عمیق امشب</b>\n\n' + pick(DEEP) + '\n\n<i>هر کس دوست دارد جواب بدهد؛ سؤال بعدی: /deepq</i>'); return true }
  if (cmd === 'wrapped') {
    if (priv) { await say(env, m, 'این برای گروه‌هاست.'); return true }
    if (await rlOver('wrapped:' + chat, 2, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
    const d = env.STATS; if (!d) return false
    const since = now() - 90 * 86400
    const q = async (sql, ...b) => ((await d.prepare(sql).bind(...b).all().catch(() => ({ results: [] }))).results) || []
    const [[tot], top, hours, days, words] = await Promise.all([
      q('SELECT COUNT(*) AS n, COUNT(DISTINCT uid) AS p, MIN(at) AS a FROM gmsg WHERE chat = ? AND at > ? AND bot = 0', chat, since),
      q('SELECT MAX(n) AS n, COUNT(*) AS k FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY uid ORDER BY k DESC LIMIT 5', chat, since),
      q('SELECT CAST(((at + 12600) % 86400) / 3600 AS INTEGER) AS h, COUNT(*) AS k FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY h ORDER BY k DESC LIMIT 1', chat, since),
      q('SELECT CAST((at + 12600) / 86400 AS INTEGER) AS d, COUNT(*) AS k FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY d ORDER BY k DESC LIMIT 1', chat, since),
      q("SELECT t FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 AND length(t) > 3 ORDER BY RANDOM() LIMIT 1500", chat, since)])
    if (!tot || tot.n < 50) { await say(env, m, '📊 هنوز داده‌ی کافی نیست (دست‌کم ۵۰ پیام).'); return true }
    const STOP = new Set('و در به از که این را با هم برای یه یک تو من ما شما اون آن هست است بود شد می نمی ها های رو چی چه کی کجا ولی اگه اگر هم دیگه خیلی همه یا تا بعد قبل الان باشه داره دارم ندارم نه آره اره سلام مرسی ممنون'.split(' '))
    const wc = new Map(); for (const r of words) for (const w of String(r.t).replace(/[^\u0600-\u06ffa-zA-Z\s]/g, ' ').split(/\s+/)) { if (w.length < 3 || STOP.has(w)) continue; wc.set(w, (wc.get(w) || 0) + 1) }
    const tw = [...wc].sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0])
    const dd = days[0] ? new Date(days[0].d * 86400000).toISOString().slice(0, 10) : ''
    await say(env, m, `🎁 <b>گروه ما در یک نگاه</b> (۹۰ روز اخیر)\n\n💬 ${fa(tot.n)} پیام از ${fa(tot.p)} نفر\n` + (top.length ? '🏆 پرحرف‌ها: ' + top.map((x, i) => `${['🥇', '🥈', '🥉', '4️⃣', '5️⃣'][i]} ${esc(x.n)}`).join(' ') + '\n' : '') + (hours[0] ? `⏰ شلوغ‌ترین ساعت: ${fa(hours[0].h)} تا ${fa((hours[0].h + 1) % 24)}\n` : '') + (dd ? `📅 پرحرف‌ترین روز: ${dd} (${fa(days[0].k)} پیام)\n` : '') + (tw.length ? `🔤 کلمه‌های پرتکرار: ${tw.map(esc).join('، ')}\n` : '') + '\nجزئیات بیشتر: /mystats · /top15 · /streaks')
    return true
  }
  if (cmd === 'mastermind') {
    if (priv) { await say(env, m, 'این بازی گروهی است.'); return true }
    if (/^(stop|پایان)$/.test(String(arg).trim())) { const s = await load(env, 'mm' + chat); await drop(env, 'mm' + chat); await say(env, m, s ? '🛑 تمام شد. رمز این بود: ' + s.code.join('') : 'بازی‌ای در جریان نیست.'); return true }
    const code = Array.from({ length: 4 }, () => pick(COLORS.slice(0, 5)))
    await save(env, 'mm' + chat, { code, n: 0, at: Date.now() })
    await say(env, m, `🧠 <b>مسترمایند</b>\nیک رمز ۴ رنگی ساختم از: ${COLORS.slice(0, 5).join('')}\nحدست را با ۴ ایموجی بفرست، مثلاً 🔴🟢🔵🟡\n✅ = رنگ درست جای درست · ⚪ = رنگ درست جای غلط\nاولین کسی که رمز را پیدا کند ۵ امتیاز می‌گیرد. پایان: <code>/mastermind stop</code>`)
    return true
  }
  if (cmd === 'race') {
    if (priv) { await say(env, m, 'این بازی گروهی است.'); return true }
    const id = 'rc' + chat
    const s = await load(env, id); if (s && Date.now() - s.at < 60000) { await say(env, m, 'یک مسابقه در جریان است.'); return true }
    await save(env, id, { at: Date.now(), bets: {} })
    const r = await say(env, m, '🏇 <b>مسابقه‌ی اسب</b> — اسبت را انتخاب کن! (۲۰ ثانیه)\nبرنده ۳ امتیاز می‌گیرد؛ فقط امتیاز، هیچ پولی در کار نیست.', [HORSES.map((h, i) => B(h, 'qk:rb:' + i))])
    if (r && r.ok) later(ctx, { g: 'nxrace', chat, mid: r.result.message_id }, Date.now() + 20000)
    return true
  }
  return false
}

export async function raceRun(env, chat, mid) {
  const id = 'rc' + chat, s = await load(env, id); if (!s) return
  const pos = [0, 0, 0, 0], L = 12, draw = () => HORSES.map((h, i) => '🏁' + '·'.repeat(Math.max(0, L - pos[i])) + h + '·'.repeat(Math.min(L, pos[i]))).join('\n')
  let win = -1
  for (let k = 0; k < 6 && win < 0; k++) {
    for (let i = 0; i < 4; i++) pos[i] += 1 + Math.floor(Math.random() * 3)
    const lead = Math.max(...pos); if (lead >= L) win = pos.indexOf(lead)
    await call(env, 'editMessageText', { chat_id: chat, message_id: mid, text: '🏇 مسابقه!\n\n' + draw() })
    await sleep(900)
  }
  if (win < 0) win = pos.indexOf(Math.max(...pos))
  await drop(env, id)
  const winners = Object.entries(s.bets).filter(([, b]) => b[1] === win)
  if (winners.length) await addPts(env, chat, winners.map(([uid, b]) => [+uid, b[0], 3]), 'race')
  await call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `🏆 <b>${HORSES[win]} برنده شد!</b>\n` + (winners.length ? '🎉 ' + winners.map(([, b]) => esc(b[0])).join('، ') + ' +۳ امتیاز' : 'کسی روی این اسب نبود 😅') + '\n\nدوباره: /race' })
}

export async function quickCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'qk') return false
  const { env } = ctx, chat = c.message.chat.id, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (p[1] === 'rb') {
    const { s } = await mutate(env, 'rc' + chat, s => { if (Date.now() - s.at > 20000) return false; s.bets[c.from.id] = [String(c.from.first_name || '').slice(0, 18), +p[2]] })
    await ans(s && Date.now() - s.at <= 20000 ? `اسبت: ${HORSES[+p[2]]}` : 'دیر شد؛ مسابقه شروع شده', !s); return true
  }
  await ans(); return true
}

// group messages: mastermind guesses
export async function quickMsg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, t = String(m.text || '').trim()
  if (!t || t.length > 20 || t.startsWith('/')) return false
  const g = [...t].filter(ch => COLORS.includes(ch)); if (g.length !== 4 || [...t.replace(/\s/g, '')].length !== 4) return false
  const s0 = await load(env, 'mm' + chat); if (!s0) return false
  if (Date.now() - s0.at > 3600e3) { await drop(env, 'mm' + chat); return false }
  const code = s0.code, ok = g.filter((x, i) => x === code[i]).length
  const left = code.filter((x, i) => g[i] !== x), rest = g.filter((x, i) => code[i] !== x)
  let near = 0; for (const x of rest) { const k = left.indexOf(x); if (k >= 0) { near++; left.splice(k, 1) } }
  const { s } = await mutate(env, 'mm' + chat, s => { s.n++ })
  if (ok === 4) {
    await drop(env, 'mm' + chat)
    await addPts(env, chat, [[m.from.id, String(m.from.first_name || '').slice(0, 18), 5]], 'mastermind')
    await call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `🎉 <b>${esc(m.from.first_name || '')}</b> رمز را پیدا کرد: ${code.join('')} (بعد از ${fa((s && s.n) || 1)} حدس) +۵`, reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
  } else await call(env, 'sendMessage', { chat_id: chat, text: `${g.join('')}  →  ${'✅'.repeat(ok)}${'⚪'.repeat(near)}${ok + near ? '' : '❌'}`, reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
  return true
}
