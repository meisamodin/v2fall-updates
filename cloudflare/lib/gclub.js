// Round 30 group features for @v2fallbot (roadmap 88–108):
//  📸 photo contest · 📅 today's occasions · 🧩 daily riddle · 🎖 badges · 🔗 who brought whom · 🍅 group pomodoro · 🪪 /me
//  ☕ wake the group · 📆 events with RSVP · 💡 suggestion box · 🎓 class mode (roll call, homework) · 🛒 group market
//  👀 «what did I miss» · 📚 group library · 🌉 sister groups · 🎉 anniversary · 🕌 prayer times · 🏆 tournaments (RPS)
//  🎙 Q&A sessions · 🌡 group mood · 🎯 shared goal
// Settings of a group: KV gc:<chat>; the list of groups with daily features: KV gc:chats. Busy data in D1.
import { isAdmin } from './groupbot.js'
import { runChain } from './llm.js'
import { load, save, mutate, addPts } from './games.js'
import { proDb } from './gpro.js'
import { g2j } from './gfun.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && (u.first_name || u.username)) || 'کاربر').replace(/[\u200e\u200f]/g, '').slice(0, 20)
const link = (id, n) => `<a href="tg://user?id=${id}">${esc(n)}</a>`
const now = () => Date.now()
const rid = n => Math.random().toString(36).slice(2, 2 + (n || 8))
const pick = a => a[Math.floor(Math.random() * a.length)]
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const teh = () => { const d = new Date(now() + 3.5 * 3600e3); return { d, day: d.toISOString().slice(0, 10), h: d.getUTCHours(), m: d.getUTCMinutes(), wd: d.getUTCDay() } }
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const msgLink = (chat, mid) => `https://t.me/c/${String(chat).replace(/^-100/, '')}/${mid}`

// ---- settings and storage ----
async function cfg(env, chat) { try { return JSON.parse(await env.CODES.get('gc:' + chat) || '{}') } catch (e) { return {} } }
async function cfgSet(env, chat, f) {
  const c = Object.assign(await cfg(env, chat), f); await env.CODES.put('gc:' + chat, JSON.stringify(c))
  let l = {}; try { l = JSON.parse(await env.CODES.get('gc:chats') || '{}') } catch (e) {}
  const on = !!(c.occ || c.wake || c.rdaily || c.anniv || c.mood || c.azan || c.contest)
  if (on !== !!l[chat]) { if (on) l[chat] = 1; else delete l[chat]; await env.CODES.put('gc:chats', JSON.stringify(l)) }
  return c
}
let CT = false
async function cdb(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!CT) {
    await d.batch([
      d.prepare('CREATE TABLE IF NOT EXISTS clib (chat INTEGER, mid INTEGER, kind TEXT, name TEXT, t INTEGER, PRIMARY KEY (chat, mid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS cmkt (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, mid INTEGER, uid INTEGER, n TEXT, item TEXT, price TEXT, city TEXT, contact TEXT, t INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS csug (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, mid INTEGER, uid INTEGER, n TEXT, t TEXT, up INTEGER, dn INTEGER, st TEXT, v TEXT, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS cmood (chat INTEGER, day TEXT, uid INTEGER, v INTEGER, PRIMARY KEY (chat, day, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS cfirst (chat INTEGER, uid INTEGER, n TEXT, t INTEGER, PRIMARY KEY (chat, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS cinv (chat INTEGER, uid INTEGER, n TEXT, link TEXT, j INTEGER, l INTEGER, PRIMARY KEY (chat, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS clast (chat INTEGER PRIMARY KEY, t INTEGER)'),
    ])
    CT = true
  }
  return d
}
const once = async (key, ttl) => { const k = new Request('https://mem.v2fall.internal/gc/' + key); try { if (await caches.default.match(k)) return false; await caches.default.put(k, new Response('1', { headers: { 'Cache-Control': 'max-age=' + ttl } })) } catch (e) {} return true }

