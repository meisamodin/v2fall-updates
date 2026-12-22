// ✨ One-line AI makers and small offline helpers (round 31l–31n). Each is a word in groups (with or without a
// mention) and in private; each AI maker has its own hourly limit per chat.
//  «اسم بساز: پیج فروش لباس» · «کپشن بنویس» (on a product photo) · «رزومه بساز: …» · «چمدون سفر ترکیه»
//  «قصه شب» · «امشب چی ببینم؟ (ژانر)» · «کتاب بعدی: …» · «سرود گروه: کلمه‌ها…» · «گربه + آتش» (alchemy)
//  «بداهه» (an improv situation) · «رمزم امنه؟» · «تنفس» (a one-minute breathing exercise) · «ورزش امروز» · «ماه امشب»
import { runChain } from './llm.js'
import { rlOver } from './rl.js'
import { seeImage } from './groupbot.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const pick = a => a[Math.floor(Math.random() * a.length)]
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rp(m)))

// [kind, regex (group 1 = the topic), title, system prompt, max tokens]
const MAKERS = [
  ['name', /^اسم (?:بساز|پیشنهاد بده|بذار)(?: برای)?[:：]?\s*([\s\S]{2,200})$/, '🏷 <b>پیشنهاد اسم</b>', 'Suggest 8 short, catchy names in Persian (and 2 in Latin letters) for what the user describes, each with its meaning or why it fits in a few words. If it is a baby name, give real Persian names with meanings. A numbered list only.', 600],
  ['resume', /^رزومه (?:بساز|بنویس)[:：]?\s*([\s\S]{5,1500})$/, '📄 <b>رزومه</b>', 'Write a clean one-page résumé in Persian from the facts the user gives (sections: خلاصه، سوابق کاری، تحصیلات، مهارت‌ها، زبان). Never invent jobs or degrees; leave [ ] where something is missing. Then the same in short English.', 1400],
  ['suitcase', /^(?:چمدون|چمدان|چک ?لیست) سفر (?:به )?([\s\S]{2,60})$/, '🧳 <b>چمدان سفر</b>', 'For an Iranian travelling to the place given: a checklist in Persian with sections ویزا و مدارک، بیمه، پول و کارت (what works there for Iranians, in general terms), سیم‌کارت و اینترنت، برق و پریز، لباس برای فصل فعلی، نکته‌های مهم. Short bullet lines; say rules change and to check the embassy site.', 900],
  ['story', /^(?:قصه|داستان) (?:شب|خواب|برای (?:بچه|بچه‌ها|کودک))(?:\s+(?:درباره(?:‌ی)?|در مورد)\s*([\s\S]{2,100}))?$/, '🌙 <b>قصه‌ی شب</b>', 'Write a gentle Persian bedtime story for children (about 180 words), with a kind lesson and a calm ending. If a subject is given, use it.', 700],
  ['film', /^امشب چی (?:ببینم|ببینیم)[؟?]*\s*([\s\S]{0,80})$/, '🎬 <b>فیلم امشب</b>', 'Suggest 3 films or series for tonight in Persian (title in Persian and original, year, one spoiler-free line why). If a genre or mood is given, follow it. Family-safe unless asked otherwise.', 600],
  ['book', /^کتاب بعدی(?:م)?[:：]?\s*([\s\S]{2,200})$/, '📚 <b>کتاب بعدی</b>', 'The user lists books they liked. Suggest 4 books (Persian translations if they exist), each with author and one line on why they would like it. Persian.', 600],
  ['anthem', /^سرود گروه[:：]\s*([\s\S]{3,300})$/, '🎵 <b>سرود گروه</b>', 'Write a short, funny, original Persian anthem (8 lines, rhyming) for a Telegram group using the words given. Friendly; no politics or religion.', 500],
  ['alchemy', /^([\u0600-\u06ffa-zA-Z\s]{2,20})\s*\+\s*([\u0600-\u06ffa-zA-Z\s]{2,20})\s*[=؟?]*$/, '⚗️ <b>آزمایشگاه کیمیا</b>', 'A playful alchemy game: combine the two things into one creative result. Reply in Persian: the result with an emoji, then one funny line why. Two lines only.', 150],
  ['interview', /^تمرین مصاحبه(?: کاری)?(?: برای)?[:：]?\s*([\s\S]{2,120})$/, '🎤 <b>تمرین مصاحبه</b>', 'Act as an interviewer for the job given. Give 6 likely interview questions in Persian (mix of technical and behavioural), each with one short tip on a strong answer. End with: reply to this message with your answers and ask «جوابام چطوره؟» for feedback.', 900],
  ['apology', /^(?:عذرخواهی|معذرت ?خواهی) (?:بنویس|کن)[:：]?\s*([\s\S]{3,400})$/, '🙏 <b>متن عذرخواهی</b>', 'Write 3 short apology drafts in Persian for the situation given: one warm and personal, one simple and direct, one light with a touch of humour. Sincere, no excuses.', 600],
  ['contract', /^(?:متن )?قرارداد (?:بنویس|ساده)[:：]?\s*([\s\S]{5,600})$/, '📃 <b>متن ساده‌ی قرارداد</b>', 'Write a short, clear Persian agreement from the description: parties [blanks], subject, price and payment, dates, duties of each side, cancellation, and signatures. Mark unknowns with [ ]. Start with one line saying this is a draft and not legal advice; for big amounts ask a lawyer.', 1200],
  ['king', /^اگه (?:من )?(?:شاه|پادشاه|رئیس) (?:بودم|گروه بودم)[:：]?\s*([\s\S]{0,200})$/, '👑 <b>قانون اساسی خنده‌دار</b>', 'Write 5 funny, harmless «laws» for a Telegram group as if the user were its king, in Persian, numbered, with emoji. Never political or about real leaders.', 400],
  ['examplan', /^برنامه (?:ی )?(?:درسی|امتحان|مطالعه)[:：]?\s*([\s\S]{5,600})$/, '📅 <b>برنامه‌ی مطالعه</b>', 'Make a day-by-day Persian study plan from the exams, dates and subjects given: harder subjects earlier, review days before each exam, short breaks, one rest evening a week. A compact table-like list.', 1100],
  ['email', /^ایمیل (?:انگلیسی |رسمی )?(?:بنویس|بساز)[:：]?\s*([\s\S]{0,600})$/, '📧 <b>ایمیل</b>', 'Write a clear, polite, professional email in English for what the user describes (in Persian or English): a subject line, greeting, short body, and sign-off with [Name]. Then one line in Persian summarising what the email says.', 800],
  ['code', /^کد(?:ش)? رو توضیح بده$|^این کد چیکار میکنه[؟?]*$/, '💻 <b>توضیح کد</b>', 'Explain this code in Persian for a learner: what it does overall, then the important lines one by one, then any bug or risk you see. Keep code identifiers as they are.', 1200],
  ['quizgen', /^(?:از (?:این|این جزوه|این متن) )?(?:۱۰|10|ده) (?:تا )?سؤال بساز$|^(?:از (?:این|این جزوه|این متن) )?(?:۱۰|10|ده) (?:تا )?سوال بساز$/, '📝 <b>سؤال از متن</b>', 'From this study text, write 10 multiple-choice questions in Persian, each with 4 options and the right answer marked at the end of the list (e.g. «جواب: ب»). Only from the text.', 1500],
  ['tone', /^لحنش (?:تنده|بده|خوبه)[؟?]*$|^(?:این )?پیام(?:م)? تنده[؟?]*$/, '🌡 <b>لحن پیام</b>', 'Judge the tone of this Persian message in two lines: is it rude, cold, neutral or warm, and why. Then offer one calmer version that keeps the same meaning.', 400],
  ['literary', /^(?:کتابی|رسمی ?نوشتاری|ادبی) کن$/, '📜 <b>کتابی</b>', 'Rewrite this Persian text in correct formal written Persian (کتابی), same meaning. Reply with the new text only.', 700],
  ['bio', /^بیو (?:اینستا|اینستاگرام|تلگرام)?\s*(?:بساز|بنویس)[:：]?\s*([\s\S]{2,200})$/, '✨ <b>بیو</b>', 'Write 5 short Instagram bios in Persian (max 150 characters each, with emoji, line breaks allowed) from what the user says about themselves. Numbered.', 500],
  ['caption', /^کپشن (?:بنویس|بده|بساز)(?: برای)?[:：]?\s*([\s\S]{0,200})$/, '✍️ <b>کپشن</b>', 'Write 3 short Persian Instagram/Telegram captions for selling this product (one friendly, one luxury, one with a call to action), each with 4–6 fitting Persian hashtags. No false claims about the product.', 700],
]
const IMPROV = ['آسانسور گیر کرده و تو با رئیست تنهایی. اولین جمله‌ات؟', 'مهمونی رفتی و فهمیدی تولد خودته ولی هیچ‌کس بهت نگفته. چی می‌گی؟', 'تاکسی‌ات اشتباهی رفته کرج. به راننده چی می‌گی؟', 'مامانت پیام داده «بیا کارت دارم» و دیگه جواب نمی‌ده. چی جواب می‌دی؟',
  'گربه‌ی همسایه هر روز میاد خونه‌تون و حالا با یه دوست اومده. چی کار می‌کنی؟', 'سر امتحان فهمیدی جزوه‌ی یه درس دیگه رو خوندی. اولین کارت؟', 'وسط تماس تصویری فهمیدی دوربینت روشن بوده و پیژامه پوشیدی. چی می‌گی؟', 'یه نفر تو صف نونوایی می‌گه «من فقط یه دونه می‌خوام». جوابت؟',
  'اینترنت وسط ارسال مهم‌ترین فایل زندگیت قطع شد. حرف اولت؟', 'فهمیدی کل گروه یه هفته‌ست برات سورپرایز تولد آماده می‌کنن ولی لو رفته. چی کار می‌کنی؟']
