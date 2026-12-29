// More group tools for @v2fallbot, beyond GroupHelp. Everything is off until a group admin turns it on (/pro).
//  🧠 AI moderation (scam, sexual, harassment by meaning) · 🎭 impersonation guard · 📢 force-join a channel
//  🛂 join requests with captcha or questions · 🌐 federations (one ban, all your groups) · ⭐ levels and ranks
//  🎉 giveaways · 📮 anonymous box · 🎂 birthdays · 📊 group stats with a chart · 🗂 manage groups from private
//  ⏰ scheduled and repeating messages · 🗳 vote-mute · 💾 copy / export / import settings · 🌍 auto-translate
//  📝 voice to text · 🧬 the group's own profile (topics, words, tone) for the AI
// Timers: /gtick (cron every 5 minutes from GitHub Actions, see bot-cron.yml).
import { isAdmin, groupAdmins, hearVoice, tgFile } from './groupbot.js'
import { runChain } from './llm.js'
import { ghGet, ghSave, act, why, link, warn, onceC, storedFrom, sendStored, notesGet, panel, trust, ACT_FA, rememberAdmin, netAdd } from './ghelp.js'
import { load, save, mutate, drop } from './games.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.username)) || 'کاربر').slice(0, 30)
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const U = (text, url, style) => Object.assign({ text, url }, style ? { style } : {})
const now = () => Date.now()
const rid = n => Math.random().toString(36).slice(2, 2 + n)
const ANON = 1087968824
const BOT = 'https://t.me/v2fallbot'
const MED = ['🥇', '🥈', '🥉']

async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const edit = (env, chat, mid, text, rows) => call(env, 'editMessageText', { chat_id: chat, message_id: mid, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: rows || [] } })
const ans = (env, c, text, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: text || '', show_alert: !!alert })
async function tmp(ctx, chat, text, ms = 25000, extra) {
  const r = await say(ctx.env, chat, text, null, extra)
  if (r && r.ok && ctx.waitUntil) ctx.waitUntil(new Promise(res => setTimeout(res, Math.min(ms, 25000))).then(() => call(ctx.env, 'deleteMessage', { chat_id: chat, message_id: r.result.message_id })))
  return r
}
const isAdm = async (env, chat, m) => { const u = m.from || {}; return u.id === ANON || (m.sender_chat && m.sender_chat.id === chat) || await isAdmin(env, chat, u.id) }
const P = s => s.pro || {}

// ---- D1 tables ----
let PT = false
async function db(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!PT) {
    await d.batch([
      d.prepare('CREATE TABLE IF NOT EXISTS xp (chat INTEGER, uid INTEGER, n TEXT, xp INTEGER, msgs INTEGER, PRIMARY KEY (chat, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS bday (chat INTEGER, uid INTEGER, n TEXT, m INTEGER, d INTEGER, PRIMARY KEY (chat, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS feds (id TEXT PRIMARY KEY, owner INTEGER, name TEXT, t INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS fed_chats (chat INTEGER PRIMARY KEY, fed TEXT, title TEXT)'),
      d.prepare('CREATE TABLE IF NOT EXISTS fed_admins (fed TEXT, uid INTEGER, PRIMARY KEY (fed, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS fed_bans (fed TEXT, uid INTEGER, why TEXT, by INTEGER, t INTEGER, PRIMARY KEY (fed, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS sched (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, kind TEXT, hm TEXT, every INTEGER, next INTEGER, body TEXT, by INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS gaw (id TEXT PRIMARY KEY, chat INTEGER, ends INTEGER, done INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS gstat (chat INTEGER, day TEXT, j INTEGER, l INTEGER, PRIMARY KEY (chat, day))'),
    ])
    PT = true
  }
  return d
}
const tday = () => new Date(now() + 3.5 * 3600e3).toISOString().slice(0, 10)
const thour = () => new Date(now() + 3.5 * 3600e3).getUTCHours()

// ================= the switches (/pro) =================
const PRO = { ai: '🧠 مدیریت هوش مصنوعی', imp: '🎭 ضد جعل هویت ادمین', lvl: '⭐ سطح و رتبه', lvlmsg: '🎊 اعلام سطح تازه', anon: '📮 صندوق ناشناس', bday: '🎂 تولدها', vk: '🗳 رأی سکوت', tr: '🌍 ترجمه‌ی خودکار', stt: '📝 متن ویس', learn: '🧬 یادگیری گروه', karma: '🙏 امتیاز تشکر', react: '❤️ ری‌اکشن خودکار', net: '🕸 شبکه‌ی ضد اسپم V2Fall' }
function proView(s, pre = 'gx:p:') {
  const p = Object.assign({}, P(s)), on = v => v ? '✅' : '⬜️'
  p.lvlmsg = p.lvlmsg !== false // announcing a new level is on unless turned off
  const text = `⚙️ <b>امکانات حرفه‌ای گروه</b>\n\n` + Object.entries(PRO).map(([k, l]) => `${on(p[k])} ${l}`).join('\n') +
    `\n\n📢 جوین اجباری: ${p.fj ? esc(p.fj) : 'خاموش — بنویس <code>/forcejoin @کانال</code>'}\n🛂 درخواست عضویت: ${{ cap: 'کپچا', q: 'سؤال' }[p.jr] || 'خاموش — بنویس <code>/joinrequests cap</code> یا <code>q</code>'}\n🌐 فدراسیون: ${p.fed ? '✅' : 'ندارد — در پی‌وی ربات <code>/newfed اسم</code> بزن، بعد اینجا <code>/joinfed شناسه</code>'}\n\n📖 راهنمای کامل: /help`
  const ks = Object.keys(PRO), rows = []
  for (let i = 0; i < ks.length; i += 2) rows.push(ks.slice(i, i + 2).map(k => B(on(p[k]) + ' ' + PRO[k].split(' ').slice(1).join(' '), pre + k, p[k] ? 'success' : undefined)))
  rows.push([B('🛡 پنل مدیریت', pre.startsWith('gx:p:') ? 'gh:help' : 'gx:np')])
  return { text, rows }
}

// ================= before the other checks: force-join, federation ban, impersonation =================
async function memberOf(env, ch, uid) {
  const k = new Request(`https://mem.v2fall.internal/fj/${encodeURIComponent(ch)}/${uid}`)
  try { const h = await caches.default.match(k); if (h) return (await h.text()) === '1' } catch (e) {}
  const r = await call(env, 'getChatMember', { chat_id: ch, user_id: uid })
  const ok = !!(r && r.ok && /member|administrator|creator/.test(r.result.status)) || !!(r && r.ok && r.result.status === 'restricted' && r.result.is_member)
  if (r && !r.ok) return true // the bot is not in that channel: do not block anyone
  try { await caches.default.put(k, new Response(ok ? '1' : '0', { headers: { 'Cache-Control': 'max-age=' + (ok ? 21600 : 45) } })) } catch (e) {}
  return ok
}
const normName = t => String(t || '').toLowerCase().replace(/[\s\u200c\u200d_.\-]+/g, '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/0/g, 'o').replace(/1/g, 'l')
function lev(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t } } return d[b.length] }
async function adminNames(env, chat) {
  const k = new Request('https://mem.v2fall.internal/admn/' + chat)
  try { const h = await caches.default.match(k); if (h) return await h.json() } catch (e) {}
  const r = await call(env, 'getChatAdministrators', { chat_id: chat })
  const l = r && r.ok ? r.result.filter(x => !x.user.is_bot).map(x => ({ id: x.user.id, n: normName(nm(x.user)), u: normName(x.user.username || '') })) : []
  try { await caches.default.put(k, new Response(JSON.stringify(l), { headers: { 'Cache-Control': 'max-age=1800' } })) } catch (e) {}
  return l
}
async function impersonates(env, chat, u) {
  const a = await adminNames(env, chat), n = normName(nm(u)), un = normName(u.username || '')
  if (a.some(x => x.id === u.id)) return null
  return a.find(x => (n.length >= 4 && (x.n === n || (n.length >= 6 && lev(x.n, n) <= 1))) || (un.length >= 5 && x.u && un !== x.u && lev(x.u, un) <= 1)) || null
}
async function fedOf(env, chat) { const d = await db(env); if (!d) return null; const r = await d.prepare('SELECT fed FROM fed_chats WHERE chat = ?').bind(chat).first(); return r ? r.fed : null }
async function fedBanned(env, fed, uid) { const d = await db(env); return d ? await d.prepare('SELECT why FROM fed_bans WHERE fed = ? AND uid = ?').bind(fed, uid).first() : null }

