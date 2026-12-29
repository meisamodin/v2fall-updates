// Group management for @v2fallbot (in the spirit of GroupHelp). Everything is off until a group admin turns it on.
//  - admins: ban/kick/mute/warn by reply (also in Persian: «بن»، «اخراج»، «سکوت»، «آزاد»، «اخطار»), pin, delete, purge
//  - rules, a custom welcome with {name} {group} {count}, a captcha for new members (kicked if not solved in time)
//  - locks (links, forwards, photos/videos, stickers, GIFs, voice, files, bots), anti-flood, night mode, clean join/leave
//  - filters (a word → an answer), notes (#name), @admin reports, /id /info /admins
// Settings per group in KV gh:<chat>; notes in ghn:<chat>; warnings in ghw:<chat>:<uid>.
import { enPanel } from './gi18n.js'
import { isAdmin, groupAdmins } from './groupbot.js'
import { later } from './games.js'
import { checkLink, SCAM, urlsOf } from './glink.js'
import { punRec, punDM, lastReason, MOD_OK, MOD_HELP } from './gmod.js'
import { footToggle, pollToggle } from './gfoot.js'
import { wxgToggle } from './gwxg.js'
import { sportsToggle } from './gsports.js'
import { wrapToggle } from './gwrap.js'
import { n10Toggle } from './gnext10.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.username)) || 'کاربر').slice(0, 30)
export const link = u => `<a href="tg://user?id=${u.id}">${esc(nm(u))}</a>`
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const now = () => Date.now()
const ANON = 1087968824 // GroupAnonymousBot: an admin writing as the group

async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
async function sayTmp(ctx, chat, text, ms = 60000, extra) { // a notice that cleans itself up
  const r = await say(ctx.env, chat, text, null, extra)
  if (r && r.ok && ctx.waitUntil) ctx.waitUntil(new Promise(res => setTimeout(res, Math.min(ms, 25000))).then(() => call(ctx.env, 'deleteMessage', { chat_id: chat, message_id: r.result.message_id })))
  return r
}

// ---- settings ----
const DEF = { locks: {}, flood: { on: false, n: 6, s: 8, act: 'mute' }, warn: { max: 3, act: 'mute' }, cap: { on: false, min: 3 }, welcome: { on: false, text: '' }, bye: '', night: { on: false, from: 0, to: 7 }, clean: false, rules: '', filters: {}, bad: { on: false, def: true, act: 'warn', n: 0 }, guard: { cas: false, newbie: false, raid: false }, ok: [], log: 0, pro: {} }
export async function ghGet(env, chat) {
  let s = {}
  try { s = JSON.parse(await env.CODES.get('gh:' + chat, { cacheTtl: 60 }) || '{}') } catch (e) {}
  return Object.assign({}, DEF, s, { locks: Object.assign({}, s.locks), flood: Object.assign({}, DEF.flood, s.flood), warn: Object.assign({}, DEF.warn, s.warn), cap: Object.assign({}, DEF.cap, s.cap), welcome: Object.assign({}, DEF.welcome, s.welcome), night: Object.assign({}, DEF.night, s.night), filters: Object.assign({}, s.filters), bad: Object.assign({}, DEF.bad, s.bad), guard: Object.assign({}, DEF.guard, s.guard), ok: (s.ok || []).slice(0, 300), pro: Object.assign({}, s.pro) })
}
export const ghSave = (env, chat, s) => env.CODES.put('gh:' + chat, JSON.stringify(s))
const anyOn = s => (s.tro || []).length > 0 || Object.values(s.locks).some(Boolean) || s.flood.on || s.night.on || Object.keys(s.filters).length || s.bad.on || s.guard.newbie || s.guard.scam

const LOCKS = { link: '🔗 لینک', fwd: '↪️ فوروارد', mention: '📣 آیدی و منشن کانال', media: '🖼 عکس و فیلم', sticker: '🎭 استیکر', gif: '🎞 گیف', voice: '🎤 ویس', doc: '📄 فایل', finglish: '🔤 فینگلیش', foreign: '🈲 خط‌های خارجی (چینی، روسی…)', other: '📊 نظرسنجی، مخاطب، مکان', bots: '🤖 افزودن ربات', channel: '📢 پیام به اسم کانال', story: '📖 استوری' }
// /linkallow: when links are locked, these sites still go through (every link in the message must be one of them)
function linkOk(s, t, m) {
  const ok = s.linkok || []
  if (!ok.length) return false
  const urls = (t.match(/(https?:\/\/[^\s]+|www\.[^\s]+|t\.me\/[^\s]+)/gi) || []).concat((m.entities || m.caption_entities || []).filter(e => e.type === 'text_link').map(e => e.url))
  if (!urls.length) return false
  return urls.every(u => { const h = String(u).replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase(); return ok.some(d => h === d || h.endsWith('.' + d)) })
}
function lockHit(s, m) {
  const L = s.locks, t = String(m.text || m.caption || '')
  if (L.channel && m.sender_chat && m.sender_chat.type === 'channel' && !m.is_automatic_forward && m.sender_chat.id !== m.chat.id) return 'channel' // someone writing as their channel (not the linked channel's posts)
  if (L.story && m.story) return 'story'
  if (L.fwd && (m.forward_origin || m.forward_from || m.forward_from_chat)) return 'fwd'
  if (L.link && !linkOk(s, t, m) && (/(https?:\/\/|www\.|t\.me\/|telegram\.me\/)/i.test(t) || (m.entities || m.caption_entities || []).some(e => e.type === 'url' || e.type === 'text_link'))) return 'link'
  if (L.media && (m.photo || m.video)) return 'media'
  if (L.sticker && m.sticker) return 'sticker'
  if (L.gif && m.animation) return 'gif'
  if (L.voice && (m.voice || m.video_note || m.audio)) return 'voice'
  if (L.doc && m.document && !m.animation) return 'doc'
  if (L.mention && (/(^|\s)@[a-z][\w]{3,}/i.test(t) || (m.entities || m.caption_entities || []).some(e => e.type === 'mention'))) return 'mention'
  if (L.foreign && (t.match(/[\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0E00-\u0E7F\u0900-\u097F\u0590-\u05FF]/g) || []).length >= 4) return 'foreign'
  if (L.other && (m.poll || m.contact || m.location || m.venue || m.dice || m.game)) return 'other'
  if (L.finglish && t.length >= 8) { const lat = (t.match(/[a-z]/gi) || []).length, fa = (t.match(/[\u0600-\u06FF]/g) || []).length; if (lat > 6 && lat > fa * 3 && !/https?:|@/.test(t)) return 'finglish' }
  return ''
}