// ================= 📅 occasions (Jalali month-day → text) =================
const OCC = { '1-1': '🌷 نوروز، آغاز سال نو', '1-2': '🌷 عید نوروز', '1-3': '🌷 عید نوروز', '1-4': '🌷 عید نوروز', '1-12': '🗳 روز جمهوری اسلامی', '1-13': '🌳 سیزده‌به‌در، روز طبیعت', '2-1': '📜 روز بزرگداشت سعدی', '2-25': '📜 روز بزرگداشت فردوسی', '3-14': '📅 رحلت امام خمینی', '3-15': '📅 قیام ۱۵ خرداد', '4-1': '☀️ آغاز تابستان', '5-8': '📜 روز بزرگداشت سهروردی', '6-1': '🩺 روز بزرگداشت ابن‌سینا، روز پزشک', '6-27': '📜 روز شعر و ادب فارسی (شهریار)', '7-1': '🍂 آغاز پاییز و بازگشایی مدارس', '7-8': '📜 روز بزرگداشت مولوی', '7-16': '👶 روز کودک', '7-20': '📜 روز بزرگداشت حافظ', '8-7': '🏛 روز کوروش بزرگ', '9-16': '🎓 روز دانشجو', '9-30': '🍉 شب یلدا', '10-1': '❄️ آغاز زمستان', '11-22': '🇮🇷 پیروزی انقلاب اسلامی', '12-14': '🌿 روز احسان و نیکوکاری', '12-15': '🌳 روز درختکاری', '12-29': '🇮🇷 روز ملی شدن صنعت نفت' }
const JM = ['', 'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
const WD = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']
function occText() {
  const { d } = teh(), j = g2j(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()), o = OCC[j[1] + '-' + j[2]]
  const isl = new Intl.DateTimeFormat('fa-IR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d)
  const nw = j2gDays(j)
  return `🗓 <b>${WD[d.getUTCDay()]} ${fa(j[2])} ${JM[j[1]]} ${String(fa(j[0])).replace(/٬/g, '')}</b>\n🌍 ${d.toISOString().slice(0, 10)} · 🌙 ${isl}${o ? '\n\n' + o : ''}${nw ? `\n\n⏳ ${fa(nw)} روز تا نوروز` : ''}${j[1] === 9 && j[2] === 30 ? '\n\n🍉 یلدا مبارک! بلندترین شب سال را کنار هم خوش باشید.' : ''}`
}
const j2gDays = j => { const left = (12 - j[1]) * 30 + (30 - j[2]); return j[1] >= 11 ? Math.max(0, left) + 1 : 0 }

// ================= 🧩 riddles =================
const RIDDLES = [['آن چیست که هر چه از آن برداری بزرگ‌تر می‌شود؟', 'چاله'], ['آن چیست که دندان دارد ولی نمی‌خورد؟', 'شانه'], ['آن چیست که پا ندارد ولی راه می‌رود؟', 'ساعت'], ['آن چیست که هرچه بیشتر خشک کند خیس‌تر می‌شود؟', 'حوله'], ['آن چیست که سوراخ‌سوراخ است ولی آب را نگه می‌دارد؟', 'اسفنج'], ['آن چیست که گردن دارد ولی سر ندارد؟', 'بطری'], ['آن چیست که یک چشم دارد ولی نمی‌بیند؟', 'سوزن'], ['آن چیست که بی‌بال پرواز می‌کند و بی‌چشم گریه می‌کند؟', 'ابر'], ['آن چیست که اگر اسمش را بگویی می‌شکند؟', 'سکوت'], ['آن چیست که همیشه می‌آید ولی هیچ‌وقت نمی‌رسد؟', 'فردا'], ['آن چیست که کلید دارد ولی قفلی باز نمی‌کند؟', 'پیانو'], ['آن چیست که شب و روز می‌دود ولی از جایش تکان نمی‌خورد؟', 'رودخانه'], ['پدر مریم پنج دختر دارد: ننه، نینی، نونو، نانا… اسم پنجمی چیست؟', 'مریم'], ['آن چیست که برای استفاده باید اول بشکنی‌اش؟', 'تخم مرغ'], ['آن چیست که هر چه بیشتر باشد کمتر می‌بینی؟', 'تاریکی'], ['آن چیست که شهر دارد ولی خانه ندارد، رود دارد ولی آب ندارد؟', 'نقشه'], ['آن چیست که دست دارد ولی نمی‌تواند دست بزند؟', 'ساعت'], ['آن چیست که پر از سوراخ است ولی محکم است؟', 'تور'], ['آن چیست که سرش بالا می‌رود و دمش پایین؟', 'بادبادک'], ['آن چیست که هرکس دارد ولی دیگران بیشتر از خودش استفاده‌اش می‌کنند؟', 'اسم'], ['آن چیست که ده انگشت دارد ولی گوشت و استخوان ندارد؟', 'دستکش'], ['آن چیست که هر روز صبح بلند می‌شود و هر شب می‌خوابد؟', 'خورشید'], ['آن چیست که با یک پا راه می‌رود و دهانش روی سرش است؟', 'عصا'], ['آن چیست که دهان دارد ولی حرف نمی‌زند، بستر دارد ولی نمی‌خوابد؟', 'رودخانه'], ['آن چیست که هر چه بخوری سیر نمی‌شوی؟', 'غم'], ['آن چیست که در زمستان گرم است و در تابستان سرد؟', 'زیرزمین'], ['آن چیست که بالا می‌رود ولی هیچ‌وقت پایین نمی‌آید؟', 'سن'], ['آن چیست که دارای یک سر و یک دم است ولی بدن ندارد؟', 'سکه'], ['آن چیست که هرچه بزرگ‌تر شود سبک‌تر است؟', 'بادکنک'], ['آن چیست که پر است از کلید ولی هیچ دری را باز نمی‌کند؟', 'کیبورد']]
const norm = s => String(s || '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u0652\u200c\s‌]+/g, '').replace(/^(یک|یه)/, '').trim()
async function riddleNew(env, chat, th) {
  const r = pick(RIDDLES), s = { q: r[0], a: r[1], at: now(), by: 0 }
  await env.CODES.put('gcrd:' + chat, JSON.stringify(s), { expirationTtl: 86400 })
  await say(env, chat, `🧩 <b>معمای امروز</b>\n\n${esc(r[0])}\n\nجوابت را همین‌جا بنویس؛ اولین جواب درست ۵ امتیاز می‌گیرد.`, [[B('💡 راهنما', 'gc:rh')]], th ? { message_thread_id: th } : {})
}

// ================= 🕌 prayer times =================
const CITY_EN = { تهران: 'Tehran', مشهد: 'Mashhad', اصفهان: 'Isfahan', شیراز: 'Shiraz', تبریز: 'Tabriz', اهواز: 'Ahvaz', کرج: 'Karaj', قم: 'Qom', کرمانشاه: 'Kermanshah', رشت: 'Rasht', ارومیه: 'Urmia', زاهدان: 'Zahedan', کرمان: 'Kerman', همدان: 'Hamadan', یزد: 'Yazd', اردبیل: 'Ardabil', بندرعباس: 'Bandar Abbas', اراک: 'Arak', زنجان: 'Zanjan', سنندج: 'Sanandaj', قزوین: 'Qazvin', خرم‌آباد: 'Khorramabad', گرگان: 'Gorgan', ساری: 'Sari', بوشهر: 'Bushehr', بیرجند: 'Birjand', ایلام: 'Ilam', شهرکرد: 'Shahr-e Kord', یاسوج: 'Yasuj', سمنان: 'Semnan', بجنورد: 'Bojnurd', کیش: 'Kish' }
async function azanText(city) {
  const c = Object.keys(CITY_EN).find(x => city.includes(x)) || 'تهران'
  try {
    const r = await fetch(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(CITY_EN[c])}&country=Iran&method=7`, { signal: AbortSignal.timeout(6000), cf: { cacheTtl: 3600 } })
    const t = (await r.json()).data.timings, f = x => String(x).slice(0, 5).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
    return `🕌 <b>اوقات شرعی ${c}</b> (امروز)\n🌄 اذان صبح: <b>${f(t.Fajr)}</b>\n🌅 طلوع: ${f(t.Sunrise)}\n☀️ اذان ظهر: <b>${f(t.Dhuhr)}</b>\n🌇 غروب: ${f(t.Sunset)}\n🌙 اذان مغرب: <b>${f(t.Maghrib)}</b>\n🌃 نیمه‌شب شرعی: ${f(t.Midnight)}\n<i>بر اساس روش ژئوفیزیک تهران؛ چند دقیقه با تقویم رسمی فرق ممکن است داشته باشد.</i>`
  } catch (e) { return '🕌 الان به سرویس اوقات شرعی دسترسی ندارم؛ کمی بعد دوباره بزن.' }
}

// ================= 🎖 badges and 🪪 /me =================
async function stats(env, chat, uid) {
  const d = env.STATS, o = { msgs: 0, xp: 0, karma: 0, quiz: 0, wordle: 0, wins: 0, inv: 0, first: 0 }
  if (!d || !d.prepare) return o
  const q = async (sql, ...a) => { try { return await d.prepare(sql).bind(...a).first() } catch (e) { return null } }
  const x = await q('SELECT xp, msgs FROM xp WHERE chat = ? AND uid = ?', chat, uid); if (x) { o.xp = x.xp || 0; o.msgs = x.msgs || 0 }
  const k = await q('SELECT k FROM karma WHERE chat = ? AND uid = ?', chat, uid); if (k) o.karma = k.k || 0
  const g = await q("SELECT SUM(CASE WHEN g = 'quiz' THEN p ELSE 0 END) AS quiz, SUM(CASE WHEN g = 'wordle' THEN p ELSE 0 END) AS wordle, SUM(CASE WHEN g NOT IN ('quiz', 'wordle', 'riddle') THEN p ELSE 0 END) AS wins, SUM(CASE WHEN g = 'riddle' THEN p ELSE 0 END) AS rid FROM game_pts WHERE chat = ? AND uid = ?", chat, uid)
  if (g) { o.quiz = g.quiz || 0; o.wordle = g.wordle || 0; o.wins = g.wins || 0; o.riddle = g.rid || 0 }
  const i = await q('SELECT j, l FROM cinv WHERE chat = ? AND uid = ?', chat, uid); if (i) o.inv = Math.max(0, (i.j || 0) - (i.l || 0))
  const f = await q('SELECT t FROM cfirst WHERE chat = ? AND uid = ?', chat, uid); if (f) o.first = f.t
  return o
}
function badges(o) {
  const b = []
  if (o.msgs >= 1000) b.push('🗣 ستون گروه'); else if (o.msgs >= 100) b.push('💬 پرحرف')
  if (o.quiz >= 500) b.push('🧠 نابغه‌ی کویز'); else if (o.quiz >= 100) b.push('❓ اهل کویز')
  if (o.wordle >= 20) b.push('🟩 استاد وردل')
  if (o.wins >= 10) b.push('🏆 قهرمان بازی‌ها'); else if (o.wins >= 3) b.push('🎮 بازیکن')
  if (o.karma >= 20) b.push('🙏 خیلی مفید'); else if (o.karma >= 5) b.push('🤝 مفید')
  if (o.inv >= 10) b.push('🔗 آورنده‌ی طلایی'); else if (o.inv >= 3) b.push('🔗 دعوت‌کننده')
  if ((o.riddle || 0) >= 25) b.push('🧩 معماحل‌کن')
  if (o.first && now() - o.first >= 365 * 864e5) b.push('🎉 قدیمی')
  return b
}

// ================= 🌡 mood =================
const MOODS = ['😄', '🙂', '😐', '😕', '😢']
// ================= 🛒 market, 💡 suggestions, 📆 events, 🎓 class, 🎙 AMA, 🎯 goal, 🏆 tournament, 🍅 study, 📸 contest =================
const HELP = `🧩 <b>قابلیت‌های گروهی تازه</b>
📸 /contest موضوع — مسابقه‌ی عکس (عکس با #مسابقه، رأی با ❤️؛ /contest end)
📅 /occasions on — تاریخ و مناسبت هر صبح
🧩 /riddle — معما (/riddle daily on هر روز)
🎖 /badges · 🪪 /me — نشان‌ها و کارت پروفایل
🔗 /invite — لینک دعوت شخصی · /inviters جدول
🍅 /focus 25 — تایمر تمرکز گروهی
☕ /wake 3 — اگر ۳ ساعت ساکت بود، شروع گفتگو
📆 /event جمعه ساعت ۸ شب کافه — قرار با «میام/شاید/نمیام»
💡 /suggest متن · /suggestions — صندوق پیشنهاد
🎓 /roll — حضور و غیاب · /homework متن — تکلیف
🛒 /sell کالا | قیمت | شهر | تماس · /market جستجو
👀 /catchup — تا من نبودم چی گفتند (در پی‌وی)
📚 /files جستجو — کتابخانه‌ی فایل‌های گروه
🌉 /sister آیدی‌گروه — گروه خواهر (#مشترک)
🎉 /anniversary on — سالگرد عضویت
🕌 /azan شهر — اوقات شرعی (/azan on شهر هر صبح)
🏆 /tournament — تورنمنت سنگ کاغذ قیچی
🎙 /ama @مهمان — جلسه‌ی پرسش و پاسخ · /question متن
🌡 /mood on — حال گروه هر شب
🎯 /goal ۵۰۰ کیلومتر دویدن · /goal +۵`
export const CLUB_CMDS = ['club', 'contest', 'occasions', 'riddle', 'badges', 'me', 'invite', 'inviters', 'focus', 'wake', 'event', 'suggest', 'suggestions', 'roll', 'homework', 'sell', 'market', 'catchup', 'files', 'sister', 'anniversary', 'azan', 'tournament', 'ama', 'question', 'mood', 'goal']
const ADMIN_ONLY = new Set(['occasions', 'wake', 'sister', 'anniversary', 'mood', 'roll', 'homework', 'ama'])

// ================= commands =================
export async function clubCmd(ctx, m, cmd, arg) {
  if (!CLUB_CMDS.includes(cmd)) return false
  const { env } = ctx, chat = m.chat.id, grp = m.chat.type !== 'private', u = m.from || {}, th = m.is_topic_message ? m.message_thread_id : 0, x = rp(m)
  arg = String(arg || '').trim()
  if (cmd === 'club') { await say(env, chat, HELP, null, x); return true }
  if (cmd === 'catchup') return catchup(ctx, m, grp)
  if (cmd === 'azan' && !/^(on|off|روشن|خاموش)/.test(arg)) { await say(env, chat, await azanText(arg), null, x); return true }
  if (!grp) { await say(env, chat, 'این مال گروه‌هاست؛ ربات را به گروهت اضافه کن. همه‌ی قابلیت‌ها: /club'); return true }
  const adminOk = () => isAdmin(env, chat, u.id)
  if (ADMIN_ONLY.has(cmd) && arg && !(await adminOk())) { await say(env, chat, 'این تنظیم مال ادمین‌هاست 🙂', null, x); return true }
  const onoff = /^(on|روشن)/.test(arg) ? true : /^(off|خاموش)/.test(arg) ? false : null
  switch (cmd) {
    case 'occasions': { if (onoff === null) { await say(env, chat, occText(), null, x); return true } await cfgSet(env, chat, { occ: onoff }); await say(env, chat, onoff ? '📅 هر صبح ساعت ۸ تاریخ و مناسبت روز این‌جا می‌آید.' : '📅 خاموش شد.', null, x); return true }
    case 'riddle': { if (/daily/.test(arg)) { if (!(await adminOk())) { await say(env, chat, 'مال ادمین‌هاست 🙂', null, x); return true } const on = !/off|خاموش/.test(arg); await cfgSet(env, chat, { rdaily: on }); await say(env, chat, on ? '🧩 هر روز ساعت ۱۸ یک معما می‌آید.' : '🧩 معمای روزانه خاموش شد.', null, x); return true } await riddleNew(env, chat, th); return true }
    case 'badges': case 'me': { const who = (m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot) ? m.reply_to_message.from : u, o = await stats(env, chat, who.id), b = badges(o)
      const lvl = Math.floor(Math.sqrt((o.xp || 0) / 50))
      await say(env, chat, cmd === 'badges' && !b.length ? '🎖 هنوز نشانی نداری. با حرف زدن، کویز، وردل، تشکر گرفتن (+) و دعوت دوستان نشان بگیر!' : `🪪 <b>${esc(nm(who))}</b>\n⭐ سطح ${fa(lvl)} · ${fa(o.xp || 0)} امتیاز · ${fa(o.msgs || 0)} پیام\n🙏 تشکر: ${fa(o.karma || 0)} · ❓ کویز: ${fa(o.quiz || 0)} · 🟩 وردل: ${fa(o.wordle || 0)} · 🏆 بُرد: ${fa(o.wins || 0)}${o.inv ? ` · 🔗 دعوت: ${fa(o.inv)}` : ''}${o.first ? `\n📆 عضو از ${new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium' }).format(new Date(o.first))}` : ''}\n\n🎖 ${b.join(' · ') || 'هنوز نشانی ندارد'}`, null, x); return true }
    case 'invite': { const d = await cdb(env); let row = d && await d.prepare('SELECT link FROM cinv WHERE chat = ? AND uid = ?').bind(chat, u.id).first()
      if (!row || !row.link) { const r = await call(env, 'createChatInviteLink', { chat_id: chat, name: ('v2f:' + u.id).slice(0, 32) }); if (!r || !r.ok) { await say(env, chat, '❗️ برای ساختن لینک دعوت، ربات باید ادمین با دسترسی «Invite users via link» باشد.', null, x); return true }
        row = { link: r.result.invite_link }; if (d) await d.prepare('INSERT INTO cinv (chat, uid, n, link, j, l) VALUES (?, ?, ?, ?, 0, 0) ON CONFLICT (chat, uid) DO UPDATE SET link = excluded.link, n = excluded.n').bind(chat, u.id, nm(u), row.link).run() }
      await say(env, chat, `🔗 لینک دعوت شخصی ${esc(nm(u))}:\n${row.link}\n\nهر کس با این لینک بیاید به حساب تو نوشته می‌شود · جدول: /inviters`, null, x); return true }
    case 'inviters': { const d = await cdb(env), l = d ? ((await d.prepare('SELECT uid, n, j, l FROM cinv WHERE chat = ? AND j > 0 ORDER BY (j - l) DESC LIMIT 10').bind(chat).all()).results || []) : []
      await say(env, chat, '🔗 <b>بهترین دعوت‌کننده‌ها</b> (فقط کسانی که مانده‌اند)\n\n' + (l.map((r, i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${link(r.uid, r.n)} — ${fa(Math.max(0, r.j - r.l))}`).join('\n') || 'هنوز کسی با لینک شخصی نیامده؛ لینک خودت: /invite'), null, x); return true }
    case 'focus': { const min = Math.max(5, Math.min(120, +en(arg).match(/\d+/)?.[0] || 25)), id = 'fc' + chat + '_' + rid(5), s = { min, at: now(), p: [{ id: u.id, n: nm(u) }] }
      await save(env, id, s)
      const r = await say(env, chat, `🍅 <b>تمرکز گروهی ${fa(min)} دقیقه</b> شروع شد!\nگوشی کنار، کار جلو 💪\n\nهمراه‌ها: ${link(u.id, nm(u))}`, [[B('🙋 من هم هستم', 'gc:fj:' + id)]], th ? { message_thread_id: th } : {})
      const d = await proDb(env).catch(() => null)
      if (d) await d.prepare('INSERT INTO sched (chat, kind, hm, every, next, body, by) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(chat, 'o', '', 0, now() + min * 60e3, JSON.stringify({ k: 'html', t: `🔔 <b>${fa(min)} دقیقه تمرکز تمام شد!</b> آفرین 👏 حالا ۵ دقیقه استراحت.\nدوباره: /focus ${min}` }), u.id).run().catch(() => {})
      const wk = Math.floor((now() + 3.5 * 3600e3 - 2 * 864e5) / (7 * 864e5)), k = `gcst:${chat}:${wk}`; let w = {}; try { w = JSON.parse(await env.CODES.get(k) || '{}') } catch (e) {}
      w[u.id] = [nm(u), ((w[u.id] || [])[1] || 0) + min]; await env.CODES.put(k, JSON.stringify(w), { expirationTtl: 14 * 864e5 })
      return true }
    case 'wake': { const h = onoff === false ? 0 : Math.max(1, Math.min(12, +en(arg).match(/\d+/)?.[0] || 3)); await cfgSet(env, chat, { wake: h }); await say(env, chat, h ? `☕ اگر گروه بین ۱۰ صبح و ۱۱ شب ${fa(h)} ساعت ساکت بماند، یک سؤال یا بازی کوچک می‌گذارم.` : '☕ بیدارباش خاموش شد.', null, x); return true }
    case 'event': return eventNew(ctx, m, arg)
    case 'suggest': { if (arg.length < 5) { await say(env, chat, '💡 بنویس: /suggest متن پیشنهادت', null, x); return true } const d = await cdb(env); if (!d) return true
      const r = await say(env, chat, `💡 <b>پیشنهاد</b> از ${link(u.id, nm(u))}:\n${esc(arg.slice(0, 500))}\n\n👍 ۰ · 👎 ۰`, null, x), mid = r && r.result && r.result.message_id
      const ins = await d.prepare('INSERT INTO csug (chat, mid, uid, n, t, up, dn, st, v, at) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?) RETURNING id').bind(chat, mid || 0, u.id, nm(u), arg.slice(0, 500), '', '{}', now()).first()
      if (mid && ins) await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: sugRows(ins.id, 0, 0) } }); return true }
    case 'suggestions': { const d = await cdb(env), l = d ? ((await d.prepare('SELECT id, n, t, up, dn, st FROM csug WHERE chat = ? AND at > ? ORDER BY (up - dn) DESC LIMIT 10').bind(chat, now() - 30 * 864e5).all()).results || []) : []
      await say(env, chat, '💡 <b>پیشنهادهای برتر این ماه</b>\n\n' + (l.map((s, i) => `${fa(i + 1)}. ${s.st === 'done' ? '✅ ' : s.st === 'no' ? '❌ ' : ''}${esc(s.t.slice(0, 80))} — 👍${fa(s.up)} 👎${fa(s.dn)}`).join('\n') || 'هنوز پیشنهادی نیست: /suggest متن'), null, x); return true }
    case 'roll': { const id = 'rl' + chat + '_' + rid(5); await save(env, id, { p: [], t: arg.slice(0, 80) }); await say(env, chat, `🎓 <b>حضور و غیاب</b>${arg ? ' — ' + esc(arg.slice(0, 80)) : ''}\nحاضرها دکمه را بزنند:\n\n—`, [[B('🙋 حاضرم', 'gc:rl:' + id, 'success')]], th ? { message_thread_id: th } : {}); return true }
    case 'homework': { if (!arg) { await say(env, chat, '🎓 بنویس: /homework متن تکلیف تا فردا ساعت ۲۰', null, x); return true } const id = 'hw' + chat + '_' + rid(5); await save(env, id, { p: [], t: arg.slice(0, 300) }); await say(env, chat, `📚 <b>تکلیف</b>\n${esc(arg.slice(0, 300))}\n\nکسانی که فرستادند دکمه را بزنند:\n—`, [[B('✅ فرستادم', 'gc:hw:' + id)]], th ? { message_thread_id: th } : {}); return true }
    case 'sell': { const [it, pr, ci, co] = arg.split('|').map(s => s.trim()); if (!it || !pr) { await say(env, chat, '🛒 بنویس: /sell کالا | قیمت | شهر | راه تماس\nمثلا: /sell گوشی آیفون ۱۳ | ۳۵ میلیون | تهران | @me', null, x); return true }
      if (!(await once(`sell/${chat}/${u.id}/${teh().day}`, 86400))) { await say(env, chat, '🛒 هر نفر روزی یک آگهی؛ فردا دوباره.', null, x); return true }
      const r = await say(env, chat, `🛒 <b>${esc(it.slice(0, 80))}</b>\n💰 ${esc(pr.slice(0, 40))}${ci ? `\n📍 ${esc(ci.slice(0, 30))}` : ''}\n👤 ${link(u.id, nm(u))}${co ? ` · ${esc(co.slice(0, 40))}` : ''}\n\n<i>تا ۳ روز در /market</i>`, null, th ? { message_thread_id: th } : {})
      const d = await cdb(env); if (d && r && r.ok) await d.prepare('INSERT INTO cmkt (chat, mid, uid, n, item, price, city, contact, t) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(chat, r.result.message_id, u.id, nm(u), it.slice(0, 80), pr.slice(0, 40), (ci || '').slice(0, 30), (co || '').slice(0, 40), now()).run(); return true }
    case 'market': { const d = await cdb(env), q = '%' + arg.slice(0, 30) + '%', l = d ? ((await d.prepare('SELECT mid, item, price, city, n FROM cmkt WHERE chat = ? AND t > ? AND (item LIKE ? OR city LIKE ?) ORDER BY t DESC LIMIT 12').bind(chat, now() - 3 * 864e5, q, q).all()).results || []) : []
      await say(env, chat, `🛒 <b>بازارچه</b>${arg ? ' — ' + esc(arg) : ''}\n\n` + (l.map(r => `• <a href="${msgLink(chat, r.mid)}">${esc(r.item)}</a> — ${esc(r.price)}${r.city ? ' · ' + esc(r.city) : ''}`).join('\n') || 'آگهی‌ای پیدا نشد. فروش: /sell کالا | قیمت | شهر | تماس'), null, x); return true }
    case 'files': { const d = await cdb(env), q = '%' + arg.slice(0, 40) + '%', l = d ? ((await d.prepare('SELECT mid, kind, name FROM clib WHERE chat = ? AND name LIKE ? ORDER BY t DESC LIMIT 15').bind(chat, q).all()).results || []) : []
      await say(env, chat, `📚 <b>کتابخانه‌ی گروه</b>${arg ? ' — ' + esc(arg) : ''}\n\n` + (l.map(r => `${r.kind === 'link' ? '🔗' : r.kind === 'pdf' ? '📕' : '📄'} <a href="${msgLink(chat, r.mid)}">${esc(r.name.slice(0, 70))}</a>`).join('\n') || 'چیزی پیدا نشد. هر فایل و لینکی که در گروه فرستاده شود این‌جا ثبت می‌شود.'), null, x); return true }
    case 'sister': { if (onoff === false) { const c = await cfg(env, chat); if (c.sister) await cfgSet(env, c.sister, { sister: 0 }); await cfgSet(env, chat, { sister: 0 }); await say(env, chat, '🌉 اتصال گروه خواهر قطع شد.', null, x); return true }
      const other = +en(arg).match(/-?\d{6,}/)?.[0]; if (!other) { await say(env, chat, `🌉 آیدی گروه دیگر را بنویس (در آن گروه /id بزن). آیدی این گروه: <code>${chat}</code>\nبعد از وصل شدن، هر پیامی که <b>#مشترک</b> داشته باشد در هر دو گروه دیده می‌شود.`, null, x); return true }
      if (!(await isAdmin(env, other, u.id))) { await say(env, chat, '❗️ تو باید در آن گروه هم ادمین باشی (و ربات هم عضو آن باشد).', null, x); return true }
      await cfgSet(env, chat, { sister: other }); await cfgSet(env, other, { sister: chat }); await say(env, chat, '🌉 وصل شد! پیام‌هایی که #مشترک دارند در هر دو گروه می‌آیند.', null, x); await say(env, other, `🌉 این گروه به گروه «${esc(m.chat.title || '')}» وصل شد؛ پیام‌های #مشترک در هر دو می‌آیند.`); return true }
    case 'anniversary': { await cfgSet(env, chat, { anniv: onoff !== false }); await say(env, chat, onoff !== false ? '🎉 سالگرد عضویت اعضا (از روزی که ربات اولین بار دیدشان) هر صبح تبریک گفته می‌شود.' : '🎉 خاموش شد.', null, x); return true }
    case 'azan': { const city = arg.replace(/^(on|off|روشن|خاموش)\s*/, ''); await cfgSet(env, chat, { azan: onoff === false ? '' : (Object.keys(CITY_EN).find(c => city.includes(c)) || 'تهران') }); await say(env, chat, onoff === false ? '🕌 خاموش شد.' : `🕌 هر صبح ساعت ۵ اوقات شرعی ${esc(Object.keys(CITY_EN).find(c => city.includes(c)) || 'تهران')} این‌جا می‌آید.`, null, x); return true }
    case 'tournament': return tournamentNew(ctx, m)
    case 'ama': { if (onoff === false || /end|پایان/.test(arg)) { await env.CODES.delete('gcama:' + chat); await say(env, chat, '🎙 جلسه‌ی پرسش و پاسخ تمام شد. ممنون از همه!', null, x); return true }
      const g = (arg.match(/@?(\w{4,32})/) || [])[1]; if (!g) { await say(env, chat, '🎙 بنویس: /ama @مهمان — بعد همه با /question سؤال می‌فرستند و با 👍 رأی می‌دهند؛ /ama next سؤال بعدی؛ /ama end پایان', null, x); return true }
      if (/^next$/i.test(g)) { let s; try { s = JSON.parse(await env.CODES.get('gcama:' + chat) || 'null') } catch (e) {} if (!s) return true; const q = s.qs.filter(q => !q.done).sort((a, b) => b.v.length - a.v.length)[0]; if (!q) { await say(env, chat, '🎙 سؤال تازه‌ای نیست.', null, x); return true } q.done = 1; await env.CODES.put('gcama:' + chat, JSON.stringify(s), { expirationTtl: 86400 }); await say(env, chat, `🎙 <b>سؤال برای @${esc(s.g)}</b> (👍 ${fa(q.v.length)})\nاز ${esc(q.n)}: ${esc(q.t)}`); return true }
      await env.CODES.put('gcama:' + chat, JSON.stringify({ g, qs: [] }), { expirationTtl: 86400 }); await say(env, chat, `🎙 <b>جلسه‌ی پرسش و پاسخ با @${esc(g)}</b> شروع شد!\nسؤالت را با <code>/question متن</code> بفرست و به سؤال‌های خوب 👍 بده. ادمین با /ama next سؤال پررأی بعدی را می‌پرسد.`); return true }
    case 'question': { let s; try { s = JSON.parse(await env.CODES.get('gcama:' + chat) || 'null') } catch (e) {} if (!s) { await say(env, chat, 'الان جلسه‌ی پرسش و پاسخی نیست.', null, x); return true } if (arg.length < 4) return true
      const i = s.qs.length; s.qs.push({ uid: u.id, n: nm(u), t: arg.slice(0, 300), v: [] }); await env.CODES.put('gcama:' + chat, JSON.stringify(s), { expirationTtl: 86400 })
      await say(env, chat, `❓ ${esc(arg.slice(0, 300))}\n— ${esc(nm(u))}`, [[B('👍 ۰', 'gc:aq:' + i)]], x); return true }
    case 'mood': { if (onoff === null) return moodChart(env, chat, x).then(() => true); await cfgSet(env, chat, { mood: onoff }); await say(env, chat, onoff ? '🌡 هر شب ساعت ۲۱ می‌پرسم حال گروه چطور است؛ جمعه‌ها نمودار هفته. الان: /mood' : '🌡 خاموش شد.', null, x); return true }
    case 'goal': return goalCmd(ctx, m, arg)
    case 'contest': return contestCmd(ctx, m, arg)
  }
  return false
}
const sugRows = (id, up, dn) => [[B('👍 ' + fa(up), 'gc:su:' + id + ':u'), B('👎 ' + fa(dn), 'gc:su:' + id + ':d')], [B('✅ انجام شد', 'gc:su:' + id + ':ok'), B('❌ نه', 'gc:su:' + id + ':no')]]

// 📆 events
async function eventNew(ctx, m, arg) {
  const { env } = ctx, chat = m.chat.id
  if (arg.length < 3) { await say(env, chat, '📆 بنویس: /event جمعه ساعت ۸ شب کافه‌ی فلان', null, rp(m)); return true }
  const id = 'ev' + chat + '_' + rid(5), s = { t: arg.slice(0, 200), r: {}, by: m.from.id }
  await save(env, id, s)
  await say(env, chat, evText(s), evRows(id), m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
  // a reminder an hour before, when the time is clear («ساعت ۸ شب»، «فردا ساعت ۱۰»…)
  try { const { parseWhen } = await import('./gfun.js'); const w = parseWhen(arg); if (w && w[0] - now() > 75 * 60e3) { const d = await proDb(env); if (d) await d.prepare('INSERT INTO sched (chat, kind, hm, every, next, body, by) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(chat, 'o', '', 0, w[0] - 3600e3, JSON.stringify({ k: 'html', t: `⏰ یک ساعت دیگر: <b>${esc(s.t)}</b>\nکسانی که «میام» زدند، آماده باشید!` }), m.from.id).run() } } catch (e) {}
  return true
}
const EVK = { y: '✅ میام', m: '🤔 شاید', n: '❌ نمیام' }
const evText = s => { const g = k => Object.values(s.r).filter(v => v[1] === k).map(v => esc(v[0])); return `📆 <b>${esc(s.t)}</b>\n\n✅ میام (${fa(g('y').length)}): ${g('y').join('، ') || '—'}\n🤔 شاید (${fa(g('m').length)}): ${g('m').join('، ') || '—'}\n❌ نمیام (${fa(g('n').length)}): ${g('n').join('، ') || '—'}` }
const evRows = id => [[B('✅ میام', 'gc:ev:' + id + ':y', 'success'), B('🤔 شاید', 'gc:ev:' + id + ':m'), B('❌ نمیام', 'gc:ev:' + id + ':n', 'danger')]]

// 🎯 shared goal
async function goalCmd(ctx, m, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from, k = 'gcgoal:' + chat
  let g; try { g = JSON.parse(await env.CODES.get(k) || 'null') } catch (e) {}
  const add = en(arg).match(/^\+\s*(\d+(?:\.\d+)?)/)
  const show = g => { const p = Math.min(1, g.sum / g.target), bar = '▓'.repeat(Math.round(p * 12)) + '░'.repeat(12 - Math.round(p * 12)), top = Object.values(g.by).sort((a, b) => b[1] - a[1]).slice(0, 5)
    return `🎯 <b>${esc(g.title)}</b>\n${bar} ${fa(Math.round(p * 100))}٪\n${fa(+g.sum.toFixed(1))} از ${fa(g.target)} ${esc(g.unit)}${p >= 1 ? '\n\n🎉 هدف رسید! آفرین به همه' : ''}\n\n${top.map((t, i) => `${['🥇', '🥈', '🥉'][i] || '•'} ${esc(t[0])}: ${fa(+t[1].toFixed(1))}`).join('\n')}\n\nسهم خودت: <code>/goal +5</code>` }
  if (add) { if (!g) { await say(env, chat, 'هدفی تعریف نشده: /goal ۵۰۰ کیلومتر دویدن', null, rp(m)); return true } const v = +add[1]; g.sum += v; g.by[u.id] = [nm(u), ((g.by[u.id] || [])[1] || 0) + v]; await env.CODES.put(k, JSON.stringify(g)); await say(env, chat, show(g), null, rp(m)); return true }
  const t = en(arg).match(/^(\d+(?:\.\d+)?)\s*(\S+)\s*(.*)$/)
  if (t) { if (!(await isAdmin(env, chat, u.id))) { await say(env, chat, 'تعریف هدف مال ادمین‌هاست 🙂', null, rp(m)); return true } g = { target: +t[1], unit: t[2], title: (t[3] || t[2]).slice(0, 80), sum: 0, by: {} }; await env.CODES.put(k, JSON.stringify(g)); await say(env, chat, show(g), null, rp(m)); return true }
  await say(env, chat, g ? show(g) : '🎯 بنویس: /goal ۵۰۰ کیلومتر دویدن این ماه — بعد هر کس با /goal +5 سهمش را ثبت می‌کند.', null, rp(m)); return true
}
// 📸 photo contest
async function contestCmd(ctx, m, arg) {
  const { env } = ctx, chat = m.chat.id, k = 'gcct:' + chat
  if (/^(end|پایان)/.test(arg)) { if (!(await isAdmin(env, chat, m.from.id))) return true; return contestEnd(env, chat).then(() => true) }
  if (!arg) { let c; try { c = JSON.parse(await env.CODES.get(k) || 'null') } catch (e) {} await say(env, chat, c ? `📸 مسابقه‌ی «${esc(c.topic)}» در جریان است. عکست را با کپشن <b>#مسابقه</b> بفرست.` : '📸 ادمین بنویسد: /contest موضوع ۳ (روز)', null, rp(m)); return true }
  if (!(await isAdmin(env, chat, m.from.id))) { await say(env, chat, 'شروع مسابقه مال ادمین‌هاست 🙂', null, rp(m)); return true }
  const days = Math.max(1, Math.min(14, +en(arg).match(/(\d+)\s*$/)?.[1] || 3)), topic = arg.replace(/\s*\d+\s*$/, '').slice(0, 80)
  await env.CODES.put(k, JSON.stringify({ topic, until: now() + days * 864e5, e: [] }), { expirationTtl: (days + 2) * 86400 })
  await cfgSet(env, chat, { contest: 1 })
  await say(env, chat, `📸 <b>مسابقه‌ی عکس: ${esc(topic)}</b>\nتا ${fa(days)} روز دیگر. عکست را با کپشن <b>#مسابقه</b> بفرست؛ بقیه با ❤️ رأی می‌دهند. هر نفر یک عکس.`)
  return true
}
async function contestEnd(env, chat) {
  const k = 'gcct:' + chat; let c; try { c = JSON.parse(await env.CODES.get(k) || 'null') } catch (e) {}
  if (!c) return
  await env.CODES.delete(k); await cfgSet(env, chat, { contest: 0 })
  const L = (c.e || []).sort((a, b) => b.v.length - a.v.length)
  if (!L.length) { await say(env, chat, `📸 مسابقه‌ی «${esc(c.topic)}» بدون شرکت‌کننده تمام شد.`); return }
  await say(env, chat, `📸 <b>نتیجه‌ی مسابقه‌ی «${esc(c.topic)}»</b>\n\n${L.slice(0, 3).map((e, i) => `${['🥇', '🥈', '🥉'][i]} ${link(e.uid, e.n)} — ❤️ ${fa(e.v.length)}`).join('\n')}`, null, { reply_parameters: { message_id: L[0].mid, allow_sending_without_reply: true } })
  await addPts(env, chat, [[L[0].uid, L[0].n, 1]], 'contest')
}
// 🏆 tournament: RPS knock-out, every match decided with buttons in the group
async function tournamentNew(ctx, m) {
  const { env } = ctx, chat = m.chat.id, id = 'tn' + chat
  const old = await load(env, id); if (old && old.ph !== 'end') { await say(env, chat, '🏆 یک تورنمنت در جریان است.', null, rp(m)); return true }
  const s = { ph: 'join', p: [{ id: m.from.id, n: nm(m.from) }], by: m.from.id }
  await save(env, id, s)
  await say(env, chat, tnJoinText(s), [[B('🙋 ثبت‌نام', 'gc:tj', 'success'), B('▶️ شروع', 'gc:ts', 'primary')]])
  return true
}
const tnJoinText = s => `🏆 <b>تورنمنت سنگ کاغذ قیچی</b> (حذفی، ۴ تا ۱۶ نفر)\nبازیکن‌ها (${fa(s.p.length)}): ${s.p.map(p => esc(p.n)).join('، ')}`
const RPS = ['✊', '✋', '✌️']
function tnMatchText(s) {
  const [a, b] = s.cur
  return `🏆 <b>دور ${fa(s.round)}</b> — بازی ${fa(s.mi + 1)} از ${fa(s.pairs.length)}\n${esc(a.n)} 🆚 ${esc(b.n)}\nهر دو مخفیانه انتخاب کنید:\n\nصعود کرده‌ها: ${s.next.map(p => esc(p.n)).join('، ') || '—'}`
}
function tnNextMatch(s) {
  while (s.mi < s.pairs.length && !s.pairs[s.mi][1]) { s.next.push(s.pairs[s.mi][0]); s.mi++ } // a bye
  if (s.mi >= s.pairs.length) {
    if (s.next.length === 1) { s.ph = 'end'; return false }
    const L = s.next.sort(() => Math.random() - .5); s.round++; s.next = []; s.mi = 0; s.pairs = []
    for (let i = 0; i < L.length; i += 2) s.pairs.push([L[i], L[i + 1] || null])
    return tnNextMatch(s)
  }
  s.cur = s.pairs[s.mi]; s.c = [null, null]; return true
}

// ================= buttons =================
export async function clubCb(ctx, c) {
  const d = c.data || ''; if (!d.startsWith('gc:')) return false
  const { env } = ctx, p = d.split(':'), u = c.from, msg = c.message, chat = msg && msg.chat.id
  const ans = (t, al) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!al })
  const edit = (text, rows) => call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: rows || [] } })
  try {
    if (p[1] === 'rh') { let s; try { s = JSON.parse(await env.CODES.get('gcrd:' + chat) || 'null') } catch (e) {} await ans(s ? `💡 ${fa([...s.a].length)} حرف، با «${s.a[0]}» شروع می‌شود` : 'معما تمام شده', true); return true }
    if (p[1] === 'fj') { const { s, r } = await mutate(env, p[2], s => { if (s.p.some(x => x.id === u.id)) return false; s.p.push({ id: u.id, n: nm(u) }); return true }); if (r !== true) { await ans(s ? 'هستی 💪' : 'تمام شده'); return true } await ans('💪'); await edit(`🍅 <b>تمرکز گروهی ${fa(s.min)} دقیقه</b>\nگوشی کنار، کار جلو 💪\n\nهمراه‌ها: ${s.p.map(x => link(x.id, x.n)).join('، ')}`, [[B('🙋 من هم هستم', 'gc:fj:' + p[2])]]); return true }
    if (p[1] === 'ev') { const { s, r } = await mutate(env, p[2], s => { s.r[u.id] = [nm(u), p[3]]; return true }); if (r !== true) { await ans('این قرار قدیمی شده'); return true } await ans(EVK[p[3]]); await edit(evText(s), evRows(p[2])); return true }
    if (p[1] === 'rl' || p[1] === 'hw') { const { s, r } = await mutate(env, p[2], s => { if (s.p.some(x => x[0] === u.id)) return false; s.p.push([u.id, nm(u), now()]); return true }); if (r !== true) { await ans(s ? 'ثبت شده ✅' : 'قدیمی شده'); return true } await ans('✅'); const L = s.p.map((x, i) => `${fa(i + 1)}. ${esc(x[1])}`).join('\n'); await edit(p[1] === 'rl' ? `🎓 <b>حضور و غیاب</b>${s.t ? ' — ' + esc(s.t) : ''} (${fa(s.p.length)} نفر)\n\n${L}` : `📚 <b>تکلیف</b>\n${esc(s.t)}\n\nفرستادند (${fa(s.p.length)}):\n${L}`, [[p[1] === 'rl' ? B('🙋 حاضرم', 'gc:rl:' + p[2], 'success') : B('✅ فرستادم', 'gc:hw:' + p[2])]]); return true }
    if (p[1] === 'su') { const d2 = await cdb(env), id = +p[2], a = p[3], row = d2 && await d2.prepare('SELECT * FROM csug WHERE id = ?').bind(id).first(); if (!row) { await ans(); return true }
      if (a === 'ok' || a === 'no') { if (!(await isAdmin(env, chat, u.id))) { await ans('فقط ادمین‌ها', true); return true } await d2.prepare('UPDATE csug SET st = ? WHERE id = ?').bind(a === 'ok' ? 'done' : 'no', id).run(); await ans(a === 'ok' ? '✅ ثبت شد' : '❌ ثبت شد'); await edit(`💡 <b>پیشنهاد</b> از ${esc(row.n)}:\n${esc(row.t)}\n\n👍 ${fa(row.up)} · 👎 ${fa(row.dn)}\n${a === 'ok' ? '✅ انجام شد' : '❌ رد شد'}`, []); return true }
      const v = JSON.parse(row.v || '{}'); if (v[u.id] === a) { await ans('رأی داده‌ای'); return true } v[u.id] = a; const up = Object.values(v).filter(x => x === 'u').length, dn = Object.values(v).filter(x => x === 'd').length
      await d2.prepare('UPDATE csug SET v = ?, up = ?, dn = ? WHERE id = ?').bind(JSON.stringify(v), up, dn, id).run(); await ans(a === 'u' ? '👍' : '👎'); await edit(`💡 <b>پیشنهاد</b> از ${esc(row.n)}:\n${esc(row.t)}\n\n👍 ${fa(up)} · 👎 ${fa(dn)}`, sugRows(id, up, dn)); return true }
    if (p[1] === 'aq') { let s; try { s = JSON.parse(await env.CODES.get('gcama:' + chat) || 'null') } catch (e) {} const q = s && s.qs[+p[2]]; if (!q) { await ans('تمام شده'); return true } if (!q.v.includes(u.id)) q.v.push(u.id); await env.CODES.put('gcama:' + chat, JSON.stringify(s), { expirationTtl: 86400 }); await ans('👍'); await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: msg.message_id, reply_markup: { inline_keyboard: [[B('👍 ' + fa(q.v.length), 'gc:aq:' + p[2])]] } }); return true }
    if (p[1] === 'cv') { const k = 'gcct:' + chat; let ct; try { ct = JSON.parse(await env.CODES.get(k) || 'null') } catch (e) {} const e = ct && ct.e.find(x => x.mid === +p[2]); if (!e) { await ans('مسابقه تمام شده'); return true } if (e.uid === u.id) { await ans('به عکس خودت نمی‌شود رأی داد 🙂'); return true } if (e.v.includes(u.id)) e.v = e.v.filter(x => x !== u.id); else e.v.push(u.id); await env.CODES.put(k, JSON.stringify(ct), { expirationTtl: Math.max(86400, Math.ceil((ct.until - now()) / 1000) + 86400) }); await ans('❤️'); await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: msg.message_id, reply_markup: { inline_keyboard: [[B('❤️ ' + fa(e.v.length), 'gc:cv:' + e.mid)]] } }); return true }
    if (p[1] === 'md') { const d2 = await cdb(env); if (d2) await d2.prepare('INSERT INTO cmood (chat, day, uid, v) VALUES (?, ?, ?, ?) ON CONFLICT (chat, day, uid) DO UPDATE SET v = excluded.v').bind(chat, teh().day, u.id, +p[2]).run(); await ans(MOODS[+p[2]]); return true }
    if (p[1] === 'tj') { const { s, r } = await mutate(env, 'tn' + chat, s => { if (s.ph !== 'join' || s.p.some(x => x.id === u.id) || s.p.length >= 16) return false; s.p.push({ id: u.id, n: nm(u) }); return true }); if (r !== true) { await ans('ثبت‌نام کرده‌ای یا بسته است'); return true } await ans('🙋'); await edit(tnJoinText(s), [[B('🙋 ثبت‌نام', 'gc:tj', 'success'), B('▶️ شروع', 'gc:ts', 'primary')]]); return true }
    if (p[1] === 'ts') { const s0 = await load(env, 'tn' + chat); if (!s0 || s0.ph !== 'join') { await ans(); return true } if (s0.by !== u.id && !(await isAdmin(env, chat, u.id))) { await ans('فقط سازنده یا ادمین', true); return true } if (s0.p.length < 4) { await ans('حداقل ۴ نفر', true); return true }
      const { s, r } = await mutate(env, 'tn' + chat, s => { if (s.ph !== 'join') return false; s.ph = 'play'; s.round = 0; s.next = s.p.slice(); s.pairs = []; s.mi = 0; tnNextMatch(s); return true }); if (r !== true) { await ans(); return true }
      await ans('▶️'); await edit(tnMatchText(s), [RPS.map((e, i) => B(e, 'gc:tp:' + i))]); return true }
    if (p[1] === 'tp') { let done = '', res = ''
      const { s, r } = await mutate(env, 'tn' + chat, s => { if (s.ph !== 'play') return false; const me = s.cur.findIndex(x => x && x.id === u.id); if (me < 0) return 'no'; if (s.c[me] != null) return 'dup'; s.c[me] = +p[2]
        if (s.c[0] != null && s.c[1] != null) { const k = (s.c[0] - s.c[1] + 3) % 3; if (k === 0) { res = `${RPS[s.c[0]]} = ${RPS[s.c[1]]} مساوی! دوباره`; s.c = [null, null]; return true } const w = s.cur[k === 1 ? 0 : 1]; res = `${esc(s.cur[0].n)} ${RPS[s.c[0]]} — ${RPS[s.c[1]]} ${esc(s.cur[1].n)} → <b>${esc(w.n)}</b>`; s.next.push(w); s.mi++; if (!tnNextMatch(s)) done = w.n }
        return true })
      if (r === 'no') { await ans('این بازی تو نیست؛ تماشا کن 🍿'); return true } if (r === 'dup') { await ans('انتخابت را کرده‌ای 🤫'); return true } if (r !== true) { await ans(); return true }
      await ans('🤫 ثبت شد')
      if (done) { await edit(`🏆 <b>قهرمان تورنمنت: ${esc(done)}</b> 🎉\n\n${res}`, []); const w = s.next[0]; await addPts(env, chat, [[w.id, w.n, 3]], 'tournament') }
      else if (res) await edit(tnMatchText(s) + '\n\nبازی قبل: ' + res, [RPS.map((e, i) => B(e, 'gc:tp:' + i))])
      return true }
  } catch (e) { await ans('⚠️ یه لحظه دیگه دوباره بزن'); return true }
  await ans(); return true
}

