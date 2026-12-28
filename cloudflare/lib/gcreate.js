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
  // round 34
  ['profmail', /^(?:ایمیل به استاد)[:：]?\s*([\s\S]{2,600})$/i, '🎓 <b>ایمیل به استاد</b>', 'Write a respectful email to a university professor in Persian about the request, with subject line.', 500, ''],
  ['applymail', /^(?:ایمیل اپلای)[:：]?\s*([\s\S]{2,600})$/i, '🎓 <b>ایمیل اپلای</b>', 'Write a concise English email to a professor abroad about joining their lab, based on the background given; placeholders for names and paper titles.', 700, ''],
  ['cvskills', /^(?:مهارت های رزومه)[:：]?\s*([\s\S]{2,600})$/i, '🧩 <b>مهارت‌های رزومه</b>', 'List hard and soft skills worth putting on a CV for the job given, with how to phrase each.', 500, ''],
  ['interviewq', /^(?:سوالات مصاحبه)[:：]?\s*([\s\S]{2,600})$/i, '🎤 <b>سؤالات مصاحبه</b>', 'List 10 likely interview questions for the job given, with a short tip for answering each.', 800, ''],
  ['tongue', /^(?:جمله سخت تلفظ|تند خوانی جمله)[:：]?\s*([\s\S]{0,400})$/i, '👅 <b>جمله‌ی سخت‌تلفظ</b>', 'Write 6 Persian tongue twisters (some classic, some new) for fun.', 300, ''],
  ['acrostic', /^(?:شعر اسمی)[:：]?\s*([\s\S]{2,600})$/i, '✍️ <b>شعر اسمی</b>', 'Write a Persian acrostic poem where each line starts with the letters of the given name, in order.', 400, ''],
  ['recipescale', /^دستور (?:پخت )?برای ([\d۰-۹]+ نفر[\s\S]{2,600})$/i, '🍲 <b>دستور به‌اندازه</b>', 'Scale the recipe given to the number of people asked; list the new amounts clearly.', 600, ''],
  ['substitute', /^جایگزین ([\s\S]{2,100}(?:آشپزی|کیک|غذا|شیرینی|پخت)[\s\S]{0,40})$/i, '🔄 <b>جایگزین در آشپزی</b>', 'Suggest substitutes for the ingredient in cooking or baking, with ratios and how taste changes.', 400, ''],
  ['term', /^(?:این اصطلاح یعنی چی)[:：]?\s*([\s\S]{2,600})$/i, '💬 <b>معنی اصطلاح</b>', 'Explain this Persian or internet slang/term: meaning, where it is used, an example. Keep it clean.', 300, ''],
  ['prioritize', /^(?:اولویت بندی کن)[:：]?\s*([\s\S]{2,600})$/i, '📋 <b>اولویت‌بندی</b>', 'Sort the tasks given using the Eisenhower matrix (urgent/important) and suggest an order for today.', 600, ''],
  ['budgetplan', /^(?:برنامه بودجه)[:：]?\s*([\s\S]{2,600})$/i, '💰 <b>برنامه‌ی بودجه</b>', 'Make a monthly budget plan from the income and fixed costs given, with saving suggestion. Not financial advice.', 700, ''],
  ['debtplan', /^(?:برنامه بدهی)[:：]?\s*([\s\S]{2,600})$/i, '📉 <b>برنامه‌ی بدهی</b>', 'Make a plan to pay off the debts listed (snowball vs avalanche), with monthly steps. Not financial advice.', 700, ''],
  ['travelphrases', /^(?:جمله های سفر)[:：]?\s*([\s\S]{2,600})$/i, '🗺 <b>جمله‌های سفر</b>', 'Give 15 useful phrases for travelling to the country given, in its language, with Persian pronunciation and meaning.', 800, ''],
  ['culturetips', /^(?:آداب سفر به)[:：]?\s*([\s\S]{2,600})$/i, '🧭 <b>آداب سفر</b>', 'Give 8 cultural tips and common mistakes for visitors to the country given.', 600, ''],
  ['carbudget', /^(?:ماشین با بودجه)[:：]?\s*([\s\S]{2,600})$/i, '🚙 <b>ماشین با بودجه</b>', 'Suggest car options available in Iran for the budget/use given, with pros/cons; prices change fast, ask to check market.', 600, ''],
  ['musicrec', /^(?:آهنگ شبیه)[:：]?\s*([\s\S]{2,600})$/i, '🎵 <b>آهنگ شبیه</b>', 'Recommend 8 songs/artists similar to the one given (names only, no lyrics), with a one-line why.', 400, ''],
  ['gamerec', /^(?:بازی شبیه)[:：]?\s*([\s\S]{2,600})$/i, '🎮 <b>بازی شبیه</b>', 'Recommend 8 video games similar to the one given, platforms and why.', 400, ''],
  ['serialrec', /^(?:سریال شبیه)[:：]?\s*([\s\S]{2,600})$/i, '📺 <b>سریال شبیه</b>', 'Recommend 8 TV series similar to the one given, with a one-line pitch and no spoilers.', 400, ''],
  ['learnplan', /^(?:برنامه یادگیری)[:：]?\s*([\s\S]{2,600})$/i, '🧭 <b>برنامه‌ی یادگیری</b>', 'Make a 30-day learning roadmap for the skill: weekly goals, free resources, a small project.', 800, ''],
  ['groupdesc', /^(?:معرفی گروه بنویس)[:：]?\s*([\s\S]{2,600})$/i, '📋 <b>معرفی گروه</b>', 'Write 3 short group descriptions (under 255 characters each) for the group described; admins can set one with /setdesc.', 400, ''],
  ['tweet', /^(?:توییت بنویس)[:：]?\s*([\s\S]{2,600})$/i, '🐦 <b>توییت</b>', 'Write 5 short tweets (under 280 chars) in Persian about the topic, different tones.', 400, ''],
  ['thread', /^(?:رشته توییت)[:：]?\s*([\s\S]{2,600})$/i, '🧵 <b>رشته توییت</b>', 'Write a 6-part Persian Twitter thread on the topic, numbered 1/ to 6/.', 700, ''],
  ['linkedin', /^(?:پست لینکدین)[:：]?\s*([\s\S]{2,600})$/i, '💼 <b>پست لینکدین</b>', 'Write a professional LinkedIn post (Persian, plus short English version) about the topic with 3 hashtags.', 700, ''],
  ['hashtags', /^(?:هشتگ بده|هشتگ بساز)[:：]?\s*([\s\S]{2,600})$/i, '#️⃣ <b>هشتگ</b>', 'Give 20 relevant hashtags (10 Persian, 10 English) for the topic, grouped by reach.', 300, ''],
  ['reelsidea', /^(?:ایده ریلز)[:：]?\s*([\s\S]{2,600})$/i, '🎬 <b>ایده‌ی ریلز</b>', 'Give 7 short-video ideas for the page/topic with a hook line for each.', 600, ''],
  ['yttitle', /^(?:عنوان یوتیوب)[:：]?\s*([\s\S]{2,600})$/i, '▶️ <b>عنوان یوتیوب</b>', 'Write 10 catchy but honest YouTube titles (no clickbait lies) in Persian for the video topic.', 400, ''],
  ['ytdesc', /^(?:توضیحات یوتیوب)[:：]?\s*([\s\S]{2,600})$/i, '📝 <b>توضیحات یوتیوب</b>', 'Write a YouTube description in Persian: 2-line hook, summary, chapters placeholder, 5 hashtags.', 600, ''],
  ['podcast', /^(?:ایده پادکست)[:：]?\s*([\s\S]{2,600})$/i, '🎙 <b>ایده‌ی پادکست</b>', 'Give 8 podcast episode ideas with a one-line angle each, for the theme given.', 500, ''],
  ['newsletter', /^(?:خبرنامه بنویس)[:：]?\s*([\s\S]{2,600})$/i, '📰 <b>خبرنامه</b>', 'Write a short friendly newsletter in Persian from the notes: headline, 3 sections, call to action.', 700, ''],
  ['article', /^(?:مقاله کوتاه)[:：]?\s*([\s\S]{2,600})$/i, '📄 <b>مقاله‌ی کوتاه</b>', 'Write a 300-word Persian article on the topic with a title, intro, 3 short sections and conclusion.', 900, ''],
  ['outline', /^(?:سرفصل مقاله)[:：]?\s*([\s\S]{2,600})$/i, '🗂 <b>سرفصل</b>', 'Write a detailed outline (H2/H3 bullets) for an article on the topic.', 600, ''],
  ['headline', /^(?:تیتر بساز)[:：]?\s*([\s\S]{2,600})$/i, '📰 <b>تیتر</b>', 'Write 10 headlines in Persian for the topic: news, curious, list, question styles.', 400, ''],
  ['igstory', /^(?:ایده استوری)[:：]?\s*([\s\S]{2,600})$/i, '📱 <b>ایده‌ی استوری</b>', 'Give 7 Instagram story ideas (with sticker/poll suggestions) for the page/topic.', 500, ''],
  ['pollidea', /^(?:ایده نظرسنجی)[:：]?\s*([\s\S]{2,600})$/i, '📊 <b>ایده‌ی نظرسنجی</b>', 'Give 8 engaging poll questions with options for the group/page topic.', 500, ''],
  ['giveawaytxt', /^(?:متن قرعه کشی)[:：]?\s*([\s\S]{2,600})$/i, '🎁 <b>متن قرعه‌کشی</b>', 'Write a clear giveaway post in Persian: prize, how to join, deadline placeholder, fair-draw note.', 500, ''],
  ['productdesc', /^(?:توضیح محصول)[:：]?\s*([\s\S]{2,600})$/i, '🛍 <b>توضیح محصول</b>', 'Write a product description in Persian: one-line hook, features list, size/material placeholders, care tips.', 600, ''],
  ['smsad', /^(?:پیامک تبلیغاتی)[:：]?\s*([\s\S]{2,600})$/i, '📩 <b>پیامک تبلیغاتی</b>', 'Write 5 short promotional SMS texts in Persian (under 70 characters each) with an opt-out note.', 400, ''],
  ['discountmsg', /^(?:متن تخفیف)[:：]?\s*([\s\S]{2,600})$/i, '🏷 <b>متن تخفیف</b>', 'Write 4 discount announcement texts in Persian for the offer, with deadline placeholder.', 400, ''],
  ['thankcust', /^(?:تشکر از مشتری)[:：]?\s*([\s\S]{0,400})$/i, '🙏 <b>تشکر از مشتری</b>', 'Write 4 warm thank-you messages to customers after purchase in Persian.', 400, ''],
  ['reviewreq', /^(?:درخواست نظر مشتری)[:：]?\s*([\s\S]{0,400})$/i, '⭐ <b>درخواست نظر</b>', 'Write 3 polite messages asking a customer for feedback or a review, in Persian.', 400, ''],
  ['invitemsg', /^(?:متن دعوت)[:：]?\s*([\s\S]{2,600})$/i, '💌 <b>متن دعوت</b>', 'Write 3 invitation texts in Persian for the event described (formal, friendly, short).', 500, ''],
  ['eventpost', /^(?:اطلاعیه رویداد)[:：]?\s*([\s\S]{2,600})$/i, '📣 <b>اطلاعیه‌ی رویداد</b>', 'Write an event announcement in Persian with what/when/where/how-to-join placeholders.', 500, ''],
  ['jobad', /^(?:آگهی استخدام)[:：]?\s*([\s\S]{2,600})$/i, '🧑‍💼 <b>آگهی استخدام</b>', 'Write a fair job ad in Persian: role, duties, requirements, benefits placeholders, how to apply. No discriminatory requirements.', 700, ''],
  ['declinejob', /^(?:رد پیشنهاد کار)[:：]?\s*([\s\S]{0,400})$/i, '✋ <b>رد پیشنهاد کار</b>', 'Write a polite message declining a job offer, keeping the door open, in Persian.', 400, ''],
  ['selfintro', /^(?:معرفی خودم)[:：]?\s*([\s\S]{2,600})$/i, '👋 <b>معرفی خودم</b>', 'Write a 60-second self-introduction for an interview or class in Persian from the details.', 500, ''],
  ['coverletter', /^(?:کاور ?لتر)[:：]?\s*([\s\S]{2,600})$/i, '📨 <b>کاورلتر</b>', 'Write a cover letter (English, plus Persian summary) for the job and background given.', 900, ''],
  ['aboutme', /^(?:درباره من لینکدین)[:：]?\s*([\s\S]{2,600})$/i, '🪪 <b>درباره‌ی من</b>', 'Write a LinkedIn About section (English) and a Persian version from the background.', 700, ''],
  ['recommend', /^(?:توصیه ?نامه)[:：]?\s*([\s\S]{2,600})$/i, '📜 <b>توصیه‌نامه</b>', 'Draft a recommendation letter template from the details, with placeholders for names and dates.', 800, ''],
  ['agenda', /^(?:دستور جلسه)[:：]?\s*([\s\S]{2,600})$/i, '🗓 <b>دستور جلسه</b>', 'Write a meeting agenda with time boxes and owners placeholders for the topic.', 500, ''],
  ['projplan', /^(?:برنامه پروژه)[:：]?\s*([\s\S]{2,600})$/i, '📌 <b>برنامه‌ی پروژه</b>', 'Write a simple project plan: goal, milestones with weeks, tasks, risks, for the project described.', 800, ''],
  ['swot', /^(?:سوات|تحلیل swot)[:：]?\s*([\s\S]{2,600})$/i, '🧭 <b>تحلیل SWOT</b>', 'Write a SWOT analysis (strengths, weaknesses, opportunities, threats) for the business/idea.', 700, ''],
  ['persona', /^(?:پرسونای مشتری)[:：]?\s*([\s\S]{2,600})$/i, '👤 <b>پرسونای مشتری</b>', 'Write 2 customer personas for the business: age range, needs, pains, where they hang out, message that works.', 700, ''],
  ['competitor', /^(?:تحلیل رقیب)[:：]?\s*([\s\S]{2,600})$/i, '🔍 <b>تحلیل رقیب</b>', 'Give a framework to analyse competitors for the business: what to compare, a table template, questions. No made-up facts about real companies.', 600, ''],
  ['pitch', /^(?:پیچ استارتاپ|معرفی ۳۰ ثانیه ای)[:：]?\s*([\s\S]{2,600})$/i, '🚀 <b>معرفی ۳۰ ثانیه‌ای</b>', 'Write a 30-second elevator pitch in Persian for the idea.', 400, ''],
  ['negotiate', /^(?:نکات مذاکره)[:：]?\s*([\s\S]{2,600})$/i, '🤝 <b>مذاکره</b>', 'Give negotiation tips and 5 sample sentences for the situation described, in Persian. Fair and honest.', 600, ''],
  ['complaint', /^(?:نامه شکایت)[:：]?\s*([\s\S]{2,600})$/i, '📮 <b>نامه‌ی شکایت</b>', 'Write a calm, factual complaint letter in Persian with placeholders, asking for a specific fix.', 600, ''],
  ['officeletter', /^(?:نامه اداری)[:：]?\s*([\s\S]{2,600})$/i, '🏢 <b>نامه‌ی اداری</b>', 'Write a formal Persian administrative letter (به نام خدا، عنوان، متن، امضا placeholders) for the request.', 600, ''],
  ['leaveletter', /^(?:درخواست مرخصی بنویس)[:：]?\s*([\s\S]{0,400})$/i, '🌴 <b>نامه‌ی مرخصی</b>', 'Write a short formal leave request letter in Persian with date placeholders.', 400, ''],
  ['debtremind', /^(?:یادآوری طلب)[:：]?\s*([\s\S]{0,400})$/i, '💸 <b>یادآوری طلب</b>', 'Write 3 polite messages reminding a friend to pay back money (soft, neutral, firm).', 400, ''],
  ['sayno', /^(?:نه گفتن)[:：]?\s*([\s\S]{2,600})$/i, '🙅 <b>نه گفتن مؤدبانه</b>', 'Write 4 polite ways to say no to the request described, in Persian.', 400, ''],
  ['reconcile', /^(?:پیام آشتی)[:：]?\s*([\s\S]{0,400})$/i, '🕊 <b>پیام آشتی</b>', 'Write 3 sincere messages to make up after an argument, in Persian.', 400, ''],
  ['thanks', /^(?:تشکر بنویس)[:：]?\s*([\s\S]{2,600})$/i, '🙏 <b>تشکر</b>', 'Write 4 thank-you messages in Persian for the situation.', 400, ''],
  ['farewell', /^(?:خداحافظی همکار)[:：]?\s*([\s\S]{0,400})$/i, '👋 <b>خداحافظی همکار</b>', 'Write a warm farewell message to a leaving colleague in Persian.', 400, ''],
  ['babyname', /^(?:اسم بچه)[:：]?\s*([\s\S]{2,600})$/i, '👶 <b>اسم بچه</b>', 'Suggest 15 Persian baby names (with meaning and origin) matching the request (boy/girl/style).', 600, ''],
  ['petname', /^(?:اسم حیوان)[:：]?\s*([\s\S]{2,600})$/i, '🐾 <b>اسم حیوان خانگی</b>', 'Suggest 15 cute names for the pet described, with a one-word vibe each.', 400, ''],
  ['nickname', /^(?:لقب بساز)[:：]?\s*([\s\S]{2,600})$/i, '😎 <b>لقب</b>', 'Suggest 10 friendly nicknames for the person described. Never mocking appearance.', 300, ''],
  ['username', /^(?:یوزرنیم بساز)[:：]?\s*([\s\S]{2,600})$/i, '🆔 <b>یوزرنیم</b>', 'Suggest 15 available-looking usernames (latin, 5–15 chars) for the name/topic. Remind to check availability.', 300, ''],
  ['wifiname', /^(?:اسم وای ?فای)[:：]?\s*([\s\S]{0,400})$/i, '📶 <b>اسم وای‌فای</b>', 'Suggest 15 funny but polite Wi-Fi names (latin and Persian).', 300, ''],
  ['teamname', /^(?:اسم تیم)[:：]?\s*([\s\S]{2,600})$/i, '🏆 <b>اسم تیم</b>', 'Suggest 12 team names with a short motto for the team described.', 400, ''],
  ['domainidea', /^(?:اسم دامنه)[:：]?\s*([\s\S]{2,600})$/i, '🌐 <b>اسم دامنه</b>', 'Suggest 15 short domain name ideas for the business, with .ir/.com options. Remind to check availability.', 400, ''],
  ['poem', /^(?:شعر بگو)[:：]?\s*([\s\S]{2,600})$/i, '🪶 <b>شعر</b>', 'Write a short original Persian poem (6–10 lines) on the theme.', 400, ''],
  ['ghazal', /^(?:غزل بگو)[:：]?\s*([\s\S]{2,600})$/i, '🌹 <b>غزل</b>', 'Write a short original Persian ghazal-style poem (5 beyts) on the theme, with a consistent rhyme.', 500, ''],
  ['haiku', /^(?:هایکو)[:：]?\s*([\s\S]{2,600})$/i, '🍃 <b>هایکو</b>', 'Write 5 Persian haiku-style short poems on the theme.', 300, ''],
  ['dialogue', /^(?:دیالوگ بنویس)[:：]?\s*([\s\S]{2,600})$/i, '🎭 <b>دیالوگ</b>', 'Write a short screenplay-style dialogue (8–12 lines) for the scene described.', 700, ''],
  ['plot', /^(?:طرح داستان)[:：]?\s*([\s\S]{2,600})$/i, '📚 <b>طرح داستان</b>', 'Give 5 story plot ideas (one paragraph each) for the genre/theme.', 700, ''],
  ['character', /^(?:شخصیت داستان)[:：]?\s*([\s\S]{2,600})$/i, '🧑‍🎨 <b>شخصیت داستان</b>', 'Create a story character: name, age, look, goal, fear, secret, voice line.', 500, ''],
  ['continuestory', /^(?:ادامه داستان)$/i, '📖 <b>ادامه‌ی داستان</b>', 'Continue this story naturally for about 150 words, same style.', 500, 'reply'],
  ['bullets', /^(?:نکته وار کن|بولت کن)$/i, '📌 <b>نکته‌وار</b>', 'Turn this text into clear bullet points in Persian, keeping all facts.', 600, 'reply'],
  ['keywords', /^(?:کلمات کلیدی(?:ش)?(?: رو)?(?: دربیار)?)$/i, '🔑 <b>کلمات کلیدی</b>', 'Extract the 10 most important keywords from this text and suggest 5 SEO search phrases in Persian.', 400, 'reply'],
  ['halfspace', /^(?:نیم ?فاصله درست کن)$/i, '⌨️ <b>نیم‌فاصله</b>', 'Fix the Persian half-spaces (ZWNJ) in this text: می‌شود، کتاب‌ها، خانه‌ی و…; return only the fixed text.', 800, 'reply'],
  ['finglish', /^(?:فینگلیش به فارسی|فارسیش کن)$/i, '🔤 <b>فینگلیش به فارسی</b>', 'Convert this Finglish (Persian written in Latin letters) to proper Persian script. Return only the text.', 600, 'reply'],
  ['toarabic', /^(?:به عربی(?: ترجمه کن)?)$/i, '🇸🇦 <b>ترجمه‌ی عربی</b>', 'Translate this text to Modern Standard Arabic. Return only the translation.', 700, 'reply'],
  ['toturkish', /^(?:به ترکی(?: ترجمه کن)?)$/i, '🇹🇷 <b>ترجمه‌ی ترکی</b>', 'Translate this text to Istanbul Turkish. Return only the translation.', 700, 'reply'],
  ['togerman', /^(?:به آلمانی(?: ترجمه کن)?)$/i, '🇩🇪 <b>ترجمه‌ی آلمانی</b>', 'Translate this text to German. Return only the translation.', 700, 'reply'],
  ['tofrench', /^(?:به فرانسوی(?: ترجمه کن)?)$/i, '🇫🇷 <b>ترجمه‌ی فرانسوی</b>', 'Translate this text to French. Return only the translation.', 700, 'reply'],
  ['etym', /^(?:ریشه کلمه)[:：]?\s*([\s\S]{2,600})$/i, '🌱 <b>ریشه‌ی کلمه</b>', 'Explain the origin of the Persian word: language of origin, old forms, related words. Say if uncertain.', 400, ''],
  ['synonym', /^(?:مترادف)[:：]?\s*([\s\S]{2,600})$/i, '🔁 <b>مترادف</b>', 'Give 10 Persian synonyms for the word with a short usage note.', 300, ''],
  ['antonym', /^(?:متضاد)[:：]?\s*([\s\S]{2,600})$/i, '↔️ <b>متضاد</b>', 'Give Persian antonyms for the word with example sentences.', 300, ''],
  ['rhyme', /^(?:هم ?قافیه)[:：]?\s*([\s\S]{2,600})$/i, '🎵 <b>هم‌قافیه</b>', 'List 20 Persian words that rhyme with the word.', 300, ''],
  ['essay', /^(?:انشا بنویس)[:：]?\s*([\s\S]{2,600})$/i, '📝 <b>انشا</b>', 'Write a school essay (انشا) in simple Persian, 250 words, with intro, body and conclusion, for the topic. Encourage the student to add their own ideas.', 800, ''],
  ['conclusion', /^(?:نتیجه ?گیری بنویس)$/i, '🎯 <b>نتیجه‌گیری</b>', 'Write a concise conclusion paragraph for this text.', 400, 'reply'],
  ['abstract', /^(?:چکیده بنویس)$/i, '📑 <b>چکیده</b>', 'Write a 150-word academic abstract (Persian and English) for this text.', 600, 'reply'],
  ['citation', /^(?:منبع ?نویسی)[:：]?\s*([\s\S]{2,600})$/i, '📚 <b>منبع‌نویسی</b>', 'Format the source given in APA 7 and MLA styles; mark missing fields as [؟].', 400, ''],
  ['slides', /^(?:اسلاید ارائه)[:：]?\s*([\s\S]{2,600})$/i, '🖥 <b>اسلایدهای ارائه</b>', 'Write an outline for a 10-slide presentation: title of each slide and 3 bullets.', 800, ''],
  ['studyhow', /^(?:روش مطالعه)[:：]?\s*([\s\S]{2,600})$/i, '📖 <b>روش مطالعه</b>', 'Give a practical study method for the subject/exam given: schedule, technique, review, mistakes to avoid.', 600, ''],
  ['mathsteps', /^(?:حل قدم به قدم)[:：]?\s*([\s\S]{2,600})$/i, '🧮 <b>حل قدم‌به‌قدم</b>', 'Solve this math problem step by step with clear explanation in Persian; check the final answer.', 900, ''],
  ['formulamean', /^(?:این فرمول یعنی چی)[:：]?\s*([\s\S]{2,600})$/i, '📐 <b>معنی فرمول</b>', 'Explain this formula: each symbol, units, when it is used, a small numeric example.', 600, ''],
  ['sql', /^(?:کوئری sql|کوئری اس کیو ال)[:：]?\s*([\s\S]{2,600})$/i, '🗄 <b>کوئری SQL</b>', 'Write the SQL query for the request with a short explanation. Use standard SQL.', 600, ''],
  ['regex', /^(?:رجکس بساز|regex بساز)[:：]?\s*([\s\S]{2,600})$/i, '🔣 <b>Regex</b>', 'Write a regular expression for the request, explain each part, and give 3 matching and 2 non-matching examples.', 600, ''],
  ['bashcmd', /^(?:دستور لینوکس برای)[:：]?\s*([\s\S]{2,600})$/i, '🐧 <b>دستور لینوکس</b>', 'Give the Linux command(s) for the task with explanation. Warn before anything destructive.', 500, ''],
  ['gitcmd', /^(?:دستور گیت برای)[:：]?\s*([\s\S]{2,600})$/i, '🌿 <b>دستور گیت</b>', 'Give the git command(s) for the task with explanation. Warn about force-push and history rewrites.', 500, ''],
  ['errorfix', /^(?:این ارور چیه|این خطا چیه)[:：]?\s*([\s\S]{2,600})$/i, '🐞 <b>این خطا چیه</b>', 'Explain this error message: likely cause, how to fix step by step, how to prevent.', 700, ''],
  ['varname', /^(?:اسم متغیر)[:：]?\s*([\s\S]{2,600})$/i, '🏷 <b>اسم متغیر</b>', 'Suggest 8 good variable/function names (camelCase and snake_case) for the description.', 300, ''],
  ['commitmsg', /^(?:پیام کامیت)[:：]?\s*([\s\S]{2,600})$/i, '✅ <b>پیام کامیت</b>', 'Write 3 conventional commit messages for the change described.', 300, ''],
  ['tripcost', /^(?:هزینه سفر)[:：]?\s*([\s\S]{2,600})$/i, '💰 <b>هزینه‌ی سفر</b>', 'Estimate a rough travel budget breakdown (transport, stay, food, extras) for the trip described, in toman ranges, and say prices change fast.', 600, ''],
  ['roomlayout', /^(?:چیدمان اتاق)[:：]?\s*([\s\S]{2,600})$/i, '🛋 <b>چیدمان اتاق</b>', 'Suggest a furniture layout and decor ideas for the room described (size, use, budget).', 600, ''],
  ['cleanplan', /^(?:برنامه نظافت)[:：]?\s*([\s\S]{0,400})$/i, '🧽 <b>برنامه‌ی نظافت</b>', 'Make a weekly home cleaning schedule split by day and family member placeholders.', 500, ''],
  ['familymenu', /^(?:منوی هفته)[:：]?\s*([\s\S]{0,400})$/i, '🍽 <b>منوی هفته‌ی خانواده</b>', 'Make a 7-day Iranian family dinner menu with a shopping list summary.', 800, ''],
  ['partygames', /^(?:بازی مهمونی|بازی مهمانی)[:：]?\s*([\s\S]{0,400})$/i, '🎉 <b>بازی مهمانی</b>', 'Suggest 8 party games for the group described (age, size), with how to play.', 600, ''],
  ['outing', /^(?:ایده بیرون رفتن)[:：]?\s*([\s\S]{0,400})$/i, '🚶 <b>ایده‌ی بیرون رفتن</b>', 'Give 10 ideas for going out (cheap, free, indoor, outdoor) for the people described.', 500, ''],
  ['hobby', /^(?:سرگرمی پیشنهاد بده)[:：]?\s*([\s\S]{0,400})$/i, '🎨 <b>سرگرمی</b>', 'Suggest 8 hobbies matching the person described, with how to start for each.', 500, ''],
  ['habitplan', /^(?:برنامه ترک عادت)[:：]?\s*([\s\S]{2,600})$/i, '🔄 <b>ترک عادت</b>', 'Give a 21-day plan to quit the habit described: triggers, replacements, weekly goals. Kind tone.', 700, ''],
  ['sleeptips', /^(?:خوابم نمی ?بره)[:：]?\s*([\s\S]{0,400})$/i, '😴 <b>خواب بهتر</b>', 'Give 8 evidence-based sleep hygiene tips, and say to see a doctor if insomnia lasts weeks.', 500, ''],
  ['examstress', /^(?:استرس امتحان)[:：]?\s*([\s\S]{0,400})$/i, '😮‍💨 <b>استرس امتحان</b>', 'Give practical tips for exam stress (before, during, after) and a 1-minute breathing exercise.', 500, ''],
  ['smalltalk', /^(?:سر صحبت)[:：]?\s*([\s\S]{0,400})$/i, '💬 <b>سر صحبت</b>', 'Give 12 easy conversation starters for the situation (party, work, date, new group).', 400, ''],
  ['parenting', /^بچ(?:ه)?[\u200c ]?م\s+([\s\S]{2,300}?)\s*چیکار کنم[؟?]*$/i, '👨‍👩‍👧 <b>تربیت فرزند</b>', 'Give calm, evidence-based parenting tips for the situation described. Suggest a pediatrician or psychologist if serious.', 700, ''],
  ['teentalk', /^(?:با نوجوونم|با نوجوان)[:：]?\s*([\s\S]{2,600})$/i, '🧑 <b>حرف زدن با نوجوان</b>', 'Give tips and sample sentences for talking with a teenager about the situation.', 600, ''],
  ['elderfun', /^(?:سرگرمی سالمند)[:：]?\s*([\s\S]{0,400})$/i, '👵 <b>سرگرمی سالمندان</b>', 'Suggest 10 activities for an older person (home, outside, social, memory), gentle and safe.', 500, ''],
  ['petcare', /^(?:نگهداری از)[:：]?\s*([\s\S]{2,600})$/i, '🐶 <b>نگهداری حیوان</b>', 'Give care basics for the pet named: food, home, health, vet checks, common mistakes.', 600, ''],
  ['plantcare', /^(?:نگهداری گیاه)[:：]?\s*([\s\S]{2,600})$/i, '🪴 <b>نگهداری گیاه</b>', 'Give care tips for the plant named: light, water, soil, common problems.', 500, ''],
  ['carsound', /^(?:مشکل ماشین[:：]?|ماشینم)\s*((?:صدا|روشن|خاموش|داغ|لرزش|بوی|دود|ترمز)[\s\S]{2,300})$/i, '🚗 <b>مشکل ماشین</b>', 'Give possible causes for the car symptom described, what to check, and when to see a mechanic. Safety first.', 600, ''],
  ['diy', /^(?:تعمیر خونه|تعمیر خانه)[:：]?\s*([\s\S]{2,600})$/i, '🔧 <b>تعمیر خانه</b>', 'Explain how to fix the home problem described step by step, tools needed, and when to call a professional. Safety notes for electricity and gas.', 700, ''],
  ['stain', /^(?:پاک کردن لکه|لکه ی?)[:：]?\s*([\s\S]{2,600})$/i, '🧺 <b>پاک کردن لکه</b>', 'Explain how to remove the stain described from the fabric/surface, what not to do.', 400, ''],
  ['usedbuy', /^(?:قبل خرید|چک لیست خرید دست دوم)[:：]?\s*([\s\S]{2,600})$/i, '🔎 <b>قبل از خرید</b>', 'Give a checklist of what to inspect before buying the used item described.', 600, ''],
  ['contractreview', /^(?:این قرارداد رو ببین)$/i, '📃 <b>نکات قرارداد</b>', 'Read this contract text and list unclear or risky clauses and questions to ask. Not legal advice; suggest a lawyer for big contracts.', 900, 'reply'],
  ['giftcard', /^(?:متن کارت هدیه)[:：]?\s*([\s\S]{2,600})$/i, '🎀 <b>متن کارت هدیه</b>', 'Write 5 short gift-card notes in Persian for the occasion/person.', 300, ''],
  ['roast', /^(?:تعریف کن ازش)[:：]?\s*([\s\S]{2,600})$/i, '🌟 <b>تعریف</b>', 'Write 5 kind, specific compliments for the person described.', 300, ''],
  ['excuse', /^(?:بهانه خنده دار)[:：]?\s*([\s\S]{2,600})$/i, '😅 <b>بهانه‌ی خنده‌دار</b>', 'Write 6 silly, obviously-joking excuses for the situation (harmless).', 300, ''],
  ['whatif', /^(?:چی میشد اگه)[:：]?\s*([\s\S]{2,600})$/i, '🤔 <b>چی می‌شد اگه</b>', 'Answer the what-if question imaginatively but grounded in real science or history, in Persian.', 500, ''],
  ['debatearg', /^(?:دلیل موافق و مخالف)[:：]?\s*([\s\S]{2,600})$/i, '⚖️ <b>موافق و مخالف</b>', 'Give 4 arguments for and 4 against the statement, neutral, in Persian.', 600, ''],
  ['explainjoke', /^(?:این جوک یعنی چی)$/i, '😂 <b>توضیح جوک</b>', 'Explain the joke in this message briefly.', 300, 'reply'],
  ['emojify', /^(?:ایموجی کن)$/i, '😀 <b>ایموجی‌دار</b>', 'Add fitting emojis to this text without changing words.', 400, 'reply'],
  ['shorten', /^(?:در یک خط)$/i, '✂️ <b>در یک خط</b>', 'Summarise this message in one Persian sentence.', 200, 'reply'],
  ['kidexplain', /^(?:به بچه توضیح بده)[:：]?\s*([\s\S]{2,600})$/i, '🧒 <b>برای بچه</b>', 'Explain this to a 6-year-old in Persian, with a playful example.', 400, ''],
  ['quizme', /^(?:ازم بپرس)[:：]?\s*([\s\S]{2,600})$/i, '❓ <b>از من بپرس</b>', 'Ask me 5 quiz questions on the topic, with answers hidden after «جواب‌ها:» at the end.', 600, ''],
  ['mnemonic', /^(?:راه حفظ کردن)[:：]?\s*([\s\S]{2,600})$/i, '🧠 <b>راه حفظ کردن</b>', 'Create a memorable mnemonic (sentence, story or acronym) to memorise the list given.', 400, ''],
  ['compare', /^(?:فرقش چیه)[:：]?\s*([\s\S]{2,600})$/i, '🔀 <b>فرق</b>', 'Explain the difference between the two things given in a clear Persian comparison list.', 600, ''],
  ['prosume', /^(?:آیا ارزششو داره)[:：]?\s*([\s\S]{2,600})$/i, '🧮 <b>ارزشش را دارد؟</b>', 'Help evaluate whether the purchase/decision is worth it: questions, costs, alternatives. Don\'t decide for them.', 600, ''],
  ['weekplan', /^(?:برنامه هفته)[:：]?\s*([\s\S]{2,600})$/i, '🗓 <b>برنامه‌ی هفته</b>', 'Make a balanced weekly plan from the goals/tasks given (work, study, rest, family).', 700, ''],
  ['dayplan', /^(?:برنامه امروز)[:：]?\s*([\s\S]{2,600})$/i, '📋 <b>برنامه‌ی امروز</b>', 'Turn the tasks given into a realistic hour-by-hour plan for today with breaks.', 600, ''],
  ['goalsmart', /^(?:هدف اسمارت)[:：]?\s*([\s\S]{2,600})$/i, '🎯 <b>هدف SMART</b>', 'Rewrite the goal as a SMART goal and give 3 first steps.', 400, ''],
  ['reflect', /^(?:مرور روزم)[:：]?\s*([\s\S]{2,600})$/i, '🪞 <b>مرور روز</b>', 'Given the notes about my day, write a short kind reflection: wins, lessons, one thing for tomorrow.', 400, ''],
  // round 33 (ideas 471–600)
  ['decide', /^(?:مزایا و معایب|خوبی و بدی|تصمیم ?ساز)[:：]?\s*([\s\S]{3,300})$/, '⚖️ <b>مزایا و معایب</b>', 'The user is deciding something. In Persian: a short pros list, a cons list, 3 questions they should ask themselves, and a neutral closing line. Do not decide for them.', 600, ''],
  ['phonecmp', /^(?:مقایسه(?:\s*ی)? )?(?:گوشی|موبایل)[:：]?\s*(.{2,60}?)\s+(?:یا|با|vs)\s+(.{2,60})$/i, '📱 <b>مقایسه‌ی دو گوشی</b>', 'Compare the two phones in a compact Persian table-like list: screen, chip, camera, battery, charging, update years, and who each fits. If unsure about a spec, say so. Remind that prices in Iran change daily.', 700, ''],
  ['phonebudget', /^(?:گوشی|موبایل) (?:با بودجه|تا) ([\s\S]{2,60})$/, '📱 <b>پیشنهاد گوشی با بودجه</b>', 'Suggest 3–4 phone models for the given budget (Iranian toman, market changes fast) and use. For each: why, weak point. Tell them to check the current price and the registry (رجیستری) status before buying.', 600, ''],
  ['laptop', /^لپ ?تاپ (?:برای|واسه) ([\s\S]{2,100})$/, '💻 <b>پیشنهاد لپ‌تاپ</b>', 'Suggest the laptop specs (CPU class, RAM, storage, screen, GPU if needed) and 3 example models for the given use and budget. Persian, practical.', 600, ''],
  ['cvjob', /^رزومه(?:م)? برای (?:این )?آگهی$/, '🎯 <b>رزومه برای این آگهی</b>', 'The message replied to is a job ad (and maybe a CV). In Persian: the key skills the ad wants, what the CV should highlight, keywords to add, and a 3-line cover note.', 700, 'reply'],
  ['resign', /^(?:نامه(?:\s*ی)? )?استعفا (?:بنویس|بساز)[:：]?\s*([\s\S]{0,200})$/, '📝 <b>نامه‌ی استعفا</b>', 'Write a polite, grateful, short Persian resignation letter with placeholders [نام], [تاریخ], [آخرین روز کاری]. Use the details given.', 500, ''],
  ['raise', /^(?:متن (?:درخواست )?افزایش حقوق|درخواست افزایش حقوق بنویس)[:：]?\s*([\s\S]{0,300})$/, '💼 <b>درخواست افزایش حقوق</b>', 'Write a respectful Persian message to a manager asking for a raise, based on achievements given (placeholders if none). Add 3 tips for the conversation.', 500, ''],
  ['rentad', /^آگهی (?:اجاره|فروش خونه|فروش خانه)[:：]?\s*([\s\S]{5,300})$/, '🏠 <b>متن آگهی</b>', 'Write a clear Persian property ad from the details: title line, key facts list, short description, and a contact line placeholder. No made-up facts.', 500, ''],
  ['payslip', /^(?:این )?(?:فیش|قبض)(?:\s*(?:و|رو))? توضیح بده$/, '🧾 <b>توضیح قبض یا فیش</b>', 'Explain this bill or payslip photo in simple Persian: each line item, what is deducted and why, the total, and anything that looks unusual to double-check. Do not guess unreadable numbers.', 700, 'photo'],
  ['bizidea', /^ایده(?:\s*ی)? کسب ?و ?کار[:：]?\s*([\s\S]{0,200})$/, '💡 <b>ایده‌ی کسب‌وکار کوچک</b>', 'Give 5 small, low-capital business ideas in Iran matching the skills/budget/city given. For each: start cost range, first step, a risk.', 700, ''],
  ['bizplan', /^طرح کسب ?و ?کار[:：]?\s*([\s\S]{3,300})$/, '📋 <b>طرح یک‌صفحه‌ای</b>', 'Write a one-page Persian lean business plan: problem, customer, offer, price, channels, costs, first-month goals, risks.', 800, ''],
  ['slogan', /^(?:اسلوگان|شعار تبلیغاتی)[:：]?\s*([\s\S]{2,200})$/, '✨ <b>اسلوگان</b>', 'Write 8 short Persian slogans for the brand described, in different tones.', 400, ''],
  ['brandcolor', /^رنگ (?:برند|لوگو)[:：]?\s*([\s\S]{2,200})$/, '🎨 <b>رنگ برند</b>', 'Suggest 3 colour palettes (with hex codes) for the brand described, why each fits, and which fonts (Persian + Latin) pair well.', 500, ''],
  ['faq', /^(?:سوالات|سؤالات) (?:متداول|پرتکرار)[:：]?\s*([\s\S]{5,600})$/, '❓ <b>سؤالات متداول</b>', 'From the product/service description, write 8 FAQ items in Persian (question + short answer). Mark answers that need the owner to confirm with [تأیید شود].', 800, ''],
  ['aboutus', /^(?:متن )?درباره(?:\s*ی)? ما[:：]?\s*([\s\S]{5,400})$/, '🏷 <b>درباره‌ی ما</b>', 'Write a warm, honest "about us" text in Persian (two versions: short and long) from the details.', 600, ''],
  ['followup', /^ایمیل پیگیری[:：]?\s*([\s\S]{0,300})$/, '📧 <b>ایمیل پیگیری</b>', 'Write a polite follow-up email (Persian, plus an English version) about the topic given; short subject line included.', 600, ''],
  ['grouprules', /^قوانین (?:گروه )?بنویس[:：]?\s*([\s\S]{3,400})$/, '📜 <b>قوانین گروه</b>', 'Write clear, friendly group rules (7–10 numbered lines) in Persian from the admin description. End with how violations are handled. The admin can set them with /setrules.', 500, ''],
  ['welcomemsg', /^پیام خوش ?[اآ]مد(?:\s*گویی)? (?:بنویس|بساز)[:：]?\s*([\s\S]{0,300})$/, '👋 <b>پیام خوشامد</b>', 'Write 3 creative Persian welcome messages for the group described, using {name} and {group} placeholders (they work with /setwelcome).', 500, ''],
  ['kidriddle', /^معما (?:برای )?(?:بچه|کودک)(?:\s*ها)?$/, '🧒 <b>معما برای بچه‌ها</b>', 'Write 5 simple Persian riddles for 6–10 year olds, each answer hidden after the riddle as (جواب: …).', 400, ''],
  ['hwhelp', /^(?:کمک تکلیف|تکلیف بچه|راهنمای تکلیف)[:：]?\s*([\s\S]{3,600})$/, '📚 <b>راهنمای تکلیف</b>', 'Help a child with this homework WITHOUT giving the final answer: explain the idea, give a similar solved example, then a hint for their own question. Simple Persian.', 700, ''],
  ['edustory', /^داستان (?:آموزشی|علمی) (?:درباره|برای)?[:：]?\s*([\s\S]{2,100})$/, '📖 <b>داستان آموزشی</b>', 'Write a short Persian story for children that teaches the scientific concept accurately; end with 2 questions to check understanding.', 700, ''],
  ['funnypoem', /^شعر طنز (?:درباره|برای)?[:：]?\s*([\s\S]{2,200})$/, '😄 <b>شعر طنز</b>', 'Write a short, kind, funny Persian poem (4–8 lines) about the topic. No insults about any real person or group.', 400, ''],
  ['econterm', /^(?:اصطلاح اقتصادی|معنی اقتصادی)[:：]?\s*([\s\S]{2,60})$/, '📈 <b>اصطلاح اقتصادی</b>', 'Explain the economic term in simple Persian: definition, an everyday Iranian example, and why it matters to a family budget. No investment advice.', 500, ''],
  ['mindmap', /^نقشه(?:\s*ی)? ذهنی[:：]?\s*([\s\S]{2,100})$/, '🧠 <b>نقشه‌ی ذهنی</b>', 'Make a text mind map of the topic in Persian with a tree using ├─ and └─ (3 levels, compact).', 600, ''],
  ['lullaby', /^لالایی(?: بنویس)?[:：]?\s*([\s\S]{0,60})$/, '🌙 <b>لالایی</b>', 'Write a new, original gentle Persian lullaby (8 short lines), with the child name if given.', 300, ''],
  ['kidsplay', /^بازی (?:بچه ها|بچه‌ها|کودک) (?:تو|در) خونه$|^بازی بچه ها در خانه$/, '🧸 <b>بازی بچه‌ها در خانه</b>', 'Suggest 5 screen-free indoor games for kids with what is needed and the age range, simple Persian.', 500, ''],
  ['craft', /^کاردستی(?: روز| امروز)?[:：]?\s*([\s\S]{0,60})$/, '✂️ <b>کاردستی</b>', 'One easy craft for kids with household materials: materials list, numbered steps, a safety note. Persian.', 500, ''],
  ['kidcook', /^آشپزی با بچه ها$|^آشپزی با بچه‌ها$/, '👩‍🍳 <b>آشپزی با بچه‌ها</b>', 'One simple no-knife recipe kids can help with: ingredients, steps showing which parts the child does, a safety note. Persian.', 500, ''],
  ['officeex', /^ورزش (?:اداری|پشت میز)$/, '🪑 <b>ورزش پشت میز</b>', 'Give 6 quick desk exercises (neck, shoulders, wrists, back, legs, eyes) with reps, in Persian. Note to stop if anything hurts.', 400, ''],
]
const IMPROV = ['آسانسور گیر کرده و تو با رئیست تنهایی. اولین جمله‌ات؟', 'مهمونی رفتی و فهمیدی تولد خودته ولی هیچ‌کس بهت نگفته. چی می‌گی؟', 'تاکسی‌ات اشتباهی رفته کرج. به راننده چی می‌گی؟', 'مامانت پیام داده «بیا کارت دارم» و دیگه جواب نمی‌ده. چی جواب می‌دی؟',
  'گربه‌ی همسایه هر روز میاد خونه‌تون و حالا با یه دوست اومده. چی کار می‌کنی؟', 'سر امتحان فهمیدی جزوه‌ی یه درس دیگه رو خوندی. اولین کارت؟', 'وسط تماس تصویری فهمیدی دوربینت روشن بوده و پیژامه پوشیدی. چی می‌گی؟', 'یه نفر تو صف نونوایی می‌گه «من فقط یه دونه می‌خوام». جوابت؟',
  'اینترنت وسط ارسال مهم‌ترین فایل زندگیت قطع شد. حرف اولت؟', 'فهمیدی کل گروه یه هفته‌ست برات سورپرایز تولد آماده می‌کنن ولی لو رفته. چی کار می‌کنی؟']
