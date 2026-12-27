// Ideas 401–700 that the bot did not have yet (the rest were duplicates of existing features):
//  📚 daily cards: «گرامر روز» «پایتون روز» «دانشمند ایرانی» «جای دیدنی روز»… (one AI card per topic per day, cached) · /dailycard topic on
//  🔐 more guides: «آموزش تایید دو مرحله ای» «پسورد منیجر» «دیپ فیک» «موقعیت عکس» «گوشی بچه ها» «اپ جاسوسی» «امنیت حساب بانکی» «خرید امن» «فروشنده دیوار» «کیف پول کریپتو» «عکس پرسنلی»
//  🧳 checklists: «چک لیست کمپینگ» «سفر خارجی» «مهمانی» «عروسی» «اسباب کشی»
//  🛰 «فیلترشکن خاموش کنم؟ سایت» · «کدوم سایتا با فیلترشکن باز نمیشن؟»
//  🎮 «کلمه ممنوع» · «حدس ساعت» · «بازی شمارش» · «دروغ سنج» · «سکه شانس» · «ماجراجویی» (AI, buttons) · «مین روب»
//  👥 /weekq سؤال هفته · /adminnote دفترچه‌ی ادمین · /vip خبر ورود عضو ویژه · /botcheck ربات‌های گروه
//  🏪 /restock خبر موجود شدن · «تخفیف پله ای» · «سود محصول» · /leave مرخصی · /standup گزارش روزانه
//  🏡 /every هر N روز یادم بنداز · /pantry تاریخ انقضا · /grow نمودار رشد بچه · /stars ستاره‌ی بچه‌ها
//  🏁 /challenge چالش گروهی روزانه (خواب زود، بدون شکر، کتاب، بدون شبکه‌ی اجتماعی، روز بدون شکایت…)
import { runChain } from './llm.js'
import { rlOver } from './rl.js'
import { isAdmin } from './groupbot.js'
import { link } from './ghelp.js'
import { load, save, mutate, drop, addPts, later } from './games.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٫]/g, '.').replace(/[٬,](?=\d{3})/g, '')
const norm = t => String(t || '').trim().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u200c\u200d]/g, '').replace(/\s+/g, ' ').toLowerCase()
const pick = a => a[Math.floor(Math.random() * a.length)]
const B = (text, data) => ({ text, callback_data: data })
const nm = u => String((u && (u.first_name || u.username)) || '').slice(0, 20)
const tehran = () => new Date(Date.now() + 12600000)
const today = () => tehran().toISOString().slice(0, 10)
const dayNo = () => Math.floor((Date.now() + 12600000) / 864e5)
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const post = (env, chat, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}))
const edit = (env, msg, text, rows) => call(env, 'editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: rows || [] } })

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS n4_kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS n4_rem (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, k TEXT, t TEXT, every INTEGER, next INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS n4_log (chat INTEGER, uid INTEGER, k TEXT, v TEXT, at INTEGER)')])
    READY = true
  }
  return d
}
const kget = async (d, k) => { const r = await d.prepare('SELECT v FROM n4_kv WHERE k = ?').bind(k).first(); try { return r ? JSON.parse(r.v) : null } catch (e) { return null } }
const kput = (d, k, v) => d.prepare('INSERT OR REPLACE INTO n4_kv (k, v, at) VALUES (?, ?, ?)').bind(k, JSON.stringify(v), now()).run()
const kdel = (d, k) => d.prepare('DELETE FROM n4_kv WHERE k = ?').bind(k).run()