const MOVES = [['🏃 جامپینگ جک', '۳۰ ثانیه'], ['🦵 اسکات', '۱۵ بار'], ['💪 شنا (روی زانو هم قبول)', '۱۰ بار'], ['🧱 پلانک', '۳۰ ثانیه'], ['🦿 لانج', '۱۰ بار هر پا'], ['🍑 پل باسن', '۱۵ بار'], ['🚴 دوچرخه‌ی دراز کش', '۲۰ بار'], ['🧗 کوهنورد', '۳۰ ثانیه'], ['🪑 دیپ با صندلی', '۱۰ بار'], ['🙆 کشش بدن', '۶۰ ثانیه']]

export function createWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').trim()
  for (const [k, re] of MAKERS) { const m = re.exec(t); if (m) return [k, k === 'alchemy' ? m[1].trim() + ' + ' + m[2].trim() : (m[1] || '').trim()] }
  if (/^(بداهه|بداهه ?گویی)$/.test(t)) return ['improv', '']
  if (/^(رمزم امنه|رمز من امنه|پسوردم امنه)[؟?]*$/.test(t)) return ['pass', '']
  if (/^(تنفس|تمرین تنفس|نفس عمیق)$/.test(t)) return ['breath', '']
  if (/^(ورزش امروز|ورزش تو خونه|ورزش در خانه)$/.test(t)) return ['workout', '']
  if (/^(ماه امشب|ماه امشب چطوره|ماه کامله)[؟?]*$/.test(t)) return ['moon', '']
  return null
}

