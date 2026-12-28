// Ideas 101–400 that the bot did not have yet:
//  🛰 the crowd status board: «شاپرک کار میکنه؟», «پیامک ها دیر میرسه؟», «کالاف وصل میشه؟», «اسنپ بالاست؟»… (members report ✅/❌)
//  🧭 «چرا وصل نمیشم؟» a step-by-step troubleshooter with buttons · /globalalert on: global outages (Cloudflare, Google…) for the group
//  🎮 «کلمه به هم ریخته» · «سه سرنخ» · «ادامه ضرب المثل» · «جای خالی شعر» · «کدوم زودتر» · «عدد نزدیک» · «بازی حافظه» · «شهرشناسی» · «سوال انحرافی» · «تست سرعت»
//  🏷 /auction (a bidding round for sellers) · /ride (ride share with seats)
//  💊 /med (medicine reminders with «خوردم») · /water /stretch /eyes (daytime nudges in private) · «حالم» (mood diary) · «سه چیز خوب» · /quit (days since)
//  🆘 «شماره های اضطراری» · «کمک های اولیه» · «کمک روانی» · «فرمول روز»
//  🔐 «امنیت اینستاگرام» · «امنیت جیمیل» · «حریم خصوصی پروفایل» · «امنیت برای سالمندان» · «امنیت وای فای» · «تنظیمات روتر» · «پشتیبان چت ها» · /cardguard on
import { rlOver } from './rl.js'
import { isAdmin, personGet } from './groupbot.js'
import { link } from './ghelp.js'
import { load, save, mutate, drop, addPts, later } from './games.js'
import { ISP } from './radar.js'
import { globalIncidents } from './global.js'
import { PROV, VERSE, CENT } from './gplus.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٫]/g, '.').replace(/[٬,](?=\d{3})/g, '')
const norm = t => String(t || '').trim().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u200c\u200d]/g, '').replace(/\s+/g, ' ').toLowerCase()
const pick = a => a[Math.floor(Math.random() * a.length)]
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const B = (text, data) => ({ text, callback_data: data })
const nm = u => String((u && (u.first_name || u.username)) || '').slice(0, 20)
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
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS n3_crowd (h INTEGER, s TEXT, a INTEGER, ok INTEGER, n INTEGER, PRIMARY KEY (h, s, a, ok))'),
      d.prepare('CREATE TABLE IF NOT EXISTS n3_kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS n3_rem (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, k TEXT, t TEXT, hh TEXT, last TEXT DEFAULT \'\')'),
      d.prepare('CREATE TABLE IF NOT EXISTS n3_log (uid INTEGER, k TEXT, v TEXT, at INTEGER)')])
    READY = true
  }
  return d
}
const kget = async (d, k) => { const r = await d.prepare('SELECT v FROM n3_kv WHERE k = ?').bind(k).first(); try { return r ? JSON.parse(r.v) : null } catch (e) { return null } }
const kput = (d, k, v) => d.prepare('INSERT OR REPLACE INTO n3_kv (k, v, at) VALUES (?, ?, ?)').bind(k, JSON.stringify(v), now()).run()

// ---- the crowd status board ----
const SVC = [ ['mellat', 'بانک ملت', /ملت/i], ['melli', 'بانک ملی', /بانک ملی|ملی بانک/i], ['saman', 'بانک سامان', /سامان/i], ['pasargad', 'بانک پاسارگاد', /پاسارگاد/i], ['tejarat', 'بانک تجارت', /تجارت/i], ['saderat', 'بانک صادرات', /صادرات/i], ['refah', 'بانک رفاه', /رفاه/i], ['sepah', 'بانک سپه', /سپه/i], ['blu', 'بلو بانک', /بلو ?بانک|بلوبانک/i], ['c2c', 'کارت به کارت', /کارت ?به ?کارت/i], ['paya', 'پایا و ساتنا', /پایا|ساتنا/i], ['tapsi', 'تپسی', /تپسی/i], ['snappfood', 'اسنپ‌فود', /اسنپ ?فود/i], ['divar', 'دیوار', /دیوار/i], ['torob', 'ترب', /ترب/i], ['aparat', 'آپارات', /آپارات/i], ['filimo', 'فیلیمو', /فیلیمو/i], ['namava', 'نماوا', /نماوا/i], ['bazaar', 'کافه‌بازار', /کافه ?بازار/i], ['myket', 'مایکت', /مایکت/i], ['myirancell', 'ایرانسل من', /ایرانسل من/i], ['hamrahman', 'همراه من', /همراه من/i], ['sana', 'سامانه‌ی ثنا', /ثنا/i], ['mygov', 'دولت من (my.gov)', /دولت من|my\.?gov/i], ['tax', 'سامانه‌ی مالیات', /مالیات|سامانه مودیان/i], ['tamin', 'تأمین اجتماعی', /تامین اجتماعی|تأمین اجتماعی/i], ['sejam', 'سجام', /سجام/i], ['bourse', 'سامانه‌ی معاملات بورس', /بورس/i], ['nobitex', 'نوبیتکس', /نوبیتکس/i], ['steam', 'استیم', /استیم|steam/i], ['psn', 'پلی‌استیشن نتورک', /پلی ?استیشن|psn/i], ['epic', 'اپیک گیمز', /اپیک|epic/i], ['valorant', 'والورانت', /والورانت|valorant/i], ['lol', 'لیگ آو لجندز', /لیگ آو لجندز|league of legends/i], ['fortnite', 'فورتنایت', /فورتنایت|fortnite/i], ['mlbb', 'موبایل لجندز', /موبایل لجندز/i], ['zoom', 'زوم', /زوم|zoom/i], ['meet', 'گوگل میت', /گوگل ?میت|google meet/i], ['skype', 'اسکایپ', /اسکایپ|skype/i], ['imo', 'ایمو', /ایمو/i],['shaparak', 'درگاه پرداخت (شاپرک)', /شاپرک|درگاه(?: پرداخت)?/], ['sms', 'پیامک', /پیامک|اس ?ام ?اس/], ['otp', 'کد تأیید بانک و اپ‌ها', /کد تایید|کد تأیید|رمز پویا/], ['snapp', 'اسنپ', /اسنپ/], ['digikala', 'دیجی‌کالا', /دیجی ?کالا/], ['bankapp', 'اپ بانک‌ها', /(?:اپ|برنامه) ?(?:های )?بانک|همراه بانک|موبایل بانک/], ['atm', 'خودپرداز و کارتخوان', /خودپرداز|عابر ?بانک|کارتخوان|پوز/],
  ['cod', 'کال آف دیوتی', /کال ?اف|call ?of ?duty|کالاف/i], ['pubg', 'پابجی', /پابجی|pubg/i], ['fifa', 'فیفا / FC', /فیفا|fifa|\bfc\b/i], ['clash', 'کلش', /کلش|clash/i], ['twitch', 'توییچ', /توییچ|twitch/i], ['metro', 'مترو', /مترو/], ['playstore', 'گوگل‌پلی', /گوگل ?پلی|پلی ?استور/], ['appstore', 'اپ‌استور', /اپ ?استور|app ?store/i], ['gmail', 'جیمیل', /جیمیل|gmail/i], ['outlook', 'اوت‌لوک', /اوت ?لوک|outlook|هاتمیل/i], ['irmsg', 'پیام‌رسان‌های داخلی', /پیام ?رسان بله|ایتا|روبیکا|سروش/], ['post', 'پست و تیپاکس', /تیپاکس|اداره پست|پست پیشتاز/], ['update', 'آپدیت گوشی', /آپدیت (?:گوشی|سامسونگ|شیائومی)/], ['fuel', 'پمپ بنزین', /پمپ ?بنزین|بنزین/]]