// ---- daily cards (one AI card per topic per day, shared by every chat) ----
const CARD = [
  ['grammar', 'گرامر روز', '🇬🇧 گرامر روز', 'One English grammar point for Persian speakers: rule in Persian, 3 example sentences with Persian translation, one common mistake.'],
  ['talk', 'مکالمه روز', '🗣 مکالمه‌ی روز', 'A short everyday English dialogue (6 lines, two people) on a daily-life situation, each line with Persian translation, then 3 useful phrases.'],
  ['estory', 'داستان انگلیسی', '📘 داستان کوتاه انگلیسی', 'A 120-word easy (A2) English story, then 5 key words with Persian meaning and one comprehension question.'],
  ['german', 'آلمانی روز', '🇩🇪 آلمانی روز', '5 useful German words/phrases with pronunciation in Persian letters and meaning, plus one mini sentence.'],
  ['turkish', 'ترکی روز', '🇹🇷 ترکی استانبولی روز', '5 useful Istanbul Turkish words/phrases with pronunciation in Persian letters and meaning, plus one mini sentence.'],
  ['arabic', 'عربی روز', '📗 عربی روز', 'A school-level Arabic point for Iranian students: one grammar or vocabulary point with 3 examples and Persian translation.'],
  ['math', 'ریاضی روز', '➗ ریاضی روز', 'One math question for a random Iranian school grade (say the grade), with the answer hidden after the word «جواب:» and a one-line method.'],
  ['physics', 'فیزیک روز', '⚛️ فیزیک با مثال', 'One physics idea explained with an everyday Iranian-life example, a formula if useful, and one check question.'],
  ['chem', 'شیمی روز', '🧪 شیمی روز', 'One chemistry fact or concept explained playfully with a safe everyday example (never a dangerous experiment), plus a quick quiz question.'],
  ['bio', 'زیست روز', '🧬 زیست روز', 'One biology concept (cell, body, plants, ecology) explained simply with an analogy and one check question.'],
  ['history', 'تاریخ ایران', '🏛 تاریخ ایران', 'A short, accurate, neutral story-like card about one event or figure from Iranian history before 1900 (say the period). No politics of today.'],
  ['geo', 'جغرافی روز', '🗺 جغرافی روز', 'One geography fact card: a country, river, mountain or climate idea, with 3 facts and one quiz question.'],
  ['arrayeh', 'آرایه روز', '🪶 آرایه‌ی ادبی روز', 'One Persian literary device (آرایه) for school: definition, a classical example verse (public domain), and how to spot it.'],
  ['kidcode', 'برنامه نویسی بچه ها', '🧒 برنامه‌نویسی برای بچه‌ها', 'One programming idea for kids 8–12 with an unplugged activity or Scratch idea, simple Persian.'],
  ['python', 'پایتون روز', '🐍 پایتون روز', 'One Python tip with a tiny code example (in a code block) and a one-line explanation in Persian.'],
  ['js', 'جاوااسکریپت روز', '🟨 جاوااسکریپت روز', 'One JavaScript tip with a tiny code example (in a code block) and a one-line explanation in Persian.'],
  ['linux', 'لینوکس روز', '🐧 لینوکس روز', 'One useful Linux command with 2 examples (in a code block) and what each does, in Persian. Nothing destructive.'],
  ['net', 'شبکه به زبان ساده', '🌐 شبکه به زبان ساده', 'Explain one networking idea (IP, DNS, TLS, ports, proxy, VPN…) with a daily-life analogy in Persian.'],
  ['cyber', 'امنیت سایبری روز', '🛡 امنیت سایبری برای همه', 'One practical security habit for ordinary people with the exact steps, in Persian.'],
  ['famecon', 'اقتصاد خانواده', '🏠 اقتصاد خانواده', 'One practical household money tip (budgeting, saving, debt, bills) for an Iranian family. No investment or trading advice.'],
  ['media', 'سواد رسانه ای', '📰 سواد رسانه‌ای', 'One media-literacy skill: how to spot a fake news trick, with a made-up example and a 3-step check. No real politics.'],
  ['critical', 'تفکر انتقادی', '🤔 تفکر انتقادی', 'One logical fallacy or thinking trap with an everyday example and how to answer it.'],
  ['memory', 'تکنیک حافظه', '🧠 تکنیک حافظه', 'One memory technique with a short exercise the reader can do now.'],
  ['speedread', 'تندخوانی', '📖 تندخوانی', 'One speed-reading or focus-reading exercise with clear steps and a timer suggestion.'],
  ['timeskill', 'مدیریت زمان', '⏱ مدیریت زمان', 'One time-management method with a 10-minute practice for today.'],
  ['talkskill', 'مهارت گفتگو', '💬 مهارت گفتگو', 'One conversation skill (listening, saying no, feedback) with example sentences in Persian.'],
  ['food', 'غذای سنتی روز', '🍲 غذای سنتی', 'One traditional Iranian dish: which province, main ingredients, short how-it-is-made, one fun fact.'],
  ['sight', 'جای دیدنی روز', '🏞 جای دیدنی ایران', 'One place to see in Iran: where, why it is special, best season, one tip. Accurate facts only.'],
  ['custom', 'آداب و رسوم', '🎎 آداب و رسوم', 'One Iranian custom or celebration (Nowruz, Yalda, Chaharshanbe Suri, Mehregan, regional food customs…) with what people do.'],
  ['arch', 'معماری ایرانی', '🕌 معماری ایرانی', 'One Iranian building or architectural element (بادگیر، قنات، گنبد، ایوان…) with what makes it clever.'],
  ['scientist', 'دانشمند ایرانی', '🔭 دانشمند ایرانی', 'One Iranian scientist or scholar from history (e.g. Avicenna, Razi, Khwarizmi, Biruni, Khayyam…) or modern science (e.g. Maryam Mirzakhani): life in brief and main contribution. Accurate only.'],
  ['athlete', 'ورزشکار ایرانی', '🏅 ورزشکار ایرانی', 'One Iranian athlete from history with their main achievement. Only facts you are sure of; no current politics.'],
  ['invent', 'اختراع روز', '💡 اختراع روز', 'One invention: who, when, how it changed life, a surprising fact.'],
  ['animal', 'حیوان ایران', '🐆 حیوانات ایران', 'One animal living in Iran (e.g. Asiatic cheetah, Persian leopard, onager): where it lives, status, one fact, how to help.'],
  ['herb', 'گیاه دارویی', '🌿 گیاه دارویی', 'One Iranian medicinal herb: traditional use, what science says, and a clear warning about pregnancy, children, medicines and seeing a doctor. No dosing.'],
  ['sky', 'آسمان امشب', '🌌 آسمان شب', 'One thing to look for in the night sky this season from Iran (a constellation, planet, or how to find the North Star), no exact dates unless certain.'],
  ['shahname', 'داستان شاهنامه', '📜 داستان شاهنامه', 'Retell one short episode from the Shahnameh in simple Persian prose (150 words), with one famous public-domain verse from it.'],
  ['masnavi', 'مثنوی روز', '🌀 مثنوی روز', 'One short story or verse pair from Rumi\'s Masnavi (public domain) with its meaning in simple Persian.'],
  ['spanish', 'اسپانیایی روز', '🇪🇸 اسپانیایی روز', '5 useful Spanish words/phrases with pronunciation in Persian letters and meaning, plus one mini sentence.'],
  ['french', 'فرانسوی روز', '🇫🇷 فرانسوی روز', '5 useful French words/phrases with pronunciation in Persian letters and meaning, plus one mini sentence.'],
  ['russian', 'روسی روز', '🇷🇺 روسی روز', '5 useful Russian words/phrases with pronunciation in Persian letters and meaning, plus one mini sentence.'],
  ['chinese', 'چینی روز', '🇨🇳 چینی روز', '5 useful Mandarin words with pinyin, pronunciation in Persian letters and meaning.'],
  ['japanese', 'ژاپنی روز', '🇯🇵 ژاپنی روز', '5 useful Japanese words with romaji, pronunciation in Persian letters and meaning.'],
  ['korean', 'کره ای روز', '🇰🇷 کره‌ای روز', '5 useful Korean words with romanization, pronunciation in Persian letters and meaning.'],
  ['italian', 'ایتالیایی روز', '🇮🇹 ایتالیایی روز', '5 useful Italian words/phrases with pronunciation in Persian letters and meaning.'],
  ['philo', 'فلسفه روز', '🏺 فلسفه روز', 'One philosophical idea or philosopher (Persian or world) explained simply with an everyday example and one question to think about.'],
  ['psych', 'روانشناسی روز', '🧠 روانشناسی روز', 'One well-established psychology concept (bias, habit, emotion) explained simply with a practical takeaway. No diagnosis.'],
  ['socio', 'جامعه شناسی روز', '👥 جامعه‌شناسی روز', 'One sociology concept explained with an everyday example. Neutral, no current politics.'],
  ['astro', 'نجوم روز', '🔭 نجوم روز', 'One astronomy fact (planets, stars, galaxies, space missions) explained simply with a surprising number.'],
  ['geology', 'زمین شناسی روز', '🪨 زمین‌شناسی روز', 'One geology idea (rocks, earthquakes, volcanoes, minerals) with an Iranian example if possible.'],
  ['weather', 'هواشناسی روز', '🌦 هواشناسی روز', 'One weather/climate concept explained simply (why it rains, what humidity is, etc.).'],
  ['ocean', 'اقیانوس روز', '🌊 اقیانوس روز', 'One ocean or sea fact, including the Persian Gulf, Caspian or Sea of Oman when possible.'],
  ['dino', 'دایناسور روز', '🦖 دایناسور روز', 'One dinosaur or prehistoric animal: when, where, size, one fun fact. Accurate.'],
  ['body', 'بدن انسان', '🫀 بدن انسان', 'One fact about the human body and how it works, with a healthy-habit takeaway. No medical advice.'],
  ['brain', 'مغز روز', '🧩 مغز روز', 'One fact about the brain or learning, with a tip to use it.'],
  ['poet', 'شاعر روز', '🪶 شاعر روز', 'One Persian poet (classic or modern, pre-1990 work) with short bio and one public-domain or very short famous line.'],
  ['writer', 'نویسنده روز', '✒️ نویسنده روز', 'One Iranian or world writer: life in brief, main works, why read them.'],
  ['classic', 'کتاب کلاسیک روز', '📕 کتاب کلاسیک روز', 'One classic book: author, what it is about (no spoilers), why it matters.'],
  ['painter', 'نقاش روز', '🎨 نقاش روز', 'One painter (Iranian or world): style, a famous work, one fact.'],
  ['composer', 'آهنگساز روز', '🎼 آهنگساز روز', 'One classical or Iranian traditional composer/musician from history: life in brief and a famous work.'],
  ['rug', 'فرش ایرانی', '🧶 فرش ایرانی', 'One fact about Persian carpets: a region style, knots, patterns or how to recognise quality.'],
  ['handicraft', 'صنایع دستی', '🏺 صنایع دستی', 'One Iranian handicraft (مینیاتور، خاتم، قلمزنی، سفال…): where, how it is made.'],
  ['castle', 'قلعه های ایران', '🏰 قلعه‌های ایران', 'One Iranian castle or fortress: where, era, one story.'],
  ['desert', 'کویر روز', '🏜 کویر روز', 'One fact about Iranian deserts (لوت، دشت کویر، مصر…) or desert life.'],
  ['hyrcan', 'جنگل روز', '🌳 جنگل‌های ایران', 'One fact about Iranian forests (Hyrcanian, Zagros, Arasbaran) and how to protect them.'],
  ['lake', 'دریاچه روز', '🏞 دریاچه‌ها و رودها', 'One Iranian lake or river: where, why it matters, current challenge (neutral).'],
  ['island', 'جزیره روز', '🏝 جزایر ایران', 'One Iranian island: where, what to see, one fact.'],
  ['city', 'شهر روز', '🏙 شهر روز', 'One Iranian city: nickname, history in brief, famous food/sight.'],
  ['country', 'کشور روز', '🌍 کشور روز', 'One country: capital, language, currency, population, two surprising facts.'],
  ['myth', 'اسطوره ایرانی', '🐉 اسطوره ایرانی', 'One figure or creature from Iranian mythology (سیمرغ، آرش، جمشید…) and its story in short.'],
  ['ancientfest', 'جشن باستانی', '🔥 جشن‌های ایران باستان', 'One ancient Iranian festival (سده، مهرگان، تیرگان…): when and how it was celebrated.'],
  ['parsi', 'پارسی سره', '🔤 پارسی‌اش چی میشه؟', '5 common loanwords with their approved Persian equivalents (فرهنگستان) and a sample sentence.'],
  ['aiconcept', 'هوش مصنوعی روز', '🤖 هوش مصنوعی روز', 'One AI concept (token, model, prompt, hallucination…) explained simply with a tip for using AI well.'],
  ['cryptoedu', 'کریپتو آموزشی', '🪙 کریپتو آموزشی', 'One crypto concept explained simply (wallet, blockchain, fee, stablecoin) plus a safety note. No investment advice, no price predictions.'],
  ['safety', 'ایمنی خانه', '🏠 ایمنی خانه', 'One home-safety tip (gas, electricity, kids, fire, earthquake) with exact steps.'],
  ['firstaidtip', 'نکته کمک های اولیه', '⛑ نکته‌ی کمک‌های اولیه', 'One standard first-aid tip with steps and when to call 115. Conservative and accurate.'],
  ['env', 'محیط زیست روز', '♻️ محیط زیست روز', 'One practical environment tip for Iranian homes (water, energy, plastic, recycling).'],
  ['saving', 'صرفه جویی روز', '💡 صرفه‌جویی آب و برق', 'One practical tip to save water, electricity or gas at home with a rough saving estimate.'],
  ['garden', 'باغبانی روز', '🪴 باغبانی روز', 'One gardening or houseplant tip for the current season in Iran.'],
  ['cooktech', 'آشپزی روز', '🍳 فوت و فن آشپزی', 'One cooking technique or kitchen trick (Iranian cooking when possible).'],
  ['photo', 'نکته عکاسی', '📷 نکته‌ی عکاسی', 'One phone-photography tip with how to do it.'],
  ['android', 'اندروید روز', '🤖 ترفند اندروید', 'One useful Android tip with the exact settings path (note it may differ by brand).'],
  ['iphone', 'آیفون روز', '🍏 ترفند آیفون', 'One useful iPhone tip with the exact settings path.'],
  ['telegram', 'تلگرام روز', '✈️ ترفند تلگرام', 'One lesser-known Telegram feature with how to use it.'],
  ['travel', 'نکته سفر', '🧳 نکته‌ی سفر', 'One practical travel tip (packing, booking, safety, money).'],
  ['numfact', 'عدد روز', '🔢 عدد روز', 'One interesting number and why it is special (math or real world).'],
  ['logic', 'معمای منطقی روز', '🧠 معمای منطقی', 'One logic puzzle with the answer hidden after the word «جواب:».'],
  ['chess', 'شطرنج روز', '♟ شطرنج روز', 'One chess tip, opening idea or famous fact, simple.'],
  ['record', 'رکورد جهانی روز', '🏆 رکورد جهانی', 'One world record (Guinness-type, verified and well known) with numbers.'],
  ['weird', 'حقیقت عجیب روز', '😮 حقیقت عجیب', 'One surprising but true science or nature fact, with a short why.'],
  ['etiquette', 'آداب معاشرت', '🤝 آداب معاشرت', 'One etiquette tip (phone, guest, work, online) in a friendly tone.'],
  ['career', 'شغل روز', '💼 شغل روز', 'One job: what they do, skills needed, how to start, typical path in Iran.'],
  ['startup', 'کارآفرینی روز', '🚀 کارآفرینی روز', 'One startup or small-business lesson with a simple example.'],
  ['marketing', 'بازاریابی روز', '📣 بازاریابی روز', 'One marketing tip for small Instagram/Telegram shops.'],
  ['excelfn', 'تابع اکسل روز', '📊 تابع اکسل روز', 'One Excel function with syntax and a tiny example.'],
  ['shortcut', 'میانبر روز', '⌨️ میانبر روز', 'One useful keyboard shortcut for Windows or Mac and what it does.'],
  ['word', 'کلمه فارسی روز', '📖 کلمه‌ی فارسی روز', 'One less-common but beautiful Persian word with meaning, origin and a sample sentence.'],
  ['sport', 'ورزش روز', '🏃 ورزش روز', 'One simple exercise or sport rule explained; safety note.'],
  ['worldhist', 'تاریخ جهان', '🌐 تاریخ جهان', 'One world-history event explained neutrally in short story form, with date and why it mattered.'],
  ['ancientciv', 'تمدن باستان', '🏺 تمدن باستان', 'One ancient civilisation (Elam, Achaemenid, Sumer, Egypt, Indus…) with 3 facts.'],
  ['mountain', 'کوه روز', '⛰ کوه روز', 'One mountain (Iranian or world): height, where, one climbing or nature fact.'],
  ['bird', 'پرنده روز', '🐦 پرندگان ایران', 'One bird found in Iran: where, look, behaviour, one fact.'],
  ['flower', 'گل روز', '🌸 گل روز', 'One flower: where it grows, meaning in Persian culture, how to keep it.'],
  ['spice', 'ادویه روز', '🌶 ادویه روز', 'One spice: origin, which Iranian dishes use it, one storage tip. No health claims beyond general.'],
  ['bread', 'نان روز', '🫓 نان‌های ایرانی', 'One Iranian bread (سنگک، لواش، تافتون، بربری…): origin and how it is made.'],
  ['folkgame', 'بازی محلی', '🪀 بازی‌های قدیمی', 'One traditional Iranian children\'s game (هفت‌سنگ، گرگم به هوا، الک‌دولک…) and how to play.'],
  ['zurkhaneh', 'ورزش باستانی', '🏋️ ورزش باستانی', 'One fact about Zurkhaneh (ورزش پهلوانی): tools, moves, traditions.'],
  ['kidpsych', 'روانشناسی کودک', '🧸 روانشناسی کودک', 'One evidence-based child-development tip for parents, with an example. Suggest a specialist for concerns.'],
  ['webdev', 'وب روز', '🌐 HTML و CSS روز', 'One HTML/CSS tip with a tiny code example.'],
  ['java', 'جاوا روز', '☕ جاوا روز', 'One Java tip with a tiny code example.'],
  ['golang', 'گو روز', '🐹 Go روز', 'One Go (golang) tip with a tiny code example.'],
  ['sqlday', 'sql روز', '🗄 SQL روز', 'One SQL tip with a tiny example query.'],
  ['gitday', 'گیت روز', '🌿 گیت روز', 'One git tip with the command and what it does.'],
  ['docker', 'داکر روز', '🐳 داکر روز', 'One Docker tip with the command and what it does.'],
  ['funmath', 'ریاضی سرگرمی', '🎩 ریاضی سرگرمی', 'One fun math trick or curiosity the reader can try with friends.'],
  ['quantum', 'کوانتوم ساده', '⚛️ کوانتوم به زبان ساده', 'One quantum physics idea explained with a simple analogy, honest about what is weird.'],
  ['renewable', 'انرژی نو', '☀️ انرژی‌های نو', 'One renewable energy fact (solar, wind, geothermal), with an Iran angle if possible.'],
  ['ev', 'خودرو برقی', '🔌 خودروی برقی', 'One fact about electric cars: how they work, batteries, charging.'],
  ['spacecraft', 'فضاپیما روز', '🛰 فضاپیما روز', 'One famous space mission or spacecraft: goal, result, one fact.'],
  ['robotics', 'رباتیک روز', '🦾 رباتیک روز', 'One robotics idea or famous robot, simply explained.'],
  ['discovery', 'کشف روز', '🔍 کشف روز', 'One scientific discovery: who, when, how it changed things.'],
  ['wonder', 'عجایب جهان', '🗿 عجایب جهان', 'One wonder of the world (ancient or new) with 3 facts.'],
]
const CARD_RE = new Map(CARD.map(c => [norm(c[1]), c[0]]))
async function cardText(env, d, key) {
  const c = CARD.find(x => x[0] === key), k = 'dc:' + key + ':' + today()
  const hit = d ? await kget(d, k) : null; if (hit) return hit
  const a = await runChain(env, `You write a short daily card for a Telegram group, in Persian. Topic: ${c[3]} Day number ${dayNo()} — pick a different item than usual for variety. Max 150 words. Plain text, no markdown headings, no asterisks. Be accurate; if unsure of a fact, leave it out.`, [{ role: 'user', content: c[2] }], { role: 'bg', budget: 12000, maxTokens: 600 }).catch(() => null)
  if (!a || !a.answer) return ''
  const out = `<b>${c[2]}</b>\n\n${esc(a.answer.trim().slice(0, 2500))}\n\n<i>کارت‌های دیگر: «کارت های روز»</i>`
  if (d) await kput(d, k, out)
  return out
}

