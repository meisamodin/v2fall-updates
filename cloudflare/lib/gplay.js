// 🎮 More group games for @v2fallbot (round 31):
//  /flags («پرچم‌بازی»)        — a flag emoji, the first right country name scores (10 rounds)
//  /neverhave («تا حالا»)      — «تا حالا …؟» with Yes/No buttons and the group's numbers
//  /darts /hoops /goal /bowl  — Telegram's animated dice (🎯 🏀 ⚽ 🎳): the score counts in a weekly table (/dicetop)
//  /millionaire («میلیونر»)    — the quiz bank's questions in rising difficulty for one player; 50:50 and «ask the group»
//  /emojiguess («حدس ایموجی») — a film, proverb or thing in emoji; the first right answer scores (10 rounds)
//  /wordchain («زنجیره کلمات») — each word starts with the last letter of the one before; +1 for each new word
//  /taboo («تابو»)             — the bot DMs one member a word and five forbidden words; the group guesses from their hints
// State in the D1 games table (games.js), points in game_pts.
import { load, save, mutate, drop, addPts } from './games.js'
import { QB as QUIZ } from './quizbank.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && (u.first_name || u.username)) || 'کاربر').replace(/[\u200e\u200f]/g, '').slice(0, 18)
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const pick = a => a[Math.floor(Math.random() * a.length)]
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const norm = t => String(t || '').trim().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u200c\u200d]/g, '').replace(/\s+/g, ' ').toLowerCase()
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return { ok: false } }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const edit = (env, chat, mid, text, rows) => call(env, 'editMessageText', { chat_id: chat, message_id: mid, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: rows || [] } })

export const PLAY_CMDS = ['emojiguess', 'wordchain', 'flags', 'neverhave', 'darts', 'hoops', 'goalkick', 'bowl', 'dicetop', 'millionaire', 'taboo']
export function playWord(t) {
  t = String(t || '').trim()
  if (/^پرچم[‌ ]?بازی$/.test(t)) return 'flags'
  if (/^تا ?حالا$/.test(t)) return 'neverhave'
  if (/^دارت$/.test(t)) return 'darts'
  if (/^بسکتبال$/.test(t)) return 'hoops'
  if (/^پنالتی$/.test(t)) return 'goalkick'
  if (/^بولینگ$/.test(t)) return 'bowl'
  if (/^جدول (?:دارت|ایموجی)$/.test(t)) return 'dicetop'
  if (/^میلیونر$/.test(t)) return 'millionaire'
  if (/^تابو$/.test(t)) return 'taboo'
  if (/^حدس ?(ایموجی|اموجی)$/.test(t)) return 'emojiguess'
  if (/^زنجیره ?(کلمات|کلمه|ی کلمات)$/.test(t)) return 'wordchain'
  return ''
}

// ---- flags ----
const FLAGS = [['🇮🇷', 'ایران'], ['🇹🇷', 'ترکیه'], ['🇦🇫', 'افغانستان'], ['🇮🇶', 'عراق'], ['🇦🇪', 'امارات'], ['🇸🇦', 'عربستان'], ['🇶🇦', 'قطر'], ['🇴🇲', 'عمان'], ['🇵🇰', 'پاکستان'], ['🇮🇳', 'هند'], ['🇨🇳', 'چین'], ['🇯🇵', 'ژاپن'], ['🇰🇷', 'کره جنوبی', 'کره'], ['🇷🇺', 'روسیه'], ['🇺🇦', 'اوکراین'], ['🇩🇪', 'آلمان'], ['🇫🇷', 'فرانسه'], ['🇮🇹', 'ایتالیا'], ['🇪🇸', 'اسپانیا'], ['🇵🇹', 'پرتغال'], ['🇬🇧', 'انگلیس', 'بریتانیا'], ['🇮🇪', 'ایرلند'], ['🇳🇱', 'هلند'], ['🇧🇪', 'بلژیک'], ['🇨🇭', 'سوئیس'], ['🇦🇹', 'اتریش'], ['🇸🇪', 'سوئد'], ['🇳🇴', 'نروژ'], ['🇫🇮', 'فنلاند'], ['🇩🇰', 'دانمارک'], ['🇵🇱', 'لهستان'], ['🇬🇷', 'یونان'], ['🇺🇸', 'آمریکا'], ['🇨🇦', 'کانادا'], ['🇲🇽', 'مکزیک'], ['🇧🇷', 'برزیل'], ['🇦🇷', 'آرژانتین'], ['🇨🇴', 'کلمبیا'], ['🇨🇱', 'شیلی'], ['🇪🇬', 'مصر'], ['🇲🇦', 'مراکش'], ['🇳🇬', 'نیجریه'], ['🇿🇦', 'آفریقای جنوبی'], ['🇦🇺', 'استرالیا'], ['🇳🇿', 'نیوزیلند'], ['🇮🇩', 'اندونزی'], ['🇲🇾', 'مالزی'], ['🇹🇭', 'تایلند'], ['🇻🇳', 'ویتنام'], ['🇵🇭', 'فیلیپین'], ['🇦🇲', 'ارمنستان'], ['🇦🇿', 'آذربایجان'], ['🇬🇪', 'گرجستان'], ['🇹🇲', 'ترکمنستان'], ['🇹🇯', 'تاجیکستان'], ['🇺🇿', 'ازبکستان'], ['🇰🇿', 'قزاقستان'], ['🇱🇧', 'لبنان'], ['🇸🇾', 'سوریه'], ['🇯🇴', 'اردن'], ['🇰🇼', 'کویت'], ['🇧🇭', 'بحرین'], ['🇨🇺', 'کوبا'], ['🇯🇲', 'جامائیکا'], ['🇮🇸', 'ایسلند'], ['🇭🇺', 'مجارستان'], ['🇨🇿', 'چک'], ['🇷🇴', 'رومانی'], ['🇭🇷', 'کرواسی'], ['🇷🇸', 'صربستان']]

