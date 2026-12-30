// The owner's channel feed: the bot reads public channels (news, sport, prices…), rewrites each new post in its own words
// (no channel, group or source named — the owner asked), adds the channel's signature, and posts it to the owner's channel — automatically, or after the
// owner taps «✅» in private (review mode). Public channels only (their web page t.me/s/NAME); ads and links are left out.
// Config in KV feed:cfg, set by the owner in private with /feed. Runs from the 5-minute cron (functions/gtick.js).
import { runChain, LASTERR } from './llm.js'
import { feedQuiet } from './health.js'
import { seeImage } from './groupbot.js'
// 28 Dec (owner: «why did it say former?»): models trained earlier call Trump «former president». Give them today's facts,
// and never let them add or change anyone's title on their own.
const NOWFACTS = `Facts for today (${new Date().getUTCFullYear()}): Donald Trump is the CURRENT president of the United States (second term since 20 January 2025) — never call him «former» / «سابق». Never add, drop or change anyone's title or role (current, former, acting) yourself: copy it from the source post, or use just the name. Copy every person's NAME exactly as the source writes it — never swap in a better-known name you remember (e.g. «ابوعیسی» must not become «اسماعیل هنیه»), and never add people the source does not name. If unsure, leave the detail out. `

// the feed's own state lives in D1 (table feedkv), not in KV: the feed writes on every run, and KV allows only so many
// writes a day (when they run out, every KV write in the bot fails). KV stays the fallback when there is no D1.
let FT = false
export function FS(env) {
  const d = env.STATS
  if (!d || !d.prepare) return env.CODES
  const ready = async () => { if (!FT) { await d.prepare('CREATE TABLE IF NOT EXISTS feedkv (k TEXT PRIMARY KEY, v TEXT, exp INTEGER)').run(); FT = true } }
  return {
    get: async k => { await ready(); const r = await d.prepare('SELECT v, exp FROM feedkv WHERE k = ?').bind(k).first(); if (!r) { const old = k === 'feed:cfg' ? await env.CODES.get(k).catch(() => null) : null; return old } return r.exp && r.exp < Date.now() ? null : r.v },
    put: async (k, v, o) => { await ready(); await d.prepare('INSERT INTO feedkv (k, v, exp) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v, exp = excluded.exp').bind(k, String(v), o && o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0).run() },
    delete: async k => { await ready(); await d.prepare('DELETE FROM feedkv WHERE k = ?').bind(k).run() },
  }
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}))
const DEF = { to: '', sign: '', mode: 'review', rate: 6, src: [], on: true, digest: false, top: false, gap: 0, quiet: '', week: true, marks: true }
let BLOCKRE = null // the owner's own «never post this» words (/rule), set every time the settings are read
const setBlock = c => { const w = (Array.isArray(c.block) ? c.block : []).map(x => String(x).trim()).filter(x => x.length >= 2).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); BLOCKRE = w.length ? new RegExp(w.join('|'), 'i') : null; return c }
export async function cfgGet(env) { try { return setBlock(Object.assign({}, DEF, JSON.parse(await FS(env).get('feed:cfg') || '{}'))) } catch (e) { return Object.assign({}, DEF) } }
export const cfgSave = (env, c) => FS(env).put('feed:cfg', JSON.stringify(c))
const TOPIC = { news: 'خبر', sport: 'ورزش', price: 'قیمت', fun: 'طنز و جالب', tech: 'فناوری', music: 'موسیقی', edu: 'آموزشی', game: 'بازی', film: 'فیلم و سریال' }
// what a channel is about, from its recent posts: the AI picks one topic; words decide when no AI answers
const TOPIC_WORDS = { sport: /فوتبال|لیگ|گل |بازیکن|مربی|پرسپولیس|استقلال|والیبال|جام|ورزش|رئال|بارسا/g, price: /دلار|طلا|سکه|قیمت|بورس|تتر|بیت ?کوین|ارز|بازار/g, tech: /گوشی|آیفون|اندروید|هوش مصنوعی|اپل|سامسونگ|تکنولوژی|لپ ?تاپ|ویندوز|اپلیکیشن/g, music: /آهنگ|موزیک|موسیقی|خواننده|آلبوم|ترانه|کنسرت/g, edu: /آموزش|یادگیری|نکته|درس|زبان انگلیسی|مهارت|ترفند|کنکور/g, fun: /😂|🤣|طنز|خنده|جوک|میم|فان/g, game: /بازی|گیم|پلی ?استیشن|ایکس ?باکس|pubg|کالاف|استیم/gi, film: /فیلم|سریال|سینما|بازیگر|نتفلیکس|مارول|دی ?سی/g }
async function topicOf(env, posts) {
  const txt = posts.slice(-12).map(p => p.text).join('\n---\n').slice(0, 3500)
  if (!txt.trim()) return 'news'
  const r = await Promise.race([new Promise(res => setTimeout(() => res(null), 8000)), runChain(env, `Classify this Telegram channel from its recent posts. Reply with exactly one word from: ${Object.keys(TOPIC).join(', ')}.`, [{ role: 'user', content: txt }], { role: 'feed', budget: 4000, maxTokens: 10 }).catch(() => null)])
  const a = String(r && r.answer || '').toLowerCase().match(/[a-z]+/)
  if (a && TOPIC[a[0]]) return a[0]
  let best = 'news', n = 2
  for (const [k, re] of Object.entries(TOPIC_WORDS)) { const c = (txt.match(re) || []).length; if (c > n) { best = k; n = c } }
  return best
}