// ---- static guides and checklists ----
const G = {
  twofa: '🔐 <b>تأیید دومرحله‌ای (2FA)</b>\n• تلگرام: تنظیمات › حریم خصوصی › تأیید دومرحله‌ای (رمز + ایمیل بازیابی)\n• واتس‌اپ: تنظیمات › حساب › تأیید دومرحله‌ای (پین ۶ رقمی)\n• اینستاگرام و جیمیل: با برنامه‌ی احراز هویت (Google Authenticator، Aegis یا 2FAS)، نه پیامک\n• کدهای پشتیبان را چاپ کن یا جای امن نگه دار\n• هیچ‌وقت کد را برای کسی نفرست — حتی «پشتیبانی»',
  passmgr: '🗝 <b>پسوردمنیجر</b>\nیک رمز قوی را حفظ کن، بقیه را برنامه می‌سازد و نگه می‌دارد.\n• رایگان و متن‌باز: Bitwarden، KeePassXC (کامپیوتر)، KeePassDX (اندروید)\n• داخلی گوشی: Google Password Manager یا iCloud Keychain\n• برای هر سایت رمز جدا، ۱۶ کاراکتر به بالا\n• رمز اصلی را جایی ننویس جز یک کاغذ در جای امن',
  deepfake: '🎭 <b>تشخیص دیپ‌فیک</b>\n• پلک زدن و حرکت لب با صدا جور نیست\n• لبه‌ی صورت، مو و گوشواره لرزان یا محو\n• نور صورت با پس‌زمینه نمی‌خواند\n• صدای آشنا که پول یا کد می‌خواهد = تماس بگیر و سؤالی بپرس که فقط خودش می‌داند\n• منبع اصلی ویدیو را پیدا کن؛ «راسته؟» را روی خبر بزن',
  photoloc: '📍 <b>حذف موقعیت از عکس</b>\n• عکسی که در تلگرام «به‌صورت عکس» (فشرده) می‌فرستی، اطلاعات مکان ندارد؛ «به‌صورت فایل» دارد\n• اندروید: دوربین › تنظیمات › برچسب مکان را خاموش کن\n• آیفون: تنظیمات › حریم خصوصی › خدمات مکان › دوربین › هرگز؛ موقع اشتراک: Options › Location خاموش\n• فایل‌های Word و PDF هم اسم نویسنده دارند: File › Info › Inspect Document',
  kidphone: '🧒 <b>امنیت گوشی بچه‌ها</b>\n• اندروید: Google Family Link · آیفون: Screen Time\n• نصب برنامه فقط با اجازه، خرید درون‌برنامه خاموش\n• یوتیوب کیدز به‌جای یوتیوب\n• حساب‌ها خصوصی، شماره و مدرسه در پروفایل نباشد\n• به بچه بگو: هر کس آشنا نبود و عکس یا راز خواست، فوراً به ما بگو — دعوایت نمی‌کنیم',
  spyware: '🕵️ <b>نشانه‌های برنامه‌ی جاسوسی</b>\n• باتری و اینترنت بی‌دلیل زیاد مصرف می‌شود\n• برنامه‌ی ناشناس در تنظیمات › برنامه‌ها یا «Device admin»\n• دسترسی دسترس‌پذیری (Accessibility) به برنامه‌ی ناشناس\n• چه کار کنم: آن دسترسی‌ها را بردار، برنامه را حذف کن، Play Protect را اجرا کن، رمزها را از گوشی دیگر عوض کن؛ اگر شک ماند، ریست کارخانه بعد از پشتیبان عکس‌ها',
  bank: '🏦 <b>امنیت حساب بانکی</b>\n• رمز دوم پویا فقط از اپ رسمی بانک یا پیامک بانک\n• درگاه واقعی آدرس shaparak.ir دارد\n• پیامک «ثنا»، «ابلاغیه» و «یارانه» با لینک = کلاهبرداری\n• سقف انتقال روزانه را در اپ بانک پایین بگذار\n• پیامک تراکنش را روشن نگه دار؛ تراکنش ناشناس = فوراً تماس با بانک و مسدودی کارت',
  shop: '🛍 <b>خرید امن آنلاین</b>\n☐ نماد اعتماد (اینماد) را روی سایت enamad.ir چک کن\n☐ آدرس درگاه با shaparak.ir تمام شود\n☐ فروشنده‌ی اینستاگرامی: پرداخت در محل یا واسط امن\n☐ قیمت خیلی پایین‌تر از بازار = هشدار\n☐ اسکرین‌شات سفارش و رسید را نگه دار\n☐ روی لینک «پیگیری سفارش» پیامکی کلیک نکن',
  divar: '🏷 <b>چک فروشنده‌ی دیوار و آگهی‌ها</b>\n• چت فقط داخل خود دیوار؛ واتس‌اپ و تلگرام نه\n• «بیعانه بزن تا برایت نگه دارم» = هشدار\n• لینک پرداخت از طرف فروشنده = کلاهبرداری\n• کالای گران را حضوری و در جای عمومی ببین\n• گوشی: IMEI را در hamtaa.ir (همتا) چک کن',
  wallet: '🪙 <b>امنیت کیف پول کریپتو</b>\n• عبارت بازیابی (۱۲/۲۴ کلمه) را روی کاغذ بنویس؛ هرگز عکس، چت یا ایمیل\n• هیچ پشتیبانی عبارت بازیابی نمی‌خواهد\n• کیف‌پول فقط از سایت یا استور رسمی\n• قبل از انتقال بزرگ، یک مبلغ کم آزمایشی\n• آدرس را بعد از کپی دوباره چک کن (بدافزار عوضش می‌کند)',
  encbak: '💾 <b>پشتیبان رمزدار</b>\n• ویندوز و مک: 7-Zip یا Keka با رمز AES-256\n• هارد اکسترنال: BitLocker (ویندوز) یا FileVault (مک)\n• گوشی: پشتیبان گوگل یا آیکلاود با رمز قوی و 2FA\n• قانون ۳-۲-۱: سه نسخه، دو نوع حافظه، یکی بیرون از خانه',
  idphoto: '🪪 <b>عکس پرسنلی درست</b>\n• زمینه‌ی سفید یا روشن یکدست، نور از جلو، بدون سایه\n• صورت رو به دوربین، چشم‌ها باز، بدون عینک آفتابی\n• ابعاد رایج ۳×۴ یا ۴×۶ (فرم سازمان را ببین)\n• عکس را ادیت یا فیلتر نکن؛ فقط برش\n• فایل دیجیتال: معمولاً JPG زیر ۲۰۰ کیلوبایت',
  camp: '🏕 <b>چک‌لیست کمپینگ</b>\n☐ چادر، کیسه‌خواب، زیرانداز\n☐ چراغ‌قوه/هدلامپ + باتری\n☐ آب کافی و قمقمه\n☐ غذای ساده، اجاق سفری، فندک\n☐ جعبه‌ی کمک‌های اولیه و داروهای شخصی\n☐ لباس گرم حتی تابستان\n☐ پاوربانک، کیسه‌ی زباله\n☐ مسیر را به یک نفر بگو؛ آتش را کامل خاموش کن',
  abroad: '✈️ <b>چک‌لیست سفر خارجی</b>\n☐ پاسپورت (۶ ماه اعتبار)، ویزا، بلیت، رزرو هتل\n☐ بیمه‌ی مسافرتی\n☐ کپی مدارک در ایمیل و کاغذی جدا\n☐ پول نقد (یورو/دلار) + کارت بین‌المللی اگر داری\n☐ عوارض خروج\n☐ آداپتور برق\n☐ داروها با نسخه\n☐ سیم‌کارت/رومینگ، نقشه‌ی آفلاین\n☐ شماره‌ی سفارت ایران در مقصد',
  party: '🎉 <b>چک‌لیست مهمانی</b>\n☐ لیست مهمان و دعوت (۱ هفته قبل)\n☐ منو: پیش‌غذا، غذا، دسر، نوشیدنی + یک گزینه‌ی گیاهی\n☐ خرید ۲ روز قبل، پخت‌های ماندگار ۱ روز قبل\n☐ ظرف، دستمال، یخ\n☐ موسیقی و سرگرمی\n☐ جای کفش و لباس مهمان\n(«لیست خرید برای: …» لیست خرید می‌سازد · /dong حساب دنگ)',
  wedding: '💍 <b>برنامه‌ریز عروسی</b>\n۶ ماه قبل: بودجه، تاریخ، تالار، لیست مهمان\n۴ ماه: عکاس، آرایشگر، لباس، کارت\n۲ ماه: پخش کارت، منو، موسیقی، حلقه\n۱ ماه: آزمایش‌ها و کارهای محضر، پرو\n۱ هفته: تأیید با همه، پرداخت‌ها، برنامه‌ی روز\n(«متن کارت عروسی» متن می‌سازد)',
  moving: '📦 <b>چک‌لیست اسباب‌کشی</b>\n☐ ۲ هفته قبل: کارتن، چسب، باربری\n☐ وسایل اضافه را بفروش یا ببخش\n☐ روی هر کارتن: اتاق + محتوا\n☐ کارتن «شب اول»: شارژر، حوله، لیوان، دارو\n☐ کنتور آب، برق، گاز: عکس بگیر\n☐ تغییر آدرس: بانک، پست، اینترنت خانگی\n☐ از خانه‌ی قبلی فیلم بگیر (برای ودیعه)',
}
const GWORD = [[/^(?:آموزش )?(?:تایید|تأیید) دو ?مرحله ?ای$|^2fa$/i, 'twofa'], [/^پسورد ?منیجر$|^مدیریت رمز$/, 'passmgr'], [/^(?:تشخیص )?دیپ ?فیک$/, 'deepfake'], [/^(?:حذف )?(?:موقعیت|لوکیشن) (?:از )?عکس$|^متادیتا(?:ی)? (?:عکس|فایل)$/, 'photoloc'], [/^(?:امنیت )?گوشی بچه ?ها$|^کنترل والدین$/, 'kidphone'], [/^(?:تشخیص )?(?:اپ|برنامه) جاسوس(?:ی)?$/, 'spyware'], [/^امنیت حساب بانکی$/, 'bank'], [/^خرید امن(?: آنلاین)?$/, 'shop'], [/^(?:چک )?فروشنده(?:\s*ی)? دیوار$/, 'divar'], [/^امنیت کیف ?پول(?: کریپتو)?$/, 'wallet'], [/^پشتیبان رمزدار$/, 'encbak'], [/^عکس پرسنلی(?: درست)?$/, 'idphoto'],
  [/^چک ?لیست کمپ(?:ینگ)?$/, 'camp'], [/^چک ?لیست سفر خارجی$|^سفر خارجی$/, 'abroad'], [/^چک ?لیست مهمانی$|^برنامه(?:\s*ی)? مهمانی$/, 'party'], [/^(?:برنامه ?ریز|چک ?لیست) عروسی$/, 'wedding'], [/^چک ?لیست اسباب ?کشی$|^اسباب ?کشی$/, 'moving']]

