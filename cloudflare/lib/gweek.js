// For the owner (round 43): the Friday growth report, the channel's best hours (learned from its own views), and
// questions the bot could not answer turned into answers the owner approves — then the bot knows them.
import { FS, readChannel, cfgGet } from './feed.js'
import { runChain } from './llm.js'
import { botStatsText, faqLearn } from './groupbot.js'
import { KB } from './kb.js'
const call = async (env, method, body) => { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
const teh = () => { const d = new Date(Date.now() + 3.5 * 3600e3); return { h: d.getUTCHours(), m: d.getUTCMinutes(), wd: d.getUTCDay(), day: d.toISOString().slice(0, 10) } }
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])

// hourly: the views of the channel's recent posts by the hour they went out → a factor per hour (1 = average)
export async function hoursLearn(env) {
  const fs = FS(env), t = teh(); if (t.m > 10) return
  if ((await fs.get('lean')) === new Date().toISOString().slice(0, 10)) return
  const st = JSON.parse(await fs.get('feed:hours') || '{}'); if (st.at && Date.now() - st.at < 50 * 60e3) return
  const c = await cfgGet(env), name = String(c.to || '').replace(/^@/, ''); if (!/^[A-Za-z]\w{3,}$/.test(name)) return
  const posts = (await readChannel(name).catch(() => [])).filter(p => p.at && p.views && Date.now() - p.at > 6 * 3600e3 && Date.now() - p.at < 4 * 86400e3)
  const acc = st.acc || {}
  for (const p of posts) { const h = String(new Date(p.at + 3.5 * 3600e3).getUTCHours()); const a = acc[h] || { n: 0, v: 0, ids: [] }; if (a.ids.includes(p.id)) continue; a.ids = [...a.ids, p.id].slice(-40); a.n++; a.v += p.views; acc[h] = a }
  const avg = Object.values(acc).reduce((s, a) => s + a.v, 0) / Math.max(1, Object.values(acc).reduce((s, a) => s + a.n, 0))
  const f = {}; for (const [h, a] of Object.entries(acc)) if (a.n >= 3 && avg > 0) f[h] = Math.round((a.v / a.n) / avg * 100) / 100
  await fs.put('feed:hours', JSON.stringify({ at: Date.now(), acc, f }), { expirationTtl: 60 * 86400 })
}
export async function hoursText(env) {
  const st = JSON.parse(await FS(env).get('feed:hours') || '{}'), f = st.f || {}
  const L = Object.entries(f).sort((a, b) => b[1] - a[1]); if (L.length < 4) return 'هنوز داده‌ی کافی نیست (چند روز طول می‌کشد).'
  return '🔥 پربازدیدترین ساعت‌ها: ' + L.slice(0, 4).map(([h, k]) => fa(h) + ':۰۰ (' + fa(Math.round(k * 100)) + '٪)').join('، ') + '\n🌙 کم‌بازدیدترین: ' + L.slice(-3).map(([h]) => fa(h) + ':۰۰').join('، ')
}

