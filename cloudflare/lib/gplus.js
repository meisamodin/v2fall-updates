// ➕ More from the roadmap (round 31m–31n):
//  «ضرب المثل» · «بیت امروز» (and /dailyquote proverb|verse on: every morning in the group) — with plain meanings
//  /habit نام («عادت ۳۰ روزه: …») — thirty days of a habit together, a daily ✅ button and streaks
//  «کدام قرن» (/century)           — a history game: which century did it happen in?
//  /closed 22-8 متن (admins)          — an after-hours note: a member who writes then gets it once a night
//  «بسته قطعی» · «پاکسازی دیجیتال» · «دماسنج فیلترینگ» — the outage kit to pin, a clean-up guide, today's filtering 0–100
import { rlOver } from './rl.js'
import { isAdmin } from './groupbot.js'
import { load, save, mutate, drop, addPts } from './games.js'
import { siteSummary, ISP } from './radar.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const day = t => Math.floor((t + 12600) / 86400)
const pick = a => a[Math.floor(Math.random() * a.length)]
const norm = t => String(t || '').trim().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u200c\u200d]/g, '').replace(/\s+/g, ' ').toLowerCase()
const B = (text, data) => ({ text, callback_data: data })
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const post = (env, chat, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}))

// proverbs with their meaning
export const PROV = [['آب که از سر گذشت، چه یک وجب چه صد وجب', 'وقتی کار از کار گذشت، بیشتر یا کمترش فرقی نمی‌کند.'], ['از تو حرکت، از خدا برکت', 'اول تلاش کن، نتیجه خودش می‌آید.'], ['کار نیکو کردن از پر کردن است', 'تمرین و تکرار آدم را استاد می‌کند.'],
  ['قطره قطره جمع گردد، وانگهی دریا شود', 'چیزهای کوچک کنار هم چیز بزرگی می‌سازند؛ پس‌انداز و تلاش کم‌کم.'], ['مرغ همسایه غاز است', 'آدم معمولاً داشته‌های دیگران را بهتر از مال خودش می‌بیند.'], ['هر که بامش بیش، برفش بیشتر', 'هر کس امکانات بیشتری دارد، گرفتاری‌اش هم بیشتر است.'],
  ['دست بالای دست بسیار است', 'هر قدر هم قوی باشی، قوی‌تر از تو هم هست؛ مغرور نشو.'], ['شتر دیدی، ندیدی', 'چیزی را که دیدی و به تو مربوط نیست، جایی تعریف نکن.'], ['کار امروز را به فردا مسپار', 'تنبلی نکن؛ کاری که می‌شود امروز کرد را عقب نینداز.'],
  ['با یک گل بهار نمی‌شود', 'با یک نشانه‌ی کوچک نمی‌شود نتیجه‌ی بزرگ گرفت.'], ['جوجه را آخر پاییز می‌شمارند', 'درباره‌ی نتیجه زود قضاوت نکن؛ صبر کن کار تمام شود.'], ['دوری و دوستی', 'گاهی کمی فاصله رابطه را بهتر نگه می‌دارد.'],
  ['هر چه کنی به خود کنی، گر همه نیک و بد کنی', 'نتیجه‌ی کارهای خوب و بد به خود آدم برمی‌گردد.'], ['تا تنور گرم است باید نان را چسباند', 'فرصت را تا هست غنیمت بدان.'], ['یک دست صدا ندارد', 'کار بزرگ با همکاری انجام می‌شود.'],
  ['سنگ بزرگ نشانه‌ی نزدن است', 'وقتی کسی وعده‌ی خیلی بزرگ می‌دهد، یعنی قصد انجامش را ندارد.'], ['از این ستون به آن ستون فرج است', 'با گذشت زمان شاید گره باز شود؛ امید داشته باش.'], ['ماه پشت ابر نمی‌ماند', 'حقیقت بالاخره آشکار می‌شود.'],
  ['خواستن توانستن است', 'اگر واقعاً بخواهی، راهش را پیدا می‌کنی.'], ['گر صبر کنی، ز غوره حلوا سازی', 'با صبر، چیزهای سخت و نارس هم شیرین می‌شوند.'], ['کوه به کوه نمی‌رسد، آدم به آدم می‌رسد', 'دنیا کوچک است؛ با همه خوب رفتار کن.'],
  ['هر گردی گردو نیست', 'هر چیزی که شبیه چیز خوبی است، لزوماً همان نیست.'], ['زبان سرخ سر سبز می‌دهد بر باد', 'حرف نسنجیده می‌تواند آدم را به دردسر بیندازد.'], ['ماهی را هر وقت از آب بگیری تازه است', 'برای شروع یک کار خوب هیچ‌وقت دیر نیست.'],
  ['نابرده رنج، گنج میسر نمی‌شود', 'بدون زحمت به نتیجه‌ی بزرگ نمی‌رسی.'], ['آشپز که دو تا شد، آش یا شور می‌شود یا بی‌نمک', 'وقتی چند نفر بی‌هماهنگی تصمیم بگیرند، کار خراب می‌شود.'], ['دیر رسیدن بهتر از هرگز نرسیدن است', 'کار خوب را حتی دیر هم که شده انجام بده.'],
  ['سیر از گرسنه خبر ندارد', 'کسی که در رفاه است، سختی دیگران را درک نمی‌کند.'], ['خربزه خوردی، پای لرزش هم بنشین', 'کاری کردی، نتیجه‌اش را هم بپذیر.'], ['یک سوزن به خودت بزن، یک جوالدوز به مردم', 'اول عیب خودت را ببین، بعد از دیگران ایراد بگیر.']]
