// 🔔 Round 32 tools and alerts:
//  «۵۰ دلار چند تومنه؟» «۲ گرم طلا چند؟» «۰.۰۱ بیت کوین چند؟»   — quick conversions from the live price card
//  «متنشو بده» · «جدولش کن» · «یعنی چی؟» · «این QR چیه؟»         — on a photo: its text, a CSV table, the joke explained, the QR read (and checked)
//  «معنی serendipity» · «بهتر بنویسش» (reply)                   — a quick dictionary; a better sales text
//  /quake on («هشدار زلزله»)                                    — earthquakes in Iran (M ≥ 4, USGS), to opted-in groups and people
//  «اگه ایرانسل قطع شد خبرم کن»                                 — a private note when many report an outage on one's operator, and when it is back
//  /air on تهران («هوای تهران»)                                  — the air quality now (Open-Meteo); every morning at 7 for groups that turn it on
//  «وقتی دلار از ۱۲۰ هزار رد شد به گروه بگو»                    — a price alert for the whole group (admins)
//  /panic (admins, «حالت اضطراری»)                               — lock the group for 30 minutes and turn the captcha and raid guard on
//  «اوقات شرعی تهران» · /azan on تهران                          — prayer times (Tehran method) and a reminder at each one for groups that ask
//  «امروز چی بپوشم؟ تهران»                                     — from the weather
//  «لیست تماشا» · «کتاب‌هام»                                    — personal lists (private)
//  «پروفایل من»                                                — one card: messages, streak, points, karma
import { runChain } from './llm.js'
import { rlOver } from './rl.js'
import { isAdmin, tgFile, seeImage, priceCard, tetherToman, ounceUsd, downCount, personGet, weatherFor } from './groupbot.js'
import { ghGet, ghSave, link } from './ghelp.js'
import { checkLink } from './glink.js'
import { ISP } from './radar.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫]/g, '.').replace(/[٬,](?=\d{3})/g, '')
const B = (text, data) => ({ text, callback_data: data })
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const post = (env, chat, text) => call(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } })
async function jget(u, ms = 5000) { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 V2FallBot' }, signal: AbortSignal.timeout(ms), cf: { cacheTtl: 120 } }); return r.ok ? await r.json() : null } catch (e) { return null } }
const opFind = t => { for (const [a, v] of Object.entries(ISP)) if (t.includes(v[0]) || t.toLowerCase().includes(String(v[1]).toLowerCase())) return +a; if (/همراه ?اول|mci/i.test(t)) return 197207; if (/مخابرات/.test(t)) return 58224; return 0 }

// Iranian cities for prayer times and the air: [name, lat, lon]
const CITIES = [['تهران', 35.6892, 51.389], ['مشهد', 36.2605, 59.6168], ['اصفهان', 32.6546, 51.668], ['شیراز', 29.5918, 52.5837], ['تبریز', 38.08, 46.2919], ['کرج', 35.84, 50.9391], ['اهواز', 31.3183, 48.6706], ['قم', 34.6416, 50.8746], ['کرمانشاه', 34.3142, 47.065], ['ارومیه', 37.5527, 45.0761],
  ['رشت', 37.2808, 49.5832], ['زاهدان', 29.4963, 60.8629], ['کرمان', 30.2839, 57.0834], ['همدان', 34.7989, 48.5146], ['یزد', 31.8974, 54.3569], ['اردبیل', 38.2498, 48.2933], ['بندرعباس', 27.1832, 56.2666], ['اراک', 34.0954, 49.7013], ['زنجان', 36.6736, 48.4787], ['قزوین', 36.2797, 50.0049],
  ['سنندج', 35.3219, 46.9862], ['خرم آباد', 33.4878, 48.3558], ['گرگان', 36.8456, 54.4393], ['ساری', 36.5633, 53.0601], ['بوشهر', 28.9234, 50.8203], ['بیرجند', 32.8649, 59.2262], ['بجنورد', 37.4747, 57.3290], ['ایلام', 33.6374, 46.4227], ['شهرکرد', 32.3256, 50.8644], ['یاسوج', 30.6682, 51.588], ['سمنان', 35.5769, 53.3953], ['کیش', 26.5325, 53.98]]
const cityOf = t => CITIES.find(c => String(t || '').replace(/\u200c/g, ' ').includes(c[0]))

// ---- prayer times, Tehran method (fajr 17.7°, isha 14°, maghrib 4.5°, Jafari midnight) ----
const D2R = Math.PI / 180, R2D = 180 / Math.PI
function sunPos(jd) { const d = jd - 2451545, g = (357.529 + 0.98560028 * d) % 360, q = (280.459 + 0.98564736 * d) % 360, L = (q + 1.915 * Math.sin(g * D2R) + 0.02 * Math.sin(2 * g * D2R)) % 360, e = 23.439 - 0.00000036 * d, RA = Math.atan2(Math.cos(e * D2R) * Math.sin(L * D2R), Math.cos(L * D2R)) * R2D / 15, decl = Math.asin(Math.sin(e * D2R) * Math.sin(L * D2R)) * R2D; let eq = q / 15 - ((RA % 24) + 24) % 24; eq = ((eq + 12) % 24 + 24) % 24 - 12; return { decl, eq } }
export function prayTimes(lat, lon, date = new Date(Date.now() + 12600000)) {
  let y = date.getUTCFullYear(), mo = date.getUTCMonth() + 1; const dd = date.getUTCDate(); if (mo <= 2) { y -= 1; mo += 12 }
  const A = Math.floor(y / 100), jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (mo + 1)) + dd + 2 - A + Math.floor(A / 4) - 1524.5 - lon / 360
  const tz = 3.5, noon = t => { const { eq } = sunPos(jd + t); return 12 - eq }
  const angle = (ang, t, ccw) => { const { decl } = sunPos(jd + t), v = (-Math.sin(ang * D2R) - Math.sin(decl * D2R) * Math.sin(lat * D2R)) / (Math.cos(decl * D2R) * Math.cos(lat * D2R)); const h = Math.acos(Math.max(-1, Math.min(1, v))) * R2D / 15; return noon(t) + (ccw ? -h : h) }
  const adj = t => t + tz - lon / 15
  const fajr = adj(angle(17.7, 5 / 24, true)), sunrise = adj(angle(0.833, 6 / 24, true)), dhuhr = adj(noon(12 / 24)), sunset = adj(angle(0.833, 18 / 24, false)), maghrib = adj(angle(4.5, 18 / 24, false)), isha = adj(angle(14, 18 / 24, false))
  const midnight = sunset + ((fajr + 24) - sunset) / 2
  return { fajr, sunrise, dhuhr, sunset, maghrib, isha, midnight: midnight % 24 }
}
const hm = t => { t = ((t % 24) + 24) % 24; let h = Math.floor(t), m = Math.round((t - h) * 60); if (m === 60) { h = (h + 1) % 24; m = 0 } return `${fa(h).padStart(2, '۰')}:${fa(m).padStart(2, '۰')}` }

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS al_sub (k TEXT, chat INTEGER, v TEXT, at INTEGER, PRIMARY KEY (k, chat))'),
      d.prepare('CREATE TABLE IF NOT EXISTS al_seen (k TEXT PRIMARY KEY, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS al_list (uid INTEGER, k TEXT, t TEXT, done INTEGER DEFAULT 0, at INTEGER)')])
    READY = true
  }
  return d
}
const subSet = (d, k, chat, v) => d.prepare('INSERT OR REPLACE INTO al_sub (k, chat, v, at) VALUES (?, ?, ?, ?)').bind(k, chat, v == null ? '' : String(v), now()).run()
const subDel = (d, k, chat) => d.prepare('DELETE FROM al_sub WHERE k = ? AND chat = ?').bind(k, chat).run()

