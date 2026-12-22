// /id and /whois: everything the Bot API can tell about a person, group, channel, forwarded message, sticker or file,
// plus things few bots show: the data centre of the account (from its profile photo's file id), an estimate of when the
// account was made (from the size of the numeric id), and the names and usernames the bot has seen it use.
import { isAdmin } from './groupbot.js'
const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.title || u.username)) || '—').slice(0, 60)
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}

// ---- the data centre a file lives in: Bot API file ids are base64url with zero-run compression; bytes 4..7 = dc id ----
export function dcOf(fileId) {
  try {
    const b = atob(String(fileId).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(fileId.length / 4) * 4, '='))
    const raw = []
    for (let i = 0; i < b.length; i++) { const c = b.charCodeAt(i); if (c === 0 && i + 1 < b.length) { for (let k = 0; k < b.charCodeAt(i + 1); k++) raw.push(0); i++ } else raw.push(c) }
    const dc = raw[4] | (raw[5] << 8) | (raw[6] << 16) | (raw[7] << 24)
    return dc >= 1 && dc <= 5 ? dc : 0
  } catch (e) { return 0 }
}
const DC = { 1: '🇺🇸 میامی (DC1)', 2: '🇳🇱 آمستردام (DC2)', 3: '🇺🇸 میامی (DC3)', 4: '🇳🇱 آمستردام (DC4)', 5: '🇸🇬 سنگاپور (DC5)' }

// ---- when an account was made, roughly, from its id (ids grow over time; points from public observations) ----
const PTS = [[1e6, 2013.6], [1e7, 2014.0], [1e8, 2015.0], [2e8, 2016.2], [3e8, 2016.9], [4e8, 2017.5], [5e8, 2018.0], [7e8, 2018.8], [9e8, 2019.4], [1e9, 2019.7], [1.2e9, 2020.2], [1.5e9, 2020.9], [1.8e9, 2021.3], [2.1e9, 2021.7], [5e9, 2021.95], [5.5e9, 2022.55], [6e9, 2023.2], [6.5e9, 2023.8], [7e9, 2024.2], [7.5e9, 2024.8], [8e9, 2025.3], [8.5e9, 2025.9]]
export function ageOf(id) {
  if (!(id > 0)) return ''
  let y
  if (id <= PTS[0][0]) y = PTS[0][1]
  else if (id >= PTS[PTS.length - 1][0]) y = PTS[PTS.length - 1][1] + (id - PTS[PTS.length - 1][0]) / 1e9 * 1.2
  else for (let i = 1; i < PTS.length; i++) if (id <= PTS[i][0]) { const [a, ya] = PTS[i - 1], [b, yb] = PTS[i]; y = ya + (yb - ya) * (id - a) / (b - a); break }
  if (id > 2.15e9 && id < 5e9) return ''
  const yr = Math.floor(y), mo = Math.min(12, Math.max(1, Math.round((y - yr) * 12) + 1))
  const d = new Date(Date.UTC(yr, mo - 1, 15))
  const fm = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'long' }).format(d)
  const years = (Date.now() - d.getTime()) / (365.25 * 864e5)
  return `${fm} (حدود ${fa(Math.max(0, Math.round(years * 10) / 10))} سال پیش، تخمینی)`
}

// ---- names and usernames seen in groups ----
let NT = false
async function ndb(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!NT) { await d.prepare('CREATE TABLE IF NOT EXISTS uname (uid INTEGER, n TEXT, un TEXT, t INTEGER, PRIMARY KEY (uid, n, un))').run(); NT = true }
  return d
}
export async function nameSeen(env, u) {
  if (!u || !u.id || u.is_bot) return
  const n = [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 64), un = (u.username || '').toLowerCase(), key = new Request(`https://mem.v2fall.internal/un/${u.id}`)
  try { const h = await caches.default.match(key); if (h && (await h.text()) === n + '|' + un) return } catch (e) {}
  const d = await ndb(env)
  if (d) await d.prepare('INSERT OR IGNORE INTO uname (uid, n, un, t) VALUES (?, ?, ?, ?)').bind(u.id, n, un, Date.now()).run().catch(() => {})
  try { await caches.default.put(key, new Response(n + '|' + un, { headers: { 'Cache-Control': 'max-age=86400' } })) } catch (e) {}
}
async function history(env, uid) {
  const d = await ndb(env)
  if (!d) return []
  return ((await d.prepare('SELECT n, un, t FROM uname WHERE uid = ? ORDER BY t').bind(uid).all().catch(() => ({}))).results || [])
}
const when = t => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Tehran' }).format(new Date(t))

