// More for @v2fallbot, in groups and in private:
//  ⏰ reminders («یادم بنداز ۲ ساعت دیگه …») · ✍️ rewrite a message (رسمی کن، بهترش کن…) · 🔗 a link's summary («خلاصه»)
//  🔎 «راسته؟» fact check with a web search · 📅 /date: Jalali, Gregorian and lunar dates, days to Nowruz
//  🎮 مشاعره · بیست سؤالی with the AI · mental-math race · secret word · 🧩 group templates and holiday mode · ⭐ /rategroup
import { isAdmin } from './groupbot.js'
import { runChain } from './llm.js'
import { webSearch } from '../functions/ai/agent.js'
import { ghGet, ghSave, link } from './ghelp.js'
import { proDb } from './gpro.js'
import { load, save, mutate, drop } from './games.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.username)) || 'کاربر').slice(0, 30)
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const now = () => Date.now()
const MED = ['🥇', '🥈', '🥉']
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const react = (env, m, e) => call(env, 'setMessageReaction', { chat_id: m.chat.id, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: e }] })
const normT = t => String(t || '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u064B-\u065F]/g, '').replace(/[.!؟?،,«»"]/g, '').replace(/\s+/g, ' ').trim()

// ================= ⏰ reminders =================
const TZ = 3.5 * 3600e3
export function parseWhen(t) {
  t = en(t)
  let m = t.match(/(\d+(?:\.\d+)?)\s*(دقیقه|دقیقۀ|ساعت|روز|هفته)\s*(?:دیگه|دیگر|بعد)/)
  if (m) { const k = { 'دقیقه': 60e3, 'دقیقۀ': 60e3, 'ساعت': 3600e3, 'روز': 864e5, 'هفته': 7 * 864e5 }[m[2]]; return [now() + +m[1] * k, m[0]] }
  m = t.match(/نیم\s*ساعت\s*(?:دیگه|دیگر|بعد)/); if (m) return [now() + 30 * 60e3, m[0]]
  const day = /پس\s*فردا/.test(t) ? 2 : /فردا/.test(t) ? 1 : 0
  m = t.match(/ساعت\s*(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|عصر|شب|بعدازظهر|بعد از ظهر)?/)
  const base = new Date(now() + TZ)
  if (m || day) {
    let h = m ? +m[1] : 9, mi = m && m[2] ? +m[2] : 0
    if (m && /عصر|شب|بعد/.test(m[3] || '') && h < 12) h += 12
    if (h > 23 || mi > 59) return null
    base.setUTCHours(h, mi, 0, 0); let at = base.getTime() - TZ + day * 864e5
    if (!day && at <= now()) at += 864e5
    return [at, (day ? (day === 2 ? 'پس فردا' : 'فردا') + ' ' : '') + (m ? m[0] : '')]
  }
  return null
}
const whenFa = at => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(at))
export const REMIND_Q = /^(یادم بنداز|یادم بیار|یادش بنداز|یادشون بنداز|یادآوری کن|\/remind\b)/
async function remind(ctx, m, text) {
  const { env } = ctx, u = m.from, chat = m.chat.id
  const w = parseWhen(text)
  if (!w) { await say(env, chat, '⏰ کی یادت بیندازم؟ مثلاً:\n«یادم بنداز ۲ ساعت دیگه جلسه»\n«یادم بنداز فردا ساعت ۹ قبض برق»\n«یادم بنداز ساعت ۱۸:۳۰ زنگ بزنم»', null, rp(m)); return }
  const [at, phrase] = w
  if (at - now() > 365 * 864e5) { await say(env, chat, 'حداکثر یک سال بعد 🙂', null, rp(m)); return }
  const note = en(text).replace(REMIND_Q, '').replace(phrase.trim(), '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/^\s*(که|برای)\s+/, '').trim().slice(0, 300) || 'یادآوری'
  const d = await proDb(env)
  const cnt = await d.prepare("SELECT COUNT(*) n FROM sched WHERE by = ? AND kind = 'o' AND next > ?").bind(u.id, now()).first()
  if (cnt && cnt.n >= 25) { await say(env, chat, 'بیش از ۲۵ یادآوری باز داری.', null, rp(m)); return }
  // «یادش بنداز …» on a reply in a group: the reminder mentions that person (and says who asked)
  const r0 = m.reply_to_message, other = chat < 0 && /^یادش(ون)? بنداز/.test(String(text).trim()) && r0 && r0.from && !r0.from.is_bot && r0.from.id !== u.id ? r0.from : null
  const body = { k: 'html', t: other ? `⏰ ${link(other)}، یادآوری از طرف ${esc(nm(u))}: <b>${esc(note)}</b>` : `⏰ ${chat > 0 ? '' : link(u) + '، '}یادآوری: <b>${esc(note)}</b>` }
  await d.prepare("INSERT INTO sched (chat, kind, hm, every, next, body, by) VALUES (?, 'o', '', 0, ?, ?, ?)").bind(chat, at, JSON.stringify(body), u.id).run()
  await say(env, chat, `⏰ باشه! ${whenFa(at)} ${other ? 'یاد ' + esc(nm(other)) : 'یادت'} می‌اندازم:\n«${esc(note)}»`, null, rp(m))
}

// ================= ✍️ rewrite, 🔗 summary, 🔎 fact check (replies) =================
const RW = [[/^(رسمی ?کن|رسمیش کن|رسمی‌اش کن)$/, 'Rewrite it in formal, polite Persian.'], [/^(بهترش کن|بهتر بنویس|بهتر بنویسش|ویرایشش کن|ویرایش کن)$/, 'Rewrite it in clearer, better Persian; fix spelling and grammar; keep the meaning and the tone.'], [/^(خودمونی ?کن|خودمونیش کن|محاوره‌ای کن|محاوره ای کن|عامیانه کن)$/, 'Rewrite it in friendly, casual spoken Persian.'], [/^(ادبی ?کن|شاعرانه کن)$/, 'Rewrite it in literary, poetic Persian.'], [/^(کوتاهش کن|کوتاه کن|خلاصه‌ش کن)$/, 'Shorten it to the essentials in Persian.'], [/^(آگهی ?کن|برای آگهی بنویس)$/, 'Rewrite it as an attractive short Persian ad text with a few emoji.'], [/^(انگلیسی ?کن|ترجمه به انگلیسی)$/, 'Translate it into natural English.'], [/^(فارسی ?کن|ترجمه کن|ترجمه)$/, 'Translate it into natural Persian.']]
export function replyAction(m) {
  const r = m.reply_to_message, t = normT(m.text || '')
  if (!r || !t || t.length > 25) return null
  const body = String(r.text || r.caption || '')
  if (/^(راسته|درسته|واقعیه|راست میگه|صحت داره|فیکه|fake)$/i.test(t) && body.length >= 15) return ['fact', body]
  if (/^(خلاصه|خلاصه کن|tldr)$/i.test(t) && /https?:\/\/\S+/.test(body + ' ' + ((r.entities || []).find(e => e.url) || {}).url)) return ['link', body]
  for (const [re, how] of RW) if (re.test(t) && body.length >= 3) return ['rw', body, how]
  return null
}
export async function doReply(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id
  await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
  if (a[0] === 'rw') {
    const r = await runChain(env, a[2] + ' Reply with the new text only.', [{ role: 'user', content: a[1].slice(0, 3000) }], { budget: 20000, maxTokens: 900 })
    await say(env, chat, r && r.answer ? esc(r.answer.trim().slice(0, 3800)) : 'الان نشد؛ دوباره بزن.', null, rp(m)); return
  }
  if (a[0] === 'link') {
    const r0 = m.reply_to_message, url = ((r0.entities || r0.caption_entities || []).find(e => e.url) || {}).url || (a[1].match(/https?:\/\/\S+/) || [])[0]
    let txt = ''
    try { const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 V2FallBot' }, signal: AbortSignal.timeout(9000), cf: { cacheTtl: 600 } }); const h = (await res.text()).slice(0, 400000); txt = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#\d+;|&\w+;/g, ' ').replace(/\s+/g, ' ').slice(0, 14000) } catch (e) {}
    if (txt.length < 200) { await say(env, chat, '🔗 این صفحه برای من باز نشد (یا متنی نداشت).', null, rp(m)); return }
    const r = await runChain(env, 'Summarise this web page for a Persian Telegram group: a one-line title, then 3-6 short bullet points with the key facts and numbers, in Persian. No intro.', [{ role: 'user', content: txt }], { budget: 25000, maxTokens: 700 })
    await say(env, chat, r && r.answer ? '🔗 <b>خلاصه‌ی لینک</b>\n\n' + esc(r.answer.replace(/\*\*/g, '').trim().slice(0, 3600)) : 'الان نشد.', null, rp(m)); return
  }
  if (a[0] === 'fact') {
    const q = a[1].replace(/https?:\/\/\S+/g, ' ').slice(0, 300)
    let web = ''
    try { web = String(await Promise.race([webSearch(q, env), new Promise(r => setTimeout(() => r(''), 9000))]) || '').slice(0, 9000) } catch (e) {}
    const r = await runChain(env, `You check claims for a Persian Telegram group. Using ONLY the search results (and well-established knowledge), say in Persian: a verdict line starting with one of «✅ درست», «❌ نادرست», «⚠️ گمراه‌کننده», «❓ معلوم نیست», then 2-4 short lines why, then the sources as plain links (max 3). If the search found nothing relevant, say «❓ معلوم نیست» and why. Today: ${new Date().toISOString().slice(0, 10)}.`, [{ role: 'user', content: `Claim:\n${a[1].slice(0, 1500)}\n\nSearch results:\n${web || '(nothing found)'}` }], { budget: 30000, maxTokens: 700 })
    await say(env, chat, r && r.answer ? '🔎 <b>بررسی خبر</b>\n\n' + esc(r.answer.replace(/\*\*/g, '').trim().slice(0, 3600)) : 'الان نشد؛ کمی بعد.', null, rp(m))
  }
}

// ================= 📅 dates =================
export function g2j(gy, gm, gd) { const g = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]; let jy = gy <= 1600 ? 0 : 979; gy -= gy <= 1600 ? 621 : 1600; const gy2 = gm > 2 ? gy + 1 : gy; let days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g[gm - 1]; jy += 33 * Math.floor(days / 12053); days %= 12053; jy += 4 * Math.floor(days / 1461); days %= 1461; if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365 } const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30); const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30); return [jy, jm, jd] }
export function j2g(jy, jm, jd) { let gy = jy <= 979 ? 621 : 1600; jy -= jy <= 979 ? 0 : 979; let days = 365 * jy + Math.floor(jy / 33) * 8 + Math.floor((jy % 33 + 3) / 4) + 78 + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186); gy += 400 * Math.floor(days / 146097); days %= 146097; if (days > 36524) { gy += 100 * Math.floor(--days / 36524); days %= 36524; if (days >= 365) days++ } gy += 4 * Math.floor(days / 1461); days %= 1461; if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365 } let gd = days + 1; const sal = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; let gm = 0; for (gm = 1; gm <= 12 && gd > sal[gm]; gm++) gd -= sal[gm]; return [gy, gm, gd] }
const JM = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
const fmt = (d, cal, o) => new Intl.DateTimeFormat('fa-IR-u-ca-' + cal, Object.assign({ timeZone: 'UTC', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }, o || {})).format(d)
async function dateCmd(ctx, m, arg) {
  const { env } = ctx, a = en(arg).trim()
  let d, head = '📅 <b>امروز</b>'
  const mm = a.match(/^(\d{3,4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/)
  if (mm) {
    const y = +mm[1], mo = +mm[2], da = +mm[3]
    if (y < 1700) { const [gy, gm, gd] = j2g(y, mo, da); d = new Date(Date.UTC(gy, gm - 1, gd)); head = `📅 <b>${fa(da)} ${JM[mo - 1] || ''} ${fa(y)}</b>` }
    else { d = new Date(Date.UTC(y, mo - 1, da)); head = `📅 <b>${da}/${mo}/${y}</b>` }
  } else { const t = new Date(now() + TZ); d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())) }
  if (isNaN(d)) { await say(env, m.chat.id, 'مثال: /date یا /date 1403/12/29 یا /date 2025/03/20', null, rp(m)); return }
  const [jy] = g2j(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
  const [ny, nm2, nd] = j2g(jy + 1, 1, 1), nowruz = Date.UTC(ny, nm2 - 1, nd), left = Math.round((nowruz - d.getTime()) / 864e5)
  const t0 = new Date(now() + TZ), today = Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth(), t0.getUTCDate()), diff = Math.round((d.getTime() - today) / 864e5)
  const L = [head, `🇮🇷 شمسی: ${fmt(d, 'persian')}`, `🌍 میلادی: ${new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d)}`, `🌙 قمری: ${fmt(d, 'islamic-umalqura', { weekday: undefined })} (تقویم ام‌القری؛ ممکن است یک روز با تقویم رسمی ایران فرق کند)`]
  if (mm && diff) L.push(diff > 0 ? `⏳ ${fa(diff)} روز دیگر` : `⌛️ ${fa(-diff)} روز پیش`)
  L.push(`🌱 تا نوروز ${fa(jy + 1)}: ${fa(left)} روز`)
  await say(env, m.chat.id, L.join('\n'), null, rp(m))
}