// classic couplets (public domain), with a plain meaning
export const VERSE = [['بنی آدم اعضای یک پیکرند / که در آفرینش ز یک گوهرند', 'سعدی', 'همه‌ی آدم‌ها مثل اعضای یک بدن به هم وابسته‌اند.'], ['توانا بود هر که دانا بود / ز دانش دل پیر برنا بود', 'فردوسی', 'دانایی، توانایی می‌آورد و دل را جوان نگه می‌دارد.'],
  ['هر کسی کو دور ماند از اصل خویش / باز جوید روزگار وصل خویش', 'مولانا', 'هر کس از ریشه‌اش دور بیفتد، دلش برای برگشتن تنگ است.'], ['این نیز بگذرد', 'ضرب‌المثل کهن', 'خوشی و سختی هیچ‌کدام همیشگی نیستند.'],
  ['درخت دوستی بنشان که کام دل به بار آرد / نهال دشمنی برکن که رنج بی‌شمار آرد', 'حافظ', 'دوستی بکار تا شادی بچینی؛ دشمنی فقط رنج می‌آورد.'], ['از محبت تلخ‌ها شیرین شود', 'مولانا', 'محبت سختی‌ها را شیرین می‌کند.'],
['به نام خداوند جان و خرد / کزین برتر اندیشه برنگذرد', 'فردوسی', 'آغاز شاهنامه: ستایش جان و خِرد.'], ['گر صبر کنی ز غوره حلوا سازی', 'ضرب‌المثل کهن', 'صبر کار سخت را شیرین می‌کند.'],
  ['یوسف گم‌گشته بازآید به کنعان، غم مخور', 'حافظ', 'آنچه از دست رفته برمی‌گردد؛ ناامید نشو.'], ['عاقبت جوینده یابنده بود', 'مولانا', 'کسی که دنبال چیزی باشد، بالاخره پیدایش می‌کند.'], ['بیا تا گل برافشانیم و می در ساغر اندازیم / فلک را سقف بشکافیم و طرحی نو دراندازیم', 'حافظ', 'بیا شادی کنیم و طرحی تازه برای زندگی بریزیم.'],
  ['ای دوست بیا تا غم فردا نخوریم / وین یک دم عمر را غنیمت شمریم', 'خیام', 'همین لحظه را دریاب.'], ['جهان ای برادر نماند به کس / دل اندر جهان‌آفرین بند و بس', 'سعدی', 'دنیا برای هیچ‌کس نمی‌ماند؛ به چیزهای ماندگار دل ببند.'], ['ز گهواره تا گور دانش بجوی', 'منسوب به فردوسی', 'یادگیری هیچ‌وقت تمام نمی‌شود.']]