export function svcOf(t) { const s = SVC.find(x => x[2].test(t)); return s ? s[0] : '' }
async function crowdText(d, k) {
  const s = SVC.find(x => x[0] === k), h = Math.floor(Date.now() / 3600000)
  const r = (await d.prepare('SELECT a, ok, SUM(n) AS n FROM n3_crowd WHERE s = ? AND h >= ? GROUP BY a, ok').bind(k, h - 2).all()).results || []
  const by = {}; for (const x of r) { by[x.a] = by[x.a] || [0, 0]; by[x.a][x.ok ? 0 : 1] += x.n }
  const L = Object.entries(by).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1])).slice(0, 8).map(([a, [ok, bad]]) => { const p = ok / (ok + bad); return `${p >= .7 ? '🟢' : p >= .4 ? '🟡' : '🔴'} ${+a ? (ISP[a] || ['؟'])[0] : 'همه'}: ${fa(Math.round(p * 100))}٪ «کار می‌کند» (${fa(ok + bad)} گزارش)` })
  return `📋 <b>${s[1]}</b> — وضعیت از گزارش مردم (۲ ساعت اخیر)\n\n${L.length ? L.join('\n') : 'هنوز گزارشی نیست؛ تو اولی باش 👇'}`
}
const crowdRows = k => [[B('✅ برای من کار می‌کند', 'n3:cr:' + k + ':1'), B('❌ کار نمی‌کند', 'n3:cr:' + k + ':0')]]

// ---- the troubleshooter ----
// live answer for one operator from the filter radar (what kinds of connection worked there in the last 24 h)
const KN = { reality: 'Reality', tls: 'TLS', none: 'بدون TLS', tcp: 'TCP', ws: 'WebSocket', grpc: 'gRPC', xhttp: 'XHTTP', httpupgrade: 'HTTPUpgrade', quic: 'QUIC', h2: 'HTTP/2' }
async function tsRadar(env, asn) {
  const name = (ISP[asn] || [])[0] || 'اپراتور تو'
  let j = null
  for (const h of ['https://multiap-files.pages.dev', 'https://dl.v2fall.com']) { try { const r = await fetch(h + '/radar?q=' + asn, { headers: { 'X-Tick': '1' } }); if (r.ok) { j = await r.json(); break } } catch (e) {} }
  const ks = (j && j.k || []).filter(x => x.n >= 5).map(x => ({ ...x, r: (x.ok + 1) / (x.n + 2) })).sort((a, b) => b.r - a.r)
  const fmt = k => { const [pr, tr, se, fr] = String(k).split('|'); return [pr, KN[tr] || tr, KN[se] || se, fr === '1' ? 'با Fragment' : ''].filter(Boolean).join(' · ') }
  const top = ks.filter(x => x.r >= .5).slice(0, 4), bad = ks.filter(x => x.r < .25).slice(0, 3)
  let t = `📡 <b>رادار زنده‌ی ${name}</b> (۲۴ ساعت اخیر${j && j.n ? '، ' + String(j.n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]) + ' گزارش' : ''})\n\n`
  if (top.length) t += '✅ الان این‌ها بهتر جواب می‌دهند:\n' + top.map(x => `• ${fmt(x.k)} — ${String(Math.round(x.r * 100)).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])}٪`).join('\n') + '\n'
  else t += 'برای این اپراتور الان گزارش کافی نیست.\n'
  if (bad.length) t += '\n⛔ این‌ها الان بیشتر بسته‌اند:\n' + bad.map(x => '• ' + fmt(x.k)).join('\n') + '\n'
  t += '\n🧭 قدم‌ها:\n1. در V2Fall «اتصال خودکار» را بزن؛ خودش از همین رادار استفاده می‌کند\n2. اگر کانفیگت از نوع بالایی نیست، از فروشنده همان نوع را بخواه\n3. سایت‌های فیلترشده‌ی ساده (مثل یوتیوب): ابزارها › «بدون سرور»\n4. اگر هیچ‌چیز کار نکرد: WARP یا کانفیگ DNSTT'
  return t
}
const TS = { s: ['🧭 <b>چرا وصل نمی‌شوم؟</b>\nبدون فیلترشکن سایت‌های داخلی (مثل aparat.com) باز می‌شوند؟', [['بله', 'a'], ['نه، هیچی باز نمی‌شود', 'x']]],
  x: ['🔌 مشکل از اینترنت پایه است:\n1. حالت هواپیما ۱۰ ثانیه\n2. دیتا یا وای‌فای را خاموش/روشن کن\n3. مودم را ۳۰ ثانیه از برق بکش\n4. «مشکل از منه؟» را بزن ببین بقیه هم قطع‌اند\nدرست شد؟', [['درست شد ✅', 'ok'], ['نه', 'x2']]], x2: ['📞 احتمالاً قطعی اپراتور یا بدهی/حجم است: موجودی و بسته را چک کن (کد دستوری اپراتور) و با پشتیبانی اپراتور تماس بگیر. «اگه ایرانسل قطع شد خبرم کن» برای خبر وصل شدن.', []],
  a: ['🌍 پس اینترنت داری. در اپ V2Fall «تست» یا «پینگ همه» را بزن. سروری سبز می‌شود؟', [['بله، ولی سایت‌ها باز نمی‌شوند', 'b'], ['نه، همه قرمزند', 'c']]],
  b: ['🧩 احتمالاً DNS یا نشت است:\n1. ابزارها › «تست DNS» و «تست نشت»\n2. «تعمیر خودکار» را بزن\n3. حالت «همه‌ی برنامه‌ها از VPN» را روشن کن\nدرست شد؟', [['درست شد ✅', 'ok'], ['نه', 'd']]],
  c: ['🧱 کانفیگ‌ها روی اپراتورت جواب نمی‌دهند. اپراتورت کدام است؟ از رادار زنده می‌گویم الان چه نوع اتصالی روی آن کار می‌کند.', [['همراه اول', 'op197207'], ['ایرانسل', 'op44244'], ['مخابرات', 'op58224'], ['رایتل', 'op57218'], ['شاتل', 'op31549'], ['بقیه', 'c2']]],
  c2: ['🧱 کانفیگ‌ها روی اپراتورت بسته‌اند:\n1. «اینترنت من امروز» و «کدوم اپراتور بخرم؟» را ببین کدام نوع اتصال امروز جواب می‌دهد\n2. اگر کانفیگت CDN است (WS یا gRPC روی کلادفلر): ابزارها › «اسکنر IP تمیز» را بزن (اول اتصال را قطع کن) و بعد «اعمال روی کانفیگ‌های CDN»\n3. در اپ «اتصال هوشمند» یا WARP را امتحان کن\n4. اگر قطعی شدید است: DNSTT در اپ\nدرست شد؟', [['درست شد ✅', 'ok'], ['نه', 'd']]],
  d: ['🆘 لاگ اپ را (تنظیمات › لاگ) در گروه پشتیبانی بفرست و @v2fallbot را منشن کن تا دقیق بررسی شود. یا در پیوی ربات «پشتیبانی».', []], ok: ['🎉 عالی! اگر دوباره پیش آمد: «چرا وصل نمیشم؟»', []] }