// ---- emoji guess: [emoji, kind, answers…] ----
const EMO = [['🦁👑', 'فیلم', 'شیر شاه', 'شیرشاه', 'lion king'], ['🚢🧊💔', 'فیلم', 'تایتانیک', 'titanic'], ['🕷🧑', 'فیلم', 'مرد عنکبوتی', 'اسپایدرمن', 'spiderman'], ['🧙‍♂️💍🌋', 'فیلم', 'ارباب حلقه ها', 'ارباب حلقه‌ها'],
  ['🦖🏝', 'فیلم', 'پارک ژوراسیک', 'ژوراسیک پارک'], ['❄️👸⛄', 'فیلم', 'فروزن', 'یخ زده', 'منجمد'], ['🐟🔍', 'فیلم', 'در جستجوی نمو', 'نمو'], ['🧸🍯', 'کارتون', 'پو', 'وینی پو', 'پوه'],
  ['🐭🧀🐱', 'کارتون', 'تام و جری', 'تام و جری'], ['🚀🌕👨‍🚀', 'چیز', 'فضانورد'], ['💧🪨⏳', 'ضرب‌المثل', 'قطره قطره جمع گردد وانگهی دریا شود', 'قطره قطره', 'قطره قطره جمع گردد'],
  ['🐫🫖', 'ضرب‌المثل', 'شتر دیدی ندیدی'], ['🍎🌳', 'ضرب‌المثل', 'سیب زیر درخت می افتد', 'سیب از درخت دور نمی افتد'], ['🐓🌅', 'چیز', 'خروس', 'صبح'], ['🌧☂️', 'چیز', 'چتر'],
  ['🎂🕯🎉', 'چیز', 'تولد', 'جشن تولد'], ['🍉🌙', 'مناسبت', 'شب یلدا', 'یلدا'], ['🐟🌱🪞🍎', 'مناسبت', 'هفت سین', 'نوروز', 'عید'], ['🔥🎆', 'مناسبت', 'چهارشنبه سوری'], ['⚽🏆🌍', 'چیز', 'جام جهانی'],
  ['🧔‍♂️🎅🎁', 'شخصیت', 'بابانوئل', 'بابا نوئل'], ['🐢🐇', 'داستان', 'خرگوش و لاک پشت', 'لاک پشت و خرگوش'], ['🍯🐻', 'چیز', 'خرس', 'عسل'], ['🚂🎩🧹', 'فیلم', 'هری پاتر'],
  ['👨‍🍳🐀', 'فیلم', 'موش سرآشپز', 'راتاتویی'], ['🏠🎈', 'فیلم', 'بالا', 'up'], ['🐼🥋', 'فیلم', 'پاندای کونگ فو کار', 'کونگ فو پاندا', 'پاندا'], ['🌹🐺', 'ضرب‌المثل', 'گرگ'],
  ['🦊🍇', 'داستان', 'روباه و انگور', 'روباه و خوشه انگور'], ['🐦🐦🪨', 'ضرب‌المثل', 'با یک تیر دو نشان', 'با یه تیر دو نشون'], ['💤🧑🏰', 'داستان', 'زیبای خفته'],
  ['🐍🪜', 'بازی', 'مار و پله'], ['🧩🧠', 'چیز', 'پازل', 'معما'], ['📱🔋', 'چیز', 'شارژر', 'باتری'], ['🍕🇮🇹', 'غذا', 'پیتزا'], ['🍚🍗🧈', 'غذا', 'چلو مرغ', 'زرشک پلو با مرغ'],
  ['🌊🏄', 'ورزش', 'موج سواری'], ['🚲🏔', 'ورزش', 'دوچرخه سواری'], ['🦇👨', 'فیلم', 'بتمن', 'batman'], ['🦸‍♂️✈️🏙', 'فیلم', 'سوپرمن'], ['👻🏚', 'چیز', 'خانه ارواح', 'خانه جن زده']]
