// Small things that make a group lively, for @v2fallbot:
//  🙏 karma («ممنون» / «+۱» on someone's message) · 💤 AFK · ❤️ automatic reactions · 💬 quote stickers (/q)
//  🔗 word chain · 🎬 emoji movie guess · ⌨️ typing race · 📚 group wiki · 📌 pin archive · 🕸 V2Fall spam network
//  🔐 /checkperms · 👮 /modstats · 🎙 /voicechat
import { isAdmin, memSearch } from './groupbot.js'
import { runChain } from './llm.js'
import { ghGet, ghSave, act, onceC, link, netCount, modDb } from './ghelp.js'
import { proDb } from './gpro.js'
import { load, save, mutate, drop } from './games.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.username)) || 'کاربر').slice(0, 30)
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const now = () => Date.now()
const rid = n => Math.random().toString(36).slice(2, 2 + n)
const MED = ['🥇', '🥈', '🥉']
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
async function tmp(ctx, chat, text, ms = 25000, extra) {
  const r = await say(ctx.env, chat, text, null, extra)
  if (r && r.ok && ctx.waitUntil) ctx.waitUntil(new Promise(res => setTimeout(res, Math.min(ms, 25000))).then(() => call(ctx.env, 'deleteMessage', { chat_id: chat, message_id: r.result.message_id })))
  return r
}
const rp = m => ({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
const P = s => s.pro || {}
const ago = t => { const m = Math.round((now() - t) / 60000); return m < 60 ? fa(Math.max(1, m)) + ' دقیقه' : m < 1440 ? fa(Math.round(m / 60)) + ' ساعت' : fa(Math.round(m / 1440)) + ' روز' }

let XT = false
async function db(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!XT) { await d.prepare('CREATE TABLE IF NOT EXISTS karma (chat INTEGER, uid INTEGER, n TEXT, k INTEGER, PRIMARY KEY (chat, uid))').run(); XT = true }
  return d
}
// a text game is running in this chat (so plain messages are read as answers); a cheap flag in the Cache API
const flagKey = chat => new Request('https://mem.v2fall.internal/tgame/' + chat)
async function flagGet(chat) { try { const h = await caches.default.match(flagKey(chat)); return h ? await h.text() : '' } catch (e) { return '' } }
async function flagSet(chat, v) { try { if (v) await caches.default.put(flagKey(chat), new Response(v, { headers: { 'Cache-Control': 'max-age=900' } })); else await caches.default.delete(flagKey(chat)) } catch (e) {} }

// ================= every group message (after the guards) =================
const THANKS = /^(ممنون+|مرسی+|مچکرم|متشکرم|سپاس|دمت گرم+|دمت گرم داداش|قربونت|قربانت|عالی بود|دستت درد نکنه|thx|thanks|thank you|ty|\+ ?1|\+۱|🙏+|👍+|❤️+)[\s!.؟?]*$/i
const CONGRATS = /(تبریک|مبارک|تولدت|congrat|happy birthday)/i
export async function extraMsg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (!u.id || u.is_bot) return false
  const txt = String(m.text || m.caption || '').trim()
  // 📌 a pinned message goes to the archive channel
  if (m.pinned_message) { const s = await ghGet(env, chat); if (P(s).arch) await call(env, 'forwardMessage', { chat_id: P(s).arch, from_chat_id: chat, message_id: m.pinned_message.message_id }); return false }
  // text games read plain messages
  const fl = await flagGet(chat)
  if (fl && txt && !txt.startsWith('/') && await textGame(ctx, m, fl, txt)) return true
  const jobs = []
  // 💤 AFK: back, or someone talking to an AFK person
  jobs.push(afkCheck(ctx, m, txt))
  const s = await ghGet(env, chat), p = P(s), r = m.reply_to_message
  if ((p.karma || p.react) && r && r.from && !r.from.is_bot && r.from.id !== u.id && txt.length <= 40 && THANKS.test(txt)) {
    if (p.react) jobs.push(call(env, 'setMessageReaction', { chat_id: chat, message_id: r.message_id, reaction: [{ type: 'emoji', emoji: '❤' }] }))
    if (p.karma) jobs.push(karmaAdd(ctx, m, r.from))
  } else if (p.react && txt && CONGRATS.test(txt) && txt.length <= 200) jobs.push(call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '🎉' }] }))
  ctx.waitUntil ? ctx.waitUntil(Promise.all(jobs).catch(() => {})) : await Promise.all(jobs)
  return false
}
// new members known as spammers in two or more of the bot's other groups
export async function extraJoin(ctx, m) {
  const { env } = ctx, chat = m.chat.id, s = await ghGet(env, chat)
  if (!P(s).net) return
  for (const u of m.new_chat_members) {
    if (u.is_bot) continue
    const c = await netCount(env, u.id, chat)
    if (c.n >= 2) { await act(env, chat, u.id, 'ban'); await tmp(ctx, chat, `🕸 ${esc(nm(u))} در ${fa(c.n)} گروه دیگر به‌عنوان اسپمر شناخته شده بود (${esc(String(c.w || '').slice(0, 60))}) و بن شد.`) }
    else if (c.n === 1) await tmp(ctx, chat, `🕸 حواستان باشد: ${link(u)} در یک گروه دیگر به‌عنوان اسپمر گزارش شده.`)
  }
}

