// /guide (owner only, private): the owner's own handbook — everything regular users never see, in plain Persian,
// one page per topic with buttons to move between them.
const P = {
  start: ['📘 راهنمای صاحب ربات', `این راهنما فقط برای خودت است؛ هیچ کاربر دیگری آن را نمی‌بیند.
هر بخش را از دکمه‌های پایین باز کن. همه‌ی دستورهای این‌جا فقط از حساب خودت و در خصوصی ربات کار می‌کنند.

خلاصه‌ی روزانه‌ات:
• صبح‌ها ساعت ۷:۴۰ کارنامه‌ی سلامت ربات خودش برایت می‌آید.
• اگر چیزی خراب شود، پیام «🩺 خودترمیمی» می‌گیری: یا خودش درستش کرده، یا دقیق می‌گوید چه شده.
• هر وقت خواستی: /parts وضعیت همه‌ی بخش‌ها، /selftest امتحان کامل همین الان.`],
  feed: ['📰 فید کانال', `ربات پست‌های تازه‌ی کانال‌های عمومی را می‌خواند، با کلمات خودش بازنویسی می‌کند و در کانال تو می‌گذارد (با امضا و هشتگ).

دستورها:
• /feed — وضعیت و همه‌ی گزینه‌ها
• /feed to @کانال — کانال مقصد
• /feed add @a @b — اضافه کردن کانال منبع (لینک پوشه‌ی t.me/addlist هم قبول است)
• /feed del @a — حذف منبع
• /feed on | off — روشن / خاموش
• /feed mode auto | review — خودکار، یا هر پست اول برای تأیید تو بیاید
• /feed rate 5 — حداکثر پست در ساعت
• /feed gap 7 — حداقل فاصله بین پست‌ها (دقیقه)
• /feed quiet 1-7 — ساعت‌های بی‌پست
• /feed top on — فقط پست‌های پربازدید
• /feed digest on | now — خلاصه‌ی «خبرهای امروز» ساعت ۲۱
• /feed week now — گزارش هفته
• /feed sign متن — امضای پایین پست‌ها
• /feed check @a — ببین چرا پستی از یک منبع نیامد

نکته‌ها:
• پستی که سهم ساعتش پر شده برایت «پیشنهادی» می‌آید؛ دکمه‌ی انتشار را بزنی، تمیز منتشر می‌شود.
• یک پست را از هر کانالی برای ربات فوروارد کنی، می‌پرسد «منتشر کنم؟».
• تبلیغ، +۱۸، کپی‌رایت و توهین به رهبری خودکار رد می‌شوند.`],
  rule: ['📜 قانون با زبان ساده', `به‌جای حفظ کردن دستورها، خواسته‌ات را عادی بنویس:
• /rule خبر خودرو و فوتبال نذار
• /rule شب‌ها از ۱ تا ۷ صبح پست نکن
• /rule ساعتی ۴ پست بس است، بینشان ۱۰ دقیقه
• /rule هر شب خلاصه‌ی خبرها را بزن
• /rule هشتگ‌ها را بردار
• /rule پست هوای روزانه را در @کانال بزن

ربات دقیق نشان می‌دهد چه چیزی عوض می‌شود و تا «✅ اعمال» را نزنی، هیچ چیز تغییر نمی‌کند.
/rule خالی = وضعیت فعلی.`],
  heal: ['🩺 سلامت و خودترمیمی', `ربات هر ۱۰ دقیقه خودش را نگاه می‌کند:
• فید ۲۰ دقیقه کار نکرده؟ دوباره راهش می‌اندازد.
• وب‌هوک تلگرام قطع شده؟ دوباره ثبتش می‌کند.
• هر ۳۰ دقیقه یک سؤال ساده از هوش مصنوعی می‌پرسد؛ اگر دو بار پشت هم غلط بگوید خبرت می‌کند.
• هر بخش زمان‌دار (پیام‌های زمان‌دار، هشدارها، رادار، باشگاه و…) را می‌پاید؛ اگر گیر کند می‌گوید کدام و چرا.

دستورها:
• /parts — تابلوی همه‌ی بخش‌ها و رتبه‌ی مدل‌های هوش مصنوعی
• /selftest — امتحان کامل همین الان (تلگرام، پایگاه داده، هوش مصنوعی، هوا، قیمت، فید…)
• /heal — آخرین کارهای خودترمیمی
• /health — خطاهای امروز، زمان‌سنج‌ها و اندازه‌ها
• /aidebug — کدام کلیدهای هوش مصنوعی گذاشته شده (فقط اسم)

ربات هیچ‌وقت کد خودش را عوض نمی‌کند؛ فقط کارهای امن از پیش تعیین‌شده را انجام می‌دهد.`],
  ai: ['🧠 هوش مصنوعی', `ربات از چند سرویس پشت سر هم استفاده می‌کند؛ اگر یکی به سقف بخورد، می‌رود سراغ بعدی.
• مدلی که بیشتر جواب درست و سریع بدهد و 👍 بیشتری بگیرد، خودکار جلوتر می‌آید (در /parts می‌بینی).
• کلید تازه: در گیت‌هاب › مخزن v2fall-updates › Settings › Secrets and variables › Actions. اسم‌ها: GEMINI_KEY، GH_MODELS_KEY، OPENROUTER_KEY، CEREBRAS_KEY، MISTRAL_KEY، ZAI_KEY، NVIDIA_KEY، HF_TOKEN، SILICONFLOW_KEY، MOONSHOT_KEY.
• مقدار کلید را هیچ‌وقت در چت نفرست.
• 👎 زیر جواب‌ها در گروه‌ها برای تو و ادمین‌های آن گروه می‌آید.
• جواب‌هایی که ادمین‌های گروه به سؤال‌ها می‌دهند، ربات یاد می‌گیرد و دفعه‌ی بعد از آن‌ها کمک می‌گیرد.`],
  wx: ['🌤 هوا و Arvan Weather', `• /weather — باز کردن Arvan Weather داخل تلگرام (در خصوصی به شکل مینی‌اپ)
• /wxpost @کانال — هر روز ساعت ۷ صبح هوای ۱۲ شهر بزرگ در آن کانال (ربات باید ادمین کانال باشد)
• /wxpost test — نمونه‌ی پست · /wxpost off — خاموش
• جواب‌های هوای ربات از ترکیب ۷ مدل Arvan Weather به‌اضافه‌ی کیفیت هوا می‌آید.
• آمار نصب Arvan Weather در صفحه‌ی آمار V2Fall (/stats در سایت) بخش جدا دارد.`],
  users: ['📣 کاربران، آمار و پیام همگانی', `• /stats — آمار کلی · /botstats — آمار ربات · /users — تعداد کاربرها
• /groups — همه‌ی گروه‌هایی که ربات در آن‌هاست، با عضو و فعالیت
• /broadcast — روی یک پیام ریپلای کن و بنویس؛ آن پیام برای همه‌ی کاربرهای ربات می‌رود (با احتیاط!)
• /web — لینک یک‌بارمصرف ورود به پنل وب
• /invitetop — بیشترین دعوت‌کننده‌ها
• /rvlist و /rvdel — نظرهای منتشرشده‌ی سایت
• /emoji — ایموجی‌های پرمیوم پیام‌های ربات · /emoji_reset برگرداندن
• /radarpic — نمونه‌ی تصویر هشدار رادار
• فایل از کانال ذخیره فوروارد کنی، همان فایلی می‌شود که /download می‌فرستد.`],
  groups: ['👥 گروه‌ها', `این‌ها را ادمین‌های هر گروه هم دارند (در گروه /help):
• /panel — پنل مدیریت (کپچا، خوش‌آمد، ضد فلود، قفل‌ها…)
• /guard on raid — جلوی هجوم ناگهانی اعضای تازه را می‌گیرد
• /panic — حالت اضطراری: ۳۰ دقیقه قفل گروه و کپچا و محافظ روشن
• تنظیمات ربات در گروه: جواب خودکار، پیام صبح، خوش‌آمد، ضد اسپم، خبر نسخه‌ی تازه، گزارش هفتگی

مخصوص تو:
• /allon در هر گروه — روشن کردن همه‌ی امکانات آن گروه
• منشن‌هایت در گروه‌ها برایت در خصوصی می‌آید، با دکمه‌ی «مشاهده‌ی پیام».`],
}
const ORDER = ['start', 'feed', 'rule', 'heal', 'ai', 'wx', 'users', 'groups']
const kb = cur => ({ inline_keyboard: [ORDER.filter(k => k !== 'start').slice(0, 4).map(k => ({ text: (k === cur ? '• ' : '') + P[k][0], callback_data: 'og:' + k })), ORDER.filter(k => k !== 'start').slice(4).map(k => ({ text: (k === cur ? '• ' : '') + P[k][0], callback_data: 'og:' + k })), ...(cur !== 'start' ? [[{ text: '🏠 شروع راهنما', callback_data: 'og:start' }]] : [])] })
const call = async (env, method, body) => { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
const page = k => `${P[k][0]}\n\n${P[k][1]}`
export const guideSend = (env, chat) => call(env, 'sendMessage', { chat_id: chat, text: page('start'), reply_markup: kb('start'), link_preview_options: { is_disabled: true } })
export async function guideCb(env, c) {
  if (!/^og:/.test(c.data || '')) return false
  if (String(c.from.id) !== String(env.TELEGRAM_ADMIN_ID || '')) { await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'فقط صاحب ربات.', show_alert: true }); return true }
  const k = c.data.slice(3); if (!P[k]) return true
  await call(env, 'editMessageText', { chat_id: c.message.chat.id, message_id: c.message.message_id, text: page(k), reply_markup: kb(k), link_preview_options: { is_disabled: true } })
  await call(env, 'answerCallbackQuery', { callback_query_id: c.id })
  return true
}