// ---- games ----
const SCR = ['کتابخانه', 'دانشجو', 'آسمان', 'پرستو', 'گلستان', 'زمستان', 'آبشار', 'خورشید', 'ستاره', 'رنگین‌کمان', 'دوچرخه', 'هواپیما', 'شکلات', 'مهربانی', 'آزادی', 'تابستان', 'کوهستان', 'بیمارستان', 'پنجره', 'ماهی‌گیر']
const CLUES = [[['پایتخت آن آنکاراست', 'پرچمش قرمز با هلال و ستاره است', 'استانبول در آن است'], 'ترکیه'], [['برج ایفل', 'پایتخت پاریس', 'کروسان'], 'فرانسه'], [['کانگورو', 'اپرای سیدنی', 'یک قاره‌ی کامل'], 'استرالیا'], [['کوه فوجی', 'سوشی', 'پایتخت توکیو'], 'ژاپن'], [['اهرام', 'رود نیل', 'قاهره'], 'مصر'], [['دیوار بزرگ', 'پاندا', 'پرجمعیت‌ترین کشورها'], 'چین'], [['تانگو', 'مسی', 'بوئنوس آیرس'], 'آرژانتین'], [['پیتزا', 'رم', 'برج پیزا'], 'ایتالیا'], [['کریکت', 'تاج محل', 'دهلی'], 'هند'], [['آمازون', 'سامبا', 'ریودوژانیرو'], 'برزیل'], [['برج خلیفه', 'دبی', 'درهم'], 'امارات'], [['مسکو', 'سرزمین بزرگ', 'عروسک ماتروشکا'], 'روسیه']]
const CITYFOOD = [['گز', 'اصفهان'], ['سوهان', 'قم'], ['باقلوا', 'یزد'], ['کلوچه', 'فومن'], ['پشمک', 'یزد'], ['نان برنجی', 'کرمانشاه'], ['کلمپه', 'کرمان'], ['قطاب', 'یزد'], ['کاک', 'کرمانشاه'], ['زعفران', 'مشهد'], ['لواشک', 'رشت'], ['فالوده', 'شیراز'], ['کیک یزدی', 'یزد'], ['حلوا ارده', 'اردکان'], ['ماهی دودی', 'رشت'], ['ریچال', 'کرمانشاه'], ['آش دوغ', 'تبریز'], ['کوفته تبریزی', 'تبریز'], ['کله جوش', 'شیراز'], ['قلیه ماهی', 'بوشهر']]
const TRICK = [['اگر از ۱۰ تا ۲ تا برداری چند تا داری؟', '۲ تا (همان‌هایی که برداشتی)'], ['کدام ماه ۲۸ روز دارد؟', 'همه‌ی ماه‌ها!'], ['پدر مریم ۵ دختر دارد: نانا، ننه، نینی، نونو. پنجمی کیست؟', 'مریم'], ['یک کیلو آهن سنگین‌تر است یا یک کیلو پنبه؟', 'هر دو یک کیلو'], ['اگر در مسابقه از نفر دوم جلو بزنی، نفر چندمی؟', 'دوم'], ['چه چیزی هر چه بیشتر برداری بزرگ‌تر می‌شود؟', 'چاله'], ['خروس روی پشت‌بام شیب‌دار تخم گذاشت؛ تخم به کدام طرف می‌افتد؟', 'خروس تخم نمی‌گذارد!'], ['چند حیوان از هر نوع، موسی سوار کشتی کرد؟', 'موسی نه، نوح!']]
const NUMS = [['ارتفاع قله‌ی دماوند چند متر است؟', 5610], ['جمعیت ایران حدوداً چند میلیون نفر است؟', 89], ['طول رود کارون چند کیلومتر است؟', 950], ['دریای خزر چند کشور همسایه دارد؟', 5], ['سال ساخت برج آزادی (میلادی)؟', 1971], ['بدن آدم بزرگسال چند استخوان دارد؟', 206], ['یک سال چند ساعت است؟', 8760], ['ایران چند استان دارد؟', 31]]
const MEM = ['🍎', '🍌', '🍇', '🍒', '🥝', '🍑']

// ---- guides ----
const GUIDE = {
  emerg: '🆘 <b>شماره‌های اضطراری ایران</b>\n🚑 اورژانس: ۱۱۵\n🚒 آتش‌نشانی: ۱۲۵\n👮 پلیس: ۱۱۰\n⛑ هلال‌احمر (امداد و نجات): ۱۱۲\n🔥 گاز (نشت گاز): ۱۹۴\n⚡ برق: ۱۲۱\n💧 آب: ۱۲۲\n☠️ مرکز اطلاع‌رسانی داروها و سموم: ۱۹۰\n🧑‍⚕️ مشاوره‌ی تلفنی بهزیستی: ۱۴۸۰\n🆘 اورژانس اجتماعی: ۱۲۳\n\n<i>سنجاقش کن.</i>',
  firstaid: '⛑ <b>کمک‌های اولیه (خلاصه)</b>\n• اول امنیت خودت؛ بعد تماس با ۱۱۵\n• <b>خونریزی</b>: فشار مستقیم با پارچه‌ی تمیز، عضو بالاتر از قلب\n• <b>سوختگی</b>: ۱۰–۲۰ دقیقه آب خنک (نه یخ)، روغن و خمیردندان نزن\n• <b>خفگی بزرگسال</b>: ۵ ضربه بین کتف‌ها، ۵ فشار شکمی (مانور هایملیک)\n• <b>بی‌هوشی با تنفس</b>: به پهلو در وضعیت بهبود\n• <b>بدون تنفس</b>: CPR — ۳۰ فشار قفسه‌ی سینه (۱۰۰–۱۲۰ در دقیقه)، تلفنی از ۱۱۵ راهنمایی بگیر\n• <b>مسمومیت</b>: ۱۹۰ یا ۱۱۵، بدون دستور استفراغ نکن\n\n<i>این خلاصه جای دوره‌ی کمک‌های اولیه‌ی هلال‌احمر را نمی‌گیرد.</i>',
  mental: '💚 <b>اگر حالت خوب نیست</b>\nتنها نیستی و کمک گرفتن نشانه‌ی قدرت است.\n📞 مشاوره‌ی تلفنی بهزیستی: <b>۱۴۸۰</b>\n🆘 اورژانس اجتماعی: <b>۱۲۳</b>\n🚑 اگر خطر فوری است: <b>۱۱۵</b>\nبا یک نفر که به او اعتماد داری هم حرف بزن.',
  insta: '📸 <b>امنیت اینستاگرام</b>\n1. Accounts Center › Password and security › Two-factor: با برنامه (نه پیامک)\n2. Where you\'re logged in: دستگاه‌های ناشناس را بیرون کن\n3. Emails from Instagram: ایمیل‌های جعلی را از واقعی تشخیص بده\n4. Apps and websites: دسترسی برنامه‌های اضافه را بردار\n5. لینک «تیک آبی» یا «نقض کپی‌رایت» در دایرکت = کلاهبرداری',
  gmail: '📧 <b>امنیت جیمیل</b>\n1. myaccount.google.com › Security › 2-Step Verification\n2. Security Checkup را کامل کن\n3. Your devices: دستگاه‌های ناشناس را بیرون کن\n4. تنظیمات جیمیل › Forwarding و Filters: فوروارد ناشناس نباشد\n5. ایمیل و شماره‌ی بازیابی به‌روز باشد',
  privacy: '🙈 <b>حریم خصوصی پروفایل</b>\nتلگرام › حریم خصوصی: شماره «هیچ‌کس»، آخرین بازدید «مخاطبین»، عکس پروفایل «مخاطبین»، فوروارد «هیچ‌کس»، دعوت به گروه «مخاطبین»، تماس «مخاطبین».\nاینستاگرام: حساب خصوصی، Activity Status خاموش، تگ با تأیید.\nعکس‌ها: موقعیت (GPS) دوربین را خاموش کن.',
  elder: '👵 <b>امنیت برای پدر و مادرها</b>\n• هیچ‌کس — حتی «بانک» یا «پلیس» — رمز و کد پیامکی نمی‌خواهد\n• لینک داخل پیامک را باز نکن؛ اپ را خودت باز کن\n• «برنده‌ی جایزه شدی» = کلاهبرداری\n• قبل از واریز به «فامیل» تلفنی بپرس\n• برنامه فقط از استور رسمی\n• شک داری؟ در گروه خانواده بپرس یا «این پیام کلاهبرداریه؟»',
  wifi: '📶 <b>امنیت وای‌فای خانه</b>\n1. رمز مودم (صفحه‌ی 192.168.1.1) را از admin عوض کن\n2. رمزگذاری WPA2 یا WPA3\n3. WPS را خاموش کن\n4. لیست دستگاه‌های وصل را ببین؛ ناشناس‌ها را بلاک کن\n5. فریم‌ور مودم را به‌روز کن\n6. برای مهمان شبکه‌ی Guest جدا',
  router: '🛠 <b>تنظیمات امن روتر</b>\n• رمز ورود پنل مدیریت ≠ رمز وای‌فای\n• مدیریت از راه دور (Remote Management) خاموش\n• UPnP اگر لازم نیست خاموش\n• DNS: خودکار یا DNS قابل‌اعتماد\n• اسم شبکه (SSID) بدون اسم و آدرس شما',
  backup: '💾 <b>پشتیبان چت‌ها</b>\nتلگرام: دسکتاپ › Settings › Advanced › Export Telegram data (چت، عکس، فایل).\nواتس‌اپ: Settings › Chats › Chat backup (گوگل‌درایو یا آیکلاود).\nعکس‌ها: Google Photos یا هارد اکسترنال؛ پشتیبان دوم جای دیگر.\nفایل پشتیبان را رمزدار نگه دار.',
}
const FORMULAS = [['مساحت دایره', 'S = π r²', 'شعاع ۲ ← حدود ۱۲٫۵۷'], ['قضیه‌ی فیثاغورس', 'a² + b² = c²', 'ضلع‌های ۳ و ۴ ← وتر ۵'], ['سرعت', 'v = d / t', '۱۲۰ کیلومتر در ۲ ساعت ← ۶۰ کیلومتر بر ساعت'], ['قانون دوم نیوتن', 'F = m a', '۲ کیلوگرم با شتاب ۳ ← ۶ نیوتن'], ['چگالی', 'ρ = m / V', ''], ['قانون اهم', 'V = I R', '۲ آمپر و ۵ اهم ← ۱۰ ولت'], ['انرژی جنبشی', 'E = ½ m v²', ''], ['معادله‌ی درجه دو', 'x = (−b ± √(b²−4ac)) / 2a', ''], ['درصد', 'درصد = (جزء ÷ کل) × ۱۰۰', '۲۰ از ۸۰ ← ۲۵٪'], ['سود ساده', 'سود = اصل × نرخ × زمان', ''], ['حجم کره', 'V = ⁴⁄₃ π r³', ''], ['مساحت مثلث', 'S = ½ × قاعده × ارتفاع', '']]