// ---- karma ----
async function karmaAdd(ctx, m, to) {
  const { env } = ctx, chat = m.chat.id
  if (!(await onceC(`kr/${chat}/${m.from.id}/${to.id}`, 3600))) return
  const d = await db(env)
  const r = await d.prepare('INSERT INTO karma (chat, uid, n, k) VALUES (?, ?, ?, 1) ON CONFLICT (chat, uid) DO UPDATE SET k = k + 1, n = excluded.n RETURNING k').bind(chat, to.id, nm(to)).first()
  if (r) await tmp(ctx, chat, `🙏 +۱ برای ${link(to)} از ${esc(nm(m.from))} — مجموع: ${fa(r.k)}`, 15000)
}
// ---- AFK ----
async function afkCheck(ctx, m, txt) {
  const { env } = ctx, chat = m.chat.id, u = m.from
  const mine = await env.CODES.get('afk:' + u.id)
  if (mine && !/^\/afk\b/.test(txt)) {
    const a = JSON.parse(mine)
    await env.CODES.delete('afk:' + u.id); if (u.username) await env.CODES.delete('afku:' + u.username.toLowerCase())
    await tmp(ctx, chat, `👋 ${link(u)} برگشت! (${ago(a.t)} نبود)`, 15000)
  }
  const ids = new Set()
  if (m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot && m.reply_to_message.from.id !== u.id) ids.add('afk:' + m.reply_to_message.from.id)
  for (const e of (m.entities || [])) {
    if (e.type === 'text_mention' && e.user) ids.add('afk:' + e.user.id)
    if (e.type === 'mention') ids.add('afku:' + txt.substr(e.offset + 1, e.length - 1).toLowerCase())
  }
  for (const k of [...ids].slice(0, 3)) {
    let v = await env.CODES.get(k)
    if (v && k.startsWith('afku:')) v = await env.CODES.get('afk:' + v)
    if (!v) continue
    const a = JSON.parse(v)
    if (await onceC(`afkn/${chat}/${k}`, 300)) await tmp(ctx, chat, `💤 ${esc(a.n)} الان نیست${a.r ? ': «' + esc(a.r) + '»' : ''} (از ${ago(a.t)} پیش)`, 20000, rp(m))
  }
}