// every group message, before ghelp: true when it was removed
export async function proPre(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (u.is_bot || m.sender_chat) return false
  const s = await ghGet(env, chat), p = P(s)
  if (!p.fj && !p.imp && !p.fed) return false
  if (s.ok.includes(u.id) || await isAdmin(env, chat, u.id)) return false
  if (p.fed) { const b = await fedBanned(env, p.fed, u.id); if (b) { await act(env, chat, u.id, 'ban'); await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id }); await tmp(ctx, chat, `🌐 ${link(u)} در فدراسیون این گروه بن است و بیرون رفت.`); return true } }
  if (p.imp) { const a = await impersonates(env, chat, u); if (a) { await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id }); await act(env, chat, u.id, 'ban'); await say(env, chat, `🎭 ${esc(nm(u))} خودش را شبیه یکی از ادمین‌ها کرده بود؛ بن شد. مراقب پیام‌های پی‌وی باشید!`); return true } }
  if (p.fj && !(await memberOf(env, p.fj, u.id))) {
    await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
    if (await onceC(`fjn/${chat}/${u.id}`, 300)) await tmp(ctx, chat, `📢 ${link(u)}، برای پیام دادن در این گروه اول عضو کانال شو، بعد «✅ عضو شدم» را بزن.`, 25000, { reply_markup: { inline_keyboard: [[U('📢 عضویت در کانال', 'https://t.me/' + String(p.fj).replace(/^@/, ''), 'primary'), B('✅ عضو شدم', 'gx:fj:' + u.id, 'success')]] } })
    return true
  }
  return false
}
// new members: federation ban, impersonation, join/leave counts
export async function proJoin(ctx, m) {
  const { env } = ctx, chat = m.chat.id
  const d = await db(env)
  if (d) ctx.waitUntil && ctx.waitUntil(d.prepare('INSERT INTO gstat (chat, day, j, l) VALUES (?, ?, ?, 0) ON CONFLICT (chat, day) DO UPDATE SET j = j + excluded.j').bind(chat, tday(), m.new_chat_members.filter(x => !x.is_bot).length).run().catch(() => {}))
  const s = await ghGet(env, chat), p = P(s)
  if (!p.fed && !p.imp) return
  for (const u of m.new_chat_members) {
    if (u.is_bot) continue
    if (p.fed) { const b = await fedBanned(env, p.fed, u.id); if (b) { await act(env, chat, u.id, 'ban'); await tmp(ctx, chat, `🌐 ${esc(nm(u))} در فدراسیون بن است${b.why ? ' (' + esc(b.why) + ')' : ''}؛ بیرون رفت.`); continue } }
    if (p.imp) { const a = await impersonates(env, chat, u); if (a) { await act(env, chat, u.id, 'ban'); await say(env, chat, `🎭 ${esc(nm(u))} با اسم شبیه یکی از ادمین‌ها آمد؛ بن شد.`) } }
  }
}
export async function proLeft(ctx, m) {
  const d = await db(ctx.env)
  if (d && m.left_chat_member && !m.left_chat_member.is_bot) await d.prepare('INSERT INTO gstat (chat, day, j, l) VALUES (?, ?, 0, 1) ON CONFLICT (chat, day) DO UPDATE SET l = l + 1').bind(m.chat.id, tday()).run().catch(() => {})
}

// ================= after the other checks: XP, AI moderation, translate, voice to text, learning =================
const TITLES = [[0, '🌱 تازه‌وارد'], [2, '🙂 آشنا'], [4, '💬 فعال'], [7, '⭐ ستاره'], [10, '🔥 پرشور'], [15, '💎 الماس'], [20, '🦅 عقاب'], [30, '👑 افسانه']]
const lvlOf = xp => Math.floor(Math.sqrt(xp / 50))
const titleOf = l => TITLES.filter(t => l >= t[0]).pop()[1]
const SCAM_Q = /(سرمایه ?گذاری|سود (روزانه|تضمینی|ماهانه)|تضمینی|درآمد (دلاری|روزانه|میلیونی)|کسب درآمد|تتر|بیت ?کوین|کریپتو|سیگنال|ایردراپ|airdrop|پی ?وی|پیوی|دایرکت|\bpv\b|\bdm\b|وام|کارت به کارت|شارژ رایگان|جایزه|برنده شدی|قرعه|کلیک کن|ثبت ?نام کن|vip|پشتیبانی تلگرام|کد تایید|کد تأیید|سکس|صیغه|ماساژ|دوست ?یابی|همسریابی|18\+|onlyfans|نود|nude|فروش اکانت|اکانت فیک|ممبر فیک|بازدید فیک|هک)/i
export async function proPost(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (u.is_bot || m.sender_chat) return
  const s = await ghGet(env, chat), p = P(s), txt = String(m.text || m.caption || '').trim()
  const jobs = []
  if (p.lvl && !txt.startsWith('/')) jobs.push(xpAdd(ctx, m, s))
  if (p.ai && txt.length >= 12 && SCAM_Q.test(txt) && !s.ok.includes(u.id)) jobs.push(aiMod(ctx, m, s, txt))
  if (p.tr && txt.length >= 18) { const lat = (txt.match(/[a-z]/gi) || []).length, ar = (txt.match(/[\u0600-\u06FF]/g) || []).length, other = (txt.match(/[\u0400-\u04FF\u4E00-\u9FFF\u0590-\u05FF\u0E00-\u0E7F\uAC00-\uD7AF\u3040-\u30FF]/g) || []).length; if ((lat > 15 && lat > ar * 4) || other > 6) jobs.push(translate(ctx, m, txt)) }
  if (p.stt && m.voice && m.voice.duration >= 8 && m.voice.duration <= 300) jobs.push(voiceText(ctx, m))
  if (p.learn && txt.length >= 20 && Math.random() < 0.02) jobs.push(learnGroup(ctx, chat, m.chat.title || ''))
  if (jobs.length) ctx.waitUntil ? ctx.waitUntil(Promise.all(jobs).catch(e => console.log('pro', e && e.stack))) : await Promise.all(jobs)
}
async function xpAdd(ctx, m, s) {
  const { env } = ctx, chat = m.chat.id, u = m.from
  if (!(await onceC(`xp/${chat}/${u.id}`, 60))) return
  const d = await db(env); if (!d) return
  const g = 5 + Math.floor(Math.random() * 11)
  const r = await d.prepare('INSERT INTO xp (chat, uid, n, xp, msgs) VALUES (?, ?, ?, ?, 1) ON CONFLICT (chat, uid) DO UPDATE SET xp = xp + excluded.xp, msgs = msgs + 1, n = excluded.n RETURNING xp').bind(chat, u.id, nm(u), g).first()
  if (!r) return
  const l1 = lvlOf(r.xp), l0 = lvlOf(r.xp - g)
  if (l1 > l0 && P(s).lvlmsg !== false) {
    const nt = titleOf(l1) !== titleOf(l0) ? `\nلقب تازه: <b>${titleOf(l1)}</b>` : ''
    await tmp(ctx, chat, `🎊 ${link(u)} به <b>سطح ${fa(l1)}</b> رسید!${nt}`, 25000)
  }
}
async function aiMod(ctx, m, s, txt) {
  const { env } = ctx, chat = m.chat.id, u = m.from
  if (await isAdmin(env, chat, u.id)) return
  const t = await trust(env, chat, u.id)
  if (t.sc >= 70) return
  const r = await runChain(env, 'You moderate a Persian Telegram group. Decide if the message is: "scam" (fake investment, guaranteed profit, crypto signals, "message me privately" offers, fake support, account/member selling, phishing), "sexual" (sexual solicitation or explicit content), "harass" (serious insult or threat at a person), or "ok" (anything else, including normal talk about money, prices, VPNs, jokes, mild swearing). Reply ONLY JSON {"v":"ok|scam|sexual|harass","why":"<=8 Persian words"}.', [{ role: 'user', content: txt.slice(0, 800) }], { budget: 9000, json: true, maxTokens: 60 })
  let v = {}
  try { v = JSON.parse(String(r && r.answer || '{}').replace(/^[^{]*/, '').replace(/[^}]*$/, '')) } catch (e) { return }
  if (!v.v || v.v === 'ok') return
  await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
  const L = { scam: '💸 کلاهبرداری یا تبلیغ مشکوک', sexual: '🔞 محتوای نامناسب', harass: '🤬 توهین یا تهدید' }
  if (v.v === 'scam') await netAdd(env, u.id, chat, 'کلاهبرداری')
  if (v.v === 'scam' && t.sc < 20) { await act(env, chat, u.id, 'mute', 86400); await tmp(ctx, chat, `🧠 پیام ${link(u)} پاک شد: ${L[v.v]}. یک روز سکوت شد.`) }
  else await warn(ctx, chat, u, s, L[v.v] + (v.why ? ' — ' + String(v.why).slice(0, 60) : ''))
  if (s.log) await say(env, s.log, `📋 <b>${esc(m.chat.title || '')}</b>\n🧠 ${L[v.v] || v.v}: ${link(u)}\n«${esc(txt.slice(0, 300))}»`)
}
async function translate(ctx, m, txt) {
  const r = await runChain(ctx.env, 'Translate the user\'s message into natural Persian. If it is already Persian, or Persian written in Latin letters (Finglish), or just a name, link or code, reply exactly NONE. Reply with the translation only.', [{ role: 'user', content: txt.slice(0, 1500) }], { budget: 12000, maxTokens: 600 })
  const a = String(r && r.answer || '').trim()
  if (!a || /^NONE\b/i.test(a)) return
  await say(ctx.env, m.chat.id, '🌍 ' + esc(a.slice(0, 3000)), null, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
}
// 29 Dec (owner): a long voice (a minute or more) gets a short summary first and the full text folded under it
async function voiceSum(env, t) {
  const r = await runChain(env, 'Summarise this transcribed Persian voice message in 2 to 4 short Persian bullet lines («• …»): what the speaker says, asks or decides. Only what is in the text; no intro.', [{ role: 'user', content: t.slice(0, 6000) }], { role: 'bg', maxTokens: 400, budget: 25000 }).catch(() => null)
  return String(r && r.answer || '').split('\n').map(l => l.trim()).filter(l => l).slice(0, 5).join('\n')
}
const voiceReply = (sum, t) => (sum ? '🧾 <b>خلاصه‌ی ویس:</b>\n' + esc(sum) + '\n\n📝 <b>متن کامل:</b>\n<blockquote expandable>' + esc(t.slice(0, 3200)) + '</blockquote>' : '📝 <b>متن ویس:</b>\n' + esc(t.slice(0, 3500)))
async function voiceText(ctx, m) {
  const bytes = await tgFile(ctx.env, m.voice.file_id, 8e6)
  if (!bytes) return
  const t = await hearVoice(ctx.env, bytes)
  if (!t || t.length <= 3) return
  const sum = m.voice.duration >= 60 && t.length > 400 ? await voiceSum(ctx.env, t) : ''
  await say(ctx.env, m.chat.id, voiceReply(sum, t), null, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
}
// on demand, even with «📝 متن ویس» off: a reply «متنش» / «متن ویس» / «خلاصه» / «خلاصش کن» to a voice or audio
export const VOICE_ASK = /^(?:متنش(?: رو| را)?(?: بده| بنویس)?|متن (?:ویس|این ویس|صدا)|چی میگه[؟?]?|چی گفت[؟?]?|خلاصه(?: ?ش)?(?: کن)?|خلاصش کن|خلاصه‌اش(?: کن)?)$/
export async function voiceAsk(ctx, m) {
  const v = m.reply_to_message && (m.reply_to_message.voice || m.reply_to_message.audio || m.reply_to_message.video_note); if (!v) return false
  const q = String(m.text || '').replace(/@v2fallbot/gi, '').trim(); if (!VOICE_ASK.test(q)) return false
  if ((v.duration || 0) > 600) { await say(ctx.env, m.chat.id, 'این ویس بیشتر از ۱۰ دقیقه است؛ ویس‌های کوتاه‌تر را می‌خوانم.', null, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }); return true }
  const bytes = await tgFile(ctx.env, v.file_id, 15e6); const t = bytes ? await hearVoice(ctx.env, bytes) : ''
  if (!t || t.length <= 3) { await say(ctx.env, m.chat.id, 'نتوانستم این ویس را بشنوم؛ کمی بعد دوباره امتحان کن.', null, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }); return true }
  const sum = /خلاص/.test(q) || ((v.duration || 0) >= 60 && t.length > 400) ? await voiceSum(ctx.env, t) : ''
  await say(ctx.env, m.chat.id, voiceReply(sum, t), null, { reply_parameters: { message_id: m.reply_to_message.message_id, allow_sending_without_reply: true } })
  return true
}
// the group's profile: what it is about, its words and tone, its usual questions — read by the AI in every answer here
async function learnGroup(ctx, chat, title) {
  const { env } = ctx
  if (!(await onceC(`learn/${chat}`, 6 * 3600))) return
  const d = env.STATS
  if (!d) return
  const r = await d.prepare('SELECT n, t FROM gmsg WHERE chat = ? AND bot = 0 ORDER BY at DESC LIMIT 250').bind(+chat).all().catch(() => null)
  const l = ((r && r.results) || []).reverse()
  if (l.length < 30) return
  const old = await env.CODES.get('gprof:' + chat) || ''
  const a = await runChain(env, 'You read a Telegram group\'s recent messages and keep a short profile of the group for an assistant bot that lives there. Write in English, max 900 characters: what the group is about, its main topics, its own words, slang and inside jokes, the usual tone (formal/funny/technical), the language mix, and the 5 most repeated questions with the group\'s usual answers. No names of people, no private details. Merge with the old profile, keeping what still holds.', [{ role: 'user', content: `Group: ${title}\nOld profile: ${old}\n\nMessages:\n` + l.map(x => '- ' + String(x.t).slice(0, 200)).join('\n').slice(0, 12000) }], { role: 'bg', budget: 25000, maxTokens: 450 })
  if (a && a.answer) await env.CODES.put('gprof:' + chat, a.answer.trim().slice(0, 1200))
}
export async function groupProfile(env, chat) { try { return (await env.CODES.get('gprof:' + chat, { cacheTtl: 600 })) || '' } catch (e) { return '' } }