// [event, century AD]
export const CENT = [['ساخت تخت جمشید شروع شد', '-6'], ['کوروش بابل را گرفت', '-6'], ['اسکندر به ایران حمله کرد', '-4'], ['سلسله‌ی ساسانی تأسیس شد', '3'], ['فردوسی شاهنامه را تمام کرد', '11'], ['ابن‌سینا کتاب قانون را نوشت', '11'],
  ['حمله‌ی مغول به ایران', '13'], ['حافظ در شیراز زندگی می‌کرد', '14'], ['سلسله‌ی صفوی تأسیس شد', '16'], ['میدان نقش جهان ساخته شد', '17'], ['کریم‌خان زند شیراز را پایتخت کرد', '18'], ['انقلاب مشروطه', '20'],
  ['کریستف کلمب به آمریکا رسید', '15'], ['گوتنبرگ چاپ را اختراع کرد', '15'], ['انقلاب فرانسه', '18'], ['نیوتن قانون جاذبه را منتشر کرد', '17'], ['اولین پرواز برادران رایت', '20'], ['انسان روی ماه قدم گذاشت', '20'], ['اختراع تلفن', '19'], ['ساخت اهرام مصر', '-26']]
const centFa = c => +c < 0 ? `قرن ${fa(-c)} پیش از میلاد` : `قرن ${fa(+c)} میلادی`

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) { await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS pl_on (chat INTEGER, k TEXT, v TEXT, PRIMARY KEY (chat, k))'), d.prepare('CREATE TABLE IF NOT EXISTS pl_habit (chat INTEGER, name TEXT, uid INTEGER, n TEXT, days TEXT DEFAULT \'\', at INTEGER, PRIMARY KEY (chat, name, uid))')]); READY = true }
  return d
}

export const PLUS_CMDS = ['dailyquote', 'habit', 'century', 'closed']
export function plusWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  if (/^(ضرب ?المثل|ضرب المثل امروز|یه ضرب المثل)$/.test(t)) return ['proverb', '']
  if (/^(بیت امروز|شعر امروز|یه بیت)$/.test(t)) return ['verse', '']
  const h = /^عادت ?(?:۳۰|30|سی) ?روزه[:：]\s*(.{2,40})$/.exec(t); if (h) return ['habit', h[1]]
  if (/^(کدام قرن|کدوم قرن|بازی قرن)$/.test(t)) return ['century', '']
  if (/^(بسته|کیت) قطعی$/.test(t)) return ['outagekit', '']
  if (/^پاکسازی دیجیتال$/.test(t)) return ['cleanup', '']
  if (/^دماسنج فیلترینگ$/.test(t)) return ['thermo', '']
  return null
}

