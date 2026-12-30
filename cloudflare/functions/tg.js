// Telegram bot @v2fallbot (webhook: POST /tg). Telegram signs every call with a secret header derived
// from the bot token, so nobody else can drive the bot through this URL.
// - /start with coloured buttons and the V2Fall mini app (/app on this site)
// - /download /guide /dns /support; config links are never taken (privacy): the bot points to the app's own test
// - any other message → forwarded to the admin; the admin answers by replying to it
// - admin only: forward the channel post with the APK (what /download sends); /r R-XXXXXX shows a report;
//   send any message with premium emoji → the bot uses them instead of the plain ones (texts and buttons)

import { botText, botOpText, ISP } from '../lib/radar.js';
import { rvList, rvSave, rvClean } from '../lib/reviews.js';
import { PV, DC } from '../lib/radar2.js';
import { priceAsk, priceCard, diagnoseReport } from '../lib/groupbot.js';
import { rlOver } from '../lib/rl.js';
import { n7Word, tonight, radarSubCmd, inviteTop } from '../lib/gnext7.js';
import { fixWord, fixAdd, inviteCard } from '../lib/gnext8.js';
import { hushWord, hushDo, isHushed } from '../lib/ghush.js';
import { wizardAsk, wizardCb } from '../lib/gwizard.js';
import { RESPECTED, noLimitSet, vipLoad, vipCmd } from '../lib/groupbot.js';
import { muteWord, muteDo, isMuted, noteUse, muteCb } from '../lib/gumute.js';
import { aliasLearn, aliasCmd } from '../lib/galias.js';
import { irCity, weatherFor, pricesFor } from '../lib/groupbot.js';
import { opWord, opStatus, predWord, predNew, predGuess, predEnd, cfgWord, cfgCheck, themeWord, themeMake, mornWord, mornSet } from '../lib/gnext9.js';
import { postWithChart } from '../lib/radarchart.js';
import { groupAnswer, groupCommand, memAdd, mediaOf, autoKey, looksLikeV2Question, looksLikeQuestion, isAdmin as gIsAdmin, gset, gsetSave, settingsView, faqLearn, personNote, personGet, opButtons, dailyBrief, dailyDue, isSpam, delLater, delDue, runJob, setJobs, drawPicture, editPhoto, botCount, botStatsText, botUser, factsGet, factAdd, factsForget, factsLearn, knowGet, factShow, REMEMBER, DEEP as DEEP_Q, mdToTg, mdChunks, grpSeen, grpSet, grpGet, grpList, NAME, nameReaction, gon, fbSave, fbGet, once, groupAdmins, statAdd, statGet, weeklyText, weeklyDue, downAdd, downButtons, latest, pickGuides, faqLearn as faqTeach } from '../lib/groupbot.js';
import { KB } from '../lib/kb.js';
import { gameCmd, gameCb, GAME_CMDS, GAME_WORD, addqStart, addqText, tickKey } from '../lib/games.js';
import { ghMessage, ghJoin, ghLeft, ghCmd, ghCb, GH_CMDS, faCmd, ghGet, ghSave } from '../lib/ghelp.js';
import { helpSend, helpCb } from '../lib/helpcenter.js';
import { whois, nameSeen } from '../lib/ident.js';
import { seenIn } from '../lib/gmore.js';
import { oops, healthText, withKV } from '../lib/health.js';
import { healReport } from '../lib/gheal.js';
import { wxPostCmd } from '../lib/gwx.js';
import { modelVote } from '../lib/llm.js';
import { partsBoard, selfTest } from '../lib/gself.js';
import { ruleCmd, ruleCb } from '../lib/grule.js';
import { guideSend, guideCb } from '../lib/gguide.js';
import { weekReport, weekCb } from '../lib/gweek.js';
import { earsHear, earsCb, earsCmd } from '../lib/gears.js';
import { backupSend, restoreFrom, meText } from '../lib/gstrong.js';
import { footWord, footAnswer, goalsCmd } from '../lib/gfoot.js';
import { wxRadarWord, wxRadarAnswer } from '../lib/gwxradar.js';
import { roadWord, roadPoints, roadText } from '../lib/groad.js';
import { schoolWord, schoolText } from '../lib/gschool.js';
import { n10Word, n10Cmd, scamScan } from '../lib/gnext10.js';
import { v2mapCmd } from '../lib/gv2map.js';
import { fixStart, fixCb, hopVia, fixMenu, fixDeskCb, isFixReply, shotText } from '../lib/gfix.js';
import { toolCmd, toolCb, TOOL_CMDS, TOOL_WORD } from '../lib/gtools.js';
import { inlineGames, inlineGameCb } from '../lib/ginline.js';
import { clubCmd, clubCb, clubMsg, clubMember, CLUB_CMDS } from '../lib/gclub.js';
import { partyCmd, partyCb, partyWord, PARTY_CMDS, wordleStart, wordleGuess, ALERT_Q } from '../lib/gparty.js';
import { extraMsg, extraJoin, extraCmd, extraCb, EXTRA_CMDS } from '../lib/gextra.js';
import { funMsg, funNatural, funCmd, funCb, FUN_CMDS } from '../lib/gfun.js';
import { moreCmd, moreCb, MORE_CMDS, inlineMore, whisperCb, business } from '../lib/gmore.js';
import { feedCmd, feedCb, feedForward } from '../lib/feed.js';
import { modCmd, modCb, modJoin, modMsg, faMod, isStaff, MOD_CMDS } from '../lib/gmod.js';
import { anonLink, anonPrivate, anonCb, ANON_WORD } from '../lib/ganon.js';
import { statsCmd, statsWord, STATS_CMDS } from '../lib/gstats.js';
import { playCmd, playCb, playMsg, playWord, PLAY_CMDS } from '../lib/gplay.js';
import { aiHelp, aiWord } from '../lib/gai.js';
import { whoWord, whoMe, whoSite, watchWord, watchAdd } from '../lib/gwho.js';
import { lifeCmd, lifeCb, lifeWord, LIFE_CMDS } from '../lib/glife.js';
import { linkWord, linkHelp } from '../lib/glink.js';
import { createCmd, createWord } from '../lib/gcreate.js';
import { n5Cmd, n5Word, N5_CMDS } from '../lib/gnext5.js';
import { n4Cmd, n4Cb, n4Msg, n4Word, n4Join, N4_CMDS } from '../lib/gnext4.js';
import { n3Cmd, n3Cb, n3Msg, n3Private, n3Word, N3_CMDS } from '../lib/gnext3.js';
import { n2Cmd, n2Cb, n2Msg, n2Word, N2_CMDS } from '../lib/gnext2.js';
import { bizCmd, bizCb, bizExamCb, bizMsg, bizPrivate, bizWord, BIZ_CMDS } from '../lib/gbiz.js';
import { alertCmd, alertCb, alertWord, alertPrivate, ALERT_CMDS } from '../lib/galert.js';
import { nextCmd, nextCb, nextMsg, nextWord, NEXT_CMDS } from '../lib/gnext.js';
import { workCmd, workCb, workWord, WORK_CMDS } from '../lib/gwork.js';
import { plusCmd, plusCb, plusMsg, plusWord, PLUS_CMDS } from '../lib/gplus.js';
import { dailyCmd, dailyCb, dailyWord, DAILY_CMDS } from '../lib/gdaily.js';
import { quickCmd, quickCb, quickMsg, quickWord, QUICK_CMDS } from '../lib/gquick.js';
import { commCmd, commCb, commMsg, commPrivate, commWord, COMM_CMDS } from '../lib/gcomm.js';
import { smartCmd, smartWord, smartJoin, SMART_CMDS } from '../lib/gsmart.js';
import { teamCmd, teamJoin, teamMsg, TEAM_CMDS, TOPICS_WORD } from '../lib/gteam.js';
import { proPre, proPost, proJoin, proLeft, proCmd, proCb, proPrivate, joinRequest, PRO_CMDS } from '../lib/gpro.js';

const SITE = 'https://v2fall.com', APP = 'https://dl.v2fall.com/app/';
// which build a file is, from its name (as the release names them)
function kindOf(fn) {
  fn = String(fn || '');
  if (!/^v2fall[-_]/i.test(fn)) return '';
  if (/-android6\.apk$/i.test(fn)) return 'a6'; if (/-arm64\.apk$/i.test(fn)) return 'arm64'; if (/-armv7\.apk$/i.test(fn)) return 'armv7'; if (/^V2Fall-[\d.]+\.apk$/i.test(fn)) return 'apk';
  if (/\.exe$/i.test(fn)) return 'win'; if (/Apple-Silicon\.dmg$/i.test(fn)) return 'macarm'; if (/Intel\.dmg$/i.test(fn)) return 'macintel';
  if (/\.deb$/i.test(fn)) return 'deb'; if (/\.tar\.gz$/i.test(fn)) return 'tar'; return '';
}
const KIND_FA = { a6: 'اندروید ۶ به بالا', apk: 'اندروید (همه)', arm64: 'اندروید arm64', armv7: 'اندروید armv7', win: 'ویندوز', macarm: 'مک M', macintel: 'مک اینتل', deb: 'لینوکس deb', tar: 'لینوکس tar.gz' };
async function storeFile(kv, kind, ref) { await kv.put('tg:f:' + kind, JSON.stringify(ref)); if (kind === 'apk') await kv.put('tg:apk', JSON.stringify(ref)); }
const enc = new TextEncoder();
export async function secretOf(token) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('v2fall-tg:' + token)));
  return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
}

// buttons: [emoji, text, action, style]; action = callback name, 'url:…' or 'app:…' (mini app)
const MENU = [
  [['🚀', 'باز کردن V2Fall در تلگرام', 'app:', 'success']],
  [['📖', 'راهنمای ربات و همه‌ی قابلیت‌ها', 'hp:home', 'success']],
  [['🎮', 'بازی‌ها و کویز', 'hp:games', 'primary'], ['🛡', 'مدیریت گروه', 'hp:mod', 'primary']],
  [['➕', 'افزودن ربات به گروه', 'url:https://t.me/v2fallbot?startgroup=true', 'primary']],
  [['📥', 'دریافت آخرین نسخه', 'download', 'primary']],
  [['📡', 'رادار فیلترینگ', 'radar', 'success']],
  [['🌍', 'Ashflake', 'ashflake', 'success']],
  [['🧰', 'ابزارهای تازه', 'tools', 'primary'], ['🎨', 'ظاهر برنامه', 'look', 'primary']],
  [['📚', 'آموزش‌ها', 'guide', 'primary'], ['🌐', 'حالت فقط DNS', 'dns', 'primary']],
  [['💬', 'نظر کاربرها', 'rv', 'primary'], ['⭐', 'حمایت از V2Fall', 'donate', 'primary']],
  [['🐞', 'پشتیبانی', 'support', 'danger']],
  [['🌍', 'سایت V2Fall', 'url:' + SITE], ['📢', 'کانال', 'url:https://t.me/v2fall']],
  [['🌐', 'English', 'lang']],
];
const BACK = [[['🏠', 'منوی اصلی', 'start']]];
const GUIDE_KB = [
  [['⚡', 'شروع سریع', 'url:' + SITE + '/guide/start'], ['☁️', 'وارپ رایگان', 'url:' + SITE + '/guide/warp']],
  [['🌍', 'Ashflake', 'url:' + SITE + '/guide/ashflake']],
  [['🛟', 'وصل ماندن در قطعی', 'url:' + SITE + '/guide/outage'], ['🧹', 'IP تمیز', 'url:' + SITE + '/guide/clean-ip']],
  [['🔑', 'پشتیبان با کد', 'url:' + SITE + '/guide/backup'], ['📊', 'سهمیهٔ مصرف', 'url:' + SITE + '/guide/quota']],
  [['🎮', 'کنسول بازی', 'url:' + SITE + '/guide/console'], ['🎬', 'ویدیوها', 'url:https://youtube.com/@v2fall']],
  [['🏠', 'منوی اصلی', 'start']],
];

const T = {
  donate: '⭐ حمایت از V2Fall\n\nV2Fall رایگان است و رایگان می‌ماند. اگر دوست داری کمک کنی سرورها و توسعه ادامه پیدا کند، با «ستارهٔ تلگرام» حمایت کن — بدون کارت بانکی، مستقیم از خود تلگرام.\n\nمقدار را انتخاب کن 👇',
  thanks: '💙 ممنون از حمایتت! این کمک مستقیم صرف سرورها و توسعهٔ V2Fall می‌شود.',
  start: '👋 سلام! من ربات V2Fall هستم.\n\n🛡 V2Fall فیلترشکن رایگان و سریع برای اندروید، ویندوز، مک و لینوکس است.\n\n🚀 «باز کردن V2Fall در تلگرام» همه‌چیز را یک‌جا دارد: دانلود، آموزش‌ها و پشتیبانی.\n🔒 ربات هیچ لینک یا کانفیگی از شما نمی‌گیرد.\n\n🤖 هر سؤالی داری همین‌جا بنویس: درباره‌ی V2Fall، سرور و تانل، درس، کد، ترجمه یا هر چیز دیگر. عکس، فایل (PDF، Word، کد)، لاگ و پیام صوتی را هم می‌فهمم. پشتیبانی انسانی: دکمه‌ی 🐞 پشتیبانی.',
  guide: '📚 آموزش‌های V2Fall\n\nیکی را انتخاب کن 👇',
  dns: '🌐 حالت «فقط DNS» (نسخهٔ 18.9.17 به بعد)\n\n✅ بدون سرور و بدون مصرف حجم، DNS کل دستگاه عوض می‌شود: شکن، الکترو، ۴۰۳، بگذر، رادار گیم یا DNS دلخواه خودت.\n\n🔒 DoH و DoT هم پشتیبانی می‌شود، پس آدرس اختصاصی DNS پولی را هم می‌توانی بدهی.\n\n💡 برای سایت‌ها و بازی‌هایی خوب است که ایران را تحریم کرده‌اند؛ برای فیلترینگ، کانفیگ لازم است.',
  ashflake: '🌍 Ashflake (نسخهٔ 18.9.28 به بعد)\n\nایرانی‌های خارج از کشور با V2Fall پل می‌شوند برای کاربران داخل ایران؛ مثل دانه‌های خاکستر که با باد همه‌جا پخش می‌شوند و بستن همه‌شان ناممکن است.\n\n✈️ خارج از ایرانی؟\nابزارها ← Ashflake ← روشن\n🔒 محتوا رمزگذاری‌شده است (WebRTC)؛ فقط IP دو طرف، مثل تماس تصویری، برای اتصال دیده می‌شود\n🛡 ایمیل و اسپم، تورنت و شبکهٔ خانگی‌ات همیشه بسته است\n⚙️ سقف ۲، ۵ یا ۱۰ کاربر و سرعت ۱، ۲ یا ۵ مگابیت؛ روی گوشی فقط وای‌فای و موقع شارژ\n🔒 فقط برای خانواده؟ «فقط با کد خصوصی» را بزن و لینک یا کد را برایشان بفرست\n\n🇮🇷 داخل ایرانی؟\nافزودن ← Ashflake ← افزودن سرور، بعد وصل شو. بدون کانفیگ، از طریق داوطلب‌ها؛ اگر یکی قطع شد خودکار سراغ نفر بعدی می‌رود. کد خصوصی داری؟ همان را در «+» بچسبان.\n\n🙏 این را برای دوستان و خانوادهٔ خارج از ایرانت بفرست.',
  tools: '🧰 ابزارهای تازه (نسخهٔ 18.9.85)\n\n🛰 سرور CDN من: با توکن کلادفلر خودت، یک سرور رایگان روی حساب خودت ساخته می‌شود (افزودن ← سرور CDN من).\n\n🔁 رله: اگر لینک اشتراک، به‌روزرسانی، ساخت WARP یا کد پشتیبان روی اینترنتت باز نشود، از همان سرور CDN خودت گرفته می‌شود. تنظیمات ← اشتراک‌ها ← «رله‌های من» با تست قدم‌به‌قدم.\n\n🧭 خط مسیر زیر دکمهٔ اتصال: ببین ترافیکت از کجا رد می‌شود (شما ← CDN ← سرور، با Fragment و ECH).\n\n📅 کارت «امروز»: زمان وصل، مصرف، تعداد قطع شدن و سرور اصلی امروز.\n\n⭐ سرورهای ستاره‌دار در انتخاب خودکار و جایگزینی اولویت دارند.\n\n🛡 نشت‌سنج، 🎮 حالت بازی و ✈️ پروکسی تلگرام هم در ابزارها هستند.',
  look: '🎨 ظاهر برنامه\n\n🕖 تم «ساعت»: روز روشن، شب تیره\n📂 تنظیمات ظاهر به‌صورت بخش‌های تاشو، هر بخش با انتخاب فعلی‌اش\n🪞 تم شیشه‌ای و ۱۰ ترکیب رنگ\n🔘 ۷ شکل برای دکمهٔ اتصال؛ در حالت وصل آرام نفس می‌کشد و در خطا قرمز می‌شود\n🧘 حالت ساده: فقط چیزهای لازم\n🌐 فارسی، انگلیسی، روسی، چینی، عربی و ترکی',
  support: '🐞 پشتیبانی\n\n⚡ سریع‌ترین راه: در برنامه برو به ابزارها ← «گزارش مشکل». لاگ بدون آدرس سرور و لینک‌هایت مستقیم برای ما می‌آید.\n\n✍️ یا همین‌جا مشکلت را بنویس؛ پیامت به پشتیبانی می‌رسد و جوابت همین‌جا می‌آید.',
};

// English: every fixed Persian string → English (texts and button labels); users whose Telegram is not
// Persian get English, and "🌐 English / فارسی" switches it
const DONATE_KB = [[['⭐', '50', 'don:50'], ['⭐', '100', 'don:100']], [['⭐', '250', 'don:250'], ['⭐', '500', 'don:500']], [['✏️', 'مقدار دلخواه', 'don:ask']]];
const EN = {
  'نظر کاربرها': 'User reviews', 'نظر بده': 'Write a review', 'همه در سایت': 'All on the website', 'انصراف': 'Cancel',
  'باز کردن V2Fall در تلگرام': 'Open V2Fall in Telegram', 'دریافت آخرین نسخه': 'Get the latest version', 'تست کانفیگ': 'Test a config', 'آموزش‌ها': 'Guides',
  'حالت فقط DNS': 'DNS-only mode', 'حمایت از V2Fall': 'Support V2Fall',  'پشتیبانی': 'Support', 'سایت V2Fall': 'V2Fall website', 'کانال': 'Channel', 'منوی اصلی': 'Main menu', 'English': 'فارسی',
  'ابزارهای تازه': 'New tools', 'ظاهر برنامه': 'Look', 'اندروید ۶ به بالا': 'Android 6+', 'شروع سریع': 'Quick start', 'وارپ رایگان': 'Free WARP', 'وصل ماندن در قطعی': 'Stay online in shutdowns', 'IP تمیز': 'Clean IP', 'پشتیبان با کد': 'Backup code',
  'سهمیهٔ مصرف': 'Data quota', 'کنسول بازی': 'Game consoles', 'ویدیوها': 'Videos', 'فرم پشتیبانی': 'Support form', 'مقدار دلخواه': 'Custom amount', 'رادار فیلترینگ': 'Filter Radar', 'رادار کامل در سایت': 'Full radar on the website', 'رادار کامل داخل تلگرام': 'Full radar inside Telegram', 'تازه کردن': 'Refresh', 'جزئیات یک اپراتور': 'One operator in detail', 'اپراتور دیگر': 'Another operator', 'دانلود از سایت': 'Download from the website', 'تست یکی دیگر': 'Test another one', 'ویندوز': 'Windows', 'مک M': 'Mac (M chip)', 'مک اینتل': 'Mac (Intel)', 'لینوکس deb': 'Linux deb', 'لینوکس tar.gz': 'Linux tar.gz',
  donate: '⭐ Support V2Fall\n\nV2Fall is free and stays free. If you would like to help keep the servers and development going, support it with Telegram Stars — no bank card, straight from Telegram.\n\nPick an amount 👇',
  thanks: '💙 Thank you for your support! It goes straight into V2Fall\'s servers and development.',
  start: '👋 Hi! I am the V2Fall bot.\n\n🛡 V2Fall is a free, fast VPN app for Android, Windows, macOS and Linux.\n\n🚀 "Open V2Fall in Telegram" has everything in one place: downloads, guides and support.\n🔒 The bot never asks for or keeps your links or configs.\n\n🤖 Ask me anything right here: V2Fall, servers and tunnels, studies, code, translation or anything else — in any language. I understand photos, files (PDF, Word, code), logs and voice notes too. A human: the 🐞 Support button.',
  guide: '📚 V2Fall guides\n\nPick one 👇',
  dns: '🌐 DNS-only mode (version 18.9.17 and later)\n\n✅ No server and no data use: switches the DNS of the whole device — Shecan, Electro, 403, Begzar, Radar Game or your own.\n\n🔒 DoH and DoT are supported too, so paid DNS addresses work.\n\n💡 Good for sites and games that block Iran; for censorship you need a config.',
  ashflake: '🌍 Ashflake (version 18.9.28 and later)\n\nIranians abroad become bridges for users inside Iran with V2Fall — like flakes of ash carried everywhere by the wind, far too many to block.\n\n✈️ Outside Iran?\nTools → Ashflake → On\n🔒 Encrypted (WebRTC): nobody sees the content; as in any video call, only the two IP addresses are seen\n🛡 Mail and spam, torrents and your home network are always blocked\n⚙️ 2, 5 or 10 users and 1, 2 or 5 Mbit; on phones Wi-Fi only and only while charging\n🔒 Only for family? Choose "Only with my private code" and send them the link or code\n\n🇮🇷 In Iran?\nAdd → Ashflake → Add the server, then connect. No config needed; if a volunteer leaves, the next one takes over. Got a private code? Paste it with +.\n\n🙏 Share this with your friends and family outside Iran.',
  tools: '🧰 New tools (version 18.9.85)\n\n🛰 My CDN server: with your own Cloudflare token, a free server is built on your own account (Add → My CDN server).\n\n🔁 Relay: when a subscription link, the update check, WARP sign-up or a backup code does not open on your network, it is fetched through that same CDN server of yours. Settings → Subscriptions → "My relays", with a step-by-step test.\n\n🧭 Route line under the connect button: see the way your traffic goes (You → CDN → server, with Fragment and ECH).\n\n📅 "Today" card: time connected, data used, drops and today\'s main server.\n\n⭐ Starred servers come first in auto mode and failover.\n\n🛡 Leak test, 🎮 game mode and ✈️ Telegram proxies are in Tools too.',
  look: '🎨 Look\n\n🕖 "By time" theme: light by day, dark at night\n📂 Appearance settings as folding sections, each showing what is chosen\n🪞 Glass theme and 10 colour palettes\n🔘 7 connect-button shapes; it breathes while connected and turns red on an error\n🧘 Simple mode: only what you need\n🌐 Persian, English, Russian, Chinese, Arabic and Turkish',
  support: '🐞 Support\n\n⚡ Fastest: in the app open Tools → "Report a problem". The log, without your server addresses or links, comes straight to us.\n\n✍️ Or write your problem here; it reaches support and the answer comes back here.',
  '✉️ پیامت به پشتیبانی رسید؛ جواب همین‌جا می‌آید.': '✉️ Your message reached support; the answer will come here.',
};
const isEn = l => l === 'en';
const tr = (s, l) => isEn(l) ? (EN[s] || s) : s;