// ---- moderation helpers ----
const NO_PERMS = { can_send_messages: false, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false, can_add_web_page_previews: false }
const ALL_PERMS = Object.fromEntries(Object.keys(NO_PERMS).map(k => [k, true]))
function parseDur(a) {
  a = String(a || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  const m = a.match(/(\d+)\s*(m|min|دقیقه|د|h|ساعت|س|d|روز|ر|w|هفته)?/i)
  if (!m) return 0
  const n = +m[1], u = (m[2] || 'm').toLowerCase()
  const sec = /^(h|ساعت|س)$/.test(u) ? 3600 : /^(d|روز|ر)$/.test(u) ? 86400 : /^(w|هفته)$/.test(u) ? 604800 : 60
  return Math.min(n * sec, 366 * 86400)
}
const durFa = s => s >= 86400 ? fa(Math.round(s / 86400)) + ' روز' : s >= 3600 ? fa(Math.round(s / 3600)) + ' ساعت' : fa(Math.round(s / 60)) + ' دقیقه'
export async function act(env, chat, uid, what, secs) {
  const until = secs ? Math.floor(now() / 1000) + Math.max(60, secs) : 0
  if (what === 'ban') return call(env, 'banChatMember', { chat_id: chat, user_id: uid, until_date: until, revoke_messages: false })
  if (what === 'kick') { const r = await call(env, 'banChatMember', { chat_id: chat, user_id: uid, until_date: Math.floor(now() / 1000) + 60 }); await call(env, 'unbanChatMember', { chat_id: chat, user_id: uid, only_if_banned: true }); return r }
  if (what === 'mute') return call(env, 'restrictChatMember', { chat_id: chat, user_id: uid, permissions: NO_PERMS, until_date: until, use_independent_chat_permissions: true })
  if (what === 'unmute') return call(env, 'restrictChatMember', { chat_id: chat, user_id: uid, permissions: ALL_PERMS, use_independent_chat_permissions: true })
  if (what === 'unban') return call(env, 'unbanChatMember', { chat_id: chat, user_id: uid, only_if_banned: true })
}
export const ACT_FA = { ban: '⛔️ بن شد', kick: '👢 اخراج شد', mute: '🔇 سکوت شد', unmute: '🔊 آزاد شد', unban: '✅ از بن درآمد' }
export const why = r => r && r.ok ? '' : (r && /not enough rights|need administrator|CHAT_ADMIN_REQUIRED/i.test(r.description || '') ? 'ربات ادمین نیست یا این دسترسی را ندارد.' : r && /administrator|creator|owner/i.test(r.description || '') ? 'روی ادمین‌ها نمی‌شود.' : 'نشد' + (r && r.description ? ': ' + r.description : '.'))
async function warnAdd(env, chat, uid, d) {
  const k = `ghw:${chat}:${uid}`, n = Math.max(0, (+(await env.CODES.get(k)) || 0) + d)
  if (n) await env.CODES.put(k, String(n), { expirationTtl: 30 * 86400 }); else await env.CODES.delete(k)
  return n
}
export async function warn(ctx, chat, u, s, reason, by) {
  const { env } = ctx, n = await warnAdd(env, chat, u.id, 1)
  if (n >= s.warn.max) {
    await env.CODES.delete(`ghw:${chat}:${u.id}`)
    const r = await act(env, chat, u.id, s.warn.act, s.warn.act === 'mute' ? 86400 : 0)
    return say(env, chat, `⚠️ ${link(u)} به ${fa(s.warn.max)} اخطار رسید و ${ACT_FA[s.warn.act]}${s.warn.act === 'mute' ? ' (یک روز)' : ''}.` + (reason ? `\nدلیل آخر: ${esc(reason)}` : '') + (why(r) ? `\n❗️ ${why(r)}` : ''))
  }
  return say(env, chat, `⚠️ ${link(u)} اخطار گرفت (${fa(n)} از ${fa(s.warn.max)})` + (reason ? `\nدلیل: ${esc(reason)}` : '') + (by ? `\nاز طرف: ${esc(by)}` : ''), [[B('↩️ برداشتن اخطار', `gh:uw:${u.id}`)]])
}

// ---- bad words: a built-in list (can be turned off) plus each group's own words or file ----
const BAD_DEF = ['کیر', 'کیری', 'کیرم', 'کون', 'کونی', 'کص', 'کسکش', 'کصکش', 'کسخل', 'کصخل', 'کسشر', 'کصشر', 'کسننه', 'کصننه', 'جنده', 'جندە', 'مادرجنده', 'ننه جنده', 'خارکسده', 'خارکصده', 'حرومزاده', 'حرامزاده', 'جاکش', 'دیوث', 'قرمساق', 'پدرسگ', 'پدر سگ', 'تخم سگ', 'لاشی', 'پفیوز', 'گاییدم', 'بگا', 'سیکتیر', 'کیرخر', 'کونده', 'کونکش', 'fuck', 'fucking', 'motherfucker', 'bitch', 'pussy', 'dick', 'kir', 'kos', 'koskesh', 'kiri', 'jende', 'kooni', 'madarjende']
const normT = t => String(t || '').toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ؤ]/g, 'و').replace(/[\u064B-\u065F\u0670\u0640\u200d]/g, '').replace(/\u200c/g, '').replace(/(\p{L})\1{2,}/gu, '$1$1')
async function badList(env, chat, s) {
  let own = []
  try { own = JSON.parse(await env.CODES.get('ghb:' + chat, { cacheTtl: 120 }) || '[]') } catch (e) {}
  return (s.bad.def ? BAD_DEF : []).concat(own).map(normT).filter(Boolean)
}
function badHit(text, list) {
  // letters written apart («ج.ن.د.ه»، «k o s») are joined back into one word
  const n0 = normT(text).replace(/(?:^|(?<=\s))((?:\p{L}[\s.*_\-\/|+]+){2,}\p{L})(?=\s|$)/gu, x => x.replace(/[^\p{L}]+/gu, ''))
  const t = ' ' + n0.replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ', glued = normT(text).replace(/[^\p{L}]+/gu, '')
  for (const w of list) {
    const ww = w.replace(/\s+/g, ' ')
    if (ww.length <= 3) { if (t.includes(' ' + ww + ' ')) return w } // short words only as a whole word («کس» is not «کسی»)
    else if (t.includes(' ' + ww) || (ww.length >= 5 && glued.includes(ww.replace(/ /g, '')))) return w // longer ones also with a suffix or with dots and spaces inside
  }
  return ''
}
// ---- newcomers who post ads in their first minutes, known spammers (CAS), mass joins ----
const SPAM_NAME = /(https?:|t\.me|telegram\.me|www\.|\.com\b|@[a-z]\w{4,}|vpn ?(free|رایگان)|فیلترشکن رایگان|کانفیگ رایگان|crypto|airdrop|ایردراپ|سیگنال رایگان|درآمد دلاری)/i
async function joinedAt(chat, uid, set) {
  const k = new Request(`https://mem.v2fall.internal/jn/${chat}/${uid}`)
  if (set) { try { await caches.default.put(k, new Response(String(now()), { headers: { 'Cache-Control': 'max-age=86400' } })) } catch (e) {} return }
  try { const h = await caches.default.match(k); if (h) return +(await h.text()) } catch (e) {}
  return 0
}
async function casBanned(uid) {
  try { const r = await fetch('https://api.cas.chat/check?user_id=' + uid, { cf: { cacheTtl: 3600 } }); const j = await r.json(); return !!(j && j.ok) } catch (e) { return false }
}
async function raidCount(chat) {
  const k = new Request(`https://mem.v2fall.internal/raid/${chat}`)
  let l = []
  try { const h = await caches.default.match(k); if (h) l = await h.json() } catch (e) {}
  const t = now(); l = l.filter(x => t - x < 60000); l.push(t)
  try { await caches.default.put(k, new Response(JSON.stringify(l), { headers: { 'Cache-Control': 'max-age=120' } })) } catch (e) {}
  return l.length
}
// the admin log: moderation actions go to the private chat of the admin who ran /setlog
async function log(env, s, chat, title, text) { if (s.log) await say(env, s.log, `📋 <b>${esc(title || 'گروه')}</b>\n${text}`) }

// the groups each admin manages, for /mygroups in private (gpro.js)
export async function rememberAdmin(env, uid, chat, title) {
  let l = []
  try { l = JSON.parse(await env.CODES.get('adg:' + uid) || '[]') } catch (e) {}
  if (l.some(x => x[0] === chat && x[1] === title)) return
  l = [[chat, title]].concat(l.filter(x => x[0] !== chat)).slice(0, 30)
  await env.CODES.put('adg:' + uid, JSON.stringify(l))
}

// ---- the moderation record (/modstats) and the V2Fall spam network (spammers seen in any group of the bot) ----
let MT = false
async function mdb(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!MT) { await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS modlog (chat INTEGER, admin INTEGER, an TEXT, act TEXT, t INTEGER)'), d.prepare('CREATE TABLE IF NOT EXISTS spamnet (uid INTEGER, chat INTEGER, why TEXT, t INTEGER, PRIMARY KEY (uid, chat))')]); MT = true }
  return d
}
export async function modRec(env, chat, u, what) { try { const d = await mdb(env); if (d) await d.prepare('INSERT INTO modlog (chat, admin, an, act, t) VALUES (?, ?, ?, ?, ?)').bind(chat, u ? u.id : 0, u ? nm(u) : '🤖 خودکار', what, now()).run() } catch (e) {} }
export async function netAdd(env, uid, chat, why) { try { const d = await mdb(env); if (d) await d.prepare('INSERT OR REPLACE INTO spamnet (uid, chat, why, t) VALUES (?, ?, ?, ?)').bind(uid, chat, String(why || '').slice(0, 60), now()).run() } catch (e) {} }
export async function netCount(env, uid, chat) { try { const d = await mdb(env); const r = d && await d.prepare('SELECT COUNT(*) n, GROUP_CONCAT(why, \'، \') w FROM spamnet WHERE uid = ? AND chat != ? AND t > ?').bind(uid, chat, now() - 180 * 864e5).first(); return r || { n: 0 } } catch (e) { return { n: 0 } } }
export { mdb as modDb }

// ---- trust: how long and how much someone has talked here (the group's message history), minus warnings ----
export async function trust(env, chat, uid) {
  let n = 0, first = 0
  try { const r = env.STATS && await env.STATS.prepare('SELECT COUNT(*) n, MIN(at) f FROM gmsg WHERE chat = ? AND uid = ?').bind(+chat, +uid).first(); if (r) { n = r.n || 0; first = r.f || 0 } } catch (e) {}
  const days = first ? (Date.now() / 1000 - first) / 86400 : 0, w = +(await env.CODES.get(`ghw:${chat}:${uid}`)) || 0
  const sc = Math.max(0, Math.min(100, Math.round(Math.min(45, Math.log2(1 + n) * 6) + Math.min(45, days * 1.5) + (n ? 10 : 0) - w * 20)))
  return { sc, n, days: Math.floor(days), w }
}
const trustFa = t => `${t.sc >= 70 ? '🟢' : t.sc >= 35 ? '🟡' : '🔴'} ${fa(t.sc)} از ۱۰۰ (${fa(t.n)} پیام در ۹۰ روز، ${fa(t.days)} روز سابقه)`

// ---- flood (counted per data centre in the Cache API: rough, cheap, no writes to KV) ----
async function floodHit(chat, uid, s) {
  const k = new Request(`https://mem.v2fall.internal/fl/${chat}/${uid}`)
  let l = []
  try { const h = await caches.default.match(k); if (h) l = await h.json() } catch (e) {}
  const t = now(); l = l.filter(x => t - x < s.flood.s * 1000); l.push(t)
  try { await caches.default.put(k, new Response(JSON.stringify(l), { headers: { 'Cache-Control': 'max-age=60' } })) } catch (e) {}
  return l.length > s.flood.n
}
const tehranHour = () => (new Date(now() + 3.5 * 3600e3).getUTCHours())
const isNight = s => { const h = tehranHour(), { from, to } = s.night; return from < to ? h >= from && h < to : h >= from || h < to }