// 👀 «what did I miss»: the messages after this person's own last one in the group, summed up in private
async function catchup(ctx, m, grp) {
  const { env } = ctx, u = m.from, d = env.STATS
  if (!grp) { await say(env, m.chat.id, '👀 در گروه بزن: /catchup — خلاصه‌ی حرف‌هایی که بعد از آخرین پیامت زده شده، این‌جا در پی‌وی برایت می‌آید.'); return true }
  const chat = m.chat.id
  if (!d || !d.prepare) return true
  const mine = await d.prepare('SELECT MAX(at) AS at FROM gmsg WHERE chat = ? AND uid = ? AND at < ?').bind(chat, u.id, Math.floor(now() / 1000) - 60).first()
  const since = Math.max((mine && mine.at) || 0, Math.floor(now() / 1000) - 2 * 86400)
  const rows = (await d.prepare('SELECT n, t FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 ORDER BY at LIMIT 400').bind(chat, since).all()).results || []
  if (rows.length < 3) { await say(env, chat, '👀 از آخرین پیامت حرف خاصی زده نشده.', null, rp(m)); return true }
  const txt = rows.map(r => `${r.n}: ${r.t}`).join('\n').slice(-9000)
  const r = await Promise.race([runChain(env, 'Summarise this Persian group chat for someone who was away: 4-8 short Persian bullet lines, the important things first (decisions, questions to them, plans, news), with who said what. No intro.', [{ role: 'user', content: txt }], { budget: 15000, maxTokens: 600 }).catch(() => null), new Promise(res => setTimeout(() => res(null), 20000))])
  const out = String(r && r.answer || '').trim() || rows.slice(-8).map(r => `• ${r.n}: ${String(r.t).slice(0, 80)}`).join('\n')
  const s = await say(env, u.id, `👀 <b>تا تو نبودی در «${esc(m.chat.title || 'گروه')}»</b> (${fa(rows.length)} پیام)\n\n${esc(out)}`)
  await say(env, chat, s && s.ok ? '👀 خلاصه در پی‌وی‌ات فرستاده شد.' : '👀 اول ربات را در پی‌وی استارت کن، بعد دوباره /catchup بزن.', null, rp(m))
  return true
}
async function moodChart(env, chat, extra) {
  const d = await cdb(env); if (!d) return
  const days = []; for (let i = 6; i >= 0; i--) days.push(new Date(now() + 3.5 * 3600e3 - i * 864e5).toISOString().slice(0, 10))
  const rows = (await d.prepare(`SELECT day, AVG(v) AS a, COUNT(*) AS n FROM cmood WHERE chat = ? AND day >= ? GROUP BY day`).bind(chat, days[0]).all()).results || []
  const by = Object.fromEntries(rows.map(r => [r.day, r]))
  await say(env, chat, '🌡 <b>حال گروه در هفته‌ی گذشته</b>\n\n' + days.map(dy => { const r = by[dy], j = g2j(+dy.slice(0, 4), +dy.slice(5, 7), +dy.slice(8)); return `${fa(j[2])} ${JM[j[1]]}: ${r ? MOODS[Math.round(r.a)] + ' ' + '▮'.repeat(Math.max(1, 5 - Math.round(r.a))) + ` (${fa(r.n)})` : '—'}` }).join('\n'), null, extra)
}