// ---- word chain ----
const lastLetter = w => norm(w).replace(/[^\u0621-\u06cc]/g, '').slice(-1).replace('آ', 'ا')
const firstLetter = w => norm(w).replace(/^[آ]/, 'ا').charAt(0)
const SEED = ['ایران', 'کتاب', 'درخت', 'باران', 'ستاره', 'مدرسه', 'آسمان', 'دریا', 'گل', 'پرنده', 'خورشید', 'سیب']

// ---- never have I ever ----
const NEVER = ['تا حالا تو هواپیما خوابت برده؟', 'تا حالا گوشیت رو تو آب انداختی؟', 'تا حالا تا صبح بیدار موندی برای امتحان؟', 'تا حالا غذا رو سوزوندی؟', 'تا حالا تو مترو یا اتوبوس جا موندی؟', 'تا حالا تنهایی سفر رفتی؟', 'تا حالا کنکور دادی؟', 'تا حالا به کسی دروغ گفتی که مریضی تا نری سر کار؟', 'تا حالا کوه رفتی؟', 'تا حالا دریا رو دیدی؟', 'تا حالا یه کتاب رو یه‌شبه تموم کردی؟', 'تا حالا رمزت رو یادت رفته؟', 'تا حالا تو مهمونی خوابت برده؟', 'تا حالا پیام رو اشتباهی برای یکی دیگه فرستادی؟', 'تا حالا خودت لباس دوختی؟', 'تا حالا تو اسنپ با راننده دعوات شده؟', 'تا حالا تو کلاس خوابت برده؟', 'تا حالا گیتار زدی؟', 'تا حالا برف بازی کردی؟', 'تا حالا خارج از کشور رفتی؟', 'تا حالا جایزه بردی؟', 'تا حالا ماهی گرفتی؟', 'تا حالا یه حیوون خونگی داشتی؟', 'تا حالا تو صف نونوایی دعوا دیدی؟', 'تا حالا کیک درست کردی؟', 'تا حالا سوار اسب شدی؟', 'تا حالا تو ترافیک بیش از ۲ ساعت موندی؟', 'تا حالا یه زبون خارجی رو کامل یاد گرفتی؟', 'تا حالا یه گیاه رو زنده نگه داشتی؟', 'تا حالا تو تلویزیون دیده شدی؟', 'تا حالا ساعت ۵ صبح ورزش کردی؟', 'تا حالا یه فیلم رو بیش از ۵ بار دیدی؟', 'تا حالا تو آسانسور گیر کردی؟', 'تا حالا کسی رو از خطر نجات دادی؟', 'تا حالا سوپرایز تولد گرفتی؟', 'تا حالا کامپیوتر رو خودت تعمیر کردی؟', 'تا حالا بی‌اجازه از یخچال کسی چیزی خوردی؟', 'تا حالا تو خواب حرف زدی؟', 'تا حالا شب یلدا تا صبح بیدار موندی؟', 'تا حالا نامه‌ی کاغذی نوشتی؟']

