// 🔎 «این لینک امنه؟» and 📩 «این پیام کلاهبرداریه؟» — reply to a message (or send the link with the question).
// The link check is rules only (look-alike and fake government/bank addresses, punycode, raw IPs, APK downloads,
// shorteners followed to where they lead); the message check adds the known Iranian scam patterns and a short AI
// opinion. No lookups of people or phone numbers.
import { runChain } from './llm.js'
import { rlOver } from './rl.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export function linkWord(t) {
  const s = String(t || '').replace(/@\w+/g, ' ').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim()
  if (/(این )?لینک(ه)? (امنه|سالمه|مطمئنه|خطرناکه|کلاهبرداریه|فیشینگه)[؟?]?$|is this link safe/i.test(s)) return 'link'
  if (/(این )?(پیام|پیامک|اس ?ام ?اس|متن)(ه)? (کلاهبرداریه|کلاه ?برداریه|فیشینگه|واقعیه|راسته|درسته|امنه)[؟?]?$|is this (a )?scam/i.test(s)) return 'scam'
  return ''
}

const SHORT = /^(bit\.ly|tinyurl\.com|t\.ly|cutt\.ly|is\.gd|rebrand\.ly|goo\.su|s\.id|ow\.ly|shorturl\.at|rb\.gy|tiny\.cc|b2n\.ir|yun\.ir|l1nk\.dev|t2m\.io)$/i
const BADTLD = /\.(xyz|top|click|zip|mov|icu|tk|ml|ga|cf|gq|buzz|monster|rest|cyou|cfd|sbs|lol|quest|bond|live|online|site|store|fun|space)$/i
// official addresses people imitate, and the words used to imitate them
const OFFICIAL = [[/shaparak|شاپرک/i, /(^|\.)shaparak\.ir$/], [/adliran|(^|[.-])sana([.-]|$)|eblagh|ebl[a4]gh|justice|(^|[.-])adl([.-]|$)/i, /(^|\.)adliran\.ir$|(^|\.)eadl\.ir$/], [/yaraneh|yarane|sahamedalat|edalat|refah/i, /(^|\.)(my\.gov\.ir|samanehsahamedalat\.ir|refah\.ir)$/],
  [/epolice|khalafi|rahvar|(^|[.-])police([.-]|$)/i, /(^|\.)(police\.ir|epolice\.ir|rahvar120\.ir)$/], [/bankmellat|bank-?melli|banksepah|tejaratbank|bank-?saderat|parsian-?bank|bank-?maskan|keshavarzi/i, /(^|\.)(bankmellat\.ir|bmi\.ir|banksepah\.ir|bsi\.ir|tejaratbank\.ir|refah-bank\.ir|bpi\.ir|sb24\.ir|parsian-bank\.ir|ba24\.ir|bki\.ir|bank-maskan\.ir)$/],
  [/digikala|divar|snapp|torob|sheypoor/i, /(^|\.)(digikala\.com|divar\.ir|snapp\.ir|snapp\.taxi|torob\.com|sheypoor\.com)$/], [/instagram|telegram|whatsapp|google|apple|paypal/i, /(^|\.)(instagram\.com|telegram\.org|t\.me|whatsapp\.com|google\.com|apple\.com|paypal\.com)$/]]