// ================= every group message =================
export async function clubMsg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, text = String(m.text || m.caption || '')
  if (u.is_bot) return false
  const d = await cdb(env).catch(() => null)
  // the last word in the group (for «wake»), at most once in 10 minutes; the first day someone was seen (anniversary)
  if (d && await once(`last/${chat}/${Math.floor(now() / 600e3)}`, 700)) await d.prepare('INSERT INTO clast (chat, t) VALUES (?, ?) ON CONFLICT (chat) DO UPDATE SET t = excluded.t').bind(chat, now()).run().catch(() => {})
  if (d && u.id && await once(`first/${chat}/${u.id}`, 86400 * 7)) await d.prepare('INSERT OR IGNORE INTO cfirst (chat, uid, n, t) VALUES (?, ?, ?, ?)').bind(chat, u.id, nm(u), now()).run().catch(() => {})
  // 📚 the library: files and links
  if (d) {
    const doc = m.document, url = (text.match(/https?:\/\/\S+/) || [])[0]
    if (doc) await d.prepare('INSERT OR IGNORE INTO clib (chat, mid, kind, name, t) VALUES (?, ?, ?, ?, ?)').bind(chat, m.message_id, /pdf/i.test(doc.mime_type || doc.file_name || '') ? 'pdf' : 'doc', ((doc.file_name || 'فایل') + (m.caption ? ' — ' + m.caption : '')).slice(0, 200), now()).run().catch(() => {})
    else if (url && text.length > url.length + 3) await d.prepare('INSERT OR IGNORE INTO clib (chat, mid, kind, name, t) VALUES (?, ?, ?, ?, ?)').bind(chat, m.message_id, 'link', text.replace(/\s+/g, ' ').slice(0, 200), now()).run().catch(() => {})
  }
  const c = await cfg(env, chat)
  // 🌉 sister group
  if (c.sister && /#مشترک/.test(text)) await call(env, 'copyMessage', { chat_id: c.sister, from_chat_id: chat, message_id: m.message_id }).then(() => say(env, c.sister, `🌉 از «${esc(m.chat.title || '')}» — ${esc(nm(u))}`)).catch(() => {})
  // 📸 a contest photo
  if (c.contest && m.photo && /#مسابقه/.test(text)) {
    const k = 'gcct:' + chat; let ct; try { ct = JSON.parse(await env.CODES.get(k) || 'null') } catch (e) {}
    if (ct && now() < ct.until) {
      if (ct.e.some(e => e.uid === u.id)) { await say(env, chat, '📸 هر نفر یک عکس 🙂', null, rp(m)); return true }
      ct.e.push({ mid: m.message_id, uid: u.id, n: nm(u), v: [] }); await env.CODES.put(k, JSON.stringify(ct), { expirationTtl: Math.ceil((ct.until - now()) / 1000) + 86400 })
      await say(env, chat, `📸 ${esc(nm(u))} در مسابقه‌ی «${esc(ct.topic)}» شرکت کرد!`, [[B('❤️ ۰', 'gc:cv:' + m.message_id)]], rp(m)); return true
    }
  }
  // 🧩 a riddle answer
  if (text && text.length <= 40 && !text.startsWith('/')) {
    let r; try { r = JSON.parse(await env.CODES.get('gcrd:' + chat) || 'null') } catch (e) {}
    if (r && !r.by && norm(text).includes(norm(r.a))) {
      r.by = u.id; await env.CODES.put('gcrd:' + chat, JSON.stringify(r), { expirationTtl: 3600 })
      await addPts(env, chat, [[u.id, nm(u), 5]], 'riddle')
      await say(env, chat, `🎉 آفرین ${link(u.id, nm(u))}! جواب درست: <b>${esc(r.a)}</b> (+۵ امتیاز)`, null, rp(m)); return true
    }
  }
  return false
}
// 🔗 someone joined with a personal invite link (chat_member updates), or left
export async function clubMember(ctx, cm) {
  const { env } = ctx, chat = cm.chat && cm.chat.id, d = await cdb(env).catch(() => null)
  if (!d || !chat) return
  const was = cm.old_chat_member && cm.old_chat_member.status, is = cm.new_chat_member && cm.new_chat_member.status, who = cm.new_chat_member && cm.new_chat_member.user
  const name = cm.invite_link && cm.invite_link.name || ''
  if (/^(left|kicked)$/.test(was) && /^(member|restricted)$/.test(is) && /^v2f:\d+$/.test(name)) {
    const by = +name.slice(4); if (by === (who && who.id)) return
    await d.prepare('UPDATE cinv SET j = j + 1 WHERE chat = ? AND uid = ?').bind(chat, by).run()
    await env.CODES.put(`gcib:${chat}:${who.id}`, String(by), { expirationTtl: 30 * 86400 })
  }
  if (/^(member|restricted)$/.test(was) && /^(left|kicked)$/.test(is) && who) {
    const by = await env.CODES.get(`gcib:${chat}:${who.id}`); if (by) await d.prepare('UPDATE cinv SET l = l + 1 WHERE chat = ? AND uid = ?').bind(chat, +by).run()
  }
}

