// Group management for @v2fallbot (in the spirit of GroupHelp). Everything is off until a group admin turns it on.
//  - admins: ban/kick/mute/warn by reply (also in Persian: «بن»، «اخراج»، «سکوت»، «آزاد»، «اخطار»), pin, delete, purge
//  - rules, a custom welcome with {name} {group} {count}, a captcha for new members (kicked if not solved in time)
//  - locks (links, forwards, photos/videos, stickers, GIFs, voice, files, bots), anti-flood, night mode, clean join/leave
//  - filters (a word → an answer), notes (#name), @admin reports, /id /info /admins
// Settings per group in KV gh:<chat>; notes in ghn:<chat>; warnings in ghw:<chat>:<uid>.
import { isAdmin, groupAdmins } from './groupbot.js'
import { later } from './games.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.username)) || 'کاربر').slice(0, 30)
const link = u => `<a href="tg://user?id=${u.id}">${esc(nm(u))}</a>`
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
const DEF = { locks: {}, flood: { on: false, n: 6, s: 8, act: 'mute' }, warn: { max: 3, act: 'mute' }, cap: { on: false, min: 3 }, welcome: { on: false, text: '' }, night: { on: false, from: 0, to: 7 }, clean: false, rules: '', filters: {} }
export async function ghGet(env, chat) {
  let s = {}
  try { s = JSON.parse(await env.CODES.get('gh:' + chat, { cacheTtl: 60 }) || '{}') } catch (e) {}
  return Object.assign({}, DEF, s, { locks: Object.assign({}, s.locks), flood: Object.assign({}, DEF.flood, s.flood), warn: Object.assign({}, DEF.warn, s.warn), cap: Object.assign({}, DEF.cap, s.cap), welcome: Object.assign({}, DEF.welcome, s.welcome), night: Object.assign({}, DEF.night, s.night), filters: Object.assign({}, s.filters) })
}
const ghSave = (env, chat, s) => env.CODES.put('gh:' + chat, JSON.stringify(s))
const anyOn = s => Object.values(s.locks).some(Boolean) || s.flood.on || s.night.on || Object.keys(s.filters).length