// the public channels of a shared folder link (t.me/addlist/…), when its web page lists them
async function folderChannels(link) {
  const slug = (link.match(/addlist\/([\w-]+)/) || [])[1]
  if (!slug) return []
  const h = await (await fetch('https://t.me/addlist/' + slug, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; V2FallBot)' }, signal: AbortSignal.timeout(9000) })).text()
  const out = new Set()
  for (const m of h.matchAll(/(?:href="https?:\/\/t\.me\/|tg:\/\/resolve\?domain=)([A-Za-z]\w{3,31})["&]/g)) if (!/^(addlist|share|joinchat|s|iv|proxy|socks)$/i.test(m[1])) out.add(m[1])
  return [...out]
}
// the newest posts of a public channel, from its web page
// 29 Dec (owner: «به غیر فید، از خبرگزاری‌های معتبر هم خبر بگیر — درباره‌ی ایران، خارجی یا ایرانی»): a source named
// «rss:<key>» is a news agency's RSS feed instead of a Telegram channel; its items come in the same shape as posts, so
// the feed rewrites them in its own words like any post (and never names where they came from)
export const RSS = {
  // checked from the bot's server on 29 Dec (Tasnim and Fars did not answer it, DW's Persian feed was empty)
  irna: 'https://www.irna.ir/rss', isna: 'https://www.isna.ir/rss', mehr: 'https://www.mehrnews.com/rss', khabaronline: 'https://www.khabaronline.ir/rss',
  donya: 'https://www.donya-e-eqtesad.com/rss', bbcfa: 'https://feeds.bbci.co.uk/persian/rss.xml', euronewsfa: 'https://parsi.euronews.com/rss',
  world: 'https://news.google.com/rss/search?q=Iran+when:1d&hl=en-US&gl=US&ceid=US:en'
}
const unx = t => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim()
async function readRss(key) {
  const u = RSS[key]; if (!u) return []
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; V2FallBot)', Accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(9000) })
  if (!r.ok) return []
  const x = await r.text(), out = []
  for (const it of x.split(/<item[\s>]/).slice(1, 31)) {
    const g = tag => { const m = it.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>')); return m ? unx(m[1]) : '' }
    const title = g('title').replace(/\s+-\s+[^-]{2,40}$/, key === 'world' ? '' : '$&'), desc = g('description').slice(0, 1500)
    const link = g('link') || g('guid'), at = Date.parse(g('pubDate') || g('dc:date')) || 0
    if (!title) continue
    // a stable number for the item (the feed keeps «seen» by source and id)
    let h = 0; for (const ch of link || title) h = (h * 31 + ch.charCodeAt(0)) | 0
    const img = (it.match(/<(?:media:content|media:thumbnail|enclosure)[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i) || it.match(/<img[^>]*src="([^"]+)"/i) || [])[1] || ''
    const text = (title + (desc && desc !== title && !desc.startsWith(title) ? '\n\n' + desc : '')).trim()
    // the feed ranks a channel's posts by views; a news item has none, so the newest counts most
    out.push({ id: Math.abs(h) % 2e9, url: /^https?:\/\//.test(link) ? link.trim() : '', text, ph: img ? img.replace(/&amp;/g, '&') : '', fwd: false, rep: false, links: [], title: key, views: at ? Math.max(1, Math.round(1000 - (Date.now() - at) / 6e4)) : 1, at, look: img })
  }
  return out
}
export async function readChannel(name) {
  if (String(name).startsWith('rss:')) return readRss(String(name).slice(4))
  const r = await fetch(`https://t.me/s/${name}`, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; V2FallBot)' }, signal: AbortSignal.timeout(9000) })
  if (!r.ok) return []
  const h = await r.text(), out = []
  const title = ((h.match(/tgme_channel_info_header_title[^>]*>(?:<span[^>]*>)?([^<]+)/) || h.match(/<meta property="og:title" content="([^"]+)"/) || [])[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim()
  for (const part of h.split('data-post="').slice(1)) {
    const id = +(part.match(/^[\w]+\/(\d+)"/) || [])[1]
    if (!id) continue
    const tm = part.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)
    const text = tm ? tm[1].replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim() : ''
    // the post's pictures and clips (an album has several); a clip too big for the web page has no file and is left out
    const pics = [...part.matchAll(/tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'/g)].map(x => ({ t: 'photo', u: x[1] }))
    const vids = [...part.matchAll(/<video[^>]*src="(https:[^"]+)"/g)].map(x => ({ t: 'video', u: x[1].replace(/&amp;/g, '&') }))
    // the web page can carry one clip in two <video> tags (and one picture twice): each file counts once
    const seenU = new Set(), md = pics.concat(vids).filter(x => { const k = String(x.u).split('?')[0].replace(/^https?:\/\/[^/]+/, ''); if (seenU.has(k)) return false; seenU.add(k); return true }).slice(0, 10)
    const thumb = (part.match(/tgme_widget_message_video_thumb[^>]*background-image:url\('([^']+)'/) || [])[1] || ''
    const post = (part.match(/^([\w]+\/\d+)"/) || [])[1] || ''
    // a clip too big for the web page: no file here, so the bot copies the post's clip from the channel itself (its cover picture if that fails)
    const big = !vids.length && thumb && /tgme_widget_message_video/.test(part) ? [{ t: 'copy', u: post, th: thumb }] : null
    const ph = big && !pics.length ? big : md.length > 1 || (md[0] && md[0].t === 'video') ? md : md[0] ? md[0].u : ''
    const fwd = /tgme_widget_message_forwarded_from/.test(part.slice(0, 3000))
    const rep = /tgme_widget_message_reply/.test(part.slice(0, 3000)) // a reply to an earlier post: no sense on its own
    const links = (part.match(/tgme_widget_message_text[\s\S]*?<\/div>/) || [''])[0].match(/href="[^"]+"/g) || []
    const vw = (part.match(/tgme_widget_message_views">([^<]+)</) || [])[1] || '', views = vw ? parseFloat(vw) * (/K/i.test(vw) ? 1e3 : /M/i.test(vw) ? 1e6 : 1) : 0
    const at = Date.parse((part.match(/<time[^>]*datetime="([^"]+)"/) || [])[1] || '') || 0
    out.push({ id, text, ph, fwd, rep, links: links.map(x => x.slice(6, -1)), title, views, at, look: pics[0] ? pics[0].u : thumb })
  }
  return out
}
// politics against the Iranian state is never posted (the owner asked: it would bring trouble to the channel)
// the owner's rule: news about the budget, taxes, the economy and politics may go out; only insults or mockery aimed at the Leader never do
const POL = /(مرگ بر (خامنه|رهبر|دیکتاتور)|خامنه[‌ ]?ای[^.\n]{0,40}(قاتل|جنایتکار|خائن|دزد|کثافت|حرومزاده|بی[‌ ]?شرف|احمق|کفتار|ضحاک)|(قاتل|جنایتکار|خائن|کفتار|ضحاک)[^.\n]{0,20}(خامنه|رهبر)|سید علی گدا|death to khamenei)/iu
const AD = /(تبلیغ|رزرو تبلیغ|خرید ممبر|فروش ویژه|کد تخفیف|جوین شو|عضو شو|عضو بشید|بپیوندید|join|لینک ورود|ارز دیجیتال رایگان|airdrop|ایردراپ|سیگنال|پیش[‌ ]?بینی|شرط[‌ ]?بندی|\bbet\b|bet\b|کازینو|casino|بونوس|bonus|اولین شارژ|شارژ حساب|موجودی حساب|ثبت[‌ ]?نام کن|وارد سایت|سایت رسمی|کانال رسمی|اینجا بخون|اینجا ببین|کلیک کن|همین حالا|از دست نده|فرصت محدود|تخفیف|خرید اشتراک|سفارش|ارسال رایگان|درآمد دلاری|کسب درآمد|پولدار شو|لینک در بیو|👇{1,}|[a-z0-9-]+\.(com|net|io|bet|vip|xyz|top|ir|org|me)\b)/i
// a post that sends readers to another channel or site (cross-promotion) is an ad too
const promo = (src, p) => (stripVpn(p.text).match(/@\w{4,}/g) || []).some(h => h.slice(1).toLowerCase() !== String(src.name).toLowerCase()) || (p.links || []).filter(u => !/(proxy|socks)\?/i.test(u)).some(u => !new RegExp('t\\.me/' + src.name + '(/|$)', 'i').test(u) && !/^#/.test(u))
// VPN talk comes only from the owner's own channel (ArvanPing); from any other channel it is left out
const VPN = /(vpn|وی ?پی ?ان|فیلتر ?شکن|کانفیگ|v2ray|vless|vmess|trojan|shadowsocks|hysteria|پروکسی|پروکسى|proxy|mtproto|سرور مجازی|warp|psiphon|سایفون|tg:\/\/(proxy|socks)|t\.me\/(proxy|socks))/i
// from another channel, only the VPN parts go: each line or sentence that talks about VPNs or proxies (or has a proxy
// link) is taken out, and the rest (a joke, a piece of news) stays — when nothing worth posting is left, the post goes
const stripVpn = t => String(t || '').split('\n').map(l => VPN.test(l) ? l.split(/(?<=[.!؟?؛])\s+/).filter(x => !VPN.test(x)).join(' ') : l).join('\n').replace(/\n{3,}/g, '\n\n').trim()
const OWN = n => /arvanping/i.test(String(n || ''))
// nothing sexual, and nothing that is someone else's work to copy: films, series, music, books, lyrics, paid courses,
// «exclusive» material (the owner asked: no copyright trouble, no adult posts)
const SEX = /(سکس|سکسی|پورن|porn|sex\b|xxx|\+18|۱۸\+|18\+|برهنه|عریان|شهوت|نود\b|nude|onlyfans|اوت?لی ?فنز|بدن داغ|جنسی(?!ت)|سینه‌های|کون\b|کص|کیر|خاک بر سر|ممه|hot girl|دختر داغ|صیغه|همخوابی|خودارضایی)/i
const COPY = /(دانلود (فیلم|سریال|آهنگ|موزیک|کتاب|انیمیشن|بازی)|زیرنویس|دوبله|کیفیت (1080|720|480)|\b(1080p|720p|480p|web-?dl|bluray|x264|x265|hevc)\b|متن (آهنگ|ترانه)|lyrics|pdf کتاب|کتاب صوتی|خلاصه کتاب|دوره (کامل|آموزشی)|پکیج آموزشی|اختصاصی ما|کپی (ممنوع|حرام)|ذکر منبع الزامی|بدون ذکر منبع|©|copyright|کرک ?شده|کرک (ویندوز|بازی|نرم)|crack|لایسنس رایگان|اکانت (نتفلیکس|اسپاتیفای|پریمیوم) رایگان)/i
// a post rewritten in our words with the source named; '' when it is an ad, too short or not news
// the channel's own name and signature lines out of a post: its title (and each part of «هات نیوز | فوری»), its
// username, short «📣 name» lines at the end, «منبع: …», «به گزارش …»
const AGENCY = '(?:رویترز|خبرگزاری\\s+[^\\s،,:]+|فارس[‌ ]?نیوز|فارس|تسنیم[‌ ]?نیوز|تسنیم|ایسنا|ایرنا|ایلنا|مهر|بی[‌ ]?بی[‌ ]?سی|ایران[‌ ]?اینترنشنال|اینترنشنال|آکسیوس|پولیتیکو|سی[‌ ]?ان[‌ ]?ان|الجزیره|العربیه|آسوشیتدپرس|آسوشیتد\\s+پرس|خبرگزاری فرانسه|فاکس[‌ ]?نیوز|نیویورک[‌ ]?تایمز|وال[‌ ]?استریت[‌ ]?ژورنال|واشنگتن[‌ ]?پست|بلومبرگ|سی[‌ ]?ان[‌ ]?بی[‌ ]?سی|اسکای[‌ ]?نیوز|یورونیوز|دیجیاتو|زومیت|ورزش[‌ ]?سه|تابناک|خبرآنلاین|همشهری|انتخاب|جماران|میزان|صدا\\s*و\\s*سیما|شبکه\\s+[^\\s،,:]+)(?![\\p{L}])'
const AG_HEAD = new RegExp('^([\\p{Extended_Pictographic}\\uFE0F\\s]*)' + AGENCY + '\\s*(?:به نقل از[^،:]{0,30})?\\s*(?:اعلام کرد|گزارش داد|نوشت|مدعی شد|خبر داد|گزارش کرد)?\\s*(?:که\\s*)?[:：،]?\\s*', 'u')
const AG_MID = new RegExp('(?:به گزارش|به نقل از|طبق گزارش|بنا بر گزارش)\\s+' + AGENCY + '[^،,:\\n]{0,25}[،,:]\\s*', 'gu')
const noAgency = t => String(t || '').split('\n').map(l => l.replace(AG_HEAD, '$1').replace(AG_MID, '')).join('\n')
function unsign(text, src, p) {
  const names = [p.title, src.label, src.name].filter(Boolean).flatMap(x => [x, ...String(x).split(/\s*[|｜•·\-–—:]\s*/)]).map(x => x.replace(/[^\p{L}\p{N}\s]/gu, '').trim()).filter(x => x.length >= 4 && !/^(فوری|خبر|اخبار|خبری|news|رسمی|کانال|تلگرام|official|channel|ایران|iran|آنلاین|online|جدید)$/i.test(x))
  const esc2 = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let t = String(text || '').replace(/https?:\/\/\S+|t\.me\/\S+|@\w{4,}/g, ' ')
  for (const n of names) t = t.replace(new RegExp(esc2(n), 'gi'), ' ')
  let lines = t.split('\n').map(l => l.trim().replace(/\s*[|｜]\s*[^\s|｜.!؟?]{2,20}(\s[^\s|｜.!؟?]{2,20})?\s*$/u, '').replace(/([.!؟?])\s*[|｜]\s*$/u, '$1'))
  lines = lines.filter(l => !/^(منبع|source|کانال|channel|join|عضویت|🆔|👇)/i.test(l.replace(/^[^\p{L}]+/u, '')))
  while (lines.length && lines[lines.length - 1].replace(/[^\p{L}\p{N}]/gu, '').length < 12) lines.pop() // signature lines at the end
  return lines.join('\n').replace(/(به گزارش|به نقل از|منبع:)[^،,:\n]{0,40}[،,:]?\s*/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}
// why a post would be left out (for /feed check), '' when it would be posted
const median = a => { const b = a.filter(x => x > 0).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0 }
// «only popular posts» (/feed top on): a post waits until it is 20 minutes old, then needs at least half the views a
// post of that channel usually gets (the median of the older posts on its page); 'wait' or 'low'
// a post that is doing much better than its channel's usual (twice the middle views of its older posts, after 20
// minutes): sent even when the hour's quota is used up (up to 3 such a hour)
// live sport (the owner asked): a goal, a final score, a red card… goes at once, outside the hourly 5 (up to 8 an hour)
const LIVE = /(⚽|🥅|گل\s*(اول|دوم|سوم|چهارم|پنجم|تساوی|برتری|مساوی|زد|زدند|خورد)|گلزنی|نتیجه\s*(نهایی|بازی)|پایان\s*(بازی|نیمه|مسابقه)|نیمه\s*(اول|دوم)\s*(تمام|به پایان)|دقیقه\s*[\d۰-۹]{1,3}|کارت\s*قرمز|پنالتی|ضربات\s*پنالتی|سوت\s*(پایان|آغاز)|زنده\s*[:|]|#زنده|LIVE|FT\b|HT\b|[\d۰-۹]{1,2}\s*[-–]\s*[\d۰-۹]{1,2})/i
const SPORT = /(فوتبال|لیگ|جام|بازی|تیم|پرسپولیس|استقلال|سپاهان|تراکتور|رئال|بارسا|بارسلونا|منچستر|لیورپول|آرسنال|چلسی|بایرن|اینتر|میلان|یوونتوس|پاری|سن ?ژرمن|والیبال|کشتی(?:‌| )?گیر|کشتی (?:آزاد|فرنگی|ساحلی|کج|پهلوانی)|(?:تیم ملی|فدراسیون|لیگ برتر|قهرمانی) کشتی|فوتسال|بسکتبال|ملی|الهلال|النصر|⚽|🏆)/
const isLive = (s, p) => LIVE.test(p.text || '') && (s.topic === 'sport' || SPORT.test(p.text || '')) && (!p.at || Date.now() - p.at < 90 * 60e3)
function isHot(posts, p) {
  if (!p.at || !p.views || Date.now() - p.at < 20 * 60e3) return false
  const m = median(posts.filter(q => q.id < p.id && q.at && Date.now() - q.at > 3600e3).map(q => q.views))
  return !!m && p.views >= m * 2 && p.views >= 300
}
function popular(posts, p) {
  if (!p.at || !p.views) return ''
  if (Date.now() - p.at < 20 * 60e3) return 'wait'
  const m = median(posts.filter(q => q.id < p.id && q.at && Date.now() - q.at > 3600e3).map(q => q.views))
  return m && p.views < m * 0.5 ? 'low' : ''
}
function whyNot(src, p) {
  const own = OWN(src.name), body = own ? p.text : stripVpn(p.text), t = unsign(body, src, p)
  if (p.fwd) return 'فوروارد از جای دیگر'
  if (p.rep) return 'ریپلای'
  if (t.length < 40) return own || !VPN.test(p.text) ? 'کوتاه یا بی‌متن' : 'فقط VPN/پروکسی'
  if (AD.test(body) || promo(src, p)) return 'تبلیغ'
  if (POL.test(body)) return 'سیاسی'
  if (BLOCKRE && BLOCKRE.test(body)) return 'کلمه‌ی ممنوع تو'
  if (SEX.test(p.text)) return '+۱۸'
  if (COPY.test(body)) return 'کپی‌رایت'
  return ''
}
// a name on the picture or the clip: another channel's @id, a website, a logo with a name, a watermark. The first
// picture (or the clip's still frame) is read by the vision models; '' when nothing is written on it
async function markOn(env, url) {
  if (!url) return ''
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) }); if (!r.ok) return ''
    const b = new Uint8Array(await r.arrayBuffer()); if (b.length > 4e6) return ''
    const a = await Promise.race([seeImage(env, b, 'Look only for text that names a source written ON this picture: a Telegram @username, a channel or page name, a website address, or a watermark added by a channel — look closely also for FAINT, semi-transparent or small watermarks anywhere (the middle, between two parts of a graphic, a corner), in Persian or Latin letters, often with a Telegram paper-plane ✈ or a logo next to it (30 Dec: «بیست‌ودو · Bistodo» faint in the middle of a score graphic was missed). NOT a source (ignore these): a TV broadcast scoreboard or clock, a TV channel or league logo of the broadcast itself, team names, players\' names and sponsors on shirts, signs in a stadium. Reply with exactly NONE if there is none; otherwise reply with that text only, nothing else.', true), new Promise(res => setTimeout(() => res(''), 12000))])
    const t = String(a || '').trim()
    return !t || /^none\b/i.test(t) || t.length > 80 ? '' : t
  } catch (e) { return '' }
}
// what a picture shows, for a post whose text leans on it («this guy scored 23 goals» with the player only in the
// photo): teams and score on a broadcast scoreboard, names on shirts, the event. One line, nothing guessed.
async function picInfo(env, url) {
  if (!url) return ''
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) }); if (!r.ok) return ''
    const b = new Uint8Array(await r.arrayBuffer()); if (b.length > 4e6) return ''
    const a = await Promise.race([seeImage(env, b, 'In one short English line, say only what is clearly written or plainly visible in this picture that tells what it is about: teams and score and minute on a broadcast scoreboard, names and numbers on shirts, the competition logo, the event. Do not guess a person\'s identity from their face. Reply NONE if nothing like that is visible.', true), new Promise(res => setTimeout(() => res(''), 12000))])
    const t = String(a || '').trim(); return !t || /^none\b/i.test(t) ? '' : t.slice(0, 220)
  } catch (e) { return '' }
}
const FEEDBY = {}
// light Persian spelling fixes on everything the feed sends (AI answers and the no-AI fallback): Arabic ی/ک, the
// half-space of «می/نمی» verbs and «ها», and words source channels often misspell (owner, 27 Dec: «رویدتز»)
const TYPO = [[/دونالند/g, 'دونالد'], [/ترامب/g, 'ترامپ'], [/نتانیاهوو/g, 'نتانیاهو'], [/پزشکیانن/g, 'پزشکیان'], [/روی?دتز|رويترز|رویتز|رویترذ/g, 'رویترز'], [/اسوشیتدپرس|آسوشیتدپرس/g, 'آسوشیتدپرس'], [/خبرگذاری/g, 'خبرگزاری'], [/گذارش/g, 'گزارش'], [/پهباد/g, 'پهپاد'], [/اردوگاة/g, 'اردوگاه'], [/طلاش/g, 'تلاش'], [/مسعله/g, 'مسئله'], [/ارائح/g, 'ارائه'], [/بلاخره/g, 'بالاخره'], [/علاالخصوص/g, 'علی‌الخصوص'], [/هیئت ?مدیره/g, 'هیئت‌مدیره'], [/انشالله/g, 'ان‌شاءالله']]
export function faFix(t) {
  let x = String(t || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک')
  for (const [re, w] of TYPO) x = x.replace(re, w)
  x = x.replace(/(^|[\s(«])(ن?می) (?=[\u0600-\u06FF]{2,})/g, '$1$2\u200c').replace(/([\u0600-\u06FF]{2,}) (ها|های|هایی|هایم|هایش|هایمان|هایتان|هایشان)(?=[\s.,!؟?»):؛]|$)/g, '$1\u200c$2')
  return x.replace(/[ \t]{2,}/g, ' ')
}
async function rewrite(env, src, p) { const out = await rewrite0(env, src, p); return typeof out === 'string' && out ? faFix(out) : out }
async function rewrite0(env, src, p) {
  const own = OWN(src.name), body = own ? p.text : stripVpn(p.text)
  const t = unsign(body, src, p)
  if (t.length < 40 || p.rep || (!src.hand && (AD.test(body) || promo(src, p))) || POL.test(body) || (BLOCKRE && BLOCKRE.test(body)) || SEX.test(p.text) || COPY.test(body)) return ''
  const r = await Promise.race([runChain(env, NOWFACTS + `You edit a Persian Telegram news channel. ${p.pic ? `The post's picture shows: ${p.pic}. Use it to say who or what the post is about (teams, score, minute), but never name a person only from how they look. ` : ''}Rewrite the post below as a short Persian post in your own words (1-4 sentences), spelling every person's and place's name the standard Persian way (دونالد ترامپ, not «دونالند»; check each name letter by letter), keeping every fact, number, name and date exactly — and adding NO name, title, number or detail that is not in the post itself (29 Dec: «سخنگوی دولت» became «مهاجرانی» from memory; write only what the post says), and fixing any spelling mistake of the source (Persian words and the Persian spelling of names: رویترز, not رویدتز); the post must be COMPLETE and clear on its own to a reader who never saw the source: say who or what it is about (the player, team, person, company or place by name) — if the post does not say who it is about and you cannot tell for sure from its text, answer SKIP; for sport, give the teams (or player and his team), the competition, the score and the minute when there is one (a match report is the full picture: who scored, the score now, the minute); no insults or swear words about anyone (write neutral words instead); no links, no @ids, no hashtags, no ads, no opinion. When the source points at its picture («ترکیب زیر», «جدول زیر», «برنامه‌ی زیر») the picture goes out with the post: write «با این ترکیب»/«جدول زیر» and, if the picture's description names the players or numbers, list them; never a vague word that means nothing to the reader («ترکیب مشخصی», «یک ترکیب», «ترکیب خاصی»). Start with a fitting emoji, then the news. ${own ? '' : 'Leave out every mention of VPNs, filter-breakers, proxies or configs (keep the rest of the post). '}Do NOT name any Telegram channel or group and write no @ids (news agencies, newspapers and TV like Reuters or BBC may stay)${p.title ? ` (never write «${p.title}»)` : ''}. The channel is about: ${TOPIC[src.topic] || 'news'}. Post ONLY real news, a useful or surprising fact, a short useful tip, or light clean humour. If the post is an ad, betting or gambling, a promotion of any channel, site or product, sends readers somewhere else («اخبار واقعی رو اینجا بخونید»), a call to join something, gossip about private people, insults, mockery or slogans aimed at Iran's Supreme Leader (news, the budget, taxes, the economy and other politics are fine and go out), a bare question or reaction with no news in it, has no real content, ${OWN(src.name) ? '' : ''}or is sexual, suggestive or adult in any way, or is someone else's creative work that would be copied (film/series/music/book downloads, song lyrics, poems or long passages from books, paid courses, «exclusive» material marked not to copy), or is an insult, mockery or a slogan aimed at Iran's Supreme Leader, reply exactly SKIP.`, [{ role: 'user', content: t.slice(0, 2500) }], { role: 'feed', budget: 12500, maxTokens: 1500, step: 4500, tries: 6, whole: true }).catch(() => null), new Promise(res => setTimeout(() => res(null), 13000))])
  if (r && r.by) FEEDBY[r.by] = (FEEDBY[r.by] || 0) + 1
  const a = String(r && r.answer || '').trim()
  if (/^SKIP\b/i.test(a)) return ''
  // a model that refused («I'm sorry, but I can't…», «متأسفم، نمی‌توانم…») never goes out: the post is skipped, not retried
  if (a && /(I['’]?m sorry|I am sorry|I can(no|['’])t|I cannot|unable to (help|assist|continue)|can['’]?t (help|assist|continue)|not able to|as an AI|متأسفم|متاسفم|نمی[‌ ]?توانم (به|در|این|ادامه|کمک)|قادر به .{0,20}نیستم)/i.test(a)) return ''
  // a Persian post must come back in Persian: an answer that is mostly Latin letters is not a rewrite
  if (a && /[\u0600-\u06FF]/.test(t) && (a.match(/[A-Za-z]/g) || []).length > (a.match(/[\u0600-\u06FF]/g) || []).length) return OWN(src.name) ? '' : null
  // a chat-style reply to the post (a model talking to the editor instead of rewriting) never goes out
  if (a && /^(سلام|درود|hi|hello)\b|به نظر می[‌ ]?رسد|آیا می[‌ ]?خواهید|می[‌ ]?توانم (بهتر )?کمک|اگر (کمی )?بیشتر .{0,30}بگویید|لطفاً (متن|پست|محتوا)|as an ai|I can help|would you like/i.test(a)) return OWN(src.name) ? '' : null
  // an answer that stops mid-sentence (the model ran out of room) never goes out: tried again on the next run
  if (a && !/^SKIP/i.test(a) && a.length < 400 && t.length > a.length * 1.6 && !/[.!؟?…»)\]0-9۰-۹\p{Extended_Pictographic}\uFE0F]\s*$/u.test(a.replace(/\s*@\S+\s*$/g, ''))) return OWN(src.name) ? '' : null
  if (!a && !OWN(src.name)) return null // no AI answered: tried again on the next run (the post is not lost)
  if (a) { const o = (unsign(own ? a.replace(/\*\*/g, '') : stripVpn(a.replace(/\*\*/g, '')), src, p)); return o.length >= 15 ? o.slice(0, 900) : '' }
  // no AI answered: the cleaned post — but never a sport post (its pieces need the AI to be complete) and never one
  // with insults or one too short to stand alone
  if (src.topic === 'sport' || LIVE.test(t) || t.length < 70 || /بی[‌ ]?شرف|بی[‌ ]?ناموس|کثافت|حرومزاده|احمق|خر\b|گاو\b|لعنتی|مادر\s*ج|پدر\s*س/.test(t)) return ''
  return '🔴 ' + (t).replace(/^[🔴🟥❗️‼️⚡️\s]+/u, '').split('\n').filter(l => l.trim() && !(l.length < 40 && /[|｜]/.test(l)) && !(src.label && l.includes(src.label))).slice(0, 4).join('\n').slice(0, 600) // no AI answered: the cleaned post, without any source's name
}
// Tehran's date and hour (UTC+3:30)
const teh = () => { const d = new Date(Date.now() + 3.5 * 3600e3); return { day: d.toISOString().slice(0, 10), h: d.getUTCHours() } }
// a picture or clip from the channels' web page: Telegram often cannot fetch those CDN addresses itself, so the bot
// downloads it and uploads the file (photos up to 10 MB, clips up to 45 MB); a file id is sent as it is
async function grab(u, max) {
  if (!/^https?:/.test(u)) return null
  try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://t.me/' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) return null
    const n = +(r.headers.get('content-length') || 0); if (n > max) return null
    const b = await r.arrayBuffer(); return b.byteLength > max ? null : new Blob([b], { type: r.headers.get('content-type') || '' }) } catch (e) { return null }
}
async function upload(env, method, form) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', body: form }); return await r.json() } catch (e) { return {} }
}
const kindOf = t => t === 'video' ? 'video' : t === 'animation' ? 'animation' : 'photo'
async function sendOne(env, chat, x, caption) {
  if (x.t === 'copy') { // the clip itself from the source channel, without its caption; else its cover picture
    const [ch, id] = String(x.u).split('/'), r = await call(env, 'copyMessage', { chat_id: chat, from_chat_id: '@' + ch, message_id: +id, caption: caption || '' })
    if (r && r.ok) return r
    return x.th ? sendOne(env, chat, { t: 'photo', u: x.th }, caption) : r
  }
  const k = kindOf(x.t), method = 'send' + k[0].toUpperCase() + k.slice(1)
  const blob = await grab(x.u, k === 'photo' ? 10e6 : 45e6)
  if (blob) { const f = new FormData(); f.append('chat_id', String(chat)); if (caption) f.append('caption', caption); if (k === 'video') f.append('supports_streaming', 'true'); f.append(k, blob, k === 'photo' ? 'p.jpg' : k === 'video' ? 'v.mp4' : 'a.mp4'); const r = await upload(env, method, f); if (r && r.ok) return r }
  return call(env, method, Object.assign({ chat_id: chat, caption: caption || undefined }, { [k]: x.u }))
}
async function sendGroup(env, chat, L, caption) {
  const f = new FormData(), media = []; let i = 0
  for (const x of L.slice(0, 10)) { const k = kindOf(x.t) === 'video' ? 'video' : 'photo', blob = await grab(x.u, k === 'photo' ? 10e6 : 45e6); const it = { type: k, media: x.u }; if (blob) { const n = 'f' + i++; f.append(n, blob, n + (k === 'photo' ? '.jpg' : '.mp4')); it.media = 'attach://' + n } if (!media.length && caption) it.caption = caption; media.push(it) }
  f.append('chat_id', String(chat)); f.append('media', JSON.stringify(media))
  const r = await upload(env, 'sendMediaGroup', f); if (r && r.ok) return { ok: true, result: (r.result || [])[0] }
  return r
}
// hashtags on every post (owner, 27 Dec), so posts can be found by topic in Telegram search: up to three, from the
// words of the post itself
const TAGS = [[/میوه|سبزی|گوشت|مرغ|تخم[‌ ]?مرغ|برنج|نان|لبنیات|شیر |روغن|قند|شکر|گرانی|ارزانی/, 'قیمت_کالا'], [/وایرال|فضای مجازی|ترند|کاربران شبکه/, 'فضای_مجازی'], [/مسکن|اجاره ?بها|اجاره ?(?:خانه|آپارتمان|مسکن)|اجاره‌نشین|اجاره ?نشین|قیمت (?:خانه|آپارتمان|مسکن)|آپارتمان|بنگاه (?:املاک|مسکن)|املاک/, 'مسکن'], [/حقوق|دستمزد|کارگر|بازنشسته|معلم/, 'معیشت'], [/قیمت|نرخ|گران|تومان/, 'قیمت'], [/فوتبال|لیگ برتر|پرسپولیس|استقلال|سپاهان|تراکتور|رئال|بارسا|لیورپول|منچستر|جام جهانی|گل زد/, 'فوتبال'], [/ورزش|والیبال|کشتی(?:‌| )?گیر|کشتی (?:آزاد|فرنگی|ساحلی|کج|پهلوانی)|(?:تیم ملی|فدراسیون|لیگ برتر|قهرمانی) کشتی|المپیک|بسکتبال|تنیس|فوتسال/, 'ورزش'],
  [/دلار|یورو|نرخ ارز|بازار ارز/, 'قیمت_دلار'], [/طلا|سکه/, 'طلا_و_سکه'], [/بورس|شاخص کل/, 'بورس'], [/بیت ?کوین|تتر|کریپتو|ارز دیجیتال|اتریوم/, 'ارز_دیجیتال'],
  [/تورم|بودجه|مالیات|یارانه|حقوق|بانک مرکزی|اقتصاد/, 'اقتصاد'], [/هوش مصنوعی|ChatGPT|چت ?جی ?پی ?تی|جمنای/i, 'هوش_مصنوعی'], [/گوشی|آیفون|اندروید|سامسونگ|اپل|شیائومی|لپ ?تاپ/, 'فناوری'],
  [/اینترنت|فیلترینگ|فیلتر|VPN|فیلترشکن|استارلینک/i, 'اینترنت'], [/زلزله/, 'زلزله'], [/برف|باران|بارش|سیل|آلودگی هوا|گرد و خاک|دمای هوا|هواشناسی/, 'هواشناسی'],
  [/خودرو|ایران[‌ ]?خودرو|سایپا|بنزین/, 'خودرو'], [/فیلم|سریال|سینما/, 'سینما'], [/آهنگ|خواننده|موسیقی|کنسرت/, 'موسیقی'], [/گیم|پلی[‌ ]?استیشن|بازی ویدیویی|ایکس ?باکس/, 'گیم'],
  [/مجلس|دولت|رئیس[‌ ]?جمهور|وزیر|انتخابات|سخنگو/, 'سیاست'], [/آمریکا|اروپا|روسیه|چین|اسرائیل|اوکراین|ترکیه|عراق|افغانستان/, 'جهان'], [/مدرسه|دانشگاه|کنکور|دانشجو/, 'آموزش'], [/سلامت|بیماری|دارو|بیمارستان|واکسن/, 'سلامت']]
// whole words only: «نان» (bread) was found inside «فرناندز» and a football post got #قیمت_کالا (27 Dec)
const WORD = new Map(), wordRe = re => { let w = WORD.get(re); if (!w) { w = new RegExp('(?:^|[^\\p{L}\\u200c])(?:' + re.source.replace(/\\s$|(?<=[^\\]) \|/g, '|').replace(/ $/, '') + ')(?=$|[^\\p{L}]|\\u200c?(?:ها|های|ی|ه|ش|ان|اش)(?:$|[^\\p{L}]))', 'u' + (re.flags.includes('i') ? 'i' : '')); WORD.set(re, w) } return w }
// 28 Dec (owner: «#مسکن» on a football post — «خارج از خانه» = away game): a sports post gets no money/housing tags
const SPORT_RE = /فوتبال|توپ طلا|بالن دور|فیفا|یوفا|رونالدو|مسی|لیگ برتر|لیگ قهرمانان|جام جهانی|گل ?زن|گلزنی|دقیقه ?\d|بازیکن|سرمربی|ورزش|والیبال|بسکتبال|کشتی(?:‌| )?گیر|کشتی (?:آزاد|فرنگی|ساحلی|کج|پهلوانی)|(?:تیم ملی|فدراسیون|لیگ برتر|قهرمانی) کشتی|المپیک|تنیس|فوتسال/
const NON_SPORT = new Set(['مسکن', 'قیمت', 'قیمت_کالا', 'معیشت', 'طلا_و_سکه', 'قیمت_دلار', 'بورس', 'ارز_دیجیتال', 'خودرو']) // 29 Dec: «توپ طلا» (Ballon d'Or) got #طلا_و_سکه
function tagsFor(text) { const t = String(text || ''), out = [], sport = SPORT_RE.test(t); for (const [re, tag] of TAGS) { if (sport && NON_SPORT.has(tag)) continue; if (out.length >= 3) break; if (wordRe(re).test(t) && !out.includes('#' + tag)) out.push('#' + tag) } if (out.includes('#قیمت_کالا')) { const i = out.indexOf('#قیمت'); if (i >= 0) out.splice(i, 1) } if (!out.length) out.push('#خبر_روز'); if (out.length < 3 && !out.includes('#خبر_روز')) out.push('#خبر'); return out.slice(0, 3).join(' ') }
const cleanBody = (t, c) => { let x = String(t || '').split('\n').filter(l => !/^\s*(⏳ ارسال خودکار نشد|📰 (<b>)?پست پیشنهادی|🖼 |🎬 |🔗 t\.me\/|📰 این پست را)/.test(l)).join('\n'); if (c && c.sign) for (const sl of String(c.sign).split('\n').map(z => z.trim()).filter(Boolean)) x = x.split('\n').filter(l => l.trim() !== sl).join('\n'); x = x.split('\n').filter(l => !/^\s*(#[^\s#]+\s*)+$/.test(l)).join('\n'); return x.replace(/\n{3,}/g, '\n\n').trim() }
async function publish(env, c, text, ph) {
  text = cleanBody(String(text || '').replace(/^.*(?:اگر درست است بفرست|بررسی خودکار جلویش را گرفت|📰 <b>پست پیشنهادی|📰 پست پیشنهادی).*$\n?/gm, ''), c) // 28 Dec: no review note ever reaches the channel
  // 28 Dec (owner: a post with only «#خبر_روز» and the signature): nothing left to say → no text post at all; a picture/clip
  // with no words goes out without tags
  const words = text.replace(/[^\p{L}\p{N}]/gu, '').length, hasMedia = Array.isArray(ph) ? ph.length > 0 : !!ph
  if (words < 12 && !hasMedia) return { ok: false, empty: true }
  // 28 Dec (owner: «قیمت انواع سیمان… کاهش یافت» with only a title picture): a price post with no price in its text says nothing —
  // the list was inside the source's video or picture; it is left out (a post that names a figure still goes)
  { const body = text.replace(/#\S+/g, '').replace(/@\w+/g, ''); if (/قیمت|نرخ/.test(body) && !/[\d۰-۹٠-٩]{2,}|[\d۰-۹٠-٩][.,٫/][\d۰-۹٠-٩]/.test(body.replace(/\b(?:۱۴۰\d|140\d)\b|[\d۰-۹]{1,2}\s*(?:دی|بهمن|اسفند|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر)/g, ''))) return { ok: false, empty: true } }
  // last guard: the same text never goes out twice in 6 hours, whichever run or button sends it (atomic in D1)
  try { const d = env.STATS; if (d && d.prepare) { await FS(env).get('feed:lock'); const n = text.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 160), now = Date.now()
    const r = await d.prepare("INSERT INTO feedkv (k, v, exp) VALUES (?1, ?2, ?3) ON CONFLICT (k) DO UPDATE SET v = excluded.v, exp = excluded.exp WHERE feedkv.exp < ?4").bind('pub:' + n, String(now), now + 6 * 3600e3, now).run()
    if (r && r.meta && r.meta.changes === 0) return { ok: false, dup: true } } } catch (e) {}
  try { const k = 'feed:day:' + teh().day, l = JSON.parse(await FS(env).get(k) || '[]'); l.push(text.slice(0, 400)); await FS(env).put(k, JSON.stringify(l.slice(-40)), { expirationTtl: 2 * 86400 }) } catch (e) {} // for the 21:00 digest
  if (words >= 12 && c.tags !== false && !/(^|\s)#[^\s#]+\s*$/.test(text.trim())) text = text.trimEnd() + '\n\n' + tagsFor(text)
  const body = (text.trim() ? text + (c.sign ? '\n\n' + c.sign : '') : (c.sign || '')), cap = body.length <= 1024
  const L = Array.isArray(ph) ? ph : ph ? [{ t: 'photo', u: ph }] : []
  // ph: a photo (URL or file id), or a list of pictures and clips (an album, a clip); a text too long for a caption goes as its own message after the media
  if (L.length) {
    const r = L.length === 1 ? await sendOne(env, c.to, L[0], cap ? body : '') : await sendGroup(env, c.to, L, cap ? body : '')
    if (r && r.ok) return cap ? r : call(env, 'sendMessage', { chat_id: c.to, text: body.slice(0, 4000), link_preview_options: { is_disabled: true } })
  }
  return call(env, 'sendMessage', { chat_id: c.to, text: body.slice(0, 4000), link_preview_options: { is_disabled: true } })
}

// «خبرهای امروز»: at 21:00 Tehran, one post that sums up what the feed published today (owner's choice, /feed digest on)
async function digest(env, c, force) {
  const t = teh(), flag = 'feed:dg:' + t.day
  if (!force && (t.h !== 21 || await FS(env).get(flag))) return false
  const l = JSON.parse(await FS(env).get('feed:day:' + t.day) || '[]')
  if (l.length < 3) { if (!force) await FS(env).put(flag, '1', { expirationTtl: 2 * 86400 }); return false }
  let out = ''
  const r = await runChain(env, NOWFACTS + 'You edit a Persian Telegram channel. Below are today\'s posts. Write «خبرهای امروز» as 5-8 short Persian bullet lines, each starting with a fitting emoji, the most important first; keep facts and numbers exactly; no sources, channel names, links or opinion; nothing political against Iran\'s government, nothing sexual. Output only the lines.', [{ role: 'user', content: l.join('\n---\n').slice(0, 6000) }], { budget: 20000, maxTokens: 600 }).catch(() => null)
  out = String(r && r.answer || '').replace(/\*\*/g, '').trim()
  if (!out || /^SKIP/i.test(out)) out = l.slice(-8).map(x => '▫️ ' + x.replace(/^🔴\s*/, '').split('\n')[0].slice(0, 140)).join('\n')
  await FS(env).put(flag, '1', { expirationTtl: 2 * 86400 })
  const body = '🗞 <b>خبرهای امروز</b>\n\n' + esc(out) + '\n\n#خبرهای_امروز ' + tagsFor(out).split(' ').slice(0, 2).join(' ') + (c.sign ? '\n\n' + esc(c.sign) : '')
  const res = await call(env, 'sendMessage', { chat_id: c.to, text: body.slice(0, 4000), parse_mode: 'HTML', link_preview_options: { is_disabled: true } })
  return !!(res && res.ok)
}

// the same story from two channels (or the same post again) goes out once: the words of the last 300 posts are kept,
// and a new one that shares most of its words with one of them is left out
const words = t => [...new Set(String(t || '').replace(/[ي]/g, 'ی').replace(/[ك]/g, 'ک').replace(/[\u200c]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 2))]
const STOP = new Set('برای این که از با به در را تا هم یک های است بود شد کرد شده می‌شود اند ها ای آن و یا اما'.split(' '))
async function seenBefore(env, text) {
  const w = words(text).filter(x => !STOP.has(x)).slice(0, 60)
  if (w.length < 4) return false
  let l = []
  try { l = JSON.parse(await FS(env).get('feed:seen') || '[]') } catch (e) {}
  for (const o of l) { const set = new Set(o); const both = w.filter(x => set.has(x)).length; if (both / Math.min(w.length, o.length) >= 0.6) return true }
  return false
}
const overlap = (a, b) => { const A = new Set(words(a).filter(x => !STOP.has(x))), B = words(b).filter(x => !STOP.has(x)); return B.length && A.size ? B.filter(x => A.has(x)).length / Math.min(A.size, B.length) : 0 }
// 28 Dec (owner: «check the news before it goes out»): what the rewrite says that its source does not — numbers first (exact,
// no AI), then names, titles and places (a short AI check). '' = fine; otherwise a short Persian reason, and the post
// waits for the owner instead of going out (the «هنیه» post would have been held).
const latinD = t => String(t || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/(\d)[,٬،](?=\d{3}\b)/g, '$1')
async function factCheck(env, src, text, quick) {
  const S = latinD(src), N = [...new Set((latinD(text).match(/\d+(?:[.\/٫]\d+)?/g) || []).filter(x => x.replace(/\D/g, '').length >= 2))]
  const miss = N.filter(x => !S.includes(x) && !S.includes(x.replace('٫', '.')))
  if (miss.length) return 'عددهایی که در منبع نیست: ' + miss.slice(0, 4).join('، ')
  if (quick || String(src || '').length < 40) return ''
  const r = await Promise.race([runChain(env, 'You fact-check a Persian news channel. Compare the REWRITE with its SOURCE. List ONLY people\'s names, job titles/roles (current/former/acting), organisations or places that appear in the REWRITE but are not in the SOURCE or contradict it (a name swapped for another, a title added). Wording, order and translation of the same names are fine. Reply exactly OK if there is nothing, otherwise one short Persian line naming each problem in «» quotes.', [{ role: 'user', content: 'SOURCE:\n' + String(src).slice(0, 2500) + '\n\nREWRITE:\n' + String(text).slice(0, 1500) }], { budget: 9000, maxTokens: 120, role: 'bg' }).catch(() => null), new Promise(r => setTimeout(() => r(null), 10000))])
  const a = String(r && r.answer || '').trim()
  return !a || /^OK\b/i.test(a) || !/«[^»]{2,}»/.test(a) ? '' : a.slice(0, 200)
}
async function sameStory(env, text, recent) {
  const r = await Promise.race([runChain(env, 'You check a Persian news channel for repeats. Reply with exactly SAME if the NEW post reports the same news event as any of the RECENT posts (even in other words, from another source, or with a small update), otherwise reply exactly NEW.', [{ role: 'user', content: 'RECENT:\n' + recent.map((x, i) => (i + 1) + '. ' + x).join('\n') + '\n\nNEW:\n' + text.slice(0, 600) }], { role: 'feed', budget: 6000, maxTokens: 5 }).catch(() => null), new Promise(res => setTimeout(() => res(null), 9000))])
  return /^\s*SAME/i.test(String(r && r.answer || ''))
}
async function remember(env, text) {
  const w = words(text).filter(x => !STOP.has(x)).slice(0, 60)
  if (w.length < 4) return
  let l = []
  try { l = JSON.parse(await FS(env).get('feed:seen') || '[]') } catch (e) {}
  l.push(w); await FS(env).put('feed:seen', JSON.stringify(l.slice(-300)), { expirationTtl: 7 * 86400 })
}

// even spread (/feed gap 12) and quiet hours (/feed quiet 1-7): posts wait in a queue and go out one at a time
async function queueGet(env) { try { return JSON.parse(await FS(env).get('feed:queue') || '[]') } catch (e) { return [] } }
async function queuePush(env, x, first) { const q = await queueGet(env); if (first) q.unshift(x); else q.push(x); await FS(env).put('feed:queue', JSON.stringify(q.slice(-40))) }
const inQuiet = (q, h) => { const m = String(q || '').match(/^(\d{1,2})\s*-\s*(\d{1,2})$/); if (!m) return false; const a = +m[1], b = +m[2]; return a <= b ? h >= a && h < b : h >= a || h < b }
async function queueTick(env, c) {
  if (!c.gap && !c.quiet) return
  if (inQuiet(c.quiet, teh().h)) return
  const last = +(await FS(env).get('feed:qlast')) || 0
  if (Date.now() - last < Math.max(1, c.gap || 1) * 60e3) return
  const q = await queueGet(env); if (!q.length) return
  const x = q.shift(); await FS(env).put('feed:queue', JSON.stringify(q)); await FS(env).put('feed:qlast', String(Date.now()))
  await publish(env, c, x.text, x.ph)
}
// Friday 20:00 (Tehran): the owner's channel's week — its most-viewed posts and the hours that did best (from its public page)
async function weekReport(env, c, force) {
  const t = teh(), d = new Date(Date.now() + 3.5 * 3600e3)
  if (!force && (d.getUTCDay() !== 5 || t.h !== 20 || await FS(env).get('feed:wk:' + t.day))) return false
  if (!force) await FS(env).put('feed:wk:' + t.day, '1', { expirationTtl: 3 * 86400 })
  const name = String(c.to || '').replace(/^@/, ''); if (!/^[A-Za-z]\w{3,}$/.test(name)) return false
  const posts = (await readChannel(name).catch(() => [])).filter(p => p.at && Date.now() - p.at < 7 * 86400e3 && p.views)
  if (posts.length < 3) return false
  const top = [...posts].sort((a, b) => b.views - a.views).slice(0, 5), hours = {}
  for (const p of posts) { const h = new Date(p.at + 3.5 * 3600e3).getUTCHours(); (hours[h] = hours[h] || []).push(p.views) }
  const best = Object.entries(hours).filter(([, v]) => v.length >= 2).map(([h, v]) => [+h, v.reduce((a, b) => a + b, 0) / v.length]).sort((a, b) => b[1] - a[1]).slice(0, 3)
  const total = posts.reduce((a, p) => a + p.views, 0)
  await say(env, env.TELEGRAM_ADMIN_ID, `📊 <b>هفته‌ی ${esc(c.to)}</b>\n${fa(posts.length)} پست · ${fa(Math.round(total))} بازدید · میانگین ${fa(Math.round(total / posts.length))}\n\n🔝 <b>پربازدیدترین‌ها</b>\n${top.map((p, i) => `${['🥇', '🥈', '🥉', '۴.', '۵.'][i]} ${fa(Math.round(p.views))} 👁 — ${esc(p.text.replace(/\s+/g, ' ').slice(0, 60))}… t.me/${esc(name)}/${p.id}`).join('\n')}${best.length ? `\n\n⏰ <b>بهترین ساعت‌ها</b>: ${best.map(([h]) => fa(h) + ':۰۰').join('، ')}` : ''}`)
  return true
}

async function runLock(env) {
  const d = env.STATS; if (!d || !d.prepare) return true
  try { await FS(env).get('feed:lock') // makes sure the table exists
    const now = Date.now(), r = await d.prepare("INSERT INTO feedkv (k, v, exp) VALUES ('feed:runlock', ?1, NULL) ON CONFLICT (k) DO UPDATE SET v = excluded.v WHERE CAST(feedkv.v AS INTEGER) < ?2").bind(String(now), now - 240e3).run()
    return !!(r && r.meta && r.meta.changes) } catch (e) { return true }
}
// every 5 minutes
export async function feedCron(env) {
  const c = await cfgGet(env)
  // the news agencies (owner, 29 Dec): on unless the owner turned them off in the mini app; one more source each
  if (c.agencies !== false) for (const k of Object.keys(RSS)) if (!c.src.some(x => x.name === 'rss:' + k)) c.src.push({ name: 'rss:' + k, topic: 'news', label: k, auto: false, given: true })
  // the owner asked (23 Dec): sent by itself, 5 an hour, one every 7 minutes at most; more-viewed posts go beyond that
  if (!c.m36) { c.mode = 'auto'; c.rate = 5; c.gap = 7; c.hot = true; c.m36 = 1; await cfgSave(env, c) }
  await FS(env).put('cron:last', String(Date.now())).catch(() => {})
  const T0 = Date.now(), dbg = o => FS(env).put('dbg:feed', JSON.stringify(Object.assign({ at: new Date().toISOString(), ms: Date.now() - T0, mode: c.mode, quiet: c.quiet, gap: c.gap, rate: c.rate, on: c.on, src: (c.src || []).length }, o)), { expirationTtl: 3 * 86400 }).catch(() => {})
  
  // one run at a time (27 Dec: the timer and the self-heal rerun both posted the same news): an atomic D1 lock for 4 minutes
  if (!(await runLock(env))) return // (the skip no longer overwrites the last real run's note)
  if (c.digest && c.to) await digest(env, c).catch(() => {})
  if (c.week !== false && c.to) await weekReport(env, c).catch(() => {})
  if (c.on && c.to) await queueTick(env, c).catch(() => {})
  if (!c.on || !c.to || !c.src.length) return
  const hour = new Date().toISOString().slice(0, 13), sentKey = 'feed:n:' + hour
  let sent = +(await FS(env).get(sentKey)) || 0; const sentStart = sent
  const admin = env.TELEGRAM_ADMIN_ID
  // many channels (a whole folder): read up to 24 per run, in turn, all at once
  const lean = (await FS(env).get('lean').catch(() => '')) === new Date().toISOString().slice(0, 10) // near the free allowance (gstrong.js)
  const per = Math.min(lean ? 6 : 12, c.src.length) /* 12 pages a run: a Worker run has ~50 subrequests and the AI needs its share */, rr = (Math.floor(Date.now() / 60e3) * per) % c.src.length, pick = [] // the turn comes from the clock: no write per run
  for (let i = 0; i < per; i++) pick.push(c.src[(rr + i) % c.src.length])
  const pages = await Promise.all(pick.map(s => readChannel(s.name).catch(() => [])))
  { const i = pick.findIndex((s, j) => !s.auto && s.topic === 'news' && !s.given && pages[j].length) // channels added before topics were detected
    if (i >= 0) { const t = await topicOf(env, pages[i]).catch(() => 'news'); const x = c.src.find(y => y.name === pick[i].name); if (x) { x.topic = t; x.auto = true; await cfgSave(env, c) } } }
  // the new posts worth taking, from every channel read; up to 5 are rewritten at the same time (a background run has
  // about 30 seconds), the rest wait for the next run
  const lasts = await Promise.all(pick.map(s => FS(env).get('feed:last:' + s.name).then(v => +v || 0)))
  const done = {}, cand = [], why = { pages: pages.filter(x => x.length).length, empty: pages.filter(x => !x.length).length, fresh: 0, fwd: 0, low: 0, wait: 0, filt: 0, seen: 0 }
  for (const [si, s] of pick.entries()) {
    const posts = pages[si], last = lasts[si]
    if (!posts.length) continue
    if (!last) { await FS(env).put('feed:last:' + s.name, String(Math.max(...posts.map(p => p.id)))); continue } // first look at a channel: start from now, not its history
    done[s.name] = last
    for (const p of posts.filter(p => p.id > last).sort((a, b) => a.id - b.id).slice(-6)) {
      const live = c.live !== false && !p.fwd && isLive(s, p)
      if (live) { if (whyNot(s, p) || await seenBefore(env, p.text)) { if (!cand.some(x => x.s === s)) done[s.name] = Math.max(done[s.name], p.id); continue } cand.push({ s, p, live: true }); continue }
      const pop = c.top && !p.fwd && !whyNot(s, p) ? popular(posts, p) : ''
      why.fresh++
      if (pop === 'wait') { why.wait++; break } // too new to judge: this channel waits for the next run from here
      { const wn = whyNot(s, p); if (p.fwd) why.fwd++; else if (pop === 'low') why.low++; else if (wn) { why.filt++; why[wn] = (why[wn] || 0) + 1 } }
      if (p.fwd || pop === 'low' || whyNot(s, p) || await seenBefore(env, p.text)) { if (!cand.some(x => x.s === s)) done[s.name] = Math.max(done[s.name], p.id); continue }
      cand.push({ s, p, hot: c.hot !== false && isHot(posts, p) })
    }
  }
  
  if (cand.length) await FS(env).put('feed:found', String(Date.now()))
  else { const lf = +(await FS(env).get('feed:found')) || 0; if (!lf) await FS(env).put('feed:found', String(Date.now())); else await feedQuiet(env, lf, c).catch(() => {}) }
  const hotKey = 'feed:hot:' + hour, hotN = +(await FS(env).get(hotKey)) || 0
  const liveKey = 'feed:live:' + hour, liveN = +(await FS(env).get(liveKey)) || 0
  // 29 Dec (owner: «کل فید شده ورزشی»): sport may be at most a third of an hour's posts — live match posts 3 an hour
  // (were 8), and once the hour's sport share is used up the other topics go first and sport waits
  const isSport = x => x.live || x.s.topic === 'sport' || (SPORT.test(x.p.text || '') && x.s.topic !== 'news')
  const sportKey = 'feed:sport:' + hour, sportN = +(await FS(env).get(sportKey)) || 0
  const liveT = cand.filter(x => x.live).slice(0, Math.max(0, Math.min(3 - liveN, 3 - sportN)))
  if (liveT.length) await FS(env).put(liveKey, String(liveN + liveT.length), { expirationTtl: 7200 })
  // the channel's own audience (learned hourly from the views of its posts): busy hours get up to half again as many
  // posts, quiet hours fewer — the hourly cap stays the owner's /feed rate on average
  let rateNow = c.rate; try { const hv = JSON.parse(await FS(env).get('feed:hours') || 'null'); if (hv && hv.f) { const k = hv.f[String(teh().h)]; if (k) rateNow = Math.max(1, Math.round(c.rate * Math.max(0.5, Math.min(1.5, k)))) } } catch (e) {}
  const sportCap = Math.max(1, Math.round(rateNow / 3)), sportLeft = Math.max(0, sportCap - sportN - liveT.length)
  const pool0 = cand.filter(x => !x.hot && !x.live), other = pool0.filter(x => !isSport(x)), sp = pool0.filter(isSport).slice(0, sportLeft)
  const norm = other.concat(sp).slice(0, Math.max(0, Math.min(5, rateNow - sent)))
  const hotT = cand.filter(x => x.hot && !x.live && (!isSport(x) || sportN + liveT.length + norm.filter(isSport).length < sportCap)).slice(0, Math.max(0, 3 - hotN))
  { const n = liveT.length + hotT.filter(isSport).length + norm.filter(isSport).length; if (n) await FS(env).put(sportKey, String(sportN + n), { expirationTtl: 7200 }) }
  const take = liveT.concat(hotT, norm).slice(0, 8)
  if (hotT.length) await FS(env).put(hotKey, String(hotN + hotT.length), { expirationTtl: 7200 })
  // the owner asked: with automatic sending on, the posts left over (this hour's 5 are used up) still come to him as
  // suggestions, to send by hand if he wants: every one, each minute's run (up to 8 a run, the time a run has)
  if (c.mode === 'auto' && c.ownCopy === true && admin) for (const x of cand.filter(x => !take.includes(x)).slice(0, 8)) take.push(Object.assign({}, x, { own: true }))
  for (const { s, p } of take) done[s.name] = Math.max(done[s.name], p.id)
  await Promise.all(take.map(async ({ s, p }) => { if (p.look && (s.topic === 'sport' || LIVE.test(p.text || '') || String(p.text || '').length < 220)) p.pic = await picInfo(env, p.look).catch(() => '') }))
  // the posts going out get the AI first, a few at a time (16 at once overran the free models and most came back empty);
  // the owner's leftover suggestions get it after, only while the run still has time, and are never retried
  const rwAt = Date.now(), texts = new Array(take.length).fill('')
  const pool = async (ids, n, late) => { let k = 0; await Promise.all(Array.from({ length: n }, async () => { while (k < ids.length) { const i = ids[k++]; if (late && Date.now() - rwAt > 14000) { texts[i] = ''; continue } const { s, p } = take[i]; const r = await rewrite(env, s, p).catch(() => ''); texts[i] = late && r === null ? '' : r } })) }
  const [, marks] = await Promise.all([(async () => { await pool(take.map((x, i) => x.own ? -1 : i).filter(i => i >= 0), 3); await pool(take.map((x, i) => x.own ? i : -1).filter(i => i >= 0), 3, true) })(), Promise.all(take.map(({ p }) => c.marks !== false && p.ph ? markOn(env, p.look).catch(() => '') : ''))])
  
  // the same story told in other words (two channels, two wordings): the AI compares each new post with the last ones
  let recent = []; try { recent = JSON.parse(await FS(env).get('feed:recent') || 'null') || JSON.parse(await FS(env).get('feed:day:' + teh().day) || '[]').map(x => x.replace(/\s+/g, ' ').slice(0, 220)).slice(-20) } catch (e) {}
  const same = await Promise.all(texts.map(t => t && recent.length ? sameStory(env, t, recent).catch(() => false) : false))
  const batch = []
  for (const [i, { s, p }] of take.entries()) {
    const text = texts[i], mark = marks[i]
    const own = !!take[i].own
    if (mark && c.mode === 'auto' && !own) p.ph = '' // another channel's name on the picture: the text goes alone
    if (!text || same[i] || await seenBefore(env, text) || batch.some(b => overlap(b, text) >= 0.4)) continue
    batch.push(text); recent.push(text.replace(/\s+/g, ' ').slice(0, 220)); recent = recent.slice(-20); await FS(env).put('feed:recent', JSON.stringify(recent))
    await remember(env, p.text); await remember(env, text)
    if (!own && c.mode === 'auto' && c.check !== false) { const bad = await factCheck(env, p.text, text, !!take[i].live).catch(() => '')
      if (bad) { if (admin) await suggest(env, admin, s, p, text, '🔎 بررسی خودکار جلویش را گرفت — ' + bad + '\nاگر درست است بفرست، وگرنه رد کن', c, mark); continue } }
    if (own) await suggest(env, admin, s, p, text, '⏳ ارسال خودکار نشد (سهم این ساعت پر بود)؛ اگر خواستی دستی بفرست', c, mark)
    else if (c.mode === 'auto' && take[i].live) { await publish(env, c, text, p.ph) } // live sport: now, not after the queue
    else if (c.mode === 'auto' && (c.gap || c.quiet)) { await queuePush(env, { text, ph: p.ph }, take[i].hot); if (!take[i].hot) sent++ }
    else if (c.mode === 'auto') { const r = await publish(env, c, text, p.ph); if (r && r.ok) sent++ }
    else if (admin) { await suggest(env, admin, s, p, text, '', c, mark); sent++ }
  }
  // a post the AI did not answer for goes back: the channel's mark stays just before it, so the next run tries it again
  // (three times at most, then it is let go)
  let retry = 0
  for (const [i, { s, p }] of take.entries()) if (texts[i] === null && !take[i].own) {
    const tk = 'feed:try:' + s.name + ':' + p.id, n = +(await FS(env).get(tk)) || 0
    if (n < 3) { await FS(env).put(tk, String(n + 1), { expirationTtl: 6 * 3600 }); done[s.name] = Math.min(done[s.name], p.id - 1); retry++ }
  }
  // run notes only when the run found something (or every 15 minutes): the free KV allows ~1000 writes a day
  const noteNow = cand.length > 0 || new Date().getUTCMinutes() % 15 === 0
  if (noteNow) try { const dk = 'dbg:feedday', d = JSON.parse(await FS(env).get(dk) || '{}'), hh = String(teh().h).padStart(2, '0'), r = d[hh] = d[hh] || { fresh: 0, cand: 0, skip: 0, noAI: 0, sent: 0 }; if (d._day !== teh().day) { for (const k of Object.keys(d)) delete d[k]; d._day = teh().day; } const r2 = d[hh] = d[hh] || r; r2.fresh += why.fresh; r2.cand += cand.length; r2.skip += texts.filter(x => x === '').length; r2.noAI += texts.filter(x => x === null).length; r2.sent += Math.max(0, sent - sentStart); await FS(env).put(dk, JSON.stringify(d), { expirationTtl: 3 * 86400 }) } catch (e) {}
  if (noteNow) await dbg({ stage: 'end', by: FEEDBY, err: Object.fromEntries(Object.entries(LASTERR).slice(-12)), why, sentBefore: sentStart, cand: cand.length, take: take.length, own: take.filter(x => x.own).length, noAI: texts.filter(x => x === null).length, skipped: texts.filter(x => x === '').length, retry, sentAfter: sent, inQuiet: inQuiet(c.quiet, teh().h) })
  for (const [si, s] of pick.entries()) if (done[s.name] > lasts[si]) await FS(env).put('feed:last:' + s.name, String(done[s.name]))
  await FS(env).put(sentKey, String(sent), { expirationTtl: 7200 })
}
async function suggest(env, admin, s, p, text, note, c, mark) {
      const k = Math.random().toString(36).slice(2, 12)
      await FS(env).put('feedq:' + k, JSON.stringify({ text, ph: p.ph }), { expirationTtl: 2 * 86400 })
      await say(env, admin, (note ? note + '\n' : '') + `📰 <b>پست پیشنهادی</b> از ${esc(s.label)} (${esc(TOPIC[s.topic] || s.topic || '')})${Array.isArray(p.ph) ? `\n${p.ph.filter(x => x.t === 'photo').length ? '🖼 ' + fa(p.ph.filter(x => x.t === 'photo').length) + ' عکس ' : ''}${p.ph.some(x => x.t === 'video' || x.t === 'copy') ? '🎬 ' + fa(p.ph.filter(x => x.t === 'video' || x.t === 'copy').length) + ' کلیپ' : ''}` : p.ph ? '\n🖼 با عکس' : ''}${mark ? `\n⚠️ روی عکس/کلیپ نوشته: «${esc(mark)}» — با «📝 فقط متن» بدون عکس منتشر کن` : ''}\n\n${esc(text)}${c.sign ? '\n\n' + esc(c.sign) : ''}\n\n${p.url ? '🔗 ' + esc(p.url) : String(s.name).startsWith('rss:') ? '' : '🔗 t.me/' + esc(s.name) + '/' + p.id}`, [[{ text: '✅ انتشار', callback_data: 'fd:y:' + k, style: 'success' }, { text: '🗑 رد', callback_data: 'fd:n:' + k, style: 'danger' }]].concat(p.ph ? [[{ text: '📝 فقط متن (بدون عکس و کلیپ)', callback_data: 'fd:t:' + k }]] : []))
}
export async function feedCb(env, c) {
  if (!/^fd:/.test(c.data || '')) return false
  if (String(c.from.id) !== String(env.TELEGRAM_ADMIN_ID || '')) { await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'فقط صاحب ربات.', show_alert: true }); return true }
  const [, a, k] = c.data.split(':'), cfg = await cfgGet(env)
  if (a === 'f' || a === 'r') { // a forwarded post
    const f = JSON.parse(await FS(env).get('feedf:' + k) || 'null')
    if (!f) { await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'دیگر نیست.' }); return true }
    await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: '⏳' })
    const clean = (OWN(f.from) ? f.t : stripVpn(f.t)).replace(/https?:\/\/\S+|t\.me\/\S+|@\w{4,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
    const text = a === 'f' ? (await rewrite(env, { label: '', name: f.from, hand: 1 }, { text: f.t }) || '') : clean
    if (!text) { await call(env, 'editMessageText', { chat_id: c.message.chat.id, message_id: c.message.message_id, text: '⛔️ هوش مصنوعی بازنویسی‌اش نکرد — قانون‌های کانال اجازه نمی‌دهند (محتوای جنسی یا +۱۸، تبلیغ، سیاست علیه نظام، یا خبری در آن نبود). اگر خودت می‌خواهی منتشر شود، «📋 همین متن» را بزن.', reply_markup: { inline_keyboard: [[{ text: '📋 همین متن', callback_data: 'fd:r:' + k }]] } }); return true }
    const r = await publish(env, cfg, text, f.ph)
    await FS(env).delete('feedf:' + k)
    await call(env, 'editMessageText', { chat_id: c.message.chat.id, message_id: c.message.message_id, text: r && r.ok ? '✅ در کانال منتشر شد:\n\n' + text.slice(0, 3500) : '❗️ نشد؛ ربات در کانال ادمین است؟' })
    return true
  }
  let q = JSON.parse(await FS(env).get('feedq:' + k) || 'null')
  if (!q && /^[ynt]$/.test(a) && c.message && c.message.text && !/منتشر شد|رد شد/.test(JSON.stringify(c.message.reply_markup || ''))) {
    // KV may not have reached this data centre yet: the post is in the message itself (between the title and the sign or the 🔗 line)
    // 28 Dec: a review note («🔎 … / اگر درست است بفرست، وگرنه رد کن») sits above the title; everything up to the «📰» title line goes
    const L = c.message.text.split('\n'), ti = L.findIndex(x => /^📰/.test(x))
    let t = L.slice(ti >= 0 ? ti + 1 : 1).join('\n').replace(/\n*🔗[^\n]*$/, '').replace(/^(?:🖼[^\n]*\n)/, '').replace(/^.*(?:اگر درست است بفرست|بررسی خودکار جلویش را گرفت).*$\n?/gm, '').trim()
    if (cfg.sign && t.endsWith(cfg.sign.trim())) t = t.slice(0, -cfg.sign.trim().length).trim()
    if (t) q = { text: t, ph: '' }
  }
  if (!q) { await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'این پست دیگر نیست.' }); return true }
  await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: a === 'n' ? '🗑 رد شد' : '⏳ در حال انتشار…' }) // answered at once, so the button never hangs
  let ok = true, why = ''
  if (a === 'y' || a === 't') { const r = await publish(env, cfg, q.text, a === 't' ? '' : q.ph); ok = !!(r && r.ok); why = (r && r.description) || '' }
  if (ok) await FS(env).delete('feedq:' + k) // a failed one can be tried again
  if (!ok) await say(env, c.message.chat.id, `❗️ در ${esc(cfg.to || '—')} منتشر نشد.\n${esc(why || 'جوابی از تلگرام نیامد')}\n\nربات باید در کانال ادمین با دسترسی «Post messages» باشد؛ بعد دوباره ✅ را بزن.`)
  await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: ok ? [[{ text: a === 'n' ? '🗑 رد شد' : '✅ منتشر شد', callback_data: 'fd:x' }]] : ((c.message.reply_markup || {}).inline_keyboard || []) } })
  return true
}

// the owner forwards any post (also from private channels he is in): rewrite it and publish, or publish it as it is
export async function feedForward(env, m) {
  // 30 Dec: an album comes as one message per picture and only one has the text — the others were answered with the
  // bot's help line and the post went out with one picture. Now every picture of the album joins the same post.
  const one = m.photo ? { t: 'photo', u: m.photo[m.photo.length - 1].file_id } : m.video ? { t: 'video', u: m.video.file_id } : m.animation ? { t: 'animation', u: m.animation.file_id } : null
  if (m.forward_origin && m.media_group_id && one) {
    const gk = 'feedg:' + m.media_group_id, G = JSON.parse(await FS(env).get(gk) || '{"ph":[]}')
    if (!G.ph.some(x => x.u === one.u)) G.ph.push(one)
    await FS(env).put(gk, JSON.stringify(G), { expirationTtl: 3600 })
    if (G.k) { const f = JSON.parse(await FS(env).get('feedf:' + G.k) || 'null'); if (f) { f.ph = G.ph.slice(0, 10); await FS(env).put('feedf:' + G.k, JSON.stringify(f), { expirationTtl: 86400 }) } }
    if (!(m.text || m.caption)) return true
  }
  if (!m.forward_origin || !(m.text || m.caption)) return false
  const c = await cfgGet(env)
  if (!c.to) return false
  const k = Math.random().toString(36).slice(2, 12)
  let ph = m.photo ? m.photo[m.photo.length - 1].file_id : m.video ? [{ t: 'video', u: m.video.file_id }] : m.animation ? [{ t: 'animation', u: m.animation.file_id }] : ''
  if (m.media_group_id) { const gk = 'feedg:' + m.media_group_id, G = JSON.parse(await FS(env).get(gk) || '{"ph":[]}'); G.k = k; if (one && !G.ph.some(x => x.u === one.u)) G.ph.unshift(one); await FS(env).put(gk, JSON.stringify(G), { expirationTtl: 3600 }); if (G.ph.length > 1) ph = G.ph.slice(0, 10) }
  const o = m.forward_origin, from = (o.chat && o.chat.username) || (o.sender_chat && o.sender_chat.username) || ''
  await FS(env).put('feedf:' + k, JSON.stringify({ t: String(m.text || m.caption).slice(0, 3000), ph, from }), { expirationTtl: 86400 })
  const ad = AD.test(m.text || m.caption || ''), sx = SEX.test(m.text || m.caption || ''), cp = COPY.test(m.text || m.caption || ''), pol = POL.test(m.text || m.caption || ''), vpn = !OWN(from) && VPN.test(m.text || m.caption || '')
  await call(env, 'sendMessage', { chat_id: m.chat.id, text: `📰 این پست را در ${c.to} منتشر کنم؟${ad ? '\n⚠️ شبیه تبلیغ است (سایت، پیش‌بینی، لینک).' : ''}${sx ? '\n⚠️ محتوای جنسی یا +۱۸ دارد؛ منتشر نکن.' : ''}${cp ? '\n⚠️ ممکن است کپی‌رایت داشته باشد (فیلم، آهنگ، کتاب، دوره).' : ''}${pol ? '\n⚠️ حرف سیاسی دارد؛ بهتر است منتشر نشود.' : ''}${vpn ? '\n⚠️ درباره‌ی VPN است و از کانال ArvanPing نیست.' : ''}`, reply_parameters: { message_id: m.message_id }, reply_markup: { inline_keyboard: [[{ text: '✍️ بازنویسی و انتشار', callback_data: 'fd:f:' + k, style: 'success' }, { text: '📋 همین متن (بدون اسم و لینک)', callback_data: 'fd:r:' + k }]] } })
  return true
}

// /feed in private, the owner only
export async function feedCmd(env, chat, arg) {
  const c = await cfgGet(env), a = String(arg || '').trim(), [sub, ...rest] = a.split(/\s+/), r = rest.join(' ')
  if (sub === 'to') { const t = (r.match(/@[\w]{4,}|-100\d+/) || [])[0]; if (!t) { await say(env, chat, 'مثال: <code>/feed to @odin_club</code>'); return } const x = await call(env, 'getChat', { chat_id: t }); if (!x.ok) { await say(env, chat, '❗️ این کانال پیدا نشد یا ربات عضوش نیست.'); return } c.to = t; await cfgSave(env, c); await say(env, chat, `📰 مقصد: ${esc(t)} — ربات باید در آن ادمین با دسترسی «ارسال پست» باشد.`); return }
  if (sub === 'sign') { c.sign = r.replace(/\\n/g, '\n').slice(0, 300); await cfgSave(env, c); await say(env, chat, '✍️ امضا: ' + (c.sign ? '\n' + esc(c.sign) : 'بدون امضا')); return }
  if (sub === 'add') { // one or several channels: /feed add @a @b t.me/c sport ورزش
    const toks = r.trim().split(/\s+/).filter(Boolean), names = [], rest = []
    for (const t of toks.filter(t => /t\.me\/addlist\//.test(t))) { const l = await folderChannels(t).catch(() => []); if (!l.length) { await say(env, chat, '❗️ تلگرام کانال‌های این لینک پوشه را به ربات نشان نمی‌دهد.\nیوزرنیم‌ها را یک‌جا بفرست (هر تعداد، با فاصله یا هر کدام در یک خط):\n<code>/feed add @a @b @c …</code>'); return } toks.push(...l.map(x => '@' + x)) }
    for (const t of toks.filter(t => !/addlist/.test(t))) { const h = t.match(/^(?:@|(?:https?:\/\/)?t\.me\/(?:s\/)?)([A-Za-z]\w{3,31})\/?$/); if (h) names.push(h[1]); else rest.push(t) }
    if (!names.length && rest[0] && /^[A-Za-z]\w{3,31}$/.test(rest[0]) && !TOPIC[rest[0]]) names.push(rest.shift())
    if (!names.length) { await say(env, chat, '❗️ یوزرنیم واقعی کانال رو بذار (با حروف انگلیسی)، مثلاً:\n<code>/feed add @varzesh3 sport</code>\n<code>/feed add @farsna @isna_ir news</code>\nیا لینکش: <code>/feed add t.me/varzesh3 sport</code>\n\nموضوع را خودم از پست‌های کانال تشخیص می‌دهم؛ اگر خواستی خودت بنویس: news · sport · price · fun · tech · music · edu · game · film'); return }
    const given = rest[0] && TOPIC[rest[0]] ? rest.shift() : '', label = rest.join(' ').slice(0, 30), done = [], bad = []
    // no cap on how many (the owner asked, 27 Dec): the first 24 are read now; the rest are added straight away and each
    // gets its topic the first time a run reads it (a Worker run has ~50 subrequests)
    const all = [...new Set(names.map(x => x.toLowerCase()))], uniq = all.slice(0, 24)
    for (const nm of all.slice(24)) { c.src = c.src.filter(x => x.name.toLowerCase() !== nm).concat({ name: nm, topic: given || 'news', label: label || nm, auto: false, given: !!given }); done.push([nm, given || 'news']) }
    for (let i = 0; i < uniq.length; i += 12) { // checked 12 at a time
      const part = uniq.slice(i, i + 12), got = await Promise.all(part.map(nm => readChannel(nm).catch(() => [])))
      const tps = await Promise.all(part.map((nm, j) => got[j].length ? (given || topicOf(env, got[j]).catch(() => 'news')) : ''))
      part.forEach((nm, j) => { if (!got[j].length) { bad.push(nm); return } c.src = c.src.filter(x => x.name.toLowerCase() !== nm).concat({ name: nm, topic: tps[j], label: label || nm, auto: !given }); done.push([nm, tps[j]]) })
    }
    if (done.length) await cfgSave(env, c)
    await say(env, chat, (done.length ? `➕ اضافه شد:\n${done.map(([x, t]) => `• @${esc(x)}: ${esc(TOPIC[t] || t)}`).join('\n')}\n${given ? '' : '(موضوع از روی پست‌های کانال تشخیص داده شد)\n'}از پست‌های تازه شروع می‌کنم.` : '') + (bad.length ? `\n❗️ خوانده نشد: ${bad.map(x => '@' + esc(x)).join(' ')} (کانال باید عمومی باشد).` : '')); return }
  if (sub === 'del') { c.src = c.src.filter(x => x.name.toLowerCase() !== r.replace('@', '').toLowerCase()); await cfgSave(env, c); await say(env, chat, '🗑 حذف شد.'); return }
  if (sub === 'mode') { c.mode = /auto|خودکار/.test(r) ? 'auto' : 'review'; await cfgSave(env, c); await say(env, chat, c.mode === 'auto' ? '⚡ خودکار: پست‌ها بی‌درنگ در کانال می‌روند.' : '👀 بررسی: هر پست اول با دکمه‌ی ✅ برای تو می‌آید.'); return }
  if (sub === 'rate') { c.rate = Math.max(1, Math.min(30, parseInt(r.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10) || 6)); await cfgSave(env, c); await say(env, chat, `⏱ حداکثر ${fa(c.rate)} پست در ساعت.`); return }
  if (sub === 'check') { // what the bot sees right now in each source channel, and why posts are left out
    const lines = []
    for (let i = 0; i < c.src.length; i += 10) {
      const part = c.src.slice(i, i + 10), got = await Promise.all(part.map(x => readChannel(x.name).catch(() => [])))
      for (const [j, x] of part.entries()) {
        const ps = got[j], last = +(await FS(env).get('feed:last:' + x.name)) || 0
        if (!ps.length) { lines.push(`❗️ @${esc(x.name)}: خوانده نشد`); continue }
        const fresh = ps.filter(q => q.id > last), tail = ps.slice(-5).map(q => whyNot(x, q) || '✅')
        lines.push(`${last ? '•' : '⏳'} @${esc(x.name)} (${esc(TOPIC[x.topic] || x.topic)}): ${last ? `${fa(fresh.length)} پست تازه` : 'هنوز نقطه‌ی شروع ثبت نشده'} · ۵ پست آخر: ${tail.join('، ')}`)
      }
    }
    const lastRun = +(await FS(env).get('cron:last')) || 0
    await say(env, chat, `🔍 <b>وضعیت فید</b>\n${c.on ? '✅ روشن' : '⬜️ خاموش'} · ${c.mode === 'auto' ? '⚡ خودکار' : '👀 با تأیید تو'} · مقصد ${esc(c.to || '—')}\nآخرین اجرای تایمر: ${lastRun ? fa(Math.round((Date.now() - lastRun) / 60000)) + ' دقیقه پیش' : 'هنوز نه'}\n\n${lines.join('\n') || 'منبعی نیست'}`.slice(0, 4000))
    return
  }
  if (sub === 'marks') { c.marks = !/off|خاموش/.test(r); await cfgSave(env, c); await say(env, chat, c.marks ? '🔎 عکس و کلیپ هر پست بررسی می‌شود: اگر اسم کانال، آیدی، سایت یا واترمارک رویش باشد، به تو هشدار می‌دهم (و در حالت خودکار فقط متن منتشر می‌شود).' : '🔎 بررسی نوشته‌ی روی عکس‌ها خاموش شد.'); return }
  if (sub === 'top') { c.top = !/off|خاموش/.test(r); await cfgSave(env, c); await say(env, chat, c.top ? '🔝 فقط پست‌های پربازدید: هر پست ۲۰ دقیقه صبر می‌کند و باید دست‌کم نصف بازدید معمول همان کانال را داشته باشد.' : '🔝 خاموش شد: همه‌ی پست‌های خوب بررسی می‌شوند.'); return }
  if (sub === 'gap') { c.gap = Math.max(0, Math.min(120, parseInt(r.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10) || 0)); await cfgSave(env, c); await say(env, chat, c.gap ? `⏳ در حالت خودکار، پست‌ها در صف می‌مانند و هر ${fa(c.gap)} دقیقه یکی منتشر می‌شود.` : '⏳ فاصله خاموش شد: پست‌ها بی‌درنگ منتشر می‌شوند.'); return }
  if (sub === 'quiet') { const m = r.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).match(/^(\d{1,2})\s*-\s*(\d{1,2})$/); c.quiet = m ? `${+m[1]}-${+m[2]}` : ''; await cfgSave(env, c); await say(env, chat, c.quiet ? `🌙 ساعت‌های سکوت: ${fa(m[1])} تا ${fa(m[2])} (تهران)؛ پست‌های این ساعت‌ها صبح منتشر می‌شوند.` : '🌙 ساعت سکوت خاموش شد.'); return }
  if (sub === 'week') { if (/now|الان/.test(r)) { const ok = await weekReport(env, c, true); if (!ok) await say(env, chat, '📊 هنوز پست کافی در کانالت نیست (یا کانال عمومی نیست).'); return } c.week = !/off|خاموش/.test(r); await cfgSave(env, c); await say(env, chat, c.week ? '📊 گزارش هفتگی کانالت جمعه‌ها ساعت ۲۰ برایت می‌آید. همین الان: <code>/feed week now</code>' : '📊 گزارش هفتگی خاموش شد.'); return }
  if (sub === 'digest') { if (/now|الان/.test(r)) { const ok = await digest(env, c, true); await say(env, chat, ok ? '🗞 خلاصه منتشر شد.' : '🗞 امروز هنوز کمتر از ۳ پست منتشر شده.'); return } c.digest = !/off|خاموش/.test(r); await cfgSave(env, c); await say(env, chat, c.digest ? '🗞 خلاصه‌ی «خبرهای امروز» هر شب ساعت ۲۱ در کانالت منتشر می‌شود.\nبرای همین الان: <code>/feed digest now</code>' : '🗞 خلاصه‌ی شبانه خاموش شد.'); return }
  if (sub === 'off' || sub === 'on') { c.on = sub === 'on'; await cfgSave(env, c); await say(env, chat, c.on ? '📰 فید روشن شد.' : '📰 فید خاموش شد.'); return }
  await say(env, chat, `📰 <b>فید کانال</b> — ربات پست‌های تازه‌ی کانال‌های عمومی را با کلمات خودش بازنویسی می‌کند (بدون اسم هیچ کانال، گروه یا منبعی)، امضای تو را زیرش می‌گذارد و در کانالت منتشر می‌کند (تبلیغ‌ها و لینک‌ها حذف می‌شوند).\n\nوضعیت: ${c.on ? '✅ روشن' : '⬜️ خاموش'} · ${c.mode === 'auto' ? '⚡ خودکار' : '👀 با تأیید تو'} · حداکثر ${fa(c.rate)} در ساعت\nمقصد: ${esc(c.to || '—')}\nامضا: ${c.sign ? esc(c.sign).replace(/\n/g, ' ⏎ ') : '—'}\nمنبع‌ها:\n${c.src.map(x => `• @${esc(x.name)} — ${esc(x.label)} (${esc(TOPIC[x.topic] || x.topic)})`).join('\n') || '—'}\n\n<code>/feed to @odin_club</code>\n<code>/feed sign @odin_club\\n@Arvanpingbot</code>\n<code>/feed add @farsna news فارس</code>\n<code>/feed del @farsna</code>\n<code>/feed mode auto</code> یا <code>review</code>\n<code>/feed rate 6</code> · <code>/feed off</code>\n<code>/feed check</code> وضعیت و دلیل رد شدن پست‌ها\n<code>/feed marks on</code> بررسی اسم و واترمارک روی عکس و کلیپ (${c.marks !== false ? 'روشن' : 'خاموش'})\n<code>/feed top on</code> فقط پست‌های پربازدید (${c.top ? 'روشن' : 'خاموش'})\n<code>/feed gap 12</code> پخش یکنواخت در حالت خودکار (${c.gap ? fa(c.gap) + ' دقیقه' : 'خاموش'})\n<code>/feed quiet 1-7</code> ساعت سکوت (${c.quiet ? esc(c.quiet) : 'خاموش'})\n<code>/feed week now</code> گزارش هفتگی کانال\n<code>/feed digest on</code> خلاصه‌ی ساعت ۲۱ (${c.digest ? 'روشن' : 'خاموش'})`)
}