// ================= text games =================
const SENT = ['اینترنت آزاد حق همه‌ی مردم است', 'امروز هوا آفتابی و خیلی دل‌انگیز است', 'کتاب خواندن بهترین سرگرمی دنیاست', 'هر روز یک قدم به هدفت نزدیک‌تر شو', 'دوستان خوب مثل ستاره‌ها هستند', 'چای داغ در شب زمستان می‌چسبد', 'تمرین زیاد آدم را استاد می‌کند', 'شیراز شهر شعر و گل و بلبل است', 'دماوند بلندترین کوه ایران است', 'با هم بودن بهترین هدیه است', 'سرعت تایپ تو چقدر است رفیق', 'ستاره‌ها در شب کویر روشن‌ترند', 'خنده بر هر درد بی‌درمان دواست', 'ماهی را هر وقت از آب بگیری تازه است', 'کار امروز را به فردا میفکن']
const normT = t => String(t || '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u064B-\u065F]/g, '').replace(/[.!؟?،,]/g, '').replace(/\s+/g, ' ').trim()
const lastL = w => { const t = normT(w).replace(/\s/g, ''); let c = t[t.length - 1]; if (c === 'ه' && t.length > 2 && 'اوی'.includes(t[t.length - 2]) === false) c = 'ه'; return c === 'آ' ? 'ا' : c }
const firstL = w => { const c = normT(w)[0]; return c === 'آ' ? 'ا' : c }
async function textGame(ctx, m, fl, txt) {
  const { env } = ctx, chat = m.chat.id, u = m.from
  if (fl === 'ty') {
    let won = null
    const { s } = await mutate(env, 'ty' + chat, s => { if (s.done || normT(txt) !== normT(s.t)) return false; s.done = true; won = Math.max(0.5, (now() - s.at) / 1000); s.w = [u.id, nm(u)]; return 'win' })
    if (!won) return false
    await flagSet(chat, '')
    const cps = Math.round(normT(s.t).length / won * 60)
    await say(env, chat, `⌨️🏆 ${link(u)} اول شد! ${fa(won.toFixed(1))} ثانیه — حدود ${fa(cps)} حرف در دقیقه`, [[B('🔁 دور بعد', 'gy:ty', 'success')]], rp(m))
    await drop(env, 'ty' + chat)
    return true
  }
  if (fl === 'ch') {
    const w = normT(txt)
    if (!/^[\u0600-\u06FF]{2,15}$/.test(w.replace(/\s/g, '')) || w.includes(' ')) return false
    let msg = ''
    const { s, r } = await mutate(env, 'ch' + chat, s => {
      if (now() - s.at > 180e3) { s.end = true; return 'timeout' }
      if (firstL(w) !== s.need) return false
      if (s.used.includes(w)) { msg = 'تکراری'; return 'dup' }
      if (s.lastU === u.id) { msg = 'نوبت'; return 'twice' }
      s.used.push(w); s.used = s.used.slice(-300); s.need = lastL(w); s.lastU = u.id; s.at = now()
      const x = s.sc[u.id] || [nm(u), 0]; x[1]++; s.sc[u.id] = x
      return 'ok'
    })
    if (!s) { await flagSet(chat, ''); return false }
    if (r === false) return false
    if (r === 'timeout') { await chainEnd(ctx, chat, s, true); return true }
    if (r === 'dup') { await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '🤔' }] }); await tmp(ctx, chat, `🔁 «${esc(w)}» قبلاً گفته شده!`, 8000, rp(m)); return true }
    if (r === 'twice') { await tmp(ctx, chat, '✋ دو بار پشت‌سرهم نه؛ بگذار بقیه هم بگویند.', 8000, rp(m)); return true }
    await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] })
    if (s.used.length % 5 === 0) await tmp(ctx, chat, `🔗 ${fa(s.used.length)} کلمه! حرف بعد: <b>${esc(s.need)}</b>`, 15000)
    return true
  }
  return false
}
async function chainEnd(ctx, chat, s, timeout) {
  await flagSet(chat, ''); await drop(ctx.env, 'ch' + chat)
  const l = Object.values(s.sc).sort((a, b) => b[1] - a[1])
  await say(ctx.env, chat, `🔗 <b>زنجیره‌ی کلمه تمام شد</b>${timeout ? ' (۳ دقیقه کسی کلمه‌ی درست نگفت)' : ''}\n${fa(s.used.length)} کلمه گفته شد.\n\n` + (l.slice(0, 8).map((x, i) => `${MED[i] || '▫️'} ${esc(x[0])}: ${fa(x[1])}`).join('\n') || '—'), [[B('🔁 دوباره', 'gy:ch', 'success')]])
}
async function chainStart(ctx, chat) {
  const { env } = ctx
  const w = shuffle(['ایران', 'کتاب', 'دریا', 'آسمان', 'مدرسه', 'باران', 'خورشید', 'کامپیوتر', 'تلگرام', 'پرچم', 'شیراز', 'سیب'])[0]
  const s = { k: 'ch', chat, used: [normT(w)], need: lastL(w), at: now(), sc: {} }
  await save(env, 'ch' + chat, s); await flagSet(chat, 'ch')
  await say(env, chat, `🔗 <b>زنجیره‌ی کلمه</b>\nهر کس کلمه‌ای بگوید که با <b>حرف آخر</b> کلمه‌ی قبلی شروع شود. تکراری قبول نیست؛ هر کلمه یک امتیاز.\n\nکلمه‌ی اول: <b>${esc(w)}</b> ← حرف بعد: <b>${esc(s.need)}</b>\n\nپایان: /stopchain یا ۳ دقیقه سکوت`)
}
async function typingStart(ctx, chat) {
  const { env } = ctx, t = shuffle(SENT.slice())[0]
  await save(env, 'ty' + chat, { k: 'ty', chat, t, at: now(), done: false }); await flagSet(chat, 'ty')
  await say(env, chat, `⌨️ <b>مسابقه‌ی تایپ</b>\nاولین کسی که این جمله را <b>دقیقاً</b> بنویسد می‌برد (کپی نکنید 😄):\n\n<b>${esc(t)}</b>`)
}

