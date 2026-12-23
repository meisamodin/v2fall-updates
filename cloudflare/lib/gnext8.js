// Round 36 (bot): «خبرم کن ایرانسل درست شد» (a private message when the radar sees that operator back to normal) ·
// «قطعی‌های امشب»: at 23:00 Tehran the day's radar summary in the channel, with the chart · a QR invite card
import { ISP } from './radar.js'
import { postWithChart } from './radarchart.js'

const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const OPN = [[/همراه|mci/i, 197207], [/ایرانسل|irancell|mtn/i, 44244], [/مخابرات|adsl|tci/i, 58224], [/رایتل|rightel/i, 57218], [/شاتل|shatel/i, 31549], [/آسیاتک|asiatech/i, 43754], [/پارس ?آنلاین|parsonline/i, 16322], [/مبین ?نت|mobinnet/i, 50810]]
const tg = (env, method, body) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({ ok: false }))
const opName = a => (ISP[a] || [])[0] || 'اپراتور'
const down = async (kv, a) => !!(await kv.get('rad:qk:' + a) || await kv.get('rad:al:' + a) || await kv.get('rad:mn:' + a))

// ---- «خبرم کن <operator> درست شد»
export function fixWord(t) {
  t = String(t || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim()
  if (t.length > 80 || !/(خبرم کن|خبر بده|بهم بگو|اطلاع بده)/.test(t) || !/(درست|وصل|عادی|خوب|برگشت|اوکی)/.test(t)) return 0
  const o = OPN.find(([re]) => re.test(t)); return o ? o[1] : -1
}
export async function fixAdd(env, uid, a) {
  if (a === -1) return '📶 اسم اپراتور را هم بنویس؛ مثلاً «خبرم کن ایرانسل درست شد» یا «خبرم کن همراه اول وصل شد».'
  const kv = env.CODES, l = JSON.parse(await kv.get('rdfix:list') || '[]').filter(x => x.t > Date.now() - 3 * 864e5 && !(x.u === uid && x.a === a))
  if (l.filter(x => x.u === uid).length >= 3) return '🔔 سه هشدار فعال داری؛ صبر کن یکی برسد.'
  const d = await down(kv, a); l.push({ u: uid, a, d, t: Date.now() }); await kv.put('rdfix:list', JSON.stringify(l.slice(-2000)))
  return d ? `🔔 باشه! الان رادار روی ${opName(a)} اختلال می‌بیند؛ به محض اینکه عادی شد، همین‌جا خبرت می‌کنم.`
    : `🔔 باشه! الان رادار روی ${opName(a)} اختلالی نمی‌بیند ✅\nاگر در ۳ روز آینده اختلال شد، وقتی دوباره عادی شد همین‌جا خبرت می‌کنم.`
}
// every minute: who waits for an operator that was down and is not any more
export async function fixCron(env) {
  const kv = env.CODES; if (!kv || !env.TELEGRAM_BOT_TOKEN) return
  if (await kv.get('rdfix:lock')) return; await kv.put('rdfix:lock', '1', { expirationTtl: 60 })
  let l = JSON.parse(await kv.get('rdfix:list') || '[]'); if (!l.length) return
  const now = Date.now(), st = {}; for (const a of [...new Set(l.map(x => x.a))]) st[a] = await down(kv, a)
  const keep = [], send = []; let changed = false
  for (const x of l) {
    if (x.t < now - 3 * 864e5) { changed = true; continue }
    if (st[x.a]) { if (!x.d) changed = true; keep.push(Object.assign({}, x, { d: true })); continue }
    if (x.d) { send.push(x); changed = true } else keep.push(x)
  }
  if (!changed) return
  await kv.put('rdfix:list', JSON.stringify(keep))
  for (const x of send.slice(0, 60)) await tg(env, 'sendMessage', { chat_id: x.u, link_preview_options: { is_disabled: true }, text: `🟢 ${opName(x.a)} دوباره عادی شد!\n\nرادار V2Fall می‌بیند که اتصال‌ها روی ${opName(x.a)} دوباره مثل همیشه وصل می‌شوند. اگر هنوز مشکل داری، در برنامه «تست همه» را بزن.\n\n📡 v2fall.com/radar` })
}

// ---- «قطعی‌های امشب»: once a day at 23:00 Tehran
export async function nightCron(env, sign) {
  const kv = env.CODES, db = env.STATS; if (!kv || !db || !env.TELEGRAM_BOT_TOKEN) return
  const t = new Date(Date.now() + 12600000), day = t.toISOString().slice(0, 10)
  if (t.getUTCHours() !== 23 || await kv.get('rdnight:' + day)) return
  await kv.put('rdnight:' + day, '1', { expirationTtl: 3 * 86400 })
  const h1 = Math.floor(Date.now() / 3600000), h0 = h1 - 23 // the last 24 hours
  const r = (await db.prepare('SELECT a, h, SUM(n) AS n, SUM(ok) AS ok FROM radar WHERE h >= ? GROUP BY a, h').bind(h0).all().catch(() => ({ results: [] }))).results || []
  const ops = {}
  for (const x of r) { if (!ISP[x.a]) continue; const o = ops[x.a] || (ops[x.a] = { n: 0, ok: 0, hrs: [] }); o.n += x.n; o.ok += x.ok; if (x.n >= 10) o.hrs.push([x.h, x.ok / x.n]) }
  const L = Object.entries(ops).filter(([, o]) => o.n >= 80).map(([a, o]) => { const w = o.hrs.sort((p, q) => p[1] - q[1])[0]; return { a: +a, p: o.ok / o.n, w } }).sort((x, y) => y.p - x.p)
  if (L.length < 2) return
  const th = h => FA(new Date(h * 3600000 + 12600000).getUTCHours())
  const bad = L.filter(x => x.w && x.w[1] < x.p - 0.12)
  let text = `🌙 قطعی‌های امروز، از نگاه رادار V2Fall\n\n📊 درصد اتصال‌های موفق در ۲۴ ساعت گذشته:\n` +
    L.slice(0, 8).map((x, i) => `${x.p >= 0.8 ? '🟢' : x.p >= 0.6 ? '🟡' : '🔴'} ${opName(x.a)}: ${FA(Math.round(x.p * 100))}٪${i === 0 ? ' (بهترین امروز)' : ''}`).join('\n')
  if (bad.length) text += `\n\n⏰ بدترین ساعت‌ها:\n` + bad.slice(0, 5).map(x => `• ${opName(x.a)}: حدود ساعت ${th(x.w[0])} (${FA(Math.round(x.w[1] * 100))}٪)`).join('\n')
  else text += `\n\n✅ امروز اختلال جدی و طولانی روی هیچ اپراتوری دیده نشد.`
  text += `\n\n📡 رادار زنده: v2fall.com/radar\n🔒 از گزارش ناشناس کاربران V2Fall؛ فقط شمارنده.` + (sign ? '\n\n' + sign : '')
  const worst = L[L.length - 1]
  await postWithChart(env, env.RADAR_CHANNEL || '@v2fall', text, worst.a, `Last 24 h · lowest: ${(ISP[worst.a] || [])[1] || worst.a}`).catch(() => {})
}

// ---- the invite card: a QR of the user's own link, to put in a story
export async function inviteCard(env, chat, uid, n) {
  const link = 'https://t.me/v2fallbot?start=ref_' + uid
  const qr = 'https://quickchart.io/qr?size=720&margin=3&ecLevel=Q&dark=0a1324&light=ffffff&text=' + encodeURIComponent(link)
  return tg(env, 'sendPhoto', { chat_id: chat, photo: qr, caption: `🤖 ربات V2Fall\nفیلترشکن رایگان، رادار فیلترینگ و کلی ابزار\n\n📲 این کد را اسکن کن یا بزن:\n${link}\n\n${n ? '👥 ' + FA(n) + ' نفر تا حالا با این لینک آمده‌اند\n' : ''}🆔 @v2fall · ⬇️ v2fall.com` })
}