// ---- cards ----
async function userCard(env, u, here, showHist) {
  const L = [`👤 <b>${esc(nm(u))}</b>${u.is_bot ? ' 🤖 ربات' : ''}`, `🆔 <code>${u.id}</code>`]
  if (u.username) L.push(`🔗 @${esc(u.username)}`)
  if (u.is_premium) L.push('⭐ تلگرام پرمیوم دارد')
  if (u.language_code) L.push(`🌐 زبان اپ: ${esc(u.language_code)}`)
  const [ph, full] = await Promise.all([call(env, 'getUserProfilePhotos', { user_id: u.id, limit: 1 }), call(env, 'getChat', { chat_id: u.id })])
  const f = full && full.ok ? full.result : null
  if (ph && ph.ok) {
    L.push(`🖼 عکس پروفایل: ${fa(ph.result.total_count)}`)
    const p = ph.result.photos[0]
    const dc = p && dcOf(p[p.length - 1].file_id)
    if (dc) L.push(`🏢 دیتاسنتر حساب: ${DC[dc]}`)
  }
  const age = !u.is_bot && ageOf(u.id)
  if (age) L.push(`📅 ساخت حساب: ${age}`)
  if (f) {
    if (f.bio) L.push(`📝 بیو: ${esc(f.bio.slice(0, 200))}`)
    if (f.birthdate) L.push(`🎂 تولد: ${fa(f.birthdate.day)}/${fa(f.birthdate.month)}${f.birthdate.year ? '/' + fa(f.birthdate.year) : ''} (میلادی)`)
    if (f.personal_chat) L.push(`📢 کانال شخصی: ${f.personal_chat.username ? '@' + esc(f.personal_chat.username) : esc(f.personal_chat.title || '')} (<code>${f.personal_chat.id}</code>)`)
    if (f.business_intro || f.business_location) L.push('💼 حساب بیزینس')
    if (f.has_private_forwards) L.push('🔒 فورواردهایش لینک به حسابش نمی‌دهد')
  }
  if (here && here < 0) {
    const st = await call(env, 'getChatMember', { chat_id: here, user_id: u.id })
    const S = { creator: '👑 سازنده', administrator: '👮 ادمین', member: '👤 عضو', restricted: '🔇 محدود', left: '🚪 بیرون', kicked: '⛔️ بن' }
    if (st && st.ok) L.push(`👥 در این گروه: ${S[st.result.status] || st.result.status}${st.result.custom_title ? ' «' + esc(st.result.custom_title) + '»' : ''}${st.result.until_date ? ' تا ' + when(st.result.until_date * 1000) : ''}`)
  }
  const h = showHist ? await history(env, u.id) : []
  if (h.length > 1) L.push('🕓 <b>اسم‌ها و یوزرنیم‌هایی که دیده‌ام</b>:\n' + h.slice(-8).map(x => `   • ${esc(x.n || '—')}${x.un ? ' (@' + esc(x.un) + ')' : ''} — ${when(x.t)}`).join('\n'))
  L.push(`🔗 لینک مستقیم: <a href="tg://user?id=${u.id}">باز کردن پروفایل</a>`)
  return L.join('\n')
}
async function chatCard(env, c) {
  const r = await call(env, 'getChat', { chat_id: c.id || c })
  const x = r && r.ok ? r.result : c
  if (!x || !x.id) return '❓ پیدا نشد (اگر خصوصی است، ربات باید عضوش باشد).'
  const T = { channel: '📢 کانال', supergroup: '👥 سوپرگروه', group: '👥 گروه', private: '👤 کاربر' }
  const L = [`${T[x.type] || x.type} <b>${esc(nm(x))}</b>`, `🆔 <code>${x.id}</code>`]
  if (x.username) L.push(`🔗 @${esc(x.username)}`)
  const n = await call(env, 'getChatMemberCount', { chat_id: x.id })
  if (n && n.ok) L.push(`👥 اعضا: ${fa(n.result)}`)
  if (x.photo) { const dc = dcOf(x.photo.big_file_id); if (dc) L.push(`🏢 دیتاسنتر: ${DC[dc]}`) }
  if (x.description) L.push(`📝 ${esc(x.description.slice(0, 250))}`)
  if (x.linked_chat_id) L.push(`🔗 گروه/کانال متصل: <code>${x.linked_chat_id}</code>`)
  if (x.is_forum) L.push('🗂 تاپیک‌دار')
  if (x.slow_mode_delay) L.push(`🐢 حالت آهسته: ${fa(x.slow_mode_delay)} ثانیه`)
  if (x.has_protected_content) L.push('🔒 کپی و فوروارد بسته است')
  if (x.join_by_request) L.push('🛂 عضویت با درخواست')
  if (x.message_auto_delete_time) L.push(`⏳ پاک شدن خودکار پیام‌ها: ${fa(Math.round(x.message_auto_delete_time / 3600))} ساعت`)
  return L.join('\n')
}
function mediaCard(m) {
  const L = []
  const sz = b => b > 1048576 ? fa((b / 1048576).toFixed(1)) + ' مگابایت' : fa(Math.ceil((b || 0) / 1024)) + ' کیلوبایت'
  if (m.sticker) {
    const s = m.sticker
    L.push(`🎭 <b>استیکر</b> ${s.emoji || ''}${s.is_animated ? ' (متحرک)' : s.is_video ? ' (ویدیویی)' : ''}`)
    if (s.set_name) L.push(`📦 پک: <code>${esc(s.set_name)}</code> — t.me/addstickers/${esc(s.set_name)}`)
    if (s.custom_emoji_id) L.push(`✨ آیدی ایموجی پرمیوم: <code>${s.custom_emoji_id}</code>`)
    L.push(`🆔 file_id: <code>${esc(s.file_id)}</code>`)
    const dc = dcOf(s.file_id); if (dc) L.push(`🏢 ${DC[dc]}`)
  }
  const f = m.photo ? m.photo[m.photo.length - 1] : m.video || m.animation || m.document || m.audio || m.voice || m.video_note
  if (f) {
    const k = m.photo ? '🖼 عکس' : m.video ? '🎬 ویدیو' : m.animation ? '🎞 گیف' : m.audio ? '🎵 صوت' : m.voice ? '🎤 ویس' : m.video_note ? '⭕ ویدیو مسیج' : '📄 فایل'
    L.push(`${k}${f.file_name ? ' «' + esc(f.file_name) + '»' : ''}`)
    if (f.file_size) L.push(`📦 حجم: ${sz(f.file_size)}`)
    if (f.width) L.push(`📐 ${fa(f.width)}×${fa(f.height)}`)
    if (f.duration) L.push(`⏱ ${fa(Math.floor(f.duration / 60))}:${String(f.duration % 60).padStart(2, '0')}`)
    if (f.mime_type) L.push(`🧾 ${esc(f.mime_type)}`)
    L.push(`🆔 file_id: <code>${esc(f.file_id)}</code>`)
    const dc = dcOf(f.file_id); if (dc) L.push(`🏢 فایل روی ${DC[dc]}`)
  }
  const ce = (m.entities || m.caption_entities || []).filter(e => e.type === 'custom_emoji')
  if (ce.length) { const t = m.text || m.caption || ''; L.push('✨ <b>ایموجی‌های پرمیوم</b>:\n' + ce.slice(0, 30).map(e => `   ${t.substr(e.offset, e.length)} <code>${e.custom_emoji_id}</code>`).join('\n')) }
  return L.join('\n')
}
function originCard(o) {
  if (!o) return ''
  const t = o.date ? when(o.date * 1000) + ' ' + new Date(o.date * 1000 + 3.5 * 3600e3).toISOString().slice(11, 16) : ''
  if (o.type === 'user') return `↪️ <b>فوروارد از</b> ${esc(nm(o.sender_user))} — <code>${o.sender_user.id}</code>${t ? '\n🕒 پیام اصلی: ' + t : ''}`
  if (o.type === 'hidden_user') return `↪️ <b>فوروارد از</b> ${esc(o.sender_user_name)} (حسابش را مخفی کرده؛ آیدی در دسترس نیست)${t ? '\n🕒 پیام اصلی: ' + t : ''}`
  if (o.type === 'chat') return `↪️ <b>فوروارد از گروه</b> ${esc(nm(o.sender_chat))} — <code>${o.sender_chat.id}</code>${t ? '\n🕒 ' + t : ''}`
  if (o.type === 'channel') return `↪️ <b>فوروارد از کانال</b> ${esc(nm(o.chat))} — <code>${o.chat.id}</code>\n📨 شماره‌ی پیام: ${o.message_id}${o.chat.username ? ` — t.me/${esc(o.chat.username)}/${o.message_id}` : ''}${o.author_signature ? '\n✍️ ' + esc(o.author_signature) : ''}${t ? '\n🕒 ' + t : ''}`
  return ''
}
const msgLink = (chat, mid) => chat.username ? `https://t.me/${chat.username}/${mid}` : String(chat.id).startsWith('-100') ? `https://t.me/c/${String(chat.id).slice(4)}/${mid}` : ''