const ASSET = [[/دلار|usd/i, 'usd', 'دلار'], [/یورو/i, 'eur', 'یورو'], [/تتر|usdt/i, 'usdt', 'تتر'], [/گرم طلا|طلای ?(۱۸|18)|طلا/i, 'g18', 'گرم طلای ۱۸'], [/مثقال/i, 'mesghal', 'مثقال طلا'], [/سکه/i, 'emami', 'سکه امامی'], [/بیت ?کوین|bitcoin|btc/i, 'btc', 'بیت‌کوین'], [/اتریوم|eth/i, 'eth', 'اتریوم']]
async function priceOf(key) { // toman
  if (key === 'usdt') { const t = await tetherToman(); return t ? t.t : 0 }
  if (key === 'btc' || key === 'eth') { const j = await jget('https://api.coingecko.com/api/v3/simple/price?ids=' + (key === 'btc' ? 'bitcoin' : 'ethereum') + '&vs_currencies=usd'), t = await tetherToman(); const u = j && (j.bitcoin || j.ethereum) && (j.bitcoin || j.ethereum).usd; return u && t ? u * t.t : 0 }
  const card = await priceCard(key === 'usd' || key === 'eur' ? 'قیمت دلار' : 'قیمت طلا') // parse the numbers back from the card text
  const lab = { usd: 'دلار آزاد', eur: 'یورو', g18: 'هر گرم طلای ۱۸ عیار', mesghal: 'هر مثقال', emami: 'سکه امامی' }[key]
  const m = new RegExp(lab + '[^<]*<b>([۰-۹٬]+)</b>').exec(card); if (m) return +en(m[1]).replace(/[٬,]/g, '')
  if (key === 'g18') { const t = await tetherToman(), oz = await ounceUsd(); return t && oz ? oz / 31.1035 * t.t * 0.75 : 0 }
  return 0
}