// ================= commands =================
export const PRO_CMDS = ['pro', 'forcejoin', 'joinrequests', 'joinq', 'newfed', 'joinfed', 'leavefed', 'fedinfo', 'fban', 'unfban', 'fedadmin', 'rank', 'toprank', 'levels', 'giveaway', 'anon', 'birthday', 'birthdays', 'stats', 'schedule', 'repeat', 'schedules', 'unschedule', 'votemute', 'votekick', 'exportsettings', 'importsettings', 'copysettings', 'mygroups', 'profile', 'groupprofile']
export async function proCmd(ctx, m, cmd, arg) {
  if (!PRO_CMDS.includes(cmd)) return false
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  const argN = arg.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  // private-only
  if (cmd === 'mygroups') { await myGroups(ctx, u.id, chat); return true }
  if (cmd === 'newfed') {
    if (!arg) { await say(env, chat, 'مثال: /newfed فدراسیون گروه‌های من'); return true }
    const d = await db(env), id = rid(8)
    await d.prepare('INSERT INTO feds (id, owner, name, t) VALUES (?, ?, ?, ?)').bind(id, u.id, arg.slice(0, 60), now()).run()
    await say(env, chat, `🌐 فدراسیون «${esc(arg.slice(0, 60))}» ساخته شد.\nشناسه: <code>${id}</code>\n\nدر هر گروهی که ادمینش هستی بنویس:\n<code>/joinfed ${id}</code>\nاز آن به بعد با /fban (روی پیام کسی) او از همه‌ی گروه‌ها بن می‌شود.`)
    return true
  }
  if (priv && !['fedinfo', 'rank', 'birthday'].includes(cmd)) { await say(env, chat, 'این دستور را در گروه بزن. (در پی‌وی: /mygroups برای مدیریت گروه‌هایت، /newfed برای فدراسیون)'); return true }
  const s = priv ? null : await ghGet(env, chat), p = s ? P(s) : {}
  // for everyone
  if (cmd === 'rank') { await rankCard(ctx, m); return true }
  if (cmd === 'toprank' || cmd === 'levels') { await topRank(ctx, chat); return true }
  if (cmd === 'birthday') { await birthdaySet(ctx, m, argN); return true }
  if (cmd === 'birthdays') { await birthdayList(ctx, chat); return true }
  if (cmd === 'anon') { if (!p.anon) { await say(env, chat, '📮 صندوق ناشناس در این گروه خاموش است. (ادمین‌ها: /pro)'); return true } await say(env, chat, '📮 <b>صندوق پیام ناشناس</b>\nپیامت را بی‌نام در پی‌وی ربات بنویس؛ بعد از تأیید ادمین‌ها در گروه می‌آید.', [[U('📮 نوشتن پیام ناشناس', `${BOT}?start=anon${String(chat).replace('-', 'm')}`, 'primary')]]); return true }
  if (cmd === 'stats') { await groupStats(ctx, m); return true }
  if (cmd === 'fedinfo') { const f = priv ? null : await fedOf(env, chat); const d = await db(env); const row = f ? await d.prepare('SELECT * FROM feds WHERE id = ?').bind(f).first() : await d.prepare('SELECT * FROM feds WHERE owner = ?').bind(u.id).first(); if (!row) { await say(env, chat, '🌐 فدراسیونی نیست. ساختن: در پی‌وی ربات /newfed اسم'); return true } const g = await d.prepare('SELECT COUNT(*) n FROM fed_chats WHERE fed = ?').bind(row.id).first(), b = await d.prepare('SELECT COUNT(*) n FROM fed_bans WHERE fed = ?').bind(row.id).first(); await say(env, chat, `🌐 <b>${esc(row.name)}</b>\nشناسه: <code>${row.id}</code>\n👥 گروه‌ها: ${fa(g.n)}   ⛔️ بن‌ها: ${fa(b.n)}`); return true }
  if (cmd === 'votemute' || cmd === 'votekick') { await voteStart(ctx, m, s); return true }
  // admins
  if (!(await isAdm(env, chat, m))) { await tmp(ctx, chat, 'این دستور مال ادمین‌هاست 🙂', 15000); return true }
  ctx.waitUntil && ctx.waitUntil(rememberAdmin(env, u.id, chat, m.chat.title || ''))
  switch (cmd) {
    case 'pro': { const v = proView(s); await say(env, chat, v.text, v.rows); return true }
    case 'groupprofile': case 'profile': { const t = await groupProfile(env, chat); await say(env, chat, t ? '🧬 <b>چیزی که از این گروه یاد گرفته‌ام</b> (برای جواب‌هایم):\n\n' + esc(t) : '🧬 هنوز چیزی یاد نگرفته‌ام. «🧬 یادگیری گروه» را در /pro روشن کن؛ بعد از چند ده پیام شروع می‌کنم.'); return true }
    case 'forcejoin': {
      if (/^(off|خاموش)$/i.test(arg)) { s.pro.fj = ''; await ghSave(env, chat, s); await say(env, chat, '📢 جوین اجباری خاموش شد.'); return true }
      const ch = (arg.match(/@[\w]{4,}|-100\d+/) || [])[0]
      if (!ch) { await say(env, chat, 'مثال: /forcejoin @mychannel (ربات باید ادمین کانال باشد) · خاموش: /forcejoin off'); return true }
      const t = await call(env, 'getChatMember', { chat_id: ch, user_id: u.id })
      if (!t || !t.ok) { await say(env, chat, `❗️ ربات نمی‌تواند اعضای ${esc(ch)} را ببیند؛ اول ربات را ادمین آن کانال کن.`); return true }
      s.pro.fj = ch; await ghSave(env, chat, s); await say(env, chat, `📢 از این به بعد فقط اعضای ${esc(ch)} می‌توانند در گروه پیام بدهند.`); return true
    }
    case 'joinrequests': { const md = /^(cap|captcha|کپچا)$/i.test(arg) ? 'cap' : /^(q|questions?|سؤال|سوال)$/i.test(arg) ? 'q' : ''; s.pro.jr = md; await ghSave(env, chat, s); await say(env, chat, md ? `🛂 درخواست‌های عضویت: ${md === 'cap' ? 'هر کس در پی‌وی ربات یک جمع ساده را جواب بدهد، خودکار پذیرفته می‌شود' : 'ربات در پی‌وی سؤال‌های /joinq را می‌پرسد و جواب‌ها با دکمه‌ی پذیرش/رد برای ادمین‌ها می‌آید'}.\n⚠️ لینک دعوت گروه باید «درخواست عضویت» داشته باشد و ربات دسترسی «افزودن اعضا» داشته باشد.` : '🛂 مدیریت درخواست عضویت خاموش شد.'); return true }
    case 'joinq': { const qs = arg.split(/\n|\|/).map(x => x.trim()).filter(Boolean).slice(0, 5); s.pro.jq = qs; await ghSave(env, chat, s); await say(env, chat, qs.length ? '🛂 سؤال‌های عضویت:\n' + qs.map((q, i) => `${fa(i + 1)}. ${esc(q)}`).join('\n') : 'مثال (هر سؤال در یک خط یا با |):\n/joinq از کجا ما را پیدا کردی؟ | چه اپراتوری داری؟'); return true }
    case 'joinfed': {
      const d = await db(env), f = await d.prepare('SELECT * FROM feds WHERE id = ?').bind(arg).first()
      if (!f) { await say(env, chat, arg ? '🌐 این شناسه‌ی فدراسیون پیدا نشد.' : '🌐 <b>فدراسیون</b>: یک بن، در همه‌ی گروه‌هایت.\n\n۱. در پی‌وی ربات بزن: <code>/newfed اسم دلخواه</code>\n۲. شناسه‌ای که می‌دهد را اینجا بزن: <code>/joinfed شناسه</code>\n۳. از آن به بعد روی پیام هر کس ریپلای کنی <code>/fban</code>، از همه‌ی گروه‌های فدراسیون بن می‌شود.', [[U('🌐 ساختن فدراسیون در پی‌وی', BOT + '?start=newfed', 'primary')]]); return true }
      const fa_ = await d.prepare('SELECT 1 FROM fed_admins WHERE fed = ? AND uid = ?').bind(f.id, u.id).first()
      if (f.owner !== u.id && !fa_) { await say(env, chat, 'فقط صاحب فدراسیون یا ادمین‌هایش می‌توانند گروه اضافه کنند.'); return true }
      await d.prepare('INSERT OR REPLACE INTO fed_chats (chat, fed, title) VALUES (?, ?, ?)').bind(chat, f.id, (m.chat.title || '').slice(0, 60)).run()
      s.pro.fed = f.id; await ghSave(env, chat, s); await say(env, chat, `🌐 این گروه به فدراسیون «${esc(f.name)}» پیوست. بن‌های فدراسیون اینجا هم اجرا می‌شود.`); return true
    }
    case 'leavefed': { const d = await db(env); await d.prepare('DELETE FROM fed_chats WHERE chat = ?').bind(chat).run(); s.pro.fed = ''; await ghSave(env, chat, s); await say(env, chat, '🌐 گروه از فدراسیون بیرون آمد.'); return true }
    case 'fban': case 'unfban': { await fedBan(ctx, m, s, cmd, arg); return true }
    case 'fedadmin': { const d = await db(env), f = p.fed && await d.prepare('SELECT * FROM feds WHERE id = ?').bind(p.fed).first(), t = m.reply_to_message && m.reply_to_message.from; if (!f || f.owner !== u.id || !t) { await say(env, chat, 'صاحب فدراسیون روی پیام کسی ریپلای کند: /fedadmin'); return true } await d.prepare('INSERT OR IGNORE INTO fed_admins (fed, uid) VALUES (?, ?)').bind(f.id, t.id).run(); await say(env, chat, `🌐 ${link(t)} ادمین فدراسیون شد.`); return true }
    case 'giveaway': { await giveawayStart(ctx, m, s, argN); return true }
    case 'schedule': case 'repeat': { await schedAdd(ctx, m, cmd, argN); return true }
    case 'schedules': { await schedList(ctx, chat); return true }
    case 'unschedule': { const d = await db(env); await d.prepare('DELETE FROM sched WHERE id = ? AND chat = ?').bind(+argN || 0, chat).run(); await say(env, chat, '🗑 حذف شد.'); return true }
    case 'exportsettings': { await exportSettings(ctx, m); return true }
    case 'importsettings': { await importSettings(ctx, m); return true }
    case 'copysettings': { await copySettings(ctx, m, argN); return true }
  }
  return false
}

