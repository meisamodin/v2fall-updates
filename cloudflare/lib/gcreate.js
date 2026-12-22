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
  ['simplify', /^(?:به زبان ساده|ساده) (?:بگو|کن|توضیح بده)$/, '🧒 <b>به زبان ساده</b>', 'Explain this text (a law, contract, letter or technical text) in very simple Persian: what it means, what the reader must do, and any deadline or risk. Short bullets.', 700, 'reply'],
  ['flash', /^فلش ?کارت (?:بساز|درست کن)$/, '🗂 <b>فلش‌کارت</b>', 'Make 12 flash cards in Persian from this study text: «❓ question — 💡 short answer», one per line. Only from the text.', 1000, 'reply'],
  ['eli10', /^(?:مثل|برای) (?:بچه|یه بچه)(?:ی)? (?:۱۰|10|ده) ساله توضیح بده[:：]?\s*([\s\S]{0,300})$/, '🧒 <b>مثل بچه‌ی ۱۰ ساله</b>', 'Explain the topic (or the replied text) to a 10-year-old in Persian with a simple everyday example and one fun fact. Max 8 lines.', 600, 'reply'],
  ['engcheck', /^(?:غلط ?های? )?انگلیسی(?:م)? رو (?:درست کن|بگیر|چک کن)$|^grammar check$/i, '🇬🇧 <b>بررسی انگلیسی</b>', 'Correct the English of this text. Give the corrected text, then list each mistake with a short Persian explanation.', 800, 'reply'],
  ['calorie', /^(?:کالری|چند کالری)(?:ش)?(?: داره)?[؟?]*$/, '🍽 <b>کالری تقریبی</b>', 'Look at this food photo. In Persian: what the dish is, rough portion, and an approximate calorie range, plus one healthier tip. Say clearly it is a rough estimate.', 400, 'photo'],
  ['plant', /^(?:این )?گیاه(?:ه)? چیه[؟?]*$|^اسم این گیاه[؟?]*$/, '🌿 <b>گیاه</b>', 'Identify this plant in Persian (common Persian and scientific name if possible), how sure you are, and short care tips: light, water, soil. If it may be toxic to children or pets, say so.', 500, 'photo'],
  ['fixit', /^(?:این )?(?:چش شده|خراب شده|مشکلش چیه)[؟?]*$/, '🔧 <b>چی شده؟</b>', 'Look at this photo of something broken (a pipe, car part, phone, appliance). In Persian: what the problem likely is, whether it is safe to fix at home, simple steps if so, and when to call a professional. Safety first.', 600, 'photo'],
  ['fridge', /^(?:با (?:این|اینا|اینها|این‌ها)|از یخچالم) چی (?:بپزم|درست کنم)[؟?]*$/, '🧊 <b>از یخچالت</b>', 'List the foods you can see in this fridge or kitchen photo, then suggest 2 Iranian dishes that use them with very short steps. Persian.', 700, 'photo'],
  ['congrats', /^(?:پیام )?تبریک (?:بنویس|بساز)(?: برای)?[:：]?\s*([\s\S]{2,200})$/, '🎉 <b>پیام تبریک</b>', 'Write 3 warm Persian congratulation messages for the occasion described (short, medium, formal). Emoji welcome.', 500, ''],
  ['condolence', /^(?:پیام )?تسلیت (?:بنویس|بساز)(?: برای)?[:：]?\s*([\s\S]{0,200})$/, '🖤 <b>پیام تسلیت</b>', 'Write 3 respectful Persian condolence messages (short, warm, formal). Gentle and sincere, no clichés overload.', 500, ''],
  ['speech', /^(?:یه )?(?:سخنرانی|متن سخنرانی) (?:کوتاه )?(?:بنویس|بساز)[:：]?\s*([\s\S]{2,300})$/, '🎤 <b>سخنرانی کوتاه</b>', 'Write a short Persian speech (about 1–2 minutes) for the event described: a warm opening, 2–3 points, and a closing.', 900, ''],
  ['contentplan', /^(?:ایده(?:\s*ی)? )?محتوا(?:ی)? (?:۳۰|30|سی) روزه[:：]?\s*([\s\S]{2,200})$/, '🗓 <b>تقویم محتوا</b>', 'Make a 30-day content plan in Persian for the page described: one short idea per day (format + topic), mixing education, behind the scenes, offers and engagement.', 1400, ''],
  ['script', /^(?:اسکریپت|سناریو) (?:ویدیو|ریلز|کوتاه)[:：]?\s*([\s\S]{2,200})$/, '🎬 <b>اسکریپت ۳۰ ثانیه‌ای</b>', 'Write a 30-second short-video script in Persian: hook (first 3 seconds), 3 scenes with what is shown and said, and a call to action.', 700, ''],
  ['adtext', /^(?:متن )?تبلیغ (?:کانال|پیج)(?:م)?[:：]?\s*([\s\S]{2,300})$/, '📣 <b>متن تبلیغ</b>', 'Write 3 short Persian ad texts for the channel or page described (for ad swaps), each with emoji, a hook and a join line. No false claims.', 600, ''],
  ['cvreview', /^رزومه(?:م)? رو (?:نقد کن|بررسی کن|ببین)$/, '📄 <b>نقد رزومه</b>', 'Review this résumé text in Persian: 3 strengths, 5 concrete improvements, and a better summary line. Be specific and kind.', 900, 'reply'],
  ['motivation', /^(?:نامه ی? )?انگیزشی (?:بنویس|بساز)[:：]?\s*([\s\S]{5,600})$/, '🎓 <b>نامه‌ی انگیزشی</b>', 'Write a motivation letter (SOP) in English from the facts given, about 350 words, honest and specific; leave [ ] where facts are missing. Then a short Persian note on what to personalise.', 1400, ''],
  ['workout', /^برنامه (?:ی )?ورزشی(?: من)?[:：]?\s*([\s\S]{2,300})$/, '🏋️ <b>برنامه‌ی ورزشی</b>', 'Make a simple weekly workout plan in Persian for the person described (level, goal, days, equipment). Include warm-up and rest days. Add: «اگر بیماری یا آسیب داری، اول با پزشک مشورت کن».', 900, ''],
  ['diet', /^برنامه (?:ی )?غذایی(?: ساده)?[:：]?\s*([\s\S]{2,300})$/, '🥗 <b>برنامه‌ی غذایی ساده</b>', 'Make a simple, balanced one-week Persian meal idea list (breakfast, lunch, dinner) with Iranian foods, for the goal described. No calorie targets or extreme diets. Add: «برای رژیم درمانی با متخصص تغذیه مشورت کن».', 1000, ''],
  ['shoplist', /^لیست خرید (?:برای|از)[:：]?\s*([\s\S]{2,200})$/, '🛒 <b>لیست خرید</b>', 'Make a shopping list in Persian for cooking the dish(es) described, with amounts for 4 people, grouped (میوه و سبزی، لبنیات، گوشت، خشکبار و ادویه).', 500, ''],
  ['excel', /^فرمول (?:اکسل|excel)[:：]?\s*([\s\S]{3,300})$/i, '📊 <b>فرمول اکسل</b>', 'Give the Excel/Google Sheets formula for what the user describes, explain each part in Persian, and one example.', 500, ''],
  ['chartexplain', /^(?:این )?نمودار(?:\s*(?:و|رو))? توضیح بده$/, '📈 <b>توضیح نمودار</b>', 'Explain this chart or graph photo in Persian: what is measured, the trend, the highest and lowest points, and one takeaway.', 600, 'photo'],
  ['menu', /^(?:این )?(?:منو|تابلو|متن)(?:\s*(?:و|رو))? ترجمه کن$/, '🌐 <b>ترجمه از عکس</b>', 'Translate all the text in this photo (a menu, sign, label or document) into Persian, keeping the structure. If it is a menu, add a short note on each dish.', 900, 'photo'],
  ['angrycust', /^جواب (?:مشتری|مشتری ی?) عصبانی$|^به این مشتری چی بگم[؟?]*$/, '🤝 <b>جواب مشتری</b>', 'Write 3 calm, polite Persian replies to this angry customer message: apologise for the experience, take responsibility where fair, give a concrete next step. No promises you cannot keep.', 600, 'reply'],
  ['gift', /^(?:ایده ی? )?کادو(?:یی)?(?: برای)?[:：]?\s*([\s\S]{2,200})$|^هدیه چی بخرم[:：]?\s*([\s\S]{0,200})$/, '🎁 <b>ایده‌ی هدیه</b>', 'Suggest 8 gift ideas in Persian for the person and budget described, available in Iran, each with one line why. Group by price.', 600, ''],
  ['bdaypoem', /^شعر تولد (?:برای )?([\s\S]{2,40})$/, '🎂 <b>شعر تولد</b>', 'Write a short, warm, original Persian birthday poem (6–8 lines, rhyming) using the name given.', 300, ''],
  ['wedding', /^متن کارت (?:عروسی|دعوت عروسی)[:：]?\s*([\s\S]{0,200})$/, '💍 <b>متن کارت عروسی</b>', 'Write 3 Persian wedding invitation card texts (classic with a verse from Hafez or Saadi, modern, short), with [ ] for names, date and place.', 600, ''],
  ['pricing', /^قیمت ?گذاری[:：]?\s*([\s\S]{5,300})$/, '💰 <b>قیمت‌گذاری</b>', 'Help price the product described: list costs to include, a simple formula (cost + margin), a suggested range with reasons, and 2 tips for selling in Iran. Say it is a suggestion only.', 700, ''],
  ['shipping', /^چک ?لیست ارسال(?: سفارش)?$/, '📦 <b>چک‌لیست ارسال</b>', 'A packing and shipping checklist for small online sellers in Iran: packaging, invoice, labeling, choosing post/tipax/courier, tracking code to the customer, photos before sending. Persian bullets.', 500, ''],
  ['idiom', /^اصطلاح (?:انگلیسی )?(?:روز|امروز)$/, '🇬🇧 <b>اصطلاح روز</b>', 'Give one useful English idiom: meaning in Persian, two example sentences with translation, and when not to use it.', 300, ''],
  ['major', /^(?:کدوم رشته|انتخاب رشته)[:：؟?]?\s*([\s\S]{0,300})$/, '🎓 <b>انتخاب رشته</b>', 'Help with choosing a university major in Iran from the interests and strengths given: 4 suggestions with why, job outlook in general terms, and questions to ask yourself. Add that a school counselor should be consulted.', 800, ''],
  ['tip', /^ترفند (اکسل|فتوشاپ|ورد|تلگرام|اندروید|آیفون|ویندوز)$/, '💡 <b>ترفند</b>', 'Give one practical, lesser-known tip for the named software, in Persian, with exact steps.', 300, ''],
  ['booksum', /^خلاصه(?:\s*ی)? کتاب[:：]?\s*([\s\S]{2,100})$/, '📚 <b>خلاصه‌ی کتاب</b>', 'Summarise the named book in Persian in one page: main idea, 5 key lessons, and who should read it. If you do not know the book well, say so instead of inventing.', 900, ''],
  ['weekend', /^آخر ?هفته (?:کجا بریم|چیکار کنیم)[؟?]*\s*(.{0,30})$/, '🗺 <b>آخر هفته</b>', 'Suggest 5 weekend ideas in or near the city given (or in general if none): outdoor, cultural, cheap, family and rainy-day options. Say to check opening hours.', 600, ''],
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
  if (mk[5] === 'photo' && !((m.reply_to_message && m.reply_to_message.photo) || m.photo)) return false
  if (mk[5] === 'reply' && !arg && !(m.reply_to_message && (m.reply_to_message.text || m.reply_to_message.caption))) return false
  if (await rlOver('mk:' + kind + ':' + chat, kind === 'alchemy' ? 30 : 10, 3600)) { await say(env, m, '⏳ کمی بعد دوباره امتحان کن.'); return true }
  let input = arg
  if (kind === 'caption') {
    const r = m.reply_to_message, ph = (r && r.photo) || m.photo
    if (ph) { try { const f = await call(env, 'getFile', { file_id: ph[ph.length - 1].file_id }); if (f && f.ok) { const b = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`)).arrayBuffer()); input = 'The product in the photo: ' + (await seeImage(env, b, 'Describe this product for a sales caption: what it is, colour, material, style.')) + (arg ? '\nSeller notes: ' + arg : '') } } catch (e) {} }
    if (!input) { await say(env, m, '✍️ روی عکس محصول ریپلای کن و بنویس «کپشن بنویس» (یا بنویس «کپشن بنویس: کفش چرم مشکی»).'); return true }
  }
  if (mk[5] === 'photo') {
    const r = m.reply_to_message, ph = (r && r.photo) || m.photo
    if (!ph) return false // no photo: not meant for this
    await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
    let out = ''; try { const f = await call(env, 'getFile', { file_id: ph[ph.length - 1].file_id }); if (f && f.ok) { const b = new Uint8Array(await (await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`)).arrayBuffer()); out = String(await seeImage(env, b, mk[3] + ' Answer in Persian.', true) || '') } } catch (e) {}
    await say(env, m, out ? `${mk[2]}\n\n${esc(out.trim().slice(0, 3600))}` : 'الان نشد؛ دوباره بزن.'); return true
  }
  if ((mk[5] === 'reply' || ['code', 'quizgen', 'tone', 'colloq', 'literary', 'email'].includes(kind)) && !input) { const r = m.reply_to_message; input = r ? String(r.text || r.caption || '') : ''; if (!input) { await say(env, m, 'روی پیام یا متن موردنظر ریپلای کن.'); return true } }
  if (kind === 'story' && !input) input = 'یک موضوع مهربان دلخواه'
  if (kind === 'film' && !input) input = 'هر ژانری'
  await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
  const a = await runChain(env, mk[3], [{ role: 'user', content: String(input).slice(0, 3000) }], { budget: 15000, maxTokens: mk[4] }).catch(() => null)
  await say(env, m, a && a.answer ? `${mk[2]}\n\n${esc(a.answer.trim().slice(0, 3600))}` : 'الان نشد؛ دوباره بزن.')
  return true
}