// ================= text games: مشاعره، بیست سؤالی، ریاضی سرعتی، کلمه‌ی مخفی =================
const fk = chat => new Request('https://mem.v2fall.internal/tgame2/' + chat)
async function flag(chat, v) { try { if (v === undefined) { const h = await caches.default.match(fk(chat)); return h ? await h.text() : '' } if (v) await caches.default.put(fk(chat), new Response(v, { headers: { 'Cache-Control': 'max-age=1800' } })); else await caches.default.delete(fk(chat)) } catch (e) { return '' } }
const VERSES = ['الا یا ایها الساقی ادر کاسا و ناولها', 'توانا بود هر که دانا بود', 'بنی آدم اعضای یک پیکرند', 'دوش دیدم که ملائک در میخانه زدند', 'بشنو این نی چون شکایت می‌کند', 'یوسف گمگشته بازآید به کنعان غم مخور', 'من آن نیم که حلال از حرام نشناسم', 'هر کسی کو دور ماند از اصل خویش', 'به نام خداوند جان و خرد', 'سحرگه ره‌روی در سرزمینی']
const lastL = t => { const w = normT(t).replace(/[^\u0600-\u06FF ]/g, '').trim(); let c = w[w.length - 1] || ''; if (c === 'ه' && w.length > 1 && /[^\s]/.test(w[w.length - 2])) c = 'ه'; return c === 'آ' ? 'ا' : c }
const firstL = t => { const c = normT(t).replace(/[^\u0600-\u06FF ]/g, '').trim()[0] || ''; return c === 'آ' ? 'ا' : c }
const SECRETS = ['کتاب', 'یخچال', 'زرافه', 'دوچرخه', 'هواپیما', 'برج میلاد', 'پیتزا', 'فوتبال', 'موبایل', 'پنگوئن', 'آتشفشان', 'ساعت', 'چتر', 'گیتار', 'کوه دماوند', 'شیر', 'قطار', 'عینک', 'هندوانه', 'تخت جمشید', 'لپ‌تاپ', 'ماهی', 'باران', 'ماه', 'شکلات', 'کلید', 'آینه', 'مداد', 'خورشید', 'کفش']
const WORDS = ['فیل', 'ساحل', 'مدرسه', 'پرچم', 'تلویزیون', 'کیک تولد', 'آسانسور', 'جنگل', 'دندانپزشک', 'رنگین‌کمان', 'آتش‌نشان', 'کتابخانه', 'بستنی', 'شطرنج', 'فرودگاه', 'باغ‌وحش', 'نوروز', 'سفره هفت‌سین', 'چای', 'کویر']
async function startGame(ctx, m, kind) {
  const { env } = ctx, chat = m.chat.id
  if (await flag(chat)) { await say(env, chat, 'یک بازی متنی همین الان در جریان است. (پایان: /stopgame2)', null, rp(m)); return }
  if (kind === 'ms') {
    const v = shuffle(VERSES.slice())[0], s = { k: 'ms', need: lastL(v), used: [normT(v)], sc: {}, at: now(), last: 0 }
    await save(env, 'ms' + chat, s); await flag(chat, 'ms')
    await say(env, chat, `📜 <b>مشاعره</b>\nبیتی بنویس که با <b>حرف آخر</b> بیت قبلی شروع شود. تکراری قبول نیست؛ هر بیت یک امتیاز (و بیت کامل‌تر از ۲۵ حرف یک امتیاز بیشتر).\n\nشروع: «${esc(v)}»\nحرف بعد: <b>${esc(s.need)}</b>\n\nپایان: /stopgame2 یا ۵ دقیقه سکوت`)
  } else if (kind === 'tq') {
    const w = shuffle(SECRETS.slice())[0]
    await save(env, 'tq' + chat, { k: 'tq', w, q: 0, at: now(), asked: [] }); await flag(chat, 'tq')
    await say(env, chat, `🤔 <b>بیست سؤالی</b>\nیک چیز در ذهن دارم (شیء، حیوان، خوراکی یا جا). سؤال بله/نه بپرسید و آخرش علامت سؤال بگذارید؛ ۲۰ سؤال فرصت دارید. هر وقت فکر کردید می‌دانید، اسمش را بنویسید!`)
  } else if (kind === 'mm') {
    await save(env, 'mm' + chat, { k: 'mm', r: 0, sc: {}, at: now() }); await flag(chat, 'mm')
    await mathAsk(ctx, chat)
  } else if (kind === 'sw') {
    const u = m.from, w = shuffle(WORDS.slice())[0]
    const dm = await call(env, 'sendMessage', { chat_id: u.id, text: `🤫 کلمه‌ی مخفی تو: «${w}»\nدر گروه توضیحش بده بدون اینکه خود کلمه را بنویسی؛ بقیه حدس می‌زنند.` })
    if (!dm || !dm.ok) { await say(env, chat, 'اول یک بار ربات را در پی‌وی استارت کن تا کلمه را آنجا برایت بفرستم.', [[{ text: '🤖 استارت ربات', url: 'https://t.me/v2fallbot' }]], rp(m)); return }
    await save(env, 'sw' + chat, { k: 'sw', w, host: [u.id, nm(u)], at: now() }); await flag(chat, 'sw')
    await say(env, chat, `🤫 <b>کلمه‌ی مخفی</b>\n${link(u)} کلمه‌ای را می‌داند و توضیحش می‌دهد. اولین کسی که خود کلمه را بنویسد می‌برد!`)
  }
}
async function mathAsk(ctx, chat) {
  const { env } = ctx, ops = [['+', (a, b) => a + b], ['−', (a, b) => a - b], ['×', (a, b) => a * b]]
  const [o, f] = ops[Math.floor(Math.random() * 3)], a = o === '×' ? 3 + Math.floor(Math.random() * 17) : 10 + Math.floor(Math.random() * 90), b = o === '×' ? 2 + Math.floor(Math.random() * 12) : 5 + Math.floor(Math.random() * 60)
  const { s } = await mutate(env, 'mm' + chat, s => { s.r++; s.ans = f(a, b); s.at = now(); s.open = true; return 'q' })
  if (s) await say(env, chat, `🧮 <b>دور ${fa(s.r)} از ۵</b>\n\n<b>${fa(a)} ${o} ${fa(b)} = ؟</b>`)
}
async function endGame(ctx, chat, kind, s, why) {
  await flag(chat, ''); await drop(ctx.env, kind + chat)
  const l = Object.values((s && s.sc) || {}).sort((a, b) => b[1] - a[1])
  const T = { ms: '📜 مشاعره', mm: '🧮 ریاضی سرعتی', tq: '🤔 بیست سؤالی', sw: '🤫 کلمه‌ی مخفی' }
  await say(ctx.env, chat, `${T[kind]} تمام شد${why ? ' — ' + why : ''}\n\n` + (l.length ? l.slice(0, 8).map((x, i) => `${MED[i] || '▫️'} ${esc(x[0])}: ${fa(x[1])}`).join('\n') : ''), [[B('🔁 دوباره', 'gz:' + kind, 'success')]])
}
// plain messages while a game runs; true when taken
export async function funMsg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, txt = String(m.text || '').trim()
  if (!txt || txt.startsWith('/') || u.is_bot) return false
  const fl = await flag(chat)
  if (!fl) return false
  if (fl === 'ms') {
    if (txt.length < 12 || !/[\u0600-\u06FF]/.test(txt) || txt.split(/\s+/).length < 3) return false
    let why = ''
    const { s, r } = await mutate(env, 'ms' + chat, s => {
      if (now() - s.at > 300e3) return 'timeout'
      if (firstL(txt) !== s.need) return false
      const t = normT(txt); if (s.used.includes(t)) { why = 'dup'; return 'dup' }
      if (s.last === u.id) { why = 'twice'; return 'twice' }
      s.used.push(t); s.used = s.used.slice(-200); s.need = lastL(txt); s.last = u.id; s.at = now()
      const x = s.sc[u.id] || [nm(u), 0]; x[1] += txt.replace(/\s/g, '').length >= 25 ? 2 : 1; s.sc[u.id] = x; return 'ok'
    })
    if (!s) { await flag(chat, ''); return false }
    if (r === false) return false
    if (r === 'timeout') { await endGame(ctx, chat, 'ms', s, '۵ دقیقه کسی بیت درست نگفت'); return true }
    if (r === 'dup') { await say(env, chat, '🔁 این بیت گفته شده!', null, rp(m)); return true }
    if (r === 'twice') { await say(env, chat, '✋ بگذار بقیه هم بگویند.', null, rp(m)); return true }
    await react(env, m, '🔥'); if (s.used.length % 4 === 0) await say(env, chat, `📜 حرف بعد: <b>${esc(s.need)}</b>`)
    return true
  }
  if (fl === 'mm') {
    const n = +en(txt).replace(/[,٬\s]/g, '').replace(/^−/, '-')
    if (!/^-?\d+$/.test(en(txt).replace(/[,٬\s]/g, '').replace(/^−/, '-'))) return false
    const { s, r } = await mutate(env, 'mm' + chat, s => { if (!s.open || n !== s.ans) return false; s.open = false; const x = s.sc[u.id] || [nm(u), 0]; x[1]++; s.sc[u.id] = x; return 'win' })
    if (r !== 'win') return false
    await react(env, m, '⚡'); await say(env, chat, `⚡ ${link(u)} درست گفت: <b>${fa(s.ans)}</b> (${fa(((now() - s.at) / 1000).toFixed(1))} ثانیه)`)
    if (s.r >= 5) await endGame(ctx, chat, 'mm', s); else await mathAsk(ctx, chat)
    return true
  }
  if (fl === 'sw') {
    const s = await load(env, 'sw' + chat); if (!s) { await flag(chat, ''); return false }
    const t = normT(txt)
    if (u.id === s.host[0]) { if (t.includes(normT(s.w))) { await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id }); await say(env, chat, '🙊 خود کلمه را نگو! پیامت پاک شد.') } return false }
    if (t !== normT(s.w) && !t.split(' ').includes(normT(s.w))) return false
    await drop(env, 'sw' + chat); await flag(chat, '')
    await say(env, chat, `🎉 ${link(u)} پیدایش کرد: <b>${esc(s.w)}</b>!\nآفرین به ${esc(s.host[1])} برای توضیح خوب 👏`, [[B('🤫 دور بعد (من توضیح می‌دهم)', 'gz:sw', 'success')]])
    return true
  }
  if (fl === 'tq') {
    const s = await load(env, 'tq' + chat); if (!s) { await flag(chat, ''); return false }
    const t = normT(txt)
    if (t === normT(s.w) || (t.length >= 2 && t.split(' ').length <= 3 && t.includes(normT(s.w)))) { await drop(env, 'tq' + chat); await flag(chat, ''); await say(env, chat, `🎉 ${link(u)} درست گفت: <b>${esc(s.w)}</b> — با ${fa(s.q)} سؤال!`, [[B('🔁 دوباره', 'gz:tq', 'success')]], rp(m)); return true }
    if (!/[?؟]\s*$/.test(txt) || txt.length > 150) return false
    if (s.q >= 20) { await drop(env, 'tq' + chat); await flag(chat, ''); await say(env, chat, `⌛️ ۲۰ سؤال تمام شد! جواب: <b>${esc(s.w)}</b>`, [[B('🔁 دوباره', 'gz:tq', 'success')]]); return true }
    const r = await runChain(env, `You are playing twenty questions in Persian. The secret is «${s.w}». Answer the player's yes/no question about it with exactly one of: بله / نه / شاید / ربطی ندارد. Never say the secret.`, [{ role: 'user', content: txt }], { budget: 9000, maxTokens: 10 })
    let a = String(r && r.answer || '').trim().split(/\s|\n/)[0].replace(/[.!]/g, '')
    if (!/^(بله|نه|شاید|ربطی)$/.test(a)) a = 'شاید'
    if (a === 'ربطی') a = 'ربطی ندارد'
    await mutate(env, 'tq' + chat, s => { s.q++; return 'q' })
    await say(env, chat, `${{ 'بله': '✅', 'نه': '❌', 'شاید': '🤷' }[a] || '➖'} ${a} — سؤال ${fa(s.q + 1)} از ۲۰`, null, rp(m))
    return true
  }
  return false
}