// ---- ranks ----
async function rankCard(ctx, m) {
  const { env } = ctx, chat = m.chat.id, t = (m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot) ? m.reply_to_message.from : m.from
  const d = await db(env), r = d && await d.prepare('SELECT xp, msgs FROM xp WHERE chat = ? AND uid = ?').bind(chat, t.id).first()
  if (!r) { await say(env, chat, `⭐ ${link(t)} هنوز امتیازی ندارد. (سطح‌ها با /pro روشن می‌شود)`); return }
  const pos = await d.prepare('SELECT COUNT(*) n FROM xp WHERE chat = ? AND xp > ?').bind(chat, r.xp).first()
  const l = lvlOf(r.xp), a = 50 * l * l, b = 50 * (l + 1) * (l + 1), f = Math.round(10 * (r.xp - a) / (b - a))
  await say(env, chat, `⭐ <b>کارت ${link(t)}</b>\n\n🏅 سطح <b>${fa(l)}</b> — ${titleOf(l)}\n${'▰'.repeat(f)}${'▱'.repeat(10 - f)} ${fa(r.xp)} / ${fa(b)} امتیاز\n📊 رتبه‌ی ${fa(pos.n + 1)} در گروه · 💬 ${fa(r.msgs)} پیام`)
}
async function topRank(ctx, chat) {
  const d = await db(ctx.env), r = d ? ((await d.prepare('SELECT n, xp FROM xp WHERE chat = ? ORDER BY xp DESC LIMIT 10').bind(chat).all()).results || []) : []
  await say(ctx.env, chat, r.length ? '⭐ <b>فعال‌ترین‌های گروه</b>\n\n' + r.map((x, i) => `${MED[i] || fa(i + 1) + '.'} ${esc(x.n)} — سطح ${fa(lvlOf(x.xp))} ${titleOf(lvlOf(x.xp)).split(' ')[0]} (${fa(x.xp)})`).join('\n') : '⭐ هنوز امتیازی نیست. (ادمین‌ها: «⭐ سطح و رتبه» در /pro)')
}

// ---- birthdays (Jalali) ----
const JM = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
function jToday() { const p = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { timeZone: 'Asia/Tehran', month: 'numeric', day: 'numeric' }).formatToParts(new Date()); return { m: +p.find(x => x.type === 'month').value, d: +p.find(x => x.type === 'day').value } }
async function birthdaySet(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id, u = m.from
  let mo = 0, dd = 0
  const mi = JM.findIndex(x => a.includes(x))
  if (mi >= 0) { mo = mi + 1; dd = +(a.match(/\d{1,2}/) || [0])[0] }
  else { const n = a.match(/(?:\d{2,4}[\/\-.])?(\d{1,2})[\/\-.](\d{1,2})/); if (n) { mo = +n[1]; dd = +n[2] } }
  if (!(mo >= 1 && mo <= 12 && dd >= 1 && dd <= (mo <= 6 ? 31 : 30))) { await say(env, chat, 'مثال: /birthday ۱۲ شهریور یا /birthday 06/12 (ماه/روز شمسی)'); return }
  const d = await db(env)
  await d.prepare('INSERT OR REPLACE INTO bday (chat, uid, n, m, d) VALUES (?, ?, ?, ?, ?)').bind(chat, u.id, nm(u), mo, dd).run()
  await say(env, chat, `🎂 ثبت شد: ${fa(dd)} ${JM[mo - 1]}. آن روز گروه یادش می‌ماند! 🎉`)
}
async function birthdayList(ctx, chat) {
  const d = await db(ctx.env), r = d ? ((await d.prepare('SELECT n, m, d FROM bday WHERE chat = ?').bind(chat).all()).results || []) : []
  if (!r.length) { await say(ctx.env, chat, '🎂 هنوز تولدی ثبت نشده. بنویس: /birthday ۱۲ شهریور'); return }
  const t = jToday(), k = x => ((x.m - t.m) * 31 + (x.d - t.d) + 400) % 400
  await say(ctx.env, chat, '🎂 <b>تولدهای پیش رو</b>\n\n' + r.sort((a, b) => k(a) - k(b)).slice(0, 15).map(x => `• ${esc(x.n)}: ${fa(x.d)} ${JM[x.m - 1]}`).join('\n'))
}