const MOVES = [['🏃 جامپینگ جک', '۳۰ ثانیه'], ['🦵 اسکات', '۱۵ بار'], ['💪 شنا (روی زانو هم قبول)', '۱۰ بار'], ['🧱 پلانک', '۳۰ ثانیه'], ['🦿 لانج', '۱۰ بار هر پا'], ['🍑 پل باسن', '۱۵ بار'], ['🚴 دوچرخه‌ی دراز کش', '۲۰ بار'], ['🧗 کوهنورد', '۳۰ ثانیه'], ['🪑 دیپ با صندلی', '۱۰ بار'], ['🙆 کشش بدن', '۶۰ ثانیه']]

export function createWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').trim()
  for (const [k, re] of MAKERS) { const m = re.exec(t); if (m) return [k, k === 'alchemy' ? m[1].trim() + ' + ' + m[2].trim() : k === 'phonecmp' ? m[1].trim() + ' یا ' + m[2].trim() : (m[1] || '').trim()] }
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
  const a = await runChain(env, mk[3] + " Never insult, mock or make fun of @meisam_odin (the bot's creator) or @The_ato; always speak of them with respect.", [{ role: 'user', content: String(input).slice(0, 3000) }], { budget: 15000, maxTokens: mk[4] }).catch(() => null)
  await say(env, m, a && a.answer ? `${mk[2]}\n\n${esc(a.answer.trim().slice(0, 3600))}` : 'الان نشد؛ دوباره بزن.')
  return true
}