const LOCKS = { link: '🔗 لینک', fwd: '↪️ فوروارد', media: '🖼 عکس و فیلم', sticker: '🎭 استیکر', gif: '🎞 گیف', voice: '🎤 ویس', doc: '📄 فایل', bots: '🤖 افزودن ربات' }
function lockHit(s, m) {
  const L = s.locks, t = String(m.text || m.caption || '')
  if (L.fwd && (m.forward_origin || m.forward_from || m.forward_from_chat)) return 'fwd'
  if (L.link && (/(https?:\/\/|www\.|t\.me\/|telegram\.me\/)/i.test(t) || (m.entities || m.caption_entities || []).some(e => e.type === 'url' || e.type === 'text_link'))) return 'link'
  if (L.media && (m.photo || m.video)) return 'media'
  if (L.sticker && m.sticker) return 'sticker'
  if (L.gif && m.animation) return 'gif'
  if (L.voice && (m.voice || m.video_note || m.audio)) return 'voice'
  if (L.doc && m.document && !m.animation) return 'doc'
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
async function act(env, chat, uid, what, secs) {
  const until = secs ? Math.floor(now() / 1000) + Math.max(60, secs) : 0
  if (what === 'ban') return call(env, 'banChatMember', { chat_id: chat, user_id: uid, until_date: until, revoke_messages: false })
  if (what === 'kick') { const r = await call(env, 'banChatMember', { chat_id: chat, user_id: uid, until_date: Math.floor(now() / 1000) + 60 }); await call(env, 'unbanChatMember', { chat_id: chat, user_id: uid, only_if_banned: true }); return r }
  if (what === 'mute') return call(env, 'restrictChatMember', { chat_id: chat, user_id: uid, permissions: NO_PERMS, until_date: until, use_independent_chat_permissions: true })
  if (what === 'unmute') return call(env, 'restrictChatMember', { chat_id: chat, user_id: uid, permissions: ALL_PERMS, use_independent_chat_permissions: true })
  if (what === 'unban') return call(env, 'unbanChatMember', { chat_id: chat, user_id: uid, only_if_banned: true })
}
const ACT_FA = { ban: '⛔️ بن شد', kick: '👢 اخراج شد', mute: '🔇 سکوت شد', unmute: '🔊 آزاد شد', unban: '✅ از بن درآمد' }
const why = r => r && r.ok ? '' : (r && /not enough rights|need administrator|CHAT_ADMIN_REQUIRED/i.test(r.description || '') ? 'ربات ادمین نیست یا این دسترسی را ندارد.' : r && /administrator|creator|owner/i.test(r.description || '') ? 'روی ادمین‌ها نمی‌شود.' : 'نشد' + (r && r.description ? ': ' + r.description : '.'))
async function warnAdd(env, chat, uid, d) {
  const k = `ghw:${chat}:${uid}`, n = Math.max(0, (+(await env.CODES.get(k)) || 0) + d)
  if (n) await env.CODES.put(k, String(n), { expirationTtl: 30 * 86400 }); else await env.CODES.delete(k)
  return n
}
async function warn(ctx, chat, u, s, reason, by) {
  const { env } = ctx, n = await warnAdd(env, chat, u.id, 1)
  if (n >= s.warn.max) {
    await env.CODES.delete(`ghw:${chat}:${u.id}`)
    const r = await act(env, chat, u.id, s.warn.act, s.warn.act === 'mute' ? 86400 : 0)
    return say(env, chat, `⚠️ ${link(u)} به ${fa(s.warn.max)} اخطار رسید و ${ACT_FA[s.warn.act]}${s.warn.act === 'mute' ? ' (یک روز)' : ''}.` + (reason ? `\nدلیل آخر: ${esc(reason)}` : '') + (why(r) ? `\n❗️ ${why(r)}` : ''))
  }
  return say(env, chat, `⚠️ ${link(u)} اخطار گرفت (${fa(n)} از ${fa(s.warn.max)})` + (reason ? `\nدلیل: ${esc(reason)}` : '') + (by ? `\nاز طرف: ${esc(by)}` : ''), [[B('↩️ برداشتن اخطار', `gh:uw:${u.id}`)]])
}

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
  const adm = u.id === ANON || (m.sender_chat && m.sender_chat.id === chat) || await isAdmin(env, chat, u.id)
  if (!adm) {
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
async function onceC(key, ttl) {
  const k = new Request('https://mem.v2fall.internal/once/' + key)
  try { if (await caches.default.match(k)) return false; await caches.default.put(k, new Response('1', { headers: { 'Cache-Control': 'max-age=' + ttl } })) } catch (e) {}
  return true
}
async function report(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, tgt = m.reply_to_message
  const ids = (await groupAdmins(env, chat)).slice(0, 20)
  const where = m.chat.username ? `https://t.me/${m.chat.username}/${(tgt || m).message_id}` : ''
  let n = 0
  for (const id of ids) { const r = await say(env, id, `🚨 گزارش در «${esc(m.chat.title || 'گروه')}» از ${link(u)}` + (tgt ? `\nدرباره‌ی پیام ${tgt.from ? link(tgt.from) : ''}:\n«${esc(String(tgt.text || tgt.caption || '[رسانه]').slice(0, 300))}»` : '') + (where ? `\n${where}` : '')); if (r && r.ok) n++ }
  await sayTmp(ctx, chat, n ? `🚨 به ${fa(n)} ادمین خبر داده شد.` : '🚨 ادمین‌ها خبردار شدند؛ (برای گرفتن گزارش در پی‌وی، ادمین‌ها یک بار ربات را استارت کنند).', 30000, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
}

// ---- stored content (notes and filters): text or a file from a replied message ----
function storedFrom(m, text) {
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
async function sendStored(env, chat, x, replyTo) {
  const rp = replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {}
  if (typeof x === 'string') x = { k: 'text', t: x }
  if (x.k === 'text') return call(env, 'sendMessage', Object.assign({ chat_id: chat, text: x.t, link_preview_options: { is_disabled: true } }, rp))
  const m = { photo: 'sendPhoto', video: 'sendVideo', animation: 'sendAnimation', sticker: 'sendSticker', voice: 'sendVoice', document: 'sendDocument' }[x.k]
  return call(env, m, Object.assign({ chat_id: chat, [x.k]: x.f }, x.c ? { caption: x.c } : {}, rp))
}
async function notesGet(env, chat) { try { return JSON.parse(await env.CODES.get('ghn:' + chat, { cacheTtl: 60 }) || '{}') } catch (e) { return {} } }
async function noteSend(ctx, chat, name, replyTo) { const n = await notesGet(ctx.env, chat); if (!n[name]) return false; await sendStored(ctx.env, chat, n[name], replyTo); return true }

// ---- new members, people leaving ----
export async function ghJoin(ctx, m) {
  const { env } = ctx, chat = m.chat.id, s = await ghGet(env, chat)
  const on = s.locks.bots || s.cap.on || s.welcome.on || s.clean
  if (!on) return false
  if (s.clean) await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
  const by = m.from || {}, byAdm = by.id && await isAdmin(env, chat, by.id)
  const people = []
  for (const u of m.new_chat_members) {
    if (u.is_bot) { if (s.locks.bots && !byAdm && !/^v2fallbot$/i.test(u.username || '')) { await act(env, chat, u.id, 'kick'); await sayTmp(ctx, chat, `🤖 افزودن ربات در این گروه قفل است؛ ${esc(u.first_name || 'ربات')} بیرون رفت.`, 20000) } continue }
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
    } else return false // only the bots lock or clean was on: the default welcome of the caller still runs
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
  if (s.clean) { await call(ctx.env, 'deleteMessage', { chat_id: m.chat.id, message_id: m.message_id }); return true }
  return false
}

// ---- commands ----
export const GH_CMDS = ['ban', 'unban', 'kick', 'mute', 'unmute', 'warn', 'unwarn', 'warns', 'resetwarns', 'del', 'purge', 'pin', 'unpin', 'lock', 'unlock', 'locks', 'rules', 'setrules', 'setwelcome', 'welcome', 'captcha', 'filter', 'stop', 'filters', 'save', 'get', 'notes', 'clear', 'antiflood', 'night', 'cleanservice', 'id', 'info', 'admins', 'ghelp', 'manage', 'panel', 'setwarn']
const FA_CMD = { 'بن': 'ban', 'مسدود': 'ban', 'آنبن': 'unban', 'رفع بن': 'unban', 'اخراج': 'kick', 'کیک': 'kick', 'سکوت': 'mute', 'میوت': 'mute', 'آزاد': 'unmute', 'رفع سکوت': 'unmute', 'اخطار': 'warn', 'حذف اخطار': 'unwarn', 'اخطارها': 'warns', 'پاک': 'del', 'حذف': 'del', 'پین': 'pin', 'سنجاق': 'pin', 'آیدی': 'id', 'ایدی': 'id', 'اطلاعات': 'info', 'قوانین': 'rules', 'ادمین‌ها': 'admins', 'ادمین ها': 'admins', 'پنل': 'panel', 'مدیریت': 'panel' }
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
/lock link|fwd|media|sticker|gif|voice|doc|bots   /unlock …   /locks
/antiflood on|off [تعداد] [ثانیه] [mute|kick|ban|warn]
/night on ۰ ۷ | off — حالت شب (ساعت تهران)
/cleanservice on|off — پاک کردن پیام «عضو شد / رفت»

<b>فیلتر و یادداشت</b>
/filter کلمه جواب (یا روی پیام/عکس ریپلای کن)   /stop کلمه   /filters
/save اسم متن (یا ریپلای)   #اسم یا /get اسم   /notes   /clear اسم
@admin یا /report — خبر دادن به ادمین‌ها در پی‌وی

⚙️ همه‌ی کلیدها یک‌جا: /panel`
function panel(s) {
  const on = v => v ? '✅' : '⬜️'
  const text = `🛡 <b>پنل مدیریت گروه</b>\n\n🧩 کپچا: ${on(s.cap.on)} (${fa(s.cap.min)} دقیقه)\n👋 خوش‌آمد سفارشی: ${on(s.welcome.on)}${s.welcome.text ? '' : ' (متن: /setwelcome)'}\n🌊 ضد فلود: ${on(s.flood.on)} (${fa(s.flood.n)} پیام در ${fa(s.flood.s)} ثانیه → ${{ mute: 'سکوت', kick: 'اخراج', ban: 'بن', warn: 'اخطار' }[s.flood.act]})\n🌙 حالت شب: ${on(s.night.on)} (${fa(s.night.from)} تا ${fa(s.night.to)})\n🧹 پاک کردن ورود و خروج: ${on(s.clean)}\n⚠️ اخطار: ${fa(s.warn.max)} اخطار → ${{ mute: 'سکوت یک‌روزه', kick: 'اخراج', ban: 'بن' }[s.warn.act]}\n🔍 فیلترها: ${fa(Object.keys(s.filters).length)}   📜 قوانین: ${s.rules ? '✅' : '—'}\n\n🔒 قفل‌ها:`
  const rows = [[B(on(s.cap.on) + ' کپچا', 'gh:t:cap'), B(on(s.welcome.on) + ' خوش‌آمد', 'gh:t:wel')], [B(on(s.flood.on) + ' ضد فلود', 'gh:t:flood'), B(on(s.night.on) + ' حالت شب', 'gh:t:night')], [B(on(s.clean) + ' پاک کردن ورود/خروج', 'gh:t:clean')]]
  const ks = Object.keys(LOCKS)
  for (let i = 0; i < ks.length; i += 2) rows.push(ks.slice(i, i + 2).map(k => B((s.locks[k] ? '🔒 ' : '🔓 ') + LOCKS[k], 'gh:l:' + k, s.locks[k] ? 'danger' : undefined)))
  rows.push([3, 5].map(n => B(`⚠️ ${fa(n)} اخطار`, 'gh:w:' + n, s.warn.max === n ? 'success' : undefined)).concat(['mute', 'kick', 'ban'].map(a => B({ mute: '🔇', kick: '👢', ban: '⛔️' }[a], 'gh:wa:' + a, s.warn.act === a ? 'success' : undefined))))
  rows.push([B('📖 راهنمای دستورها', 'gh:help')])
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
  if (cmd === 'ghelp') { await say(env, chat, HELP); return true }
  if (cmd === 'locks') { const l = Object.keys(LOCKS).filter(k => s.locks[k]); await say(env, chat, l.length ? '🔒 قفل‌ها: ' + l.map(k => LOCKS[k]).join('، ') : '🔓 هیچ قفلی روشن نیست.'); return true }
  if (cmd === 'warns' && !m.reply_to_message) { await say(env, chat, `⚠️ تو ${fa(+(await env.CODES.get(`ghw:${chat}:${u.id}`)) || 0)} اخطار داری (از ${fa(s.warn.max)}).`); return true }
  // admins only
  const isA = u.id === ANON || (m.sender_chat && m.sender_chat.id === chat) || await isAdmin(env, chat, u.id)
  if (!isA) { if (cmd !== 'info') { await sayTmp(ctx, chat, 'این دستور مال ادمین‌هاست 🙂', 15000); return true } }
  const [tu, rest] = target(m, arg)
  const need = () => say(env, chat, 'روی پیام آن شخص ریپلای کن (یا آیدی عددی‌اش را بنویس).')
  const by = nm(u)
  switch (cmd) {
    case 'panel': case 'manage': { const v = panel(s); await say(env, chat, v.text, v.rows); return true }
    case 'ban': case 'mute': {
      if (!tu) { await need(); return true }
      const sec = parseDur(rest), r = await act(env, chat, tu.id, cmd, sec)
      await say(env, chat, why(r) ? `❗️ ${why(r)}` : `${ACT_FA[cmd]}: ${link(tu)}${sec ? ` برای ${durFa(sec)}` : ''}` + (rest.replace(/^\s*[\d۰-۹]+\s*\S*/, '').trim() ? `\nدلیل: ${esc(rest.replace(/^\s*[\d۰-۹]+\s*\S*/, '').trim())}` : ''), why(r) ? null : [[B(cmd === 'ban' ? '✅ رفع بن' : '🔊 رفع سکوت', `gh:un:${cmd}:${tu.id}`, 'success')]])
      return true
    }
    case 'unban': case 'unmute': case 'kick': { if (!tu) { await need(); return true }; const r = await act(env, chat, tu.id, cmd); await say(env, chat, why(r) ? `❗️ ${why(r)}` : `${ACT_FA[cmd]}: ${link(tu)}`); return true }
    case 'warn': { if (!tu) { await need(); return true }; if (await isAdmin(env, chat, tu.id)) { await say(env, chat, 'به ادمین‌ها اخطار نمی‌شود 🙂'); return true } await warn(ctx, chat, tu, s, rest, by); return true }
    case 'unwarn': { if (!tu) { await need(); return true }; const n = await warnAdd(env, chat, tu.id, -1); await say(env, chat, `↩️ یک اخطار ${link(tu)} برداشته شد (${fa(n)} از ${fa(s.warn.max)}).`); return true }
    case 'resetwarns': { if (!tu) { await need(); return true }; await env.CODES.delete(`ghw:${chat}:${tu.id}`); await say(env, chat, `🧽 اخطارهای ${link(tu)} پاک شد.`); return true }
    case 'warns': { if (!tu) { await need(); return true }; await say(env, chat, `⚠️ ${link(tu)}: ${fa(+(await env.CODES.get(`ghw:${chat}:${tu.id}`)) || 0)} اخطار از ${fa(s.warn.max)}`); return true }
    case 'info': { const t = tu || u, st = await call(env, 'getChatMember', { chat_id: chat, user_id: t.id }); const S = { creator: '👑 سازنده', administrator: '👮 ادمین', member: '👤 عضو', restricted: '🔇 محدود', left: '🚪 رفته', kicked: '⛔️ بن' }; await say(env, chat, `👤 ${link(t)}\n🆔 <code>${t.id}</code>${t.username ? `\n@${esc(t.username)}` : ''}\nوضعیت: ${S[st && st.ok ? st.result.status : ''] || '—'}\n⚠️ اخطار: ${fa(+(await env.CODES.get(`ghw:${chat}:${t.id}`)) || 0)} از ${fa(s.warn.max)}`); return true }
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
    case 'clear': { const k = String(arg).trim().toLowerCase().replace(/^#/, ''), n = await notesGet(env, chat); if (n[k]) { delete n[k]; await env.CODES.put('ghn:' + chat, JSON.stringify(n)); await say(env, chat, `🗑 #${esc(k)} پاک شد.`) } else await say(env, chat, 'این یادداشت نیست.'); return true }
  }
  return false
}

// ---- buttons ----
export async function ghCb(ctx, c) {
  const d = c.data || ''
  if (!d.startsWith('gh:')) return false
  const { env } = ctx, chat = c.message.chat.id, uid = c.from.id, p = d.split(':')
  const ans = (text, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: text || '', show_alert: !!alert })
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
  if (p[1] === 'help') { await ans(); await say(env, chat, HELP); return true }
  if (p[1] === 'uw') { const n = await warnAdd(env, chat, +p[2], -1); await ans(`اخطار برداشته شد (${fa(n)})`); await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true }
  if (p[1] === 'un') { const r = await act(env, chat, +p[3], p[2] === 'ban' ? 'unban' : 'unmute'); await ans(why(r) || (p[2] === 'ban' ? '✅ رفع بن شد' : '🔊 رفع سکوت شد'), !!why(r)); if (!why(r)) await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true }
  const s = await ghGet(env, chat)
  if (p[1] === 't') { const k = p[2]; if (k === 'cap') s.cap.on = !s.cap.on; else if (k === 'wel') { if (!s.welcome.text) { await ans('اول متن خوش‌آمد را بده: /setwelcome متن', true); return true } s.welcome.on = !s.welcome.on } else if (k === 'flood') s.flood.on = !s.flood.on; else if (k === 'night') s.night.on = !s.night.on; else if (k === 'clean') s.clean = !s.clean }
  else if (p[1] === 'l' && LOCKS[p[2]]) s.locks[p[2]] = !s.locks[p[2]]
  else if (p[1] === 'w') s.warn.max = +p[2] || 3
  else if (p[1] === 'wa' && ['mute', 'kick', 'ban'].includes(p[2])) s.warn.act = p[2]
  else { await ans(); return true }
  await ghSave(env, chat, s); await ans('✅')
  const v = panel(s)
  await call(env, 'editMessageText', { chat_id: chat, message_id: c.message.message_id, text: v.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: v.rows } })
  return true
}