// premium emoji: the admin sends them once, the bot stores { '📥': custom_emoji_id, … }
let EMO = null;
async function emo(kv) { if (EMO) return EMO; try { EMO = JSON.parse(await kv.get('tg:emoji') || '{}'); } catch (e) { EMO = {}; } return EMO; }
const u16 = s => { let n = 0; for (const ch of s) n += ch.length; return n; };
// text → { text, entities } with every known emoji turned into its premium version
function deco(text, map) {
  const ents = []; let off = 0;
  for (const seg of new Intl.Segmenter('fa', { granularity: 'grapheme' }).segment(text)) {
    const g = seg.segment, id = map[g] || map[g.replace(/️/g, '')];
    if (id) ents.push({ type: 'custom_emoji', offset: off, length: g.length, custom_emoji_id: id });
    off += g.length;
  }
  return ents;
}
function kb(rows, map) {
  return { inline_keyboard: rows.map(r => r.map(([e, t, a, st]) => {
    const id = map[e] || map[e.replace(/️/g, '')];
    const b = { text: id ? t : e + ' ' + t };
    if (id) b.icon_custom_emoji_id = id;
    if (st) b.style = st;
    if (a.startsWith('url:')) b.url = a.slice(4); else if (a.startsWith('web:')) b.web_app = { url: a.slice(4) }; else if (a.startsWith('app:')) b.web_app = { url: APP + a.slice(4) }; else b.callback_data = a;
    return b;
  })) };
}

// is this person a member of the public channel? (the bot is an admin there); null when Telegram cannot say
async function isMember(env, id) {
  const r = await tg(env, 'getChatMember', { chat_id: '@v2fall', user_id: id });
  if (!r || !r.ok) return true; // never lock people out because the check itself failed
  const st = r.result && r.result.status;
  return st === 'member' || st === 'administrator' || st === 'creator' || (st === 'restricted' && r.result.is_member);
}
// where one-time login links must point: the machine that stored the key (on our own server updates reach the code
// under the old address, so the request's own origin is not enough)
const selfOrigin = request => (globalThis.process && process.env && process.env.BOT_ROOT) ? 'https://' + (process.env.BOT_PUBLIC || 'bot.v2fall.com') : new URL(request.url).origin
async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try { return await r.json(); } catch (e) { return {}; }
}
async function invoice(env, chat, n, lang) {
  const en = isEn(lang);
  return tg(env, 'sendInvoice', { chat_id: chat, title: en ? 'Support V2Fall' : 'حمایت از V2Fall', description: en ? 'Thank you for helping keep V2Fall free.' : 'ممنون که کمک می‌کنی V2Fall رایگان بماند.',
    payload: 'donate-' + n, currency: 'XTR', prices: [{ label: en ? 'Support' : 'حمایت', amount: n }] });
}
async function say(env, chat, text, rows, lang) {
  const map = await emo(env.CODES);
  if (isEn(lang)) { text = EN[text] || text; if (rows) rows = rows.map(r => r.map(([e, t, a, st]) => [e, EN[t] || t, a.startsWith('app:') ? 'app:?lang=en' + a.slice(4) : a, st])); }
  const body = { chat_id: chat, text, entities: deco(text, map), link_preview_options: { is_disabled: true } };
  if (rows) body.reply_markup = kb(rows, map);
  let r = await tg(env, 'sendMessage', body);
  if (!r.ok) { // premium emoji or button styles not allowed → plain message
    delete body.entities; if (rows) body.reply_markup = kb(rows.map(x => x.map(([e, t, a]) => [e, t, a])), {});
    r = await tg(env, 'sendMessage', body);
  }
  return r;
}

// an answer (Markdown from the assistant) into any chat: code blocks with Telegram's copy button, premium emoji
// outside code, split into several messages when long; buttons on the last one
async function sendAnswer(env, chatId, t, o = {}) {
  if (!t) return null
  let text = typeof t === 'object' ? t.text : t; const rows = o.rows || (typeof t === 'object' ? t.rows : null)
  // 28 Dec: a model sometimes leaves page tags in its answer («<div />» at the end); they never reach the chat
  text = String(text || '').replace(/<\/?(?:div|span|p|section|article|br|font|center|html|body|hr)\b[^>]*\/?>/gi, '').replace(/[ \t]+$/gm, '').trim()
  const md = typeof t === 'object' && t.md, map = await emo(env.CODES)
  const pieces = md ? mdChunks(text) : [String(text).slice(0, 3900)]
  let r = null
  for (let i = 0; i < pieces.length; i++) {
    const lastP = i === pieces.length - 1
    const f = md ? mdToTg(pieces[i]) : { text: pieces[i], entities: [] }
    const code = f.entities.filter(e => e.type === 'pre' || e.type === 'code')
    const emj = deco(f.text, map).filter(e => !code.some(c => e.offset < c.offset + c.length && e.offset + e.length > c.offset))
    const body = Object.assign({ chat_id: chatId, text: f.text, entities: [...f.entities, ...emj].sort((a, b) => a.offset - b.offset), link_preview_options: { is_disabled: true } },
      o.thread ? { message_thread_id: o.thread } : {}, o.replyTo ? { reply_to_message_id: o.replyTo, allow_sending_without_reply: true } : {}, o.extra || {})
    if (lastP && rows && rows.length) body.reply_markup = kb(rows, map)
    r = await tg(env, 'sendMessage', body)
    if (r && !r.ok) { body.entities = f.entities; if (lastP && rows && rows.length) body.reply_markup = kb(rows, {}); r = await tg(env, 'sendMessage', body) } // premium emoji not allowed here
    if (r && !r.ok) { delete body.entities; r = await tg(env, 'sendMessage', body) } // anything else: plain
    if (r && r.ok) await botCount(env, ['msg'])
  }
  return r
}

