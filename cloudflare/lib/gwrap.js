// The group's week in one message (owner, 28 Dec): for groups that turn it on in /panel, every Friday at 21:00 Tehran —
// how many messages and people, the most active members (by count only), and what the group talked about, summed up
// by the AI from the week's own messages. Never names a news source; off by default.
import { FS } from './feed.js'
import { runChain } from './llm.js'
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
async function call(env, method, body) { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
const teh = () => new Date(Date.now() + 3.5 * 36e5)

export async function wrapToggle(env, chat) {
  const fs = FS(env), L = JSON.parse(await fs.get('wr:chats') || '[]'), on = !L.some(x => String(x) === String(chat))
  await fs.put('wr:chats', JSON.stringify(on ? [...L, chat] : L.filter(x => String(x) !== String(chat)))); return on
}

export async function wrapText(env, chat) { const x = await wrapData(env, chat); return x ? x.text : '' }
export async function wrapData(env, chat) {
  const d = env.STATS; if (!d || !d.prepare) return ''
  const since = Math.floor(Date.now() / 1000) - 7 * 86400
  const tot = await d.prepare('SELECT COUNT(*) AS n, COUNT(DISTINCT uid) AS p FROM gmsg WHERE chat = ? AND at > ? AND bot = 0').bind(+chat, since).first()
  if (!tot || (+tot.n || 0) < 30) return null
  const top = ((await d.prepare('SELECT uid, MAX(n) AS n, COUNT(*) AS k FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY uid ORDER BY k DESC LIMIT 5').bind(+chat, since).all()).results) || []
  const rows = ((await d.prepare('SELECT t FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 AND LENGTH(t) > 12 ORDER BY RANDOM() LIMIT 350').bind(+chat, since).all()).results) || []
  let topics = ''
  if (rows.length >= 20) {
    const r = await runChain(env, 'You sum up a Persian Telegram group\'s past week. From the messages below, write 4 to 6 short Persian bullet lines («• …») about the main topics and memorable moments of the week, warm and neutral. Never quote private details, phone numbers or links, never name any person, channel or news source, nothing insulting. Only the bullets.', [{ role: 'user', content: rows.map(x => String(x.t).replace(/\s+/g, ' ').slice(0, 220)).join('\n').slice(0, 14000) }], { budget: 15000, maxTokens: 500, role: 'bg' }).catch(() => null)
    topics = String(r && r.answer || '').split('\n').map(l => l.trim()).filter(l => /^[•\-*]/.test(l)).map(l => '• ' + l.replace(/^[•\-*]\s*/, '')).slice(0, 6).join('\n')
  }
  const medal = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣']
  // the week's best predictor, when the group plays the prediction league (gnext10.js)
  let best = null; try { const w = JSON.parse(await env.CODES.get('predw:' + chat + ':' + Math.floor(Date.now() / (7 * 864e5))) || '{}'); best = Object.values(w).sort((a, b) => b.p - a.p)[0] || null } catch (e) {}
  const text = `🗓 <b>هفته‌ی گروه در یک نگاه</b>\n\n💬 ${fa(+tot.n)} پیام از ${fa(+tot.p)} نفر\n\n<b>فعال‌ترین‌ها</b>\n` + top.map((x, i) => `${medal[i]} ${esc(String(x.n || 'یک عضو').slice(0, 40))} — ${fa(x.k)} پیام`).join('\n')
    + (best ? `\n\n🏆 بهترین پیش‌بینی هفته: ${esc(String(best.n).slice(0, 40))} — ${fa(best.p)} امتیاز` : '')
    + (topics ? `\n\n<b>این هفته درباره‌ی چه حرف زدیم</b>\n${esc(topics)}` : '') + '\n\nهفته‌ی خوبی داشته باشید 🌱'
  return { text, n: +tot.n, p: +tot.p, top: top.map(x => ({ n: String(x.n || 'یک عضو'), k: x.k })), topics: topics.split('\n').map(l => l.replace(/^•\s*/, '')).filter(Boolean), best }
}

export async function wrapCron(env) {
  const fs = FS(env), to = JSON.parse(await fs.get('wr:chats') || '[]'); if (!to.length) return
  const t = teh(), day = t.toISOString().slice(0, 10), hm = t.getUTCHours() * 60 + t.getUTCMinutes()
  if (t.getUTCDay() !== 5 || hm < 1260 || hm >= 1320 || (await fs.get('wr:day')) === day) return
  await fs.put('wr:day', day, { expirationTtl: 3 * 86400 })
  for (const c of to) {
    const x = await wrapData(env, c).catch(() => null); if (!x) continue
    // 29 Dec: the week as a picture too (the same card style as the group's day), the full text under it
    let sent = false
    try {
      const g = await call(env, 'getChat', { chat_id: c }), { weekSvg } = await import('./gcards.js'), { sendTablePhoto } = await import('./gtable.js')
      sent = await sendTablePhoto(env, c, '🗓 <b>هفته‌ی گروه</b>', weekSvg({ title: (g && g.result && g.result.title) || '', ...x }))
    } catch (e) {}
    await call(env, 'sendMessage', { chat_id: c, text: x.text, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: true })
  }
}