export const N3_CMDS = ['globalalert', 'auction', 'ride', 'med', 'water', 'stretch', 'eyes', 'quit', 'cardguard']
export function n3Word(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim()
  if (/(کار میکنه|کار می کنه|وصل میشه|بالاست|بالا میاد|خرابه|قطعه|دیر میرسه|دیر می رسه|میاد|شلوغه)[؟?]*$/.test(t) && t.length < 50) { const s = svcOf(t); if (s) return ['crowd', s] }
  if (/^چرا (وصل نمیشم|وصل نمی ?شم|فیلترشکنم وصل نمیشه)[؟?]*$/.test(t)) return ['ts', '']
  const map = [[/^کلمه(?:\s*ی)? به ?هم ?ریخته$|^حروف به هم ریخته$/, 'scramble'], [/^سه سرنخ$/, 'clues'], [/^ادامه(?:\s*ی)? ضرب ?المثل$/, 'provgame'], [/^جای خالی شعر$/, 'versegame'], [/^کدوم زودتر[؟?]*$/, 'first'], [/^عدد نزدیک$/, 'numwar'], [/^بازی حافظه$/, 'memory'], [/^شهر ?شناسی$|^سوغاتی کجاست[؟?]*$/, 'cityfood'], [/^سوال انحرافی$|^سؤال انحرافی$/, 'trick'], [/^تست سرعت( واکنش)?$/, 'reflex'],
    [/^شماره ?های اضطراری$|^شماره‌های اضطراری$/, 'g:emerg'], [/^کمک ?های اولیه$|^کمک‌های اولیه$/, 'g:firstaid'], [/^کمک روانی$|^حالم خیلی بده$/, 'g:mental'], [/^امنیت اینستا(گرام)?$/, 'g:insta'], [/^امنیت (جیمیل|ایمیل)$/, 'g:gmail'], [/^حریم خصوصی( پروفایل)?$/, 'g:privacy'], [/^امنیت (برای )?(سالمندان|پدر و مادر|پدرمادر)$/, 'g:elder'], [/^امنیت وای ?فای$/, 'g:wifi'], [/^تنظیمات (امن )?روتر$|^امنیت مودم$/, 'g:router'], [/^پشتیبان ?(گیری)? (از )?چت ?ها$/, 'g:backup'], [/^فرمول روز$/, 'formula'],
    [/^حالم$|^حالم امروز$/, 'mood'], [/^سه چیز خوب( امروز)?$/, 'good3'], [/^دفتر حالم$|^نمودار حالم$/, 'moodlog']]
  for (const [r, k] of map) if (r.test(t)) return [k, '']
  return null
}