// ---- the job chain: an answer that needs more than the ~30 s a webhook's background work gets (a self-check,
// whole web pages, a picture to draw) is passed to /tg/job, which runs in a fresh invocation and can pass it on again
setJobs(true)
const JOB_HOSTS = ['https://multiap-files.pages.dev']
export async function handoff(env, origin, p) {
  const sec = await secretOf(env.TELEGRAM_BOT_TOKEN)
  for (const h of [origin, ...JOB_HOSTS].filter(Boolean)) {
    try {
      const r = await fetch(h + '/tg/job', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Job': sec }, body: JSON.stringify(p), signal: AbortSignal.timeout(5000) })
      if (r.ok && (await r.text()) === 'queued') return true
      await jobLog(env, 'handoff ' + h + ' ' + r.status)
    } catch (e) { await jobLog(env, 'handoff ' + h + ' ' + e.message) }
  }
  return false
}
async function jobLog(env, msg) { try { await env.CODES.put('dbg:job', JSON.stringify({ at: new Date().toISOString(), msg: String(msg).slice(0, 300) }), { expirationTtl: 7 * 86400 }) } catch (e) {} }
// the second pass: the answer already sent is checked (a real calculator for the numbers) and, when the check
// changed it, the message is corrected in place (or a corrected copy is sent when it was long)
export async function jobHop(env, origin, p) {
  try {
    const c = p.check, job = { sys: c.sys, msgs: [{ role: 'system', content: c.sys }, ...c.msgs], draft: c.draft, math: c.math, maxTokens: c.maxTokens, rows: p.rows || [], q: '', fallback: c.draft }
    const a = await runJob(env, job, Date.now(), 'verify')
    const norm = t => String(t || '').replace(/\s+/g, ' ').trim()
    if (!a || !a.text || norm(a.text) === norm(c.draft)) return
    // how different is it? only a real correction is shown (numbers or code changed, or a lot of the text)
    const nums = t => (norm(t).match(/-?\d+(\.\d+)?/g) || []).join(',')
    const words = t => new Set(norm(t).toLowerCase().split(' '))
    const wa = words(a.text), wb = words(c.draft), same = [...wa].filter(w => wb.has(w)).length / Math.max(1, Math.max(wa.size, wb.size))
    if (nums(a.text) === nums(c.draft) && same > 0.8) return
    const pieces = mdChunks(a.text)
    if (pieces.length === 1 && p.d.msg) {
      const f = mdToTg('✏️ ' + pieces[0])
      const r = await tg(env, 'editMessageText', { chat_id: p.d.chat, message_id: p.d.msg, text: f.text, entities: f.entities, link_preview_options: { is_disabled: true }, reply_markup: p.rows && p.rows.length ? kb(p.rows, {}) : undefined })
      if (r && r.ok) return botCount(env, ['fixed'])
    }
    await sendAnswer(env, p.d.chat, { text: '✏️ بعد از بررسی دوباره، جواب دقیق‌تر:\n\n' + a.text, md: true }, { replyTo: p.d.msg || p.d.replyTo, thread: p.d.thread })
    await botCount(env, ['fixed'])
  } catch (e) { await jobLog(env, 'hop ' + e.message) }
}
// an answer into its chat: a drawn picture when one was asked for, otherwise the text (with copy buttons); in a
// group the answer is remembered and its 👍/👎 kept, in private a «talk to a human» button is added
export async function deliver(env, d, a) {
  if (!a) return null
  const rows = [...((typeof a === 'object' && a.rows) || [])]
  if (d.human) rows.push([['🧑‍💻', d.en ? 'Talk to a human' : 'پشتیبانی انسانی', 'hs:' + d.human]])
  let r = null
  const sendPhoto = async (pic, caption) => {
    const f = new FormData()
    f.append('chat_id', String(d.chat)); if (d.thread) f.append('message_thread_id', String(d.thread))
    if (d.replyTo) { f.append('reply_to_message_id', String(d.replyTo)); f.append('allow_sending_without_reply', 'true') }
    if (caption) f.append('caption', caption.slice(0, 1000))
    f.append('photo', new Blob([pic], { type: pic[0] === 0x89 ? 'image/png' : 'image/jpeg' }), pic[0] === 0x89 ? 'v2fall.png' : 'v2fall.jpg')
    if (rows.length) f.append('reply_markup', JSON.stringify(kb(rows, {})))
    return (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendPhoto`, { method: 'POST', body: f })).json().catch(() => null)
  }
  if (typeof a === 'object' && a.edit) { // photo editing
    await tg(env, 'sendChatAction', { chat_id: d.chat, action: 'upload_photo', message_thread_id: d.thread || undefined })
    const e = await editPhoto(env, a.edit.id, a.edit.how, a.edit.small).catch(() => null)
    const fa = /[\u0600-\u06ff]/.test(a.edit.how || 'ا')
    if (e && e.image) { r = await sendPhoto(e.image, fa ? '✨ اینم ادیتش!' : '✨ Here you go!'); if (r && r.ok) { await botCount(env, ['edit', 'msg']); return r } }
    return sendAnswer(env, d.chat, e && e.refused ? (fa ? '🙅 این یکی را ادیت نمی‌کنم؛ یه ادیت دیگه بگو.' : '🙅 I won\'t do that edit; try another one.') : e && e.quota ? (fa ? '😅 سهمیه‌ی رایگان ادیت عکس امروز تمام شد؛ بعد از ساعت ۳:۳۰ بامداد دوباره بفرست تا ادیتش کنم.' : '😅 Today\'s free photo-edit quota is used up; send it again after 00:00 UTC.') : (fa ? '😕 الان نتوانستم ادیتش کنم؛ چند دقیقه دیگه دوباره بفرست.' : '😕 I could not edit it right now; try again in a few minutes.'), { replyTo: d.replyTo, thread: d.thread })
  }
  if (typeof a === 'object' && a.img) {
    await tg(env, 'sendChatAction', { chat_id: d.chat, action: 'upload_photo', message_thread_id: d.thread || undefined })
    const pic = await drawPicture(env, a.img).catch(() => null)
    if (pic) {
      r = await sendPhoto(pic, String(a.text || '').replace(/```[\s\S]*?```/g, '').replace(/\*\*|`/g, ''))
      if (r && r.ok) await botCount(env, ['draw', 'msg'])
    }
  }
  if (typeof a === 'object' && a.chart && !r) { // a price chart (QuickChart PNG) with the answer as its caption
    const pr = await fetch(a.chart, { signal: AbortSignal.timeout(8000) }).catch(() => null)
    const pic = pr && pr.ok ? new Uint8Array(await pr.arrayBuffer()) : null
    const cap = String(a.text || '').replace(/```[\s\S]*?```/g, '').replace(/\*\*|`/g, '')
    if (pic && pic.length > 1000 && cap.length <= 1000) r = await sendPhoto(pic, cap)
    else if (pic && pic.length > 1000) await sendPhoto(pic, '')
  }
  if (!r || !r.ok) r = await sendAnswer(env, d.chat, a, { rows, replyTo: d.replyTo, thread: d.thread })
  if (+d.chat < 0) await memAdd(d.chat, '', String(typeof a === 'object' ? a.text : a).replace(/```[\s\S]*?```/g, '[code]'), true, env, 0, d.toName || '')
  if (r && r.ok && +d.chat < 0 && typeof a === 'object' && a.q) await fbSave(env, d.chat, r.result.message_id, { q: a.q, a: String(a.text).slice(0, 2000), qm: d.replyTo, by: a.by || '' })
  if (r && r.ok && typeof a === 'object' && a.check && d.origin) await handoff(env, d.origin, { check: a.check, rows, d: { chat: d.chat, msg: mdChunks(a.text).length === 1 ? r.result.message_id : 0, replyTo: d.replyTo, thread: d.thread } })
  return r
}

async function download(env, chat, lang) {
  const kv = env.CODES; let m = null;
  try { m = await (await fetch('https://dl.v2fall.com/latest.json', { cf: { cacheTtl: 300 } })).json(); } catch (e) {}
  const v = m && m.version ? m.version : '';
  const f = await kv.get('tg:apk');
  if (f) { const j = JSON.parse(f); await tg(env, 'copyMessage', { chat_id: chat, from_chat_id: j.chat, message_id: j.id }); }
  const have = {}; for (const k of ['apk', 'arm64', 'armv7', 'a6', 'win', 'macarm', 'macintel', 'deb', 'tar']) have[k] = !!(await kv.get('tg:f:' + k));
  const en = isEn(lang), nt = m && (en ? m.notes_en || m.notes : m.notes);
  const notes = nt ? (en ? '\n\n✨ What is new:\n' : '\n\n✨ تازه‌ها:\n') + String(nt).split('\n').slice(0, 5).join('\n') : '';
  await say(env, chat, `📥 V2Fall ${v}` + (en ? (f ? '\n📱 Install the Android file above.' : '') + '\n\n💻 Every version (Android, Windows, macOS, Linux) on the website and in the mini app.\n📢 If the website does not open: the @v2fall channel'
    : (f ? '\n📱 فایل اندروید بالا را نصب کن.' : '') + '\n\n💻 همهٔ نسخه‌ها (اندروید، ویندوز، مک، لینوکس) در سایت و مینی‌اپ.\n📢 اگر سایت باز نشد: کانال @v2fall') + notes,
    [...[[['📱', 'اندروید (همه، نسخهٔ کامل)', 'f:apk']], [['📱', 'arm64', 'f:arm64'], ['📱', 'armv7', 'f:armv7']], [['📱', 'اندروید ۶ به بالا', 'f:a6']], [['🪟', 'ویندوز', 'f:win', 'primary']], [['🍎', 'مک M', 'f:macarm'], ['🍎', 'مک اینتل', 'f:macintel']], [['🐧', 'لینوکس deb', 'f:deb'], ['🐧', 'لینوکس tar.gz', 'f:tar']]]
      .map(r => r.filter(b => have[b[2].slice(2)])).filter(r => r.length),
     [['🚀', 'باز کردن V2Fall در تلگرام', 'app:#download', 'success']], ...BACK], lang);
}

async function radar(env, chat, lang) {
  const en = isEn(lang);
  const text = env.STATS ? await botText(env.STATS, en) : (en ? '📡 Filter Radar is not available right now.' : '📡 رادار فیلترینگ الان در دسترس نیست.');
  const mine = +(await env.CODES.get('tgal:' + chat) || 0);
  await say(env, chat, text, [[['📡', 'رادار کامل داخل تلگرام', 'web:' + SITE + (en ? '/en/radar' : '/radar'), 'primary']], [mine ? ['📶', ((ISP[mine] || [])[en ? 1 : 0] || 'AS' + mine), 'rd:' + mine] : ['📶', 'جزئیات یک اپراتور', 'rd'], ['🔄', 'تازه کردن', 'radar']], [['🔔', 'هشدار اختلال اپراتور من', 'al']], ...BACK], lang);
}
// one operator in detail: pick it, then what works now, slowness, cover sites, ports, CDN vs direct
async function radarOp(env, chat, a, lang) {
  const en = isEn(lang), nm = x => (ISP[x] || [])[en ? 1 : 0] || 'AS' + x;
  if (!a) {
    const rows = []; for (let i = 0; i < AL_OPS.length; i += 2) rows.push(AL_OPS.slice(i, i + 2).map(x => ['📶', nm(x), 'rd:' + x]));
    await say(env, chat, en ? '📶 Which operator?' : '📶 کدام اپراتور؟', [...rows, [['📡', 'رادار', 'radar']], ...BACK], lang); return;
  }
  const text = env.STATS ? await botOpText(env.STATS, a, en) : (en ? '📡 Filter Radar is not available right now.' : '📡 رادار فیلترینگ الان در دسترس نیست.');
  // 28 Dec: the day as a picture first (24 hourly bars), on the bot's own server where pictures can be drawn
  if (env.STATS && !en) try { const { hourly } = await import('../lib/radar.js'), { radarSvg, sendTablePhoto } = await import('../lib/gtable.js'), H = await hourly(env.STATS, +a)
    if (H.reduce((s, b) => s + b.n, 0) >= 10) await sendTablePhoto(env, chat, `📡 رادار ${nm(a)} — ۲۴ ساعت گذشته`, radarSvg('رادار ' + nm(a), 'ساعت به ساعت در شبانه‌روز گذشته (وقت تهران)', H)) } catch (e) {}
  await say(env, chat, text, [[['🔄', 'تازه کردن', 'rd:' + a], ['📶', 'اپراتور دیگر', 'rd']], [['📡', 'رادار', 'radar']], ...BACK], lang);
}
// «هشدار اختلال اپراتور من»: the user picks an operator; when the radar sees a drop (or the recovery) on it, the bot
// writes to them directly. Stored as tgal:<chat> = operator and tgsub:<operator>:<chat> for the alert loop.
const AL_OPS = [197207, 44244, 57218, 58224, 31549, 43754, 16322, 50810, 56402, 39501, 432008, 432002, 432045, 432032, 25184, 49100, 44208, 42337];
async function alertMenu(env, chat, lang) {
  const en = isEn(lang), kv = env.CODES, cur = +(await kv.get('tgal:' + chat) || 0);
  const nm = a => (ISP[a] || [])[en ? 1 : 0] || 'AS' + a;
  const rows = [];
  for (let i = 0; i < AL_OPS.length; i += 2) rows.push(AL_OPS.slice(i, i + 2).map(a => [a === cur ? '✅' : '📶', nm(a), 'al:' + a]));
  if (cur) rows.push([['🔕', en ? 'Turn alerts off' : 'خاموش کردن هشدار', 'al:0', 'danger']]);
  await say(env, chat, en ? `🔔 Pick your operator: when connections on it suddenly get worse (or recover), the bot writes to you here. On evenings when a disruption is likely, you get a forecast too.${cur ? '\nNow: ' + nm(cur) : ''}`
    : `🔔 اپراتورت را انتخاب کن: هر وقت اتصال روی آن ناگهان بدتر شد (یا دوباره خوب شد)، ربات همین‌جا خبرت می‌کند. شب‌هایی هم که احتمال اختلال بالاست، از عصر پیش‌بینی‌اش را می‌فرستد.${cur ? '\nالان: ' + nm(cur) : ''}`, [...rows, [['📡', 'رادار', 'radar']], ...BACK], lang);
}
async function alertSet(env, chat, a, lang) {
  const kv = env.CODES, old = +(await kv.get('tgal:' + chat) || 0), en = isEn(lang);
  if (old) await kv.delete('tgsub:' + old + ':' + chat);
  if (!a || !AL_OPS.includes(a)) { await kv.delete('tgal:' + chat); await say(env, chat, en ? '🔕 Alerts are off.' : '🔕 هشدار خاموش شد.', [[['🔔', 'هشدار اختلال اپراتور من', 'al']], ...BACK], lang); return; }
  await kv.put('tgal:' + chat, String(a)); await kv.put('tgsub:' + a + ':' + chat, '1');
  await say(env, chat, (en ? '✅ Done. You will get a message here when ' : '✅ انجام شد. وقتی اتصال روی ') + ((ISP[a] || [])[en ? 1 : 0] || 'AS' + a) + (en ? ' suddenly gets worse or recovers.' : ' ناگهان بدتر یا دوباره خوب شود، همین‌جا پیام می‌گیری.'), [[['🔔', 'تغییر اپراتور', 'al']], ...BACK], lang);
}

// «📍 هشدار استان و دیتاسنتر من»: up to 3 provinces and 5 datacenters; when the radar posts a province or a datacenter
// event, the bot writes to these people too. Stored as tgpl:<chat> = {p:[], d:[]} and tgpv:<pv>:<chat> / tgdc:<dc>:<chat>.
async function placeMenu(env, chat, lang, kind) {
  const en = isEn(lang), kv = env.CODES, cur = JSON.parse((await kv.get('tgpl:' + chat)) || '{"p":[],"d":[]}');
  if (kind === 'p' || kind === 'd') {
    const ids = kind === 'p' ? PV.map((x, i) => x ? i : 0).filter(Boolean) : Object.keys(DC).map(Number).filter(i => i >= 40 || i <= 29);
    const nm = i => kind === 'p' ? PV[i][en ? 1 : 0] : DC[i][en ? 1 : 0], on = cur[kind];
    const rows = []; for (let i = 0; i < ids.length; i += 3) rows.push(ids.slice(i, i + 3).map(x => [on.includes(x) ? '✅' : (kind === 'p' ? '📍' : '🏢'), nm(x), 'pl:' + kind + ':' + x]));
    await say(env, chat, kind === 'p' ? (en ? '📍 Tap up to 3 provinces (tap again to remove):' : '📍 تا ۳ استان را بزن (دوباره بزنی برداشته می‌شود):') : (en ? '🏢 Tap up to 5 datacenters (tap again to remove):' : '🏢 تا ۵ دیتاسنتر را بزن (دوباره بزنی برداشته می‌شود):'), [...rows, [['⬅️', 'برگشت', 'pl']]], lang); return;
  }
  const list = [...cur.p.map(i => PV[i] && PV[i][en ? 1 : 0]), ...cur.d.map(i => DC[i] && DC[i][en ? 1 : 0])].filter(Boolean).join(en ? ', ' : '، ');
  await say(env, chat, (en ? '📍 Besides your operator, the bot can write to you when the radar sees a disruption in your province, or on a datacenter your servers or tunnels are in (Asiatech, Respina, Hetzner…).' : '📍 جدا از اپراتور، ربات می‌تواند وقتی رادار در استانت اختلال دید، یا دیتاسنتری که سرور یا تانلت آنجاست (آسیاتک، رسپینا، هتزنر…) مختل شد، خبرت کند.') + (list ? (en ? '\nNow: ' : '\nالان: ') + list : ''),
    [[['📍', 'استان‌ها', 'pl:p'], ['🏢', 'دیتاسنترها', 'pl:d']], ...(list ? [[['🔕', en ? 'Clear all' : 'پاک کردن همه', 'pl:x', 'danger']]] : []), [['🔔', 'هشدار اختلال اپراتور من', 'al']], ...BACK], lang);
}
async function placeToggle(env, chat, lang, kind, id) {
  const kv = env.CODES, cur = JSON.parse((await kv.get('tgpl:' + chat)) || '{"p":[],"d":[]}'), pre = kind === 'p' ? 'tgpv:' : 'tgdc:';
  if (kind === 'x') { for (const i of cur.p) await kv.delete('tgpv:' + i + ':' + chat); for (const i of cur.d) await kv.delete('tgdc:' + i + ':' + chat); await kv.delete('tgpl:' + chat); return placeMenu(env, chat, lang); }
  if (kind === 'p' ? !PV[id] : !DC[id]) return;
  const l = cur[kind], k = l.indexOf(id);
  if (k >= 0) { l.splice(k, 1); await kv.delete(pre + id + ':' + chat); }
  else { if (l.length >= (kind === 'p' ? 3 : 5)) { const old = l.shift(); await kv.delete(pre + old + ':' + chat); } l.push(id); await kv.put(pre + id + ':' + chat, '1'); }
  await kv.put('tgpl:' + chat, JSON.stringify(cur));
  return placeMenu(env, chat, lang, kind);
}

// «💬 نظر کاربرها»: the latest approved reviews, and «✍️ نظر بده»
async function reviews(env, chat, lang) {
  const en = isEn(lang), all = await rvList(env.CODES), list = all.filter(r => (r.l === 'en') === en).slice(0, 6);
  const body = list.length ? list.map(r => '💬 «' + r.text + '»').join('\n\n') : (en ? 'No reviews yet; be the first.' : 'هنوز نظری ثبت نشده؛ اولین نفر باش.');
  await say(env, chat, (en ? '💬 What V2Fall users say\n\n' : '💬 کاربران V2Fall چه می‌گویند\n\n') + body, [[['✍️', 'نظر بده', 'rv:w', 'success']], [['🌐', 'همه در سایت', 'url:' + SITE + (en ? '/en/reviews' : '/reviews')]], ...BACK], lang);
}
async function reviewAsk(env, chat, lang) {
  await env.CODES.put('rv:w:' + chat, '1', { expirationTtl: 1800 });
  await say(env, chat, isEn(lang)
    ? '✍️ Write what you think of V2Fall in one message (up to 500 characters).\n\n🔒 By sending it you agree it may be shown on the V2Fall website and bot WITHOUT your name, username or id. We read every review first; links and ids in it are removed.'
    : '✍️ نظرت دربارهٔ V2Fall را در یک پیام بنویس (تا ۵۰۰ حرف).\n\n🔒 با فرستادن، موافقت می‌کنی که در سایت و ربات V2Fall بدون اسم، یوزرنیم و آیدی تو نشان داده شود. هر نظر اول خوانده می‌شود؛ لینک و آیدی داخلش برداشته می‌شود.', [[['✖️', 'انصراف', 'rv:x']]], lang);
}

const FLOOD = new Map();
async function selfTick(ctx) {
  const b = Math.floor(Date.now() / 60e3), k = new Request('https://mem.v2fall.internal/selftick/' + b)
  if (await caches.default.match(k)) return
  await caches.default.put(k, new Response('1', { headers: { 'Cache-Control': 'max-age=600' } }))
  const host = new URL(ctx.request.url).hostname.endsWith('pages.dev') ? 'https://dl.v2fall.com' : 'https://multiap-files.pages.dev'
  await fetch(host + '/gtick', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tick': await tickKey(ctx.env) }, body: '{"cron":1}' })
}
async function sha256hex(t) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('') }
export async function onRequestPost(ctx) {
  const { request } = ctx, env = withKV(ctx.env); // KV with a D1 safety net (health.js)
  try { ctx.env = env } catch (e) {}
  if (!env.TELEGRAM_BOT_TOKEN) return new Response('off', { status: 503 });
  if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== await secretOf(env.TELEGRAM_BOT_TOKEN)) return new Response('no', { status: 403 });
  let u; try { u = await request.json(); } catch (e) { return new Response('ok'); }
  ctx.waitUntil(selfTick(ctx).catch(() => {})) // the 5-minute timers also run from the bot's own traffic (GitHub's cron is often late)
  const admin = String(env.TELEGRAM_ADMIN_ID || ''), kv = env.CODES;
  await vipLoad(env).catch(() => {}) // the owner's /vip list (30 Dec)
  { const pu = u.message && u.message.chat && u.message.chat.type === 'private' && u.message.from; if (pu && pu.username && !globalThis.__un) globalThis.__un = new Map(); if (pu && pu.username && globalThis.__un.get(pu.id) !== pu.username) { globalThis.__un.set(pu.id, pu.username); kv.put('uname:' + pu.username.toLowerCase(), String(pu.id), { expirationTtl: 180 * 86400 }).catch(() => {}) } }
  { // the owner's silence switch (ghush.js): checked before anything else, so a silenced group gets nothing at all
    const hm = u.message || u.edited_message, hc = hm ? hm.chat : u.callback_query && u.callback_query.message && u.callback_query.message.chat
    const hf = hm ? hm.from : u.callback_query && u.callback_query.from
    const hw = hm && hf && String(hf.id) === admin ? hushWord(hm.text) : null
    if (hw) {
      const grp = /group/.test(hc.type || '')
      const out = await hushDo(env, tg, hw, grp ? hc.id : '', grp ? hc.title : '')
      await tg(env, 'sendMessage', { chat_id: admin, text: out })
      if (grp) await tg(env, 'deleteMessage', { chat_id: hc.id, message_id: hm.message_id }).catch(() => null)
      return new Response('ok')
    }
    // the owner's per-person mute (gumute.js)
    const mw = hm && hf && String(hf.id) === admin ? muteWord(hm.text) : null
    if (mw) {
      const out = await muteDo(kv, mw, hm.reply_to_message)
      await tg(env, 'sendMessage', { chat_id: admin, text: out, parse_mode: 'HTML' })
      if (/group/.test(hc.type || '')) await tg(env, 'deleteMessage', { chat_id: hc.id, message_id: hm.message_id }).catch(() => null)
      return new Response('ok')
    }
    if (u.callback_query && String(hf && hf.id) === admin && /^um:/.test(u.callback_query.data || '') && await muteCb(env, tg, u.callback_query)) return new Response('ok')
    if (hf && String(hf.id) !== admin && !hf.is_bot && await isMuted(kv, hf.id)) {
      if (u.callback_query) await tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id }).catch(() => null)
      if (!(hc && /group/.test(hc.type || ''))) return new Response('ok') // in private: nothing at all
      if (u.callback_query) return new Response('ok')
      if (hm && /^\//.test(hm.text || hm.caption || '')) return new Response('ok') // their commands get no answer either
      u.__muted = 1 // in a group: moderation still runs on their messages, only the answers stop
    }
    if (hc && /group|channel/.test(hc.type || '') && await isHushed(kv, hc.id)) {
      if (u.callback_query) await tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id }).catch(() => null)
      return new Response('ok')
    }
  }
  const gctx = { env, tg, isAdmin: gIsAdmin, waitUntil: p => ctx.waitUntil(p), host: new URL(request.url).hostname }; // games (games.js)
  if (u.business_connection || u.business_message || u.edited_business_message || u.deleted_business_messages) { await business(gctx, u).catch(e => console.log('biz', e && e.stack)); return new Response('ok'); } // Telegram Business away replies (gmore.js)
  if (u.callback_query && !u.callback_query.message && await inlineGameCb(env, u.callback_query).catch(() => false)) return new Response('ok'); // games played in inline messages (ginline.js)
  if (u.callback_query && !u.callback_query.message && await whisperCb(env, u.callback_query)) return new Response('ok'); // inline whispers
  if (u.chat_member) { await clubMember(gctx, u.chat_member).catch(() => {}); return new Response('ok') } // personal invite links (gclub.js)
  if (u.chat_join_request) { await joinRequest(gctx, u.chat_join_request).catch(e => console.log('jr', e && e.stack)); return new Response('ok'); } // gpro.js
  const from = (u.message && u.message.from) || (u.callback_query && u.callback_query.from) || {};
  const pref = from.id ? await kv.get('tgl:' + from.id) : null;
  const lang = pref || 'fa';
  const menu = async chat => {
    if (from.id && !(await kv.get('tgu:' + from.id))) await kv.put('tgu:' + from.id, lang, { metadata: { l: lang, t: Date.now() } });
    return say(env, chat, isEn(lang) ? 'start' : T.start, MENU, lang);
  };
  const sayT = (chat, k, rows) => say(env, chat, isEn(lang) ? k : T[k], rows, lang);
  // a stored build into a chat (groups too): the file itself, with a word on which phones it fits
  const sendFile = async (chat, replyTo, k) => {
    const f = await kv.get('tg:f:' + k) || await kv.get('tg:apk')
    if (!f) return tg(env, 'sendMessage', { chat_id: chat, reply_to_message_id: replyTo, text: '⬇️ دانلود: https://v2fall.com · کانال @v2fall' })
    const j = JSON.parse(f)
    await tg(env, 'copyMessage', { chat_id: chat, from_chat_id: j.chat, message_id: j.id, reply_to_message_id: replyTo, allow_sending_without_reply: true })
    if (k === 'arm64') await tg(env, 'sendMessage', { chat_id: chat, reply_to_message_id: replyTo, allow_sending_without_reply: true, text: 'این نسخه برای بیشتر گوشی‌هاست (arm64). اگر نصب نشد: «@v2fallbot فایل اندروید ۶ بفرست». نسخه‌های دیگر: v2fall.com', link_preview_options: { is_disabled: true } })
  };
  // /down in a group: a crowd report that an operator is down; three in half an hour reads as an outage
  const downReport = async (chat, replyTo, asn, who, thread) => {
    const n = await downAdd(env, asn, (who && who.id) || 0)
    await botCount(env, ['down'])
    await Promise.all([statAdd(env, chat, { down: asn }), who && who.id ? personNote(env, who.id, '', { op: asn }) : null])
    const name = (ISP[asn] || [])[0] || 'AS' + asn, nf = n.toLocaleString('fa-IR')
    const body = env.STATS ? await botOpText(env.STATS, asn, false).catch(() => '') : ''
    const head = n >= 3 ? `⚠️ اختلال احتمالی ${name}: در نیم ساعت اخیر ${nf} نفر قطعی گزارش داده‌اند.\nآنچه الان برای ${name} جواب می‌دهد:` : `✅ گزارشت ثبت شد (${name}). در نیم ساعت اخیر ${nf} نفر گزارش داده‌اند؛ از ۳ نفر به بالا هشدار می‌دهم.`
    await tg(env, 'sendMessage', { chat_id: chat, message_thread_id: thread || undefined, reply_to_message_id: replyTo, allow_sending_without_reply: true, text: (head + '\n\n' + String(body || '📡 v2fall.com/radar').slice(0, 3000)).slice(0, 3900), link_preview_options: { is_disabled: true } })
  };
  try {
    // new file in the store channel (only the channel the admin chose): the universal APK becomes what /download sends
    if (u.channel_post) {
      const p = u.channel_post, store = await kv.get('tg:store');
      const fn = p.document && p.document.file_name || '';
      const k = kindOf(fn);
      if (store && String(p.chat.id) === store && k) {
        await storeFile(kv, k, { chat: p.chat.id, id: p.message_id });
        if (admin) await say(env, admin, `✅ ${fn} (${KIND_FA[k]}) در انبار ثبت شد.`);
      }
      return new Response('ok');
    }
    // forced join: the bot works for members of the Telegram channel; YouTube cannot be checked by a bot, so the
    // button asks for it and the «I joined» check counts the Telegram channel only. Payments, the admin and group
    // chats are never stopped, and if Telegram cannot answer the check the person is let through.
    // invite link (/start ref_<uid>): counted here, before the join check, so it is not lost while they join
    if (u.message && u.message.chat && u.message.chat.type === 'private' && /^\/start\s+ref_\d{3,15}$/.test(String(u.message.text || '').trim()) && from.id) {
      const by = String(u.message.text).trim().split('ref_')[1], me = String(from.id)
      if (by !== me && !(await kv.get('ref:by:' + me))) {
        let fresh = false; try { const r = await env.STATS.prepare('SELECT n FROM bot_users WHERE uid = ?').bind(+me).first(); fresh = !r || (r.n || 0) <= 2 } catch (e) {}
        if (fresh) {
          await kv.put('ref:by:' + me, by); const n = +(await kv.get('ref:n:' + by) || 0) + 1; await kv.put('ref:n:' + by, String(n))
          const lv = { 3: '🥉 سفیر برنزی', 10: '🥈 سفیر نقره‌ای', 25: '🥇 سفیر طلایی' }[n]
          ctx.waitUntil(tg(env, 'sendMessage', { chat_id: +by, text: `🎉 یک نفر با لینک دعوتت به ربات آمد (حالا ${String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])} نفر)${lv ? '\n🏅 نشان تازه: ' + lv : ''}` }).catch(() => {}))
        }
      }
    }
    {
      const chatType = (u.message && u.message.chat && u.message.chat.type) || (u.callback_query && u.callback_query.message && u.callback_query.message.chat.type) || '';
      const chatId = (u.message && u.message.chat.id) || (u.callback_query && u.callback_query.message && u.callback_query.message.chat.id);
      if (from.id && chatId && chatType === 'private' && String(from.id) !== admin && !u.pre_checkout_query && !(u.message && u.message.successful_payment) && !(u.message && /^\/start\s+wdl_/.test(u.message.text || '')) && !(u.callback_query && /^(hk|qa|gx|gq|hp|pf|gt):/.test(u.callback_query.data || '')) && !(u.message && u.message.text && !u.message.text.startsWith('/') && (await kv.get('jrq:' + from.id) || await kv.get('anw:' + from.id) || await kv.get('wdl:' + from.id + ':' + new Date(Date.now() + 3.5 * 3600e3).toISOString().slice(0, 10))))) { // join-request answers and anonymous messages are not stopped either // a Hokm player's cards are never stopped mid-game
        const recheck = u.callback_query && u.callback_query.data === 'jchk';
        if (recheck || !(await kv.get('tgm:' + from.id))) {
          const ok = await isMember(env, from.id);
          if (ok) { await kv.put('tgm:' + from.id, '1', { expirationTtl: 6 * 3600 }); if (recheck) { await tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id, text: isEn(lang) ? 'Thanks! 💙' : 'ممنون! 💙' }); await menu(chatId); return new Response('ok'); } }
          else {
            if (u.callback_query) await tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id, text: recheck ? (isEn(lang) ? 'Not a member of @v2fall yet' : 'هنوز عضو کانال @v2fall نیستی') : '', show_alert: !!recheck });
            await say(env, chatId, isEn(lang) ? '👋 To use the bot, please join our Telegram channel and subscribe on YouTube first. Then tap «I joined».' : '👋 برای استفاده از ربات، اول عضو کانال تلگرام و یوتیوب V2Fall شو، بعد «عضو شدم» را بزن.',
              [[['📢', isEn(lang) ? 'Telegram channel' : 'کانال تلگرام', 'url:https://t.me/v2fall']], [['📺', isEn(lang) ? 'YouTube' : 'یوتیوب', 'url:https://www.youtube.com/@v2fall?sub_confirmation=1']], [['✅', isEn(lang) ? 'I joined' : 'عضو شدم', 'jchk']]], lang);
            return new Response('ok');
          }
        }
      }
    }
    if (u.callback_query && u.callback_query.message && /group/.test(u.callback_query.message.chat.type || '')) { // buttons in groups (groupbot.js)
      const c = u.callback_query, gch = c.message.chat.id, d = c.data || ''
      if (await helpCb(env, c)) return new Response('ok') // the guide (helpcenter.js)
      if (await modCb(gctx, c)) return new Response('ok') // newcomer checks (gmod.js)
      if (await wizardCb(gctx, c)) return new Response('ok') // the setup wizard (gwizard.js)
      if (await ghCb(gctx, c)) return new Response('ok') // group management (ghelp.js)
      if (await proCb(gctx, c)) return new Response('ok') // pro tools (gpro.js)
      if (await extraCb(gctx, c)) return new Response('ok') // small group games (gextra.js)
      if (await funCb(gctx, c)) return new Response('ok') // text games (gfun.js)
      if (await moreCb(gctx, c)) return new Response('ok') // announcements, players wanted (gmore.js)
      if (await partyCb(gctx, c)) return new Response('ok') // mafia, spy, truth or dare, wordle (gparty.js)
      if (await toolCb(gctx, c)) return new Response('ok') // the toolbox (gtools.js)
      if (await lifeCb(gctx, c)) return new Response('ok') // shopping list, to-dos, spending, piggy bank (glife.js)
      if (await commCb(gctx, c)) return new Response('ok') // songs, provinces (gcomm.js)
      if (await quickCb(gctx, c)) return new Response('ok') // horse race (gquick.js)
      if (await dailyCb(gctx, c)) return new Response('ok') // santa, common time, two truths, attendance (gdaily.js)
      if (await plusCb(gctx, c)) return new Response('ok') // century game, habits (gplus.js)
      if (await workCb(gctx, c)) return new Response('ok') // cake, appointments, internet poll (gwork.js)
      if (await nextCb(gctx, c)) return new Response('ok') // round 32 games (gnext.js)
      if (await alertCb(gctx, c)) return new Response('ok') // personal lists (galert.js)
      if (await bizCb(gctx, c)) return new Response('ok') // fund, form, exam, order, rank vote, catalog, call radar, bills (gbiz.js)
      if (await n2Cb(gctx, c)) return new Response('ok') // who-am-i, mental maths, satisfaction (gnext2.js)
      if (await n3Cb(gctx, c)) return new Response('ok') // ideas 101–400 (gnext3.js)
      if (await n4Cb(gctx, c)) return new Response('ok') // ideas 401–700 (gnext4.js)
      if (await clubCb(gctx, c)) return new Response('ok') // contests, events, suggestions, roll call, tournaments… (gclub.js)
      if (await playCb(gctx, c)) return new Response('ok') // flags, never-have-I-ever, millionaire, taboo (gplay.js)
      if (await gameCb(gctx, c)) return new Response('ok') // games (games.js)
      if (/^gop:\d{1,7}$/.test(d)) {
        const a = +d.slice(4)
        await personNote(env, c.from.id, '', { op: a })
        await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: (ISP[a] || [])[0] || '' })
        const body = env.STATS ? await botOpText(env.STATS, a, false).catch(() => '') : ''
        await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: c.message.message_id, allow_sending_without_reply: true, text: (`📶 ${(ISP[a] || [])[0] || ''} — ${[c.from.first_name].filter(Boolean).join('')}\n` + String(body || '📡 v2fall.com/radar').slice(0, 3200) + '\n\n💡 اگر کانفیگت با این‌ها جور نیست، یکی از نوع‌های بالا را امتحان کن یا اسکرین‌شات خطا را بفرست و منشنم کن.').slice(0, 3900), link_preview_options: { is_disabled: true } })
      } else if (d === 'grd') {
        await tg(env, 'answerCallbackQuery', { callback_query_id: c.id })
        const p = await personGet(env, c.from.id)
        if (!p.op) await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: c.message.message_id, allow_sending_without_reply: true, text: 'اینترنتت کدام اپراتور است؟', reply_markup: kb(opButtons(), {}) })
        else { const body = env.STATS ? await botOpText(env.STATS, p.op, false).catch(() => '') : ''; await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: c.message.message_id, allow_sending_without_reply: true, text: String(body || '📡 v2fall.com/radar').slice(0, 3900), link_preview_options: { is_disabled: true } }) }
      } else if (/^gdl:[a-z0-9]{2,8}$/.test(d)) {
        await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: '📥' })
        await sendFile(gch, c.message.message_id, d.slice(4))
      } else if (/^gs:(auto|daily|welcome|spam|news|weekly|seller)$/.test(d)) {
        if (!(await gIsAdmin(env, gch, c.from.id))) { await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'فقط ادمین‌ها', show_alert: true }); return new Response('ok') }
        const st = await gset(env, gch), k = d.slice(3); st[k] = !gon(st, k); await gsetSave(env, gch, st)
        const v = settingsView(st)
        const r = await tg(env, 'editMessageReplyMarkup', { chat_id: gch, message_id: c.message.message_id, reply_markup: kb(v.rows, await emo(kv)) })
        if (r && !r.ok && !/not modified/i.test(r.description || '')) await tg(env, 'editMessageReplyMarkup', { chat_id: gch, message_id: c.message.message_id, reply_markup: kb(v.rows, {}) })
        await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: st[k] ? 'روشن شد' : 'خاموش شد' })
      } else if (d === 'gfb:+' || d === 'gfb:-') { // 👍/👎 under an answer; 👎 goes to the admins in private
        const mid = c.message.message_id
        if (!(await once(`fbv/${gch}/${mid}/${c.from.id}`, 259200))) { await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'قبلاً ثبت شده' }); return new Response('ok') }
        const f = await fbGet(env, gch, mid)
        if (f && f.by) await modelVote(f.by, d === 'gfb:+').catch(() => {})
        await botCount(env, [d === 'gfb:+' ? 'fb+' : 'fb-'])
        if (d === 'gfb:+') { await statAdd(env, gch, { up: 1 }); await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: '💙 ممنون!' }); return new Response('ok') }
        await statAdd(env, gch, { dn: 1, miss: f && f.q })
        let sent = 0
        if (f && (await once(`fbdn/${gch}/${mid}`, 259200))) {
          const ids = [...new Set([...(await groupAdmins(env, gch)), ...(admin ? [+admin] : [])])].slice(0, 15)
          const txt = `👎 یک جواب ربات در «${c.message.chat.title || 'گروه'}» کمکی نکرد (${c.from.first_name || ''}):\n\n❓ ${String(f.q || '').slice(0, 600)}\n\n🤖 ${String(f.a || '').slice(0, 1500)}\n\nجواب درست را بنویس؛ زیر همان سؤال در گروه گذاشته می‌شود و ربات یادش می‌گیرد.`
          for (const id of ids) { const r = await tg(env, 'sendMessage', { chat_id: id, text: txt.slice(0, 3900), link_preview_options: { is_disabled: true }, reply_markup: kb([[['✍️', 'جواب درست را بنویس', `gans:${gch}:${mid}`]]], {}) }); if (r && r.ok) sent++ }
        }
        await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: sent ? 'ثبت شد؛ به ادمین‌ها خبر دادم 🙏' : 'ثبت شد 🙏' })
      } else if (/^gdn:\d{1,7}$/.test(d)) {
        await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: (ISP[+d.slice(4)] || [])[0] || '' })
        await downReport(gch, c.message.message_id, +d.slice(4), c.from)
      } else await tg(env, 'answerCallbackQuery', { callback_query_id: c.id })
      return new Response('ok')
    }
    if (u.callback_query) {
      const c = u.callback_query, chat = c.message && c.message.chat.id;
      if (await helpCb(env, c)) return new Response('ok') // the guide (helpcenter.js)
      if (await ruleCb(env, c)) return new Response('ok') // the owner's plain-language rules (grule.js)
      if (await earsCb(env, c)) return new Response('ok') // the groups' problems and ideas (gears.js)
      if (await weekCb(env, c)) return new Response('ok') // the weekly report's answer drafts (gweek.js)
      if (await guideCb(env, c)) return new Response('ok') // the owner's handbook (gguide.js)
      if (await fixDeskCb(env, c)) return new Response('ok')
      if (await fixCb(env, c)) return new Response('ok') // owner-approved code fixes (gfix.js)
      if (await feedCb(env, c)) return new Response('ok') // the owner's channel feed (feed.js)
      if (/^(gx|gq):/.test(c.data || '') && (await proCb(gctx, c) || await ghCb(gctx, c))) return new Response('ok') // groups managed from private, reports, join requests, anonymous box
      if (/^gdn:\d{1,7}$/.test(c.data || '') && c.message) { await tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: (ISP[+c.data.slice(4)] || [])[0] || '' }); const fl = FLOOD.get('d' + c.from.id) || 0; if (Date.now() - fl > 300000) { FLOOD.set('d' + c.from.id, Date.now()); await downReport(c.message.chat.id, c.message.message_id, +c.data.slice(4), c.from) } return new Response('ok') } // «من هم قطعم» from «مشکل از منه؟» in private (gwho.js)
      if (/^nl:/.test(c.data || '') && await anonCb(gctx, c)) return new Response('ok') // the anonymous link (ganon.js); in private it is behind the channel + YouTube gate like everything else
      if (/^lf:/.test(c.data || '') && await lifeCb(gctx, c)) return new Response('ok') // glife.js in private
      if (/^wk:nv/.test(c.data || '') && await workCb(gctx, c)) return new Response('ok') // internet poll in private (gwork.js)
      if (/^nx:sh/.test(c.data || '') && await nextCb(gctx, c)) return new Response('ok') // shahnameh test in private (gnext.js)
      if (/^al:/.test(c.data || '') && await alertCb(gctx, c)) return new Response('ok') // watchlist and books (galert.js)
      if (await bizExamCb(gctx, c)) return new Response('ok') // exam answers in private (gbiz.js)
      if (/^n4:/.test(c.data || '') && await n4Cb(gctx, c)) return new Response('ok') // gnext4.js in private
      if (/^n3:/.test(c.data || '') && await n3Cb(gctx, c)) return new Response('ok') // troubleshooter, mood, medicine, crowd board in private (gnext3.js)
      if (/^bz:cl/.test(c.data || '') && await bizCb(gctx, c)) return new Response('ok') // call radar in private (gbiz.js)
      if (/^cm:/.test(c.data || '') && await commCb(gctx, c)) return new Response('ok') // 1–10 score links (gcomm.js)
      if (/^gt:/.test(c.data || '') && await toolCb(gctx, c)) return new Response('ok') // the toolbox in private (gtools.js)
      if (/^pf:/.test(c.data || '') && await partyCb(gctx, c)) return new Response('ok') // mafia night actions in private (gparty.js)
      if (/^(hk|qa):/.test(c.data || '') && await gameCb(gctx, c)) return new Response('ok') // Hokm cards and question approval in private
      await tg(env, 'answerCallbackQuery', { callback_query_id: c.id });
      if (/^gans:-?\d{1,16}:\d{1,10}$/.test(c.data)) {
        const [, g, mid] = c.data.split(':')
        if (!(await gIsAdmin(env, g, from.id)) && String(from.id) !== admin) await say(env, chat, '⛔ فقط ادمین‌های آن گروه.')
        else { await kv.put('gans:w:' + chat, JSON.stringify({ g, mid }), { expirationTtl: 3600 }); await say(env, chat, '✍️ جواب درست را همین‌جا بنویس (یک پیام). زیر سؤال در گروه گذاشته می‌شود و ربات یادش می‌گیرد.\nبرای لغو: /cancel') }
        return new Response('ok')
      }
      if (/^hs:\d{1,10}$/.test(c.data) && admin) { // «a human, please»: the question the assistant answered goes to support
        const who = [from.first_name, from.username ? '@' + from.username : ''].filter(Boolean).join(' ')
        await tg(env, 'sendMessage', { chat_id: admin, text: `👤 ${who || 'کاربر'} #u${chat}\n(جواب ربات کافی نبود؛ سؤالش 👇)` })
        await tg(env, 'copyMessage', { chat_id: admin, from_chat_id: chat, message_id: +c.data.slice(3) })
        await say(env, chat, isEn(lang) ? '✉️ Sent to support; the answer will come here.' : '✉️ برای پشتیبانی فرستادم؛ جواب همین‌جا می‌آید.', null, lang)
        return new Response('ok')
      }
      if (/^gdl:[a-z0-9]{2,8}$/.test(c.data)) { await sendFile(chat, 0, c.data.slice(4)); return new Response('ok') }
      if (/^gop:\d{1,7}$/.test(c.data)) { await personNote(env, from.id, '', { op: +c.data.slice(4) }); await radarOp(env, chat, +c.data.slice(4), lang); return new Response('ok') }
      if (c.data === 'grd') { const pp = await personGet(env, from.id); if (pp.op) await radarOp(env, chat, pp.op, lang); else await radar(env, chat, lang); return new Response('ok') }
      if (c.data === 'support') await kv.put('sup:w:' + chat, '1', { expirationTtl: 1800 })
      if (c.data === 'download') await download(env, chat, lang);
      else if (c.data.startsWith('f:')) { const f = await kv.get('tg:f:' + c.data.slice(2)); if (f) { const j = JSON.parse(f); await tg(env, 'copyMessage', { chat_id: chat, from_chat_id: j.chat, message_id: j.id }); } }
      else if (c.data === 'start') await menu(chat);
      else if (c.data === 'radar') await radar(env, chat, lang);
      else if (c.data === 'rv') await reviews(env, chat, lang);
      else if (c.data === 'rv:w') await reviewAsk(env, chat, lang);
      else if (c.data === 'rv:x') { await kv.delete('rv:w:' + chat); await menu(chat); }
      else if (/^rv[ad]:[a-z0-9]{8}$/.test(c.data) && admin && String(chat) === admin) {
        const id = c.data.slice(4), pj = await kv.get('rv:p:' + id);
        if (!pj) await say(env, chat, 'این نظر دیگر نیست (قبلاً بررسی شده یا ۷ روزش گذشته).');
        else {
          const p = JSON.parse(pj); await kv.delete('rv:p:' + id);
          if (c.data[2] === 'a') { const l = await rvList(kv); l.unshift({ id, text: p.text, l: p.l, t: p.t }); await rvSave(kv, l); await say(env, chat, '✅ منتشر شد (در سایت و ربات، بدون اسم). برای برداشتن: /rvdel ' + id); await say(env, p.chat, p.l === 'en' ? '💙 Thanks! Your review is now on the V2Fall website.' : '💙 ممنون! نظرت در سایت V2Fall گذاشته شد.', BACK, p.l); }
          else await say(env, chat, '🗑 رد شد.');
        }
      }
      else if (c.data === 'rd') await radarOp(env, chat, 0, lang);
      else if (/^rd:\d{1,10}$/.test(c.data) && AL_OPS.includes(+c.data.slice(3))) await radarOp(env, chat, +c.data.slice(3), lang);
      else if (c.data === 'al') await alertMenu(env, chat, lang);
      else if (c.data === 'pl') await placeMenu(env, chat, lang);
      else if (c.data === 'pl:p' || c.data === 'pl:d') await placeMenu(env, chat, lang, c.data[3]);
      else if (c.data === 'pl:x') await placeToggle(env, chat, lang, 'x');
      else if (/^pl:[pd]:\d{1,3}$/.test(c.data)) await placeToggle(env, chat, lang, c.data[3], +c.data.slice(5));
      else if (/^al:\d{1,10}$/.test(c.data)) await alertSet(env, chat, +c.data.slice(3), lang);
      else if (c.data === 'lang') { const nl = isEn(lang) ? 'fa' : 'en'; await kv.put('tgl:' + from.id, nl); { const o = await kv.getWithMetadata('tgu:' + from.id); await kv.put('tgu:' + from.id, nl, { metadata: { l: nl, t: (o && o.metadata && o.metadata.t) || Date.now() } }); } await say(env, chat, isEn(nl) ? 'start' : T.start, MENU, nl); }
      else if (c.data === 'guide') await sayT(chat, 'guide', GUIDE_KB);
      else if (c.data === 'donate') await sayT(chat, 'donate', [...DONATE_KB, ...BACK]);
      else if (c.data === 'don:ask') { await kv.put('don:w:' + chat, '1', { expirationTtl: 900 }); await say(env, chat, isEn(lang) ? '✏️ Send the number of Stars (1 to 10,000), e.g. 300' : '✏️ تعداد ستاره را بفرست (۱ تا ۱۰٬۰۰۰)، مثلاً ۳۰۰', BACK, lang); }
      else if (/^don:\d+$/.test(c.data)) { const n = Math.min(Math.max(+c.data.slice(4), 1), 10000); await invoice(env, chat, n, lang); }
      else if (T[c.data]) await sayT(chat, c.data, c.data === 'support' ? [[['🚀', 'فرم پشتیبانی', 'app:#support', 'danger']], ...BACK] : BACK);
      return new Response('ok');
    }
    // Telegram Stars: confirm the checkout, then thank the user and tell the admin
    if (u.pre_checkout_query) { await tg(env, 'answerPreCheckoutQuery', { pre_checkout_query_id: u.pre_checkout_query.id, ok: true }); return new Response('ok'); }
    if (u.message && u.message.successful_payment) {
      const p = u.message.successful_payment, w = u.message.from || {};
      await sayT(u.message.chat.id, 'thanks', BACK);
      if (admin) await say(env, admin, `⭐ حمایت جدید: ${p.total_amount} ستاره از ${[w.first_name, w.username ? '@' + w.username : ''].filter(Boolean).join(' ') || 'کاربر'}`);
      return new Response('ok');
    }
    // the bot was added to a group or removed: remembered for /groups, and the owner is told
    if (u.my_chat_member) {
      const mc = u.my_chat_member, ch = mc.chat || {}
      if (ch.type === 'group' || ch.type === 'supergroup') {
        const st = mc.new_chat_member && mc.new_chat_member.status, by = mc.from || {}
        const byName = [by.first_name, by.username ? '@' + by.username : ''].filter(Boolean).join(' ')
        const n = await tg(env, 'getChatMemberCount', { chat_id: ch.id }).then(r => r && r.ok ? r.result : 0).catch(() => 0)
        if (st === 'member' || st === 'administrator') {
          const was = await grpGet(env, ch.id)
          await grpSet(env, ch.id, { t: ch.title || '', u: ch.username || '', role: st, by: byName, n, at: Math.floor(Date.now() / 1000), gone: 0 })
          if (!was.since || was.gone) ctx.waitUntil(wizardAsk(env, ch.id, ch.title).catch(() => {})) // 28 Dec: the setup wizard (gwizard.js)
          if (admin && (!was.since || was.gone)) await say(env, admin, `➕ ربات به گروه «${ch.title || ch.id}» اضافه شد${ch.username ? ' (@' + ch.username + ')' : ''}\n👥 ${n.toLocaleString('fa-IR')} عضو · توسط ${byName || 'ناشناس'}${st === 'administrator' ? ' · ادمین است' : ''}\nهمه‌ی گروه‌ها: /groups`)
          else if (was.role !== st) await grpSet(env, ch.id, { role: st })
        } else if (st === 'left' || st === 'kicked') {
          await grpSet(env, ch.id, { gone: Math.floor(Date.now() / 1000), role: st })
          if (admin) await say(env, admin, `➖ ربات از گروه «${ch.title || ch.id}» ${st === 'kicked' ? 'بیرون شد' : 'خارج شد'}${byName ? ' (توسط ' + byName + ')' : ''}.`)
        }
      }
      return new Response('ok')
    }
    // inline radar: «@v2fallbot ایرانسل» in any chat → a status card to send there (inline mode must be on in BotFather)
    if (u.inline_query) {
      const iq = u.inline_query, q = String(iq.query || '').trim().toLowerCase(), en = /^[a-z0-9 ]*$/.test(q) && q !== '';
      { const games = await inlineGames(env, iq).catch(() => []); if (games.length) { await tg(env, 'answerInlineQuery', { inline_query_id: iq.id, cache_time: 0, is_personal: true, results: games }); return new Response('ok') } } // «@v2fallbot بازی» (ginline.js)
      { const more = await inlineMore(env, iq).catch(() => []); if (more.length) { await tg(env, 'answerInlineQuery', { inline_query_id: iq.id, cache_time: 0, is_personal: true, results: more }); return new Response('ok'); } } // whispers, maths, dates, translation (gmore.js)
      try { // 27 Dec (owner): inline in any chat can do what the bot does in private — football, weather, prices, any question.
        // The AI part is slow, so it gets ~8 s; if it isn't ready, the answer is kept and shows on the next keystroke.
        // one clock for the whole answer: Telegram drops an inline answer after ~10 s («query is too old»), 28 Dec
        const IQ0 = Date.now(), iqLeft = (cap) => Math.max(400, Math.min(cap, 8500 - (Date.now() - IQ0)))
        const raw = String(iq.query || '').trim(), key = raw.replace(/[\s؟?!.،]+/g, ' ').trim().toLowerCase()
        if (key.length >= 6 && !/^(نجوا|whisper)\b/i.test(raw) && !/رادار|radar|ایرانسل|همراه ?اول|رایتل|مخابرات|شاتل|آسیاتک|مبین|^دانلود|^نصب|v2fall|وی ?تو ?فال/i.test(raw)) {
          // only for channel members, like private chat (owner, 27 Dec)
          if (String(iq.from.id) !== admin && !(await kv.get('tgm:' + iq.from.id))) {
            if (await isMember(env, iq.from.id)) await kv.put('tgm:' + iq.from.id, '1', { expirationTtl: 6 * 3600 })
            else { await tg(env, 'answerInlineQuery', { inline_query_id: iq.id, cache_time: 10, is_personal: true, button: { text: '📢 اول عضو کانال @v2fall شو', start_parameter: 'join' }, results: [{ type: 'article', id: 'join', title: '📢 برای این قابلیت عضو کانال @v2fall شو', description: 'بعد از عضویت دوباره همین را بنویس', input_message_content: { message_text: '📢 کانال V2Fall: @v2fall' }, reply_markup: { inline_keyboard: [[{ text: '📢 عضویت در کانال', url: 'https://t.me/v2fall' }]] } }] }); return new Response('ok') }
          }
          const box = [], res = (id, title, text, html) => box.push({ type: 'article', id, title: title.slice(0, 64), description: String(text).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').slice(0, 110), input_message_content: { message_text: String(text).slice(0, 4000), ...(html ? { parse_mode: 'HTML' } : {}), link_preview_options: { is_disabled: true } } })
          const fw = footWord(raw)
          if (fw) { let t = ''; await footAnswer(env, 0, 0, fw, async x => { t += (t ? '\n\n' : '') + x; return { ok: true } }).catch(() => {}); if (t) res('ft' + key.length, '⚽ ' + raw, t, true) }
          // weather and prices straight from the data, no AI needed (fast)
          let fast = ''
          if (!fw) { fast = await Promise.race([weatherFor(raw).catch(() => ''), new Promise(r => setTimeout(() => r(''), iqLeft(3500)))]); if (fast) { fast = wxBrief(fast); if (fast) res('wx' + key.length, '🌤 ' + raw, fast, false) } }
          if (!fw && !fast && /قیمت|دلار|طلا|سکه|یورو|تتر|بیت ?کوین|ترون|price|usd|btc/i.test(raw)) { fast = await Promise.race([pricesFor(raw).catch(() => ''), new Promise(r => setTimeout(() => r(''), iqLeft(3500)))]); if (fast) res('pr' + key.length, '💱 ' + raw, String(fast).replace(/^LIVE MARKET PRICES[^\n]*\n?/i, ''), false) }
          if (fw || fast) {}
          else {
            const ck = 'iq:' + (await sha256hex(key)).slice(0, 24), hit = await kv.get(ck)
            if (hit && hit !== '…') res('ai' + ck.slice(3, 15), '🤖 ' + raw, hit, false)
            else {
              const who = [iq.from.first_name, iq.from.last_name].filter(Boolean).join(' ') || 'user'
              const job = (async () => { await kv.put(ck, '…', { expirationTtl: 120 }); const a = await groupAnswer(env, { chat: iq.from.id, user: iq.from.id, who, text: raw, replyText: '' }); const t = String(a && typeof a === 'object' ? a.text || '' : a || '').trim(); if (t) await kv.put(ck, t.slice(0, 4000), { expirationTtl: 1800 }); return t })()
              if (hit !== '…') ctx.waitUntil(job.catch(() => {}))
              const t = hit === '…' ? '' : await Promise.race([job, new Promise(r => setTimeout(() => r(''), iqLeft(6000)))]).catch(() => '')
              if (t) res('ai' + ck.slice(3, 15), '🤖 ' + raw, t, false)
              else box.push({ type: 'article', id: 'wait' + ck.slice(3, 15), title: '⏳ دارم جواب را آماده می‌کنم…', description: 'چند ثانیه بعد یک فاصله بزن تا جواب بیاید', input_message_content: { message_text: '🤖 ' + raw + '\n\nجوابش را در پیوی ربات بپرس: @v2fallbot' }, reply_markup: { inline_keyboard: [[{ text: '💬 پرسیدن در پیوی ربات', url: 'https://t.me/v2fallbot' }]] } })
            }
          }
          if (box.length) {
            const r = await tg(env, 'answerInlineQuery', { inline_query_id: iq.id, cache_time: 30, is_personal: true, results: box })
            if (!(r && r.ok) && String(iq.from.id) === admin && !/too old|query id is invalid/i.test(String(r && r.description || ''))) await tg(env, 'sendMessage', { chat_id: admin, text: '⚠️ جواب اینلاین نرسید: ' + String(r && r.description || 'بی‌جواب').slice(0, 200) + '\n«' + raw.slice(0, 60) + '»' })
            return new Response('ok')
          }
        }
      } catch (e) { console.log('inline', e && e.message) }
      const a = AL_OPS.find(x => q && ((ISP[x] || []).some(n => String(n).toLowerCase().includes(q)) || String(x) === q));
      const text = env.STATS ? await (a ? botOpText(env.STATS, a, en) : botText(env.STATS, en)).catch(() => '📡 v2fall.com/radar') : '📡 v2fall.com/radar';
      const title = a ? '📡 ' + ((ISP[a] || [])[en ? 1 : 0] || 'AS' + a) : (en ? '📡 Filter Radar — every operator' : '📡 رادار فیلترینگ — همهٔ اپراتورها');
      const results = [{ type: 'article', id: 'r' + (a || 0), title, description: en ? 'What works right now, from V2Fall users' : 'همین الان چه چیزی جواب می‌دهد، از گزارش کاربران V2Fall',
        input_message_content: { message_text: String(text).slice(0, 3900) + '\n\n📡 v2fall.com/radar', link_preview_options: { is_disabled: true } } }]
      // the site's guides that fit the words, and a download card
      const gs = q && !a ? pickGuides(q, 4) : (q ? [] : ['start', 'warp', 'outage'].map(x => KB.find(g => g.s === x)).filter(Boolean))
      for (const g of gs) results.push({ type: 'article', id: 'g' + g.s, title: '📚 ' + g.t, description: String(g.d || '').slice(0, 120),
        input_message_content: { message_text: (`📚 ${g.t}\n\n${g.i}\n\n${String(g.st).split('\n').slice(0, 6).map(x => '• ' + x).join('\n')}`).slice(0, 3400) + `\n\n🔗 ${SITE}/guide/${g.s}\n⬇️ دانلود رایگان: v2fall.com`, link_preview_options: { is_disabled: true } },
        reply_markup: kb([[['📚', 'راهنمای کامل', 'url:' + SITE + '/guide/' + g.s]]], {}) })
      if (!q || /دانلود|نصب|اپ|apk|download|android|اندروید|ios|آیفون|ویندوز|windows|مک|mac|لینوکس|linux/i.test(q)) {
        const lv = await latest().catch(() => null)
        results.push({ type: 'article', id: 'dl', title: '⬇️ ' + (en ? 'Download V2Fall' : 'دانلود V2Fall') + (lv ? ' ' + lv.v : ''), description: en ? 'Free, for Android, iPhone, Windows, Mac and Linux' : 'رایگان؛ اندروید، آیفون، ویندوز، مک و لینوکس',
          input_message_content: { message_text: `⬇️ V2Fall${lv ? ' ' + lv.v : ''} — فیلترشکن رایگان\nاندروید، آیفون، ویندوز، مک و لینوکس\n\n🌐 v2fall.com\n📢 فایل‌ها در کانال: @v2fall\n🤖 ربات: @v2fallbot`, link_preview_options: { is_disabled: true } },
          reply_markup: kb([[['⬇️', en ? 'Download' : 'دانلود', 'url:https://v2fall.com'], ['📢', en ? 'Channel' : 'کانال', 'url:https://t.me/v2fall']]], {}) })
      }
      await tg(env, 'answerInlineQuery', { inline_query_id: iq.id, cache_time: 300, is_personal: false, results: results.slice(0, 8) });
      return new Response('ok');
    }
    // in a group (groupbot.js): /radar; /version /guide /help /summary /settings /auto; a mention or a reply to the bot
    // (text, a picture or a voice note) is a question; admins' answers to questions are learned; the switches in
    // /settings add a morning brief, a welcome and an anti-spam; every text seen is remembered briefly
    if (u.message && u.message.chat && (u.message.chat.type === 'group' || u.message.chat.type === 'supergroup')) {
      const gm = u.message, gt = String(gm.text || gm.caption || '').trim(), gch = gm.chat.id, gf = gm.from || {}
      const who = [gf.first_name, gf.last_name].filter(Boolean).join(' ') || gf.username || ''
      // the owner's test group (Odin Club): every switch of the bot on, once, so everything can be tried there; /allon does the same in any group (owner only)
      if ((gt === '/allon' || gt === '/allon@v2fallbot') && String(gf.id) === admin || (/odin|اودین/i.test(gm.chat.title || '') && !(await kv.get('allon:' + gch)))) {
        await kv.put('allon:' + gch, '1')
        const g0 = await gset(env, gch); Object.assign(g0, { auto: true, daily: true, welcome: true, spam: true, news: true, weekly: true }); await gsetSave(env, gch, g0)
        const h0 = await ghGet(env, gch); h0.aiw = true; h0.nsfw = true; h0.flood = Object.assign({}, h0.flood, { on: true }); h0.guard = Object.assign({}, h0.guard, { cas: true }); await ghSave(env, gch, h0)
        await kv.put('rdsub:' + gch, '1')
        await tg(env, 'sendMessage', { chat_id: gch, text: '🧪 همه‌ی قابلیت‌های ربات در این گروه روشن شد: جواب خودکار، پیام صبحگاهی، خوش‌آمد (و خوش‌آمد هوشمند)، ضد اسپم و فلود، فیلتر مستهجن، خبر نسخه‌ی تازه، گزارش هفتگی و گزارش روزانه‌ی رادار ساعت ۹.\nبازی‌ها، صدا کردن اعضا و بقیه‌ی دستورها همیشه فعال‌اند؛ فهرستشان: /help\n(کپچای ورود و قفل‌ها روشن نشد تا جلوی عضوها را نگیرد؛ با /panel روشن می‌شود.)' })
        if (gt.startsWith('/allon')) return new Response('ok')
      }
      const reply = gm.reply_to_message && gm.reply_to_message.from && gm.reply_to_message.from.is_bot && /^v2fallbot$/i.test(gm.reply_to_message.from.username || '') ? gm.reply_to_message : null
      const send = async (t, rows, extra) => {
        if (!t) return null
        const r = await sendAnswer(env, gch, t, { rows, extra, replyTo: gm.message_id, thread: gm.is_topic_message ? gm.message_thread_id : 0 })
        await memAdd(gch, '', String(typeof t === 'object' ? t.text : t).replace(/```[\s\S]*?```/g, '[code]'), true, env, 0, who)
        return r
      }
      const s = await gset(env, gch)
      ctx.waitUntil(grpSeen(env, gch, gm.chat.title || '', gm.chat.username || ''))
      // messages that are not answers (daily, news, notices) go to the announcements topic when one is set (/settopic)
      const post = async (text, rows) => {
        const map = await emo(kv), t = String(text).slice(0, 3900)
        const body = Object.assign({ chat_id: gch, text: t, entities: deco(t, map), link_preview_options: { is_disabled: true } }, s.topic ? { message_thread_id: s.topic } : {}, rows ? { reply_markup: kb(rows, map) } : {})
        let r = await tg(env, 'sendMessage', body)
        if (r && !r.ok) { delete body.entities; if (rows) body.reply_markup = kb(rows, {}); r = await tg(env, 'sendMessage', body) }
        return r
      }
      ctx.waitUntil((async () => { for (const id of await delDue(gch)) await tg(env, 'deleteMessage', { chat_id: gch, message_id: id }) })())
      if (gm.left_chat_member) { await proLeft(gctx, gm); await ghLeft(gctx, gm); return new Response('ok') }
      // a welcome for new members (deleted after a minute); captcha, custom welcome and the bots lock first (ghelp.js)
      if (gm.new_chat_members && gm.new_chat_members.length) { await proJoin(gctx, gm); await extraJoin(gctx, gm) }
      if (gm.new_chat_members && gm.new_chat_members.length) await modJoin(gctx, gm).catch(() => {}) // username / photo checks (gmod.js)
      if (gm.new_chat_members && gm.new_chat_members.length) await teamJoin(gctx, gm).catch(() => {}) // newcomer slow mode (gteam.js)
      if (gm.new_chat_members && gm.new_chat_members.length) for (const nu of gm.new_chat_members) if (!nu.is_bot) await n4Join(gctx, gch, nu).catch(() => {}) // VIP welcome (gnext4.js)
      if (gm.new_chat_members && gm.new_chat_members.length) await smartJoin(gctx, gm).catch(() => {}) // round member counts (gsmart.js)
      if (gm.new_chat_members && gm.new_chat_members.length && await ghJoin(gctx, gm)) return new Response('ok')
      if (gm.new_chat_members && gm.new_chat_members.length) {
        if (s.welcome && !gm.new_chat_members.every(x => x.is_bot)) {
          const names = gm.new_chat_members.filter(x => !x.is_bot).map(x => x.first_name).filter(Boolean).slice(0, 5).join('، ')
          const r = await send(`👋 ${names} خوش اومدی!\n⬇️ V2Fall رایگان: v2fall.com\n❓ سؤال داشتی منشنم کن: @v2fallbot`)
          if (r && r.ok) await delLater(gch, r.result.message_id, Date.now() + 60000)
        }
        return new Response('ok')
      }
      if (gf.id && !gf.is_bot) ctx.waitUntil(Promise.all([nameSeen(env, gf), seenIn(env, gch, gf)]).catch(() => {})) // names and usernames seen (ident.js)
      try { const { pornSpam } = await import('../lib/gmod.js'); if (await pornSpam(gctx, gm)) return new Response('ok') } catch (e) { console.log('pornSpam', e && e.message) }
      if (await proPre(gctx, gm)) return new Response('ok') // force-join, federation bans, impersonation (gpro.js)
      if (await ghMessage(gctx, gm)) return new Response('ok') // locks, flood, night mode, filters, #notes, @admin (ghelp.js)
      if (await modMsg(gctx, gm)) return new Response('ok') // too long (gmod.js)
      if (!/^\//.test(String(gm.text || '')) && await scamScan(env, gm).catch(() => false)) return new Response('ok') // 🛡 scam guard, when turned on in /panel (gnext10.js)
      if (await teamMsg(gctx, gm).catch(() => false)) return new Response('ok') // newcomer slow mode (gteam.js)
      if (gt && !gf.is_bot) await plusMsg(gctx, gm).catch(() => false) // after-hours note (gplus.js)
      if (gt && await n4Msg(gctx, gm).catch(() => false)) return new Response('ok') // forbidden word, clock guesses, counting game (gnext4.js)
      if (gt && await n3Msg(gctx, gm).catch(() => false)) return new Response('ok') // card guard, word answers, number war, auction bids (gnext3.js)
      await proPost(gctx, gm) // levels, AI moderation, translation, voice to text, the group's profile (gpro.js; in the background)
      if (await extraMsg(gctx, gm)) return new Response('ok') // word chain and typing race answers, AFK, karma, reactions, pin archive (gextra.js)
      if (await funMsg(gctx, gm)) return new Response('ok') // مشاعره، بیست سؤالی، ریاضی، کلمه‌ی مخفی (gfun.js)
      if (await clubMsg(gctx, gm).catch(() => false)) return new Response('ok') // riddle answers, contest photos, library, sister groups (gclub.js)
      if (await playMsg(gctx, gm).catch(() => false)) return new Response('ok') // flag and taboo answers (gplay.js)
      if (await commMsg(gctx, gm).catch(() => false)) return new Response('ok') // province game answers (gcomm.js)
      if (await quickMsg(gctx, gm).catch(() => false)) return new Response('ok') // mastermind guesses (gquick.js)
      if (await nextMsg(gctx, gm).catch(() => false)) return new Response('ok') // esm-famil, twenty questions, number guess, pantomime (gnext.js)
      if (await bizMsg(gctx, gm).catch(() => false)) return new Response('ok') // food order replies (gbiz.js)
      if (await n2Msg(gctx, gm).catch(() => false)) return new Response('ok') // word building, who-am-i guesses (gnext2.js)
      if (gt && !gt.startsWith('/') && await funNatural(gctx, gm)) return new Response('ok') // «یادم بنداز…», «رسمی کن», «خلاصه», «راسته؟» (gfun.js)
      if (!gt && !gm.photo && !gm.voice && !gm.audio && !gm.document) return new Response('ok')
      const admins = (s.spam || (gm.reply_to_message && !reply && gt.length >= 8)) && gf.id ? await gIsAdmin(env, gch, gf.id) : false
      // anti-spam (a switch, off unless an admin turns it on)
      if (s.spam && !admins && !gf.is_bot) {
        const why = isSpam(gm)
        if (why) {
          await tg(env, 'deleteMessage', { chat_id: gch, message_id: gm.message_id })
          const r = await post(why === 'config' ? `🧹 پیام ${who} پاک شد: لینک کانفیگ در گروه پخش نمی‌شود.` : `🧹 پیام ${who} پاک شد: تبلیغ فروش در گروه مجاز نیست.`)
          if (r && r.ok) await delLater(gch, r.result.message_id, Date.now() + 60000)
          return new Response('ok')
        }
      }
      // an admin answered someone's question: learned for next time
      if (admins && gm.reply_to_message && !reply && !gm.reply_to_message.from?.is_bot && gt.length >= 8)
        ctx.waitUntil(faqLearn(env, gm.reply_to_message.text || gm.reply_to_message.caption || '', gt, who))
      if ((gt || gm.photo || gm.voice || gm.document || gm.sticker) && !gf.is_bot) {
        const rf = gm.reply_to_message && gm.reply_to_message.from, rn = rf ? (rf.is_bot ? 'V2Fall bot' : [rf.first_name, rf.last_name].filter(Boolean).join(' ') || rf.username || '') : ''
        const mt = gt || (gm.photo ? '[عکس]' : gm.voice ? '[پیام صوتی]' : gm.sticker ? '[استیکر ' + (gm.sticker.emoji || '') + ']' : '[فایل ' + ((gm.document && gm.document.file_name) || '') + ']')
        ctx.waitUntil(Promise.all([memAdd(gch, who, mt, false, env, gf.id, rn), gt ? personNote(env, gf.id, gt) : null]).then(() => factsLearn(env, gch)).catch(() => {}))
        if (gt && !gm.sender_chat && !gm.forward_origin && !gm.forward_from_chat && !gf.is_bot) ctx.waitUntil(earsHear(env, gch, gm.chat.title, gt).catch(() => {})) // problems and ideas about our apps (gears.js)
      }
      // the morning brief: on the first message after 9:00 Tehran
      const day = dailyDue(s)
      let dirty = false
      if (day && await once(`daily/${gch}/${day}`, 86400)) { s.lastDaily = day; dirty = true; ctx.waitUntil((async () => { await post(await dailyBrief(env, botText)) })()) }
      // the admins' weekly report, in private (Fridays after 18:00)
      const wk = weeklyDue(s)
      if (wk && await once(`weekly/${gch}/${wk}`, 86400)) {
        s.lastWeek = wk; dirty = true
        ctx.waitUntil((async () => {
          const st = await statGet(env, gch)
          if (!st.q && !st.dn && !st.down) return
          const ids = [...new Set([...(await groupAdmins(env, gch)), ...(admin ? [+admin] : [])])].slice(0, 15)
          for (const id of ids) await tg(env, 'sendMessage', { chat_id: id, text: weeklyText(gm.chat.title || 'گروه', st).slice(0, 3900), link_preview_options: { is_disabled: true } })
          await env.CODES.delete('gstat:' + gch)
        })())
      }
      // a new V2Fall version: said once in the group (the first time only remembered, not said)
      if (gon(s, 'news')) {
        const lv = await latest()
        if (lv && lv.v && s.lastVer !== lv.v && await once(`news/${gch}/${lv.v}`, 86400)) {
          const first = !s.lastVer; s.lastVer = lv.v; dirty = true
          if (!first) ctx.waitUntil(post(`🆕 V2Fall ${lv.v} منتشر شد!\n${lv.notes ? lv.notes.slice(0, 700) + '\n' : ''}⬇️ v2fall.com · @v2fall`, [[['📥', 'فایل اندروید', 'gdl:arm64'], ['⬇️', 'همه‌ی نسخه‌ها', 'url:https://v2fall.com']]]))
        }
      }
      if (dirty) await gsetSave(env, gch, s)
      const cm = gt.match(/^\/(\w+)(@\w+)?\s*(.*)$/s)
      if (cm && cm[2] && !/^@v2fallbot$/i.test(cm[2])) return new Response('ok') // another bot's command
      const cmd = cm ? cm[1].toLowerCase() : ''
      if (cmd === 'v2map') { await v2mapCmd((m, b) => tg(env, m, b), gch, cm ? cm[3] || '' : '', gm.message_id); return new Response('ok') } // V2Fall map pictures (gv2map.js)
      const mentioned = /@v2fallbot/i.test(gt)
      // 28 Dec (owner): the owner or a respected person says «ادامه بده / بدون محدودیت» in a group → no hourly limit there for 24 hours
      if (!cmd && gt && (String(gf.id) === admin || RESPECTED.some(x => String(x.id) === String(gf.id))) && /^(?:(?:وی ?تو ?فال|ربات|@v2fallbot)[،,:]?\s*)?(?:(?:اینجا|این ?جا|این\u200cجا|تو این گروه|در این گروه)\s+)?(?:ادامه بده|ادامه|بدون محدودیت(?: حرف بزن| جواب بده| ادامه بده)?|محدودیت(?:و|رو|را)? بردار|آزاد(?:ه|ی)? (?:جواب بده|حرف بزن))[!.؟?]*$/.test(gt.replace(/@v2fallbot/i, '').trim())) {
        await noLimitSet(env, gch, true)
        await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, allow_sending_without_reply: true, text: 'چشم 🙏 تا ۲۴ ساعت این‌جا بدون محدودیت جواب می‌دهم.' }); return new Response('ok') }
      // 29 Dec (owner): «با صدا بگو» in reply to any text message (the bot's answer or a member's) — read aloud as a voice note
      if (gt && !gf.is_bot && !cmd && gm.reply_to_message && /^(?:با صدا(?: بگو| بخون| بخوان)?|بخونش|بخوانش|صوتیش کن|ویسش کن)[!؟?]*$/.test(gt.replace(/@v2fallbot/gi, '').trim())) { const rt = String(gm.reply_to_message.text || gm.reply_to_message.caption || ''); if (rt.length > 2) { const { voiceReply } = await import('../lib/gtts.js'); ctx.waitUntil(voiceReply(env, gch, rt, gm.reply_to_message.message_id).then(ok => ok ? null : tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, allow_sending_without_reply: true, text: 'الان نتوانستم با صدا بخوانم؛ کمی بعد دوباره امتحان کن.' })).catch(() => {})); return new Response('ok') } }
      // 29 Dec (owner): «متنش» / «خلاصه» in reply to a voice — its text, and a summary when long (gpro.js)
      if (gt && !gf.is_bot && !cmd && gm.reply_to_message && (gm.reply_to_message.voice || gm.reply_to_message.audio || gm.reply_to_message.video_note)) { const vp = await import('../lib/gpro.js'); if (vp.VOICE_ASK.test(gt.replace(/@v2fallbot/gi, '').trim())) { ctx.waitUntil(vp.voiceAsk(gctx, gm).catch(() => {})); return new Response('ok') } }
      // 29 Dec (owner): the weather radar video — «رادار هوا», «رادار بارش», «نقشه‌ی بارون» or /wxradar (a bare «رادار» stays the filtering radar)
      if (gt && !gf.is_bot && !cmd) { const sw = schoolWord(gt); if (sw) { await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, allow_sending_without_reply: true, parse_mode: 'HTML', text: await schoolText(env, sw) }); return new Response('ok') } }
      if (gt && !gf.is_bot && (cmd === 'road' || !cmd)) { const rq = roadWord(gt); if (rq && (cmd === 'road' || roadPoints(rq))) { await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, allow_sending_without_reply: true, parse_mode: 'HTML', text: await roadText(rq) }); return new Response('ok') } }
      if (gt && !gf.is_bot && (cmd === 'wxradar' || (!cmd && wxRadarWord(gt)))) { await wxRadarAnswer(env, gch, gm.message_id, x => tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, allow_sending_without_reply: true, text: x }), gt); return new Response('ok') }
      // 28 Dec (owner: tables still came as text): a table or a prediction («وی تو فال جدول لیگ برتر ایران بگو») goes straight to the picture, before any AI path
      if (!cmd && gt && !gf.is_bot) { const fw0 = footWord(gt); if (fw0 && (fw0[0] === 'table' || fw0[0] === 'pred')) { try { await footAnswer(env, gch, gm.message_id, fw0) } catch (e) { globalThis.__renderLast = { at: new Date().toISOString(), err: 'foot ' + String(e && e.stack || e).slice(0, 300) }; await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, text: 'الان جدول را نتوانستم بیاورم؛ چند دقیقه‌ی دیگر دوباره بپرس.' }) } return new Response('ok') } }
      if (gt && !gf.is_bot) ctx.waitUntil(aliasLearn(env, gch, gt, irCity).catch(() => {})) // a group's own names for places (galias.js)
      if (gt && !gf.is_bot && !cmd) ctx.waitUntil(import('../lib/gcrowd.js').then(x => x.crowdHook(env, gch, gm, irCity)).catch(() => {})) // members' weather reports → the app's map (gcrowd.js, off by default)
      if (cmd === 'alias' && (String(gf.id) === admin || await gIsAdmin(env, gch, gf.id).catch(() => false))) { await tg(env, 'sendMessage', { chat_id: gch, text: await aliasCmd(env, gch, gt.replace(/^\/\w+(@\w+)?\s*/, ''), irCity), reply_parameters: { message_id: gm.message_id, allow_sending_without_reply: true } }); return new Response('ok') }
      { // group management commands, also as Persian words («بن»، «سکوت ۱۰ دقیقه»، «اخطار»، «قوانین»، «پنل»)
        if (cmd === 'help' || (mentioned && /^(راهنما|help|کمک)$/i.test(gt.replace(/@v2fallbot/ig, '').trim()))) { await helpSend(env, gch, gm.is_topic_message ? gm.message_thread_id : 0, cm && cm[3] ? 'home' : 'home'); return new Response('ok') }
        const fc = !cmd ? faCmd(gt) : null
        if (cmd === 'id' || cmd === 'whois' || (fc && fc[0] === 'id') || (!cmd && /^(استعلام|اطلاعات کامل)$/.test(gt))) { await whois(gctx, gm, cmd ? cm[3] || '' : fc ? fc[1] : ''); return new Response('ok') } // ident.js
        if (MORE_CMDS.includes(cmd)) { if (await moreCmd(gctx, gm, cmd, cm[3] || '')) return new Response('ok') }
        if (FUN_CMDS.includes(cmd)) { if (await funCmd(gctx, gm, cmd, cm[3] || '')) return new Response('ok') }
        if (EXTRA_CMDS.includes(cmd)) { if (await extraCmd(gctx, gm, cmd, cm[3] || '')) return new Response('ok') }
        { const xw = !cmd ? (/^زنجیره ?(ی )?(کلمات|کلمه)$/.test(gt) ? 'chain' : /^حدس ?(ایموجی|اموجی)$/.test(gt) ? 'emojimovie' : /^مسابقه ?(ی )?تایپ$/.test(gt) ? 'typing' : '') : ''; if (xw && await extraCmd(gctx, gm, xw, '')) return new Response('ok') } // Persian words for the existing word chain, emoji movie and typing race (gextra.js)
        if (PRO_CMDS.includes(cmd)) { if (await proCmd(gctx, gm, cmd, cm[3] || '')) return new Response('ok') }
        const fm = !cmd ? faMod(gt) : null
        if (MOD_CMDS.includes(cmd) || (fm && (fm[0] === 'kickme' || fm[0] === 'mods' || ((gm.reply_to_message || ['lockgroup', 'unlockgroup'].includes(fm[0])) && await isStaff(env, gch, gf.id, fm[0]))))) { if (await modCmd(gctx, gm, fm ? fm[0] : cmd, fm ? fm[1] : cm[3] || '')) return new Response('ok') } // gmod.js
        if (GH_CMDS.includes(cmd)) { if (await ghCmd(gctx, gm, cmd, cm[3] || '')) return new Response('ok') }
        else if (fc && (fc[0] === 'rules' || fc[0] === 'id' || await isStaff(env, gch, gf.id, fc[0])) && (gm.reply_to_message || ['rules', 'id', 'panel', 'admins'].includes(fc[0]))) { if (await ghCmd(gctx, gm, fc[0], fc[1])) return new Response('ok') }
      }
      if (!cmd && gm.reply_to_message) { const aw = aiWord(gt) // one-word AI helpers on a reply (gai.js); everyday questions («درسته؟»، «این چیه؟») only with a mention
        if (aw && (mentioned || !['fact', 'pic', 'reply'].includes(aw))) { if (await aiHelp(gctx, gm, aw)) return new Response('ok') } }
      { const w5 = !cmd ? n5Word(gt) : null; if (N5_CMDS.includes(cmd) || w5) { if (await n5Cmd(gctx, gm, w5 ? w5[0] : cmd, w5 ? w5[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // round 34 offline tools (gnext5.js)
      { const w4 = !cmd ? n4Word(gt) : null; if (N4_CMDS.includes(cmd) || w4) { if (await n4Cmd(gctx, gm, w4 ? w4[0] : cmd, w4 ? w4[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // ideas 401–700 (gnext4.js)
      if (cmd === 'radar' && /^(on|off|روشن|خاموش)$/i.test((cm && cm[3] || '').trim())) { const on = /^(on|روشن)$/i.test(cm[3].trim()); if (!(await gIsAdmin(env, gch, gf.id))) { await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, text: '⛔ فقط ادمین‌های گروه' }); return new Response('ok') } await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, text: await radarSubCmd(env, gch, on) }); return new Response('ok') } // daily radar report in this group (gnext7.js)
      { // round 37 in groups (gnext9.js): operator status with the radar picture, the score-guess game, a theme code
        const pw = predWord(gt)
        if (pw) { if (!(await gIsAdmin(env, gch, gf.id))) { await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, text: '⛔ فقط ادمین‌های گروه' }); return new Response('ok') }
          await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, text: pw === 'new' ? await predNew(env, gch, gt, gm.reply_to_message && (gm.reply_to_message.text || gm.reply_to_message.caption)) : await predEnd(env, gch, gt) }); return new Response('ok') }
        if (!cmd && gt.length <= 7) { const ok = await predGuess(env, gch, gf, gt).catch(() => null); if (ok) { await tg(env, 'setMessageReaction', { chat_id: gch, message_id: gm.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] }); return new Response('ok') } }
        const ow = !cmd ? opWord(gt) : 0; if (ow) { await opStatus(env, gch, ow); return new Response('ok') }
        const tw = !cmd ? themeWord(gt) : ''; if (tw) { await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, parse_mode: 'HTML', text: await themeMake(env, tw, gf.id) }); return new Response('ok') }
      }
      { const w7 = !cmd ? n7Word(gt) : null; if (w7) { await tg(env, 'sendMessage', { chat_id: gch, reply_to_message_id: gm.message_id, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: await tonight(env, w7[1]) }); return new Response('ok') } }
      { const w3 = !cmd ? n3Word(gt) : null; if (N3_CMDS.includes(cmd) || w3) { if (await n3Cmd(gctx, gm, w3 ? w3[0] : cmd, w3 ? w3[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // ideas 101–400 (gnext3.js)
      { const w2 = !cmd ? n2Word(gt) : null; if (N2_CMDS.includes(cmd) || w2) { if (await n2Cmd(gctx, gm, w2 ? w2[0] : cmd, w2 ? w2[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // ideas 51–100 (gnext2.js)
      { const bw = !cmd ? bizWord(gt) : ''; if (BIZ_CMDS.includes(cmd) || bw) { if (await bizCmd(gctx, gm, bw || cmd, cm ? cm[3] || '' : '')) return new Response('ok') } } // fund, bills, form, exam, food order, fair draw, ranked vote, catalog, kindness, month card, call radar (gbiz.js)
      { const w10 = !cmd || ['predtable', 'predacc', 'wxcity'].includes(cmd) ? n10Word(gt) : null // round 38 (gnext10.js): «چی گفتن؟», the prediction league, the scorecard, a player, the group's city
        if (w10) { if (w10[0] === 'catchup') { if (await clubCmd(gctx, gm, 'catchup', '')) return new Response('ok') } else { await n10Cmd(env, gch, gm, w10, w10[0] === 'wxcity' ? await gIsAdmin(env, gch, gf.id) : false); return new Response('ok') } } }
      { const fw = !cmd ? footWord(gt) : null; if (fw) { await footAnswer(env, gch, gm.message_id, fw); return new Response('ok') } // football: today, tables, a team (gfoot.js)
        if (cmd === 'goals') { await goalsCmd(env, gch, cm ? cm[3] || '' : '', gf.id ? await gIsAdmin(env, gch, gf.id) : false); return new Response('ok') } }
      { const aw2 = !cmd ? alertWord(gt) : null; if (ALERT_CMDS.includes(cmd) || aw2) { if (await alertCmd(gctx, gm, aw2 ? aw2[0] : cmd, aw2 ? aw2[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // conversions, photo text/table/meme/QR, dictionary, quake, outage note, air, group price alert, panic, prayer times… (galert.js)
      { const nw = !cmd ? nextWord(gt) : ''; if (NEXT_CMDS.includes(cmd) || nw) { if (await nextCmd(gctx, gm, nw || cmd, cm ? cm[3] || '' : '')) return new Response('ok') } } // round 32 games (gnext.js)
      { const kw2 = !cmd ? workWord(gt) : null; if (WORK_CMDS.includes(cmd) || kw2) { if (await workCmd(gctx, gm, kw2 ? kw2[0] : cmd, kw2 ? kw2[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // best hours, appointments, my time, star of the week, cake, scams, internet poll (gwork.js)
      { const pw3 = !cmd ? plusWord(gt) : null; if (PLUS_CMDS.includes(cmd) || pw3) { if (await plusCmd(gctx, gm, pw3 ? pw3[0] : cmd, pw3 ? pw3[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // proverbs, verses, habits, century game, away note, outage kit… (gplus.js)
      { const dw = !cmd ? dailyWord(gt) : null; if (dw && dw[0] === 'steps') { if (await moreCmd(gctx, gm, 'checkin', String(dw[1]).replace(/[۰-۹]/g, z => '۰۱۲۳۴۵۶۷۸۹'.indexOf(z)).replace(/[,٬]/g, ''))) return new Response('ok') } else if (DAILY_CMDS.includes(cmd) || dw) { if (await dailyCmd(gctx, gm, dw ? dw[0] : cmd, dw ? dw[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // santa, nowruz, steps, stock, common time, two truths, attendance, sleep (gdaily.js)
      { const kw = !cmd ? createWord(gt) : null; if (kw && (kw[0] !== 'alchemy' || mentioned)) { if (await createCmd(gctx, gm, kw[0], kw[1])) return new Response('ok') } } // names, résumé, suitcase, bedtime story, film, book, anthem, alchemy, caption, improv… (gcreate.js)
      { const qw = !cmd ? quickWord(gt) : null; if (QUICK_CMDS.includes(cmd) || qw) { if (await quickCmd(gctx, gm, qw ? qw[0] : cmd, qw ? qw[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // percent, chart, burn, account safety, wheel, deep question, wrapped, mastermind, horse race (gquick.js)
      { const cw = !cmd ? commWord(gt) : null; if (COMM_CMDS.includes(cmd) || cw) { if (await commCmd(gctx, gm, cw ? cw[0] : cmd, cw ? cw[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // streaks, cities, provinces, radio, story, plant, invoice, trip plan… (gcomm.js)
      { const sw = !cmd ? smartWord(gt) : null; if (SMART_CMDS.includes(cmd) || sw) { if (await smartCmd(gctx, gm, sw ? sw[0] : cmd, sw ? sw[1] : cm ? cm[3] || '' : '')) return new Response('ok') } } // minutes, debate, joke judge, figures, letters, cooking, capsule… (gsmart.js)
      { const lk = !cmd ? linkWord(gt) : '' // «این لینک امنه؟» / «این پیام کلاهبرداریه؟» (glink.js)
        if (lk) { const r0 = gm.reply_to_message, src = r0 ? String(r0.text || r0.caption || '') + ' ' + (r0.entities || r0.caption_entities || []).filter(e => e.url).map(e => e.url).join(' ') : gt
          await tg(env, 'sendMessage', Object.assign({ chat_id: gch, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: await linkHelp(env, gch, src, lk), reply_parameters: { message_id: (r0 || gm).message_id, allow_sending_without_reply: true } }, gm.is_topic_message ? { message_thread_id: gm.message_thread_id } : {})); return new Response('ok') } }
      { const wt = !cmd ? watchWord(gt) : null; if (wt) { await send({ text: (await watchAdd(env, gf.id, wt)) + '\n(اگر ربات را در پیوی استارت نکرده‌ای، اول @v2fallbot را استارت کن.)' }); return new Response('ok') } } // site watch (gwho.js)
      { const ww = !cmd && !gm.reply_to_message ? whoWord(gt) : '' // «مشکل از منه؟» / «اینستا بازه؟» (gwho.js): unmentioned at most once in 5 minutes per group
        if (ww && (mentioned || !(await rlOver('who:' + gch, 1, 300)))) { const r = ww === 'me' ? await whoMe(env, gf.id) : await whoSite(env, +ww.slice(5)); await send({ text: r.text, md: true }, r.rows); return new Response('ok') } }
      { const tw = !cmd && TOPICS_WORD.test(gt.replace(/@v2fallbot/ig, '').trim()); if (TEAM_CMDS.includes(cmd) || tw) { if (await teamCmd(gctx, gm, tw ? 'topics' : cmd, cm ? cm[3] || '' : '')) return new Response('ok') } } // member tags, newcomer slow mode (gteam.js)
      { const lw = !cmd ? lifeWord(gt) : null // «لیست خرید»، «خرج ۲۵۰ هزار ناهار»، /shop /todo /spend /budget /piggy (glife.js)
        if (LIFE_CMDS.includes(cmd) || lw) { if (await lifeCmd(gctx, gm, lw ? lw[0] : cmd, lw ? lw[1] : cm ? cm[3] || '' : '')) return new Response('ok') } }
      { const pw2 = !cmd ? playWord(gt.replace(/@v2fallbot/ig, '')) : '' // more games: /flags, «تا حالا»، «دارت»، «میلیونر»، «تابو» (gplay.js)
        if (PLAY_CMDS.includes(cmd) || pw2) { if (await playCmd(gctx, gm, pw2 || cmd, cm ? cm[3] || '' : '')) return new Response('ok') } }
      { const sw = !cmd ? statsWord(gt.replace(/@v2fallbot/ig, '')) : null // group stats: /top15, «تاپ ۱۵ هفته»، «آمار من» (gstats.js)
        if (STATS_CMDS.includes(cmd) || sw) { if (await statsCmd(gctx, gm, sw ? sw[0] : cmd, sw ? sw[1] : cm ? cm[3] || '' : '')) return new Response('ok') } }
      if (ANON_WORD.test(gt.replace(/@v2fallbot/ig, '').trim())) { if (await anonLink(gctx, gm)) return new Response('ok') } // «لینک ناشناس بهم بده» (ganon.js)
      if (CLUB_CMDS.includes(cmd)) { if (await clubCmd(gctx, gm, cmd, cm ? cm[3] || '' : '')) return new Response('ok') } // round-30 group features (gclub.js)
      if (TOOL_CMDS.includes(cmd) || (mentioned && TOOL_WORD.test(gt.replace(/@v2fallbot/ig, '').trim()))) { if (await toolCmd(gctx, gm, TOOL_CMDS.includes(cmd) ? cmd : 'toolbox', cm ? cm[3] || '' : '')) return new Response('ok') } // the toolbox (gtools.js)
      { // party games and price alerts (gparty.js)
        const pw = mentioned ? partyWord(gt.replace(/@v2fallbot/ig, '')) : ''
        if (PARTY_CMDS.includes(cmd) || pw) { if (await partyCmd(gctx, gm, pw || cmd, cm ? cm[3] || '' : '')) return new Response('ok') }
        if (!cmd && ALERT_Q.test(gt)) { if (await partyCmd(gctx, gm, 'alert', gt)) return new Response('ok') }
      }
      if (GAME_CMDS.includes(cmd) || (mentioned && GAME_WORD.test(gt.replace(/@v2fallbot/ig, '').trim()))) { // games (games.js)
        if (await gameCmd(gctx, gm, GAME_CMDS.includes(cmd) ? cmd : 'games', cm ? cm[3] || '' : '')) return new Response('ok')
      }
      const radarQ = cmd === 'radar' || cmd === 'qat' || cmd === 'status' ? (cm[3] || '') : (mentioned ? gt.replace(/@v2fallbot/i, '').trim() : null)
      const opHit = radarQ != null && AL_OPS.find(x => radarQ && (ISP[x] || []).some(n => String(n).toLowerCase() === radarQ.toLowerCase()))
      if (cmd === 'radar' || cmd === 'qat' || cmd === 'status' || opHit || (radarQ != null && /^(رادار|radar|وضعیت|قطعی)$/i.test(radarQ))) {
        const now = Date.now(), gl = FLOOD.get('g' + gch) || { t: 0 }
        if (now - gl.t < 60000) return new Response('ok') // at most once a minute per group
        FLOOD.set('g' + gch, { t: now })
        const q = String(radarQ || '').toLowerCase()
        const a = AL_OPS.find(x => q && (ISP[x] || []).some(n => String(n).toLowerCase().includes(q)))
        const body = env.STATS ? (a ? await botOpText(env.STATS, a, false) : await botText(env.STATS, false)) : '📡 v2fall.com/radar'
        await send(String(body).slice(0, 3900) + '\n\n📡 v2fall.com/radar')
        return new Response('ok')
      }
      // long-term memory: «@v2fallbot یادت باشه …» adds a fact; /memory shows it, /forget [word] removes (admins)
      { const bare = gt.replace(/@v2fallbot/ig, '').replace(NAME, '').replace(/^[\s،,:]+/, '')
        if ((mentioned || reply || NAME.test(gt)) && REMEMBER.test(bare)) { await factAdd(env, gch, who, bare, gf.id); await botCount(env, ['remember']); await send(/[\u0600-\u06ff]/.test(bare) ? '✅ یادم می‌ماند.' : '✅ I will remember that.'); return new Response('ok') } }
      if (cmd === 'memory' || cmd === 'forget') {
        if (!(await gIsAdmin(env, gch, gf.id))) { await send('⛔ فقط ادمین‌های گروه.'); return new Response('ok') }
        if (cmd === 'forget') { const n = await factsForget(env, gch, (cm[3] || '').trim()); await send(n === -1 ? '🧹 همه‌ی حافظه‌ی بلندمدت این گروه پاک شد.' : `🧹 ${n.toLocaleString('fa-IR')} مورد پاک شد.`); return new Response('ok') }
        const [f, k] = await Promise.all([factsGet(env, gch), knowGet(env, gch)])
        const body = (f.length ? '🧠 چیزهایی که از این گروه و آدم‌هایش یادم مانده:\n' + f.map(x => '• ' + factShow(x)).join('\n') : '') + (k.length ? '\n\n💡 چیزهایی که گروه فهمیده:\n' + k.map(x => '• ' + x).join('\n') : '')
        await send(body ? body.trim().slice(0, 3700) + '\n\nپاک کردن: /forget کلمه (یا /forget برای همه، با تاریخچه)' : '🧠 هنوز چیزی یادم نمانده؛ کم‌کم از گفتگوها یاد می‌گیرم، یا بگو «@v2fallbot یادت باشه …».')
        return new Response('ok')
      }
      if (cmd === 'down') { // a crowd outage report: «/down ایرانسل», or buttons
        const fl = FLOOD.get('d' + gf.id) || 0
        if (Date.now() - fl < 300000) return new Response('ok') // once in 5 minutes per person
        FLOOD.set('d' + gf.id, Date.now())
        const q = (cm[3] || '').trim().toLowerCase()
        const a = q ? AL_OPS.find(x => (ISP[x] || []).some(n => String(n).toLowerCase().includes(q))) : (await personGet(env, gf.id)).op
        if (a) await downReport(gch, gm.message_id, a, gf, gm.is_topic_message ? gm.message_thread_id : 0)
        else await send('📶 قطعی کدام اپراتور را گزارش می‌دهی؟', downButtons())
        return new Response('ok')
      }
      if (cmd === 'settopic') { // admins: where the daily brief and the news go, in a group with topics
        if (!(await gIsAdmin(env, gch, gf.id))) { await send('⛔ فقط ادمین‌های گروه.'); return new Response('ok') }
        s.topic = gm.is_topic_message ? gm.message_thread_id : 0; await gsetSave(env, gch, s)
        await send(s.topic ? '📌 از این به بعد پیام صبحگاهی، خبر نسخه‌ی تازه و اطلاعیه‌ها در همین تاپیک می‌آید.' : '📌 اطلاعیه‌ها در تاپیک اصلی می‌آید.')
        return new Response('ok')
      }
      if (cmd === 'auto' || cmd === 'settings') { // group admins only
        if (!(await gIsAdmin(env, gch, gf.id))) { await send('⛔ فقط ادمین‌های گروه.'); return new Response('ok') }
        if (cmd === 'auto') { s.auto = /^(on|روشن|1)$/i.test((cm[3] || '').trim()); await gsetSave(env, gch, s); await env.CODES.delete(autoKey(gch)) }
        const v = settingsView(s); await send(v.text, v.rows)
        return new Response('ok')
      }
      if (['version', 'new', 'guide', 'help', 'summary'].includes(cmd)) { await send(await groupCommand(env, cmd, cm[3] || '', gch)); return new Response('ok') }
      // «send the Android file» (with a mention or replying to the bot): the stored build itself, not a link
      if ((mentioned || reply) && /(فایل|اپ|apk|دانلود|نصبی|بفرست|نسخه)/i.test(gt) && /(اندروید|android|apk|ویندوز|windows|exe|مک|mac|لینوکس|linux|بفرست|دانلود)/i.test(gt) && !/[؟?]\s*$/.test(gt.replace(/@v2fallbot/i, '').trim()) || /^(فایل|apk)\s*(اندروید)?\s*(رو|را)?\s*بفرست/i.test(gt.replace(/@v2fallbot/i, '').trim())) {
        await sendFile(gch, gm.message_id, /ویندوز|windows|exe/i.test(gt) ? 'win' : /مک|mac/i.test(gt) ? (/intel|اینتل/i.test(gt) ? 'macintel' : 'macarm') : /لینوکس|linux/i.test(gt) ? 'deb' : /اندروید ?۶|android ?6|قدیمی/i.test(gt) ? 'a6' : 'arm64')
        return new Response('ok')
      }
      const media = mediaOf(gm)
      const voiceToBot = reply && (gm.voice || gm.audio || gm.photo || (gm.document && media))
      let ask = mentioned || (reply && (gt || voiceToBot))
      // someone names V2Fall (in any spelling) without a mention: a reaction; a question or a problem also gets an answer
      if (!ask && gt && !cmd && !gf.is_bot && NAME.test(gt)) {
        // every message gets its reaction (a person at most once in 20 seconds); a group that allows only some reactions gets one it allows
        const emoji = nameReaction(gt), rk = 'r' + gch + ':' + gf.id, rl = FLOOD.get(rk) || 0
        if (Date.now() - rl > 20000) {
          FLOOD.set(rk, Date.now())
          ctx.waitUntil((async () => {
            for (const e of [emoji, '❤', '👍', '🔥']) {
              const r = await tg(env, 'setMessageReaction', { chat_id: gch, message_id: gm.message_id, reaction: [{ type: 'emoji', emoji: e }] })
              if (r && r.ok) await botCount(env, ['react'])
              if (!r || r.ok || !/REACTION_INVALID|REACTIONS?_/i.test(r.description || '')) break
            }
          })())
        }
        // a question or a problem: a full answer; anything else (praise, a passing word): a short warm reply, at most once a minute per group
        if (((emoji === '👀' || emoji === '🫡') && gt.length > 6 && gt.length < 600) || (media && (gm.photo || gm.document)) || DEEP_Q.test(gt)) ask = true
        // a request in any form (بگو، بده، بفرست، چنده، آب و هوا…) is a question too; only praise or a passing word gets the short reply
        else if (gt.length > 8 && emoji !== '❤' && /بگو|بده|بفرست|بنویس|بساز|پیدا کن|حساب کن|ترجمه|توضیح|چند|چنده|کجا|کی |کیه|چیه|چی |چطور|چجوری|آیا|هوا|دما|قیمت|ساعت|تاریخ|معنی|tell|give|send|write|what|how|who|where|when|why|which/i.test(gt)) ask = true
        else if (gt.length > 3 && gt.length < 600 && Date.now() - (FLOOD.get('c' + gch) || 0) > 60000) { FLOOD.set('c' + gch, Date.now()); ask = 'casual' }
      }
      if (!ask && gt && !cmd && s.auto && !(gm.reply_to_message && !gm.reply_to_message.from?.is_bot) && !gf.is_bot && looksLikeQuestion(gt)) ask = 'auto'
      if (ask && u.__muted) ask = false
      if (ask) {
        ctx.waitUntil(noteUse(env, tg, admin, gf, gm.chat).catch(() => {}))
        ctx.waitUntil((async () => {
          await tg(env, 'sendChatAction', { chat_id: gch, action: 'typing' })
          if (!media && priceAsk(gt)) { await tg(env, 'sendMessage', Object.assign({ chat_id: gch, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: await priceCard(gt), reply_parameters: { message_id: gm.message_id, allow_sending_without_reply: true } }, gm.is_topic_message ? { message_thread_id: gm.message_thread_id } : {})); return } // gold, coins, dollar: a direct card
          const a = await groupAnswer(env, { chat: gch, user: gf.id || 0, who, text: gt, replyText: reply ? reply.text || '' : '', media, seller: !!s.seller, casual: ask === 'casual', auto: ask === 'auto', quoted: mentioned && !reply && gm.reply_to_message ? (gm.reply_to_message.text || gm.reply_to_message.caption || '') : '' })
          if (!a) { if (ask === true) await tg(env, 'sendMessage', { chat_id: gch, text: 'الان سرویس‌های هوش مصنوعی‌ام شلوغ‌اند و جواب نرسید؛ چند دقیقه‌ی دیگر دوباره بپرس 🙏', reply_parameters: { message_id: gm.message_id, allow_sending_without_reply: true } }); return } // 28 Dec: never silence on a direct question
          const d = { chat: gch, toName: who, replyTo: gm.message_id, thread: gm.is_topic_message ? gm.message_thread_id : 0 }
          d.origin = new URL(ctx.request.url).origin
          await deliver(env, d, a)
        })())
      }
      return new Response('ok');
    }
    const m = u.message; if (!m || !m.chat || m.chat.type !== 'private') return new Response('ok');
    { // quiz questions from people (games.js): /addq, the designers' table, and the 5-line question after the wizard
      let qt = String(m.text || ''); const qc = (qt.match(/^\/([a-z]+)/i) || [])[1];
      if (qc === 'vip' && m.chat.type === 'private' && String(m.from.id) === admin) { await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', text: await vipCmd(env, qt.replace(/^\/\w+(@\w+)?/, '')) }); return new Response('ok') }
      // /fix with a screenshot (the caption of the picture, or a reply to one): the picture is read and added to the request
      if (m.from && String(m.from.id) === String(env.TELEGRAM_ADMIN_ID) && m.chat.type === 'private' && ((m.photo && /^\/fix\b/i.test(m.caption || '')) || (/^\/fix\b/i.test(qt) && m.reply_to_message && m.reply_to_message.photo))) {
        const ph = m.photo || m.reply_to_message.photo, ask0 = String(m.photo ? m.caption : qt).replace(/^\/\w+(@\w+)?/, '').trim()
        ctx.waitUntil((async () => { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🖼 دارم عکس را می‌خوانم…' }); const shot = await shotText(env, ph); await fixStart(env, m.chat.id, (ask0 || 'مشکلی که در این عکس دیده می‌شود را درست کن') + (shot ? '\n\nWHAT THE SCREENSHOT SHOWS (read by a vision model):\n' + shot : ''), hopVia(env, new URL(request.url).origin)) })().catch(e => tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🔧 نشد: ' + String(e.message || e).slice(0, 200) })))
        return new Response('ok')
      }
      if (await anonPrivate(gctx, m)) return new Response('ok'); // the anonymous link: /start nl_…, the message, the answers (ganon.js)
      if (await commPrivate(gctx, m)) return new Response('ok');
      if (await bizPrivate(gctx, m)) return new Response('ok');
      if (await n3Private(gctx, m)) return new Response('ok');
      { const w5 = qt.startsWith('/') ? null : n5Word(qt); if (w5 && await n5Cmd(gctx, m, w5[0], w5[1])) return new Response('ok') } // gnext5.js in private
      { const w4 = qt.startsWith('/') ? (['every', 'pantry', 'grow', 'stars'].includes(qc) ? [qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')] : null) : n4Word(qt); if (w4 && await n4Cmd(gctx, m, w4[0], w4[1])) return new Response('ok') } // gnext4.js in private // «three good things» answers (gnext3.js)
      { const w7 = qt.startsWith('/') ? null : n7Word(qt); if (w7) { await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: await tonight(env, w7[1]) }); return new Response('ok') } }
      if (qc === 'radarpic' && String(m.from.id) === admin) { await postWithChart(env, m.chat.id, '🖼 نمونهٔ تصویر هشدار رادار (فقط برای تو)', 44244, 'preview'); return new Response('ok') } // a look at the alert picture
      if (qc === 'invitetop' && String(m.from.id) === admin) { await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: await inviteTop(env) }); return new Response('ok') }
      { const w3 = qt.startsWith('/') ? (['med', 'water', 'stretch', 'eyes', 'quit'].includes(qc) ? [qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')] : null) : n3Word(qt); if (w3 && await n3Cmd(gctx, m, w3[0], w3[1])) return new Response('ok') } // gnext3.js in private
      { const w2 = qt.startsWith('/') ? null : n2Word(qt); if (w2 && ['buyop', 'dlnow', 'data', 'radarmonth', 'fake', 'mathkid'].includes(w2[0]) && await n2Cmd(gctx, m, w2[0], w2[1])) return new Response('ok') } // gnext2.js in private // forms and exams in private (gbiz.js)
      if (!qt.startsWith('/') && bizWord(qt) === 'calls') { await bizCmd(gctx, m, 'calls', ''); return new Response('ok') }
      if (await alertPrivate(gctx, m)) return new Response('ok');
      { const aw2 = qt.startsWith('/') ? (ALERT_CMDS.includes(qc) ? [qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')] : null) : alertWord(String(m.text || m.caption || '')); if (aw2 && aw2[0] !== 'panic' && aw2[0] !== 'profile' && await alertCmd(gctx, m, aw2[0], aw2[1])) return new Response('ok') } // galert.js in private
      if (!qt.startsWith('/') && nextWord(qt) === 'shah') { await nextCmd(gctx, m, 'shah', ''); return new Response('ok') } // gnext.js in private
      { const kw2 = qt.startsWith('/') ? (qc === 'netvote' ? ['netvote', ''] : null) : workWord(qt); if (kw2 && ['besthour', 'bp', 'sugar', 'health', 'scams', 'netvote'].includes(kw2[0]) && await workCmd(gctx, m, kw2[0], kw2[1])) return new Response('ok') } // gwork.js in private
      { const pw3 = qt.startsWith('/') ? null : plusWord(qt); if (pw3 && ['proverb', 'verse', 'outagekit', 'cleanup', 'thermo'].includes(pw3[0]) && await plusCmd(gctx, m, pw3[0], '')) return new Response('ok') } // gplus.js in private
      { const dw = qt.startsWith('/') ? (['nowruz', 'stock'].includes(qc) ? [qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')] : null) : dailyWord(qt); if (dw && ['nowruz', 'stock', 'sleep'].includes(dw[0]) && await dailyCmd(gctx, m, dw[0], dw[1])) return new Response('ok') } // gdaily.js in private
      { const kw = qt.startsWith('/') ? null : createWord(String(m.text || m.caption || '')); if (kw && await createCmd(gctx, m, kw[0], kw[1])) return new Response('ok') } // gcreate.js in private
      { const qw = qt.startsWith('/') ? null : quickWord(qt); const pq = qw && ['percent', 'chart', 'tgsafe', 'hacked', 'wheel', 'deepq'].includes(qw[0]) ? qw : ['wheel', 'deepq'].includes(qc) ? [qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')] : null; if (pq && await quickCmd(gctx, m, pq[0], pq[1])) return new Response('ok') } // gquick.js in private // three-words and 1–10 score links (gcomm.js)
      { const cw = qt.startsWith('/') ? null : commWord(qt); const pc = ['mywords', 'myscore'].includes(qc) ? [qc, ''] : cw && ['w3link', 'r10link', 'invoice', 'tripplan'].includes(cw[0]) ? cw : null; if (pc && await commCmd(gctx, m, pc[0], pc[1])) return new Response('ok') }
      if (m.reply_to_message && aiWord(qt)) { if (await aiHelp(gctx, m, aiWord(qt))) return new Response('ok'); } // the same helpers in private (gai.js)
      { const sw = qt.startsWith('/') ? null : smartWord(qt); if (sw || qc === 'capsule') { if (await smartCmd(gctx, m, sw ? sw[0] : 'capsule', sw ? sw[1] : qt.replace(/^\/\w+(@\w+)?\s*/, ''))) return new Response('ok') } } // gsmart.js in private
      { const lk = qt.startsWith('/') ? '' : linkWord(qt); if (lk) { const r0 = m.reply_to_message, src = r0 ? String(r0.text || r0.caption || '') + ' ' + (r0.entities || r0.caption_entities || []).filter(e => e.url).map(e => e.url).join(' ') : qt
          await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: await linkHelp(env, m.chat.id, src, lk) }); return new Response('ok') } } // link and scam check (glink.js)
      if (m.chat.type === 'private' && !qt.startsWith('/')) { // round 37 in private (gnext9.js)
        const mw = mornWord(qt); if (mw) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: await mornSet(env, m.chat.id, mw) }); return new Response('ok') }
        const cl = cfgWord(qt); if (cl) { await tg(env, 'sendMessage', { chat_id: m.chat.id, link_preview_options: { is_disabled: true }, text: cfgCheck(cl) }); return new Response('ok') }
        const ow = opWord(qt); if (ow) { await opStatus(env, m.chat.id, ow); return new Response('ok') }
        const tw = themeWord(qt); if (tw) { await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', text: await themeMake(env, tw, m.from.id) }); return new Response('ok') }
      }
      { const fw = qt.startsWith('/') || m.chat.type !== 'private' ? 0 : fixWord(qt); if (fw) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: await fixAdd(env, m.from.id, fw) }); return new Response('ok') } } // «خبرم کن ایرانسل درست شد» (gnext8.js)
      { const wt = qt.startsWith('/') ? null : watchWord(qt); if (wt) { await sendAnswer(env, m.chat.id, { text: await watchAdd(env, m.from.id, wt) }); return new Response('ok') } } // «وقتی اینستا باز شد خبرم کن» (gwho.js)
      { const ww = qt.startsWith('/') ? '' : whoWord(qt); if (ww) { const r = ww === 'me' ? await whoMe(env, m.from.id) : await whoSite(env, +ww.slice(5)); await sendAnswer(env, m.chat.id, { text: r.text, md: true }, { rows: r.rows }); return new Response('ok'); } } // «مشکل از منه؟» / «اینستا بازه؟» (gwho.js)
      // invite friends to the bot: /invite gives a personal link; a new user who starts with it counts for the inviter
      if (m.chat.type === 'private' && (qc === 'invite' || /^(دعوت|لینک دعوت|دعوت دوستان)$/.test(qt.trim()))) {
        const n = +(await kv.get('ref:n:' + m.from.id) || 0), badge = n >= 25 ? '🥇 سفیر طلایی' : n >= 10 ? '🥈 سفیر نقره‌ای' : n >= 3 ? '🥉 سفیر برنزی' : ''
        const link = 'https://t.me/v2fallbot?start=ref_' + m.from.id
        await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: `🤝 <b>دوستانت را دعوت کن</b>\n\nلینک مخصوص تو:\n${link}\n\n👥 تا حالا ${String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])} نفر با لینک تو آمده‌اند${badge ? '\n🏅 ' + badge : ''}\n\n🥉 ۳ نفر: سفیر برنزی · 🥈 ۱۰ نفر: سفیر نقره‌ای · 🥇 ۲۵ نفر: سفیر طلایی`, reply_markup: { inline_keyboard: [[{ text: '📤 فرستادن برای دوستان', url: 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent('🤖 ربات V2Fall: فیلترشکن رایگان، رادار فیلترینگ و کلی ابزار') }]] } })
        await inviteCard(env, m.chat.id, m.from.id, n) // a QR card of the same link, for a story (gnext8.js)
        return new Response('ok')
      }
      if (m.chat.type === 'private' && /^\/start\s+ref_\d{3,15}$/.test(qt.trim())) { m.text = '/start'; qt = '/start' } // counted before the join check (above)
      if (/^\/start\s+wdl_/.test(qt)) { await wordleStart(env, m, qt.split(/\s+/)[1]); return new Response('ok'); } // Persian wordle (gparty.js)
      if (CLUB_CMDS.includes(qc)) { await clubCmd(gctx, m, qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')); return new Response('ok'); } // gclub.js in private (catchup, azan, club)
      if (qc === 'dnd') { await modCmd(gctx, m, 'dnd', qt.replace(/^\/\w+(@\w+)?\s*/, '')); return new Response('ok') } // quiet hours for mention alerts (gmod.js)
      { const lw = qc ? null : lifeWord(qt); if (LIFE_CMDS.includes(qc) || lw) { if (await lifeCmd(gctx, m, lw ? lw[0] : qc, lw ? lw[1] : qt.replace(/^\/\w+(@\w+)?\s*/, ''))) return new Response('ok') } } // glife.js in private
      if (TOOL_CMDS.includes(qc) || TOOL_WORD.test(qt.trim())) { await toolCmd(gctx, m, TOOL_CMDS.includes(qc) ? qc : 'toolbox', qt.replace(/^\/\w+(@\w+)?\s*/, '').replace(TOOL_WORD, '')); return new Response('ok'); } // the toolbox (gtools.js)
      if (PARTY_CMDS.includes(qc)) { await partyCmd(gctx, m, qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')); return new Response('ok'); }
      if (qt && !qt.startsWith('/') && await wordleGuess(env, m)) return new Response('ok');
      if (qt && !qt.startsWith('/') && ALERT_Q.test(qt)) { await partyCmd(gctx, m, 'alert', qt); return new Response('ok'); }
      if (qc === 'addq' || /^\/start\s+addq\b/.test(qt)) { await addqStart(gctx, m.chat.id, m.from.id); return new Response('ok'); }
      if (qc === 'designers') { await gameCmd(gctx, m, 'designers', ''); return new Response('ok'); }
      if (/^\/start\s+gpanel\b/.test(qt) || qc === 'gpanel') { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🖥 پنل کامل مدیریت گروه‌هایت: همه‌ی کلیدها، قفل‌ها و اخطارها در یک صفحه. فقط گروه‌هایی که در آن‌ها ادمینی نشان داده می‌شوند.', reply_markup: { inline_keyboard: [[{ text: '🖥 باز کردن پنل', web_app: { url: 'https://dl.v2fall.com/gpanel/' } }]] } }); return new Response('ok') } // 28 Dec: the web panel (functions/gp)
      if (/^\/start\s+newfed\b/.test(qt)) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🌐 برای ساختن فدراسیون بنویس:\n/newfed اسم دلخواه\n\nمثلاً: /newfed گروه‌های من' }); return new Response('ok'); }
      if (qc === 'id' || qc === 'whois' || /^(آیدی|ایدی|استعلام)$/.test(qt.trim())) { await whois(gctx, m, qt.replace(/^\/\w+(@\w+)?\s*/, '').replace(/^(آیدی|ایدی|استعلام)$/, '')); return new Response('ok'); }
      if (String(m.from.id) === admin && m.forward_origin && !m.document && await feedForward(env, m)) return new Response('ok'); // the owner forwards a post for his channel (feed.js)
      // a V2Fall log file sent to the bot in private: the support assistant reads it and says what went wrong and what to do
      // (the same as «report a problem» in the app; secrets are scrubbed in diagnoseReport)
      if (m.chat.type === 'private' && m.document && /\.(log|txt)$/i.test(m.document.file_name || '') && (m.document.file_size || 0) < 2e6) {
        if (await rlOver('logdx:' + m.from.id, 4, 3600)) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '⏳ برای هر نفر ساعتی ۴ لاگ بررسی می‌شود؛ کمی بعد دوباره بفرست.' }); return new Response('ok') }
        await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🔎 لاگ رسید؛ دارم بررسی می‌کنم… (حدود یک دقیقه)' })
        ctx.waitUntil((async () => {
          let log = ''; try { const f = await tg(env, 'getFile', { file_id: m.document.file_id }); if (f && f.ok) log = await (await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`)).text() } catch (e) {}
          if (!log) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '⚠️ فایل خوانده نشد؛ دوباره بفرست یا از اپ «گزارش مشکل» را بزن.' }); return }
          const v = (log.match(/V2Fall[ /v]*(\d+\.\d+(?:\.\d+)?)/i) || [])[1] || ''
          const a = await diagnoseReport(env, { log: log.slice(-60000), msg: m.caption || '', ver: v, plat: /android/i.test(log) ? 'android' : /windows/i.test(log) ? 'windows' : '', state: '', proto: '', asn: '', cc: '' }).catch(() => '')
          await tg(env, 'sendMessage', { chat_id: m.chat.id, text: a ? '🤖 ' + a : '⚠️ الان نتوانستم بررسی کنم؛ لاگ را در گروه پشتیبانی بفرست.', link_preview_options: { is_disabled: true } })
        })())
        return new Response('ok')
      }
      let webHelp = false; if (qc === 'web' && String(m.from.id) !== admin && m.chat.type === 'private') { try { webHelp = (JSON.parse(await kv.get('adm:help') || '[]') || []).some(h => String(h.id) === String(m.from.id)) } catch (e) {} } // a support helper added by the owner
      if (qc === 'web' && (String(m.from.id) === admin || webHelp) && m.chat.type === 'private') { // one-time login link for the web panel (functions/adm)
        const t = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
        await kv.put('adm:t:' + t, JSON.stringify({ uid: String(m.from.id), role: webHelp ? 'help' : 'owner' }), { expirationTtl: 600 })
        await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🔐 لینک ورود به پنل وب (یک‌بارمصرف، ۱۰ دقیقه):', reply_markup: { inline_keyboard: [[{ text: '🖥 ورود به پنل', url: selfOrigin(request) + '/adm?t=' + t }]] } })
        return new Response('ok')
      }
      // /weather: Arvan Weather inside Telegram (a mini app in private chats, a link in groups)
      if (qc === 'weather' || qc === 'hava' || qc === 'havashenasi') { const AWU = 'https://meisamodin.github.io/arvan-weather/'; await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🌤️ Arvan Weather — هواشناسی دقیق از ترکیب ۷ مدل جهانی، هشدار رنگی، رادار و هوش مصنوعی هوا.\nرایگان؛ اندروید، ویندوز و داخل همین تلگرام.', reply_markup: { inline_keyboard: [[m.chat.type === 'private' ? { text: '🌤️ باز کردن هواشناسی', web_app: { url: AWU } } : { text: '🌤️ باز کردن هواشناسی', url: AWU }], [{ text: '📥 دانلود اپ', url: AWU }]] } }); return new Response('ok'); }
      if (qc === 'wxpost' && String(m.from.id) === admin) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: await wxPostCmd(env, m.chat.id, qt.replace(/^\/\w+(@\w+)?/, '')) }); return new Response('ok'); }
      if (String(m.from.id) === admin && m.chat.type === 'private' && !qc && isFixReply(m) && qt.trim().length >= 4) { ctx.waitUntil(fixStart(env, m.chat.id, qt, hopVia(env, new URL(request.url).origin)).catch(e => tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🔧 نشد: ' + String(e.message || e).slice(0, 200) }))); return new Response('ok') }
      if (qc === 'fix' && String(m.from.id) === admin && m.chat.type === 'private' && qt.replace(/^\/\w+(@\w+)?/, '').trim().length < 4) { ctx.waitUntil(fixMenu(env, m.chat.id).catch(e => tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🔧 نشد: ' + String(e.message || e).slice(0, 200) }))); return new Response('ok') }
      if (qc === 'fix' && String(m.from.id) === admin && m.chat.type === 'private') { const ask = qt.replace(/^\/\w+(@\w+)?/, ''); ctx.waitUntil(fixStart(env, m.chat.id, ask, hopVia(env, new URL(request.url).origin)).catch(e => tg(env, 'sendMessage', { chat_id: m.chat.id, text: '🔧 نشد: ' + String(e.message || e).slice(0, 200) }))); return new Response('ok'); }
      if ((qc === 'guide' || qc === 'owner') && String(m.from.id) === admin && m.chat.type === 'private') { await guideSend(env, m.chat.id); return new Response('ok'); }
      if (qc === 'rule' && String(m.from.id) === admin) { await ruleCmd(env, m.chat.id, qt.replace(/^\/\w+(@\w+)?/, '')); return new Response('ok'); }
      if (qc === 'ears' && String(m.from.id) === admin) { await earsCmd(env, m.chat.id, qt.replace(/^\/\w+(@\w+)?\s*/, '')); return new Response('ok') }
      if ((qc === 'me' || qc === 'backup' || qc === 'restore') && String(m.from.id) === admin && m.chat.type === 'private') {
        if (qc === 'me') await tg(env, 'sendMessage', { chat_id: m.chat.id, text: await meText(env), parse_mode: 'HTML' })
        else if (qc === 'backup') await backupSend(env, m.chat.id)
        else await restoreFrom(env, m.chat.id, m.reply_to_message && m.reply_to_message.document)
        return new Response('ok')
      }
      { const w10 = !qc || qc === 'predacc' ? n10Word(qt) : null; if (w10 && ['acc', 'player'].includes(w10[0])) { await n10Cmd(env, m.chat.id, m, w10, false); return new Response('ok') } } // the scorecard and a player in private (gnext10.js)
      { const fw = !qc ? footWord(qt) : null; if (fw) { await footAnswer(env, m.chat.id, m.message_id, fw); return new Response('ok') } }
      if (qc === 'week' && String(m.from.id) === admin) { await weekReport(env, m.chat.id); return new Response('ok') }
      if ((qc === 'parts' || qc === 'selftest') && String(m.from.id) === admin) { if (qc === 'selftest') await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '⏳ دارم خودم را امتحان می‌کنم…' }); await tg(env, 'sendMessage', { chat_id: m.chat.id, text: qc === 'parts' ? await partsBoard(env) : await selfTest(env), link_preview_options: { is_disabled: true } }); return new Response('ok'); }
      if (qc === 'heal' && String(m.from.id) === admin) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: await healReport(env), link_preview_options: { is_disabled: true } }); return new Response('ok'); }
      if (qc === 'health' && String(m.from.id) === admin) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: await healthText(env), parse_mode: 'HTML', link_preview_options: { is_disabled: true } }); return new Response('ok'); }
      if (qc === 'feed' && String(m.from.id) === admin) { await feedCmd(env, m.chat.id, qt.replace(/^\/\w+(@\w+)?\s*/, '')); return new Response('ok'); }
      if (MORE_CMDS.includes(qc)) { await moreCmd(gctx, m, qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')); return new Response('ok'); }
      if (FUN_CMDS.includes(qc)) { await funCmd(gctx, m, qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')); return new Response('ok'); }
      if (qt && !qt.startsWith('/') && await funNatural(gctx, m)) return new Response('ok'); // reminders and «رسمی کن» in private (gfun.js)
      if (['mygroups', 'newfed', 'fedinfo'].includes(qc)) { await proCmd(gctx, m, qc, qt.replace(/^\/\w+(@\w+)?\s*/, '')); return new Response('ok'); }
      if (await proPrivate(gctx, m)) return new Response('ok');
      if (await addqText(gctx, m)) return new Response('ok');
    }
    const chat = m.chat.id, text = String(m.text || m.caption || '').trim(), isAdmin = admin && String(chat) === admin;
    const now = Date.now(), fl = FLOOD.get(chat) || { t: now, n: 0 }; if (now - fl.t > 60000) { fl.t = now; fl.n = 0; } fl.n++; FLOOD.set(chat, fl);
    if (fl.n > 30) return new Response('ok');
    if (m.from && !m.from.is_bot) ctx.waitUntil(botUser(env, m.from.id).catch(() => {}));

    { // an admin's answer to a 👎 (see gans: above)
      const ga = text && await kv.get('gans:w:' + chat)
      if (ga && text === '/cancel') { await kv.delete('gans:w:' + chat); await say(env, chat, 'لغو شد.'); return new Response('ok') }
      if (ga && !text.startsWith('/')) {
        const { g, mid } = JSON.parse(ga), f = await fbGet(env, g, mid) || {}
        await kv.delete('gans:w:' + chat)
        const r = await tg(env, 'sendMessage', { chat_id: g, reply_to_message_id: f.qm || +mid, allow_sending_without_reply: true, text: ('✍️ جواب ادمین (' + (from.first_name || '') + '):\n' + text).slice(0, 3900), link_preview_options: { is_disabled: true } })
        const learned = f.q ? await faqTeach(env, f.q, text, from.first_name || 'admin') : false
        await say(env, chat, r && r.ok ? '✅ در گروه گذاشته شد' + (learned ? ' و ربات یادش گرفت.' : '.') : '⚠️ نتوانستم در گروه بفرستم (شاید ربات دیگر آنجا نیست).')
        return new Response('ok')
      }
    }
    if (/^\/myid\b/.test(text)) { await say(env, chat, (isEn(lang) ? '🆔 Your numeric ID: ' : '🆔 آیدی عددی شما: ') + chat); return new Response('ok'); }
    if (isAdmin) {
      // a file forwarded from a channel: that channel becomes the file store, and this file is what /download sends
      const fo = m.forward_origin && m.forward_origin.type === 'channel' ? { chat: m.forward_origin.chat.id, id: m.forward_origin.message_id } : m.forward_from_chat ? { chat: m.forward_from_chat.id, id: m.forward_from_message_id } : null;
      if (fo && m.document) {
        const k = kindOf(m.document.file_name);
        if (!k) { await say(env, chat, '❓ اسم این فایل شبیه فایل‌های V2Fall نیست؛ ذخیره نشد.'); return new Response('ok'); }
        await storeFile(kv, k, fo); await kv.put('tg:store', String(fo.chat));
        await say(env, chat, `✅ ${KIND_FA[k]} ذخیره شد؛ کاربران از ربات و مینی‌اپ همین را می‌گیرند.\n\n📦 این کانال انبار فایل‌ها شد: از این به بعد هر فایل جدیدی که در آن آپلود کنی، ربات خودش برمی‌دارد.`); return new Response('ok');
      }
      // a premium emoji pack link (t.me/addemoji/NAME): take every emoji of the pack at once
      const pk = text.match(/t\.me\/addemoji\/([A-Za-z0-9_]+)/);
      if (pk) {
        const r = await tg(env, 'getStickerSet', { name: pk[1] });
        if (!r.ok || !r.result) { await say(env, chat, '❌ این پک پیدا نشد.'); return new Response('ok'); }
        const map = await emo(kv); let n = 0;
        for (const st of r.result.stickers || []) if (st.custom_emoji_id && st.emoji) { const k = st.emoji.replace(/\uFE0F/g, ''); if (!map['__set:' + k]) { map[st.emoji] = st.custom_emoji_id; map[k] = st.custom_emoji_id; map['__set:' + k] = 1; n++; } }
        for (const k of Object.keys(map)) if (k.startsWith('__set:')) delete map[k];
        await kv.put('tg:emoji', JSON.stringify(map)); EMO = map;
        await say(env, chat, `✅ ${n} ایموجی پرمیوم از پک «${r.result.title}» ذخیره شد. /start را بزن و ببین.`, BACK); return new Response('ok');
      }
      if (/^\/emoji_reset\b/.test(text)) { await kv.put('tg:emoji', '{}'); EMO = {}; await say(env, chat, '✅ ایموجی‌ها به حالت عادی برگشت.'); return new Response('ok'); }
      const ce = (m.entities || []).filter(e => e.type === 'custom_emoji');
      if (ce.length && !m.reply_to_message) {
        const map = await emo(kv), src = String(m.text || '');
        for (const e of ce) { const ch = src.substr(e.offset, e.length); map[ch] = e.custom_emoji_id; map[ch.replace(/️/g, '')] = e.custom_emoji_id; }
        await kv.put('tg:emoji', JSON.stringify(map)); EMO = map;
        await say(env, chat, `✅ ${ce.length} ایموجی پرمیوم ذخیره شد. از این به بعد ربات از این‌ها استفاده می‌کند.`, BACK); return new Response('ok');
      }
      // /broadcast as a reply to any message → that message goes to everyone who started the bot
      if (/^\/botstats\b/.test(text)) { await say(env, chat, (await botStatsText(env)).slice(0, 4000)); return new Response('ok') }
      if (/^\/aidebug\b/.test(text)) { // which AI keys are set (names only, never values) and why reading a picture last failed
        const keys = ['OPENAI_KEY', 'DEEPSEEK_KEY', 'GEMINI_KEY', 'GROQ_KEY', 'CEREBRAS_KEY', 'OPENROUTER_KEY', 'MISTRAL_KEY', 'GITHUB_MODELS_KEY', 'SAMBANOVA_KEY', 'NVIDIA_KEY', 'HF_TOKEN', 'COHERE_KEY', 'BASETEN_KEY', 'ZAI_KEY', 'DASHSCOPE_KEY', 'SCALEWAY_KEY', 'VERCEL_AI_KEY'].map(k => (env[k] ? '✅ ' : '⬜️ ') + k).join('\n')
        const v = await kv.get('dbg:vision'), jl = await kv.get('dbg:job'), ed = await kv.get('dbg:edit')
        const me = await tg(env, 'getMe', {}).catch(() => null), all = me && me.ok && me.result.can_read_all_group_messages
        let hist = ''
        try { const h = env.STATS && await env.STATS.prepare('SELECT COUNT(*) n, COUNT(DISTINCT chat) c FROM gmsg').first(); if (h) hist = `\n🗂 تاریخچه‌ی ذخیره‌شده: ${(+h.n).toLocaleString('fa-IR')} پیام از ${(+h.c).toLocaleString('fa-IR')} چت` } catch (e) {}
        await say(env, chat, `👁 دیدن همه‌ی پیام‌های گروه: ${all ? '✅ روشن (Privacy خاموش است)' : '⬜️ نه — در BotFather: /setprivacy ← @v2fallbot ← Disable، بعد ربات را یک بار از گروه بیرون و دوباره اضافه کن'}${hist}\n\n🧪 کلیدهای هوش مصنوعی:\n${keys}\n${env.AI ? '✅' : '⬜️'} Workers AI\n\n🖼 آخرین خطای خواندن عکس:\n${v ? v.slice(0, 2500) : 'خطایی ثبت نشده'}\n\n🔁 بررسی دوباره:\n${jl || 'خطایی ثبت نشده'}\n\n🪄 آخرین خطای ادیت عکس:\n${ed ? ed.slice(0, 1500) : 'خطایی ثبت نشده'}`)
        return new Response('ok')
      }
      if (/^\/groups\b/.test(text)) { // every group the bot is in, with members, questions and last activity
        const l = await grpList(env), on = l.filter(g => !g.gone), off = l.filter(g => g.gone)
        await Promise.all(on.slice(0, 40).map(async g => { const r = await tg(env, 'getChatMemberCount', { chat_id: g.id }).catch(() => null); if (r && r.ok) g.n = r.result; else if (r && !r.ok && /not found|kicked|forbidden/i.test(r.description || '')) g.gone = 1 }))
        const live = on.filter(g => !g.gone).sort((a, b) => (b.n || 0) - (a.n || 0))
        const fa = n => Number(n || 0).toLocaleString('fa-IR'), ago = t => { if (!t) return '—'; const m = Math.floor((Date.now() / 1000 - t) / 60); return m < 60 ? fa(m) + ' دقیقه پیش' : m < 1440 ? fa(Math.floor(m / 60)) + ' ساعت پیش' : fa(Math.floor(m / 1440)) + ' روز پیش' }
        const lines = live.map((g, i) => `${fa(i + 1)}. ${g.u ? '🌐' : '🔒'} ${g.t || g.id}${g.u ? ' (@' + g.u + ')' : ' (خصوصی)'}\n   👥 ${fa(g.n)} · ❓ ${fa(g.q)} سؤال · ${g.role === 'administrator' ? '🛡 ادمین · ' : g.role ? '👤 عضو · ' : ''}آخرین پیام ${ago(g.at)}`)
        const head = `📊 ربات در ${fa(live.length)} گروه است (🌐 ${fa(live.filter(g => g.u).length)} عمومی · 🔒 ${fa(live.filter(g => !g.u).length)} خصوصی) · 👥 ${fa(live.reduce((a, g) => a + (g.n || 0), 0))} نفر · ❓ ${fa(live.reduce((a, g) => a + (g.q || 0), 0))} سؤال جواب داده`
        let out = head + '\n\n' + (lines.join('\n') || 'هنوز در هیچ گروهی نیست (یا از بعد از این آپدیت پیامی در گروه‌ها نیامده).') + (off.length ? `\n\n➖ بیرون آمده: ${off.map(g => g.t || g.id).slice(0, 10).join('، ')}` : '')
        for (let i = 0; i < out.length; i += 3900) await say(env, chat, out.slice(i, i + 3900))
        return new Response('ok')
      }
      if (/^\/broadcast\b/.test(text)) {
        if (!m.reply_to_message) { await say(env, chat, '📣 روی پیامی که می‌خواهی برای همه برود «ریپلای» بزن و بنویس /broadcast'); return new Response('ok'); }
        const job = JSON.parse(await kv.get('tg:bc') || 'null');
        if (job && !job.done && Date.now() - job.t < 3600e3) { await say(env, chat, `⏳ یک ارسال همگانی در جریان است (${job.sent} فرستاده شد).`); return new Response('ok'); }
        await kv.put('tg:bc', JSON.stringify({ from: chat, msg: m.reply_to_message.message_id, cursor: '', sent: 0, failed: 0, t: Date.now() }));
        await say(env, chat, '📣 ارسال همگانی شروع شد؛ آخرش گزارش می‌دهم.');
        ctx.waitUntil(fetch(new URL('/tgbc', request.url), { method: 'POST', headers: { 'X-Bc': await secretOf(env.TELEGRAM_BOT_TOKEN) } }));
        return new Response('ok');
      }
      if (/^\/stats\b/.test(text)) {
        const k = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
        await kv.put('st:k:' + k, '1', { expirationTtl: 600 });
        await say(env, chat, '📊 لینک ورود به صفحهٔ آمار (یک‌بارمصرف، ۱۰ دقیقه اعتبار؛ برای کسی نفرستید):', [[['📊', 'باز کردن آمار', 'url:' + selfOrigin(request) + '/stats?k=' + k, 'primary']]]); return new Response('ok');
      }
      // /rvdel <id>: take an approved review down
      { const dm = text.match(/^\/rvdel\s+([a-z0-9]{8})/); if (dm) { const l = await rvList(kv), n = l.length, r = l.filter(x => x.id !== dm[1]); await rvSave(kv, r); await say(env, chat, n > r.length ? '🗑 برداشته شد.' : 'پیدا نشد.'); return new Response('ok'); } }
      if (/^\/rvlist\b/.test(text)) { const l = await rvList(kv); await say(env, chat, l.length ? l.slice(0, 30).map(r => r.id + ' · «' + r.text.slice(0, 80) + '»').join('\n') : 'هنوز نظری منتشر نشده.'); return new Response('ok'); }
      if (/^\/users\b/.test(text)) { let n = 0, c; do { const l = await kv.list({ prefix: 'tgu:', cursor: c }); n += l.keys.length; c = l.list_complete ? null : l.cursor; } while (c); await say(env, chat, `👥 ${n} نفر ربات را Start کرده‌اند.`); return new Response('ok'); }
      const rm = text.match(/^\/r\s+R?-?([A-Z0-9]{6})/i);
      if (rm) { const r = await kv.get('r:' + rm[1].toUpperCase()); await say(env, chat, r ? JSON.stringify(JSON.parse(r), null, 1).slice(0, 4000) : 'پیدا نشد'); return new Response('ok'); }
      { // a reply to an in-app problem report ("🐞 R-XXXXXX" or its log file): shown in that user's app, no Telegram needed
        const q = m.reply_to_message, rid = q && ((String(q.text || q.caption || '').match(/^🐞 R-([A-Z0-9]{6})/) || [])[1] || ((q.document && q.document.file_name || '').match(/^R-([A-Z0-9]{6})\.txt$/) || [])[1]);
        if (rid && text && !text.startsWith('/')) {
          const rep = await kv.get('r:' + rid);
          if (!rep) { await say(env, chat, 'این گزارش پیدا نشد (بیش از ۳۰ روز گذشته).'); return new Response('ok'); }
          let a = []; try { a = JSON.parse(await kv.get('ra:' + rid) || '[]'); } catch (e) {}
          a.push({ t: Date.now(), text: text.slice(0, 2000) }); await kv.put('ra:' + rid, JSON.stringify(a.slice(-10)), { expirationTtl: 30 * 86400 });
          await say(env, chat, '✅ جواب ذخیره شد؛ دفعهٔ بعد که کاربر برنامه را باز کند، در برنامه‌اش نشان داده می‌شود (از نسخهٔ ۱۲۱ به بعد).');
          return new Response('ok');
        }
      }
      const rq = m.reply_to_message, rt = rq && ((String(rq.text || rq.caption || '').match(/#u(\d+)/) || [])[1] || await kv.get('tg:fw:' + rq.message_id));
      if (rt) { await tg(env, 'copyMessage', { chat_id: +rt, from_chat_id: chat, message_id: m.message_id }); await say(env, chat, '✅ فرستاده شد'); return new Response('ok'); }
      if (/^\/emoji\b/.test(text)) { await say(env, chat, '✨ دو راه:\n\n۱) لینک یک پک ایموجی پرمیوم را بفرست (مثل t.me/addemoji/…) — همهٔ ایموجی‌هایش یک‌جا ذخیره می‌شود.\n\n۲) یا یک پیام با ایموجی‌های پرمیوم بفرست، هر کدام جای یکی از این‌ها:\n👋 🛡 🚀 📥 🩺 📚 🌐 🐞 🌍 📢 🔎 ⚠️ ✅ ❌ 💡 🔒 ⚡ ✍️ 📱 💻 ✨ 🏠 ☁️ 🛟 🧹 🔑 📊 🎮 🎬 🆔 🔗 ✉️ ℹ️'); return new Response('ok'); }
    }
    if (text && !text.startsWith('/')) { const sw = schoolWord(text); if (sw) { await tg(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: await schoolText(env, sw) }); return new Response('ok') } }
    if (text) { const rq = roadWord(text); if (rq && (/^\/road\b/.test(text) || roadPoints(rq))) { await tg(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: await roadText(rq) }); return new Response('ok') } }
    if (text && (/^\/wxradar\b/.test(text) || (!text.startsWith('/') && wxRadarWord(text)))) { await wxRadarAnswer(env, chat, 0, x => tg(env, 'sendMessage', { chat_id: chat, text: x }), text); return new Response('ok') }
    if (text && !text.startsWith('/') && await kv.get('rv:w:' + chat)) {
      await kv.delete('rv:w:' + chat);
      const clean = rvClean(text), en = isEn(lang);
      if (clean.length < 8) { await say(env, chat, en ? 'That is a bit short; tap «Write a review» again.' : 'کمی کوتاه است؛ دوباره «نظر بده» را بزن.', [[['✍️', 'نظر بده', 'rv:w']], ...BACK], lang); return new Response('ok'); }
      const id = Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, '0')).join('');
      await kv.put('rv:p:' + id, JSON.stringify({ text: clean, l: en ? 'en' : 'fa', t: Date.now(), chat }), { expirationTtl: 7 * 86400 });
      if (admin) await tg(env, 'sendMessage', { chat_id: admin, text: '💬 نظر تازه برای سایت (بی‌نام منتشر می‌شود):\n\n«' + clean + '»', reply_markup: { inline_keyboard: [[{ text: '✅ انتشار', callback_data: 'rva:' + id, style: 'success' }, { text: '🗑 رد', callback_data: 'rvd:' + id, style: 'danger' }]] } });
      await say(env, chat, en ? '💙 Thanks! We will read it and put it on the site soon.' : '💙 ممنون! می‌خوانیمش و به‌زودی در سایت می‌گذاریم.', BACK, lang);
      return new Response('ok');
    }
    const cmd = (text.match(/^\/([a-z]+)/i) || [])[1];
    if (/^v2map$/i.test(cmd || '')) { const ar = (String(text).match(/^\/v2map(?:@\w+)?\s*(.*)$/is) || [])[1] || ''; await v2mapCmd((mm, b) => tg(env, mm, b), chat, ar, m && m.message_id); return new Response('ok') }
    { // a custom amount: "/donate 300", or a plain number right after the "custom amount" button
      const dn = String(text).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,،٬\s]/g, '');
      const dm = dn.match(/^\/donate(\d+)$/i) || (/^\d+$/.test(dn) && await kv.get('don:w:' + chat) ? [0, dn] : null);
      if (dm) { const n = Math.min(Math.max(parseInt(dm[1], 10) || 0, 1), 10000); await kv.delete('don:w:' + chat); await invoice(env, chat, n, lang); return new Response('ok'); }
    }
    if (cmd === 'donate' || /^\/start\s+donate\b/.test(text)) { await sayT(chat, 'donate', [...DONATE_KB, ...BACK]); return new Response('ok'); }
    if (/^\/start\s+hk\b/.test(text)) { await say(env, chat, '✅ آماده‌ای! برگرد به گروه و در بازی حکم «✋ می‌آم» را بزن؛ کارت‌هایت همین‌جا می‌آید. 🃏'); return new Response('ok'); }
    if (cmd === 'help' || /^\/start\s+help\b/.test(text) || text === 'راهنما') { await helpSend(env, chat, 0, 'home'); return new Response('ok'); }
    if (cmd === 'start') { await menu(chat); return new Response('ok'); }
    if (cmd === 'download') { await download(env, chat, lang); return new Response('ok'); }
    if (cmd === 'radar') { await radar(env, chat, lang); return new Response('ok'); }
    if (cmd === 'reviews' || /^\/start\s+reviews?\b/.test(text)) { await reviews(env, chat, lang); return new Response('ok'); }
    if (cmd === 'guide') { await sayT(chat, 'guide', GUIDE_KB); return new Response('ok'); }
    if (cmd && T[cmd]) { await sayT(chat, cmd, BACK); return new Response('ok'); }
    // config links are not taken, stored or forwarded — for privacy; the app tests them on the user's own internet
    if (/\b(vless|vmess|trojan|ss|ssr|hy2|hysteria2?|tuic|wireguard|wg|socks|anytls|mdv|dnstt):\/\/\S+/i.test(text) || /\/(sub|api\/sub)\//i.test(text)) {
      await say(env, chat, isEn(lang) ? '🔒 For your privacy the bot does not take config or subscription links (and did not keep this one). To test a config, use "Ping test" in the V2Fall app — it checks it on your own internet.'
        : '🔒 برای حفظ حریم خصوصی، ربات لینک کانفیگ یا اشتراک نمی‌گیرد (این یکی هم ذخیره یا فرستاده نشد). برای تست کانفیگ، در برنامهٔ V2Fall «تست پینگ» بزن؛ روی اینترنت خودت تستش می‌کند.', BACK, lang);
      return new Response('ok');
    }
    if (cmd === 'memory' || cmd === 'forget') { if (cmd === 'forget') { await factsForget(env, chat, text.replace(/^\/forget\s*/, '')); await say(env, chat, '🧹 پاک شد.') } else { const f = await factsGet(env, chat); await say(env, chat, f.length ? '🧠 ' + f.map(x => '• ' + factShow(x)).join('\n').slice(0, 3800) : '🧠 هنوز چیزی یادم نمانده.') } return new Response('ok') }
    // 28 Dec: in private too — /goals on استقلال (or «یادآوری بازی‌های استقلال»): the team's games here, an hour before
    // each one, the line-ups, the goals and the final score
    { const gm2 = /^\/goals(?:@\w+)?\s*(.*)$/i.exec(text || '') || /^(?:یادآوری|اعلان|خبر)(?:ی)? بازی(?:‌| )?(?:های|ها)? (.{2,30})$/.exec(text || '')
      if (gm2) { const { goalsCmd } = await import('../lib/gfoot.js'); await goalsCmd(env, chat, /^\//.test(text) ? gm2[1] : 'on ' + gm2[1], true); return new Response('ok') } }
    if (cmd) { await menu(chat); return new Response('ok'); }
    // a person who asked for support (the menu button or words like «پشتیبانی») reaches the admin as before;
    // everything else is answered by the assistant, with a button to hand it to a human
    const toHuman = (await kv.get('sup:w:' + chat)) || /^(پشتیبانی|ادمین|اپراتور انسانی|support|admin)(\s|$|[.!؟?])|(با|به) (ادمین|پشتیبانی|پشتیبان|آدم|انسان)|human|real person/i.test(text)
    if (toHuman) await kv.delete('sup:w:' + chat)
    if (!toHuman && REMEMBER.test(text)) { await factAdd(env, chat, (m.from && m.from.first_name) || '', text, chat); await say(env, chat, /[\u0600-\u06ff]/.test(text) ? '✅ یادم می‌ماند.' : '✅ I will remember that.'); return new Response('ok') }
    const askAI = !toHuman && (text || m.photo || m.voice || m.audio || (m.document && mediaOf(m)))
    if (askAI) {
      const who = [m.from && m.from.first_name].filter(Boolean).join(' ')
      ctx.waitUntil((async () => {
        await tg(env, 'sendChatAction', { chat_id: chat, action: m.photo || m.document ? 'upload_document' : 'typing' })
        const rq = m.reply_to_message
        if (text && !mediaOf(m) && priceAsk(text)) { await tg(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: await priceCard(text) }); return } // gold, coins, dollar: a direct card
        const a = await groupAnswer(env, { chat, user: chat, who, text, replyText: rq && rq.from && rq.from.is_bot ? (rq.text || '') : '', media: mediaOf(m), quoted: rq && !(rq.from && rq.from.is_bot) ? (rq.text || rq.caption || '') : '' })
        if (!a) return
        const d = { chat, replyTo: m.message_id, human: admin && !isAdmin ? m.message_id : 0, en: isEn(lang) }
        await memAdd(chat, who, text || (m.photo ? '[عکس]' : m.voice ? '[پیام صوتی]' : '[فایل]'), false, env, chat)
        d.origin = new URL(ctx.request.url).origin
        await deliver(env, d, a); await memAdd(chat, '', String(typeof a === 'object' ? a.text : a).replace(/```[\s\S]*?```/g, '[code]'), true, env, 0, who)
        if (m.voice) try { const { voiceReply } = await import('../lib/gtts.js'); await voiceReply(env, chat, typeof a === 'object' ? a.text : a, m.message_id) } catch (e) {} // talked to → talks back (28 Dec)
        await factsLearn(env, chat).catch(() => {})
      })())
      return new Response('ok')
    }
    if (admin && !isAdmin) {
      const who = [m.from && m.from.first_name, m.from && m.from.username ? '@' + m.from.username : ''].filter(Boolean).join(' ');
      // support without storing anything: the message goes to the admin with the user's id in it (#u123);
      // the admin's reply to that message is sent back to that id
      const tag = `👤 ${who || 'کاربر'} #u${chat}`;
      if (m.text) await tg(env, 'sendMessage', { chat_id: admin, text: `${tag}\n\n${m.text}`.slice(0, 4096) });
      else await tg(env, 'copyMessage', { chat_id: admin, from_chat_id: chat, message_id: m.message_id, caption: `${tag}${m.caption ? '\n\n' + m.caption : ''}`.slice(0, 1024) });
      await say(env, chat, '✉️ پیامت به پشتیبانی رسید؛ جواب همین‌جا می‌آید.', BACK, lang);
    } else if (!isAdmin) await menu(chat);
  } catch (e) { await oops(env, 'tg', e, u) } // never silent: the person hears «try again», the owner hears about it
  return new Response('ok');
}
export const onRequestGet = () => new Response('V2Fall bot');

// 28 Dec (owner screenshot): inline weather sent the raw English data block meant for the AI. Turn that block into a short
// Persian card instead (now + the next 3 days), never the instructions or the per-model line.
function wxBrief(data) {
  const L = String(data || '').split('\n'), fa = x => String(x).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/-/g, '−')
  const place = ((L[0] || '').match(/\) for (.+?)\. Answer/) || [])[1] || ''
  const now = L.find(l => l.startsWith('NOW:')), out = []
  if (!now) return ''
  const n = now.match(/NOW: (-?\d+|\?)°C \(feels (-?\d+|\?)°C\), ([^,]*), humidity (\d+|\?)%, wind (\d+|\?) km\/h, gusts (\d+|\?)/)
  out.push('🌤 هوای ' + (place || 'اینجا') + ' (آروان هواشناسی)')
  if (n) out.push(`🌡 الان ${fa(n[1])}° (احساس ${fa(n[2])}°) ${n[3] ? '· ' + n[3] : ''}\n💧 رطوبت ${fa(n[4])}٪ · 💨 باد ${fa(n[5])} (تند‌باد ${fa(n[6])}) کیلومتر`)
  const aq = L.find(l => l.startsWith('AIR QUALITY:')), a = aq && aq.match(/US AQI (\d+)/)
  if (a) out.push('🌫 شاخص هوا ' + fa(a[1]))
  const days = L.filter(l => /^\d{4}-\d{2}-\d{2}:/.test(l)).slice(0, 3), names = ['امروز', 'فردا', 'پس‌فردا']
  days.forEach((l, i) => { const m = l.match(/^[\d-]+: (-?\d+|\?)–(-?\d+|\?)°C, ([^,]*), rain ([\d.]+) mm.*?snow ([\d.]+) cm, gusts (\d+)/); if (!m) return
    const r = +m[4], sn = +m[5]
    if (/نم‌نم/.test(m[3]) && r >= 2) m[3] = r < 5 ? 'باران سبک' : r < 15 ? 'باران' : 'باران شدید' // 28 Dec: «نم‌نم» with 6 mm read as a contradiction; the amount names it
    out.push(`📅 ${names[i]}: ${fa(m[1])}° تا ${fa(m[2])}°${m[3] ? ' · ' + m[3] : ''}${sn >= 0.5 ? ' · ❄️ ' + fa(sn.toFixed(0)) + ' سانت برف' : r >= 0.5 ? ' · 🌧 ' + fa(r.toFixed(1)) + ' میلی‌متر' : ''}${+m[6] >= 40 ? ' · 💨 ' + fa(m[6]) : ''}`) })
  out.push('📱 جزئیات ساعتی، رادار و هشدارها در اپ آروان هواشناسی')
  return out.join('\n')
}