async function follow(u) { // a shortener: where does it really go (HEAD-ish, no body)
  try { const r = await fetch(u, { method: 'GET', redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(4000) }); const l = r.headers.get('location'); return l ? new URL(l, u).href : '' } catch (e) { return '' }
}
export async function checkLink(raw) {
  let u; try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'http://' + raw) } catch (e) { return null }
  const flags = [], h = u.hostname.toLowerCase()
  let host = h, path = u.pathname + u.search, hops = []
  if (SHORT.test(h)) { let cur = u.href; for (let i = 0; i < 3; i++) { const n = await follow(cur); if (!n) break; hops.push(n); cur = n } if (hops.length) { const f = new URL(hops[hops.length - 1]); host = f.hostname.toLowerCase(); path = f.pathname + f.search; flags.push(['🟡', `لینک کوتاه‌شده است؛ در واقع به <code>${esc(host)}</code> می‌رود`]) } else flags.push(['🟡', 'لینک کوتاه‌شده است و مقصدش معلوم نیست'] ) }
  if (/^xn--|\.xn--/.test(host)) flags.push(['🔴', 'آدرس با حروف شبیه‌سازی‌شده (punycode)؛ ترفند رایج برای جعل سایت‌ها'])
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) flags.push(['🔴', 'به‌جای اسم سایت، آی‌پی خام است'])
  if (u.username || /@/.test(raw.split('?')[0].replace(/^https?:\/\//, ''))) flags.push(['🔴', 'علامت @ در آدرس؛ مرورگر قسمت قبل از @ را نادیده می‌گیرد'])
  if (BADTLD.test(host)) flags.push(['🟡', `دامنه‌ی ارزان و پرسوءاستفاده (${esc(host.split('.').pop())})`])
  if (host.split('.').length > 4) flags.push(['🟡', 'زیردامنه‌های زیاد؛ اسم سایت واقعی آخر آدرس است'])
  if (/\.apk(\?|$)/i.test(path)) flags.push(['🔴', 'فایل نصبی اندروید (APK)؛ کلاهبرداری‌های «ابلاغیه» و «یارانه» همین‌طوری گوشی را آلوده می‌کنند'])
  OFFICIAL.some(([word, real], i) => { if (!word.test(host) || real.test(host)) return false; flags.push([i < 5 ? '🔴' : '🟡', `اسم یک سایت شناخته‌شده را دارد ولی خود آن سایت نیست (<code>${esc(host)}</code>)`]); return true })
  if (u.protocol === 'http:' && !SHORT.test(h) && /pay|login|bank|verify|ورود|پرداخت/i.test(path)) flags.push(['🟡', 'صفحه‌ی ورود یا پرداخت بدون https'])
  const red = flags.some(f => f[0] === '🔴'), yellow = flags.length && !red
  return { host, flags, verdict: red ? '🔴 <b>خطرناک به نظر می‌رسد</b> — بازش نکن و اطلاعات کارت یا رمز وارد نکن.' : yellow ? '🟡 <b>با احتیاط</b> — نشانه‌ی قطعی کلاهبرداری نیست ولی موارد زیر را ببین.' : '🟢 <b>نشانه‌ی خطری پیدا نشد</b> — باز هم رمز و کد یک‌بار مصرف را هیچ‌جا نده.' }
}

// common Iranian scam patterns in messages
export const SCAM = [[/ابلاغیه|اخطاریه|شکایت(ی)? .*ثبت شد|سامانه ثنا/, 'پیام «ابلاغیه» با لینک — ابلاغیه‌ی واقعی فقط در adliran.ir و سامانه‌ی ثنا دیده می‌شود، نه با لینک پیامکی'],
  [/یارانه|سهام عدالت|کالابرگ|واریز (شد|می ?شود).*(لینک|کلیک)/, 'وعده‌ی یارانه، سهام عدالت یا کالابرگ با لینک'], [/جایزه|برنده (شد|شدید|شده)|قرعه ?کشی|هدیه .*(دریافت|کلیک)/, 'برنده شدن در قرعه‌کشی‌ای که در آن شرکت نکرده‌ای'],
  [/کد (تایید|تأیید|فعال ?سازی|یک ?بار)|رمز (دوم|پویا)|cvv2|کد ?ملی.*(بفرست|ارسال)/i, 'درخواست کد تأیید، رمز دوم یا CVV2 — هیچ بانک و سازمانی این‌ها را نمی‌خواهد'],
  [/جریمه|خلافی|قطع (برق|گاز|آب|خط)|مسدود (می ?شود|خواهد شد)|ظرف \d+ ?(ساعت|روز)/, 'ترساندن با جریمه، قطع خدمات یا مهلت کوتاه'], [/اشتباهی (واریز|کارت به کارت)|پول.*اشتباه.*برگردون/, 'ترفند «اشتباهی واریز کردم، برگردان»'],
  [/سرمایه ?گذاری|سود (روزانه|تضمینی|ماهانه)|درآمد (دلاری|میلیونی|تضمینی)|ارز دیجیتال.*(سود|تضمین)/, 'سود تضمینی و درآمد سریع'], [/\.apk\b|نصب (برنامه|اپ)|دانلود (برنامه|اپلیکیشن)/i, 'درخواست نصب برنامه از لینک']]
export const urlsOf = t => (String(t || '').match(/(?:https?:\/\/|www\.)[^\s<>"'،]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:ir|com|net|org|xyz|top|click|info|me|io|co|ly|gd|link|site|online|live|shop|store|app)(?:\/[^\s<>"'،]*)?/gi) || []).slice(0, 3)

// the text to answer; t = the message being checked, kind 'link' | 'scam'
export async function linkHelp(env, chat, t, kind) {
  const urls = urlsOf(t)
  if (kind === 'link' && !urls.length) return '🔎 لینکی پیدا نکردم. روی پیامی که لینک دارد ریپلای کن و بنویس «این لینک امنه؟»'
  const L = []
  for (const x of urls) { const r = await checkLink(x); if (!r) continue; L.push(`🔗 <code>${esc(r.host)}</code>\n${r.verdict}` + (r.flags.length ? '\n' + r.flags.map(f => `${f[0]} ${f[1]}`).join('\n') : '')) }
  if (kind === 'link') return '🔎 <b>بررسی لینک</b>\n\n' + L.join('\n\n') + '\n\n<i>بررسی خودکار است و قطعی نیست؛ در شک، آدرس رسمی را خودت تایپ کن.</i>'
  const hits = SCAM.filter(([r]) => r.test(t)).map(x => x[1])
  let ai = ''
  if (!(await rlOver('scam:' + chat, 20, 3600))) {
    const a = await runChain(env, 'You check whether a message an Iranian user received looks like a scam. Answer in Persian in at most 3 short lines: first a verdict (کلاهبرداری به نظر می‌رسد / مشکوک / عادی به نظر می‌رسد), then why, then what to do. Never look up or judge people or phone numbers; judge only the text.', [{ role: 'user', content: String(t).slice(0, 2000) }], { budget: 8000, maxTokens: 300 }).catch(() => null)
    ai = a && a.answer ? a.answer.trim().slice(0, 700) : ''
  }
  const head = hits.length || L.some(x => x.includes('🔴')) ? '🔴 <b>نشانه‌های کلاهبرداری دارد</b>' : '🟢 <b>نشانه‌ی رایج کلاهبرداری پیدا نشد</b>'
  return `📩 <b>بررسی پیام</b>\n\n${head}` + (hits.length ? '\n' + hits.map(h => '• ' + h).join('\n') : '') + (L.length ? '\n\n' + L.join('\n\n') : '') + (ai ? '\n\n🧠 ' + esc(ai) : '') + '\n\n<i>هیچ‌وقت رمز، کد تأیید و CVV2 را برای کسی نفرست.</i>'
}