export async function n3Cmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  if (cmd.startsWith('g:')) { await say(env, m, GUIDE[cmd.slice(2)]); return true }
  if (cmd === 'formula') { const d0 = Math.floor(Date.now() / 864e5), f = FORMULAS[d0 % FORMULAS.length]; await say(env, m, `📐 <b>فرمول روز: ${f[0]}</b>\n<code>${f[1]}</code>${f[2] ? '\nمثال: ' + f[2] : ''}`); return true }
  if (cmd === 'ts') { await say(env, m, TS.s[0], [TS.s[1].map(([t, k]) => B(t, 'n3:ts:' + k))]); return true }
  const groupGame = async () => { if (priv) { await say(env, m, 'این بازی گروهی است.'); return true } return false }
  if (cmd === 'scramble') { if (await groupGame()) return true; const w = pick(SCR), sh = shuffle(w.replace(/\u200c/g, '').split('')).join(' '); await save(env, 'sc' + chat, { a: [norm(w)], show: w, pts: 2 }); await say(env, m, `🔀 <b>کلمه‌ی به‌هم‌ریخته</b>\n<b>${sh}</b>\nمرتبش کن!`); return true }
  if (cmd === 'clues') { if (await groupGame()) return true; const c = pick(CLUES); await save(env, 'sc' + chat, { a: [norm(c[1])], show: c[1], pts: 2 }); await say(env, m, `🕵️ <b>سه سرنخ: کدام کشور؟</b>\n1️⃣ ${c[0][0]}\n2️⃣ ${c[0][1]}\n3️⃣ ${c[0][2]}`); return true }
  if (cmd === 'provgame') { if (await groupGame()) return true; const p = pick(PROV), w = p[0].split(/[،,]/)[0].split(' '), cut = Math.max(2, Math.ceil(w.length / 2)), rest = p[0].replace(w.slice(0, cut).join(' '), '').replace(/^[،,\s]+/, ''); await save(env, 'sc' + chat, { a: [norm(rest)], show: p[0], pts: 2, loose: 1 }); await say(env, m, `📜 <b>ادامه‌ی ضرب‌المثل</b>\n«${w.slice(0, cut).join(' ')} …»`); return true }
  if (cmd === 'versegame') { if (await groupGame()) return true; const v = pick(VERSE), half = v[0].split(' / '); if (half.length < 2) return n3Cmd(ctx, m, 'versegame', ''); await save(env, 'sc' + chat, { a: [norm(half[1])], show: v[0] + ' — ' + v[1], pts: 3, loose: 1 }); await say(env, m, `🪶 <b>مصراع دوم چیست؟</b>\n«${half[0]} / …»\n— ${v[1]}`); return true }
  if (cmd === 'first') { if (await groupGame()) return true; const two = shuffle(CENT.slice()).filter((x, i, a) => i < 2 || x[1] !== a[0][1]).slice(0, 2); if (two[0][1] === two[1][1]) return n3Cmd(ctx, m, 'first', ''); const k = 'fs' + chat + Date.now().toString(36); await save(env, k, { two, done: [] }); await say(env, m, '⏳ <b>کدوم زودتر اتفاق افتاد؟</b>', two.map((x, i) => [B(x[0], `n3:fs:${k}:${i}`)])); return true }
  if (cmd === 'numwar') { if (await groupGame()) return true; const q = pick(NUMS); await save(env, 'nw' + chat, { q, g: {} }); await say(env, m, `🎯 <b>عدد نزدیک</b>\n${q[0]}\nفقط عدد بفرستید؛ ۳۰ ثانیه. نزدیک‌ترین برنده!`); later(ctx, { g: 'nxn3nw', chat }, Date.now() + 30000); return true }
  if (cmd === 'memory') { if (await groupGame()) return true; const cards = shuffle(MEM.concat(MEM)), k = 'mm3' + chat; await save(env, k, { cards, open: [], done: [], pts: {}, tries: 0 }); await say(env, m, '🧠 <b>بازی حافظه</b> — جفت‌ها را پیدا کنید (هر جفت +۱)', memRows(k, { cards, open: [], done: [] })); return true }
  if (cmd === 'cityfood') { if (await groupGame()) return true; const c = pick(CITYFOOD); await save(env, 'sc' + chat, { a: [norm(c[1])], show: c[0] + ' ← ' + c[1], pts: 2 }); await say(env, m, `🍬 <b>شهرشناسی</b>\n«${c[0]}» سوغات یا غذای معروف کدام شهر است؟`); return true }
  if (cmd === 'trick') { const q = pick(TRICK); await say(env, m, `🤨 <b>سؤال انحرافی</b>\n${q[0]}\n\nجواب: <tg-spoiler>${q[1]}</tg-spoiler>`); return true }
  if (cmd === 'reflex') { if (await groupGame()) return true; const r = await say(env, m, '⚡ <b>تست سرعت واکنش</b>\nآماده… وقتی دکمه سبز شد زودتر از همه بزن!', [[B('🔴 صبر کن…', 'n3:rx:wait')]]); if (r && r.ok) { await save(env, 'rx' + chat, { mid: r.result.message_id, go: 0 }); later(ctx, { g: 'nxn3rx', chat, mid: r.result.message_id }, Date.now() + 3000 + Math.random() * 5000) } return true }
  const d = await db(env); if (!d) return false
  if (cmd === 'crowd') { await say(env, m, await crowdText(d, arg), crowdRows(arg)); return true }
  if (cmd === 'globalalert') {
    if (priv) return false
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    if (/^(on|روشن)$/.test(arg)) await kput(d, 'ga:' + chat, 1); if (/^(off|خاموش)$/.test(arg)) await d.prepare('DELETE FROM n3_kv WHERE k = ?').bind('ga:' + chat).run()
    await say(env, m, `🌐 <b>هشدار اختلال جهانی</b> (کلادفلر، گوگل، دیسکورد، ChatGPT، گیت‌هاب…): ${(await kget(d, 'ga:' + chat)) ? 'روشن' : 'خاموش'}\n<code>/globalalert on</code> · <code>/globalalert off</code>`); return true
  }
  if (cmd === 'auction') {
    if (priv) return false
    const mm = /^(.+?)\s+([\d۰-۹.,٬]+)\s*(میلیون|هزار)?\s*(?:([\d۰-۹]{1,3})\s*(?:دقیقه)?)?$/.exec(arg)
    if (!mm) { await say(env, m, '🔨 <b>مزایده</b>: <code>/auction گوشی سامسونگ 8 میلیون 30</code> (کالا، قیمت پایه، دقیقه)\nاعضا با «۸.۵ میلیون» یا «پیشنهاد ۹ میلیون» روی پیام مزایده پیشنهاد می‌دهند.'); return true }
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ مزایده را ادمین/فروشنده می‌گذارد.'); return true }
    const base = +en(mm[2]) * (mm[3] === 'میلیون' ? 1e6 : mm[3] === 'هزار' ? 1e3 : 1), min = Math.max(5, Math.min(1440, +en(mm[4] || '30')))
    const r = await say(env, m, auctionText({ item: mm[1], base, best: 0, by: '', end: now() + min * 60 }))
    if (r && r.ok) { await kput(d, 'auc:' + chat, { item: mm[1], base, best: 0, by: '', byid: 0, end: now() + min * 60, mid: r.result.message_id, seller: u.id }) }
    return true
  }
  if (cmd === 'ride') {
    if (priv) return false
    const mm = /^(.+?)\s*(?:به|←|->|تا)\s*(.+?)\s+(.+?)\s+([\d۰-۹])\s*(?:جا|نفر|صندلی)?$/.exec(arg)
    if (!mm) { await say(env, m, '🚗 <b>هم‌سفر</b>: <code>/ride کرج به تهران فردا ۷ صبح 2</code> (مبدأ، مقصد، زمان، تعداد جا)\nبقیه با دکمه جا رزرو می‌کنند.'); return true }
    const id = Math.random().toString(36).slice(2, 9), s = { from: mm[1], to: mm[2], when: mm[3], seats: +en(mm[4]), driver: [u.id, nm(u)], taken: [] }
    await kput(d, 'ride:' + id, s); await say(env, m, rideText(s), [[B('🙋 یک جا می‌خواهم', 'n3:rd:' + id), B('🚪 انصراف', 'n3:rx2:' + id)]]); return true
  }
  if (['med', 'water', 'stretch', 'eyes'].includes(cmd)) {
    if (!priv) { await say(env, m, 'یادآورهای شخصی را در پیوی ربات بزن.'); return true }
    if (cmd === 'med') {
      const mm = /^(.+?)\s+((?:[\d۰-۹]{1,2}(?::[\d۰-۹]{2})?[\s،,]*)+)$/.exec(arg)
      if (/^(off|حذف)\s+(.+)$/.test(arg)) { await d.prepare("DELETE FROM n3_rem WHERE uid = ? AND k = 'med' AND t = ?").bind(u.id, arg.replace(/^(off|حذف)\s+/, '')).run(); await say(env, m, '🗑 حذف شد.'); return true }
      if (mm) { const hh = en(mm[2]).split(/[\s،,]+/).filter(Boolean).map(x => x.includes(':') ? x : x + ':00').slice(0, 6); await d.prepare("INSERT INTO n3_rem (uid, k, t, hh) VALUES (?, 'med', ?, ?)").bind(u.id, mm[1].slice(0, 40), hh.join(',')).run() }
      const r = (await d.prepare("SELECT t, hh FROM n3_rem WHERE uid = ? AND k = 'med'").bind(u.id).all()).results || []
      await say(env, m, '💊 <b>یادآور دارو</b>\n' + (r.length ? r.map(x => `• ${esc(x.t)}: ساعت ${x.hh.split(',').map(h => fa(h.split(':')[0])).join('، ')}`).join('\n') : 'خالی است.') + '\n\nافزودن: <code>/med قرص فشار 8 20</code> · حذف: <code>/med off قرص فشار</code>\nسر ساعت با دکمه‌ی «خوردم ✅» یادآوری می‌آید.'); return true
    }
    const on = !/^(off|خاموش)$/.test(arg)
    await d.prepare('DELETE FROM n3_rem WHERE uid = ? AND k = ?').bind(u.id, cmd).run()
    if (on) await d.prepare('INSERT INTO n3_rem (uid, k, t, hh) VALUES (?, ?, ?, ?)').bind(u.id, cmd, '', { water: '10,12,14,16,18,20', stretch: '11,13,15,17', eyes: '10,11,12,13,14,15,16,17,18' }[cmd]).run()
    await say(env, m, `${{ water: '💧 یادآور آب', stretch: '🙆 یادآور کشش و راه رفتن', eyes: '👀 یادآور ۲۰-۲۰-۲۰ چشم' }[cmd]}: ${on ? 'روشن' : 'خاموش'} (روزها بین ۱۰ تا ۲۰)\n<code>/${cmd} off</code> برای خاموش`); return true
  }
  if (cmd === 'quit') {
    if (!priv) { await say(env, m, 'در پیوی ربات بزن.'); return true }
    if (arg) { await kput(d, 'quit:' + u.id, { what: arg.slice(0, 40), at: now() }); }
    const q = await kget(d, 'quit:' + u.id)
    if (!q) { await say(env, m, '🚭 <b>شمارش ترک</b>: <code>/quit سیگار</code> — از امروز روزها را می‌شمارم. هر وقت «/quit» بزنی می‌بینی چند روز گذشته.'); return true }
    const days = Math.floor((now() - q.at) / 86400)
    await say(env, m, `🌱 <b>${esc(q.what)}</b>: ${fa(days)} روز بدون آن! ${days >= 30 ? '🏆' : days >= 7 ? '🔥' : '💪'}\nشروع دوباره: <code>/quit ${esc(q.what)}</code>`); return true
  }
  if (cmd === 'mood' || cmd === 'good3' || cmd === 'moodlog') {
    if (!priv) { await say(env, m, 'این دفتر شخصی است؛ در پیوی ربات بزن.'); return true }
    if (cmd === 'mood') { await say(env, m, '🌤 حالت امروز چطوره؟', [['😄', 5], ['🙂', 4], ['😐', 3], ['😕', 2], ['😢', 1]].map(([e, v]) => B(e, 'n3:md:' + v)).reduce((a, b) => (a[0].push(b), a), [[]])); return true }
    if (cmd === 'good3') { await kput(d, 'g3:' + u.id, { at: now() }); await say(env, m, '🌙 سه چیز خوب امروز را در <b>یک پیام</b> بنویس (هر کدام یک خط).'); return true }
    const r = ((await d.prepare("SELECT v, at FROM n3_log WHERE uid = ? AND k = 'mood' AND at > ? ORDER BY at").bind(u.id, now() - 30 * 86400).all()).results) || []
    if (r.length < 2) { await say(env, m, 'دست‌کم دو روز «حالم» را بزن تا نمودار ساخته شود.'); return true }
    const cfg = { type: 'line', data: { labels: r.map(x => new Date((x.at + 12600) * 1000).toISOString().slice(5, 10)), datasets: [{ label: 'mood', data: r.map(x => +x.v), borderColor: '#f5a524', fill: false }] }, options: { legend: { display: false }, scales: { yAxes: [{ ticks: { min: 1, max: 5 } }] } } }
    await call(env, 'sendPhoto', { chat_id: chat, photo: 'https://quickchart.io/chart?w=800&h=400&bkg=white&f=png&c=' + encodeURIComponent(JSON.stringify(cfg)), caption: `🌤 حال تو در ۳۰ روز اخیر (${fa(r.length)} روز). اگر مدتی است حالت خوب نیست، «کمک روانی» را بزن.` }); return true
  }
  if (cmd === 'cardguard') {
    if (priv) return false
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    if (/^(on|روشن)$/.test(arg)) await kput(d, 'cg:' + chat, 1); if (/^(off|خاموش)$/.test(arg)) await d.prepare('DELETE FROM n3_kv WHERE k = ?').bind('cg:' + chat).run()
    await say(env, m, `💳 <b>محافظ اطلاعات حساس</b>: ${(await kget(d, 'cg:' + chat)) ? 'روشن' : 'خاموش'}\nاگر کسی شماره کارت ۱۶ رقمی یا کد ملی در گروه بفرستد، پیامش پاک می‌شود و در پیوی به خودش یادآوری می‌کنم که جای امن‌تری بفرستد.\n<code>/cardguard on</code> · <code>/cardguard off</code>`); return true
  }
  return false
}
const auctionText = s => `🔨 <b>مزایده: ${esc(s.item)}</b>\nقیمت پایه: ${fa(s.base)} تومان\nبالاترین پیشنهاد: ${s.best ? '<b>' + fa(s.best) + '</b> — ' + esc(s.by) : '—'}\n⏳ پایان: ساعت ${new Date((s.end + 12600) * 1000).toISOString().slice(11, 16)}\n\nپیشنهاد: روی همین پیام ریپلای کن، مثلاً «۸.۵ میلیون».`
const rideText = s => `🚗 <b>هم‌سفر</b>: ${esc(s.from)} ← ${esc(s.to)}\n🕐 ${esc(s.when)} · راننده: ${esc(s.driver[1])}\n💺 جای خالی: ${fa(Math.max(0, s.seats - s.taken.length))} از ${fa(s.seats)}\n${s.taken.length ? 'مسافرها: ' + s.taken.map(x => esc(x[1])).join('، ') : ''}\n<i>هماهنگی هزینه و جای سوار شدن در پیوی خودتان.</i>`
const memRows = (k, s) => { const rows = []; for (let i = 0; i < 12; i += 4) rows.push([0, 1, 2, 3].map(j => { const n = i + j, show = s.done.includes(n) || s.open.includes(n); return B(show ? s.cards[n] : '❔', `n3:mm:${k}:${n}`) })); return rows }