// ================= 🧩 templates and holiday mode =================
const TPL = {
  sale: ['🛒 گروه فروش', s => { Object.assign(s.cap, { on: true }); Object.assign(s.guard, { cas: true, newbie: true, raid: true, scam: true }); Object.assign(s.flood, { on: true }); Object.assign(s.bad, { on: true, act: 'warn' }); Object.assign(s.pro, { ai: true, imp: true, karma: true, net: true }) }],
  study: ['📚 گروه درسی', s => { Object.assign(s.cap, { on: true }); Object.assign(s.locks, { sticker: true, gif: true }); Object.assign(s.night, { on: true, from: 0, to: 6 }); Object.assign(s.flood, { on: true }); Object.assign(s.bad, { on: true, act: 'warn' }); Object.assign(s.pro, { karma: true, lvl: true, stt: true, learn: true }) }],
  friends: ['🎉 گروه دوستانه', s => { Object.assign(s.bad, { on: true, act: 'del' }); Object.assign(s.guard, { cas: true, raid: true }); Object.assign(s.pro, { lvl: true, karma: true, react: true, bday: true, anon: true, vk: true }) }],
  strict: ['🛡 سخت‌گیر', s => { Object.assign(s.cap, { on: true }); Object.assign(s.locks, { link: true, fwd: true, mention: true }); Object.assign(s.flood, { on: true, n: 5, s: 8, act: 'mute' }); Object.assign(s.bad, { on: true, act: 'warn' }); Object.assign(s.guard, { cas: true, newbie: true, raid: true, scam: true }); Object.assign(s.pro, { ai: true, imp: true, net: true }) }],
}
// 28 Dec: the setup wizard (gwizard.js) applies a template from a button; the old settings are kept for «/template undo»
export async function applyTemplate(env, chat, k) {
  if (!TPL[k]) return ''
  const s = await ghGet(env, chat), bk = 'ghbak:' + chat
  if (!(await env.CODES.get(bk))) await env.CODES.put(bk, JSON.stringify(s), { expirationTtl: 60 * 86400 })
  TPL[k][1](s); await ghSave(env, chat, s); return TPL[k][0]
}
async function template(ctx, m, arg, holiday) {
  const { env } = ctx, chat = m.chat.id
  const k = holiday ? (/(off|خاموش|تمام)/.test(arg) ? 'undo' : 'strict') : ({ 'فروش': 'sale', 'درسی': 'study', 'دوستانه': 'friends', 'سختگیر': 'strict', 'سخت‌گیر': 'strict', 'undo': 'undo', 'برگرد': 'undo' }[arg] || arg)
  const bk = (holiday ? 'ghhol:' : 'ghbak:') + chat
  if (k === 'undo') { const b = await env.CODES.get(bk); if (!b) { await say(env, chat, 'تنظیمات قبلی‌ای ذخیره نشده.'); return } await ghSave(env, chat, JSON.parse(b)); await env.CODES.delete(bk); await say(env, chat, holiday ? '🏖 حالت تعطیلات تمام شد؛ تنظیمات قبلی برگشت. خوش برگشتی!' : '↩️ تنظیمات قبلی برگشت.'); return }
  if (!TPL[k]) { await say(env, chat, '🧩 <b>قالب‌های آماده</b> — همه‌ی تنظیمات یک‌جا:\n<code>/template sale</code> 🛒 فروش: کپچا، ضد اسپم و کلاهبرداری، ضد جعل هویت\n<code>/template study</code> 📚 درسی: بدون استیکر و گیف، حالت شب، سطح، متن ویس\n<code>/template friends</code> 🎉 دوستانه: سطح، تشکر، تولد، صندوق ناشناس\n<code>/template strict</code> 🛡 سخت‌گیر\n<code>/template undo</code> ↩️ برگشت به قبل\n\n🏖 <code>/holiday on</code>: وقتی ادمین‌ها نیستند، گروه سخت‌گیر می‌شود؛ <code>/holiday off</code> همه را برمی‌گرداند.'); return }
  const s = await ghGet(env, chat)
  if (!(await env.CODES.get(bk))) await env.CODES.put(bk, JSON.stringify(s), { expirationTtl: 60 * 86400 })
  TPL[k][1](s); await ghSave(env, chat, s)
  await say(env, chat, holiday ? '🏖 <b>حالت تعطیلات روشن شد</b>: کپچا، قفل لینک و فوروارد، ضد فلود، فیلتر فحش، ضد ربات و مدیریت هوش مصنوعی. برگشتی بزن <code>/holiday off</code>.' : `🧩 قالب «${TPL[k][0]}» اعمال شد. همه‌چیز در /panel و /pro قابل تغییر است؛ برگشت: <code>/template undo</code>`)
}