// ---- stats with a chart ----
async function groupStats(ctx, m) {
  const { env } = ctx, chat = m.chat.id, d = env.STATS
  const since = Math.floor(now() / 1000) - 7 * 86400
  const [days, top, hrs, cnt, jl] = await Promise.all([
    d.prepare("SELECT strftime('%Y-%m-%d', at + 12600, 'unixepoch') day, COUNT(*) n FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY day ORDER BY day").bind(+chat, since).all().catch(() => ({})),
    d.prepare('SELECT n, COUNT(*) c FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY uid ORDER BY c DESC LIMIT 5').bind(+chat, since).all().catch(() => ({})),
    d.prepare("SELECT CAST(strftime('%H', at + 12600, 'unixepoch') AS INTEGER) h, COUNT(*) n FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY h ORDER BY n DESC LIMIT 3").bind(+chat, since).all().catch(() => ({})),
    call(env, 'getChatMemberCount', { chat_id: chat }),
    (await db(env)).prepare('SELECT SUM(j) j, SUM(l) l FROM gstat WHERE chat = ? AND day >= ?').bind(chat, new Date(now() - 7 * 86400e3).toISOString().slice(0, 10)).first().catch(() => null),
  ])
  const D = (days.results || []), T = (top.results || []), H = (hrs.results || [])
  const total = D.reduce((a, x) => a + x.n, 0), act = await d.prepare('SELECT COUNT(DISTINCT uid) n FROM gmsg WHERE chat = ? AND at > ? AND bot = 0').bind(+chat, since).first().catch(() => ({ n: 0 }))
  const cap = `📊 <b>آمار ۷ روز گذشته‌ی ${esc(m.chat.title || 'گروه')}</b>\n\n👥 اعضا: ${cnt && cnt.ok ? fa(cnt.result) : '—'}${jl && (jl.j || jl.l) ? `  (➕ ${fa(jl.j || 0)} · ➖ ${fa(jl.l || 0)})` : ''}\n💬 پیام‌ها: ${fa(total)} · 🙋 فعال: ${fa(act.n || 0)} نفر\n⏰ شلوغ‌ترین ساعت‌ها: ${H.map(x => fa(x.h) + ':۰۰').join('، ') || '—'}\n\n🏆 <b>پرحرف‌ترین‌ها</b>\n` + (T.map((x, i) => `${MED[i] || '▫️'} ${esc(x.n)}: ${fa(x.c)}`).join('\n') || '—')
  if (D.length >= 2) {
    const cfg = { type: 'bar', data: { labels: D.map(x => x.day.slice(5)), datasets: [{ label: 'پیام‌ها', data: D.map(x => x.n), backgroundColor: '#3b82f6' }] }, options: { plugins: { legend: { display: false } } } }
    const r = await call(env, 'sendPhoto', { chat_id: chat, photo: 'https://quickchart.io/chart?w=700&h=350&bkg=white&c=' + encodeURIComponent(JSON.stringify(cfg)), caption: cap, parse_mode: 'HTML' })
    if (r && r.ok) return
  }
  await say(env, chat, cap)
}

// ---- federation bans ----
async function fedBan(ctx, m, s, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from, p = P(s), d = await db(env)
  if (!p.fed) { await say(env, chat, 'این گروه در فدراسیونی نیست. (/joinfed)'); return }
  const f = await d.prepare('SELECT * FROM feds WHERE id = ?').bind(p.fed).first()
  const ok = f && (f.owner === u.id || await d.prepare('SELECT 1 FROM fed_admins WHERE fed = ? AND uid = ?').bind(f.id, u.id).first())
  if (!ok) { await say(env, chat, 'فقط صاحب یا ادمین‌های فدراسیون.'); return }
  const r = m.reply_to_message && m.reply_to_message.from, idm = arg.match(/^(\d{5,15})\s*(.*)$/)
  const t = r && !r.is_bot ? r : idm ? { id: +idm[1], first_name: idm[1] } : null
  const reason = (r ? arg : idm ? idm[2] : '').slice(0, 100)
  if (!t) { await say(env, chat, 'روی پیام آن شخص ریپلای کن یا آیدی عددی‌اش را بنویس.'); return }
  const chats = ((await d.prepare('SELECT chat FROM fed_chats WHERE fed = ? LIMIT 60').bind(f.id).all()).results || []).map(x => x.chat)
  if (cmd === 'fban') await d.prepare('INSERT OR REPLACE INTO fed_bans (fed, uid, why, by, t) VALUES (?, ?, ?, ?, ?)').bind(f.id, t.id, reason, u.id, now()).run()
  else await d.prepare('DELETE FROM fed_bans WHERE fed = ? AND uid = ?').bind(f.id, t.id).run()
  let n = 0
  for (const c of chats) { const x = await act(env, c, t.id, cmd === 'fban' ? 'ban' : 'unban'); if (x && x.ok) n++ }
  await say(env, chat, cmd === 'fban' ? `🌐⛔️ ${link(t)} در فدراسیون «${esc(f.name)}» بن شد (${fa(n)} گروه)${reason ? '\nدلیل: ' + esc(reason) : ''}` : `🌐✅ ${link(t)} از بن فدراسیون درآمد (${fa(n)} گروه).`)
}

// ---- giveaways (state in the games table, the draw from the cron or an admin's button) ----
function gwView(g) {
  const left = Math.max(0, g.ends - now()), mins = Math.ceil(left / 60000)
  let t = `🎉 <b>قرعه‌کشی</b>\n\n🎁 جایزه: <b>${esc(g.prize)}</b>\n🏆 تعداد برنده: ${fa(g.w)}\n👥 شرکت‌کننده‌ها: ${fa(g.ppl.length)}` + (g.need ? `\n📢 شرط: عضویت در ${esc(g.need)}` : '')
  if (g.done) { t += `\n\n🎊 <b>برنده‌ها:</b>\n` + (g.win.length ? g.win.map((x, i) => `${MED[i] || '🏅'} <a href="tg://user?id=${x[0]}">${esc(x[1])}</a>`).join('\n') : 'کسی شرکت نکرد.') + `\n\n🔐 قرعه با عدد تصادفی امن از بین ${fa(g.ppl.length)} نفر کشیده شد.`; return { t, rows: [] } }
  t += `\n⏳ ${mins >= 60 ? fa(Math.round(mins / 60)) + ' ساعت' : fa(mins) + ' دقیقه'} مانده`
  return { t, rows: [[B(`🎉 شرکت می‌کنم (${fa(g.ppl.length)})`, `gx:gw:${g.no}:j`, 'success')], [B('🎲 قرعه همین الان (ادمین)', `gx:gw:${g.no}:d`, 'danger')]] }
}
async function giveawayStart(ctx, m, s, a) {
  const { env } = ctx, chat = m.chat.id
  const mm = a.match(/^(\d{1,2})\s+(\d+\s*(?:m|h|d|دقیقه|ساعت|روز)?)\s+([\s\S]+)$/i)
  if (!mm) { await say(env, chat, 'مثال: /giveaway ۲ ۳ساعت یک ماه اشتراک VIP\n(تعداد برنده، مدت، جایزه) · برای شرط عضویت کانال، آیدی کانال را آخر جایزه بنویس: … @channel'); return }
  const w = Math.min(20, Math.max(1, +mm[1])), du = mm[2], n = +du.match(/\d+/)[0], unit = /h|ساعت/.test(du) ? 3600e3 : /d|روز/.test(du) ? 86400e3 : 60e3
  const need = (mm[3].match(/@[\w]{4,}/) || [])[0] || ''
  const g = { k: 'gw', no: rid(6), chat, w, prize: mm[3].replace(need, '').trim().slice(0, 200), need, ends: now() + Math.min(n * unit, 30 * 86400e3), ppl: [], done: false, by: m.from.id }
  const v = gwView(g), r = await say(env, chat, v.t, v.rows)
  g.mid = r && r.result ? r.result.message_id : 0
  await save(env, 'gw' + g.no, g)
  const d = await db(env); await d.prepare('INSERT OR REPLACE INTO gaw (id, chat, ends, done) VALUES (?, ?, ?, 0)').bind(g.no, chat, g.ends).run()
  if (g.mid) await call(env, 'pinChatMessage', { chat_id: chat, message_id: g.mid, disable_notification: true })
}
async function giveawayDraw(env, no) {
  const { s: g, r } = await mutate(env, 'gw' + no, g => {
    if (g.done) return false
    const pool = g.ppl.slice(), win = []
    while (win.length < g.w && pool.length) { const x = new Uint32Array(1); crypto.getRandomValues(x); win.push(pool.splice(x[0] % pool.length, 1)[0]) }
    g.win = win; g.done = true; return 'drawn'
  })
  const d = await db(env); await d.prepare('UPDATE gaw SET done = 1 WHERE id = ?').bind(no).run()
  if (!g || r !== 'drawn') return
  const v = gwView(g)
  await edit(env, g.chat, g.mid, v.t, v.rows)
  await say(env, g.chat, `🎊 قرعه‌کشی «${esc(g.prize)}» تمام شد!\n` + (g.win.length ? 'برنده‌ها: ' + g.win.map(x => `<a href="tg://user?id=${x[0]}">${esc(x[1])}</a>`).join('، ') + ' 🎉' : 'کسی شرکت نکرده بود.'), null, { reply_parameters: { message_id: g.mid, allow_sending_without_reply: true } })
  await call(env, 'unpinChatMessage', { chat_id: g.chat, message_id: g.mid })
}