// ---- «فیلترشکن خاموش کنم؟» ----
const IRSITES = /(\.ir\b|shaparak|digikala|snapp|divar|torob|aparat|filimo|namava|tapsi|bale|eitaa|rubika|soroush|cafebazaar|myket|sheypoor|alibaba|snappfood|jabama|digipay|ap\.|asanpardakht|sadad|mellat|melli|tejarat|saderat|sepah|pasargad|ayandeh|bpm|refah|maskan|keshavarzi|sina|parsian|resalat|eghtesad|blu|tamin|my\.gov|sana|adliran|epolice)/i
const BLOCKED = /(instagram|youtube|twitter|x\.com|facebook|whatsapp|telegram\.org|discord|reddit|spotify|netflix|chatgpt|openai|claude|gemini|medium|soundcloud|twitch|pinterest|tiktok|signal|github copilot|play\.google|googleplay)/i
function vpnOff(site) {
  const s = String(site || '').trim()
  if (!s) return '🔌 <b>کی فیلترشکن را خاموش کنم؟</b>\n• سایت‌ها و اپ‌های ایرانی (بانک، درگاه پرداخت، سامانه‌های دولتی، اسنپ، دیجی‌کالا…): خاموش — خیلی‌هایشان آی‌پی خارجی را می‌بندند و حجم بین‌الملل هم هدر می‌رود\n• سایت‌های فیلترشده: روشن\n• راه راحت: در اپ V2Fall «عبور مستقیم سایت‌های ایرانی» را روشن کن تا لازم نباشد هر بار خاموش کنی.\nبپرس: «فیلترشکن خاموش کنم؟ digikala.com»'
  if (IRSITES.test(s)) return `🟢 <b>${esc(s)}</b>: ایرانی است — <b>خاموش کن</b> (یا «عبور مستقیم سایت‌های ایرانی» را در اپ روشن کن). با آی‌پی خارجی ممکن است باز نشود، و درگاه بانکی گاهی پرداخت را رد می‌کند.`
  if (BLOCKED.test(s)) return `🔴 <b>${esc(s)}</b>: فیلتر است — <b>روشن بماند</b>. وضعیتش روی اپراتورها: «${esc(s.replace(/\..*/, ''))} بازه؟»`
  return `🟡 <b>${esc(s)}</b>: در فهرست من نیست. اگر دامنه‌اش .ir است یا ایرانی است خاموش کن؛ اگر خارجی و فیلتر است روشن. بپرس «${esc(s)} بازه؟» تا وضعیتش را روی اپراتورها ببینی.`
}
const VPNBLOCK = '🏦 <b>سایت‌هایی که با فیلترشکن معمولاً باز نمی‌شوند</b>\n• درگاه‌های پرداخت (شاپرک) و اینترنت‌بانک‌ها\n• سامانه‌های دولتی: ثنا، عدل ایران، my.gov.ir، تأمین اجتماعی، مالیات\n• بعضی فروشگاه‌ها و اپ‌های تاکسی و غذا\n• سایت دانشگاه‌ها و سامانه‌ی آموزشی\nراه‌حل: «عبور مستقیم سایت‌های ایرانی» در اپ V2Fall، یا خاموش کردن موقت.'