// the moon's age from a known new moon (6 Jan 2000 18:14 UTC), synodic month 29.53059 days
function moon() {
  const age = ((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) % 29.530588853, p = age / 29.530588853
  const ph = [[0.03, '🌑', 'ماه نو'], [0.22, '🌒', 'هلال رو به افزایش'], [0.28, '🌓', 'تربیع اول'], [0.47, '🌔', 'رو به کامل'], [0.53, '🌕', 'ماه کامل (بدر)'], [0.72, '🌖', 'رو به کاهش'], [0.78, '🌗', 'تربیع دوم'], [0.97, '🌘', 'هلال رو به کاهش'], [1.01, '🌑', 'ماه نو']].find(x => p < x[0])
  const lit = Math.round((1 - Math.cos(2 * Math.PI * p)) / 2 * 100), toFull = ((0.5 - p + 1) % 1) * 29.53, toNew = ((1 - p) % 1) * 29.53
  return `${ph[1]} <b>ماه امشب: ${ph[2]}</b>\nروشنایی: ${fa(lit)}٪ · سن ماه: ${fa(Math.round(age))} روز\n🌕 ماه کامل بعدی: ${toFull < 1 ? 'امشب' : 'حدود ' + fa(Math.round(toFull)) + ' روز دیگر'}\n🌑 ماه نو بعدی: حدود ${fa(Math.round(toNew))} روز دیگر`
}

export async function createCmd(ctx, m, kind, arg) {
  const { env } = ctx, chat = m.chat.id
  if (kind === 'improv') { await say(env, m, '🎭 <b>بداهه</b>\n\n' + pick(IMPROV) + '\n\n<i>بامزه‌ترین جواب را با ❤️ انتخاب کنید. بعدی: «بداهه»</i>'); return true }
  if (kind === 'pass') { await say(env, m, '🔐 <b>رمزت امنه؟</b> (رمزت را اینجا ننویس!) به این‌ها جواب بده:\n\n1. کمتر از ۱۲ حرف است؟\n2. اسم، تاریخ تولد، شماره موبایل یا کد ملی در آن هست؟\n3. همین رمز را جای دیگری هم استفاده کرده‌ای؟\n4. فقط عدد یا فقط حروف است؟\n5. کلمه‌ی معمولی مثل password، 123456 یا عشق؟\n\nاگر حتی یکی «آره» است، عوضش کن: یک جمله‌ی بلند و بی‌معنی مثل «گربه‌ی‌آبی‌سه‌شنبه‌ها‌چای‌می‌خورد۴۷» بهتر از رمز کوتاه پیچیده است. برای هر سایت رمز جدا و یک برنامه‌ی مدیریت رمز. تأیید دو مرحله‌ای را هم روشن کن.'); return true }
  if (kind === 'breath') {
    const r = await say(env, m, '🫁 <b>یک دقیقه تنفس</b>\nآماده؟ شانه‌ها را شل کن…')
    if (r && r.ok) { const id = r.result.message_id, step = ['🟢 دم… ۴ ثانیه', '⏸ نگه دار… ۴ ثانیه', '🔵 بازدم… ۶ ثانیه']; for (let k = 0; k < 3; k++) for (const s of step) { await new Promise(x => setTimeout(x, 2500)); await call(env, 'editMessageText', { chat_id: chat, message_id: id, parse_mode: 'HTML', text: `🫁 <b>یک دقیقه تنفس</b> — دور ${fa(k + 1)} از ۳\n\n${s}` }) } await call(env, 'editMessageText', { chat_id: chat, message_id: id, parse_mode: 'HTML', text: '🫁 <b>آفرین 🌿</b>\nسه دور دم ۴، نگه‌داشتن ۴، بازدم ۶. هر وقت تنش داشتی تکرار کن: «تنفس»' }) }
    return true
  }
  if (kind === 'workout') { const d = Math.floor(Date.now() / 864e5), l = Array.from({ length: 5 }, (_, i) => MOVES[(d * 3 + i * 7) % MOVES.length]); await say(env, m, '🏋️ <b>ورزش امروز در خانه</b> (۳ دور، بین دورها ۱ دقیقه استراحت)\n\n' + l.map(x => `${x[0]} — ${x[1]}`).join('\n') + '\n\n<i>اگر بیماری یا آسیب داری، اول با پزشک مشورت کن. فردا حرکت‌ها عوض می‌شوند.</i>'); return true }
  if (kind === 'moon') { await say(env, m, moon()); return true }
  const mk = MAKERS.find(x => x[0] === kind); if (!mk) return false
  if (await rlOver('mk:' + kind + ':' + chat, kind === 'alchemy' ? 30 : 10, 3600)) { await say(env, m, '⏳ کمی بعد دوباره امتحان کن.'); return true }
  let input = arg
  if (kind === 'caption') {
    const r = m.reply_to_message, ph = (r && r.photo) || m.photo
    if (ph) { try { const f = await call(env, 'getFile', { file_id: ph[ph.length - 1].file_id }); if (f && f.ok) { const b = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`)).arrayBuffer()); input = 'The product in the photo: ' + (await seeImage(env, b, 'Describe this product for a sales caption: what it is, colour, material, style.')) + (arg ? '\nSeller notes: ' + arg : '') } } catch (e) {} }
    if (!input) { await say(env, m, '✍️ روی عکس محصول ریپلای کن و بنویس «کپشن بنویس» (یا بنویس «کپشن بنویس: کفش چرم مشکی»).'); return true }
  }
  if (['code', 'quizgen', 'tone', 'colloq', 'literary', 'email'].includes(kind) && !input) { const r = m.reply_to_message; input = r ? String(r.text || r.caption || '') : ''; if (!input) { await say(env, m, 'روی پیام یا متن موردنظر ریپلای کن.'); return true } }
  if (kind === 'story' && !input) input = 'یک موضوع مهربان دلخواه'
  if (kind === 'film' && !input) input = 'هر ژانری'
  await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
  const a = await runChain(env, mk[3], [{ role: 'user', content: String(input).slice(0, 3000) }], { budget: 15000, maxTokens: mk[4] }).catch(() => null)
  await say(env, m, a && a.answer ? `${mk[2]}\n\n${esc(a.answer.trim().slice(0, 3600))}` : 'الان نشد؛ دوباره بزن.')
  return true
}