// ================= the daily things (from the cron, every few minutes) =================
const WAKE_Q = ['☕ گروه خیلی ساکته! یه سؤال: بهترین غذایی که این هفته خوردید چی بود؟', '☕ بیدار شید 😄 اگه می‌تونستید همین الان هر جای دنیا باشید، کجا بودید؟', '☕ یه سؤال برای گرم شدن: آخرین فیلم یا سریالی که دیدید و ارزش دیدن داشت؟', '☕ سکوت شکنیم! یه آهنگ که این روزها زیاد گوش می‌دید؟', '☕ یه سؤال سبک: چای یا قهوه؟ ☕🫖', '☕ کسی هست؟ 😄 بازی کنیم؟ /games — یا یه معما: /riddle']
export async function clubCron(env) {
  let L = {}; try { L = JSON.parse(await env.CODES.get('gc:chats') || '{}') } catch (e) {}
  const chats = Object.keys(L); if (!chats.length) return
  const t = teh(), d = await cdb(env).catch(() => null)
  for (const ch of chats.slice(0, 200)) {
    const chat = +ch, c = await cfg(env, chat)
    try {
      if (c.occ && t.h === 8 && await once(`occ/${chat}/${t.day}`, 90000)) await say(env, chat, occText())
      if (c.azan && t.h === 5 && await once(`azan/${chat}/${t.day}`, 90000)) await say(env, chat, await azanText(c.azan))
      if (c.rdaily && t.h === 18 && await once(`rid/${chat}/${t.day}`, 90000)) await riddleNew(env, chat)
      if (c.mood && t.h === 21 && await once(`mood/${chat}/${t.day}`, 90000)) { await say(env, chat, '🌡 <b>حال امروزت چطور بود؟</b> (یک ضربه، فقط برای آمار گروه)', [MOODS.map((e, i) => B(e, 'gc:md:' + i))]); if (t.wd === 5) await moodChart(env, chat) }
      if (c.wake && d && t.h >= 10 && t.h < 23) { const r = await d.prepare('SELECT t FROM clast WHERE chat = ?').bind(chat).first(); if (r && now() - r.t > c.wake * 3600e3 && await once(`wake/${chat}/${Math.floor(r.t / 1000)}`, 86400)) await say(env, chat, pick(WAKE_Q)) }
      if (c.anniv && d && t.h === 10 && await once(`anniv/${chat}/${t.day}`, 90000)) {
        const md = t.day.slice(5), rows = (await d.prepare('SELECT uid, n, t FROM cfirst WHERE chat = ? AND t < ?').bind(chat, now() - 360 * 864e5).all()).results || []
        const hit = rows.filter(r => new Date(r.t + 3.5 * 3600e3).toISOString().slice(5, 10) === md)
        if (hit.length) await say(env, chat, `🎉 <b>سالگرد عضویت</b>\n${hit.map(r => `${link(r.uid, r.n)} — ${fa(Math.round((now() - r.t) / (365 * 864e5)))} سال با ما`).join('\n')}\n\nمرسی که هستید 💙`)
      }
      if (c.contest) { let ct; try { ct = JSON.parse(await env.CODES.get('gcct:' + chat) || 'null') } catch (e) {} if (ct && now() > ct.until) await contestEnd(env, chat) }
    } catch (e) {}
  }
}
export const clubCronNeedsContest = true