export async function n3Cb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'n3') return false
  const { env } = ctx, msg = c.message, u = c.from, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!msg) return ans(), true
  const chat = msg.chat.id
  if (p[1] === 'ts' && /^op\d+$/.test(p[2] || '')) { await ans('⏳'); await edit(env, msg, await tsRadar(env, +p[2].slice(2)), [[B('🔁 راه‌های دیگر', 'n3:ts:c2'), B('✅ درست شد', 'n3:ts:ok')], [B('🆘 هنوز نه', 'n3:ts:d')]]); return true }
  if (p[1] === 'ts') { const n = TS[p[2]]; await ans(); if (n) { const bs = n[1].map(([t, k]) => B(t, 'n3:ts:' + k)), rows = bs.length > 3 ? bs.reduce((r, b, i) => (i % 2 ? r[r.length - 1].push(b) : r.push([b]), r), []) : (bs.length ? [bs] : []); await edit(env, msg, n[0], rows) } return true }
  if (p[1] === 'fs') {
    const k = p[2], { s, r } = await mutate(env, k, s => { if (s.done.includes(u.id)) return 'again'; s.done.push(u.id); return 'ok' }); if (!s) return ans('تمام شده'), true
    if (r === 'again') return ans('یک بار فقط'), true
    const i = +p[3], other = 1 - i, ok = +s.two[i][1] < +s.two[other][1]
    if (ok) { await addPts(env, chat, [[u.id, nm(u), 1]], 'first'); await drop(env, k); await edit(env, msg, `⏳ ✅ ${esc(nm(u))} درست گفت!\n• ${esc(s.two[i][0])}: قرن ${fa(Math.abs(+s.two[i][1]))}${+s.two[i][1] < 0 ? ' پیش از میلاد' : ''}\n• ${esc(s.two[other][0])}: قرن ${fa(Math.abs(+s.two[other][1]))}${+s.two[other][1] < 0 ? ' پیش از میلاد' : ''}\n\nبعدی: «کدوم زودتر»`) }
    return ans(ok ? '✅ درسته' : '❌ نه'), true
  }
  if (p[1] === 'mm') {
    const k = p[2], n = +p[3]
    const { s, r } = await mutate(env, k, s => { if (s.done.includes(n) || s.open.includes(n)) return 'same'; if (s.open.length === 2) s.open = []; s.open.push(n); if (s.open.length === 2) { s.tries++; if (s.cards[s.open[0]] === s.cards[s.open[1]]) { s.done.push(...s.open); s.pts[u.id] = [nm(u), ((s.pts[u.id] || [])[1] || 0) + 1]; s.open = []; return 'pair' } return 'miss' } return 'one' })
    if (!s) return ans('تمام شده'), true
    await ans(r === 'pair' ? '🎉 جفت!' : r === 'miss' ? '❌' : '')
    if (s.done.length === 12) { await drop(env, k); const l = Object.entries(s.pts).sort((a, b) => b[1][1] - a[1][1]); if (l.length) await addPts(env, chat, l.map(([id, v]) => [+id, v[0], v[1]]), 'memory'); await edit(env, msg, '🧠 <b>تمام شد!</b> ' + l.map(([, v]) => `${esc(v[0])}: ${fa(v[1])}`).join(' · ') + `\n(${fa(s.tries)} تلاش) · دوباره: «بازی حافظه»`); return true }
    await edit(env, msg, '🧠 <b>بازی حافظه</b> — جفت‌ها را پیدا کنید', memRows(k, s)); return true
  }
  if (p[1] === 'rx') {
    if (p[2] === 'wait') return ans('زود زدی! 😅'), true
    const { s, r } = await mutate(env, 'rx' + chat, s => { if (!s.go || s.win) return false; s.win = [u.id, nm(u), Date.now() - s.go] ; return true })
    if (r !== true) return ans('دیر شد'), true
    await ans('⚡'); await addPts(env, chat, [[u.id, nm(u), 2]], 'reflex'); await drop(env, 'rx' + chat)
    await edit(env, msg, `⚡ <b>${esc(s.win[1])}</b> از همه سریع‌تر بود: ${fa(s.win[2])} میلی‌ثانیه (+۲)\nدوباره: «تست سرعت»`); return true
  }
  const d = await db(env); if (!d) return ans(), true
  if (p[1] === 'cr') {
    const me = await personGet(env, u.id).catch(() => ({})), a = (me && me.op) || 0
    if (await rlOver('cr:' + u.id + ':' + p[2], 1, 1800)) return ans('گزارشت ثبت شده؛ نیم ساعت دیگر دوباره'), true
    await d.prepare('INSERT INTO n3_crowd (h, s, a, ok, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT(h, s, a, ok) DO UPDATE SET n = n + 1').bind(Math.floor(Date.now() / 3600000), p[2], a, +p[3]).run()
    await ans('ممنون! ثبت شد'); await edit(env, msg, await crowdText(d, p[2]), crowdRows(p[2])); return true
  }
  if (p[1] === 'rd' || p[1] === 'rx2') {
    const k = 'ride:' + p[2], s = await kget(d, k); if (!s) return ans(), true
    if (u.id === s.driver[0]) return ans('تو راننده‌ای 🙂'), true
    if (p[1] === 'rd') { if (s.taken.some(x => x[0] === u.id)) return ans('جا داری'), true; if (s.taken.length >= s.seats) return ans('جا پر شد', true), true; s.taken.push([u.id, nm(u)]); await call(env, 'sendMessage', { chat_id: s.driver[0], parse_mode: 'HTML', text: `🚗 ${link(u)} یک جا در مسیر ${esc(s.from)} ← ${esc(s.to)} رزرو کرد.` }) }
    else s.taken = s.taken.filter(x => x[0] !== u.id)
    await kput(d, k, s); await ans(p[1] === 'rd' ? '✅ رزرو شد؛ با راننده هماهنگ کن' : 'انصراف ثبت شد'); await edit(env, msg, rideText(s), [[B('🙋 یک جا می‌خواهم', 'n3:rd:' + p[2]), B('🚪 انصراف', 'n3:rx2:' + p[2])]]); return true
  }
  if (p[1] === 'md') { await d.prepare("INSERT INTO n3_log (uid, k, v, at) VALUES (?, 'mood', ?, ?)").bind(u.id, p[2], now()).run(); await ans('ثبت شد'); await edit(env, msg, `🌤 ثبت شد ${['', '😢', '😕', '😐', '🙂', '😄'][+p[2]]}${+p[2] <= 2 ? '\nروز سختی است؛ اگر کمک خواستی «کمک روانی» را بزن. 💚' : ''}\nنمودار: «دفتر حالم»`); return true }
  if (p[1] === 'tk') { await ans('✅ آفرین'); await edit(env, msg, (msg.text || '') + '\n✅ خوردم'); return true }
  await ans(); return true
}