// price history (for the chart under «۴۲۰ گرم طلا»): one point an hour per asset in D1, 10 days kept
async function pxDb(env) { const d = env.STATS; if (!d || !d.prepare) return null; await d.prepare('CREATE TABLE IF NOT EXISTS pxh (k TEXT, t INTEGER, v REAL, PRIMARY KEY (k, t))').run(); return d }
async function pxSave(env, k, v) { const d = await pxDb(env); if (!d || !(v > 0)) return; const h = Math.floor(Date.now() / 36e5) * 36e5; await d.prepare('INSERT OR IGNORE INTO pxh (k, t, v) VALUES (?1, ?2, ?3)').bind(k, h, v).run() }
export async function pxCron(env) { // hourly: the main ones, so the chart has a history even when nobody asks
  const d = await pxDb(env); if (!d) return; const h = Math.floor(Date.now() / 36e5) * 36e5
  if (await d.prepare("SELECT 1 FROM pxh WHERE k = 'usd' AND t = ?1").bind(h).first()) return
  for (const k of ['usd', 'g18', 'emami', 'usdt', 'btc']) { const v = await priceOf(k).catch(() => 0); if (v > 0) await pxSave(env, k, v) }
  await d.prepare('DELETE FROM pxh WHERE t < ?1').bind(Date.now() - 10 * 864e5).run()
}
const NAMES_EN = { usd: 'US Dollar', eur: 'Euro', usdt: 'Tether', g18: 'Gold 18k (1 g)', mesghal: 'Gold (mesghal)', emami: 'Emami coin', btc: 'Bitcoin', eth: 'Ethereum' }
async function pxChart(env, k, now) {
  const d = await pxDb(env); let pts = d ? ((await d.prepare('SELECT t, v FROM pxh WHERE k = ?1 AND t > ?2 ORDER BY t').bind(k, Date.now() - 7 * 864e5).all()).results || []) : []
  if (pts.length < 12 && (k === 'btc' || k === 'eth')) { // crypto: CoinGecko's own week, in toman at today's tether
    const j = await jget('https://api.coingecko.com/api/v3/coins/' + (k === 'btc' ? 'bitcoin' : 'ethereum') + '/market_chart?vs_currency=usd&days=7', 7000), tt = await tetherToman()
    if (j && j.prices && tt) pts = j.prices.filter((x, i) => i % 4 === 0).map(([t, v]) => ({ t, v: v * tt.t }))
  }
  if (pts.length < 6) return null
  pts.push({ t: Date.now(), v: now })
  const first = pts[0].v, ch = (now - first) / first * 100, up = ch >= 0, col = up ? '#16a34a' : '#dc2626'
  const lab = pts.map(p => new Date(p.t + 3.5 * 36e5).toISOString().slice(5, 13).replace('T', ' ') + 'h')
  const cfg = { type: 'line', data: { labels: lab, datasets: [{ data: pts.map(p => Math.round(p.v)), borderColor: col, backgroundColor: up ? 'rgba(22,163,74,.18)' : 'rgba(220,38,38,.18)', fill: true, pointRadius: 0, borderWidth: 3, tension: .3 }] },
    options: { legend: { display: false }, title: { display: true, text: [NAMES_EN[k] + '  ·  ' + Math.round(now).toLocaleString('en-US') + ' IRT', (up ? '▲ +' : '▼ ') + ch.toFixed(2) + '%  (7 days)'], fontSize: 22, fontColor: '#111827', padding: 14 },
      scales: { xAxes: [{ ticks: { maxTicksLimit: 7, fontColor: '#6b7280' }, gridLines: { display: false } }], yAxes: [{ ticks: { fontColor: '#6b7280', callback: 'CB' }, gridLines: { color: 'rgba(0,0,0,.06)' } }] } } }
  const c = JSON.stringify(cfg).replace('"CB"', "function(v){return v.toLocaleString('en-US')}")
  return 'https://quickchart.io/chart?w=900&h=480&bkg=white&f=png&c=' + encodeURIComponent(c)
}