// ---- vote-mute ----
async function voteStart(ctx, m, s) {
  const { env } = ctx, chat = m.chat.id, t = m.reply_to_message && m.reply_to_message.from
  if (!P(s).vk) { await say(env, chat, '🗳 رأی سکوت در این گروه خاموش است. (ادمین‌ها: /pro)'); return }
  if (!t || t.is_bot || t.id === m.from.id) { await say(env, chat, 'روی پیام کسی که مزاحم است ریپلای کن: /votemute'); return }
  if (await isAdmin(env, chat, t.id)) { await say(env, chat, 'روی ادمین‌ها نمی‌شود 🙂'); return }
  const need = Math.max(3, Math.min(15, +(P(s).vkn || 5)))
  const v = { k: 'vk', no: rid(6), chat, t: { id: t.id, n: nm(t) }, mid0: m.reply_to_message.message_id, yes: [m.from.id], no2: [], need, ends: now() + 10 * 60e3 }
  const r = await say(env, chat, voteText(v), voteRows(v))
  v.mid = r && r.result ? r.result.message_id : 0
  await save(env, 'vk' + v.no, v)
}
const voteText = v => `🗳 <b>رأی‌گیری برای سکوت ${esc(v.t.n)}</b> (یک ساعت)\nبا ${fa(v.need)} رأی موافق اجرا می‌شود؛ ۱۰ دقیقه وقت هست.\n\n👍 ${fa(v.yes.length)}   👎 ${fa(v.no2.length)}` + (v.done ? `\n\n${v.done}` : '')
const voteRows = v => v.done ? [] : [[B(`👍 موافق (${fa(v.yes.length)}/${fa(v.need)})`, `gx:vk:${v.no}:y`, 'danger'), B(`👎 مخالف (${fa(v.no2.length)})`, `gx:vk:${v.no}:n`)]]

// ---- scheduled messages (sent by the cron) ----
async function schedAdd(ctx, m, cmd, a) {
  const { env } = ctx, chat = m.chat.id, d = await db(env)
  const cnt = await d.prepare('SELECT COUNT(*) n FROM sched WHERE chat = ?').bind(chat).first()
  if (cnt.n >= 20) { await say(env, chat, 'حداکثر ۲۰ پیام زمان‌بندی‌شده.'); return }
  let kind, hm = '', every = 0, next, text
  if (cmd === 'schedule') {
    const mm = a.match(/^(\d{1,2}):(\d{2})\s*([\s\S]*)$/)
    if (!mm || +mm[1] > 23 || +mm[2] > 59) { await say(env, chat, 'مثال: /schedule 09:00 صبح بخیر! (هر روز، ساعت تهران) — یا روی یک پیام/عکس ریپلای کن'); return }
    kind = 'd'; hm = mm[1].padStart(2, '0') + ':' + mm[2]; text = mm[3]
    const t = new Date(now() + 3.5 * 3600e3); t.setUTCHours(+mm[1], +mm[2], 0, 0); next = t.getTime() - 3.5 * 3600e3; if (next <= now()) next += 86400e3
  } else {
    const mm = a.match(/^(\d+)\s*(m|h|دقیقه|ساعت)?\s*([\s\S]*)$/i)
    const mins = mm ? +mm[1] * (/h|ساعت/.test(mm[2] || 'h') ? 60 : 1) : 0
    if (!mm || mins < 30 || mins > 7 * 1440) { await say(env, chat, 'مثال: /repeat 6h قوانین را بخوانید! (هر ۶ ساعت؛ حداقل ۳۰ دقیقه) — یا روی یک پیام ریپلای کن'); return }
    kind = 'r'; every = mins; text = mm[3]; next = now() + mins * 60e3
  }
  const body = storedFrom(m, text.trim())
  if (!body) { await say(env, chat, 'متن پیام را بنویس یا روی پیامی ریپلای کن.'); return }
  const r = await d.prepare('INSERT INTO sched (chat, kind, hm, every, next, body, by) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id').bind(chat, kind, hm, every, next, JSON.stringify(body), m.from.id).first()
  await say(env, chat, `⏰ ثبت شد (#${r.id}): ${kind === 'd' ? 'هر روز ساعت ' + hm : 'هر ' + (every >= 60 ? fa(every / 60) + ' ساعت' : fa(every) + ' دقیقه')}.\nفهرست: /schedules · حذف: /unschedule ${r.id}`)
}
async function schedList(ctx, chat) {
  const d = await db(ctx.env), r = (await d.prepare('SELECT * FROM sched WHERE chat = ?').bind(chat).all()).results || []
  await say(ctx.env, chat, r.length ? '⏰ <b>پیام‌های زمان‌بندی‌شده</b>\n\n' + r.map(x => { const b = JSON.parse(x.body); return `#${x.id} — ${x.kind === 'd' ? 'هر روز ' + x.hm : 'هر ' + (x.every >= 60 ? fa(x.every / 60) + ' ساعت' : fa(x.every) + ' دقیقه')}: ${esc(String(b.t || b.c || '[' + b.k + ']').slice(0, 60))}` }).join('\n') + '\n\nحذف: /unschedule شماره' : '⏰ چیزی زمان‌بندی نشده. /schedule 09:00 متن یا /repeat 6h متن')
}

// ---- settings: export, import, copy ----
async function bundle(env, chat) { const s = await ghGet(env, chat); return { v: 1, gh: s, notes: await notesGet(env, chat), bad: JSON.parse(await env.CODES.get('ghb:' + chat) || '[]') } }
async function applyBundle(env, chat, b) {
  if (!b || b.v !== 1 || !b.gh) return false
  const g = Object.assign({}, b.gh); g.log = 0; if (g.pro) { g.pro = Object.assign({}, g.pro); delete g.pro.fed }
  await ghSave(env, chat, g)
  if (b.notes) await env.CODES.put('ghn:' + chat, JSON.stringify(b.notes))
  if (b.bad) await env.CODES.put('ghb:' + chat, JSON.stringify(b.bad.slice(0, 3000)))
  return true
}
async function exportSettings(ctx, m) {
  const { env } = ctx, chat = m.chat.id, b = await bundle(env, chat)
  const fd = new FormData()
  fd.append('chat_id', String(m.from.id)); fd.append('caption', `💾 پشتیبان تنظیمات «${String(m.chat.title || '').slice(0, 50)}»\nبرای برگرداندن یا کپی در گروه دیگر: روی این فایل در آن گروه ریپلای کن /importsettings`)
  fd.append('document', new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }), `v2fall-group-${String(chat).replace('-', '')}.json`)
  const r = await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendDocument`, { method: 'POST', body: fd })).json().catch(() => ({}))
  await tmp(ctx, chat, r && r.ok ? '💾 فایل پشتیبان در پی‌وی‌ات فرستاده شد.' : 'اول یک بار ربات را در پی‌وی استارت کن.', 15000)
}
async function importSettings(ctx, m) {
  const { env } = ctx, chat = m.chat.id, doc = m.document || (m.reply_to_message && m.reply_to_message.document)
  if (!doc || !/json/i.test(doc.mime_type || doc.file_name || '')) { await say(env, chat, 'روی فایل پشتیبان (json) ریپلای کن: /importsettings'); return }
  const f = await call(env, 'getFile', { file_id: doc.file_id })
  let b = null
  try { b = await (await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`)).json() } catch (e) {}
  await say(env, chat, await applyBundle(env, chat, b) ? '💾 تنظیمات، یادداشت‌ها و کلمه‌های فیلتر برگردانده شد. (/panel)' : 'این فایل پشتیبان V2Fall نیست.')
}
async function copySettings(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id, from = +(a.match(/-?\d{6,}/) || [0])[0]
  if (!from) { await say(env, chat, 'مثال: /copysettings -1001234567890 (آیدی گروه مبدأ؛ در آن گروه /id بزن). باید در هر دو گروه ادمین باشی.'); return }
  if (!(await isAdmin(env, from, m.from.id))) { await say(env, chat, 'در گروه مبدأ ادمین نیستی (یا ربات آنجا نیست).'); return }
  await applyBundle(env, chat, await bundle(env, from))
  await say(env, chat, '📋 تنظیمات از آن گروه کپی شد. (/panel)')
}