// timers that hop through gtick (games.js → gnext.js nextTick → here)
export async function n3Tick(ctx, job) {
  const env = ctx.env
  if (job.g === 'nxn3nw') {
    const s = await load(env, 'nw' + job.chat); if (!s) return; await drop(env, 'nw' + job.chat)
    const l = Object.entries(s.g).map(([id, [n, v]]) => [+id, n, v, Math.abs(v - s.q[1])]).sort((a, b) => a[3] - b[3])
    if (!l.length) { await post(env, job.chat, `🎯 کسی حدس نزد! جواب: ${fa(s.q[1])}`); return }
    await addPts(env, job.chat, [[l[0][0], l[0][1], 2]], 'numwar')
    await post(env, job.chat, `🎯 جواب: <b>${fa(s.q[1])}</b>\n🏆 ${esc(l[0][1])} با ${fa(l[0][2])} نزدیک‌تر بود (+۲)\n` + l.slice(1, 5).map(x => `• ${esc(x[1])}: ${fa(x[2])}`).join('\n'))
  }
  if (job.g === 'nxn3rx') { const { s } = await mutate(env, 'rx' + job.chat, s => { s.go = Date.now() }); if (s) await call(env, 'editMessageText', { chat_id: job.chat, message_id: job.mid, parse_mode: 'HTML', text: '⚡ <b>حالا!</b>', reply_markup: { inline_keyboard: [[B('🟢 بزن!', 'n3:rx:go')]] } }) }
}