// ---- emoji movie (buttons) ----
const MOV = [['🚢🧊💔', 'تایتانیک'], ['🦁👑', 'شیرشاه'], ['🕷🧑', 'مرد عنکبوتی'], ['🧙‍♂️💍🌋', 'ارباب حلقه‌ها'], ['🦖🏝', 'پارک ژوراسیک'], ['🐠🔍', 'در جست‌وجوی نمو'], ['🤖❤️🌱', 'وال-ای'], ['🧊👸❄️', 'یخ‌زده'], ['🏴‍☠️🚢💀', 'دزدان دریایی کارائیب'], ['🦇🃏', 'شوالیه‌ی تاریکی'], ['💊🕶💻', 'ماتریکس'], ['🚀👨‍🚀🕳', 'میان‌ستاره‌ای'], ['🐀👨‍🍳', 'موش سرآشپز'], ['🦈🏖', 'آرواره‌ها'], ['🏃‍♂️🍫🍤', 'فارست گامپ'], ['👽🚲🌕', 'ای.تی.'], ['🧸🤠🚀', 'داستان اسباب‌بازی'], ['🐼🥋', 'پاندای کونگ‌فوکار'], ['🍫🏭', 'چارلی و کارخانه‌ی شکلات‌سازی'], ['🏠🎈👴', 'بالا'], ['🦍🏙', 'کینگ کونگ'], ['⚡👓🧙', 'هری پاتر'], ['🔨⚡', 'ثور'], ['🛡⭐', 'کاپیتان آمریکا'], ['🦎🧔‍♂️🕌', 'مارمولک'], ['👟👦👧', 'بچه‌های آسمان'], ['🍒🚗', 'طعم گیلاس'], ['💍👩‍❤️‍👨⚖️', 'جدایی نادر از سیمین'], ['📺🏙🚐', 'پایتخت'], ['🐄😢', 'گاو'], ['🦸‍♂️🔴🔵', 'سوپرمن'], ['🐝🍯', 'فیلم زنبوری'], ['🏹👧🔥', 'بازی‌های گرسنگی'], ['🧞‍♂️🪔🐒', 'علاءالدین'], ['🐉🗡👑', 'بازی تاج و تخت'], ['🧪👨‍🏫💰', 'بریکینگ بد'], ['🧛‍♂️🌙', 'گرگ و میش'], ['🦸‍♀️⚔️🏝', 'زن شگفت‌انگیز'], ['🐒🌍🔫', 'سیاره‌ی میمون‌ها'], ['🏰👠🎃', 'سیندرلا']]
async function emojiQ(ctx, chat, sc) {
  const { env } = ctx, all = shuffle([...MOV.keys()]), [a] = all, opts = shuffle([a, ...all.slice(1, 4)])
  const no = rid(5), g = { k: 'em', no, chat, a, opts, at: now(), wr: [], sc: sc || {}, n: sc ? Object.values(sc).length : 0, done: false }
  await save(env, 'em' + no, g)
  await say(env, chat, `🎬 <b>حدس فیلم یا سریال</b>\n\n<b>${MOV[a][0]}</b>\n\nاولین جواب درست یک امتیاز؛ هر نفر یک بار.`, [opts.slice(0, 2).map(i => B(MOV[i][1], `gy:em:${no}:${i}`, 'primary')), opts.slice(2).map(i => B(MOV[i][1], `gy:em:${no}:${i}`, 'primary'))])
}