// ---- taboo ----
const TABOO = [['فوتبال', ['توپ', 'گل', 'دروازه', 'بازیکن', 'ورزش']], ['نوروز', ['عید', 'سال', 'هفت‌سین', 'بهار', 'تعطیلات']], ['پیتزا', ['پنیر', 'ایتالیا', 'خمیر', 'فست‌فود', 'سوسیس']], ['دریا', ['آب', 'ساحل', 'موج', 'شنا', 'شمال']], ['مدرسه', ['معلم', 'کلاس', 'درس', 'دانش‌آموز', 'امتحان']], ['گوشی', ['تلفن', 'موبایل', 'زنگ', 'صفحه', 'شارژ']], ['چای', ['قوری', 'لیوان', 'قند', 'داغ', 'نوشیدنی']], ['اینترنت', ['وای‌فای', 'سایت', 'شبکه', 'فیلتر', 'وصل']], ['کتاب', ['خواندن', 'صفحه', 'نویسنده', 'کتابخانه', 'رمان']], ['تولد', ['کیک', 'شمع', 'جشن', 'سال', 'کادو']], ['ماشین', ['رانندگی', 'چرخ', 'بنزین', 'جاده', 'ترمز']], ['باران', ['چتر', 'ابر', 'آسمان', 'خیس', 'هوا']], ['دکتر', ['بیمار', 'بیمارستان', 'دارو', 'نسخه', 'پزشک']], ['سینما', ['فیلم', 'بلیت', 'پرده', 'بازیگر', 'تماشا']], ['برف', ['سرد', 'زمستان', 'سفید', 'آدم‌برفی', 'یخ']], ['کوه', ['قله', 'صعود', 'دماوند', 'بلند', 'طبیعت']], ['ساعت', ['زمان', 'عقربه', 'دقیقه', 'مچ', 'زنگ']], ['آشپزخانه', ['غذا', 'یخچال', 'اجاق', 'پختن', 'ظرف']], ['هواپیما', ['پرواز', 'فرودگاه', 'خلبان', 'بال', 'آسمان']], ['کنکور', ['دانشگاه', 'امتحان', 'رتبه', 'تست', 'درس']], ['یلدا', ['انار', 'هندوانه', 'شب', 'حافظ', 'زمستان']], ['اسنپ', ['تاکسی', 'راننده', 'سفر', 'اپ', 'ماشین']], ['بستنی', ['سرد', 'شیرین', 'قیفی', 'تابستان', 'یخ']], ['گربه', ['میو', 'حیوان', 'سبیل', 'خونگی', 'موش']], ['عینک', ['چشم', 'شیشه', 'دید', 'قاب', 'آفتابی']]]

// ---- millionaire ladder ----
const LADDER = [1, 2, 3, 5, 10, 20, 40, 80, 160, 320, 640, 1250, 2500, 5000, 10000] // «thousand» points, for fun
const MQ = (QUIZ || []).filter(q => Array.isArray(q) && q.length >= 4)