// every group message: returns true when the message was removed (the caller stops there)
export async function ghMessage(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (u.is_bot && u.id !== ANON) return false
  const s = await ghGet(env, chat)
  const txt = String(m.text || m.caption || '').trim()
  // notes: #name (anyone)
  const hn = txt.match(/^#([\p{L}\p{N}_]{1,32})$/u)
  if (hn) { if (await noteSend(ctx, chat, hn[1].toLowerCase(), m.message_id)) return true }
  // @admin / /report: tell the admins
  if (/^(@admins?|\/report(@v2fallbot)?)\b/i.test(txt) || /^گزارش$/.test(txt)) { await report(ctx, m); return true }
  if (!anyOn(s)) return false
  const adm = u.id === ANON || (m.sender_chat && m.sender_chat.id === chat) || s.ok.includes(u.id) || await isAdmin(env, chat, u.id)
  if (!adm) {
    // 28 Dec: a read-only topic («/topiclock» inside it): only admins write there
    if (m.is_topic_message && m.message_thread_id && (s.tro || []).includes(m.message_thread_id)) { await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id }); return true }
    if (s.guard.scam && txt && /(https?:\/\/|www\.|\.[a-z]{2,}\/|\.apk\b)/i.test(txt)) { // scam guard (/guard on scam): phishing links and the known Iranian scam texts
      const pats = SCAM.filter(([re]) => re.test(txt)).map(x => x[1]), urls = urlsOf(txt).slice(0, 3)
      let red = false, why = []; for (const x of urls) { const r = await checkLink(x).catch(() => null); if (r && r.flags.some(f => f[0] === '🔴')) { red = true; why.push(...r.flags.filter(f => f[0] === '🔴').map(f => f[1].replace(/<[^>]+>/g, ''))) } }
      if (red || (pats.length && urls.length)) {
        await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
        await sayTmp(ctx, chat, `🛡 یک پیام مشکوک به کلاهبرداری از ${link(u)} پاک شد.
دلیل: ${esc([...pats, ...why].slice(0, 2).join(' · ').slice(0, 220))}
روی لینک‌های ناشناس کلیک نکنید و کد یا رمز به کسی ندهید.`, 60000)
        await log(env, s, chat, m.chat.title, `🛡 پیام مشکوک به کلاهبرداری پاک شد: ${link(u)} (<code>${u.id}</code>)
${esc(txt.slice(0, 300))}`)
        await modRec(env, chat, null, 'spam')
        return true
      }
    }
    if (s.guard.newbie) { // a newcomer's ad in the first ten minutes: spam bot
      const j = await joinedAt(chat, u.id)
      if (j && now() - j < 600e3 && (m.forward_origin || m.forward_from_chat || /(https?:\/\/|t\.me\/|www\.|@[a-z]\w{4,})/i.test(txt) || (m.entities || m.caption_entities || []).some(e => /url|text_link|mention/.test(e.type)))) {
        await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
        await act(env, chat, u.id, 'mute', 86400)
        await sayTmp(ctx, chat, `🤖 ${link(u)} تازه آمده بود و اولین کارش لینک یا تبلیغ بود؛ مشکوک به ربات اسپم، یک روز سکوت شد.`, 25000)
        await log(env, s, chat, m.chat.title, `🤖 اسپمر تازه‌وارد: ${link(u)} (<code>${u.id}</code>) — سکوت یک‌روزه`)
        await netAdd(env, u.id, chat, 'تبلیغ تازه‌وارد'); await modRec(env, chat, null, 'spam')
        return true
      }
    }
    // 29 Dec (owner): spammers put the ad inside a picture, where the text checks above cannot see it — a newcomer's
    // photo (first day in the group) is read by the vision models; an ad, a channel/shop invite or a scam goes like a text one
    if (s.guard.newbie && m.photo && ctx.waitUntil) {
      const j = await joinedAt(chat, u.id)
      if (j && now() - j < 86400e3) ctx.waitUntil((async () => {
        const ph = m.photo.filter(x => (x.width || 0) <= 1280).pop() || m.photo[m.photo.length - 1]
        const { tgFile, seeImage } = await import('./groupbot.js'); const bytes = await tgFile(env, ph.file_id, 4e6); if (!bytes) return
        const r = await seeImage(env, bytes, 'You guard a Persian Telegram group against spam. Read ALL text in this picture (any language). Answer ONLY one line of JSON: {"spam":true|false,"why":"<short Persian reason>"}. spam=true when the picture advertises something: a channel/group/bot/page to join (t.me, @id, «عضو شو», «جوین»), selling or services (VPN/config sales, followers, crypto/forex signals, betting/casino, loans, «درآمد دلاری», «کسب درآمد»), a phone/WhatsApp number to contact, or a scam (fake prize, «برنده شدی», asking for card numbers/codes). spam=false for ordinary photos, memes, screenshots of chats or errors, news, sport, weather.', true).catch(() => '')
        const v = (() => { try { return JSON.parse(String(r).match(/\{[\s\S]*?\}/)[0]) } catch (e) { return null } })()
        if (!v || v.spam !== true) return
        await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
        await act(env, chat, u.id, 'mute', 86400)
        await sayTmp(ctx, chat, `🤖 ${link(u)} تازه آمده بود و عکس تبلیغاتی فرستاد${v.why ? ' (' + esc(String(v.why).slice(0, 60)) + ')' : ''}؛ پاک شد و یک روز سکوت شد.`, 25000)
        await log(env, s, chat, m.chat.title, `🖼 عکس تبلیغاتی تازه‌وارد: ${link(u)} (<code>${u.id}</code>) — ${esc(String(v.why || '').slice(0, 100))} — سکوت یک‌روزه`)
        await netAdd(env, u.id, chat, 'عکس تبلیغاتی'); await modRec(env, chat, null, 'spam')
      })().catch(() => {}))
    }
    if (s.bad.on && txt) {
      const w = badHit(txt, await badList(env, chat, s))
      if (w) {
        await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
        await log(env, s, chat, m.chat.title, `🤬 فحش از ${link(u)}: «${esc(txt.slice(0, 200))}»`); await modRec(env, chat, null, 'bad')
        if (s.bad.act === 'warn') await warn(ctx, chat, u, s, 'فحش و حرف زشت')
        else if (s.bad.act === 'mute') { await act(env, chat, u.id, 'mute', 3600); await sayTmp(ctx, chat, `🤬 ${link(u)} حرف زشت زد؛ یک ساعت سکوت شد.`, 25000) }
        else if (await onceC(`bw/${chat}/${u.id}`, 120)) await sayTmp(ctx, chat, `🤬 ${link(u)}، پیامت به‌خاطر حرف زشت پاک شد.`, 20000)
        return true
      }
    }
    if (s.night.on && isNight(s)) {
      await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
      const day = new Date(now() + 3.5 * 3600e3).toISOString().slice(0, 10)
      if (await onceC(`night/${chat}/${day}/${tehranHour() < 12 ? 'm' : 'e'}`, 43200)) await sayTmp(ctx, chat, `🌙 حالت شب: گروه از ساعت ${fa(s.night.from)} تا ${fa(s.night.to)} بسته است. فردا می‌بینیمت!`)
      return true
    }
    const lk = lockHit(s, m)
    if (lk) {
      await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
      if (await onceC(`lk/${chat}/${u.id}/${lk}`, 120)) await sayTmp(ctx, chat, `🔒 ${link(u)}، ${LOCKS[lk]} در این گروه قفل است.`, 20000)
      return true
    }
    if (s.flood.on && await floodHit(chat, u.id, s)) {
      if (await onceC(`fl/${chat}/${u.id}`, 60)) {
        if (s.flood.act === 'warn') await warn(ctx, chat, u, s, 'پیام پشت‌سرهم (فلود)')
        else { const r = await act(env, chat, u.id, s.flood.act, s.flood.act === 'mute' ? 600 : 0); await say(env, chat, `🌊 ${link(u)} پشت‌سرهم پیام داد و ${ACT_FA[s.flood.act]}${s.flood.act === 'mute' ? ' (۱۰ دقیقه)' : ''}.` + (why(r) ? `\n❗️ ${why(r)}` : '')) }
      }
      await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
      return true
    }
  }
  // filters: a word → an answer (anyone)
  if (txt && Object.keys(s.filters).length) {
    const low = txt.toLowerCase()
    for (const [w, a] of Object.entries(s.filters)) {
      if (new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(low)) { await sendStored(env, chat, a, m.message_id); return true }
    }
  }
  return false
}
export async function onceC(key, ttl) {
  const k = new Request('https://mem.v2fall.internal/once/' + key)
  try { if (await caches.default.match(k)) return false; await caches.default.put(k, new Response('1', { headers: { 'Cache-Control': 'max-age=' + ttl } })) } catch (e) {}
  return true
}
async function report(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, tgt = m.reply_to_message
  const ids = (await groupAdmins(env, chat)).slice(0, 20)
  const where = m.chat.username ? `https://t.me/${m.chat.username}/${(tgt || m).message_id}` : ''
  let n = 0
  const tu = tgt && tgt.from && !tgt.from.is_bot ? tgt.from : null
  const rows = tu ? [[B('⛔️ بن', `gx:rp:${chat}:${tu.id}:${tgt.message_id}:ban`, 'danger'), B('🔇 سکوت', `gx:rp:${chat}:${tu.id}:${tgt.message_id}:mute`), B('🗑 پاک', `gx:rp:${chat}:${tu.id}:${tgt.message_id}:del`), B('👌 نادیده', `gx:rp:${chat}:${tu.id}:0:ok`, 'success')]] : null
  for (const id of ids) { const r = await say(env, id, `🚨 گزارش در «${esc(m.chat.title || 'گروه')}» از ${link(u)}` + (tgt ? `\nدرباره‌ی پیام ${tgt.from ? link(tgt.from) : ''}:\n«${esc(String(tgt.text || tgt.caption || '[رسانه]').slice(0, 300))}»` : '') + (where ? `\n${where}` : ''), rows); if (r && r.ok) n++ }
  await sayTmp(ctx, chat, n ? `🚨 به ${fa(n)} ادمین خبر داده شد.` : '🚨 ادمین‌ها خبردار شدند؛ (برای گرفتن گزارش در پی‌وی، ادمین‌ها یک بار ربات را استارت کنند).', 30000, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
}

// ---- stored content (notes and filters): text or a file from a replied message ----
export function storedFrom(m, text) {
  const r = m.reply_to_message
  if (r) {
    const cap = r.caption || ''
    if (r.photo) return { k: 'photo', f: r.photo[r.photo.length - 1].file_id, c: cap }
    if (r.video) return { k: 'video', f: r.video.file_id, c: cap }
    if (r.animation) return { k: 'animation', f: r.animation.file_id, c: cap }
    if (r.sticker) return { k: 'sticker', f: r.sticker.file_id }
    if (r.voice) return { k: 'voice', f: r.voice.file_id, c: cap }
    if (r.document) return { k: 'document', f: r.document.file_id, c: cap }
    if (r.text && !text) return { k: 'text', t: r.text.slice(0, 3500) }
  }
  return text ? { k: 'text', t: text.slice(0, 3500) } : null
}
export async function sendStored(env, chat, x, replyTo) {
  const rp = replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {}
  if (typeof x === 'string') x = { k: 'text', t: x }
  if (x.k === 'text') return call(env, 'sendMessage', Object.assign({ chat_id: chat, text: x.t, link_preview_options: { is_disabled: true } }, rp))
  const m = { photo: 'sendPhoto', video: 'sendVideo', animation: 'sendAnimation', sticker: 'sendSticker', voice: 'sendVoice', document: 'sendDocument' }[x.k]
  return call(env, m, Object.assign({ chat_id: chat, [x.k]: x.f }, x.c ? { caption: x.c } : {}, rp))
}
export async function notesGet(env, chat) { try { return JSON.parse(await env.CODES.get('ghn:' + chat, { cacheTtl: 60 }) || '{}') } catch (e) { return {} } }
async function noteSend(ctx, chat, name, replyTo) { const n = await notesGet(ctx.env, chat); if (!n[name]) return false; await sendStored(ctx.env, chat, n[name], replyTo); return true }

// ---- new members, people leaving ----
export async function ghJoin(ctx, m) {
  const { env } = ctx, chat = m.chat.id, s = await ghGet(env, chat)
  const g = s.guard, on = s.locks.bots || s.cap.on || s.welcome.on || s.clean || g.cas || g.newbie || g.raid
  if (!on) return false
  if (g.raid && await raidCount(chat) > 10 && !s.cap.on && await onceC(`raid/${chat}`, 1800)) { // many joins in a minute: captcha on for everyone
    s.cap.on = true; s.raidAuto = now(); await ghSave(env, chat, s)
    await say(env, chat, '🚨 <b>هجوم ربات‌ها!</b> بیش از ۱۰ نفر در یک دقیقه آمدند؛ کپچا برای همه‌ی تازه‌واردها روشن شد. (ادمین‌ها: /captcha off برای خاموش کردن)')
    await log(env, s, chat, m.chat.title, '🚨 هجوم: کپچا خودکار روشن شد')
  }
  if (s.clean) await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
  const by = m.from || {}, byAdm = by.id && await isAdmin(env, chat, by.id)
  const people = []
  for (const u of m.new_chat_members) {
    if (u.is_bot) { if (s.locks.bots && !byAdm && !/^v2fallbot$/i.test(u.username || '')) { await act(env, chat, u.id, 'kick'); await sayTmp(ctx, chat, `🤖 افزودن ربات در این گروه قفل است؛ ${esc(u.first_name || 'ربات')} بیرون رفت.`, 20000) } continue }
    if (g.cas && await casBanned(u.id)) { await act(env, chat, u.id, 'ban'); await sayTmp(ctx, chat, `🛡 ${esc(nm(u))} در فهرست جهانی اسپمرها (CAS) بود و بن شد.`, 25000); await log(env, s, chat, m.chat.title, `🛡 CAS: ${esc(nm(u))} (<code>${u.id}</code>) بن شد`); await netAdd(env, u.id, chat, 'CAS'); continue }
    if (g.newbie && SPAM_NAME.test(nm(u) + ' ' + (u.username || ''))) { await act(env, chat, u.id, 'kick'); await sayTmp(ctx, chat, `🤖 ${esc(nm(u).slice(0, 20))} با اسم تبلیغاتی آمد و بیرون رفت.`, 20000); await log(env, s, chat, m.chat.title, `🤖 اسم تبلیغاتی: ${esc(nm(u))} (<code>${u.id}</code>) اخراج شد`); continue }
    if (g.newbie) await joinedAt(chat, u.id, true)
    people.push(u)
  }
  if (!people.length) return true
  let count = ''
  if (s.welcome.on && /\{count\}/.test(s.welcome.text)) { const r = await call(env, 'getChatMemberCount', { chat_id: chat }); count = r && r.ok ? fa(r.result) : '' }
  for (const u of people.slice(0, 5)) {
    const wl = s.welcome.on && s.welcome.text ? esc(s.welcome.text).replace(/\{name\}/g, link(u)).replace(/\{group\}/g, esc(m.chat.title || '')).replace(/\{count\}/g, count).replace(/\{username\}/g, u.username ? '@' + u.username : esc(nm(u))) : `👋 ${link(u)} خوش اومدی!`
    if (s.cap.on && !byAdm) {
      await act(env, chat, u.id, 'mute')
      const a = 1 + Math.floor(Math.random() * 9), b = 1 + Math.floor(Math.random() * 9), ok = a + b
      const opts = [ok, ok + 1, ok - 1 > 0 ? ok - 1 : ok + 3, ok + 2].sort(() => Math.random() - 0.5)
      const r = await say(env, chat, `${wl}\n\n🧩 برای اینکه بتوانی پیام بدهی، تا ${fa(s.cap.min)} دقیقه جواب بده:\n<b>${fa(a)} + ${fa(b)} = ؟</b>`, [opts.map(x => B(fa(x), `gh:cp:${u.id}:${x === ok ? 1 : 0}`, 'primary'))])
      if (r && r.ok) later(ctx, { g: 'cap', chat, uid: u.id, mid: r.result.message_id }, now() + s.cap.min * 60000)
    } else if (s.welcome.on) {
      await say(env, chat, wl + (s.rules ? '' : ''), s.rules ? [[B('📜 قوانین گروه', 'gh:rules')]] : null)
    } else if (!s.clean) return false // only the bots lock or a guard was on: the default welcome of the caller still runs
  }
  return true
}
// the captcha's deadline (from functions/gtick.js)
export async function capTick(ctx, job) {
  const { env } = ctx
  if (!(await env.CODES.get(`ghc:${job.chat}:${job.uid}`))) {
    const st = await call(env, 'getChatMember', { chat_id: job.chat, user_id: job.uid })
    if (st && st.ok && st.result.status === 'restricted' && !st.result.can_send_messages) { await act(env, job.chat, job.uid, 'kick'); await call(env, 'deleteMessage', { chat_id: job.chat, message_id: job.mid }); return }
  }
  await call(env, 'deleteMessage', { chat_id: job.chat, message_id: job.mid })
}
export async function ghLeft(ctx, m) {
  const s = await ghGet(ctx.env, m.chat.id)
  if (s.clean) await call(ctx.env, 'deleteMessage', { chat_id: m.chat.id, message_id: m.message_id })
  const u = m.left_chat_member
  if (s.bye && u && !u.is_bot) await sayTmp(ctx, m.chat.id, esc(s.bye).replace(/\{name\}/g, esc(nm(u))).replace(/\{group\}/g, esc(m.chat.title || '')), 25000)
  return s.clean || !!s.bye
}

// ---- commands ----
export const GH_CMDS = ['lang', 'topiclock', 'ban', 'unban', 'kick', 'mute', 'unmute', 'warn', 'unwarn', 'warns', 'resetwarns', 'del', 'purge', 'pin', 'unpin', 'lock', 'unlock', 'locks', 'rules', 'setrules', 'setwelcome', 'welcome', 'captcha', 'filter', 'stop', 'filters', 'save', 'get', 'notes', 'clear', 'antiflood', 'night', 'cleanservice', 'id', 'info', 'admins', 'ghelp', 'manage', 'panel', 'setwarn', 'badwords', 'addbad', 'delbad', 'badlist', 'badfile', 'guard', 'approve', 'unapprove', 'approved', 'setlog', 'setgoodbye']
const FA_CMD = { 'معاف': 'approve', 'لغو معاف': 'unapprove', 'بن': 'ban', 'مسدود': 'ban', 'آنبن': 'unban', 'رفع بن': 'unban', 'اخراج': 'kick', 'کیک': 'kick', 'سکوت': 'mute', 'میوت': 'mute', 'آزاد': 'unmute', 'رفع سکوت': 'unmute', 'اخطار': 'warn', 'حذف اخطار': 'unwarn', 'اخطارها': 'warns', 'پاک': 'del', 'حذف': 'del', 'پین': 'pin', 'سنجاق': 'pin', 'آیدی': 'id', 'ایدی': 'id', 'اطلاعات': 'info', 'قوانین': 'rules', 'ادمین‌ها': 'admins', 'ادمین ها': 'admins', 'پنل': 'panel', 'مدیریت': 'panel' }
// a Persian word as a command: «بن ۲ روز»، «سکوت ۱۰ دقیقه»، «اخطار دلیل»
export function faCmd(text) {
  const t = String(text || '').trim()
  for (const [w, c] of Object.entries(FA_CMD)) if (t === w || t.startsWith(w + ' ')) return [c, t.slice(w.length).trim()]
  return null
}
function target(m, arg) {
  const r = m.reply_to_message
  if (r && r.from && !(r.from.is_bot && r.from.id === ANON)) return [r.sender_chat && r.sender_chat.id !== m.chat.id ? null : r.from, arg]
  const tm = (m.entities || []).find(e => e.type === 'text_mention')
  if (tm) return [tm.user, arg.replace(/^\S+\s*/, '')]
  const id = String(arg).match(/^(\d{5,15})\b\s*(.*)$/)
  if (id) return [{ id: +id[1], first_name: id[1] }, id[2]]
  return [null, arg]
}
const HELP = `🛡 <b>مدیریت گروه با V2Fall</b> (همه‌چیز خاموش است تا ادمین روشن کند؛ ربات باید ادمین با دسترسی حذف و محدودکردن باشد)

<b>روی پیام کسی ریپلای کن</b> (یا فارسی بنویس):
/ban [مدت] — «بن ۲ روز»   /unban
/kick — «اخراج»   /mute [مدت] — «سکوت ۱۰ دقیقه»   /unmute — «آزاد»
/warn [دلیل] — «اخطار»   /unwarn   /warns   /setwarn ۳ mute|kick|ban
/del — «پاک»   /purge — پاک کردن از آن پیام تا الان   /pin — «پین»   /unpin
/info — «اطلاعات»   /id — «آیدی»

<b>قوانین و خوش‌آمد</b>
/setrules متن   /rules — «قوانین»
/setwelcome متن — با {name} {group} {count} {username}   /welcome on|off
/captcha on|off [دقیقه] — عضو تازه تا جواب یک جمع ساده را ندهد نمی‌تواند پیام بدهد

<b>محافظت</b>
/lock link|fwd|media|sticker|gif|voice|doc|bots|channel|story   /unlock …   /locks
/antiflood on|off [تعداد] [ثانیه] [mute|kick|ban|warn]
/night on ۰ ۷ | off — حالت شب (ساعت تهران)
/cleanservice on|off — پاک کردن پیام «عضو شد / رفت»

<b>ضد فحش و ضد ربات</b>
/badwords on|off [warn|mute|del] — فیلتر فحش با فهرست آماده
/addbad کلمه‌ها   /delbad کلمه   /badlist — یا یک فایل txt با کپشن /badfile
/guard on|off [cas] [newbie] [raid] [scam] — scam: پاک کردن لینک‌های فیشینگ و پیام‌های کلاهبرداری رایج · CAS: بن خودکار اسپمرهای شناخته‌شده · newbie: تازه‌واردی که اول کار لینک و تبلیغ بدهد یا اسمش تبلیغ باشد · raid: هجوم بیش از ۱۰ نفر در دقیقه → کپچا خودکار
/approve — «معاف» (ریپلای): قفل‌ها و فیلترها رویش اثر ندارد   /unapprove   /approved
/setlog — گزارش کارهای مدیریتی در پی‌وی تو (یا <code>/setlog @کانال</code> برای یک کانال یا گروه ادمین‌ها)   /setgoodbye متن
/topiclock — داخل یک تاپیک: فقط ادمین‌ها در آن بنویسند

<b>فیلتر و یادداشت</b>
/filter کلمه جواب (یا روی پیام/عکس ریپلای کن)   /stop کلمه   /filters
/save اسم متن (یا ریپلای)   #اسم یا /get اسم   /notes   /clear اسم
@admin یا /report — خبر دادن به ادمین‌ها در پی‌وی

⚙️ همه‌ی کلیدها یک‌جا: /panel`
// 28 Dec (owner: «اینام دسته بندی کن و مرتب کن»): the panel was one long list; now a home page with the groups, and
// each group on its own page. A switch keeps you on its page (PAGE_OF).
const PAGES = [['sec', '🛡 محافظت و ضد اسپم'], ['lock', '🔒 قفل‌ها'], ['warn', '⚠️ اخطار و مجازات'], ['grp', '👋 خوش‌آمد و نظم گروه'], ['sport', '⚽ فوتبال و ورزش'], ['wx', '🌦 هوا و زلزله']]
const PAGE_OF = { cap: 'sec', newbie: 'sec', raid: 'sec', cas: 'sec', scam: 'sec', flood: 'sec', bad: 'sec', nsfw: 'sec', chku: 'sec', chkp: 'sec',
  wel: 'grp', night: 'grp', clean: 'grp', unpinch: 'grp', wrap: 'grp', daypic: 'grp', banter: 'grp', endcard: 'sport', foot: 'sport', poll: 'sport', precard: 'sport', livecard: 'sport', sports: 'sport',
  quake: 'wx', morning: 'wx', wxalert: 'wx', crowd: 'wx' }
export const panelPage = p => p[1] === 'pg' ? p[2] : p[1] === 'l' ? 'lock' : (p[1] === 'w' || p[1] === 'wa') ? 'warn' : p[1] === 't' ? PAGE_OF[p[2]] || 'home' : 'home'
// 28 Dec: a group that chose English (/lang en) sees the panel in English (gi18n.js)
export function panel(s, pre = 'gh:', page = 'home') { const v = panelFa(s, pre, page); return s.lang === 'en' ? enPanel(v) : v }
function panelFa(s, pre = 'gh:', page = 'home') {
  const on = v => v ? '✅' : '⬜️', ck = s.checks || {}
  // every switch once: [key, on?, label]; the pages pick from here
  const T = { cap: [s.cap.on, '🧩 کپچا'], newbie: [s.guard.newbie, '🤖 ضد ربات تبلیغ'], raid: [s.guard.raid, '🚨 ضد هجوم'], cas: [s.guard.cas, '🧾 ضد اسپمر (CAS)'],
    scam: [s.scam, '🎣 ضد کلاهبرداری'], flood: [s.flood.on, '🌊 ضد فلود'], bad: [s.bad.on, '🤬 فیلتر فحش'], nsfw: [s.nsfw, '🔞 فیلتر مستهجن'],
    chku: [ck.user, '🪪 یوزرنیم اجباری'], chkp: [ck.photo, '🖼 عکس پروفایل'],
    wel: [s.welcome.on, '👋 خوش‌آمد'], night: [s.night.on, '🌙 حالت شب'], clean: [s.clean, '🧹 حذف پیام ورود'], unpinch: [s.unpinch, '📢 پین کانال'], wrap: [s.wrap, '🗓 خلاصه‌ی هفته'],
    daypic: [s.daypic, '🖼 خلاصه‌ی روز'], banter: [s.banter, '😜 حالت کل‌کل'], endcard: [s.endcard, '🏁 کارت پایان بازی'], foot: [s.foot, '⚽ فوتبال زنده'], livecard: [s.livecard, '📺 نتیجه در یک پیام'], poll: [s.poll, '🎯 پیش‌بینی روز'], precard: [s.precard, '🔮 کارت قبل از بازی'], sports: [s.sports, '🏀 ورزش‌های دیگر'],
    quake: [s.quake, '🌍 خبر زلزله'], morning: [s.morning, '🌅 گزارش صبح هوا'], wxalert: [s.wxalert, '⚠️ هشدار هوا'], crowd: [s.crowd, '👥 گزارش هوای اعضا'] }
  const btn = k => B(on(T[k][0]) + ' ' + T[k][1], pre + 't:' + k)
  const two = ks => { const r = []; for (let i = 0; i < ks.length; i += 2) r.push(ks.slice(i, i + 2).map(btn)); return r }
  const nav = [B('🔙 برگشت', pre + 'pg:home'), B('✖️ بستن', pre + 'close', 'danger')]
  const KS = { sec: ['cap', 'newbie', 'raid', 'cas', 'scam', 'flood', 'bad', 'nsfw', 'chku', 'chkp'], grp: ['wel', 'night', 'clean', 'unpinch', 'wrap', 'daypic', 'banter'], sport: ['foot', 'livecard', 'endcard', 'poll', 'precard', 'sports'], wx: ['quake', 'morning', 'wxalert', 'crowd'] }
  const lockOn = Object.keys(LOCKS).filter(k => s.locks[k]).length
  const count = id => id === 'lock' ? lockOn : id === 'warn' ? -1 : KS[id].filter(k => T[k][0]).length
  const title = id => (PAGES.find(x => x[0] === id) || [, ''])[1]
  if (page === 'lock') {
    const rows = [], ks = Object.keys(LOCKS)
    for (let i = 0; i < ks.length; i += 2) rows.push(ks.slice(i, i + 2).map(k => B((s.locks[k] ? '🔒 ' : '🔓 ') + LOCKS[k], pre + 'l:' + k, s.locks[k] ? 'danger' : undefined)))
    rows.push(nav)
    return { text: `🔒 <b>قفل‌ها</b>\n\nقفل روشن (🔒) یعنی آن نوع پیام از اعضای عادی پاک می‌شود. ادمین‌ها و افراد معاف (/approve) آزادند.\n\nروشن: ${fa(lockOn)} از ${fa(Object.keys(LOCKS).length)}`, rows }
  }
  if (page === 'warn') {
    const rows = [[3, 5].map(n => B(`⚠️ ${fa(n)} اخطار`, pre + 'w:' + n, s.warn.max === n ? 'success' : undefined)),
      ['mute', 'kick', 'ban'].map(a => B({ mute: '🔇 سکوت', kick: '👢 اخراج', ban: '⛔️ بن' }[a], pre + 'wa:' + a, s.warn.act === a ? 'success' : undefined)), nav]
    return { text: `⚠️ <b>اخطار و مجازات</b>\n\nبعد از ${fa(s.warn.max)} اخطار → ${{ mute: 'سکوت', kick: 'اخراج', ban: 'بن' }[s.warn.act] || s.warn.act}\n\nردیف اول: چند اخطار · ردیف دوم: چه مجازاتی (گزینه‌ی سبز انتخاب شده است)`, rows }
  }
  if (KS[page]) {
    const hint = { sec: 'عضوهای تازه، ربات‌های تبلیغ، فحش و کلاهبرداری.', grp: 'پیام‌های خوش‌آمد، ساعت سکوت شب و تمیز ماندن گروه.', sport: 'نتیجه‌ی زنده، بازی روز و پیش‌بینی‌ها.', wx: 'هشدار و گزارش هوا و خبر زلزله‌ی نزدیک.' }[page]
    return { text: `${title(page).replace(/^(\S+) /, '$1 <b>')}</b>\n\n${hint}\nروشن: ${fa(count(page))} از ${fa(KS[page].length)}`, rows: two(KS[page]).concat([nav]) }
  }
  const text = `🛡 <b>پنل مدیریت گروه</b>\n\n🧩 کپچا: ${on(s.cap.on)} (${fa(s.cap.min)} دقیقه)\n👋 خوش‌آمد سفارشی: ${on(s.welcome.on)}${s.welcome.text ? '' : ' (متن: /setwelcome)'}\n🌊 ضد فلود: ${on(s.flood.on)} (${fa(s.flood.n)} پیام در ${fa(s.flood.s)} ثانیه → ${{ mute: 'سکوت', kick: 'اخراج', ban: 'بن', warn: 'اخطار' }[s.flood.act]})\n🌙 حالت شب: ${on(s.night.on)} (${fa(s.night.from)} تا ${fa(s.night.to)})\n🧹 پاک کردن ورود و خروج: ${on(s.clean)}\n⚠️ اخطار: ${fa(s.warn.max)} اخطار → ${{ mute: 'سکوت یک‌روزه', kick: 'اخراج', ban: 'بن' }[s.warn.act]}\n🤬 فیلتر فحش: ${on(s.bad.on)} (${{ warn: 'اخطار', mute: 'سکوت', del: 'فقط پاک' }[s.bad.act]})\n🛡 ضد ربات: CAS ${on(s.guard.cas)} · تازه‌وارد تبلیغاتی ${on(s.guard.newbie)} · ضد هجوم ${on(s.guard.raid)}\n🔍 فیلترها: ${fa(Object.keys(s.filters).length)}   📜 قوانین: ${s.rules ? '✅' : '—'}   📋 گزارش: ${s.log ? '✅' : '—'}\n\n🔒 قفل‌ها:`
  const rows = []
  for (let i = 0; i < PAGES.length; i += 2) rows.push(PAGES.slice(i, i + 2).map(([id, t]) => { const n = count(id); return B(t + (n > 0 ? ` (${fa(n)})` : ''), pre + 'pg:' + id, n > 0 ? 'primary' : undefined) }))
  if (pre !== 'w:') rows.push([{ text: '🖥 پنل کامل در مینی‌اپ', url: 'https://t.me/v2fallbot?start=gpanel' }])
  rows.push([B('📖 راهنمای دستورها', pre + 'help'), B('✖️ بستن پنل', pre + 'close', 'danger')])
  return { text, rows }
}

export async function ghCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (!GH_CMDS.includes(cmd)) return false
  const s = await ghGet(env, chat)
  // for everyone
  if (cmd === 'rules') { await say(env, chat, s.rules ? `📜 <b>قوانین گروه</b>\n\n${esc(s.rules)}` : 'هنوز قانونی ثبت نشده. (ادمین‌ها: /setrules)', null, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }); return true }
  if (cmd === 'id') { const r = m.reply_to_message && m.reply_to_message.from; await say(env, chat, (r ? `🆔 ${link(r)}: <code>${r.id}</code>\n` : `🆔 تو: <code>${u.id}</code>\n`) + `👥 گروه: <code>${chat}</code>`); return true }
  if (cmd === 'get') { if (!(await noteSend(ctx, chat, String(arg).trim().toLowerCase().replace(/^#/, ''), m.message_id))) await say(env, chat, 'این یادداشت نیست. /notes'); return true }
  if (cmd === 'notes') { const n = Object.keys(await notesGet(env, chat)); await say(env, chat, n.length ? '📝 یادداشت‌ها (بنویس #اسم):\n' + n.map(x => '#' + esc(x)).join('  ') : 'یادداشتی نیست. (ادمین‌ها: /save اسم متن)'); return true }
  if (cmd === 'filters') { const f = Object.keys(s.filters); await say(env, chat, f.length ? '🔍 فیلترها:\n' + f.map(esc).join('، ') : 'فیلتری نیست. (ادمین‌ها: /filter کلمه جواب)'); return true }
  if (cmd === 'admins') { const r = await call(env, 'getChatAdministrators', { chat_id: chat }); const l = r && r.ok ? r.result.filter(x => !x.user.is_bot && !x.is_anonymous) : []; await say(env, chat, '👮 ادمین‌ها:\n' + (l.map(x => (x.status === 'creator' ? '👑 ' : '• ') + esc(nm(x.user))).join('\n') || '—')); return true }
  if (cmd === 'ghelp') { await say(env, chat, HELP + '\n\n' + MOD_HELP); return true }
  if (cmd === 'locks') { const l = Object.keys(LOCKS).filter(k => s.locks[k]); await say(env, chat, l.length ? '🔒 قفل‌ها: ' + l.map(k => LOCKS[k]).join('، ') : '🔓 هیچ قفلی روشن نیست.'); return true }
  if (cmd === 'warns' && !m.reply_to_message) { await say(env, chat, `⚠️ تو ${fa(+(await env.CODES.get(`ghw:${chat}:${u.id}`)) || 0)} اخطار داری (از ${fa(s.warn.max)}).`); return true }
  // admins only
  const isA = u.id === ANON || (m.sender_chat && m.sender_chat.id === chat) || await isAdmin(env, chat, u.id) || (MOD_OK.has(cmd) && (s.mods || []).includes(u.id)) // bot moderators (gmod.js)
  if (!isA) { if (cmd !== 'info') { await sayTmp(ctx, chat, 'این دستور مال ادمین‌هاست 🙂', 15000); return true } }
  if (ctx.waitUntil) ctx.waitUntil(rememberAdmin(env, u.id, chat, m.chat.title || '').catch(() => {}))
  const [tu, rest] = target(m, arg)
  const need = () => say(env, chat, 'روی پیام آن شخص ریپلای کن (یا آیدی عددی‌اش را بنویس).')
  const by = nm(u)
  switch (cmd) {
    case 'panel': case 'manage': { const v = panel(s); await say(env, chat, v.text, v.rows); return true }
    case 'ban': case 'mute': {
      if (!tu) { await need(); return true }
      const sec = parseDur(rest), r = await act(env, chat, tu.id, cmd, sec), reason = rest.replace(/^\s*[\d۰-۹]+\s*\S*/, '').trim()
      if (!why(r)) { await punRec(env, chat, tu.id, cmd, reason, u, sec); await punDM(env, tu.id, m.chat.title, cmd, reason, sec) } // the reason is kept and told to the person (gmod.js)
      if (!why(r)) { await log(env, s, chat, m.chat.title, `${ACT_FA[cmd]}: ${link(tu)} (<code>${tu.id}</code>)${sec ? ' برای ' + durFa(sec) : ''} — از طرف ${esc(by)}`); await modRec(env, chat, u, cmd); if (cmd === 'ban' && /اسپم|تبلیغ|spam|scam|کلاهبردار/i.test(rest)) await netAdd(env, tu.id, chat, rest) }
      await say(env, chat, why(r) ? `❗️ ${why(r)}` : `${ACT_FA[cmd]}: ${link(tu)}${sec ? ` برای ${durFa(sec)}` : ''}` + (rest.replace(/^\s*[\d۰-۹]+\s*\S*/, '').trim() ? `\nدلیل: ${esc(rest.replace(/^\s*[\d۰-۹]+\s*\S*/, '').trim())}` : ''), why(r) ? null : [[B(cmd === 'ban' ? '✅ رفع بن' : '🔊 رفع سکوت', `gh:un:${cmd}:${tu.id}`, 'success')]])
      return true
    }
    case 'unban': case 'unmute': case 'kick': {
      if (!tu) { await need(); return true }
      const before = cmd === 'kick' ? '' : await lastReason(env, chat, tu.id, cmd === 'unban' ? 'ban' : 'mute'), r = await act(env, chat, tu.id, cmd)
      if (!why(r)) { await log(env, s, chat, m.chat.title, `${ACT_FA[cmd]}: ${link(tu)} — از طرف ${esc(by)}`); await modRec(env, chat, u, cmd); await punRec(env, chat, tu.id, cmd, rest, u, 0); if (cmd === 'kick') await punDM(env, tu.id, m.chat.title, 'kick', rest, 0) }
      await say(env, chat, why(r) ? `❗️ ${why(r)}` : `${ACT_FA[cmd]}: ${link(tu)}` + (cmd === 'kick' && rest ? `\n📝 دلیل: ${esc(rest)}` : '') + (before ? `\n(دلیل ${cmd === 'unban' ? 'بن' : 'سکوت'} قبلی: ${esc(before)})` : ''))
      return true
    }
    case 'warn': { if (!tu) { await need(); return true }; if (await isAdmin(env, chat, tu.id)) { await say(env, chat, 'به ادمین‌ها اخطار نمی‌شود 🙂'); return true } await warn(ctx, chat, tu, s, rest, by); await modRec(env, chat, u, 'warn'); await punRec(env, chat, tu.id, 'warn', rest, u, 0); await punDM(env, tu.id, m.chat.title, 'warn', rest, 0); return true }
    case 'unwarn': { if (!tu) { await need(); return true }; const n = await warnAdd(env, chat, tu.id, -1); await say(env, chat, `↩️ یک اخطار ${link(tu)} برداشته شد (${fa(n)} از ${fa(s.warn.max)}).`); return true }
    case 'resetwarns': { if (!tu) { await need(); return true }; await env.CODES.delete(`ghw:${chat}:${tu.id}`); await say(env, chat, `🧽 اخطارهای ${link(tu)} پاک شد.`); return true }
    case 'warns': { if (!tu) { await need(); return true }; await say(env, chat, `⚠️ ${link(tu)}: ${fa(+(await env.CODES.get(`ghw:${chat}:${tu.id}`)) || 0)} اخطار از ${fa(s.warn.max)}`); return true }
    case 'info': { const t = tu || u, st = await call(env, 'getChatMember', { chat_id: chat, user_id: t.id }); const S = { creator: '👑 سازنده', administrator: '👮 ادمین', member: '👤 عضو', restricted: '🔇 محدود', left: '🚪 رفته', kicked: '⛔️ بن' }; await say(env, chat, `👤 ${link(t)}\n🆔 <code>${t.id}</code>${t.username ? `\n@${esc(t.username)}` : ''}\nوضعیت: ${S[st && st.ok ? st.result.status : ''] || '—'}\n⚠️ اخطار: ${fa(+(await env.CODES.get(`ghw:${chat}:${t.id}`)) || 0)} از ${fa(s.warn.max)}\n🤝 اعتماد: ${trustFa(await trust(env, chat, t.id))}`); return true }
    case 'setwarn': { const n = parseInt(String(arg).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10); if (n >= 1 && n <= 10) s.warn.max = n; const a = (String(arg).match(/\b(mute|kick|ban)\b/) || [])[1]; if (a) s.warn.act = a; await ghSave(env, chat, s); await say(env, chat, `⚠️ ${fa(s.warn.max)} اخطار → ${{ mute: 'سکوت یک‌روزه', kick: 'اخراج', ban: 'بن' }[s.warn.act]}`); return true }
    case 'del': { if (!m.reply_to_message) { await need(); return true }; await call(env, 'deleteMessages', { chat_id: chat, message_ids: [m.reply_to_message.message_id, m.message_id] }); return true }
    case 'purge': {
      if (!m.reply_to_message) { await say(env, chat, 'روی اولین پیامی که باید پاک شود ریپلای کن و /purge بزن.'); return true }
      const from = m.reply_to_message.message_id, to = m.message_id, ids = []
      for (let i = from; i <= to && ids.length < 300; i++) ids.push(i)
      let n = 0
      for (let i = 0; i < ids.length; i += 100) { const r = await call(env, 'deleteMessages', { chat_id: chat, message_ids: ids.slice(i, i + 100) }); if (r && r.ok) n += Math.min(100, ids.length - i) }
      await sayTmp(ctx, chat, n ? `🧹 ${fa(ids.length)} پیام پاک شد.` : `❗️ ${why({ description: 'not enough rights' })} (پیام‌های قدیمی‌تر از ۴۸ ساعت هم پاک نمی‌شوند)`, 10000)
      return true
    }
    case 'pin': { if (!m.reply_to_message) { await need(); return true }; const r = await call(env, 'pinChatMessage', { chat_id: chat, message_id: m.reply_to_message.message_id, disable_notification: /silent|بی ?صدا/.test(arg) }); if (why(r)) await say(env, chat, `❗️ ${why(r)}`); return true }
    case 'unpin': { const r = await call(env, 'unpinChatMessage', Object.assign({ chat_id: chat }, m.reply_to_message ? { message_id: m.reply_to_message.message_id } : {})); if (why(r)) await say(env, chat, `❗️ ${why(r)}`); return true }
    case 'lock': case 'unlock': {
      const ks = String(arg).toLowerCase().split(/[\s,،]+/).filter(k => LOCKS[k] || k === 'all')
      if (!ks.length) { await say(env, chat, `کدام؟ ${Object.keys(LOCKS).join(' | ')} | all\nیا از /panel`); return true }
      for (const k of ks.includes('all') ? Object.keys(LOCKS) : ks) s.locks[k] = cmd === 'lock'
      await ghSave(env, chat, s); await say(env, chat, (cmd === 'lock' ? '🔒 قفل شد: ' : '🔓 باز شد: ') + (ks.includes('all') ? 'همه' : ks.map(k => LOCKS[k]).join('، ')))
      return true
    }
    case 'setrules': { s.rules = String(arg || (m.reply_to_message && m.reply_to_message.text) || '').slice(0, 3500); await ghSave(env, chat, s); await say(env, chat, s.rules ? '📜 قوانین ثبت شد. همه با /rules یا «قوانین» می‌بینند.' : '📜 قوانین پاک شد.'); return true }
    case 'setwelcome': { s.welcome.text = String(arg || (m.reply_to_message && m.reply_to_message.text) || '').slice(0, 2000); s.welcome.on = !!s.welcome.text; await ghSave(env, chat, s); await say(env, chat, s.welcome.text ? '👋 خوش‌آمد سفارشی روشن شد. پیش‌نمایش:\n\n' + esc(s.welcome.text).replace(/\{name\}/g, link(u)).replace(/\{group\}/g, esc(m.chat.title || '')).replace(/\{count\}/g, '…').replace(/\{username\}/g, '@…') : '👋 خوش‌آمد سفارشی خاموش شد.'); return true }
    case 'welcome': case 'captcha': case 'cleanservice': case 'antiflood': case 'night': {
      const a = String(arg).toLowerCase().replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), on = !/\b(off|خاموش)\b/.test(a), nums = (a.match(/\d+/g) || []).map(Number)
      if (cmd === 'welcome') s.welcome.on = on && !!s.welcome.text
      if (cmd === 'captcha') { s.cap.on = on; if (nums[0] >= 1 && nums[0] <= 30) s.cap.min = nums[0] }
      if (cmd === 'cleanservice') s.clean = on
      if (cmd === 'antiflood') { s.flood.on = on; if (nums[0] >= 3 && nums[0] <= 30) s.flood.n = nums[0]; if (nums[1] >= 3 && nums[1] <= 60) s.flood.s = nums[1]; const ac = (a.match(/\b(mute|kick|ban|warn)\b/) || [])[1]; if (ac) s.flood.act = ac }
      if (cmd === 'night') { s.night.on = on; if (nums.length >= 2 && nums[0] < 24 && nums[1] < 24 && nums[0] !== nums[1]) { s.night.from = nums[0]; s.night.to = nums[1] } }
      await ghSave(env, chat, s)
      const v = panel(s); await say(env, chat, (cmd === 'welcome' && on && !s.welcome.text ? 'اول متن را بده: /setwelcome متن\n\n' : '') + v.text, v.rows)
      return true
    }
    case 'filter': {
      const mm = String(arg).match(/^(\S+)\s*([\s\S]*)$/)
      if (!mm) { await say(env, chat, 'مثال: /filter قیمت قیمت‌ها در کانال است\nیا روی یک پیام/عکس ریپلای کن: /filter کلمه'); return true }
      const st = storedFrom(m, mm[2].trim())
      if (!st) { await say(env, chat, 'جواب را بنویس یا روی پیامی ریپلای کن.'); return true }
      if (Object.keys(s.filters).length >= 150 && !s.filters[mm[1].toLowerCase()]) { await say(env, chat, 'حداکثر ۱۵۰ فیلتر.'); return true }
      s.filters[mm[1].toLowerCase()] = st; await ghSave(env, chat, s); await say(env, chat, `🔍 فیلتر «${esc(mm[1])}» ثبت شد.`); return true
    }
    case 'stop': { const k = String(arg).trim().toLowerCase(); if (s.filters[k]) { delete s.filters[k]; await ghSave(env, chat, s); await say(env, chat, `🗑 فیلتر «${esc(k)}» حذف شد.`) } else await say(env, chat, 'این فیلتر نیست. /filters'); return true }
    case 'save': {
      const mm = String(arg).match(/^#?([\p{L}\p{N}_]{1,32})\s*([\s\S]*)$/u)
      if (!mm) { await say(env, chat, 'مثال: /save قیمت لیست قیمت‌ها …\nیا روی یک پیام/عکس ریپلای کن: /save اسم'); return true }
      const st = storedFrom(m, mm[2].trim()), n = await notesGet(env, chat)
      if (!st) { await say(env, chat, 'متن را بنویس یا روی پیامی ریپلای کن.'); return true }
      if (Object.keys(n).length >= 100 && !n[mm[1].toLowerCase()]) { await say(env, chat, 'حداکثر ۱۰۰ یادداشت.'); return true }
      n[mm[1].toLowerCase()] = st; await env.CODES.put('ghn:' + chat, JSON.stringify(n)); await say(env, chat, `📝 یادداشت #${esc(mm[1])} ذخیره شد. همه با نوشتن #${esc(mm[1])} می‌بینند.`); return true
    }
    case 'badwords': {
      const a = String(arg).toLowerCase()
      if (/\b(off|خاموش)\b/.test(a)) s.bad.on = false; else s.bad.on = true
      if (/nodef|بدون پیش/.test(a)) s.bad.def = false; if (/\bdef\b|پیش‌فرض/.test(a)) s.bad.def = true
      const ac = (a.match(/\b(warn|mute|del)\b/) || [])[1]; if (ac) s.bad.act = ac
      await ghSave(env, chat, s)
      const own = JSON.parse(await env.CODES.get('ghb:' + chat) || '[]')
      await say(env, chat, `🤬 فیلتر فحش: ${s.bad.on ? '✅ روشن' : '⬜️ خاموش'}\nفهرست آماده: ${s.bad.def ? 'روشن' : 'خاموش'} (${fa(BAD_DEF.length)} کلمه) · کلمه‌های این گروه: ${fa(own.length)}\nکار: ${{ warn: '⚠️ پاک + اخطار', mute: '🔇 پاک + یک ساعت سکوت', del: '🗑 فقط پاک' }[s.bad.act]}\n\n/addbad کلمه۱ کلمه۲ — /delbad کلمه — /badlist (در پی‌وی)\nفایل: یک فایل txt (هر خط یک کلمه) با کپشن /badfile بفرست یا رویش ریپلای کن /badfile\n/badwords warn|mute|del · /badwords nodef (بدون فهرست آماده)`)
      return true
    }
    case 'addbad': case 'delbad': {
      const ws = String(arg).split(/[\n,،]+|\s+/).map(x => x.trim()).filter(x => x.length >= 2 && x.length <= 40)
      if (!ws.length) { await say(env, chat, 'مثال: /addbad کلمه۱ کلمه۲'); return true }
      let own = JSON.parse(await env.CODES.get('ghb:' + chat) || '[]')
      own = cmd === 'addbad' ? [...new Set(own.concat(ws))].slice(0, 3000) : own.filter(x => !ws.includes(x))
      await env.CODES.put('ghb:' + chat, JSON.stringify(own)); if (cmd === 'addbad' && !s.bad.on) { s.bad.on = true; await ghSave(env, chat, s) }
      await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
      await sayTmp(ctx, chat, `🤬 ${cmd === 'addbad' ? 'اضافه شد' : 'حذف شد'}: ${fa(ws.length)} کلمه (کل کلمه‌های گروه: ${fa(own.length)})`, 15000)
      return true
    }
    case 'badlist': { const own = JSON.parse(await env.CODES.get('ghb:' + chat) || '[]'); const r = await say(env, u.id, `🤬 کلمه‌های فیلتر «${esc(m.chat.title || 'گروه')}» (${fa(own.length)}):\n` + (own.slice(0, 400).map(esc).join('، ') || '—')); await sayTmp(ctx, chat, r && r.ok ? '📩 فهرست در پی‌وی‌ات فرستاده شد.' : 'اول یک بار ربات را در پی‌وی استارت کن.', 15000); return true }
    case 'badfile': {
      const doc = m.document || (m.reply_to_message && m.reply_to_message.document)
      if (!doc) { await say(env, chat, 'یک فایل txt (هر خط یا با ویرگول یک کلمه) بفرست و کپشنش را /badfile بگذار، یا روی فایل ریپلای کن /badfile'); return true }
      if (doc.file_size > 400000) { await say(env, chat, 'فایل حداکثر ۴۰۰ کیلوبایت.'); return true }
      const f = await call(env, 'getFile', { file_id: doc.file_id })
      if (!f || !f.ok) { await say(env, chat, 'فایل خوانده نشد.'); return true }
      const raw = await (await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`)).text()
      const ws = [...new Set(raw.split(/[\r\n,،;]+/).map(x => x.trim()).filter(x => x.length >= 2 && x.length <= 40))]
      const own = [...new Set(JSON.parse(await env.CODES.get('ghb:' + chat) || '[]').concat(ws))].slice(0, 3000)
      await env.CODES.put('ghb:' + chat, JSON.stringify(own)); s.bad.on = true; await ghSave(env, chat, s)
      if (doc === m.document) await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
      await say(env, chat, `🤬 از فایل ${fa(ws.length)} کلمه خوانده شد؛ فیلتر فحش روشن است (کل کلمه‌های گروه: ${fa(own.length)}).`)
      return true
    }
    case 'guard': {
      const a = String(arg).toLowerCase(), on = !/\b(off|خاموش)\b/.test(a)
      const ks = ['cas', 'newbie', 'raid', 'scam'].filter(k => a.includes(k) || (k === 'scam' && /کلاهبردار/.test(a))); for (const k of ks.length ? ks : ['cas', 'newbie', 'raid', 'scam']) s.guard[k] = on
      await ghSave(env, chat, s); const v = panel(s); await say(env, chat, v.text, v.rows); return true
    }
    case 'approve': case 'unapprove': {
      if (!tu) { await need(); return true }
      s.ok = cmd === 'approve' ? [...new Set(s.ok.concat(tu.id))].slice(-300) : s.ok.filter(x => x !== tu.id)
      await ghSave(env, chat, s); await say(env, chat, cmd === 'approve' ? `✅ ${link(tu)} معاف شد: قفل‌ها، ضد فلود و فیلتر فحش رویش اثر ندارد.` : `↩️ ${link(tu)} دیگر معاف نیست.`); return true
    }
    case 'approved': { await say(env, chat, s.ok.length ? '✅ معاف‌ها: ' + s.ok.map(x => `<a href="tg://user?id=${x}">${x}</a>`).join('، ') : 'کسی معاف نیست. (روی پیام کسی ریپلای کن: /approve)'); return true }
    case 'setlog': { const off = /\b(off|خاموش)\b/.test(String(arg)); const to = String(arg || '').trim().match(/^(@[A-Za-z]\w{4,}|-100\d{6,})$/)
      // 28 Dec: «/setlog @channel» or «/setlog -100…»: the log goes to a channel or the admins' own group (the bot must be able to post there)
      if (to && !off) { const r = await say(env, to[1], `📋 از این به بعد گزارش کارهای مدیریتی «${esc(m.chat.title || 'گروه')}» اینجا ثبت می‌شود: بن، سکوت، اخراج، اخطار و پاک کردن، با دلیل و نام مدیر.`); if (!r || !r.ok) { await say(env, chat, '❗️ نتوانستم آنجا پیام بفرستم. ربات را در آن کانال یا گروه ادمین کن (با اجازه‌ی ارسال پیام) و دوباره بزن.'); return true } s.log = r.result && r.result.chat ? r.result.chat.id : to[1]; await ghSave(env, chat, s); await sayTmp(ctx, chat, '📋 گزارش کارهای مدیریتی به ' + esc(to[1]) + ' می‌رود.', 15000); return true }
      if (!off) { const r = await say(env, u.id, `📋 گزارش کارهای مدیریتی «${esc(m.chat.title || 'گروه')}» از این به بعد اینجا می‌آید.`); if (!r || !r.ok) { await say(env, chat, 'اول یک بار ربات را در پی‌وی استارت کن.'); return true } } s.log = off ? 0 : u.id; await ghSave(env, chat, s); await sayTmp(ctx, chat, off ? '📋 گزارش خاموش شد.' : '📋 گزارش کارهای مدیریتی به پی‌وی‌ات می‌آید.', 15000); return true }
    case 'lang': { const l = /^(en|english|انگلیسی)$/i.test(String(arg).trim()) ? 'en' : /^(fa|persian|فارسی)$/i.test(String(arg).trim()) ? 'fa' : ''; if (!l) { await say(env, chat, '🌐 /lang en — English · /lang fa — فارسی'); return true } s.lang = l === 'en' ? 'en' : ''; await ghSave(env, chat, s); await say(env, chat, l === 'en' ? '🌐 This group now uses English for the panel and setup. /panel' : '🌐 زبان پنل این گروه فارسی شد. /panel'); return true }
    case 'topiclock': { // 28 Dec: inside a topic — only admins may write in it (again to open it)
      const th = m.is_topic_message ? m.message_thread_id : 0; if (!th) { await say(env, chat, 'این دستور را داخل همان تاپیکی بزن که می‌خواهی فقط ادمین‌ها در آن بنویسند.'); return true }
      const L = new Set(s.tro || []), on = !L.has(th); on ? L.add(th) : L.delete(th); s.tro = [...L]; await ghSave(env, chat, s)
      await call(env, 'sendMessage', { chat_id: chat, message_thread_id: th, text: on ? '🔒 این تاپیک فقط برای ادمین‌هاست؛ پیام بقیه پاک می‌شود. (دوباره /topiclock برای باز کردن)' : '🔓 این تاپیک دوباره برای همه باز است.' }); return true }
    case 'setgoodbye': { s.bye = String(arg || '').slice(0, 1000); await ghSave(env, chat, s); await say(env, chat, s.bye ? '👋 پیام خداحافظی ثبت شد (با {name} و {group}).' : '👋 پیام خداحافظی خاموش شد.'); return true }
    case 'clear': { const k = String(arg).trim().toLowerCase().replace(/^#/, ''), n = await notesGet(env, chat); if (n[k]) { delete n[k]; await env.CODES.put('ghn:' + chat, JSON.stringify(n)); await say(env, chat, `🗑 #${esc(k)} پاک شد.`) } else await say(env, chat, 'این یادداشت نیست.'); return true }
  }
  return false
}

// ---- buttons ----
// 28 Dec: one switch from the panel, the same for the chat buttons and the web panel (mini app); 'ok' when saved
export async function ghApply(env, chat, p, ans = async () => {}) {
  const s = await ghGet(env, chat)
  if (p[1] === 't' && p[2] === 'foot') { s.foot = await footToggle(env, chat) } // live football posts (gfoot.js)
  else if (p[1] === 't' && p[2] === 'poll') { s.poll = await pollToggle(env, chat) }
  else if (p[1] === 't' && p[2] === 'sports') { s.sports = await sportsToggle(env, chat) }
  else if (p[1] === 't' && p[2] === 'wrap') { s.wrap = await wrapToggle(env, chat) }
  else if (p[1] === 't' && ['scam', 'precard', 'livecard', 'endcard', 'daypic', 'banter', 'crowd'].includes(p[2])) { s[p[2]] = await n10Toggle(env, chat, p[2]) } // round 38 (gnext10.js)
  else if (p[1] === 't' && ['quake', 'morning', 'wxalert'].includes(p[2])) { s[p[2]] = await wxgToggle(env, chat, p[2]) } // weather groups (gwxg.js)
  else if (p[1] === 't') { const k = p[2]; if (k === 'nsfw') s.nsfw = !s.nsfw; else if (k === 'unpinch') s.unpinch = !s.unpinch; else if (k === 'chku') s.checks = Object.assign({}, s.checks, { user: !(s.checks && s.checks.user) }); else if (k === 'chkp') s.checks = Object.assign({}, s.checks, { photo: !(s.checks && s.checks.photo) }); else if (k === 'cap') s.cap.on = !s.cap.on; else if (k === 'wel') { if (!s.welcome.text) { await ans('اول متن خوش‌آمد را بده: /setwelcome متن', true); return 'stop' } s.welcome.on = !s.welcome.on } else if (k === 'flood') s.flood.on = !s.flood.on; else if (k === 'night') s.night.on = !s.night.on; else if (k === 'clean') s.clean = !s.clean; else if (k === 'bad') s.bad.on = !s.bad.on; else if (['cas', 'newbie', 'raid'].includes(k)) s.guard[k] = !s.guard[k] }
  else if (p[1] === 'l' && LOCKS[p[2]]) s.locks[p[2]] = !s.locks[p[2]]
  else if (p[1] === 'w') s.warn.max = +p[2] || 3
  else if (p[1] === 'wa' && ['mute', 'kick', 'ban'].includes(p[2])) s.warn.act = p[2]
  else return 'none'
  await ghSave(env, chat, s); return 'ok'
}
export async function ghCb(ctx, c) {
  let d = c.data || ''
  if (!d.startsWith('gh:') && !d.startsWith('gq:')) return false
  const { env } = ctx, uid = c.from.id, here = c.message.chat.id
  let chat = here, pre = 'gh:'
  if (d.startsWith('gq:')) { const x = d.split(':'); chat = +x[1]; pre = `gq:${chat}:`; d = 'gh:' + x.slice(2).join(':') } // a group managed from private (/mygroups)
  const p = d.split(':')
  const ans = (text, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: text || '', show_alert: !!alert })
  // 29 Dec (owner: «بات هیچ کاری نمی‌کنه» to porn spam with every filter on): a bot that is not an admin with the right to
  // delete and ban gets no pictures from the group at all (Telegram's privacy) — say so when the security page is used
  if (p[1] === 't' || (p[1] === 'p' && p[2] === 'sec')) try {
    const me = String(env.TELEGRAM_BOT_TOKEN || '').split(':')[0], cm = me && await call(env, 'getChatMember', { chat_id: chat, user_id: +me })
    const r = cm && cm.ok && cm.result
    if (r && (r.status !== 'administrator' || !r.can_delete_messages || !r.can_restrict_members)) await call(env, 'sendMessage', { chat_id: here, text: r.status !== 'administrator' ? '⚠️ ربات در این گروه ادمین نیست، پس عکس‌ها و پیام‌های اعضا را اصلاً نمی‌بیند و هیچ فیلتری کار نمی‌کند. ربات را ادمین کن با اجازه‌ی «حذف پیام» و «بن کردن کاربر».' : `⚠️ ربات ادمین است ولی اجازه‌ی ${[!r.can_delete_messages && '«حذف پیام»', !r.can_restrict_members && '«بن کردن کاربر»'].filter(Boolean).join(' و ')} ندارد؛ بدون آن فیلترها کار نمی‌کنند.` })
  } catch (e) {}
  if (p[1] === 'cp') { // the captcha
    if (+p[2] !== uid) { await ans('این سؤال مال عضو تازه است 🙂', true); return true }
    if (p[3] !== '1') { await ans('❌ نه! دوباره فکر کن.', true); return true }
    await env.CODES.put(`ghc:${chat}:${uid}`, '1', { expirationTtl: 3600 })
    await act(env, chat, uid, 'unmute'); await ans('✅ خوش اومدی!')
    const t = String(c.message.text || '').split('\n\n🧩')[0]
    await call(env, 'editMessageText', { chat_id: chat, message_id: c.message.message_id, text: t + '\n\n✅ تأیید شد.', entities: (c.message.entities || []).filter(e => e.offset + e.length <= t.length) })
    return true
  }
  if (p[1] === 'rules') { const s = await ghGet(env, chat); await ans((s.rules || 'قانونی ثبت نشده.').slice(0, 190), true); return true }
  if (!(await isAdmin(env, chat, uid))) { await ans('فقط ادمین‌ها.', true); return true }
  if (p[1] === 'close') { await ans('بسته شد'); await call(env, 'deleteMessage', { chat_id: here, message_id: c.message.message_id }); return true }
  if (p[1] === 'help') { await ans(); await say(env, here, HELP + '\n\n' + MOD_HELP); return true }
  if (p[1] === 'uw') { const n = await warnAdd(env, chat, +p[2], -1); await ans(`اخطار برداشته شد (${fa(n)})`); await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true }
  if (p[1] === 'un') { const r = await act(env, chat, +p[3], p[2] === 'ban' ? 'unban' : 'unmute'); await ans(why(r) || (p[2] === 'ban' ? '✅ رفع بن شد' : '🔊 رفع سکوت شد'), !!why(r)); if (!why(r)) await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true }
  const s = await ghGet(env, chat)
  if (p[1] === 'pg') { await ans(); const v = panel(s, pre, p[2] || 'home'); if (pre !== 'gh:' && v.rows.length) v.rows.push([B('⚙️ امکانات حرفه‌ای', 'gx:mp:' + chat, 'primary')]); await call(env, 'editMessageText', { chat_id: here, message_id: c.message.message_id, text: v.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: v.rows } }); return true }
  const r = await ghApply(env, chat, p, ans)
  if (r === 'stop') return true
  if (r === 'none') { await ans(); return true }
  const s2 = await ghGet(env, chat); await ans('✅')
  const v = panel(s2, pre, panelPage(p))
  if (pre !== 'gh:') v.rows.push([B('⚙️ امکانات حرفه‌ای', 'gx:mp:' + chat, 'primary')])
  await call(env, 'editMessageText', { chat_id: here, message_id: c.message.message_id, text: v.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: v.rows } })
  return true
}