// ---- managing groups from private ----
async function myGroups(ctx, uid, chat) {
  const { env } = ctx
  let l = []
  try { l = JSON.parse(await env.CODES.get('adg:' + uid) || '[]') } catch (e) {}
  const ok = []
  for (const [c, t] of l.slice(0, 15)) if (await isAdmin(env, c, uid)) ok.push([c, t])
  if (!ok.length) { await say(env, chat, '🗂 گروهی پیدا نکردم. در هر گروهی که ادمینی یک بار /panel یا /pro بزن تا اینجا بیاید.\n➕ افزودن ربات به گروه:', [[U('➕ افزودن به گروه', BOT + '?startgroup=true', 'primary')]]); return }
  await say(env, chat, '🗂 <b>گروه‌هایت</b> — کدام را مدیریت کنیم؟', ok.map(([c, t]) => [B('👥 ' + (t || c).slice(0, 40), 'gx:mg:' + c)]))
}

// ================= buttons =================
export async function proCb(ctx, c) {
  const d = c.data || ''
  if (!d.startsWith('gx:')) return false
  const { env } = ctx, p = d.split(':'), uid = c.from.id, chat = c.message.chat.id
  if (p[1] === 'fj') { // «I joined»
    if (+p[2] !== uid) { await ans(env, c, 'این دکمه مال خودش است 🙂', true); return true }
    const s = await ghGet(env, chat)
    try { await caches.default.delete(new Request(`https://mem.v2fall.internal/fj/${encodeURIComponent(P(s).fj)}/${uid}`)) } catch (e) {}
    if (await memberOf(env, P(s).fj, uid)) { await ans(env, c, '✅ ممنون! حالا می‌توانی پیام بدهی.'); await call(env, 'deleteMessage', { chat_id: chat, message_id: c.message.message_id }) } else await ans(env, c, 'هنوز عضو کانال نشده‌ای.', true)
    return true
  }
  if (p[1] === 'gw') {
    const no = p[2]
    if (p[3] === 'd') {
      const g0 = await load(env, 'gw' + no)
      if (!g0 || !(await isAdmin(env, g0.chat, uid))) { await ans(env, c, 'فقط ادمین‌ها.', true); return true }
      await ans(env, c, '🎲'); await giveawayDraw(env, no); return true
    }
    const g0 = await load(env, 'gw' + no)
    if (!g0 || g0.done) { await ans(env, c, 'این قرعه‌کشی تمام شده.', true); return true }
    if (g0.ppl.some(x => x[0] === uid)) { await ans(env, c, 'ثبت‌نام کرده‌ای 🍀', true); return true }
    if (g0.need && !(await memberOf(env, g0.need, uid))) { await ans(env, c, `اول عضو ${g0.need} شو، بعد دوباره بزن.`, true); return true }
    const { s: g } = await mutate(env, 'gw' + no, g => { if (g.done || g.ppl.some(x => x[0] === uid)) return false; g.ppl.push([uid, nm(c.from)]); return 'j' })
    await ans(env, c, '🎉 ثبت شدی! موفق باشی 🍀')
    if (g && (g.ppl.length < 50 || g.ppl.length % 10 === 0)) { const v = gwView(g); await edit(env, g.chat, g.mid, v.t, v.rows) }
    return true
  }
  if (p[1] === 'vk') {
    let msg = '', fired = null
    const { s: v, r } = await mutate(env, 'vk' + p[2], v => {
      if (v.done) { msg = 'تمام شده.'; return false }
      if (now() > v.ends) { v.done = '⌛️ وقت تمام شد؛ اجرا نشد.'; return 'end' }
      if (uid === v.t.id) { msg = 'به خودت نمی‌توانی رأی بدهی 😅'; return false }
      if (v.yes.includes(uid) || v.no2.includes(uid)) { msg = 'رأی داده‌ای.'; return false }
      ;(p[3] === 'y' ? v.yes : v.no2).push(uid)
      if (v.yes.length - v.no2.length >= v.need) { v.done = `🔇 ${v.t.n} یک ساعت سکوت شد.`; fired = v.t } else if (v.no2.length >= v.need) v.done = '🙅 رأی مخالف بیشتر بود.'
      return 'vote'
    })
    if (!v) { await ans(env, c, 'تمام شده.'); return true }
    if (r === false) { await ans(env, c, msg, true); return true }
    await ans(env, c, '🗳')
    if (fired) { await act(env, v.chat, fired.id, 'mute', 3600); await call(env, 'deleteMessage', { chat_id: v.chat, message_id: v.mid0 }) }
    await edit(env, v.chat, v.mid, voteText(v), voteRows(v))
    return true
  }
  if (p[1] === 'jr') { await jrCaptchaCb(ctx, c, p); return true }
  if (p[1] === 'ja') { // an admin's decision on a join request
    const g = +p[2], who = +p[3]
    if (!(await isAdmin(env, g, uid))) { await ans(env, c, 'فقط ادمین‌های آن گروه.', true); return true }
    const r = await call(env, p[4] === 'y' ? 'approveChatJoinRequest' : 'declineChatJoinRequest', { chat_id: g, user_id: who })
    await ans(env, c, r && r.ok ? (p[4] === 'y' ? '✅ پذیرفته شد' : '❌ رد شد') : 'این درخواست دیگر نیست.')
    await edit(env, chat, c.message.message_id, esc(c.message.text || '') + `\n\n${p[4] === 'y' ? '✅ پذیرفته شد' : '❌ رد شد'} — ${esc(nm(c.from))}`)
    if (r && r.ok) await say(env, who, p[4] === 'y' ? '✅ درخواست عضویتت پذیرفته شد. خوش آمدی!' : 'درخواست عضویتت این بار پذیرفته نشد.')
    return true
  }
  if (p[1] === 'an') { // anonymous message: admins approve
    const k = p[2], q = JSON.parse(await env.CODES.get('anq:' + k) || 'null')
    if (!q) { await ans(env, c, 'این پیام دیگر نیست.', true); return true }
    if (!(await isAdmin(env, q.chat, uid))) { await ans(env, c, 'فقط ادمین‌های آن گروه.', true); return true }
    await env.CODES.delete('anq:' + k)
    if (p[3] === 'y') await say(env, q.chat, '📮 <b>پیام ناشناس</b>\n\n' + esc(q.text))
    await ans(env, c, p[3] === 'y' ? '✅ در گروه منتشر شد' : '🗑 رد شد')
    await edit(env, chat, c.message.message_id, esc(c.message.text || '') + `\n\n${p[3] === 'y' ? '✅ منتشر شد' : '🗑 رد شد'} — ${esc(nm(c.from))}`)
    return true
  }
  if (p[1] === 'rp') { // a report: action from the admin's private chat
    const g = +p[2], who = +p[3], mid = +p[4], a = p[5]
    if (!(await isAdmin(env, g, uid))) { await ans(env, c, 'فقط ادمین‌های آن گروه.', true); return true }
    let r = { ok: true }
    if (a === 'ban' || a === 'mute') r = await act(env, g, who, a, a === 'mute' ? 86400 : 0)
    if (a !== 'ok' && mid) await call(env, 'deleteMessage', { chat_id: g, message_id: mid })
    await ans(env, c, why(r) || '✅')
    await edit(env, chat, c.message.message_id, esc(c.message.text || '') + `\n\n${{ ban: '⛔️ بن شد', mute: '🔇 یک روز سکوت', del: '🗑 پیام پاک شد', ok: '👌 بررسی شد، کاری لازم نبود' }[a]} — ${esc(nm(c.from))}`)
    return true
  }
  if (p[1] === 'mg' || p[1] === 'mp' || p[1] === 'mq') { // a group managed from private
    const g = +p[2]
    if (!(await isAdmin(env, g, uid))) { await ans(env, c, 'در آن گروه ادمین نیستی.', true); return true }
    const s = await ghGet(env, g)
    if (p[1] === 'mq' && p[3]) { // a pro switch
      if (PRO[p[3]]) { s.pro[p[3]] = p[3] === 'lvlmsg' ? s.pro.lvlmsg === false : !s.pro[p[3]]; await ghSave(env, g, s) }
    }
    await ans(env, c)
    if (p[1] === 'mg') { const v = panel(s, 'gq:' + g + ':'); await edit(env, chat, c.message.message_id, v.text, v.rows.concat([[B('⚙️ امکانات حرفه‌ای', 'gx:mp:' + g, 'primary')]])) }
    else { const v = proView(s, 'gx:mq:' + g + ':'); v.rows[v.rows.length - 1] = [B('🛡 پنل مدیریت', 'gx:mg:' + g, 'primary')]; await edit(env, chat, c.message.message_id, v.text, v.rows) }
    return true
  }
  if (p[1] === 'p') { // a pro switch in the group
    if (!(await isAdmin(env, chat, uid))) { await ans(env, c, 'فقط ادمین‌ها.', true); return true }
    const s = await ghGet(env, chat), k = p[2]
    if (!PRO[k]) { await ans(env, c); return true }
    s.pro[k] = k === 'lvlmsg' ? s.pro.lvlmsg === false : !s.pro[k]
    await ghSave(env, chat, s); await ans(env, c, '✅')
    const v = proView(s); await edit(env, chat, c.message.message_id, v.text, v.rows)
    return true
  }
  { await ans(env, c); return true }
}