// the questions people asked that the bot had no good answer for (last 7 days), the most asked first
async function misses(env, days = 7) {
  const d = env.STATS; if (!d || !d.prepare) return []
  await d.prepare('CREATE TABLE IF NOT EXISTS qmiss (t INTEGER, chat TEXT, q TEXT)').run()
  const rows = (await d.prepare('SELECT q FROM qmiss WHERE t > ?1 ORDER BY t DESC LIMIT 400').bind(Date.now() - days * 864e5).all()).results || []
  const norm = q => q.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase(), m = new Map()
  for (const r of rows) { const k = norm(r.q).slice(0, 80); if (k.length < 8) continue; const e = m.get(k) || { q: r.q, n: 0 }; e.n++; m.set(k, e) }
  return [...m.values()].sort((a, b) => b.n - a.n)
}
export async function weekReport(env, chat) {
  const st = await botStatsText(env).catch(() => ''), ms = await misses(env).catch(() => [])
  const text = `📈 گزارش هفته برای تو\n\n${String(st).replace(/<[^>]+>/g, '').slice(0, 1800)}\n\n❓ سؤال‌هایی که ربات خوب جواب نداد (${fa(ms.length)}):\n${ms.slice(0, 10).map(x => `• ${x.q.slice(0, 110)}${x.n > 1 ? ' (×' + fa(x.n) + ')' : ''}`).join('\n') || 'هیچ 👌'}`
  return call(env, 'sendMessage', { chat_id: chat, text: text.slice(0, 4000), link_preview_options: { is_disabled: true }, ...(ms.length ? { reply_markup: { inline_keyboard: [[{ text: '📝 برای این سؤال‌ها جواب آماده کن', callback_data: 'wk:draft' }]] } } : {}) })
}
export async function weekCron(env) {
  const t = teh(); if (t.wd !== 5 || t.h !== 20) return // Friday 20:00 Tehran
  const fs = FS(env); if ((await fs.get('wk:day')) === t.day) return
  await fs.put('wk:day', t.day, { expirationTtl: 3 * 86400 })
  if (env.TELEGRAM_ADMIN_ID) await weekReport(env, env.TELEGRAM_ADMIN_ID)
}
// answers for the missed questions, written from the bot's own knowledge base; each one waits for the owner's ✅
export async function draftAnswers(env, chat) {
  const ms = (await misses(env).catch(() => [])).slice(0, 6); if (!ms.length) return call(env, 'sendMessage', { chat_id: chat, text: 'سؤال بی‌جوابی نمانده 👌' })
  const kb = KB.map(x => `• ${x.t}: ${x.d}`).join('\n').slice(0, 14000)
  const sys = 'You write short, correct Persian answers for a VPN app\'s Telegram bot (V2Fall), ONLY from the KNOWLEDGE below. Answer JSON only: {"items":[{"q":"<the question>","a":"<2-5 friendly Persian lines>"}]}. Skip a question you cannot answer from the knowledge. Never invent features, prices or links.'
  const r = await runChain(env, sys, [{ role: 'system', content: sys }, { role: 'user', content: 'KNOWLEDGE:\n' + kb + '\n\nQUESTIONS:\n' + ms.map(x => '- ' + x.q).join('\n') }], { role: 'bg', maxTokens: 2500, tries: 10, budget: 25000 }).catch(() => null)
  let items = []; try { items = JSON.parse(String(r.answer).match(/\{[\s\S]*\}/)[0]).items.filter(x => x.q && x.a).slice(0, 6) } catch (e) {}
  if (!items.length) return call(env, 'sendMessage', { chat_id: chat, text: 'از دانسته‌های ربات جوابی برای این سؤال‌ها پیدا نشد؛ اگر خواستی جوابشان را خودت در گروه بنویس تا یاد بگیرد.' })
  const fs = FS(env)
  for (const it of items) { const k = Math.random().toString(36).slice(2, 10); await fs.put('wk:a:' + k, JSON.stringify(it), { expirationTtl: 7 * 86400 })
    await call(env, 'sendMessage', { chat_id: chat, text: `❓ ${it.q}\n\n💬 ${it.a}`, reply_markup: { inline_keyboard: [[{ text: '✅ یاد بگیر', callback_data: 'wk:y:' + k }, { text: '✖️ نه', callback_data: 'wk:n:' + k }]] } }) }
}
export async function weekCb(env, c) {
  if (!/^wk:/.test(c.data || '')) return false
  const ans = t => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t })
  if (String(c.from.id) !== String(env.TELEGRAM_ADMIN_ID || '')) { await ans('فقط صاحب ربات.'); return true }
  const [, a, k] = c.data.split(':')
  if (a === 'draft') { await ans('دارم جواب می‌نویسم…'); await draftAnswers(env, c.message.chat.id); return true }
  const it = JSON.parse(await FS(env).get('wk:a:' + k) || 'null')
  if (a === 'y' && it) { await faqLearn(env, it.q, it.a, 'مدیر'); await ans('✅ یاد گرفتم') } else await ans(a === 'n' ? 'باشه' : 'منقضی شده')
  await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } })
  return true
}