export async function plusCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  if (cmd === 'proverb') { const p = pick(PROV); await say(env, m, `📜 <b>${esc(p[0])}</b>\n💡 ${esc(p[1])}`); return true }
  if (cmd === 'verse') { const v = pick(VERSE); await say(env, m, `🪶 <b>${esc(v[0]).replace(' / ', '\n')}</b>\n— ${esc(v[1])}\n\n💡 ${esc(v[2])}`); return true }
  if (cmd === 'outagekit') { await say(env, m, '🧯 <b>بسته‌ی قطعی</b> (سنجاق کنید)\n\n📡 <b>بدون اینترنت بین‌الملل:</b> در اپ V2Fall حالت‌های DNSTT و «کد پیامکی» برای وقتی که فقط DNS یا پیامک کار می‌کند.\n✉️ کانفیگ را با پیامک بفرستید: ابزارها › کد پیامکی.\n📶 بلوتوث و وای‌فای مستقیم برای فرستادن فایل بین گوشی‌ها (بدون اینترنت).\n📱 تلگرام: پروکسی‌های داخل اپ و «پروکسی تلگرام» در ابزارها.\n🔋 پاوربانک شارژ، آفلاین کردن نقشه و ذخیره‌ی شماره‌های مهم.\n☎️ اورژانس ۱۱۵ · آتش‌نشانی ۱۲۵ · پلیس ۱۱۰ · هلال احمر ۱۱۲\n\nوضعیت لحظه‌ای: «مشکل از منه؟» · v2fall.com/radar'); return true }
  if (cmd === 'cleanup') { await say(env, m, '🧹 <b>پاکسازی دیجیتال در ۱۰ دقیقه</b>\n\n1. تلگرام › تنظیمات › دستگاه‌ها: نشست‌های قدیمی را ببند.\n2. تلگرام › داده و فضا › استفاده از فضا: کش را پاک کن.\n3. گوگل: myaccount.google.com › Security › دستگاه‌ها و برنامه‌های متصل را مرور کن.\n4. اینستاگرام › Accounts Center › Where you\'re logged in.\n5. برنامه‌هایی که یک ماه بازشان نکرده‌ای را پاک کن.\n6. دسترسی‌های برنامه‌ها (موقعیت، میکروفون، دوربین) را محدود کن.\n7. گالری: اسکرین‌شات‌های قدیمی و عکس مدارک را جای امن ببر.\n8. رمزهای تکراری را عوض کن؛ «رمزم امنه؟» را بزن.'); return true }
  if (cmd === 'thermo') {
    const s = env.STATS ? await siteSummary(env.STATS).catch(() => null) : null
    const all = ((s && s.ops) || []).flatMap(o => o.s.filter(x => x.n >= 3).map(x => x.now != null ? x.now : x.ok / x.n * 100))
    if (all.length < 5) { await say(env, m, '🌡 هنوز داده‌ی کافی برای امروز نیامده.'); return true }
    const open = all.reduce((a, b) => a + b, 0) / all.length, temp = Math.round(100 - open)
    await say(env, m, `🌡 <b>دماسنج فیلترینگ امروز: ${fa(temp)} از ۱۰۰</b>\n${'🟥'.repeat(Math.round(temp / 10))}${'⬜'.repeat(10 - Math.round(temp / 10))}\n${temp >= 70 ? 'خیلی سخت‌گیرانه' : temp >= 40 ? 'متوسط' : 'نسبتاً باز'} — از ${fa(all.length)} اندازه‌گیری سایت‌ها روی ${fa(((s && s.ops) || []).filter(o => ISP[o.a]).length)} اپراتور در ۲۴ ساعت اخیر.\n<i>۰ یعنی همه‌چیز باز، ۱۰۰ یعنی همه‌چیز بسته. از گزارش ناشناس اپ V2Fall.</i>`)
    return true
  }
  if (cmd === 'century') {
    if (priv) { await say(env, m, 'این بازی گروهی است.'); return true }
    const s0 = await load(env, 'cy' + chat); if (s0 && s0.cur) { await say(env, m, 'یک سؤال در جریان است.'); return true }
    const e = pick(CENT); await save(env, 'cy' + chat, { cur: e, at: Date.now() })
    const opts = [...new Set([e[1], ...[-6, 3, 11, 13, 15, 17, 18, 19, 20].map(String).sort(() => Math.random() - .5)])].slice(0, 4).sort(() => Math.random() - .5)
    await say(env, m, `🏺 <b>کدام قرن؟</b>\n\n«${esc(e[0])}»`, [opts.slice(0, 2).map(o => B(centFa(o), 'pl:cy:' + o)), opts.slice(2, 4).map(o => B(centFa(o), 'pl:cy:' + o))])
    return true
  }
  const d = await db(env); if (!d) return false
  if (cmd === 'dailyquote') {
    if (priv) { await say(env, m, 'این برای گروه‌هاست.'); return true }
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const mm = /^(proverb|verse|ضرب المثل|بیت)\s+(on|off|روشن|خاموش)$/.exec(arg)
    if (mm) { const k = /proverb|ضرب/.test(mm[1]) ? 'proverb' : 'verse'; if (/on|روشن/.test(mm[2])) await d.prepare('INSERT OR REPLACE INTO pl_on (chat, k, v) VALUES (?, ?, ?)').bind(chat, k, '1').run(); else await d.prepare('DELETE FROM pl_on WHERE chat = ? AND k = ?').bind(chat, k).run() }
    const on = ((await d.prepare("SELECT k FROM pl_on WHERE chat = ? AND k IN ('proverb', 'verse')").bind(chat).all()).results || []).map(x => x.k)
    await say(env, m, `🌅 <b>پیام صبحگاهی گروه</b> (حدود ساعت ۸)\n📜 ضرب‌المثل روز: ${on.includes('proverb') ? 'روشن' : 'خاموش'}\n🪶 بیت روز: ${on.includes('verse') ? 'روشن' : 'خاموش'}\n\n<code>/dailyquote proverb on</code> · <code>/dailyquote verse on</code> · (off برای خاموش)`)
    return true
  }
  if (cmd === 'habit') {
    if (priv) { await say(env, m, 'این برای گروه‌هاست؛ با دوستانت در یک گروه انجامش بده.'); return true }
    const name = arg.slice(0, 40)
    if (!name) {
      const r = (await d.prepare('SELECT name, COUNT(*) AS n FROM pl_habit WHERE chat = ? GROUP BY name ORDER BY n DESC LIMIT 10').bind(chat).all()).results || []
      await say(env, m, '🌱 <b>عادت ۳۰ روزه</b>\nشروع: «عادت ۳۰ روزه: کتاب خواندن» یا <code>/habit ورزش صبح</code>\n' + (r.length ? '\nعادت‌های گروه:\n' + r.map(x => `• ${esc(x.name)} (${fa(x.n)} نفر)`).join('\n') : ''))
      return true
    }
    const c = await d.prepare('SELECT COUNT(DISTINCT name) AS n FROM pl_habit WHERE chat = ?').bind(chat).first()
    if (c && c.n >= 20) { await say(env, m, 'این گروه ۲۰ عادت دارد.'); return true }
    await d.prepare('INSERT OR IGNORE INTO pl_habit (chat, name, uid, n, at) VALUES (?, ?, ?, ?, ?)').bind(chat, name, u.id, String(u.first_name || '').slice(0, 24), now()).run()
    await say(env, m, await habitText(d, chat, name), habitRows(name))
    return true
  }
  if (cmd === 'closed') {
    if (priv) { await say(env, m, 'این برای گروه‌هاست.'); return true }
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    if (/^(off|خاموش)$/.test(arg)) { await d.prepare("DELETE FROM pl_on WHERE chat = ? AND k = 'away'").bind(chat).run(); await say(env, m, '🌙 پیام بیرون از ساعت کاری خاموش شد.'); return true }
    const mm = /^([\d۰-۹]{1,2})\s*-\s*([\d۰-۹]{1,2})\s+([\s\S]{3,500})$/.exec(arg.replace(/[۰-۹]/g, z => '۰۱۲۳۴۵۶۷۸۹'.indexOf(z)))
    if (!mm) { const r = await d.prepare("SELECT v FROM pl_on WHERE chat = ? AND k = 'away'").bind(chat).first(); await say(env, m, (r ? '🌙 الان: ' + esc(JSON.parse(r.v).t) + '\n\n' : '') + '🌙 <b>پیام بیرون از ساعت کاری</b> (برای فروشگاه‌ها و پشتیبانی)\n<code>/closed 22-9 الان بسته‌ایم؛ ساعت ۹ صبح جواب می‌دهیم 🌙</code>\nهر عضو در آن ساعت‌ها یک بار در شب این پیام را می‌بیند. خاموش: <code>/closed off</code>'); return true }
    await d.prepare("INSERT OR REPLACE INTO pl_on (chat, k, v) VALUES (?, 'away', ?)").bind(chat, JSON.stringify({ a: +mm[1] % 24, b: +mm[2] % 24, t: mm[3] })).run()
    await say(env, m, `🌙 از ساعت ${fa(+mm[1])} تا ${fa(+mm[2])} به هر کس پیام بدهد یک بار این را می‌گویم:\n«${esc(mm[3])}»`)
    return true
  }
  return false
}
async function habitText(d, chat, name) {
  const r = (await d.prepare('SELECT uid, n, days, at FROM pl_habit WHERE chat = ? AND name = ? LIMIT 40').bind(chat, name).all()).results || []
  const today = day(now()), streak = ds => { const s = new Set(String(ds).split(',').filter(Boolean).map(Number)); let k = s.has(today) ? today : today - 1, n = 0; while (s.has(k)) { n++; k-- } return n }
  const rows = r.map(x => [x, String(x.days).split(',').filter(Boolean).length, streak(x.days)]).sort((a, b) => b[1] - a[1])
  return `🌱 <b>عادت ۳۰ روزه: ${esc(name)}</b>\nهر روز که انجامش دادی «✅ امروز انجام دادم» را بزن.\n\n` + rows.map(([x, n, st]) => `${n >= 30 ? '🏆' : '•'} ${esc(x.n)}: ${fa(Math.min(n, 30))}/۳۰ ${'▰'.repeat(Math.round(Math.min(n, 30) / 3))}${'▱'.repeat(10 - Math.round(Math.min(n, 30) / 3))}${st >= 2 ? ' 🔥' + fa(st) : ''}`).join('\n')
}
const habitRows = name => [[B('✅ امروز انجام دادم', 'pl:hd:' + name.slice(0, 40)), B('🙋 من هم هستم', 'pl:hj:' + name.slice(0, 40))]]