// ---- games ----
const FORBID = ['باشه', 'خب', 'آره', 'نه', 'چرا', 'واقعا', 'دقیقا', 'خیلی', 'اصلا', 'یعنی', 'مرسی', 'سلام', 'عالی', 'حتما', 'الان']
const LIES = ['🟢 راست می‌گوید (احتمالاً 😏)', '🔴 دروغ! دماغش دراز شد 🤥', '🟡 نصفش راست بود', '🟠 دستگاه گیج شد؛ دوباره بگو', '🟢 ۱۰۰٪ صداقت', '🔴 سیستم هشدار داد 🚨']
const ADV_SYS = 'You run a short text adventure in Persian for a Telegram group. Keep each step under 70 words, end with exactly 3 options as lines starting with 1) 2) 3). Family-friendly. After about 5 steps give an ending (no options, finish with «پایان»).'
const MS_N = 5, MS_M = 5
function msNew() { const b = Array(MS_N * MS_N).fill(0), mines = new Set(); while (mines.size < MS_M) mines.add(Math.floor(Math.random() * b.length)); for (const i of mines) b[i] = -1; for (let i = 0; i < b.length; i++) { if (b[i] < 0) continue; const r = Math.floor(i / MS_N), c = i % MS_N; let n = 0; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < MS_N && cc >= 0 && cc < MS_N && b[rr * MS_N + cc] < 0) n++ } b[i] = n } return b }
const MSN = ['▫️', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣']
function msRows(k, s, all) { const rows = []; for (let r = 0; r < MS_N; r++) rows.push(Array.from({ length: MS_N }, (_, c) => { const i = r * MS_N + c, open = all || s.open.includes(i); return B(open ? (s.b[i] < 0 ? '💣' : MSN[s.b[i]]) : '🟩', `n4:ms:${k}:${i}`) })); return rows }
function msFlood(s, i) { const st = [i]; while (st.length) { const x = st.pop(); if (s.open.includes(x)) continue; s.open.push(x); if (s.b[x] !== 0) continue; const r = Math.floor(x / MS_N), c = x % MS_N; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < MS_N && cc >= 0 && cc < MS_N) { const y = rr * MS_N + cc; if (!s.open.includes(y) && s.b[y] >= 0) st.push(y) } } } }

const CHAL = { sleep: '🌙 خواب زود (قبل از ۱۲)', sugar: '🍬 بدون شکر', book: '📚 روزی ۲۰ صفحه کتاب', nosocial: '📵 بدون شبکه‌ی اجتماعی', nocomplain: '😌 روز بدون شکایت', smile: '😊 چالش لبخند (به یک نفر لبخند بزن)', water: '💧 ۸ لیوان آب', walk: '🚶 ۳۰ دقیقه پیاده‌روی' }

export const N4_CMDS = ['dailycard', 'weekq', 'adminnote', 'vip', 'botcheck', 'restock', 'instock', 'leave', 'standup', 'every', 'pantry', 'grow', 'stars', 'challenge']
export function n4Word(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim(), n = norm(t)
  if (CARD_RE.has(n)) return ['card', CARD_RE.get(n)]
  if (/^کارت ?های روز$|^کارت روز$/.test(n)) return ['cards', '']
  for (const [r, k] of GWORD) if (r.test(t)) return ['guide', k]
  let m = /^فیلتر ?شکن(?:و|م)? (?:رو )?خاموش کنم[؟?]*\s*(.{0,60})$/.exec(t); if (m) return ['vpnoff', m[1]]
  if (/^(?:کدوم|کدام) (?:سایت ?ها|سایتا) با (?:فیلتر ?شکن|vpn) باز نمی ?شن[؟?]*$/i.test(t)) return ['vpnblock', '']
  const map = [[/^کلمه(?:\s*ی)? ممنوع$/, 'forbid'], [/^حدس ساعت$/, 'clock'], [/^بازی شمارش$/, 'count'], [/^دروغ ?سنج$/, 'lie'], [/^سکه(?:\s*ی)? شانس$/, 'luck'], [/^ماجراجویی$|^ماجراجویی متنی$/, 'adv'], [/^مین ?روب$/, 'mines']]
  for (const [r, k] of map) if (r.test(t)) return [k, '']
  m = /^تخفیف پله ?ای[:：]?\s*(.*)$/.exec(t); if (m) return ['tier', m[1]]
  m = /^سود (?:محصول|فروش)[:：]?\s*(.*)$/.exec(t); if (m) return ['profit', m[1]]
  m = /^گزارش کار[:：]\s*([\s\S]{3,500})$/.exec(t); if (m) return ['standupadd', m[1]]
  return null
}

async function aiStep(env, hist) { const a = await runChain(env, ADV_SYS, hist, { budget: 12000, maxTokens: 400 }).catch(() => null); return a && a.answer ? a.answer.trim().slice(0, 1500) : '' }