// ---- quote sticker (/q) ----
async function quote(ctx, m) {
  const { env } = ctx, r = m.reply_to_message
  if (!r || !(r.text || r.caption)) { await say(env, m.chat.id, 'روی یک پیام متنی ریپلای کن: /q', null, rp(m)); return }
  const f = r.forward_origin && r.forward_origin.sender_user ? r.forward_origin.sender_user : r.from || {}
  let photo = null
  try { const ph = await call(env, 'getUserProfilePhotos', { user_id: f.id, limit: 1 }); const fid = ph.ok && ph.result.photos[0] && ph.result.photos[0][0].file_id; if (fid) { const fi = await call(env, 'getFile', { file_id: fid }); if (fi.ok) photo = { url: `https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${fi.result.file_path}` } } } catch (e) {}
  const body = { type: 'quote', format: 'webp', backgroundColor: '#1b1429', width: 512, height: 768, scale: 2, messages: [{ entities: r.entities || r.caption_entities || [], avatar: true, from: { id: f.id || 1, name: nm(f), ...(photo ? { photo } : {}) }, text: String(r.text || r.caption).slice(0, 700) }] }
  try {
    const res = await fetch('https://bot.lyo.su/quote/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) })
    const j = await res.json()
    const img = j && j.result && j.result.image
    if (img) {
      const bin = Uint8Array.from(atob(img), c => c.charCodeAt(0))
      const fd = new FormData(); fd.append('chat_id', String(m.chat.id)); fd.append('sticker', new Blob([bin], { type: 'image/webp' }), 'quote.webp')
      if (m.is_topic_message) fd.append('message_thread_id', String(m.message_thread_id))
      const s = await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendSticker`, { method: 'POST', body: fd })).json()
      if (s && s.ok) return
    }
  } catch (e) {}
  await say(env, m.chat.id, `💬 <b>${esc(nm(f))}</b>\n«${esc(String(r.text || r.caption).slice(0, 700))}»`, null, rp(m))
}

// ---- wiki: what the group itself has said about a topic ----
async function wiki(ctx, m, q) {
  const { env } = ctx, chat = m.chat.id
  if (!q) { await say(env, chat, 'مثال: /wiki کانفیگ ایرانسل — از گفتگوهای خود گروه جواب می‌دهم.', null, rp(m)); return }
  const hits = await memSearch(env, chat, q, 0, 25).catch(() => [])
  if (!hits || !hits.length) { await say(env, chat, `📚 درباره‌ی «${esc(q)}» چیزی در گفتگوهای ۹۰ روز اخیر گروه پیدا نکردم.`, null, rp(m)); return }
  const r = await runChain(env, 'You write a short wiki entry in Persian for a Telegram group, using ONLY what its members said (below). Bullet points, max 8 lines, practical; say who said what only when it matters. If the messages do not answer the topic, say so in one line.', [{ role: 'user', content: `Topic: ${q}\n\nMessages:\n` + hits.map(x => `- ${x.n}: ${String(x.t).slice(0, 300)}`).join('\n').slice(0, 9000) }], { role: 'bg', budget: 25000, maxTokens: 600 })
  await say(env, chat, `📚 <b>ویکی گروه: ${esc(q)}</b>\n\n` + esc(String(r && r.answer || 'الان نشد؛ کمی بعد.').replace(/\*\*/g, '').slice(0, 3500)) + `\n\n<i>از ${fa(hits.length)} پیام همین گروه</i>`, null, rp(m))
}

// ---- /checkperms ----
async function checkPerms(ctx, chat) {
  const { env } = ctx
  const me = await call(env, 'getMe', {}), st = me.ok ? await call(env, 'getChatMember', { chat_id: chat, user_id: me.result.id }) : {}
  const r = st && st.ok ? st.result : {}, adm = r.status === 'administrator'
  const ok = k => adm && r[k] ? '✅' : '❌'
  const L = [`🔐 <b>دسترسی‌های ربات در این گروه</b>\n`, `${adm ? '✅' : '❌'} ادمین بودن`,
    `${ok('can_delete_messages')} حذف پیام — ضد اسپم، فحش، قفل‌ها، فلود، حالت شب، /del /purge`,
    `${ok('can_restrict_members')} محدود کردن اعضا — بن، سکوت، اخطار، کپچا، فدراسیون، رأی سکوت`,
    `${ok('can_pin_messages')} سنجاق — /pin و قرعه‌کشی`,
    `${ok('can_invite_users')} دعوت با لینک — درخواست‌های عضویت`,
    `${me.ok && me.result.can_read_all_group_messages ? '✅' : '⚠️'} خواندن همه‌ی پیام‌ها — حافظه، یادگیری گروه، فیلترها، بازی‌های تایپی`]
  if (!adm) L.push('\n👉 ربات را ادمین کن (تنظیمات گروه ← ادمین‌ها ← افزودن ادمین ← v2fallbot).')
  await say(env, chat, L.join('\n'))
}
// ---- /modstats ----
async function modStats(ctx, chat) {
  const d = await modDb(ctx.env)
  const r = d ? ((await d.prepare('SELECT an, act, COUNT(*) n FROM modlog WHERE chat = ? AND t > ? GROUP BY admin, act ORDER BY n DESC').bind(chat, now() - 30 * 864e5).all()).results || []) : []
  if (!r.length) { await say(ctx.env, chat, '👮 در ۳۰ روز گذشته کار مدیریتی‌ای ثبت نشده.'); return }
  const by = {}
  for (const x of r) { const k = x.an; (by[k] = by[k] || { t: 0, l: [] }).t += x.n; by[k].l.push(`${{ ban: '⛔️', kick: '👢', mute: '🔇', warn: '⚠️', unban: '✅', unmute: '🔊', spam: '🤖', bad: '🤬' }[x.act] || x.act}${fa(x.n)}`) }
  await say(ctx.env, chat, '👮 <b>کارهای مدیریتی ۳۰ روز اخیر</b>\n\n' + Object.entries(by).sort((a, b) => b[1].t - a[1].t).map(([n, x], i) => `${MED[i] || '▫️'} ${esc(n)}: ${fa(x.t)} — ${x.l.join(' ')}`).join('\n'))
}

// ================= commands =================
export const EXTRA_CMDS = ['afk', 'karma', 'topkarma', 'q', 'quote', 'chain', 'stopchain', 'typing', 'emojimovie', 'movie', 'wiki', 'setarchive', 'archive', 'checkperms', 'modstats', 'voicechat']
export async function extraCmd(ctx, m, cmd, arg) {
  if (!EXTRA_CMDS.includes(cmd)) return false
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  arg = String(arg || '').trim()
  switch (cmd) {
    case 'afk': {
      const a = { n: nm(u), r: arg.slice(0, 100), t: now() }
      await env.CODES.put('afk:' + u.id, JSON.stringify(a), { expirationTtl: 7 * 86400 })
      if (u.username) await env.CODES.put('afku:' + u.username.toLowerCase(), String(u.id), { expirationTtl: 7 * 86400 })
      await tmp(ctx, chat, `💤 ${link(u)} رفت${arg ? ': «' + esc(arg.slice(0, 100)) + '»' : ''}. هر کس منشنش کند خبر می‌دهم.`, 15000)
      return true
    }
    case 'karma': { const t = m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot ? m.reply_to_message.from : u; const d = await db(env), r = await d.prepare('SELECT k FROM karma WHERE chat = ? AND uid = ?').bind(chat, t.id).first(); await say(env, chat, `🙏 ${link(t)}: ${fa(r ? r.k : 0)} تشکر${r && r.k >= 10 ? ' — کمک‌کننده‌ی گروه 💎' : ''}`, null, rp(m)); return true }
    case 'topkarma': { const d = await db(env), r = (await d.prepare('SELECT n, k FROM karma WHERE chat = ? ORDER BY k DESC LIMIT 10').bind(chat).all()).results || []; await say(env, chat, r.length ? '🙏 <b>کمک‌کننده‌های گروه</b>\n\n' + r.map((x, i) => `${MED[i] || fa(i + 1) + '.'} ${esc(x.n)}: ${fa(x.k)}`).join('\n') : '🙏 هنوز تشکری ثبت نشده. روی پیام کسی که کمکت کرد بنویس «ممنون».'); return true }
    case 'q': case 'quote': await quote(ctx, m); return true
    case 'chain': { if (await flagGet(chat)) { await say(env, chat, 'یک بازی تایپی در جریان است. (/stopchain)'); return true } await chainStart(ctx, chat); return true }
    case 'stopchain': { const s = await load(env, 'ch' + chat); if (s) await chainEnd(ctx, chat, s, false); else { await flagSet(chat, ''); await say(env, chat, 'زنجیره‌ای در جریان نیست.') } return true }
    case 'typing': { if (await flagGet(chat)) { await say(env, chat, 'یک بازی تایپی در جریان است.'); return true } await typingStart(ctx, chat); return true }
    case 'emojimovie': case 'movie': await emojiQ(ctx, chat); return true
    case 'wiki': await wiki(ctx, m, arg); return true
  }
  // admins
  if (!(await isAdmin(env, chat, u.id)) && !(m.sender_chat && m.sender_chat.id === chat)) { await tmp(ctx, chat, 'این دستور مال ادمین‌هاست 🙂', 15000); return true }
  switch (cmd) {
    case 'checkperms': await checkPerms(ctx, chat); return true
    case 'modstats': await modStats(ctx, chat); return true
    case 'setarchive': {
      const s = await ghGet(env, chat)
      if (/^(off|خاموش)$/i.test(arg)) { s.pro.arch = ''; await ghSave(env, chat, s); await say(env, chat, '📌 آرشیو خاموش شد.'); return true }
      const ch = (arg.match(/@[\w]{4,}|-100\d+/) || [])[0]
      if (!ch) { await say(env, chat, 'مثال: <code>/setarchive @mychannel</code> — هر پیامی که پین شود (یا با /archive) در آن کانال ذخیره می‌شود. ربات باید ادمین کانال باشد.'); return true }
      const t = await call(env, 'sendMessage', { chat_id: ch, text: `📌 آرشیو پیام‌های مهم «${String(m.chat.title || 'گروه')}» از اینجا شروع شد.` })
      if (!t.ok) { await say(env, chat, '❗️ ربات نمی‌تواند در آن کانال بنویسد؛ اول ادمینش کن.'); return true }
      s.pro.arch = ch; await ghSave(env, chat, s); await say(env, chat, `📌 از این به بعد پیام‌های پین‌شده در ${esc(ch)} آرشیو می‌شوند.`); return true
    }
    case 'archive': { const s = await ghGet(env, chat); if (!P(s).arch || !m.reply_to_message) { await say(env, chat, P(s).arch ? 'روی پیام ریپلای کن: /archive' : 'اول کانال آرشیو: <code>/setarchive @کانال</code>'); return true } const r = await call(env, 'forwardMessage', { chat_id: P(s).arch, from_chat_id: chat, message_id: m.reply_to_message.message_id }); await tmp(ctx, chat, r.ok ? '📌 آرشیو شد.' : 'نشد.', 10000); return true }
    case 'voicechat': {
      const mm = arg.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).match(/^(\d{1,2}):(\d{2})\s*([\s\S]*)$/)
      if (!mm || +mm[1] > 23 || +mm[2] > 59) { await say(env, chat, 'مثال: <code>/voicechat 21:30 گپ هفتگی</code> — ۱۰ دقیقه قبل و سر وقت خبر می‌دهم (ساعت تهران).'); return true }
      const t = new Date(now() + 3.5 * 3600e3); t.setUTCHours(+mm[1], +mm[2], 0, 0); let at = t.getTime() - 3.5 * 3600e3; if (at <= now()) at += 86400e3
      const topic = esc(mm[3].trim().slice(0, 120)), d = await proDb(env)
      const pre = { k: 'html', t: `🎙 <b>ویس‌چت ۱۰ دقیقه‌ی دیگر شروع می‌شود</b>${topic ? '\nموضوع: ' + topic : ''}\nآماده باشید! 🎧` }, go = { k: 'html', t: `🎙🔴 <b>ویس‌چت شروع شد!</b>${topic ? '\nموضوع: ' + topic : ''}\nبالای گروه روی «پیوستن» بزنید.` }
      if (at - 10 * 60e3 > now()) await d.prepare('INSERT INTO sched (chat, kind, hm, every, next, body, by) VALUES (?, \'o\', \'\', 0, ?, ?, ?)').bind(chat, at - 10 * 60e3, JSON.stringify(pre), u.id).run()
      await d.prepare('INSERT INTO sched (chat, kind, hm, every, next, body, by) VALUES (?, \'o\', \'\', 0, ?, ?, ?)').bind(chat, at, JSON.stringify(go), u.id).run()
      const r = await say(env, chat, `🎙 <b>ویس‌چت</b> ساعت ${fa(mm[1])}:${fa(mm[2])}${topic ? '\nموضوع: ' + topic : ''}\nده دقیقه قبل و سر وقت خبر می‌دهم.`)
      if (r && r.ok) await call(env, 'pinChatMessage', { chat_id: chat, message_id: r.result.message_id, disable_notification: true })
      return true
    }
  }
  return false
}

// ================= buttons =================
export async function extraCb(ctx, c) {
  const d = c.data || ''
  if (!d.startsWith('gy:')) return false
  const { env } = ctx, chat = c.message.chat.id, uid = c.from.id, p = d.split(':')
  const ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (p[1] === 'ch') { await ans(); if (!(await flagGet(chat))) await chainStart(ctx, chat); return true }
  if (p[1] === 'ty') { await ans(); if (!(await flagGet(chat))) await typingStart(ctx, chat); return true }
  if (p[1] === 'em') {
    const no = p[2], pick = +p[3]
    let msg = ''
    const { s: g, r } = await mutate(env, 'em' + no, g => {
      if (g.done) { msg = 'تمام شد.'; return false }
      if (g.wr.includes(uid)) { msg = 'یک بار جواب دادی 😅'; return false }
      if (pick !== g.a) { g.wr.push(uid); return 'wrong' }
      g.done = true; const x = g.sc[uid] || [nm(c.from), 0]; x[1]++; g.sc[uid] = x; return 'win'
    })
    if (!g) { await ans('تمام شد.'); return true }
    if (r === false) { await ans(msg); return true }
    if (r === 'wrong') { await ans('❌ نه!'); return true }
    await ans('✅ آفرین!')
    const lb = Object.values(g.sc).sort((a, b) => b[1] - a[1]).slice(0, 5)
    await call(env, 'editMessageText', { chat_id: chat, message_id: c.message.message_id, parse_mode: 'HTML', text: `🎬 <b>${MOV[g.a][0]}</b> = <b>${esc(MOV[g.a][1])}</b>\n✅ ${esc(nm(c.from))} درست گفت!\n\n📊 ` + lb.map((x, i) => `${MED[i] || '▫️'} ${esc(x[0])} ${fa(x[1])}`).join('   '), reply_markup: { inline_keyboard: [[B('🎬 بعدی', 'gy:en:' + no, 'success')]] } })
    return true
  }
  if (p[1] === 'en') { const g = await load(env, 'em' + p[2]); await ans(); if (g && g.done && !g.next) { g.next = 1; await save(env, 'em' + p[2], g); await emojiQ(ctx, chat, g.sc) } return true }
  await ans(); return true
}