export async function plusCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'pl') return false
  const { env } = ctx, msg = c.message, u = c.from, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!msg) return ans(), true
  const chat = msg.chat.id
  if (p[1] === 'cy') {
    const { s, r } = await mutate(env, 'cy' + chat, s => { if (!s.cur) return false; s.tried = s.tried || []; if (s.tried.includes(u.id)) return 'again'; s.tried.push(u.id); if (p[2] !== s.cur[1]) return 'no'; const e = s.cur; s.cur = null; return e })
    if (!s || r === false) return ans('تمام شده'), true
    if (r === 'again') return ans('یک بار فقط!'), true
    if (r === 'no') return ans('❌ نه!'), true
    await ans('✅ آفرین!'); await drop(env, 'cy' + chat); await addPts(env, chat, [[u.id, String(u.first_name || '').slice(0, 18), 2]], 'century')
    await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: `🏺 «${esc(r[0])}» — <b>${centFa(r[1])}</b>\n✅ ${esc(u.first_name || '')} درست گفت (+۲)\n\nبعدی: «کدام قرن»` })
    return true
  }
  const d = await db(env); if (!d) return ans(), true
  if (p[1] === 'hd' || p[1] === 'hj') {
    const name = p.slice(2).join(':')
    await d.prepare('INSERT OR IGNORE INTO pl_habit (chat, name, uid, n, at) VALUES (?, ?, ?, ?, ?)').bind(chat, name, u.id, String(u.first_name || '').slice(0, 24), now()).run()
    if (p[1] === 'hd') {
      const r = await d.prepare('SELECT days FROM pl_habit WHERE chat = ? AND name = ? AND uid = ?').bind(chat, name, u.id).first(), ds = String((r && r.days) || '').split(',').filter(Boolean)
      if (ds.includes(String(day(now())))) return ans('امروز ثبت شده ✅'), true
      ds.push(String(day(now()))); await d.prepare('UPDATE pl_habit SET days = ? WHERE chat = ? AND name = ? AND uid = ?').bind(ds.slice(-40).join(','), chat, name, u.id).run()
      await ans(ds.length >= 30 ? '🏆 ۳۰ روز کامل شد!' : `✅ روز ${fa(ds.length)}`)
    } else await ans('🙋 اضافه شدی')
    await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: await habitText(d, chat, name), reply_markup: { inline_keyboard: habitRows(name) } })
    return true
  }
  await ans(); return true
}