export async function n4Cmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  if (cmd === 'guide') { await say(env, m, G[arg]); return true }
  if (cmd === 'vpnoff') { await say(env, m, vpnOff(arg)); return true }
  if (cmd === 'vpnblock') { await say(env, m, VPNBLOCK); return true }
  if (cmd === 'lie') { await say(env, m, '🔍 <b>دروغ‌سنج</b> (فقط شوخی!) ' + (m.reply_to_message ? 'روی آن پیام: ' : '') + pick(LIES)); return true }
  if (cmd === 'tier') {
    const mm = /([\d.]+)\s*(?:هزار|میلیون)?\D+([\d.]+)/.exec(en(arg))
    if (!mm) { await say(env, m, '📦 <b>تخفیف پله‌ای</b>: <code>تخفیف پله ای: 250 هزار 40</code> (قیمت واحد، تعداد)\nپله‌ها: ۱۰+ ۵٪ · ۵۰+ ۱۰٪ · ۱۰۰+ ۱۵٪'); return true }
    const unit = +mm[1] * (/میلیون/.test(arg) ? 1e6 : /هزار/.test(arg) ? 1e3 : 1), q = +mm[2], off = q >= 100 ? 15 : q >= 50 ? 10 : q >= 10 ? 5 : 0, tot = unit * q * (1 - off / 100)
    await say(env, m, `📦 ${fa(q)} عدد × ${fa(unit)} تومان\nتخفیف: ${fa(off)}٪\n<b>جمع: ${fa(Math.round(tot))} تومان</b> (هر عدد ${fa(Math.round(tot / q))})`); return true
  }
  if (cmd === 'profit') {
    const ns = en(arg).match(/[\d.]+/g)
    if (!ns || ns.length < 2) { await say(env, m, '💰 <b>سود محصول</b>: <code>سود محصول: 120 200 15</code> (قیمت تمام‌شده، قیمت فروش، تورم ماهانه‌ی تخمینی٪ اختیاری)'); return true }
    const [c, p, inf] = ns.map(Number), pr = p - c
    let t = `💰 سود هر عدد: <b>${fa(pr)}</b> · حاشیه‌ی سود: ${fa(Math.round(pr / p * 100))}٪ · مارک‌آپ: ${fa(Math.round(pr / c * 100))}٪`
    if (inf) t += `\n📈 با تورم ${fa(inf)}٪ در ماه، برای همین حاشیه ماه بعد حدود <b>${fa(Math.round(p * (1 + inf / 100)))}</b> بفروش (هزینه‌ی خرید بعدی را هم دوباره بپرس).`
    await say(env, m, t); return true
  }
  const d = await db(env)
  if (cmd === 'card' || cmd === 'cards') {
    if (cmd === 'cards') { await say(env, m, '📚 <b>کارت‌های روز</b> (هر روز یک کارت تازه):\n' + CARD.map(c => '«' + c[1] + '»').join(' · ') + '\n\nادمین‌ها: <code>/dailycard پایتون روز</code> تا هر روز ساعت ۹ خودکار در گروه بیاید.'); return true }
    if (await rlOver('dc:' + chat, 12, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
    await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
    const t = await cardText(env, d, arg); await say(env, m, t || 'الان نشد؛ دوباره بزن.'); return true
  }
  const gameOnly = async () => { if (priv) { await say(env, m, 'این بازی گروهی است.'); return true } return false }
  if (cmd === 'forbid') { if (await gameOnly()) return true; const w = pick(FORBID); await save(env, 'fb' + chat, { w: norm(w), until: now() + 600, out: [] }); await say(env, m, `🤐 <b>کلمه‌ی ممنوع</b> (۱۰ دقیقه)\nکلمه‌ی ممنوع: <tg-spoiler>${w}</tg-spoiler>\nهر کس آن را بنویسد ۱ امتیاز از دست می‌دهد! 😄`); return true }
  if (cmd === 'clock') { if (await gameOnly()) return true; await save(env, 'ck' + chat, { at: Date.now(), g: {} }); await say(env, m, '🕰 <b>حدس ساعت</b>\nبدون نگاه به ساعت، الان ساعت چند است؟ (مثل 14:25) — ۳۰ ثانیه'); later(ctx, { g: 'nxn4ck', chat }, Date.now() + 30000); return true }
  if (cmd === 'count') { if (await gameOnly()) return true; await save(env, 'cn' + chat, { n: 0, last: 0, best: (await load(env, 'cnb' + chat) || {}).b || 0 }); await say(env, m, '🔢 <b>بازی شمارش</b>\nبه نوبت عدد بعدی را بنویسید: ۱، ۲، ۳… هیچ‌کس دو بار پشت سر هم نه. اشتباه = از صفر!'); return true }
  if (cmd === 'luck') {
    if (await rlOver('luck:' + chat + ':' + u.id + ':' + today(), 1, 86400)) { await say(env, m, '🪙 سکه‌ی امروزت را انداختی؛ فردا دوباره!'); return true }
    const p = pick([0, 1, 1, 2, 3, 5]); if (p && !priv) await addPts(env, chat, [[u.id, nm(u), p]], 'luck')
    await say(env, m, `🪙 <b>سکه‌ی شانس</b>: ${p ? `+${fa(p)} امتیاز ${p >= 3 ? '🎉' : ''}` : 'پوچ 😅'}`); return true
  }
  if (cmd === 'adv') {
    if (await rlOver('adv:' + chat, 4, 3600)) { await say(env, m, '⏳ یک ساعت دیگر ماجرای تازه.'); return true }
    const hist = [{ role: 'user', content: 'شروع کن: یک ماجرای تازه با موقعیت دلخواه.' }], t = await aiStep(env, hist)
    if (!t) { await say(env, m, 'الان نشد؛ دوباره بزن.'); return true }
    hist.push({ role: 'assistant', content: t }); const k = 'adv' + chat + Date.now().toString(36); await save(env, k, { hist, step: 1, v: {} })
    await say(env, m, '🗺 <b>ماجراجویی</b>\n\n' + esc(t) + '\n\n<i>رأی بدهید؛ با ۳ رأی یا دکمه‌ی ادامه، داستان جلو می‌رود.</i>', advRows(k, {})); return true
  }
  if (cmd === 'mines') { if (await gameOnly()) return true; const k = 'ms' + chat + Date.now().toString(36); await save(env, k, { b: msNew(), open: [], pts: {} }); await say(env, m, `💣 <b>مین‌روب گروهی</b> — ${fa(MS_M)} مین. هر خانه‌ی امن +۱، مین = −۳ و پایان!`, msRows(k, { open: [] })); return true }
  if (!d) return false
  if (cmd === 'dailycard') {
    if (priv) { await say(env, m, 'این برای گروه است؛ در پیوی هر وقت خواستی اسم کارت را بنویس.'); return true }
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const key = CARD_RE.get(norm(arg.replace(/\s+(on|off|خاموش)$/, ''))), list = (await kget(d, 'dcs:' + chat)) || []
    if (key && /\s(off|خاموش)$/.test(arg)) { await kput(d, 'dcs:' + chat, list.filter(x => x !== key)) } else if (key && !list.includes(key)) { if (list.length >= 3) { await say(env, m, 'حداکثر ۳ کارت روزانه برای هر گروه.'); return true } list.push(key); await kput(d, 'dcs:' + chat, list) }
    const L = (await kget(d, 'dcs:' + chat)) || []
    await say(env, m, `📚 <b>کارت روزانه‌ی گروه</b> (ساعت ۹ صبح): ${L.length ? L.map(k => CARD.find(c => c[0] === k)[1]).join('، ') : 'هیچ'}\nافزودن: <code>/dailycard پایتون روز</code> · حذف: <code>/dailycard پایتون روز off</code> · فهرست: «کارت های روز»`); return true
  }
  if (cmd === 'weekq') {
    if (priv) return false
    if (arg) {
      if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ سؤال هفته را ادمین می‌گذارد.'); return true }
      const r = await post(env, chat, `❓ <b>سؤال هفته</b>\n\n${esc(arg)}\n\n<i>روی همین پیام جواب بدهید؛ جمعه بهترین جواب‌ها را مرور می‌کنیم.</i>`)
      if (r && r.ok) { await call(env, 'pinChatMessage', { chat_id: chat, message_id: r.result.message_id, disable_notification: true }); await kput(d, 'wq:' + chat, { q: arg, mid: r.result.message_id, at: now() }) }
      return true
    }
    const q = await kget(d, 'wq:' + chat); await say(env, m, q ? `❓ سؤال این هفته: ${esc(q.q)}` : '❓ ادمین با <code>/weekq سؤال</code> سؤال هفته را سنجاق می‌کند.'); return true
  }
  if (cmd === 'adminnote') {
    if (priv) return false
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
    const L = (await kget(d, 'an:' + chat)) || []
    if (arg) { L.push([now(), nm(u), arg.slice(0, 300)]); await kput(d, 'an:' + chat, L.slice(-40)) }
    const r = await post(env, u.id, `🗒 <b>دفترچه‌ی ادمین‌های ${esc(m.chat.title || '')}</b>\n\n` + (L.length ? L.slice(-20).map(x => `• ${esc(x[2])} — <i>${esc(x[1])}</i>`).join('\n') : 'خالی است. <code>/adminnote متن</code>'))
    if (!r || !r.ok) await post(env, chat, 'دفترچه در پیوی فرستاده می‌شود؛ اول یک بار پیوی ربات را استارت کن.')
    return true
  }
  if (cmd === 'vip') {
    if (priv) return false
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const L = (await kget(d, 'vip:' + chat)) || [], r = m.reply_to_message
    if (r && r.from && !r.from.is_bot) { const i = L.findIndex(x => x[0] === r.from.id); if (i >= 0) L.splice(i, 1); else L.push([r.from.id, nm(r.from)]); await kput(d, 'vip:' + chat, L.slice(-30)) }
    await say(env, m, '⭐ <b>اعضای ویژه</b> (وقتی وارد گروه شوند خوشامد ویژه می‌گویم):\n' + (L.length ? L.map(x => '• ' + esc(x[1])).join('\n') : 'خالی') + '\n\nروی پیام کسی <code>/vip</code> بزن تا اضافه/حذف شود.'); return true
  }
  if (cmd === 'botcheck') {
    if (priv) return false
    const a = await call(env, 'getChatAdministrators', { chat_id: chat }), bots = ((a && a.result) || []).filter(x => x.user.is_bot)
    const right = x => ['can_delete_messages', 'can_restrict_members', 'can_promote_members', 'can_change_info', 'can_invite_users', 'can_pin_messages'].filter(k => x[k]).length
    const L = bots.map(x => `${x.can_promote_members ? '🔴' : right(x) >= 4 ? '🟡' : '🟢'} @${esc(x.user.username || '')}: ${fa(right(x))} دسترسی${x.can_promote_members ? ' — <b>می‌تواند ادمین بسازد</b>' : ''}`)
    await say(env, m, '🤖 <b>ربات‌های ادمین این گروه</b>\n' + (L.length ? L.join('\n') : 'هیچ') + '\n\n• رباتی که لازم نیست را از ادمینی بردار\n• «افزودن ادمین» را به هیچ رباتی نده\n• ربات‌های عضو غیرادمین را تلگرام نشان نمی‌دهد؛ با /lock bots جلوی اضافه شدن ربات را بگیر'); return true
  }
  if (cmd === 'restock' || cmd === 'instock') {
    if (priv) return false
    if (cmd === 'instock') {
      if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین/فروشنده.'); return true }
      const it = norm(arg), w = (await kget(d, 'rs:' + chat + ':' + it)) || []
      if (!arg) { await say(env, m, '<code>/instock اسم کالا</code>: به همه‌ی منتظرها خبر می‌دهم.'); return true }
      let n = 0; for (const id of w) { const r = await post(env, id, `🔔 <b>${esc(arg)}</b> در ${esc(m.chat.title || 'فروشگاه')} موجود شد!`); if (r && r.ok) n++ }
      await kdel(d, 'rs:' + chat + ':' + it); await say(env, m, `✅ به ${fa(n)} نفر خبر داده شد.`); return true
    }
    if (!arg) { await say(env, m, '🔔 <code>/restock اسم کالا</code>: وقتی موجود شد در پیوی خبرت می‌کنم (فروشنده با /instock اعلام می‌کند).'); return true }
    const k = 'rs:' + chat + ':' + norm(arg), w = (await kget(d, k)) || []; if (!w.includes(u.id)) w.push(u.id); await kput(d, k, w.slice(-500))
    await say(env, m, `🔔 ثبت شد؛ «${esc(arg)}» که موجود شد در پیوی خبرت می‌کنم. (${fa(w.length)} نفر منتظرند)`); return true
  }
  if (cmd === 'leave') {
    if (priv) return false
    const mm = /^(.+?)\s+(?:برای|دلیل)?\s*(.*)$/.exec(arg)
    if (!arg) { await say(env, m, '🌴 <b>درخواست مرخصی</b>: <code>/leave پنجشنبه تا شنبه سفر</code> — ادمین‌ها با دکمه تأیید یا رد می‌کنند.'); return true }
    const id = Math.random().toString(36).slice(2, 9); await kput(d, 'lv:' + id, { uid: u.id, n: nm(u), t: arg.slice(0, 200), st: '' })
    await say(env, m, `🌴 <b>درخواست مرخصی</b>\n${link(u)}: ${esc(arg)}\nوضعیت: در انتظار`, [[B('✅ تأیید', 'n4:lv:' + id + ':1'), B('❌ رد', 'n4:lv:' + id + ':0')]]); return true
  }
  if (cmd === 'standup' || cmd === 'standupadd') {
    if (priv) return false
    if (cmd === 'standupadd') { await d.prepare("INSERT INTO n4_log (chat, uid, k, v, at) VALUES (?, ?, 'su', ?, ?)").bind(chat, u.id, nm(u) + '\u0001' + arg.slice(0, 500), now()).run(); await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] }); return true }
    const r = (await d.prepare("SELECT v FROM n4_log WHERE chat = ? AND k = 'su' AND at > ? ORDER BY at").bind(chat, now() - 86400).all()).results || []
    await say(env, m, '🧾 <b>گزارش‌های کار ۲۴ ساعت اخیر</b>\n' + (r.length ? r.map(x => { const [n, v] = x.v.split('\u0001'); return `• <b>${esc(n)}</b>: ${esc(v)}` }).join('\n') : 'هنوز کسی ننوشته.') + '\n\nهر کس بنویسد: «گزارش کار: امروز … انجام شد، فردا …، مشکل: …»'); return true
  }
  if (cmd === 'challenge') {
    if (priv) return false
    const key = arg && Object.keys(CHAL).find(k => CHAL[k].includes(arg.split(' ')[0]) || k === arg.split(' ')[0])
    const days = Math.max(3, Math.min(30, +en(arg).match(/\d+/)?.[0] || 7))
    if (!key) { await say(env, m, '🏁 <b>چالش گروهی</b>: <code>/challenge خواب 7</code>\nچالش‌ها: ' + Object.values(CHAL).join(' · ') + '\nهر روز اعضا با دکمه‌ی «✅ امروز انجام دادم» ثبت می‌کنند؛ آخر چالش جدول.'); return true }
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ چالش را ادمین شروع می‌کند.'); return true }
    const id = Math.random().toString(36).slice(2, 8), s = { key, days, start: today(), end: now() + days * 86400, chat, done: {} }
    await kput(d, 'ch:' + id, s); await say(env, m, chalText(s), [[B('✅ امروز انجام دادم', 'n4:ch:' + id)]]); return true
  }
  if (['every', 'pantry', 'grow', 'stars'].includes(cmd) && !priv) { await say(env, m, 'این شخصی است؛ در پیوی ربات بزن.'); return true }
  if (cmd === 'every') {
    const mm = /^([\d۰-۹]{1,3})\s*(?:روز)?\s+(.{2,80})$/.exec(arg)
    if (/^(off|حذف)\s+(.+)$/.test(arg)) { await d.prepare("DELETE FROM n4_rem WHERE uid = ? AND k = 'every' AND t = ?").bind(u.id, arg.replace(/^(off|حذف)\s+/, '')).run() }
    else if (mm) await d.prepare("INSERT INTO n4_rem (uid, k, t, every, next) VALUES (?, 'every', ?, ?, ?)").bind(u.id, mm[2], +en(mm[1]), now() + +en(mm[1]) * 86400).run()
    const r = (await d.prepare("SELECT t, every, next FROM n4_rem WHERE uid = ? AND k = 'every'").bind(u.id).all()).results || []
    await say(env, m, '🔁 <b>یادآورهای تکراری</b>\n' + (r.length ? r.map(x => `• ${esc(x.t)}: هر ${fa(x.every)} روز (بعدی ${fa(Math.max(0, Math.ceil((x.next - now()) / 86400)))} روز دیگر)`).join('\n') : 'خالی') + '\n\nمثال‌ها: <code>/every 90 سرویس ماشین</code> · <code>/every 365 تمدید بیمه</code> · <code>/every 3 آب دادن گلدان</code> · <code>/every 30 واکسن و ضدانگل گربه</code>\nحذف: <code>/every off سرویس ماشین</code>'); return true
  }
  if (cmd === 'pantry') {
    const mm = /^(.{2,40}?)\s+([\d۰-۹]{1,3})\s*(?:روز)?$/.exec(arg)
    if (mm) await d.prepare("INSERT INTO n4_rem (uid, k, t, every, next) VALUES (?, 'pantry', ?, 0, ?)").bind(u.id, mm[1], now() + Math.max(0, +en(mm[2]) - 2) * 86400).run()
    if (/^(off|حذف)\s+(.+)$/.test(arg)) await d.prepare("DELETE FROM n4_rem WHERE uid = ? AND k = 'pantry' AND t = ?").bind(u.id, arg.replace(/^(off|حذف)\s+/, '')).run()
    const r = (await d.prepare("SELECT t, next FROM n4_rem WHERE uid = ? AND k = 'pantry' ORDER BY next").bind(u.id).all()).results || []
    await say(env, m, '🥫 <b>انبار خانه</b>\n' + (r.length ? r.map(x => `• ${esc(x.t)}: ${fa(Math.max(0, Math.ceil((x.next - now()) / 86400) + 2))} روز تا انقضا`).join('\n') : 'خالی') + '\n\nافزودن: <code>/pantry ماست 5</code> (چند روز تا تاریخ انقضا) — دو روز قبل خبرت می‌کنم.'); return true
  }
  if (cmd === 'grow') {
    const mm = /^(\S{1,20})\s+([\d۰-۹.]+)\s+([\d۰-۹.]+)$/.exec(arg)
    if (mm) await d.prepare("INSERT INTO n4_log (chat, uid, k, v, at) VALUES (0, ?, 'grow', ?, ?)").bind(u.id, JSON.stringify([mm[1], +en(mm[2]), +en(mm[3])]), now()).run()
    const r = ((await d.prepare("SELECT v, at FROM n4_log WHERE uid = ? AND k = 'grow' ORDER BY at").bind(u.id).all()).results || []).map(x => [JSON.parse(x.v), x.at])
    const name = mm ? mm[1] : (r.length ? r[r.length - 1][0][0] : ''), mine = r.filter(x => x[0][0] === name)
    if (mine.length < 2) { await say(env, m, '📏 <b>نمودار رشد بچه</b>: <code>/grow سارا 98 15.5</code> (اسم، قد به سانتی‌متر، وزن به کیلو). هر ماه یک بار ثبت کن؛ از دومین ثبت نمودار می‌کشم.\n<i>برای تفسیر منحنی رشد، با پزشک یا مرکز بهداشت مشورت کن.</i>'); return true }
    const cfg = { type: 'line', data: { labels: mine.map(x => new Date((x[1] + 12600) * 1000).toISOString().slice(0, 7)), datasets: [{ label: 'قد cm', data: mine.map(x => x[0][1]), borderColor: '#2b7de9', fill: false, yAxisID: 'a' }, { label: 'وزن kg', data: mine.map(x => x[0][2]), borderColor: '#e9762b', fill: false, yAxisID: 'b' }] }, options: { scales: { yAxes: [{ id: 'a', position: 'left' }, { id: 'b', position: 'right' }] } } }
    await call(env, 'sendPhoto', { chat_id: chat, photo: 'https://quickchart.io/chart?w=800&h=420&bkg=white&f=png&c=' + encodeURIComponent(JSON.stringify(cfg)), caption: `📏 رشد ${name}: ${fa(mine.length)} اندازه‌گیری. برای تفسیر با پزشک کودک مشورت کن.` }); return true
  }
  if (cmd === 'stars') {
    const mm = /^(\S{1,20})\s*([+-]\s*[\d۰-۹]{1,2})?\s*(.*)$/.exec(arg), S = (await kget(d, 'st:' + u.id)) || {}
    if (mm && mm[1]) { S[mm[1]] = Math.max(0, (S[mm[1]] || 0) + (mm[2] ? +en(mm[2].replace(/\s/g, '')) : 1)); await kput(d, 'st:' + u.id, S) }
    const L = Object.entries(S)
    await say(env, m, '⭐ <b>ستاره‌های بچه‌ها</b>\n' + (L.length ? L.map(([k, v]) => `${esc(k)}: ${'⭐'.repeat(Math.min(v, 20))} ${fa(v)}${v && v % 10 === 0 ? ' 🎁 وقت جایزه!' : ''}`).join('\n') : 'خالی') + '\n\n<code>/stars سارا</code> یک ستاره · <code>/stars سارا -1</code> · هر ۱۰ ستاره = جایزه'); return true
  }
  return false
}
const chalText = s => { const L = Object.values(s.done).sort((a, b) => b[1] - a[1]).slice(0, 15); return `🏁 <b>چالش ${CHAL[s.key]}</b> — ${fa(s.days)} روزه\nپایان: ${fa(Math.max(0, Math.ceil((s.end - now()) / 86400)))} روز دیگر\n\n${L.length ? L.map(x => `• ${esc(x[0])}: ${fa(x[1])} روز`).join('\n') : 'اولین نفر باش!'}` }
const advRows = (k, v) => [[1, 2, 3].map(i => B(`${i}) ${fa(Object.values(v).filter(x => x === i).length)} رأی`, `n4:av:${k}:${i}`)), [B('▶️ ادامه با رأی بیشتر', `n4:av:${k}:go`)]]