export async function playCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (!PLAY_CMDS.includes(cmd)) return false
  if (cmd === 'flags') {
    const s = { g: 'flags', round: 0, max: 10, pts: {}, used: [] }
    await flagNext(env, chat, s); return true
  }
  if (cmd === 'neverhave') {
    const q = pick(NEVER), id = 'nh' + chat + '_' + Date.now().toString(36)
    await save(env, id, { q, y: [], n: [] })
    await say(env, chat, `🙋 <b>${esc(q)}</b>\n\n✅ آره: ۰ · ❌ نه: ۰`, [[B('✅ آره', 'gy:nh:' + id + ':y', 'success'), B('❌ نه', 'gy:nh:' + id + ':n', 'danger')], [B('🔄 سؤال بعدی', 'gy:nhn')]])
    return true
  }
  if (cmd === 'darts' || cmd === 'hoops' || cmd === 'goalkick' || cmd === 'bowl') {
    const emoji = { darts: '🎯', hoops: '🏀', goalkick: '⚽', bowl: '🎳' }[cmd]
    const r = await call(env, 'sendDice', { chat_id: chat, emoji, reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
    const v = r && r.ok && r.result.dice ? r.result.dice.value : 0
    // 🎯 6 = bullseye, 🎳 6 = strike, 🏀 4–5 = in, ⚽ 3–5 = goal
    const pts = cmd === 'darts' ? [0, 0, 1, 2, 3, 4, 6][v] : cmd === 'bowl' ? [0, 0, 1, 2, 3, 4, 6][v] : cmd === 'hoops' ? (v >= 4 ? 3 : 0) : (v >= 3 ? 3 : 0)
    if (pts) await addPts(env, chat, [[u.id, nm(u), pts]], 'dice')
    if (ctx.waitUntil) ctx.waitUntil(new Promise(res => setTimeout(res, 3500)).then(() => say(env, chat, pts ? `${emoji} ${esc(nm(u))}: +${fa(pts)} امتیاز` + (pts >= 6 ? ' — عالی! 🔥' : '') : `${emoji} ${esc(nm(u))}: این بار نه 😅`)))
    return true
  }
  if (cmd === 'dicetop') {
    let rows = []; try { const d = env.STATS; rows = ((await d.prepare("SELECT uid, n, p FROM game_pts WHERE chat = ? AND g = 'dice' ORDER BY p DESC LIMIT 10").bind(chat).all()).results) || [] } catch (e) {}
    await say(env, chat, rows.length ? '🎯 <b>جدول دارت، بسکتبال، پنالتی و بولینگ</b>\n\n' + rows.map((x, i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${esc(x.n)} — ${fa(x.p)}`).join('\n') : '🎯 هنوز کسی بازی نکرده. بزن /darts یا «دارت»')
    return true
  }
  if (cmd === 'millionaire') {
    if (MQ.length < 30) { await say(env, chat, 'بانک سؤال در دسترس نیست.'); return true }
    const id = 'mi' + chat
    const s = { g: 'mi', uid: u.id, n: nm(u), step: 0, used: [], f50: true, fask: true }
    await millNext(env, chat, id, s); return true
  }
  if (cmd === 'emojiguess') {
    if (String(arg).trim() === 'stop') { await drop(env, 'eg' + chat); await say(env, chat, '🛑 حدس ایموجی تمام شد.'); return true }
    await emoNext(env, chat, { round: 0, max: 10, pts: {}, used: [] }); return true
  }
  if (cmd === 'wordchain') {
    if (/^(stop|پایان)$/.test(String(arg).trim())) { const s = await load(env, 'wc' + chat); await drop(env, 'wc' + chat); await wcEnd(env, chat, s); return true }
    const w = pick(SEED), s = { last: w, used: [norm(w)], pts: {}, at: Date.now(), n: 0 }
    await save(env, 'wc' + chat, s)
    await say(env, chat, `🔤 <b>زنجیره‌ی کلمات</b>\nهر کلمه باید با حرف آخر کلمه‌ی قبلی شروع شود؛ تکراری قبول نیست. هر کلمه‌ی درست +۱.\n\nکلمه‌ی اول: <b>${w}</b>\nحالا یک کلمه با «<b>${lastLetter(w)}</b>» بنویس!\n\nپایان: <code>/wordchain stop</code> (۵ دقیقه بی‌کار هم خودش تمام می‌شود)`)
    return true
  }
  if (cmd === 'taboo') {
    const [w, ban] = pick(TABOO), id = 'tb' + chat
    const r = await call(env, 'sendMessage', { chat_id: u.id, parse_mode: 'HTML', text: `🤫 <b>کلمه‌ی تو: ${w}</b>\n\nبدون گفتن این کلمه‌ها توضیحش بده:\n🚫 ${ban.join('، ')}` })
    if (!r || !r.ok) { await say(env, chat, '🤫 اول ربات را در پیوی استارت کن (@v2fallbot) تا کلمه را مخفیانه برایت بفرستم.'); return true }
    await save(env, id, { w, ban, by: u.id, n: nm(u), at: Date.now() })
    await say(env, chat, `🤫 <b>تابو!</b> ${esc(nm(u))} یک کلمه دارد و بدون ۵ کلمه‌ی ممنوع توضیحش می‌دهد. اولین کسی که کلمه را بنویسد ۳ امتیاز می‌گیرد.`, [[B('🏳️ جواب را بگو', 'gy:tbx')]])
    return true
  }
  return false
}

async function emoNext(env, chat, s) {
  const left = EMO.filter(e => !s.used.includes(e[0])), e = pick(left.length ? left : EMO); s.used.push(e[0]); s.round++; s.cur = e; s.at = Date.now()
  await save(env, 'eg' + chat, s)
  await say(env, chat, `🧩 <b>حدس ایموجی</b> — دور ${fa(s.round)} از ${fa(s.max)}\n\n<b>${e[0]}</b>\n(${e[1]})\n\nجوابت را بنویس!`, [[B('💡 راهنما', 'gy:egh'), B('⏭ رد', 'gy:egs')]])
}
async function emoEnd(env, chat, s) {
  const l = Object.entries(s.pts).sort((a, b) => b[1][1] - a[1][1])
  await say(env, chat, '🏁 <b>پایان حدس ایموجی</b>\n\n' + (l.length ? l.map(([id, [n, p]], i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${esc(n)} — ${fa(p)}`).join('\n') : 'کسی جواب نداد 😅') + '\n\nدوباره: /emojiguess')
}
async function wcEnd(env, chat, s) {
  if (!s) { await say(env, chat, 'بازی زنجیره‌ای در جریان نیست.'); return }
  const l = Object.entries(s.pts || {}).sort((a, b) => b[1][1] - a[1][1])
  await say(env, chat, `🏁 <b>پایان زنجیره‌ی کلمات</b> — ${fa(s.n)} کلمه\n\n` + (l.length ? l.map(([id, [n, p]], i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${esc(n)} — ${fa(p)}`).join('\n') : '—') + '\n\nدوباره: /wordchain')
}
async function flagNext(env, chat, s) {
  const left = FLAGS.filter(f => !s.used.includes(f[1]))
  const f = pick(left); s.used.push(f[1]); s.round++; s.cur = f; s.at = Date.now()
  await save(env, 'fl' + chat, s)
  await say(env, chat, `🏳️ <b>پرچم‌بازی</b> — دور ${fa(s.round)} از ${fa(s.max)}\n\n<b>${f[0]}</b>\n\nاسم کشور را بنویس!`, [[B('⏭ رد', 'gy:fls')]])
}
async function millNext(env, chat, id, s) {
  const lvl = Math.min(3, 1 + Math.floor(s.step / 5)), pool = MQ.filter(q => (q[1] || 1) >= lvl - 1 && (q[1] || 1) <= lvl + 1 && !s.used.includes(q[2]))
  const q = pick(pool.length ? pool : MQ); s.used.push(q[2])
  const opts = shuffle([q[3]].concat(q.slice(4, 7)).filter(Boolean)); s.ans = opts.indexOf(q[3]); s.opts = opts; s.hide = []
  await save(env, id, s)
  await say(env, chat, millText(s, q[2]), millRows(s))
}
const millText = (s, q) => `💰 <b>کی میلیونر می‌شود؟</b> — ${esc(s.n)}\nسؤال ${fa(s.step + 1)} از ۱۵ · برای ${fa(LADDER[s.step])} هزار امتیاز\n\n${esc(q)}`
const millRows = s => [...s.opts.map((o, i) => s.hide.includes(i) ? B('—', 'gy:mx') : B(['الف', 'ب', 'ج', 'د'][i] + ') ' + String(o).slice(0, 24), 'gy:ma:' + i)).reduce((r, b, i) => { if (i % 2 === 0) r.push([b]); else r[r.length - 1].push(b); return r }, []), [s.f50 ? B('½ پنجاه‌پنجاه', 'gy:m50') : null, s.fask ? B('👥 نظر گروه', 'gy:mask') : null, B('🏳️ کنار کشیدن', 'gy:mq')].filter(Boolean)]

// group messages: answers to the flag and taboo games
export async function playMsg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, t = norm(m.text || '')
  if (!t || t.startsWith('/') || t.length > 30) return false
  const fl = await load(env, 'fl' + chat)
  if (fl && fl.cur && fl.cur.slice(1).some(x => norm(x) === t)) {
    const { s, r } = await mutate(env, 'fl' + chat, s => { if (!s.cur || !s.cur.slice(1).some(x => norm(x) === t)) return false; s.pts[u.id] = [nm(u), ((s.pts[u.id] || [])[1] || 0) + 1]; const c = s.cur; s.cur = null; return c })
    if (r && r !== 'busy') {
      await addPts(env, chat, [[u.id, nm(u), 1]], 'flags')
      await say(env, chat, `✅ <b>${esc(nm(u))}</b>: ${r[0]} ${esc(r[1])}!`)
      if (s.round >= s.max) { await flagEnd(env, chat, s); await drop(env, 'fl' + chat) } else await flagNext(env, chat, s)
      return true
    }
  }
  const eg = await load(env, 'eg' + chat)
  if (eg && eg.cur && eg.cur.slice(2).some(x => norm(x) === t)) {
    const { s, r } = await mutate(env, 'eg' + chat, s => { if (!s.cur || !s.cur.slice(2).some(x => norm(x) === t)) return false; s.pts[u.id] = [nm(u), ((s.pts[u.id] || [])[1] || 0) + 1]; const c = s.cur; s.cur = null; return c })
    if (r && r !== 'busy') {
      await addPts(env, chat, [[u.id, nm(u), 1]], 'emoji')
      await say(env, chat, `✅ <b>${esc(nm(u))}</b>: ${r[0]} = ${esc(r[2])}!`)
      if (s.round >= s.max) { await emoEnd(env, chat, s); await drop(env, 'eg' + chat) } else await emoNext(env, chat, s)
      return true
    }
  }
  if (/^[\u0621-\u06cc]{2,14}$/.test(t)) { // word chain: one Persian word that starts with the right letter
    const wc = await load(env, 'wc' + chat)
    if (wc && Date.now() - wc.at > 300000) { await drop(env, 'wc' + chat); await wcEnd(env, chat, wc) }
    else if (wc && firstLetter(t) === lastLetter(wc.last).replace('آ', 'ا')) {
      if (wc.used.includes(t)) { await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '🤔' }] }); return true }
      const { s, r } = await mutate(env, 'wc' + chat, s => { if (s.used.includes(t) || firstLetter(t) !== lastLetter(s.last).replace('آ', 'ا')) return false; s.used.push(t); s.last = t; s.at = Date.now(); s.n++; s.pts[u.id] = [nm(u), ((s.pts[u.id] || [])[1] || 0) + 1]; if (s.used.length > 400) s.used = s.used.slice(-300); return true })
      if (r === true) {
        await addPts(env, chat, [[u.id, nm(u), 1]], 'wordchain')
        await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] })
        if (s.n % 10 === 0) await say(env, chat, `🔥 ${fa(s.n)} کلمه! حرف بعدی: «<b>${lastLetter(t)}</b>»`)
        return true
      }
    }
  }
  const tb = await load(env, 'tb' + chat)
  if (tb && norm(tb.w) === t && u.id !== tb.by) {
    await drop(env, 'tb' + chat)
    await addPts(env, chat, [[u.id, nm(u), 3], [tb.by, tb.n, 2]], 'taboo')
    await say(env, chat, `🎉 <b>${esc(nm(u))}</b> درست گفت: «${esc(tb.w)}»! (+۳) و ${esc(tb.n)} هم +۲\nدور بعد: /taboo`)
    return true
  }
  if (tb && u.id === tb.by && tb.ban.concat(tb.w).some(b => t.includes(norm(b)))) {
    await drop(env, 'tb' + chat)
    await say(env, chat, `🚫 ${esc(tb.n)} کلمه‌ی ممنوع گفت! کلمه «${esc(tb.w)}» بود. دور بعد: /taboo`)
    return true
  }
  return false
}
async function flagEnd(env, chat, s) {
  const l = Object.entries(s.pts).sort((a, b) => b[1][1] - a[1][1])
  await say(env, chat, '🏁 <b>پایان پرچم‌بازی</b>\n\n' + (l.length ? l.map(([id, [n, p]], i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${esc(n)} — ${fa(p)}`).join('\n') : 'کسی جواب نداد 😅') + '\n\nدوباره: /flags')
}

export async function playCb(ctx, c) {
  const { env } = ctx, p = String(c.data || '').split(':')
  if (p[0] !== 'gy') return false
  const chat = c.message.chat.id, mid = c.message.message_id, u = c.from
  const ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (p[1] === 'nh') {
    const { s, r } = await mutate(env, p[2], s => { s.y = s.y.filter(x => x !== u.id); s.n = s.n.filter(x => x !== u.id); (p[3] === 'y' ? s.y : s.n).push(u.id) })
    if (!s) { await ans('این سؤال تمام شده'); return true }
    await ans(p[3] === 'y' ? '✅' : '❌')
    const tot = s.y.length + s.n.length, pc = x => tot ? Math.round(100 * x / tot) : 0
    await edit(env, chat, mid, `🙋 <b>${esc(s.q)}</b>\n\n✅ آره: ${fa(s.y.length)} (${fa(pc(s.y.length))}٪) · ❌ نه: ${fa(s.n.length)} (${fa(pc(s.n.length))}٪)`, [[B('✅ آره', 'gy:nh:' + p[2] + ':y', 'success'), B('❌ نه', 'gy:nh:' + p[2] + ':n', 'danger')], [B('🔄 سؤال بعدی', 'gy:nhn')]])
    return true
  }
  if (p[1] === 'nhn') { await ans(); await playCmd(ctx, { chat: c.message.chat, from: u, message_id: mid }, 'neverhave', ''); return true }
  if (p[1] === 'egh') { const s = await load(env, 'eg' + chat); await ans(s && s.cur ? `${fa(norm(s.cur[2]).replace(/ /g, '').length)} حرف، با «${s.cur[2].charAt(0)}» شروع می‌شود` : '', true); return true }
  if (p[1] === 'egs') { const s = await load(env, 'eg' + chat); await ans(); if (!s || !s.cur) return true; await say(env, chat, `⏭ جواب: ${s.cur[0]} = ${esc(s.cur[2])}`); s.cur = null; if (s.round >= s.max) { await emoEnd(env, chat, s); await drop(env, 'eg' + chat) } else await emoNext(env, chat, s); return true }
  if (p[1] === 'fls') { const s = await load(env, 'fl' + chat); if (!s || !s.cur) { await ans(); return true } await ans(); await say(env, chat, `⏭ جواب: ${s.cur[0]} ${esc(s.cur[1])}`); s.cur = null; if (s.round >= s.max) { await flagEnd(env, chat, s); await drop(env, 'fl' + chat) } else await flagNext(env, chat, s); return true }
  if (p[1] === 'tbx') { const tb = await load(env, 'tb' + chat); await ans(); if (tb) { await drop(env, 'tb' + chat); await say(env, chat, `🏳️ کلمه «${esc(tb.w)}» بود. دور بعد: /taboo`) } return true }
  if (p[1] === 'mx') { await ans(); return true }
  const id = 'mi' + chat, s = await load(env, id)
  if (!s) { await ans('بازی تمام شده'); return true }
  if (u.id !== s.uid && p[1] !== 'mv') { await ans('این بازی مال ' + s.n + ' است 🙂'); return true }
  if (p[1] === 'mq') { await drop(env, id); await ans(); await addPts(env, chat, [[s.uid, s.n, s.step]], 'mill'); await edit(env, chat, mid, `🏳️ ${esc(s.n)} با ${fa(s.step ? LADDER[s.step - 1] : 0)} هزار امتیاز کنار کشید.`); return true }
  if (p[1] === 'm50' && s.f50) { s.f50 = false; const wrong = [0, 1, 2, 3].filter(i => i !== s.ans && i < s.opts.length); s.hide = shuffle(wrong).slice(0, 2); await save(env, id, s); await ans('دو گزینه رفت'); await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: millRows(s) } }); return true }
  if (p[1] === 'mask' && s.fask) { s.fask = false; s.votes = {}; await save(env, id, s); await ans(); await say(env, chat, `👥 ${esc(s.n)} نظر گروه را می‌خواهد! جواب درست کدام است؟`, [s.opts.map((o, i) => B(['الف', 'ب', 'ج', 'د'][i], 'gy:mv:' + i))]); await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: millRows(s) } }); return true }
  if (p[1] === 'mv') { const { s: s2 } = await mutate(env, id, s => { s.votes = s.votes || {}; s.votes[u.id] = +p[2] }); await ans('ثبت شد'); if (s2) { const cnt = [0, 0, 0, 0]; Object.values(s2.votes).forEach(v => cnt[v]++); await call(env, 'editMessageText', { chat_id: chat, message_id: mid, text: '👥 نظر گروه: ' + cnt.slice(0, s2.opts.length).map((n, i) => ['الف', 'ب', 'ج', 'د'][i] + ' ' + fa(n)).join(' · '), reply_markup: { inline_keyboard: [s2.opts.map((o, i) => B(['الف', 'ب', 'ج', 'د'][i], 'gy:mv:' + i))] } }) } return true }
  if (p[1] === 'ma') {
    const pick = +p[2]
    if (pick === s.ans) {
      s.step++
      if (s.step >= 15) { await drop(env, id); await ans('🏆'); await addPts(env, chat, [[s.uid, s.n, 15]], 'mill'); await edit(env, chat, mid, `🏆 <b>${esc(s.n)} میلیونر شد!</b> هر ۱۵ سؤال درست 🎉`); return true }
      await ans('✅ درست'); await edit(env, chat, mid, `✅ درست! ${esc(s.n)} به ${fa(LADDER[s.step - 1])} هزار امتیاز رسید.`); await millNext(env, chat, id, s); return true
    }
    await drop(env, id); await ans('❌'); const safe = s.step >= 10 ? LADDER[9] : s.step >= 5 ? LADDER[4] : 0
    await addPts(env, chat, [[s.uid, s.n, Math.floor(s.step / 5) * 5]], 'mill')
    await edit(env, chat, mid, `❌ اشتباه! جواب درست: <b>${esc(s.opts[s.ans])}</b>\n${esc(s.n)} با ${fa(safe)} هزار امتیاز (پله‌ی امن) تمام کرد. دوباره: /millionaire`)
    return true
  }
  await ans(); return true
}
