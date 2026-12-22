// The bot's guide: /help in private or in a group, and «📖 راهنمای ربات» in the start menu. One message whose
// buttons switch between the sections (callback hp:<section>).
const BOT = 'https://t.me/v2fallbot'
const SEC = {
  home: ['📖 راهنمای ربات V2Fall', `سلام! من ربات V2Fall هستم؛ هم دستیار هوشمندم، هم بازی می‌آورم، هم گروهت را مدیریت می‌کنم. یک بخش را انتخاب کن:

➕ برای افزودن من به گروهت دکمه‌ی پایین را بزن و بعد ادمینم کن (دسترسی حذف پیام و محدود کردن اعضا).`],
  ai: ['🤖 هوش مصنوعی و گفتگو', `• در گروه منشنم کن و هر چیزی بپرس: <code>@v2fallbot …</code> (یا روی پیامم ریپلای کن)
• در پی‌وی هم مستقیم بپرس
• روی عکس منشن کن: می‌خوانم، خطا را پیدا می‌کنم، متن را درمی‌آورم
• روی پیام صوتی منشن کن: می‌شنوم و جواب می‌دهم
• فایل PDF، Word، لاگ یا کد بفرست و منشن کن: می‌خوانم و توضیح می‌دهم
• «عکس بساز …»: تصویر می‌سازم · روی عکس «ادیتش کن …»: ویرایش می‌کنم
• ریاضی، درس، کد، ترجمه، آب‌وهوا و جست‌وجوی وب
• «@v2fallbot خلاصه» یا /summary: خلاصه‌ی گفتگوی گروه
• «دیروز چی گفتیم؟»: از حافظه‌ی گروه جواب می‌دهم`],
  mem: ['🧠 حافظه', `• چیزهایی که در گروه می‌گویید را یاد می‌گیرم و قاطی نمی‌کنم (هر کس با آیدی خودش)
• «یادت باشه …»: نگهش می‌دارم
• /memory: می‌بینی چه چیزهایی از گروه یادم هست
• چیزی را از خودم نمی‌سازم؛ اگر ندانم می‌گویم نمی‌دانم
• تاریخچه‌ی گروه ۹۰ روز نگه داشته می‌شود`],
  price: ['💱 قیمت‌ها', `• «قیمت دلار»، «قیمت طلا»، «سکه»: قیمت روز بازار آزاد
• «۱۰ ترون چند میشه»، «۰٫۵ بیت‌کوین به تومان»: تبدیل با قیمت لحظه‌ای
• ارزهای دیجیتال، انس طلا، نقره و نفت + نمودار قیمت
• طلا از انس جهانی × تتر حساب می‌شود؛ قیمت مغازه کمی بالاتر است (حباب و اجرت)`],
  radar: ['📡 رادار و قطعی', `• /radar یا /radar ایرانسل: چه چیزی روی کدام اپراتور جواب می‌دهد
• /down ایرانسل: گزارش قطعی (۳ گزارش در نیم ساعت = هشدار به گروه)
• نقشه‌ی سه‌بعدی، استان‌ها و شاخص آزادی اینترنت در اپ V2Fall و سایت v2fall.com
• در هر چت دیگری: <code>@v2fallbot رادار</code>`],
  games: ['🎮 بازی‌ها', `/games: منوی بازی‌ها
• ❓ /quiz کویز: ۱۳ دسته، سه سطح سختی، تایمر، حالت سرعتی، همه بازی و مسابقه‌ی تیمی (۲ تا ۱۰۰ نفر)
• 🃏 /hokm حکم چهارنفره: کارت‌ها در پی‌وی؛ جای خالی را ربات پر می‌کند؛ بازی تا ۳، ۵ یا ۷
• 🔴 /c4 چهار در یک ردیف: دونفره یا با ربات آسان و سخت
• ❌⭕ /xo دوز · ✊ /rps سنگ کاغذ قیچی (روی پیام کسی ریپلای کن تا دعوتش کنی)
• 🔤 /word حدس کلمه: همه با هم
• 🏆 /top جدول امتیاز گروه · ⏹ /stopgame توقف`],
  quiz: ['✍️ طرح سؤال کویز', `هر کسی می‌تواند برای کویز سؤال طرح کند:
1. در پی‌وی ربات /addq بزن
2. دسته (جغرافیا، دینی، ادبیات، سینما، کامپیوتر، فوتبال و…) و سختی را انتخاب کن
3. سؤال را در ۵ خط بفرست: سؤال، جواب درست، سه گزینه‌ی غلط

بعد از تأیید، سؤالت در کویز همه‌ی گروه‌ها پخش می‌شود و پایش می‌آید «✍️ طراح سؤال: اسم تو».
🏅 /designers: جدول طراحان برتر`],
  mod: ['🛡 مدیریت گروه', `همه‌چیز خاموش است تا ادمین روشن کند. پنل همه‌ی کلیدها: /panel
روی پیام کسی ریپلای کن (یا فارسی بنویس):
• /ban «بن ۲ روز» · /unban
• /mute «سکوت ۱۰ دقیقه» · /unmute «آزاد»
• /kick «اخراج» · /warn «اخطار» (۳ اخطار = سکوت، اخراج یا بن؛ /setwarn)
• /del «پاک» · /purge پاک کردن یک‌جا · /pin «پین»
• /info «اطلاعات» · /id «آیدی» · /admins
• /approve «معاف»: قفل‌ها و فیلترها رویش اثر ندارد
• /setlog: گزارش همه‌ی کارهای مدیریتی در پی‌وی تو
همه‌ی دستورها: /ghelp`],
  protect: ['🔒 محافظت از گروه', `• /lock link · fwd · mention · media · sticker · gif · voice · doc · finglish · other · bots (/unlock، /locks)
• /antiflood on ۶ ۸ mute: پیام پشت‌سرهم
• /night on ۰ ۷: حالت شب (ساعت تهران)
• /captcha on ۳: عضو تازه تا جواب یک جمع ساده را ندهد نمی‌تواند پیام بدهد
• /setwelcome متن با {name} {group} {count} · /setgoodbye · /cleanservice on
• /setrules متن · همه: /rules «قوانین»
• @admin یا /report: خبر دادن به ادمین‌ها`],
  anti: ['🤬 ضد فحش و ضد ربات', `• /badwords on: فیلتر فحش با فهرست آماده‌ی فارسی و فینگلیش؛ با نقطه و فاصله‌ی وسط کلمه هم پیدا می‌کند
  کار: warn (اخطار) · mute (یک ساعت سکوت) · del (فقط پاک)
• /addbad کلمه‌ها · /delbad · /badlist
• 📄 فایل: یک فایل txt (هر خط یک کلمه) با کپشن /badfile بفرست
• /guard on:
  🛡 CAS: کسی که در فهرست جهانی اسپمرهاست، همان لحظه‌ی ورود بن می‌شود
  🤖 تازه‌واردی که در ۱۰ دقیقه‌ی اول لینک، فوروارد یا آیدی کانال بفرستد یا اسمش تبلیغ باشد
  🚨 هجوم: بیش از ۱۰ ورود در یک دقیقه = کپچا خودکار برای همه`],
  notes: ['📝 فیلتر و یادداشت', `• /filter کلمه جواب: هر وقت کسی آن کلمه را گفت، جواب می‌دهم (روی عکس یا ویدیو هم ریپلای کن)
• /stop کلمه · /filters
• /save اسم متن (یا روی پیام و عکس ریپلای کن): یادداشت
• همه با نوشتن #اسم یا /get اسم می‌بینند · /notes · /clear اسم`],
  pro: ['⚙️ امکانات حرفه‌ای', `ادمین‌ها: /pro (همه‌ی کلیدها)
• 🧠 مدیریت با هوش مصنوعی: کلاهبرداری، محتوای نامناسب و توهین را از معنی پیام می‌فهمد
• 🎭 ضد جعل هویت: کسی که اسمش را شبیه ادمین‌ها کند بن می‌شود
• 📢 /forcejoin @کانال: فقط اعضای کانال پیام بدهند
• 🛂 /joinrequests cap|q و /joinq: درخواست عضویت با کپچا یا سؤال (پذیرش و رد از پی‌وی)
• 🌐 فدراسیون: /newfed (در پی‌وی) · /joinfed · /fban · /unfban · /fedinfo · /fedadmin
• ⭐ سطح و رتبه: /rank · /toprank
• 🎉 /giveaway ۲ ۳ساعت جایزه [@کانال]: قرعه‌کشی شفاف
• 📮 /anon: صندوق ناشناس (با تأیید ادمین)
• 🎂 /birthday ۱۲ شهریور · /birthdays
• 📊 /stats: آمار هفته با نمودار
• ⏰ /schedule 09:00 متن · /repeat 6h متن · /schedules
• 🗳 /votemute (ریپلای): رأی‌گیری سکوت وقتی ادمین نیست
• 💾 /exportsettings · /importsettings · /copysettings آیدی
• 🌍 ترجمه‌ی خودکار · 📝 متن ویس · 🧬 یادگیری لحن و موضوع گروه (/groupprofile)
• 🗂 /mygroups در پی‌وی: مدیریت همه‌ی گروه‌هایت بدون شلوغی گروه
• 🚨 گزارش‌ها با دکمه‌ی بن، سکوت و پاک در پی‌وی ادمین‌ها`],
  set: ['⚙️ تنظیمات ربات در گروه', `/settings (ادمین‌ها):
• جواب خودکار به سؤال‌ها بدون منشن
• پیام صبحگاهی: وضعیت اپراتورها و نسخه‌ی تازه
• خوش‌آمد ساده، ضد اسپم کانفیگ و تبلیغ فروش
• خبر نسخه‌ی تازه‌ی V2Fall، گزارش هفتگی در پی‌وی ادمین‌ها
• در گروه تاپیک‌دار: /settopic در تاپیک اطلاعیه`],
  id: ['🆔 آیدی و استعلام', `/id یا «آیدی» (در گروه و پی‌وی):
• خودت: آیدی عددی، یوزرنیم، زبان اپ، پرمیوم، تعداد عکس پروفایل
• 🏢 دیتاسنتر حساب (آمستردام، میامی یا سنگاپور) از روی عکس پروفایل
• 📅 تخمین تاریخ ساخت حساب از روی آیدی
• 🕓 اسم‌ها و یوزرنیم‌های قبلی (فقط برای ادمین‌های گروه، و هر کس برای خودش)
• بیو، تولد، کانال شخصی و وضعیت در همین گروه
روی پیام کسی ریپلای کن: همه‌ی این‌ها درباره‌ی او
روی پیام فورواردی ریپلای کن: فرستنده‌ی اصلی، کانال مبدأ، شماره و زمان پیام اصلی
روی استیکر، عکس یا فایل ریپلای کن: پک استیکر، آیدی ایموجی پرمیوم، حجم، ابعاد، file_id و دیتاسنتر فایل
<code>/id @username</code> یا <code>/id 123456</code>: کانال، گروه یا ربات عمومی`],
  v2f: ['📥 V2Fall', `• /download یا «فایل اندروید»: آخرین نسخه
• اپ رایگان برای اندروید، ویندوز، مک، لینوکس و آیفون: v2fall.com
• آموزش‌ها: v2fall.com/guide
• /version: آخرین نسخه و تازه‌ها
• کانال: @v2fall · یوتیوب: youtube.com/@v2fall`],
}
const ORDER = [['ai', 'mem'], ['games', 'quiz'], ['mod', 'protect'], ['anti', 'notes'], ['pro', 'set'], ['price', 'radar'], ['id', 'v2f']]
export function helpView(sec) {
  const k = SEC[sec] ? sec : 'home', [title, body] = SEC[k]
  const rows = ORDER.map(r => r.map(x => ({ text: SEC[x][0], callback_data: 'hp:' + x, ...(x === k ? { style: 'success' } : {}) })))
  rows.push([{ text: '➕ افزودن ربات به گروه', url: BOT + '?startgroup=true', style: 'primary' }])
  if (k !== 'home') rows.push([{ text: '↩️ فهرست راهنما', callback_data: 'hp:home' }])
  return { text: `<b>${title}</b>\n\n${body}`, rows }
}
export async function helpSend(env, chat, thread, sec) {
  const v = helpView(sec)
  return fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ chat_id: chat, text: v.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: v.rows } }, thread ? { message_thread_id: thread } : {})) })
}
export async function helpCb(env, c) {
  if (!/^hp:/.test(c.data || '')) return false
  const v = helpView(c.data.slice(3))
  const api = (m, b) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${m}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
  await api('answerCallbackQuery', { callback_query_id: c.id })
  await api('editMessageText', { chat_id: c.message.chat.id, message_id: c.message.message_id, text: v.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: v.rows } })
  return true
}