// /id, /whois, «آیدی»: on a reply, a forwarded message, @username, a numeric id, or yourself
export async function whois(ctx, m, arg) {
  const { env } = ctx, chat = m.chat, r = m.reply_to_message
  // earlier names and usernames are private: only a group's admins see them (and anyone sees their own)
  const viewer = m.from || {}
  const adm = chat.type !== 'private' && (viewer.id === 1087968824 || (m.sender_chat && m.sender_chat.id === chat.id) || await isAdmin(env, chat.id, viewer.id))
  const hist = u => adm || (u && u.id === viewer.id)
  arg = String(arg || '').trim()
  const parts = []
  if (r) {
    if (r.forward_origin) parts.push(originCard(r.forward_origin))
    if (r.sender_chat && r.sender_chat.id !== chat.id) parts.push(await chatCard(env, r.sender_chat))
    else if (r.from) parts.push(await userCard(env, r.from, chat.id, hist(r.from)))
    if (r.forward_origin && r.forward_origin.type === 'user') parts.push(await userCard(env, r.forward_origin.sender_user, chat.id, hist(r.forward_origin.sender_user)))
    if (r.forward_origin && r.forward_origin.type === 'channel') parts.push(await chatCard(env, r.forward_origin.chat))
    const md = mediaCard(r); if (md) parts.push(md)
    const ln = msgLink(chat, r.message_id)
    parts.push(`💬 شماره‌ی پیام: <code>${r.message_id}</code>${ln ? ' — ' + ln : ''}`)
  } else if (/^@?[a-z][\w]{3,}$/i.test(arg) || /^-?\d{5,}$/.test(arg)) {
    const id = /^-?\d+$/.test(arg) ? +arg : '@' + arg.replace(/^@/, '')
    const g = await call(env, 'getChat', { chat_id: id })
    if (g && g.ok && g.result.type === 'private') parts.push(await userCard(env, Object.assign({ id: g.result.id, first_name: g.result.first_name, last_name: g.result.last_name, username: g.result.username }), chat.id, adm))
    else if (g && g.ok) parts.push(await chatCard(env, g.result))
    else parts.push(`❓ «${esc(arg)}» پیدا نشد. ربات فقط کانال‌ها، گروه‌ها و ربات‌های عمومی را با یوزرنیم پیدا می‌کند، و آدم‌ها را وقتی قبلاً با ربات حرف زده باشند. راه مطمئن: روی پیامش ریپلای کن یا پیامش را برای ربات فوروارد کن و رویش ریپلای کن /id.`)
  } else {
    parts.push(await userCard(env, m.from, chat.id, true))
    if (chat.type !== 'private') parts.push(`👥 این گروه: <code>${chat.id}</code>${chat.username ? ' — @' + esc(chat.username) : ''}`)
  }
  const text = parts.filter(Boolean).join('\n\n').slice(0, 4000)
  const rr = await call(env, 'sendMessage', { chat_id: chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true }, ...(m.is_topic_message ? { message_thread_id: m.message_thread_id } : {}) })
  if (rr && !rr.ok) await call(env, 'sendMessage', { chat_id: chat.id, text: text.replace(/<[^>]+>/g, ''), link_preview_options: { is_disabled: true } })
}