// every group message: the after-hours note (once a night per member)
export async function plusMsg(ctx, m) {
  const { env } = ctx, u = m.from || {}; if (!u.id || u.is_bot) return false
  const k = 'awaychk:' + m.chat.id; let v = AWAY.get(k)
  if (!v || v.t < Date.now()) { const d = await db(env); const r = d ? await d.prepare("SELECT v FROM pl_on WHERE chat = ? AND k = 'away'").bind(m.chat.id).first().catch(() => null) : null; v = { t: Date.now() + 300000, a: r ? JSON.parse(r.v) : null }; AWAY.set(k, v); if (AWAY.size > 5000) AWAY.clear() }
  if (!v.a) return false
  const h = new Date(Date.now() + 12600000).getUTCHours(), q = v.a, inWin = q.a < q.b ? h >= q.a && h < q.b : h >= q.a || h < q.b
  if (!inWin) return false
  if (await rlOver('away:' + m.chat.id + ':' + u.id, 1, 12 * 3600)) return false
  if (await isAdmin(env, m.chat.id, u.id)) return false
  await call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text: '🌙 ' + q.t }, rp(m)))
  return false // the message itself goes on to the other handlers
}
const AWAY = new Map()

// the cron: the morning proverb or verse around 8:00 Tehran
export async function plusCron(env) {
  const t = new Date(Date.now() + 12600000); if (t.getUTCHours() !== 8 || t.getUTCMinutes() > 20) return
  if (await rlOver('plusmorning:' + t.toISOString().slice(0, 10), 1, 86400)) return
  const d = await db(env); if (!d) return
  const rows = (await d.prepare("SELECT chat, k FROM pl_on WHERE k IN ('proverb', 'verse') LIMIT 400").all()).results || []
  const dn = day(now()), p = PROV[dn % PROV.length], v = VERSE[dn % VERSE.length]
  for (const r of rows) await post(env, r.chat, r.k === 'proverb' ? `🌅 <b>ضرب‌المثل امروز</b>\n📜 ${esc(p[0])}\n💡 ${esc(p[1])}` : `🌅 <b>بیت امروز</b>\n🪶 ${esc(v[0]).replace(' / ', '\n')}\n— ${esc(v[1])}\n💡 ${esc(v[2])}`)
}