export const ALERT_CMDS = ['quake', 'air', 'panic', 'azanalert', 'watchlist', 'books'] // /azan itself (the morning prayer-times post) lives in gclub.js
export function alertWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim()
  // «۴۲۰ گرم طلا»، «۱۰۰ دلار»، «۲ سکه چند؟» — with or without «چند» (27 Dec: like CoinPJ, a card with a chart)
  let m = /^([\d۰-۹.,٫٬]+)\s*(?:تا\s*)?(دلار|یورو|تتر|گرم طلا|گرم طلای ?(?:۱۸|18)(?: عیار)?|مثقال(?: طلا)?|سکه(?: امامی)?|بیت ?کوین|اتریوم)\s*(?:چند|چنده|چند تومنه|چند تومن|به تومان|چقدر|میشه چند|می‌شه چند)?[؟?]*$/.exec(t)
  if (m) return ['convert', [m[1], m[2]]]
  if (/^(متنشو|متنش رو|متن عکس رو) (بده|بنویس)$|^متن ?(این )?عکس$/.test(t)) return ['ocr', '']
  if (/^جدولش کن$|^(این رو )?اکسل کن$/.test(t)) return ['table', '']
  if (/^یعنی چی[؟?]*$/.test(t)) return ['meme', '']
  if (/^(این )?(QR|کیوآر|کیو آر)(ه)? (چیه|چی میگه)[؟?]*$/i.test(t)) return ['qr', '']
  m = /^معنی ([a-zA-Z][a-zA-Z' -]{1,40})[؟?]*$/.exec(t); if (m) return ['dict', m[1]]
  if (/^هشدار زلزله$/.test(t)) return ['quake', '']
  m = /^(?:اگه|اگر|هر وقت) (.{2,20}?) قطع شد خبرم کن$/.exec(t); if (m && opFind(m[1])) return ['downwatch', m[1]]
  m = /^(?:کیفیت هوای|آلودگی هوای|آلودگی) (.{2,20}?)[؟?]*$/.exec(t); if (m && cityOf(m[1])) return ['airnow', m[1]]
  m = /^وقتی (دلار|یورو|تتر|طلا|سکه|بیت ?کوین) (?:از|به) ([\d۰-۹.,٫٬]+\s*(?:هزار|میلیون)?)\s*(?:رسید|رد شد|بالاتر رفت|پایین‌?تر اومد|کمتر شد) به گروه (?:بگو|خبر بده)$/.exec(t); if (m) return ['galert', [m[1], m[2], /پایین|کمتر/.test(t) ? -1 : 1]]
  if (/^حالت اضطراری$/.test(t)) return ['panic', '']
  m = /^(?:اوقات شرعی|اذان) (.{2,20}?)[؟?]*$/.exec(t); if (m && cityOf(m[1])) return ['pray', m[1]]
  m = /^امروز چی بپوشم[؟?]*\s*(.{0,20})$/.exec(t); if (m) return ['wear', m[1]]
  if (/^لیست تماشا(م)?$/.test(t)) return ['watchlist', '']
  if (/^کتاب ?هام$|^کتاب‌هام$/.test(t)) return ['books', '']
  if (/^پروفایل من$/.test(t)) return ['profile', '']
  return null
}

async function photoOf(env, m) {
  const r = m.reply_to_message, ph = (r && r.photo) || m.photo, doc = r && r.document && /^image\//.test(r.document.mime_type || '') ? r.document : null
  const id = ph ? ph[ph.length - 1].file_id : doc ? doc.file_id : null
  return id ? tgFile(env, id, 8 << 20) : null
}

export async function alertCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  if (cmd === 'convert') {
    const n = +en(arg[0]).replace(/,/g, ''), a = ASSET.find(x => x[0].test(arg[1])); if (!(n > 0) || !a) return false
    if (n > 1e9) return false
    const p = await priceOf(a[1]); if (!p) { await say(env, m, 'الان قیمتش در دسترس نیست؛ کمی بعد.'); return true }
    await pxSave(env, a[1], p).catch(() => {})
    const usd = a[1] === 'usd' ? p : (await priceOf('usd').catch(() => 0)) || ((await tetherToman().catch(() => null)) || {}).t || 0
    const tot = n * p, when = new Date().toLocaleString('fa-IR-u-ca-persian-nu-arab', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace('،', ' |')
    const cap = `${{ usd: '💵', eur: '💶', usdt: '🪙', g18: '🟡', mesghal: '🟡', emami: '🪙', btc: '₿', eth: '💠' }[a[1]] || '💱'} <b>${fa(n)} ${a[2]}</b>:\n\n💰 <b>${fa(Math.round(tot).toLocaleString('en-US'))}</b> تومان${a[1] !== 'usd' && usd ? `\n💲 <b>${fa(Math.round(tot / usd).toLocaleString('en-US'))}</b> دلار` : ''}\n<i>هر ${a[2]}: ${fa(Math.round(p).toLocaleString('en-US'))} تومان</i>\n\n🗓 ${when}\n<i>فقط برای اطلاع؛ قیمت بازار لحظه‌ای عوض می‌شود.</i>`
    const img = await pxChart(env, a[1], p).catch(() => null)
    if (img) { const r = await call(env, 'sendPhoto', { chat_id: m.chat.id, photo: img, caption: cap, parse_mode: 'HTML', reply_to_message_id: m.message_id, allow_sending_without_reply: true }); if (r && r.ok) return true }
    await say(env, m, cap)
    return true
  }
  if (['ocr', 'table', 'meme', 'qr'].includes(cmd)) {
    if (await rlOver('img:' + chat, 20, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
    const bytes = cmd === 'qr' ? null : await photoOf(env, m)
    if (cmd === 'qr') {
      const r = m.reply_to_message, ph = (r && r.photo) || m.photo; if (!ph) { await say(env, m, 'روی عکس QR ریپلای کن.'); return true }
      const f = await call(env, 'getFile', { file_id: ph[ph.length - 1].file_id }); if (!f || !f.ok) return true
      const j = await jget('https://api.qrserver.com/v1/read-qr-code/?fileurl=' + encodeURIComponent(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`), 8000)
      const data = j && j[0] && j[0].symbol && j[0].symbol[0] && j[0].symbol[0].data
      if (!data) { await say(env, m, '🔳 QR خوانده نشد؛ عکس واضح‌تر بفرست.'); return true }
      let extra = ''; if (/^https?:\/\//i.test(data)) { const c = await checkLink(data); if (c) extra = '\n\n' + c.verdict + (c.flags.length ? '\n' + c.flags.map(x => x[0] + ' ' + x[1]).join('\n') : '') }
      await say(env, m, `🔳 <b>داخل QR:</b>\n<code>${esc(data.slice(0, 1500))}</code>${extra}`); return true
    }
    if (!bytes) { await say(env, m, 'روی یک عکس ریپلای کن.'); return true }
    await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
    const prompt = { ocr: 'Transcribe ALL text in this image exactly as written, keeping line breaks and the original language. Output the text only, nothing else.', table: 'Read the table, list, receipt or invoice in this image and output it as CSV (comma-separated, first row = headers, keep the original language and numbers). Output CSV only.', meme: 'Explain this meme or joke picture in short, friendly Persian: what it shows, the joke, and any slang or reference. 4 lines max. If it is not a joke, just describe it.' }[cmd]
    const out = String(await seeImage(env, bytes, prompt, true) || '').trim()
    if (!out) { await say(env, m, 'الان نشد؛ دوباره بزن.'); return true }
    if (cmd === 'table') {
      const csv = out.replace(/^```(?:csv)?\s*|```\s*$/g, '').trim(), fd = new FormData()
      fd.append('chat_id', String(chat)); fd.append('caption', '📊 جدول از عکس (با اکسل باز می‌شود)'); fd.append('document', new Blob(['\ufeff' + csv], { type: 'text/csv' }), 'table.csv'); if (m.message_id) fd.append('reply_parameters', JSON.stringify({ message_id: m.message_id, allow_sending_without_reply: true }))
      await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendDocument`, { method: 'POST', body: fd }).catch(() => {})
      return true
    }
    await say(env, m, (cmd === 'ocr' ? '📝 <b>متن عکس:</b>\n\n' : '😄 ') + esc(out.slice(0, 3800)))
    return true
  }
  if (cmd === 'dict' || cmd === 'better' || cmd === 'wear') {
    if (await rlOver('ai2:' + cmd + ':' + chat, 20, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
    let input = arg, sys
    if (cmd === 'dict') sys = 'A short English–Persian dictionary entry for the word: pronunciation (IPA and Persian letters), part of speech, 2–3 Persian meanings, two short example sentences with Persian translation, and one synonym. Compact.'
    if (cmd === 'better') { const r = m.reply_to_message; input = r ? (r.text || r.caption || '') : ''; if (!input) { await say(env, m, 'روی متن آگهی ریپلای کن و بنویس «بهتر بنویسش».'); return true } sys = 'Rewrite this Persian sales or announcement text to be clearer and more attractive: a catchy first line, short lines with emoji, the key facts kept exactly (prices, sizes, contact), and a clear call to action. Never invent facts. Reply with the new text only.' }
    if (cmd === 'wear') { const c = cityOf(arg) || ['تهران']; input = await weatherFor('آب و هوای ' + c[0]).catch(() => '') || 'weather unknown'; sys = `Using this weather for ${c[0]}, suggest in short Persian what to wear today (top, bottom, shoes, and one extra like an umbrella or sunglasses), with emoji. 4 lines.` }
    await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
    const a = await runChain(env, sys, [{ role: 'user', content: String(input).slice(0, 3000) }], { budget: 10000, maxTokens: 600 }).catch(() => null)
    await say(env, m, a && a.answer ? { dict: '📖 ', better: '✨ <b>نسخه‌ی بهتر:</b>\n\n', wear: '👕 ' }[cmd] + esc(a.answer.trim().slice(0, 3500)) : 'الان نشد؛ دوباره بزن.')
    return true
  }
  if (cmd === 'pray') {
    const c = cityOf(arg); if (!c) return false
    const p = prayTimes(c[1], c[2])
    await say(env, m, `🕌 <b>اوقات شرعی ${c[0]}</b> امروز\n\nاذان صبح: ${hm(p.fajr)}\nطلوع آفتاب: ${hm(p.sunrise)}\nاذان ظهر: ${hm(p.dhuhr)}\nغروب آفتاب: ${hm(p.sunset)}\nاذان مغرب: ${hm(p.maghrib)}\nنیمه‌شب شرعی: ${hm(p.midnight)}\n\n<i>به افق ${c[0]}، روش ژئوفیزیک تهران؛ ممکن است یکی دو دقیقه با اعلام رسمی فرق کند.</i>\nیادآوری هر اذان در گروه: <code>/azanalert on ${c[0]}</code>`)
    return true
  }
  if (cmd === 'airnow') {
    const c = cityOf(arg); if (!c) return false
    await say(env, m, await airText(c)); return true
  }
  if (cmd === 'profile') {
    if (priv) return false
    const d = env.STATS; const q = async (s, ...b) => { try { return await d.prepare(s).bind(...b).first() } catch (e) { return null } }
    const [msgs, pts, karma] = await Promise.all([q('SELECT COUNT(*) AS n, MIN(at) AS a FROM gmsg WHERE chat = ? AND uid = ?', chat, u.id), q('SELECT SUM(p) AS p FROM game_pts WHERE chat = ? AND uid = ?', chat, u.id), q('SELECT k FROM karma WHERE chat = ? AND uid = ?', chat, u.id)])
    await say(env, m, `🪪 <b>پروفایل ${link(u)}</b> در این گروه\n💬 پیام‌ها (۹۰ روز اخیر): ${fa((msgs && msgs.n) || 0)}\n🎮 امتیاز بازی‌ها: ${fa((pts && pts.p) || 0)}\n🙏 کارما: ${fa((karma && karma.k) || 0)}\n🔥 روزهای پشت سر هم: /streak · آمار کامل: /mystats`)
    return true
  }
  const d = await db(env); if (!d) return false
  if (cmd === 'downwatch') {
    const a = opFind(arg); await subSet(d, 'down', u.id, a)
    await say(env, m, `🔔 باشه! هر وقت گزارش قطعی ${esc(ISP[a][0])} زیاد شد (و وقتی برطرف شد) در پیوی خبرت می‌کنم.${priv ? '' : '\n(اگر ربات را استارت نکرده‌ای، اول استارت کن.)'}\nخاموش: «قطع خبر نکن»`)
    return true
  }
  if (cmd === 'galert') {
    if (priv) { await say(env, m, 'این برای گروه است؛ برای خودت از «وقتی دلار رسید ۱۲۰ هزار خبرم کن» استفاده کن.'); return true }
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ هشدار گروهی با ادمین‌هاست.'); return true }
    const a = ASSET.find(x => x[0].test(arg[0])), mm = /([\d.]+)\s*(هزار|میلیون)?/.exec(en(arg[1]).replace(/,/g, '')); if (!a || !mm) return false
    const v = +mm[1] * (mm[2] === 'میلیون' ? 1e6 : mm[2] === 'هزار' ? 1e3 : 1)
    await d.prepare('INSERT INTO al_sub (k, chat, v, at) VALUES (?, ?, ?, ?)').bind('gp:' + a[1] + ':' + arg[2] + ':' + v, chat, JSON.stringify([a[1], arg[2], v, a[2]]), now()).run().catch(() => {})
    await say(env, m, `🔔 هشدار گروه ثبت شد: وقتی ${a[2]} ${arg[2] > 0 ? 'از' : 'زیر'} ${fa(v)} تومان ${arg[2] > 0 ? 'رد شد' : 'آمد'}، همین‌جا خبر می‌دهم (یک بار).`)
    return true
  }
  if (cmd === 'azanalert') cmd = 'azan'
  if (['quake', 'air', 'azan'].includes(cmd)) {
    const a = String(arg || '').trim(), on = /^(on|روشن)/.test(a), off = /^(off|خاموش)/.test(a)
    if (!priv && (on || off) && !(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const c = cityOf(a)
    if (on) { if (cmd !== 'quake' && !c) { await say(env, m, `اسم شهر را هم بنویس: <code>/${cmd === 'azan' ? 'azanalert' : cmd} on تهران</code>`); return true } await subSet(d, cmd, chat, c ? c[0] : '') }
    if (off) await subDel(d, cmd, chat)
    const st = await d.prepare('SELECT v FROM al_sub WHERE k = ? AND chat = ?').bind(cmd, chat).first()
    const what = { quake: '🌍 <b>هشدار زلزله</b>: زلزله‌های ۴ ریشتر و بیشتر در ایران و نزدیکش (از USGS)، چند دقیقه بعد از ثبت', air: '🌫 <b>کیفیت هوا</b>: هر صبح ساعت ۷ شاخص آلودگی شهر', azan: '🕌 <b>یادآوری اذان</b>: صبح، ظهر و مغرب به افق شهر' }[cmd]
    const cn = cmd === 'azan' ? 'azanalert' : cmd
    await say(env, m, `${what}: ${st ? 'روشن' + (st.v ? ' (' + esc(st.v) + ')' : '') : 'خاموش'}\n<code>/${cn} on${cmd === 'quake' ? '' : ' تهران'}</code> · <code>/${cn} off</code>`)
    return true
  }
  if (cmd === 'panic') {
    if (priv) return false
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const s = await ghGet(env, chat); s.cap = Object.assign({}, s.cap, { on: true }); s.guard = Object.assign({}, s.guard, { raid: true, newbie: true }); await ghSave(env, chat, s)
    const until = now() + 1800
    const r = await call(env, 'setChatPermissions', { chat_id: chat, permissions: { can_send_messages: false, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false, can_add_web_page_previews: false, can_invite_users: false }, use_independent_chat_permissions: true })
    try { await env.STATS.prepare('CREATE TABLE IF NOT EXISTS glock (chat INTEGER PRIMARY KEY, until INTEGER, perms TEXT)').run(); await env.STATS.prepare('INSERT OR REPLACE INTO glock (chat, until, perms) VALUES (?, ?, NULL)').bind(chat, until * 1000).run() } catch (e) {}
    await say(env, m, r && r.ok ? '🚨 <b>حالت اضطراری روشن شد</b>\n• گروه ۳۰ دقیقه بسته شد (خودش باز می‌شود)\n• کپچا برای تازه‌واردها روشن شد\n• محافظ هجوم و تازه‌وارد روشن شد\n\nزودتر باز کردن: «باز کردن گروه» یا /unlockgroup' : '❗️ ربات باید ادمین با اجازه‌ی محدود کردن باشد.')
    return true
  }
  if (cmd === 'watchlist' || cmd === 'books') {
    if (!priv) { await say(env, m, 'این فهرست شخصی است؛ در پیوی ربات بزن.'); return true }
    const k = cmd === 'watchlist' ? 'w' : 'b', a = String(arg || '').trim()
    if (a) await d.batch(a.split(/[،,\n]+/).map(x => x.trim()).filter(Boolean).slice(0, 10).map(x => d.prepare('INSERT INTO al_list (uid, k, t, at) VALUES (?, ?, ?, ?)').bind(u.id, k, x.slice(0, 80), now())))
    await listShow(env, d, chat, u.id, k, m); return true
  }
  return false
}
async function listShow(env, d, chat, uid, k, m, mid) {
  const r = ((await d.prepare('SELECT rowid AS id, t, done FROM al_list WHERE uid = ? AND k = ? ORDER BY done, rowid LIMIT 40').bind(uid, k).all()).results) || []
  const title = k === 'w' ? '🎬 <b>لیست تماشا</b>' : '📚 <b>کتاب‌هام</b>', add = k === 'w' ? '/watchlist اسم فیلم' : '/books اسم کتاب'
  const text = `${title}\n${r.length ? '' : 'خالی است.'}\nافزودن: <code>${add}</code> (چندتا با «،»)`, rows = r.map(x => [B((x.done ? '✅ ' : '▫️ ') + String(x.t).slice(0, 40), 'al:t:' + x.id), B('🗑', 'al:d:' + x.id)])
  if (mid) return call(env, 'editMessageText', { chat_id: chat, message_id: mid, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: rows } })
  return call(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: rows } })
}
export async function alertCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'al') return false
  const { env } = ctx, d = await db(env), msg = c.message
  await call(env, 'answerCallbackQuery', { callback_query_id: c.id }); if (!d || !msg) return true
  const r = await d.prepare('SELECT k FROM al_list WHERE rowid = ? AND uid = ?').bind(+p[2], c.from.id).first(); if (!r) return true
  if (p[1] === 't') await d.prepare('UPDATE al_list SET done = 1 - done WHERE rowid = ?').bind(+p[2]).run(); else await d.prepare('DELETE FROM al_list WHERE rowid = ?').bind(+p[2]).run()
  await listShow(env, d, msg.chat.id, c.from.id, r.k, null, msg.message_id); return true
}

async function airText(c) {
  const j = await jget(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${c[1]}&longitude=${c[2]}&current=us_aqi,pm2_5,pm10`)
  const v = j && j.current && j.current.us_aqi; if (v == null) return `🌫 الان داده‌ی هوای ${c[0]} در دسترس نیست.`
  const lv = v <= 50 ? ['🟢', 'پاک'] : v <= 100 ? ['🟡', 'قابل قبول'] : v <= 150 ? ['🟠', 'ناسالم برای گروه‌های حساس'] : v <= 200 ? ['🔴', 'ناسالم'] : v <= 300 ? ['🟣', 'بسیار ناسالم'] : ['🟤', 'خطرناک']
  return `🌫 <b>هوای ${c[0]}</b>: ${lv[0]} ${lv[1]}\nشاخص (AQI): <b>${fa(Math.round(v))}</b> · PM2.5: ${fa(Math.round(j.current.pm2_5 || 0))}\n${v > 150 ? '😷 ماسک بزن و فعالیت بیرون را کم کن.' : v > 100 ? 'برای کودکان، سالمندان و بیماران تنفسی: بیرون کمتر.' : 'روز خوبی برای بیرون رفتن است.'}\n<i>مدل Open-Meteo (CAMS)؛ عدد رسمی ایستگاه‌ها ممکن است فرق کند.</i>`
}

// the cron (every few minutes): earthquakes, outage notes, the morning air, azan, group price alerts
export async function alert2Cron(env) {
  const d = await db(env); if (!d) return
  const t = new Date(Date.now() + 12600000), hh = t.getUTCHours(), mi = t.getUTCMinutes(), day = t.toISOString().slice(0, 10)
  try { // earthquakes (USGS, the last hour, Iran and around: lat 24–40, lon 44–64)
    if (!(await rlOver('quakechk', 1, 240))) {
      const j = await jget('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_hour.geojson')
      for (const f of ((j && j.features) || [])) {
        const [lon, lat, dep] = f.geometry.coordinates; if (!(f.properties.mag >= 4) || lat < 24 || lat > 40 || lon < 44 || lon > 64) continue
        if (await d.prepare('SELECT 1 FROM al_seen WHERE k = ?').bind('q:' + f.id).first()) continue
        await d.prepare('INSERT INTO al_seen (k, at) VALUES (?, ?)').bind('q:' + f.id, now()).run()
        const near = CITIES.map(c => [c[0], Math.hypot((c[1] - lat) * 111, (c[2] - lon) * 111 * Math.cos(lat * D2R))]).sort((a, b) => a[1] - b[1])[0]
        const tm = new Date(f.properties.time + 12600000).toISOString().slice(11, 16).replace(/\d/g, z => '۰۱۲۳۴۵۶۷۸۹'[z])
        const text = `🌍 <b>زلزله‌ی ${fa(+f.properties.mag.toFixed(1))} ریشتری</b>\n📍 حدود ${fa(Math.round(near[1]))} کیلومتری ${near[0]}\n🕐 ساعت ${tm} به وقت تهران · عمق ${fa(Math.round(dep))} کیلومتر\n\n${f.properties.mag >= 5.5 ? '⚠️ اگر در آن منطقه‌ای: از ساختمان‌های آسیب‌دیده دور بمان و آماده‌ی پس‌لرزه باش. امداد: ۱۱۲ · اورژانس: ۱۱۵\n' : ''}<i>از USGS؛ عدد مرکز لرزه‌نگاری ایران ممکن است کمی فرق کند.</i>`
        for (const s of ((await d.prepare("SELECT chat FROM al_sub WHERE k = 'quake' LIMIT 1000").all()).results || [])) await post(env, s.chat, text)
      }
      if (Math.random() < 0.05) await d.prepare('DELETE FROM al_seen WHERE at < ?').bind(now() - 30 * 86400).run()
    }
  } catch (e) {}
  try { // outage notes for one's operator
    const subs = (await d.prepare("SELECT chat, v FROM al_sub WHERE k = 'down' LIMIT 2000").all()).results || []
    const ops = [...new Set(subs.map(s => +s.v))]
    for (const a of ops) {
      const n = await downCount(env, a).catch(() => 0), key = 'dn:' + a, was = await d.prepare('SELECT at FROM al_seen WHERE k = ?').bind(key).first()
      if (n >= 5 && !was) { await d.prepare('INSERT OR REPLACE INTO al_seen (k, at) VALUES (?, ?)').bind(key, now()).run(); for (const s of subs.filter(s => +s.v === a)) await post(env, s.chat, `⚠️ <b>${esc(ISP[a][0])}</b>: ${fa(n)} نفر در نیم ساعت اخیر قطعی گزارش کرده‌اند.\nوقتی برطرف شد خبرت می‌کنم. وضعیت: «مشکل از منه؟»`) }
      if (n === 0 && was && now() - was.at > 1800) { await d.prepare('DELETE FROM al_seen WHERE k = ?').bind(key).run(); for (const s of subs.filter(s => +s.v === a)) await post(env, s.chat, `✅ <b>${esc(ISP[a][0])}</b>: گزارش قطعی تازه‌ای نیست؛ احتمالاً برطرف شده.`) }
    }
  } catch (e) {}
  try { // the morning air at 7
    if (hh === 7 && mi < 20 && !(await rlOver('airmorning:' + day, 1, 86400))) for (const s of ((await d.prepare("SELECT chat, v FROM al_sub WHERE k = 'air' LIMIT 500").all()).results || [])) { const c = cityOf(s.v); if (c) await post(env, s.chat, '☀️ ' + await airText(c)) }
  } catch (e) {}
  try { // azan reminders: fajr, dhuhr, maghrib, within the minute window
    for (const s of ((await d.prepare("SELECT chat, v FROM al_sub WHERE k = 'azan' LIMIT 500").all()).results || [])) {
      const c = cityOf(s.v); if (!c) continue
      const p = prayTimes(c[1], c[2]), nowH = hh + mi / 60
      for (const [k, name] of [['fajr', 'صبح'], ['dhuhr', 'ظهر'], ['maghrib', 'مغرب']]) if (nowH >= p[k] && nowH - p[k] < 0.1 && !(await rlOver('azan:' + s.chat + ':' + k + ':' + day, 1, 7200))) await post(env, s.chat, `🕌 اذان ${name} به افق ${c[0]} (${hm(p[k])})`)
    }
  } catch (e) {}
  try { // group price alerts (once each)
    const al = (await d.prepare("SELECT k, chat, v FROM al_sub WHERE k LIKE 'gp:%' LIMIT 300").all()).results || []
    const cache = {}
    for (const x of al) {
      const [key, dir, v, name] = JSON.parse(x.v); if (cache[key] == null) cache[key] = await priceOf(key); const p = cache[key]; if (!p) continue
      if ((dir > 0 && p >= v) || (dir < 0 && p <= v)) { await d.prepare('DELETE FROM al_sub WHERE k = ? AND chat = ?').bind(x.k, x.chat).run(); await post(env, x.chat, `🔔 <b>هشدار قیمت گروه</b>: ${name} ${dir > 0 ? 'از' : 'زیر'} ${fa(v)} تومان ${dir > 0 ? 'رد شد' : 'آمد'}.\nالان: ${fa(Math.round(p))} تومان · فقط اطلاع است، نه توصیه.`) }
    }
  } catch (e) {}
}

// private: «قطع خبر نکن» turns the outage note off
export async function alertPrivate(ctx, m) {
  const t = String(m.text || '').trim(); if (!/^قطع(ی)? خبر نکن$/.test(t)) return false
  const d = await db(ctx.env); if (d) await subDel(d, 'down', m.from.id)
  await call(ctx.env, 'sendMessage', { chat_id: m.chat.id, text: '🔕 دیگر خبر قطعی نمی‌فرستم.' }); return true
}