// group messages: answers to scramble/clues/proverb/verse/cityfood, number-war guesses, auction bids, card guard
export async function n3Msg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, raw = String(m.text || m.caption || '').trim(); if (!raw || u.is_bot) return false
  const d = await db(env)
  if (d && /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b|\b\d{10}\b/.test(en(raw)) && await kget(d, 'cg:' + chat) && !(await isAdmin(env, chat, u.id))) {
    await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
    await call(env, 'sendMessage', { chat_id: u.id, text: '💳 پیامت در گروه پاک شد چون شماره کارت یا کد ملی داشت. این‌ها را فقط در پیوی برای کسی که می‌شناسی بفرست.' })
    return true
  }
  if (raw.startsWith('/') || raw.length > 80) return false
  const t = norm(raw)
  const sc = await load(env, 'sc' + chat)
  if (sc && sc.a) {
    const hit = sc.a.some(a => sc.loose ? norm(a).replace(/[^\u0621-\u06cc ]/g, '').trim() === t.replace(/[^\u0621-\u06cc ]/g, '').trim() || (t.length > 6 && norm(a).includes(t)) : a.replace(/ /g, '') === t.replace(/ /g, ''))
    if (hit) { await drop(env, 'sc' + chat); await addPts(env, chat, [[u.id, nm(u), sc.pts || 1]], 'n3word'); await call(env, 'sendMessage', Object.assign({ chat_id: chat, parse_mode: 'HTML', text: `✅ <b>${esc(nm(u))}</b> درست گفت (+${fa(sc.pts || 1)})\n${esc(sc.show)}` }, rp(m))); return true }
  }
  if (/^[\d۰-۹.,٬]+$/.test(raw)) { const s = await load(env, 'nw' + chat); if (s) { await mutate(env, 'nw' + chat, s => { if (!s.g[u.id]) s.g[u.id] = [nm(u), +en(raw).replace(/,/g, '')] }); await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '✍' }] }); return true } }
  const r = m.reply_to_message
  if (d && r && r.from && r.from.is_bot && /^🔨/.test(r.text || '')) {
    const a = await kget(d, 'auc:' + chat); if (!a || a.mid !== r.message_id) return false
    if (now() > a.end) { await call(env, 'sendMessage', Object.assign({ chat_id: chat, text: '⏳ مزایده تمام شده.' }, rp(m))); return true }
    const mm = /([\d.]+)\s*(میلیون|هزار)?/.exec(en(raw).replace(/,/g, '')); if (!mm) return false
    const v = +mm[1] * (mm[2] === 'میلیون' ? 1e6 : mm[2] === 'هزار' ? 1e3 : 1)
    if (v <= Math.max(a.base - 1, a.best)) { await call(env, 'sendMessage', Object.assign({ chat_id: chat, text: `پیشنهاد باید بیشتر از ${fa(Math.max(a.base, a.best))} تومان باشد.` }, rp(m))); return true }
    a.best = v; a.by = nm(u); a.byid = u.id; await kput(d, 'auc:' + chat, a)
    await call(env, 'editMessageText', { chat_id: chat, message_id: a.mid, parse_mode: 'HTML', text: auctionText(a) }); await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '🔥' }] })
    return true
  }
  return false
}

// private: «سه چیز خوب» answers
export async function n3Private(ctx, m) {
  const d = await db(ctx.env); if (!d) return false
  const t = String(m.text || '').trim(); if (!t || t.startsWith('/')) return false
  const g = await kget(d, 'g3:' + m.from.id); if (!g || now() - g.at > 3600) return false
  await d.prepare('DELETE FROM n3_kv WHERE k = ?').bind('g3:' + m.from.id).run()
  await d.prepare("INSERT INTO n3_log (uid, k, v, at) VALUES (?, 'good3', ?, ?)").bind(m.from.id, t.slice(0, 600), now()).run()
  const n = (await d.prepare("SELECT COUNT(*) AS n FROM n3_log WHERE uid = ? AND k = 'good3'").bind(m.from.id).first() || {}).n || 1
  await call(ctx.env, 'sendMessage', { chat_id: m.chat.id, text: `🌙 ثبت شد. این ${fa(n)}مین شبی است که خوبی‌ها را نوشتی 🌱` }); return true
}

// the cron: personal reminders (med, water, stretch, eyes), the auction end, global incidents for opted-in groups
export async function n3Cron(env) {
  const d = await db(env); if (!d) return
  const t = new Date(Date.now() + 12600000), hh = t.getUTCHours(), mi = t.getUTCMinutes(), day = t.toISOString().slice(0, 10), slot = day + ' ' + hh + ':' + String(mi).padStart(2, '0')
  try {
    for (const r of ((await d.prepare('SELECT id, uid, k, t, hh, last FROM n3_rem LIMIT 3000').all()).results || [])) {
      const hit = r.hh.split(',').find(h => { const [H, M] = h.split(':').map(Number); return H === hh && mi >= (M || 0) && mi < (M || 0) + 10 }); if (!hit) continue
      const key = day + ' ' + hit; if (r.last === key) continue
      await d.prepare('UPDATE n3_rem SET last = ? WHERE id = ?').bind(key, r.id).run()
      if (r.k === 'med') await post(env, r.uid, `💊 وقت داروی <b>${esc(r.t)}</b>`, [[B('✅ خوردم', 'n3:tk')]])
      else await post(env, r.uid, { water: '💧 یک لیوان آب بخور', stretch: '🙆 بلند شو، ۲ دقیقه راه برو و کشش بده', eyes: '👀 ۲۰ ثانیه به چیزی در ۶ متری نگاه کن' }[r.k])
    }
  } catch (e) {}
  try {
    for (const r of ((await d.prepare("SELECT k, v FROM n3_kv WHERE k LIKE 'auc:%' LIMIT 100").all()).results || [])) {
      const a = JSON.parse(r.v); if (now() < a.end) continue
      await d.prepare('DELETE FROM n3_kv WHERE k = ?').bind(r.k).run(); const chat = +r.k.slice(4)
      await post(env, chat, a.best ? `🔨 <b>مزایده‌ی «${esc(a.item)}» تمام شد</b>\n🏆 ${link({ id: a.byid, first_name: a.by })} با ${fa(a.best)} تومان برنده شد. فروشنده با تو هماهنگ می‌کند.` : `🔨 مزایده‌ی «${esc(a.item)}» بدون پیشنهاد تمام شد.`)
      if (a.best) await post(env, a.seller, `🔨 برنده‌ی «${esc(a.item)}»: ${link({ id: a.byid, first_name: a.by })} — ${fa(a.best)} تومان`)
    }
  } catch (e) {}
  try {
    if (!(await rlOver('gachk', 1, 600))) {
      const inc = await globalIncidents().catch(() => [])
      for (const i of inc) {
        const k = 'gai:' + (i.id || i.name || i.fa); if (await kget(d, k)) continue; await kput(d, k, 1)
        for (const r of ((await d.prepare("SELECT k FROM n3_kv WHERE k LIKE 'ga:%' LIMIT 300").all()).results || [])) await post(env, +r.k.slice(3), `🌐 <b>اختلال جهانی</b>: ${esc(i.fa || i.name)}\nمشکل از خود سرویس است، نه اینترنت یا فیلترشکن شما.`)
      }
    }
  } catch (e) {}
}