export async function n4Cb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'n4') return false
  const { env } = ctx, msg = c.message, u = c.from, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!msg) return ans(), true
  const chat = msg.chat.id
  if (p[1] === 'ms') {
    const k = p[2], i = +p[3]
    const { s, r } = await mutate(env, k, s => { if (s.open.includes(i)) return 'same'; if (s.b[i] < 0) { s.boom = [u.id, nm(u)]; return 'boom' } const before = s.open.length; msFlood(s, i); const got = s.open.length - before; s.pts[u.id] = [nm(u), ((s.pts[u.id] || [])[1] || 0) + got]; return s.open.length >= MS_N * MS_N - MS_M ? 'win' : 'ok' })
    if (!s) return ans('تمام شده'), true
    if (r === 'same') return ans(), true
    const L = Object.entries(s.pts).map(([id, v]) => [+id, v[0], v[1]])
    if (r === 'boom' || r === 'win') {
      await drop(env, k); if (r === 'boom') { const me = L.find(x => x[0] === u.id); if (me) me[2] -= 3; else L.push([u.id, nm(u), -3]) }
      const pos = L.filter(x => x[2] > 0); if (pos.length) await addPts(env, chat, pos, 'mines')
      await ans(r === 'boom' ? '💥' : '🎉'); await edit(env, msg, (r === 'boom' ? `💥 <b>${esc(nm(u))}</b> روی مین رفت!` : '🎉 <b>همه‌ی خانه‌های امن باز شد!</b>') + '\n' + L.sort((a, b) => b[2] - a[2]).map(x => `${esc(x[1])}: ${fa(x[2])}`).join(' · ') + '\nدوباره: «مین روب»', msRows(k, s, true)); return true
    }
    await ans(); await edit(env, msg, `💣 <b>مین‌روب گروهی</b> — ${fa(MS_M)} مین\n` + L.sort((a, b) => b[2] - a[2]).slice(0, 6).map(x => `${esc(x[1])}: ${fa(x[2])}`).join(' · '), msRows(k, s)); return true
  }
  if (p[1] === 'av') {
    const k = p[2]
    if (p[3] !== 'go') { const { s } = await mutate(env, k, s => { s.v[u.id] = +p[3] }); if (!s) return ans('تمام شده'), true; const n = Object.keys(s.v).length; await ans('رأی ثبت شد'); if (n < 3) { await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: msg.message_id, reply_markup: { inline_keyboard: advRows(k, s.v) } }); return true } }
    else await ans()
    const s = await load(env, k); if (!s || !Object.keys(s.v).length) return true
    if (await rlOver('advgo:' + k + ':' + s.step, 1, 600)) return true
    const cnt = [1, 2, 3].map(i => Object.values(s.v).filter(x => x === i).length), ch = cnt.indexOf(Math.max(...cnt)) + 1
    s.hist.push({ role: 'user', content: `گروه گزینه‌ی ${ch} را انتخاب کرد.${s.step >= 5 ? ' حالا داستان را تمام کن.' : ''}` })
    const t = await aiStep(env, s.hist); if (!t) return true
    await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } })
    if (s.step >= 5 || /پایان/.test(t)) { await drop(env, k); await post(env, chat, '🗺 <b>ماجراجویی</b> (پایان)\n\n' + esc(t) + '\n\nدوباره: «ماجراجویی»'); return true }
    s.hist.push({ role: 'assistant', content: t }); s.step++; s.v = {}; await save(env, k, s)
    await post(env, chat, `🗺 <b>ماجراجویی</b> — مرحله‌ی ${fa(s.step)}\n\n` + esc(t), advRows(k, {})); return true
  }
  const d = await db(env); if (!d) return ans(), true
  if (p[1] === 'lv') {
    if (!(await isAdmin(env, chat, u.id))) return ans('فقط ادمین‌ها', true), true
    const s = await kget(d, 'lv:' + p[2]); if (!s || s.st) return ans('قبلاً بررسی شده'), true
    s.st = p[3] === '1' ? 'تأیید' : 'رد'; await kput(d, 'lv:' + p[2], s)
    await ans(s.st); await edit(env, msg, `🌴 <b>درخواست مرخصی</b>\n${link({ id: s.uid, first_name: s.n })}: ${esc(s.t)}\nوضعیت: ${p[3] === '1' ? '✅' : '❌'} ${s.st} — ${esc(nm(u))}`)
    await post(env, s.uid, `🌴 درخواست مرخصی‌ات (${esc(s.t)}) در ${esc(msg.chat.title || 'گروه')} ${s.st} شد.`); return true
  }
  if (p[1] === 'ch') {
    const s = await kget(d, 'ch:' + p[2]); if (!s) return ans('تمام شده'), true
    if (now() > s.end) return ans('چالش تمام شده'), true
    if (await rlOver('chd:' + p[2] + ':' + u.id + ':' + today(), 1, 86400)) return ans('امروز ثبت کردی ✅'), true
    s.done[u.id] = [nm(u), ((s.done[u.id] || [])[1] || 0) + 1]; await kput(d, 'ch:' + p[2], s)
    await ans('✅ آفرین! فردا هم'); await edit(env, msg, chalText(s), [[B('✅ امروز انجام دادم', 'n4:ch:' + p[2])]]); return true
  }
  await ans(); return true
}