// ================= commands and buttons =================
export const FUN_CMDS = ['remind', 'date', 'tarikh', 'mosha', 'moshaere', 'twenty', 'math', 'secret', 'stopgame2', 'template', 'holiday', 'rategroup']
export async function funCmd(ctx, m, cmd, arg) {
  if (!FUN_CMDS.includes(cmd)) return false
  const { env } = ctx, chat = m.chat.id, grp = m.chat.type !== 'private'
  if (cmd === 'remind') { await remind(ctx, m, '/remind ' + arg); return true }
  if (cmd === 'date' || cmd === 'tarikh') { await dateCmd(ctx, m, arg); return true }
  if (!grp) { await say(env, chat, 'این دستور مال گروه‌هاست.'); return true }
  if (cmd === 'mosha' || cmd === 'moshaere') { await startGame(ctx, m, 'ms'); return true }
  if (cmd === 'twenty') { await startGame(ctx, m, 'tq'); return true }
  if (cmd === 'math') { await startGame(ctx, m, 'mm'); return true }
  if (cmd === 'secret') { await startGame(ctx, m, 'sw'); return true }
  if (cmd === 'stopgame2') { const fl = await flag(chat); if (fl) await endGame(ctx, chat, fl, await load(env, fl + chat)); else await say(env, chat, 'بازی متنی‌ای در جریان نیست.'); return true }
  if (cmd === 'rategroup') { await call(env, 'sendPoll', { chat_id: chat, question: '⭐ به این گروه چه نمره‌ای می‌دهی؟', options: [{ text: '⭐⭐⭐⭐⭐ عالی' }, { text: '⭐⭐⭐⭐ خوب' }, { text: '⭐⭐⭐ متوسط' }, { text: '⭐⭐ ضعیف' }, { text: '⭐ بد' }], is_anonymous: true }); return true }
  if (!(await isAdmin(env, chat, m.from.id)) && !(m.sender_chat && m.sender_chat.id === chat)) { await say(env, chat, 'این دستور مال ادمین‌هاست 🙂'); return true }
  if (cmd === 'template') { await template(ctx, m, String(arg || '').trim(), false); return true }
  if (cmd === 'holiday') { await template(ctx, m, String(arg || '').trim(), true); return true }
  return false
}
export async function funCb(ctx, c) {
  const d = c.data || ''
  if (!d.startsWith('gz:')) return false
  const k = d.slice(3)
  await call(ctx.env, 'answerCallbackQuery', { callback_query_id: c.id })
  if (['ms', 'tq', 'mm', 'sw'].includes(k)) await startGame(ctx, { chat: c.message.chat, from: c.from, message_id: c.message.message_id }, k)
  return true
}
// natural phrases (groups and private): reminders and reply actions; true when taken
export async function funNatural(ctx, m) {
  const t = String(m.text || '').trim()
  if (REMIND_Q.test(t)) { await remind(ctx, m, t); return true }
  const a = replyAction(m)
  if (a) { const job = doReply(ctx, m, a); ctx.waitUntil ? ctx.waitUntil(job.catch(() => {})) : await job; return true }
  return false
}