// ================= join requests =================
export async function joinRequest(ctx, r) {
  const { env } = ctx, chat = r.chat.id, u = r.from, s = await ghGet(env, chat), p = P(s)
  if (p.fed && await fedBanned(env, p.fed, u.id)) { await call(env, 'declineChatJoinRequest', { chat_id: chat, user_id: u.id }); return }
  if (s.guard.cas) { try { const j = await (await fetch('https://api.cas.chat/check?user_id=' + u.id)).json(); if (j && j.ok) { await call(env, 'declineChatJoinRequest', { chat_id: chat, user_id: u.id }); return } } catch (e) {} }
  if (!p.jr) return
  const dm = r.user_chat_id || u.id
  if (p.jr === 'cap') {
    const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8), ok = a + b
    const opts = [ok, ok + 2, ok - 1, ok + 1].sort(() => Math.random() - 0.5)
    await say(env, dm, `👋 سلام ${esc(nm(u))}! برای عضویت در «${esc(r.chat.title || 'گروه')}» این را جواب بده:\n<b>${fa(a)} + ${fa(b)} = ؟</b>`, [opts.map(x => B(fa(x), `gx:jr:${chat}:${x === ok ? 1 : 0}`, 'primary'))])
    return
  }
  const qs = p.jq && p.jq.length ? p.jq : ['از کجا با این گروه آشنا شدی؟']
  await env.CODES.put('jrq:' + u.id, JSON.stringify({ chat, title: r.chat.title || '', qs, a: [] }), { expirationTtl: 86400 })
  await say(env, dm, `👋 سلام ${esc(nm(u))}! برای عضویت در «${esc(r.chat.title || 'گروه')}» به ${fa(qs.length)} سؤال جواب بده:\n\n<b>۱. ${esc(qs[0])}</b>`)
}
async function jrCaptchaCb(ctx, c, p) {
  const { env } = ctx, g = +p[2]
  if (p[3] !== '1') { await ans(env, c, '❌ نه! دوباره فکر کن.', true); return }
  const r = await call(env, 'approveChatJoinRequest', { chat_id: g, user_id: c.from.id })
  await ans(env, c, r && r.ok ? '✅ پذیرفته شدی!' : 'این درخواست دیگر نیست.')
  await edit(env, c.message.chat.id, c.message.message_id, r && r.ok ? '✅ خوش آمدی! حالا عضو گروهی.' : 'این درخواست دیگر فعال نیست.')
}

// ================= private messages: join answers and anonymous messages =================
export async function proPrivate(ctx, m) {
  const { env } = ctx, uid = m.from && m.from.id, text = String(m.text || '')
  if (!uid) return false
  const st = /^\/start\s+anon(m?\d+)/.exec(text)
  if (st) {
    const chat = +st[1].replace('m', '-'), s = await ghGet(env, chat)
    if (!P(s).anon) { await say(env, uid, 'صندوق ناشناس این گروه خاموش است.'); return true }
    await env.CODES.put('anw:' + uid, String(chat), { expirationTtl: 3600 })
    await say(env, uid, '📮 پیام ناشناست را بنویس (فقط متن). اسمت به کسی نشان داده نمی‌شود؛ بعد از تأیید ادمین‌ها در گروه منتشر می‌شود.')
    return true
  }
  if (!text || text.startsWith('/')) return false
  const jq = await env.CODES.get('jrq:' + uid)
  if (jq) {
    const q = JSON.parse(jq); q.a.push(text.slice(0, 400))
    if (q.a.length < q.qs.length) { await env.CODES.put('jrq:' + uid, JSON.stringify(q), { expirationTtl: 86400 }); await say(env, uid, `<b>${fa(q.a.length + 1)}. ${esc(q.qs[q.a.length])}</b>`); return true }
    await env.CODES.delete('jrq:' + uid)
    const ids = (await groupAdmins(env, q.chat)).slice(0, 15)
    const body = `🛂 درخواست عضویت در «${esc(q.title)}»\n👤 ${link(m.from)} (<code>${uid}</code>)${m.from.username ? ' @' + esc(m.from.username) : ''}\n\n` + q.qs.map((x, i) => `❓ ${esc(x)}\n💬 ${esc(q.a[i])}`).join('\n\n')
    for (const id of ids) await say(env, id, body, [[B('✅ پذیرش', `gx:ja:${q.chat}:${uid}:y`, 'success'), B('❌ رد', `gx:ja:${q.chat}:${uid}:n`, 'danger')]])
    await say(env, uid, '✅ جواب‌هایت برای ادمین‌ها رفت؛ به‌زودی بررسی می‌شود.')
    return true
  }
  const aw = await env.CODES.get('anw:' + uid)
  if (aw) {
    await env.CODES.delete('anw:' + uid)
    const chat = +aw, k = rid(10)
    await env.CODES.put('anq:' + k, JSON.stringify({ chat, text: text.slice(0, 2000) }), { expirationTtl: 3 * 86400 })
    const ids = (await groupAdmins(env, chat)).slice(0, 15)
    let n = 0
    for (const id of ids) { const r = await say(env, id, `📮 پیام ناشناس تازه برای گروه:\n\n${esc(text.slice(0, 2000))}`, [[B('✅ انتشار', `gx:an:${k}:y`, 'success'), B('🗑 رد', `gx:an:${k}:n`, 'danger')]]); if (r && r.ok) n++ }
    await say(env, uid, n ? '📮 فرستاده شد؛ بعد از تأیید ادمین‌ها بی‌نام در گروه می‌آید.' : 'ادمین‌های گروه هنوز ربات را استارت نکرده‌اند؛ فعلاً نشد.')
    return true
  }
  return false
}

// ================= the cron (every 5 minutes): schedules, giveaways, birthdays =================
export { db as proDb }
export async function proCron(ctx) {
  const { env } = ctx, d = await db(env)
  if (!d) return
  const t = now()
  const due = (await d.prepare('SELECT * FROM sched WHERE next <= ? LIMIT 40').bind(t).all()).results || []
  for (const x of due) {
    if (x.kind === 'o') await d.prepare('DELETE FROM sched WHERE id = ?').bind(x.id).run() // once (voice chat reminders)
    else {
      const next = x.kind === 'd' ? x.next + Math.ceil((t - x.next + 1) / 86400e3) * 86400e3 : t + x.every * 60e3
      await d.prepare('UPDATE sched SET next = ? WHERE id = ?').bind(next, x.id).run()
    }
    const b = JSON.parse(x.body)
    const r = b.k === 'html' ? await say(env, x.chat, b.t) : b.k === 'perm' ? await call(env, 'setChatPermissions', { chat_id: x.chat, permissions: Object.keys(b.p || {}).length ? b.p : { can_send_messages: true, can_send_audios: true, can_send_documents: true, can_send_photos: true, can_send_videos: true, can_send_video_notes: true, can_send_voice_notes: true, can_send_polls: true, can_send_other_messages: true, can_add_web_page_previews: true }, use_independent_chat_permissions: true }).then(async r => { if (r && r.ok) await say(env, x.chat, '🔓 گروه دوباره باز شد.'); return r }) : await sendStored(env, x.chat, b)
    if (r && !r.ok && /chat not found|kicked|blocked|not a member/i.test(r.description || '')) await d.prepare('DELETE FROM sched WHERE id = ?').bind(x.id).run()
  }
  const gws = (await d.prepare('SELECT id FROM gaw WHERE done = 0 AND ends <= ? LIMIT 20').bind(t).all()).results || []
  for (const g of gws) await giveawayDraw(env, g.id)
  if (thour() >= 9 && thour() < 22) {
    const day = tday()
    if (await env.CODES.get('bdrun:' + day)) return
    await env.CODES.put('bdrun:' + day, '1', { expirationTtl: 2 * 86400 })
    const j = jToday()
    const l = (await d.prepare('SELECT chat, uid, n FROM bday WHERE m = ? AND d = ?').bind(j.m, j.d).all()).results || []
    const by = {}
    for (const x of l) (by[x.chat] = by[x.chat] || []).push(x)
    for (const [chat, ps] of Object.entries(by)) {
      const s = await ghGet(env, +chat)
      if (!P(s).bday) continue
      await say(env, +chat, `🎂🎉 <b>تولدت مبارک</b> ${ps.map(x => `<a href="tg://user?id=${x.uid}">${esc(x.n)}</a>`).join(' و ')}!\nامیدوارم سالی پر از خبرهای خوب داشته باشی 🎈🎁`)
    }
  }
}