export async function n4Tick(ctx, job) {
  const env = ctx.env
  if (job.g === 'nxn4ck') {
    const s = await load(env, 'ck' + job.chat); if (!s) return; await drop(env, 'ck' + job.chat)
    const t = new Date(s.at + 12600000), real = t.getUTCHours() * 60 + t.getUTCMinutes()
    const L = Object.entries(s.g).map(([id, [n, v]]) => { const dd = Math.min(Math.abs(v - real), 1440 - Math.abs(v - real)); return [+id, n, v, dd] }).sort((a, b) => a[3] - b[3])
    const hm = x => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0')
    if (!L.length) { await post(env, job.chat, `🕰 کسی حدس نزد! ساعت ${hm(real)} بود.`); return }
    await addPts(env, job.chat, [[L[0][0], L[0][1], 2]], 'clock')
    await post(env, job.chat, `🕰 ساعت <b>${hm(real)}</b> بود.\n🏆 ${esc(L[0][1])} (${hm(L[0][2])}) — ${fa(L[0][3])} دقیقه اختلاف (+۲)\n` + L.slice(1, 5).map(x => `• ${esc(x[1])}: ${hm(x[2])}`).join('\n'))
  }
}

// group messages: forbidden word, clock guesses, counting game, VIP welcome
export async function n4Msg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, raw = String(m.text || '').trim(); if (!raw || u.is_bot || raw.startsWith('/')) return false
  const fb = await load(env, 'fb' + chat)
  if (fb) {
    if (now() > fb.until) await drop(env, 'fb' + chat)
    else if (norm(raw).split(/[^\u0621-\u06cca-z0-9]+/).includes(fb.w) && !fb.out.includes(u.id)) { await mutate(env, 'fb' + chat, s => { s.out.push(u.id) }); await addPts(env, chat, [[u.id, nm(u), -1]], 'forbid'); await call(env, 'sendMessage', Object.assign({ chat_id: chat, parse_mode: 'HTML', text: `🤐 <b>${esc(nm(u))}</b> کلمه‌ی ممنوع «${esc(fb.w)}» را گفت! (−۱)` }, rp(m))); return false }
  }
  const tm = /^([0-2]?[0-9])[:٫.]([0-5][0-9])$/.exec(en(raw))
  if (tm) { const s = await load(env, 'ck' + chat); if (s) { await mutate(env, 'ck' + chat, s => { if (!s.g[u.id]) s.g[u.id] = [nm(u), (+tm[1] % 24) * 60 + +tm[2]] }); await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '✍' }] }); return true } }
  if (/^[\d۰-۹]{1,5}$/.test(raw)) {
    const s = await load(env, 'cn' + chat)
    if (s) {
      const v = +en(raw), { s: s2, r } = await mutate(env, 'cn' + chat, s => { if (v === s.n + 1 && u.id !== s.last) { s.n = v; s.last = u.id; return 'ok' } const was = s.n; s.n = 0; s.last = 0; return was })
      if (r === 'ok') { await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] }); return true }
      const best = Math.max(r, s2 ? s2.best || 0 : 0); await save(env, 'cnb' + chat, { b: best }); if (s2) await mutate(env, 'cn' + chat, s => { s.best = best })
      await call(env, 'sendMessage', Object.assign({ chat_id: chat, parse_mode: 'HTML', text: `💥 ${esc(nm(u))} شمارش را خراب کرد در ${fa(r)}! ${u.id === s.last ? '(دو بار پشت سر هم ممنوع)' : ''}\nرکورد گروه: ${fa(best)} · از ۱ دوباره!` }, rp(m))); return true
    }
  }
  return false
}
export async function n4Join(ctx, chat, user) {
  const d = await db(ctx.env); if (!d) return
  const L = (await kget(d, 'vip:' + chat)) || []; if (!L.some(x => x[0] === user.id)) return
  if (await rlOver('vipw:' + chat + ':' + user.id, 1, 3 * 86400)) return
  await post(ctx.env, chat, `⭐ <b>${link(user)}</b> خوش آمدی! 🌟`)
}

export async function n4Cron(env) {
  const d = await db(env); if (!d) return
  const t = tehran(), hh = t.getUTCHours(), day = today()
  try {
    for (const r of ((await d.prepare('SELECT id, uid, k, t, every, next FROM n4_rem WHERE next <= ? LIMIT 300').bind(now()).all()).results || [])) {
      if (hh < 9 || hh > 21) continue
      if (r.k === 'every') { await d.prepare('UPDATE n4_rem SET next = ? WHERE id = ?').bind(now() + r.every * 86400, r.id).run(); await post(env, r.uid, `🔁 یادآوری: <b>${esc(r.t)}</b>\n(هر ${fa(r.every)} روز · حذف: <code>/every off ${esc(r.t)}</code>)`) }
      else { await d.prepare('DELETE FROM n4_rem WHERE id = ?').bind(r.id).run(); await post(env, r.uid, `🥫 <b>${esc(r.t)}</b> تا حدود ۲ روز دیگر تاریخش می‌گذرد؛ زودتر مصرفش کن.`) }
    }
  } catch (e) {}
  if (hh === 9) try {
    for (const r of ((await d.prepare("SELECT k, v FROM n4_kv WHERE k LIKE 'dcs:%' LIMIT 300").all()).results || [])) {
      const chat = +r.k.slice(4); if (await kget(d, 'dcsent:' + chat + ':' + day)) continue
      await kput(d, 'dcsent:' + chat + ':' + day, 1)
      for (const key of JSON.parse(r.v)) { const tx = await cardText(env, d, key); if (tx) await post(env, chat, tx) }
    }
  } catch (e) {}
  if (hh === 21) try {
    for (const r of ((await d.prepare("SELECT k, v FROM n4_kv WHERE k LIKE 'ch:%' LIMIT 200").all()).results || [])) {
      const s = JSON.parse(r.v); if (now() < s.end) continue
      await kdel(d, r.k); const L = Object.values(s.done).sort((a, b) => b[1] - a[1])
      await post(env, s.chat, `🏁 <b>چالش ${CHAL[s.key]} تمام شد!</b>\n` + (L.length ? L.slice(0, 10).map((x, i) => `${['🥇', '🥈', '🥉'][i] || '•'} ${esc(x[0])}: ${fa(x[1])} از ${fa(s.days)} روز`).join('\n') : 'کسی شرکت نکرد.') + '\nچالش بعدی: /challenge')
    }
    await d.prepare("DELETE FROM n4_kv WHERE (k LIKE 'dc:%' OR k LIKE 'dcsent:%') AND at < ?").bind(now() - 3 * 86400).run()
  } catch (e) {}
}
