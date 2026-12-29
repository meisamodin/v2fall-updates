// English for groups (owner, 28 Dec: «قوی‌تر از رقیب‌ها» — step one of the bot in other languages): a group whose admin
// chose English («/lang en», or «🇬🇧 English» in the setup wizard) sees the panel, its pages and the setup wizard in
// English. The Persian text is translated phrase by phrase (longest first), and Persian digits become Latin ones.
const EN = {
  // the panel's home text
  'پنل مدیریت گروه': 'Group control panel', 'خوش‌آمد سفارشی': 'Custom welcome', 'ضد فلود': 'Anti-flood', 'حالت شب': 'Night mode',
  'پاک کردن ورود و خروج': 'Clean join/leave messages', 'اخطار:': 'Warnings:', 'سکوت یک‌روزه': 'one-day mute', 'فیلتر فحش': 'Bad-word filter',
  'ضد ربات:': 'Anti-bot:', 'تازه‌وارد تبلیغاتی': 'spammy newcomers', 'ضد هجوم': 'Anti-raid', 'فیلترها:': 'Filters:', 'قوانین:': 'Rules:', 'گزارش:': 'Log:',
  'قفل‌ها:': 'Locks:', 'پیام در': 'messages in', 'ثانیه': 'seconds', 'دقیقه': 'minutes', 'متن:': 'text:', ' تا ': ' to ', 'روشن': 'on', 'خاموش': 'off',
  // pages and buttons
  'محافظت و ضد اسپم': 'Protection & anti-spam', 'قفل‌ها': 'Locks', 'اخطار و مجازات': 'Warnings & penalties', 'خوش‌آمد و نظم گروه': 'Welcome & group order',
  'فوتبال و ورزش': 'Football & sports', 'هوا و زلزله': 'Weather & earthquakes', 'پنل کامل در مینی‌اپ': 'Full panel (mini app)', 'راهنمای دستورها': 'Command guide',
  'بستن پنل': 'Close panel', 'برگشت': 'Back', 'بستن': 'Close',
  'عضوهای تازه، ربات‌های تبلیغ، فحش و کلاهبرداری.': 'Newcomers, spam bots, swearing and scams.', 'روشن:': 'On:', ' از ': ' of ',
  'کپچا': 'Captcha', 'ضد ربات تبلیغ': 'Anti spam-bot', 'ضد اسپمر (CAS)': 'Known spammers (CAS)', 'ضد کلاهبرداری': 'Anti-scam',
  'فیلتر مستهجن': 'Adult-content filter', 'یوزرنیم اجباری': 'Username required', 'عکس پروفایل اجباری': 'Profile photo required',
  'قفل روشن (🔒) یعنی آن نوع پیام از اعضای عادی پاک می‌شود. ادمین‌ها و افراد معاف (/approve) آزادند.': 'A lock that is on (🔒) means that kind of message from ordinary members is deleted. Admins and approved members (/approve) are free.',
  'آیدی و منشن کانال': 'Channel IDs & mentions', 'عکس و فیلم': 'Photos & videos', 'استیکر': 'Stickers', 'گیف': 'GIFs', 'ویس': 'Voice', 'فایل': 'Files',
  'فینگلیش': 'Finglish', 'خط‌های خارجی (چینی، روسی…)': 'Foreign scripts (Chinese, Russian…)', 'نظرسنجی، مخاطب، مکان': 'Polls, contacts, locations',
  'افزودن ربات': 'Adding bots', 'پیام به اسم کانال': 'Messages as a channel', 'استوری': 'Stories', 'لینک': 'Links', 'فوروارد': 'Forwards',
  'بعد از': 'After', 'اخطار': 'warnings', 'ردیف اول: چند اخطار · ردیف دوم: چه مجازاتی (گزینه‌ی سبز انتخاب شده است)': 'First row: how many warnings · second row: which penalty (the green one is chosen)',
  'سکوت': 'Mute', 'اخراج': 'Kick', 'بن': 'Ban',
  'پیام‌های خوش‌آمد، ساعت سکوت شب و تمیز ماندن گروه.': 'Welcome messages, quiet night hours and a tidy group.',
  'خوش‌آمد': 'Welcome', 'پاک کردن ورود/خروج': 'Clean join/leave', 'پین کانال': 'Channel pins', 'خلاصه‌ی هفته (جمعه ۲۱)': 'Weekly summary (Fri 21:00)',
  'خلاصه‌ی روز گروه (۲۲)': "Group's day picture (22:00)", 'حالت کل‌کل (خودمونی و شوخی)': 'Banter mode (casual & teasing)',
  'نتیجه‌ی زنده، بازی روز و پیش‌بینی‌ها.': 'Live scores, game of the day and predictions.', 'فوتبال زنده': 'Live football',
  'نتیجه‌ی زنده در یک پیام': 'Live score in one message', 'کارت پایان بازی': 'Full-time card', 'پیش‌بینی روز': 'Prediction game',
  'کارت قبل از بازی': 'Pre-match card', 'NBA و ورزش‌های دیگر': 'NBA & other sports',
  'هشدار و گزارش هوا و خبر زلزله‌ی نزدیک.': 'Weather warnings and reports, and nearby earthquakes.', 'خبر زلزله': 'Earthquake news',
  'گزارش صبح هوا': 'Morning weather report', 'هشدار خودکار هوا': 'Automatic weather warnings', 'حالت کل‌کل': 'Banter mode', 'گزارش هوای اعضا': 'Members\' weather reports', 'نتیجه در یک پیام': 'Live score in one message', 'خلاصه‌ی هفته': 'Weekly summary', 'خلاصه‌ی روز': 'Daily summary', 'عکس پروفایل': 'Profile photo required', 'حذف پیام ورود': 'Clean join/leave', 'ورزش‌های دیگر': 'Other sports', 'هشدار هوا': 'Weather warnings', 'گزارش هوای اعضا روی نقشه': 'Members\' weather reports on the map'
}
const KEYS = Object.keys(EN).sort((a, b) => b.length - a.length)
export function enText(t) {
  let s = String(t || '')
  for (const k of KEYS) if (s.includes(k)) s = s.split(k).join(EN[k])
  return s.replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]).replace(/،/g, ',').replace(/؛/g, ';')
}
export function enPanel(v) { return { text: enText(v.text), rows: v.rows.map(r => r.map(b => Object.assign({}, b, { text: enText(b.text) }))) } }
