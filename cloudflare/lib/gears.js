// «گوش و چشم باز» (owner asked, 27 Dec): in every group the bot is in, it notices what people say about our apps —
// problems («وصل نمیشه»، «کرش می‌کنه») and ideas («کاش…»، «پیشنهاد…») — without storing who said it. Every evening the
// owner gets one short digest (grouped by the AI, most-mentioned first); the same problem from several groups within two
// hours is told at once. A bot problem gets a «🔧» button that starts the owner-approved /fix flow; app ideas and
// problems can be pinned to a to-do list (/ears).
import { FS } from './feed.js'
import { runChain } from './llm.js'
import { fixStart, hopVia } from './gfix.js'
const call = async (env, method, body) => { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
const teh = () => { const d = new Date(Date.now() + 3.5 * 3600e3); return { h: d.getUTCHours(), m: d.getUTCMinutes(), day: d.toISOString().slice(0, 10) } }
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const APPS = [['v2fall', /v2 ?fall|وی ?[۲2] ?فال|وی ?تو ?فال|ویتوفال|v2f\b/i], ['weather', /arvan ?weather|اروان ?(ودر|هوا)|هواشناسی اروان/i], ['ping', /arvan ?ping|اروان ?پینگ/i], ['bot', /@?v2fallbot|ربات (وی ?تو ?فال|v2fall)|این ربات|بات (گروه|وی ?تو ?فال)/i]]
const BUG = /کار نمی ?کن|وصل نمی ?ش|باز نمی ?ش|کرش|بسته می ?ش|هنگ|ارور|error|خطا (می ?ده|داد)|باگ|bug|قطع می ?ش|نمیاد|نمی ?آد|خراب|مشکل (داره|دارد|پیدا)|درست کار نمی|آپدیت نمی|نصب نمی|اپدیت نمی|کند (شده|ه)|لود نمی/i
const IDEA = /کاش|پیشنهاد|ایده|اضافه کن(ید)?|اضافه بشه|بذارید|بزارید|بهتر(ه| است) (که|اگه)|اگه .{0,30}(داشت|بود|می ?شد)|feature|request|لطفا .{0,30}(بذار|اضافه)/i
const clean = t => String(t).replace(/@\w{4,}/g, '@…').replace(/(\+?98|0)?9\d{9}/g, '…').replace(/(vless|vmess|trojan|ss|hysteria2?|tuic):\/\/\S+/gi, '[config]').replace(/https?:\/\/\S+/g, '[link]').replace(/\s+/g, ' ').trim().slice(0, 300)

async function db(env) { const d = env.STATS; if (!d || !d.prepare) return null; await d.prepare('CREATE TABLE IF NOT EXISTS ears (t INTEGER, chat TEXT, app TEXT, kind TEXT, q TEXT)').run(); return d }

// every group text goes through here (regex only: no AI, no subrequest unless it matches)
export async function earsHear(env, chat, title, text) {
  const t = String(text || ''); if (t.length < 12 || t.length > 1500 || /^\//.test(t)) return
  // 28 Dec: the channel's own news posts (signed «@odin_club / @Arvanpingbot», hashtags) are not people talking about our apps
  if (/@odin_club|@v2fall\b|📺 یوتیوب|⬇️ دانلود رایگان/i.test(t) || (t.match(/#[\p{L}_]+/gu) || []).length >= 2) return
  const app = (APPS.find(([, re]) => re.test(t)) || [])[0]; if (!app) return
  const kind = BUG.test(t) ? 'bug' : IDEA.test(t) ? 'idea' : ''; if (!kind) return
  if ((await FS(env).get('lean')) === new Date().toISOString().slice(0, 10)) return
  const d = await db(env); if (!d) return
  await d.prepare('INSERT INTO ears (t, chat, app, kind, q) VALUES (?1, ?2, ?3, ?4, ?5)').bind(Date.now(), String(chat), app, kind, clean(t)).run()
  if (kind !== 'bug') return
  // the same app's problem from three groups or more in two hours: tell the owner now (once in three hours per app)
  const r = await d.prepare("SELECT COUNT(DISTINCT chat) AS g, COUNT(*) AS n FROM ears WHERE app = ?1 AND kind = 'bug' AND t > ?2").bind(app, Date.now() - 2 * 3600e3).first()
  if (!r || r.g < 3) return
  const k = 'ears:spike:' + app, fs = FS(env); if (await fs.get(k)) return
  await fs.put(k, '1', { expirationTtl: 3 * 3600 })
  const L = ((await d.prepare("SELECT q FROM ears WHERE app = ?1 AND kind = 'bug' AND t > ?2 ORDER BY t DESC LIMIT 6").bind(app, Date.now() - 2 * 3600e3).all()).results || []).map(x => '• ' + esc(x.q.slice(0, 140)))
  const name = { v2fall: 'V2Fall', weather: 'Arvan Weather', ping: 'ArvanPing', bot: 'ربات' }[app]
  if (env.TELEGRAM_ADMIN_ID) await call(env, 'sendMessage', { chat_id: env.TELEGRAM_ADMIN_ID, parse_mode: 'HTML', text: `👂 <b>چند گروه هم‌زمان از ${name} شکایت دارند</b> (${fa(r.n)} پیام از ${fa(r.g)} گروه در ۲ ساعت):\n${L.join('\n')}`, ...(app === 'bot' && env.GH_FIX_TOKEN ? { reply_markup: { inline_keyboard: [[{ text: '🔧 پیشنهاد اصلاح ربات (با تأیید تو)', callback_data: 'ea:s' }]] } } : {}) })
}

// the evening digest (21:30 Tehran): grouped by the AI, most-mentioned first
export async function earsDigest(env, chat, hours = 24) {
  const d = await db(env); if (!d) return
  const rows = (await d.prepare('SELECT app, kind, q FROM ears WHERE t > ?1 ORDER BY t DESC LIMIT 250').bind(Date.now() - hours * 3600e3).all()).results || []
  if (!rows.length) return chat ? call(env, 'sendMessage', { chat_id: chat, text: '👂 امروز در گروه‌ها حرفی از مشکل یا ایده درباره‌ی برنامه‌ها نبود.' }) : null
  const sys = 'You read short Persian group messages about our apps (V2Fall VPN app, Arvan Weather app, ArvanPing, and our Telegram bot). Group the same problem or idea together and answer JSON only: {"items":[{"app":"v2fall|weather|ping|bot","kind":"bug|idea","what":"<one short Persian line>","n":<how many messages>,"hint":"<one short Persian line: likely cause or what to check, or empty>"}]} — most mentioned first, at most 12. Skip messages that are not really about our apps, jokes and insults. Never include names.'
  const r = await runChain(env, sys, [{ role: 'system', content: sys }, { role: 'user', content: rows.map(x => `[${x.app}/${x.kind}] ${x.q}`).join('\n').slice(0, 24000) }], { role: 'bg', maxTokens: 2500, tries: 10, budget: 25000 }).catch(() => null)
  let items = []; try { items = JSON.parse(String(r.answer).match(/\{[\s\S]*\}/)[0]).items.filter(x => x && x.what).slice(0, 12) } catch (e) {}
  if (!items.length) { const c = {}; rows.forEach(x => { c[x.app + '/' + x.kind] = (c[x.app + '/' + x.kind] || 0) + 1 }); items = Object.entries(c).map(([k, n]) => ({ app: k.split('/')[0], kind: k.split('/')[1], what: rows.find(x => x.app + '/' + x.kind === k).q.slice(0, 120), n })) }
  const name = { v2fall: 'V2Fall', weather: 'Arvan Weather', ping: 'ArvanPing', bot: 'ربات' }, fs = FS(env)
  const kb = []; let text = `👂 <b>گوش‌به‌زنگ گروه‌ها</b> (${fa(rows.length)} پیام در ${fa(hours)} ساعت)\n`
  for (const [i, x] of items.entries()) {
    text += `\n${x.kind === 'bug' ? '🐞' : '💡'} <b>${name[x.app] || x.app}</b> — ${esc(x.what)}${x.n > 1 ? ` (×${fa(x.n)})` : ''}${x.hint ? `\n   ↳ ${esc(x.hint)}` : ''}`
    const k = Math.random().toString(36).slice(2, 9); await fs.put('ears:i:' + k, JSON.stringify(x), { expirationTtl: 7 * 86400 })
    kb.push([{ text: `📌 ${fa(i + 1)} به کارها`, callback_data: 'ea:p:' + k }].concat(x.app === 'bot' && x.kind === 'bug' && env.GH_FIX_TOKEN ? [{ text: '🔧 اصلاح', callback_data: 'ea:f:' + k }] : []))
  }
  return call(env, 'sendMessage', { chat_id: chat || env.TELEGRAM_ADMIN_ID, parse_mode: 'HTML', text: text.slice(0, 4000), reply_markup: { inline_keyboard: kb.slice(0, 12) } })
}
export async function earsCron(env) {
  const t = teh(); if (t.h !== 21 || t.m < 30 || !env.TELEGRAM_ADMIN_ID) return
  const fs = FS(env); if ((await fs.get('ears:day')) === t.day) return
  await fs.put('ears:day', t.day, { expirationTtl: 3 * 86400 }); await earsDigest(env)
  const d = await db(env); if (d) await d.prepare('DELETE FROM ears WHERE t < ?1').bind(Date.now() - 14 * 864e5).run()
}
// /ears: the to-do list from the groups; /ears now: today's digest
export async function earsCmd(env, chat, arg) {
  if (/now|الان|امروز/.test(arg || '')) return earsDigest(env, chat)
  const l = JSON.parse(await FS(env).get('ears:todo') || '[]')
  return call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: l.length ? '📌 <b>کارهایی که از گروه‌ها برداشتی</b>\n' + l.map((x, i) => `${fa(i + 1)}. ${x.kind === 'bug' ? '🐞' : '💡'} ${esc(x.what)}`).join('\n') : '📌 فهرست کارها خالی است. (هر شب در گزارش «گوش‌به‌زنگ» دکمه‌ی 📌 دارد)', ...(l.length ? { reply_markup: { inline_keyboard: [[{ text: '🧹 پاک کردن فهرست', callback_data: 'ea:c' }]] } } : {}) })
}
export async function earsCb(env, c) {
  if (!/^ea:/.test(c.data || '')) return false
  const ans = t => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t })
  if (String(c.from.id) !== String(env.TELEGRAM_ADMIN_ID || '')) { await ans('فقط صاحب ربات.'); return true }
  const [, a, k] = c.data.split(':'), fs = FS(env)
  if (a === 'c') { await fs.put('ears:todo', '[]'); await ans('پاک شد'); return true }
  if (a === 's') { const d = await db(env), L = d ? ((await d.prepare("SELECT q FROM ears WHERE app = 'bot' AND kind = 'bug' ORDER BY t DESC LIMIT 6").all()).results || []).map(x => x.q) : []; await ans('🔧 شروع شد'); await fixStart(env, c.message.chat.id, 'کاربران در چند گروه از ربات شکایت دارند:\n' + L.join('\n'), hopVia(env)); return true }
  const x = JSON.parse(await fs.get('ears:i:' + k) || 'null'); if (!x) { await ans('منقضی شده'); return true }
  if (a === 'p') { const l = JSON.parse(await fs.get('ears:todo') || '[]'); l.push({ kind: x.kind, app: x.app, what: x.what, t: Date.now() }); await fs.put('ears:todo', JSON.stringify(l.slice(-50))); await ans('📌 به فهرست کارها رفت (/ears)'); return true }
  if (a === 'f') { await ans('🔧 شروع شد؛ نتیجه را همین‌جا می‌فرستم.'); await fixStart(env, c.message.chat.id, 'کاربران در گروه‌ها گفته‌اند: ' + x.what + (x.hint ? '\nحدس: ' + x.hint : ''), hopVia(env)); return true }
  return true
}
