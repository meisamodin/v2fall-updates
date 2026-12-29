// More group moderation for @v2fallbot, beyond what GroupHelp does:
//  - every ban / mute / kick / warn is kept with its reason, who did it and until when (D1 «pun»); the person gets a
//    private message with the reason and how long; /why («چرا» on a reply) shows the reason of someone's restriction,
//    /history («سابقه») their last actions; lifting a mute or ban says what it was for
//  - delete-and-act (/dban /dmute /dkick /dwarn: the message replied to is removed too) and silent acts (/sban /smute
//    /skick: no message in the group, only the log)
//  - /nomedia («بدون رسانه»): text only for one person, /media gives it back
//  - /lockgroup [time] («بستن گروه ۲ ساعت»): nobody but admins may write, opened again by itself; /unlockgroup
//  - bot moderators (/mod «مدیر کردن», /unmod, /mods): people who may mute, warn, kick and delete without being
//    Telegram admins — the group's owner decides who
//  - /checks username photo: a newcomer without a username or a profile photo stays muted until they have one, with a
//    «I've done it» button
//  - /maxlen N: messages longer than N characters are removed (non-admins)
//  - /kickme («خروج من»): leave by yourself
// Everything here is off until an admin uses it.
import { act, ACT_FA, why, link, ghGet, ghSave, modDb, modRec } from './ghelp.js'
import { isAdmin, seeImage } from './groupbot.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.username)) || 'کاربر').slice(0, 30)
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const now = () => Date.now()
const ANON = 1087968824

async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return { ok: false, description: String(e) } }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))

export const MOD_CMDS = ['tagme', 'dnd', 'addcmd', 'delcmd', 'cmds', 'magic', 'linkallow', 'autodel', 'nsfw', 'unpinchannel', 'why', 'history', 'dban', 'dmute', 'dkick', 'dwarn', 'sban', 'smute', 'skick', 'nomedia', 'media', 'lockgroup', 'unlockgroup', 'kickme', 'mod', 'unmod', 'mods', 'checks', 'maxlen']
const FA_MOD = { 'چرا': 'why', 'علت': 'why', 'دلیل سکوت': 'why', 'سابقه': 'history', 'بن و پاک': 'dban', 'سکوت و پاک': 'dmute', 'اخراج و پاک': 'dkick', 'اخطار و پاک': 'dwarn', 'بن بی‌صدا': 'sban', 'سکوت بی‌صدا': 'smute', 'بدون رسانه': 'nomedia', 'رسانه آزاد': 'media', 'آزادی رسانه': 'media', 'بستن گروه': 'lockgroup', 'قفل گروه': 'lockgroup', 'باز کردن گروه': 'unlockgroup', 'بازکردن گروه': 'unlockgroup', 'خروج من': 'kickme', 'مدیر کردن': 'mod', 'ترفیع': 'mod', 'عزل': 'unmod', 'برکناری': 'unmod', 'مدیران ربات': 'mods', 'دستورها': 'cmds' }
// everyday words («چرا»، «سابقه») count only alone, so a sentence that starts with them is left alone
const EXACT = new Set(['cmds', 'why', 'history', 'kickme', 'mods', 'unlockgroup', 'media', 'unmod'])
const FA_KEYS = Object.keys(FA_MOD).sort((a, b) => b.length - a.length)
// a Persian word as one of these commands: [cmd, rest]
export function faMod(text) {
  const t = String(text || '').trim().replace(/\u200c/g, '‌')
  for (const w of FA_KEYS) if (t === w || (!EXACT.has(FA_MOD[w]) && t.startsWith(w + ' '))) return [FA_MOD[w], t.slice(w.length).trim()]
  return null
}
// what a bot moderator (not a Telegram admin) may do
export const MOD_OK = new Set(['mute', 'unmute', 'warn', 'unwarn', 'warns', 'del', 'kick', 'info', 'why', 'history', 'dmute', 'dwarn', 'dkick', 'smute', 'nomedia', 'media'])
// these need a reply (or an id), as the ghelp ones
const NEED_TARGET = new Set(['why', 'history', 'dban', 'dmute', 'dkick', 'dwarn', 'sban', 'smute', 'skick', 'nomedia', 'media', 'mod', 'unmod'])

let T = false
async function db(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!T) {
    await d.batch([
      d.prepare('CREATE TABLE IF NOT EXISTS pun (chat INTEGER, uid INTEGER, act TEXT, reason TEXT, by_id INTEGER, by_n TEXT, until INTEGER, at INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS pun_cu ON pun(chat, uid, at)'),
      d.prepare('CREATE TABLE IF NOT EXISTS glock (chat INTEGER PRIMARY KEY, until INTEGER, perms TEXT)'),
      d.prepare('CREATE TABLE IF NOT EXISTS tagme (uid INTEGER PRIMARY KEY, uname TEXT)'),
      d.prepare('CREATE TABLE IF NOT EXISTS tagdnd (uid INTEGER PRIMARY KEY, a INTEGER, b INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS tagq (uid INTEGER, at INTEGER, t TEXT)'),
      d.prepare('CREATE TABLE IF NOT EXISTS adel (chat INTEGER, mid INTEGER, at INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS adel_at ON adel(at)'),
    ])
    T = true
  }
  return d
}

// keep one action with its reason (D1, never KV)
export async function punRec(env, chat, uid, what, reason, by, secs) {
  try { const d = await db(env); if (d) await d.prepare('INSERT INTO pun (chat, uid, act, reason, by_id, by_n, until, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(chat, uid, what, String(reason || '').slice(0, 300), by ? by.id || 0 : 0, by ? nm(by) : '🤖 خودکار', secs ? now() + secs * 1000 : 0, now()).run() } catch (e) {}
}
async function punLast(env, chat, uid, acts) {
  try { const d = await db(env); return d && await d.prepare(`SELECT * FROM pun WHERE chat = ? AND uid = ? AND act IN (${acts.map(() => '?').join(',')}) ORDER BY at DESC LIMIT 1`).bind(chat, uid, ...acts).first() } catch (e) { return null }
}
async function punList(env, chat, uid) {
  try { const d = await db(env); const r = d && await d.prepare('SELECT * FROM pun WHERE chat = ? AND uid = ? ORDER BY at DESC LIMIT 10').bind(chat, uid).all(); return (r && r.results) || [] } catch (e) { return [] }
}
const durFa = s => s >= 86400 ? fa(Math.round(s / 86400)) + ' روز' : s >= 3600 ? fa(Math.round(s / 3600)) + ' ساعت' : fa(Math.max(1, Math.round(s / 60))) + ' دقیقه'
const ACT_N = { ban: '⛔️ بن', mute: '🔇 سکوت', kick: '👢 اخراج', warn: '⚠️ اخطار', nomedia: '🖼 بدون رسانه', unmute: '🔊 آزاد', unban: '✅ رفع بن', media: '🖼 رسانه آزاد' }
const ago = t => { const s = Math.max(0, (now() - t) / 1000); return s < 3600 ? fa(Math.max(1, Math.round(s / 60))) + ' دقیقه پیش' : s < 86400 ? fa(Math.round(s / 3600)) + ' ساعت پیش' : fa(Math.round(s / 86400)) + ' روز پیش' }

// the person hears what happened and why, in private (when they have started the bot; otherwise nothing happens)
export async function punDM(env, uid, title, what, reason, secs) {
  const w = { ban: 'از گروه بن شدی', mute: 'در گروه سکوت شدی', kick: 'از گروه اخراج شدی', warn: 'در گروه اخطار گرفتی', nomedia: 'در گروه فقط می‌توانی متن بفرستی' }[what]
  if (!w) return
  await call(env, 'sendMessage', { chat_id: uid, parse_mode: 'HTML', text: `ℹ️ ${w}: <b>${esc(title || 'گروه')}</b>` + (secs ? `\n⏳ مدت: ${durFa(secs)}` : '') + (reason ? `\n📝 دلیل: ${esc(reason)}` : '') + '\n\nاگر فکر می‌کنی اشتباه شده، به ادمین‌های گروه پیام بده.' })
}

// «۲ ساعت فحش داد» → [7200, 'فحش داد']
function durAndReason(a) {
  const t = String(a || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim()
  const m = t.match(/^(\d+)\s*(m|min|دقیقه|د|h|ساعت|س|d|روز|ر|w|هفته)?\s*(.*)$/is)
  if (!m) return [0, t]
  const n = +m[1], u = (m[2] || 'm').toLowerCase()
  const sec = /^(h|ساعت|س)$/.test(u) ? 3600 : /^(d|روز|ر)$/.test(u) ? 86400 : /^(w|هفته)$/.test(u) ? 604800 : 60
  return [Math.min(n * sec, 366 * 86400), m[3].trim()]
}
function target(m, arg) {
  const r = m.reply_to_message
  if (r && r.from && r.from.id !== ANON && !(r.sender_chat && r.sender_chat.id !== m.chat.id)) return [r.from, arg]
  const tm = (m.entities || []).find(e => e.type === 'text_mention')
  if (tm) return [tm.user, String(arg).replace(/^\S+\s*/, '')]
  const id = String(arg).match(/^(\d{5,15})\b\s*(.*)$/s)
  if (id) return [{ id: +id[1], first_name: id[1] }, id[2]]
  return [null, arg]
}

// an admin, or one of the group's bot moderators for what they may do
export async function isStaff(env, chat, uid, cmd) {
  if (await isAdmin(env, chat, uid)) return true
  if (cmd && !MOD_OK.has(cmd)) return false
  const s = await ghGet(env, chat)
  return (s.mods || []).includes(uid)
}

const MEDIA_ONLY = { can_send_messages: true, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false, can_add_web_page_previews: false }
const ALL = Object.fromEntries(Object.keys(MEDIA_ONLY).map(k => [k, true]))
const CLOSED = Object.fromEntries(Object.keys(MEDIA_ONLY).map(k => [k, false]))

export async function modCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (!MOD_CMDS.includes(cmd)) return false
  if (cmd === 'kickme') {
    if (await isAdmin(env, chat, u.id)) { await say(env, chat, 'ادمین که نمی‌تواند خودش را اخراج کند 🙂'); return true }
    const r = await act(env, chat, u.id, 'kick')
    await say(env, chat, why(r) ? `❗️ ${why(r)}` : `👋 ${link(u)} خودش رفت.`); return true
  }
  if (cmd === 'dnd') { // quiet hours for the mention alerts (/tagme): held and sent together when they end
    const d = await db(env); if (!d) return true
    const a = String(arg || '').replace(/[۰-۹]/g, x => '۰۱۲۳۴۵۶۷۸۹'.indexOf(x)), mm = a.match(/(\d{1,2})\s*(?:-|تا|to)\s*(\d{1,2})/)
    if (/\b(off|خاموش)\b/.test(a)) await d.prepare('DELETE FROM tagdnd WHERE uid = ?').bind(u.id).run()
    else if (mm && +mm[1] < 24 && +mm[2] < 24 && mm[1] !== mm[2]) await d.prepare('INSERT OR REPLACE INTO tagdnd (uid, a, b) VALUES (?, ?, ?)').bind(u.id, +mm[1], +mm[2]).run()
    else if (!a.trim()) await d.prepare('INSERT OR REPLACE INTO tagdnd (uid, a, b) VALUES (?, 23, 8)').bind(u.id).run()
    else { await say(env, chat, '🌙 بنویس: <code>/dnd 23-8</code> (از ساعت ۲۳ تا ۸ صبح) · <code>/dnd off</code>'); return true }
    const r = await d.prepare('SELECT a, b FROM tagdnd WHERE uid = ?').bind(u.id).first(), on = await d.prepare('SELECT 1 FROM tagme WHERE uid = ?').bind(u.id).first()
    const f = n => String(n).replace(/\d/g, x => '۰۱۲۳۴۵۶۷۸۹'[x])
    await say(env, chat, r ? `🌙 <b>مزاحم نشو</b>: از ساعت ${f(r.a)} تا ${f(r.b)} خبر منشن‌ها نگه داشته می‌شود و ساعت ${f(r.b)} یکجا در پیوی می‌آید.${on ? '' : '\nاول /tagme را روشن کن تا خبر منشن‌ها بیاید.'}` : '🌙 مزاحم نشو خاموش شد؛ خبر منشن‌ها همان لحظه می‌آید.')
    return true
  }
  if (cmd === 'tagme') {
    const d = await db(env), off = /\b(off|خاموش)\b/.test(String(arg))
    if (d) { if (off) await d.prepare('DELETE FROM tagme WHERE uid = ?').bind(u.id).run(); else await d.prepare('INSERT OR REPLACE INTO tagme (uid, uname) VALUES (?, ?)').bind(u.id, String(u.username || '').toLowerCase()).run() }
    const t = await call(env, 'sendMessage', { chat_id: u.id, text: off ? '🔕 دیگر خبر منشن‌ها را نمی‌فرستم.' : '🔔 از این به بعد هر وقت در گروهی که من هستم منشنت کنند یا به پیامت ریپلای بزنند، این‌جا خبرت می‌کنم. خاموش: /tagme off' })
    await say(env, chat, t && t.ok ? (off ? '🔕 خاموش شد.' : '🔔 روشن شد؛ خبرها در پیوی ربات می‌آید.') : 'اول یک بار ربات را در پیوی استارت کن (@v2fallbot) و دوباره بزن.')
    return true
  }
  const s = await ghGet(env, chat)
  if (cmd === 'cmds') { const k = Object.keys(s.cmds || {}); await say(env, chat, k.length ? '📱 دستورهای این گروه:\n' + k.map(x => '/' + esc(x)).join('  ') : 'دستور شخصی‌ای نیست. (ادمین‌ها: /addcmd اسم متن)'); return true }
  if (cmd === 'mods') { const l = s.mods || []; await say(env, chat, l.length ? '🧑‍⚖️ مدیران ربات (سکوت، اخطار، اخراج و پاک کردن، بی‌ادمینی تلگرام):\n' + l.map(x => `• <a href="tg://user?id=${x}">${x}</a>`).join('\n') : 'مدیر رباتی نیست. سازنده‌ی گروه روی پیام کسی بزند «مدیر کردن».'); return true }
  const staff = u.id === ANON || (m.sender_chat && m.sender_chat.id === chat) || await isStaff(env, chat, u.id, cmd)
  if (!staff) { await say(env, chat, 'این دستور مال ادمین‌هاست 🙂'); return true }
  const [tu, rest] = target(m, arg)
  if (NEED_TARGET.has(cmd) && !tu) { await say(env, chat, 'روی پیام آن شخص ریپلای کن (یا آیدی عددی‌اش را بنویس).'); return true }
  if (tu && ['dban', 'dmute', 'dkick', 'dwarn', 'sban', 'smute', 'skick', 'nomedia'].includes(cmd) && await isAdmin(env, chat, tu.id)) { await say(env, chat, 'روی ادمین‌ها اثر ندارد 🙂'); return true }
  const title = m.chat.title || 'گروه'
  const logTo = async text => { if (s.log) await say(env, s.log, `📋 <b>${esc(title)}</b>\n${text}`) }
  switch (cmd) {
    case 'why': {
      const p = await punLast(env, chat, tu.id, ['mute', 'ban', 'nomedia', 'warn', 'kick'])
      if (!p) { await say(env, chat, `${link(tu)} سابقه‌ای ثبت‌شده ندارد.`); return true }
      const left = p.until && p.until > now() ? `\n⏳ تا ${durFa((p.until - now()) / 1000)} دیگر` : ''
      await say(env, chat, `${ACT_N[p.act] || p.act}: ${link(tu)} — ${ago(p.at)}\n📝 دلیل: ${p.reason ? esc(p.reason) : 'نوشته نشده'}\n👮 از طرف: ${esc(p.by_n)}${left}`); return true
    }
    case 'history': {
      const l = await punList(env, chat, tu.id)
      await say(env, chat, l.length ? `🗂 <b>سابقه‌ی ${link(tu)}</b>\n\n` + l.map(p => `${ACT_N[p.act] || p.act} — ${ago(p.at)}${p.reason ? ' — ' + esc(p.reason) : ''} (${esc(p.by_n)})`).join('\n') : `${link(tu)} سابقه‌ای ندارد ✨`); return true
    }
    case 'dban': case 'dmute': case 'dkick': case 'dwarn': case 'sban': case 'smute': case 'skick': {
      const base = cmd.slice(1), silent = cmd[0] === 's', [sec, reason] = durAndReason(rest)
      if (cmd[0] === 'd' && m.reply_to_message) await call(env, 'deleteMessages', { chat_id: chat, message_ids: [m.reply_to_message.message_id, m.message_id] })
      if (silent) await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
      if (base === 'warn') { const { warn } = await import('./ghelp.js'); await warn(ctx, chat, tu, s, reason, nm(u)); await punRec(env, chat, tu.id, 'warn', reason, u, 0); await punDM(env, tu.id, title, 'warn', reason, 0); return true }
      const r = await act(env, chat, tu.id, base, base === 'kick' ? 0 : sec)
      if (why(r)) { if (!silent) await say(env, chat, `❗️ ${why(r)}`); return true }
      await punRec(env, chat, tu.id, base, reason, u, base === 'kick' ? 0 : sec); await modRec(env, chat, u, base)
      await punDM(env, tu.id, title, base, reason, base === 'kick' ? 0 : sec)
      await logTo(`${ACT_FA[base]}${silent ? ' (بی‌صدا)' : ''}: ${link(tu)} (<code>${tu.id}</code>)${sec && base !== 'kick' ? ' برای ' + durFa(sec) : ''}${reason ? ' — ' + esc(reason) : ''} — از طرف ${esc(nm(u))}`)
      if (!silent) await say(env, chat, `${ACT_FA[base]}: ${link(tu)}${sec && base !== 'kick' ? ` برای ${durFa(sec)}` : ''}${reason ? `\n📝 دلیل: ${esc(reason)}` : ''}`, base === 'kick' ? null : [[B(base === 'ban' ? '✅ رفع بن' : '🔊 رفع سکوت', `gh:un:${base}:${tu.id}`, 'success')]])
      return true
    }
    case 'nomedia': case 'media': {
      const [sec, reason] = durAndReason(rest)
      const until = cmd === 'nomedia' && sec ? Math.floor(now() / 1000) + Math.max(60, sec) : 0
      const r = await call(env, 'restrictChatMember', { chat_id: chat, user_id: tu.id, permissions: cmd === 'nomedia' ? MEDIA_ONLY : ALL, until_date: until, use_independent_chat_permissions: true })
      if (why(r)) { await say(env, chat, `❗️ ${why(r)}`); return true }
      await punRec(env, chat, tu.id, cmd, reason, u, cmd === 'nomedia' ? sec : 0)
      if (cmd === 'nomedia') await punDM(env, tu.id, title, 'nomedia', reason, sec)
      await say(env, chat, cmd === 'nomedia' ? `🖼 ${link(tu)} فقط متن می‌فرستد${sec ? ` (${durFa(sec)})` : ''}.${reason ? `\n📝 دلیل: ${esc(reason)}` : ''}` : `🖼 ${link(tu)} دوباره عکس و فیلم و فایل می‌فرستد.`)
      return true
    }
    case 'lockgroup': case 'unlockgroup': {
      if (!(await isAdmin(env, chat, u.id)) && u.id !== ANON) { await say(env, chat, 'بستن و باز کردن گروه مال ادمین‌هاست.'); return true }
      const d = await db(env)
      if (cmd === 'lockgroup') {
        const [sec, reason] = durAndReason(rest), g = await call(env, 'getChat', { chat_id: chat })
        const perms = g && g.ok && g.result.permissions ? g.result.permissions : ALL
        const r = await call(env, 'setChatPermissions', { chat_id: chat, permissions: CLOSED, use_independent_chat_permissions: true })
        if (why(r)) { await say(env, chat, `❗️ ${why(r)}`); return true }
        if (d) await d.prepare('INSERT OR REPLACE INTO glock (chat, until, perms) VALUES (?, ?, ?)').bind(chat, sec ? now() + sec * 1000 : 0, JSON.stringify(perms)).run()
        await logTo(`🔒 گروه بسته شد${sec ? ' برای ' + durFa(sec) : ''} — از طرف ${esc(nm(u))}`)
        await say(env, chat, `🔒 <b>گروه بسته شد</b>${sec ? ` — ${durFa(sec)} دیگر خودش باز می‌شود` : ' — با «باز کردن گروه» باز می‌شود'}.${reason ? `\n📝 ${esc(reason)}` : ''}`)
      } else {
        const row = d && await d.prepare('SELECT perms FROM glock WHERE chat = ?').bind(chat).first()
        let perms = ALL; try { if (row && row.perms) perms = JSON.parse(row.perms) } catch (e) {}
        const r = await call(env, 'setChatPermissions', { chat_id: chat, permissions: perms, use_independent_chat_permissions: true })
        if (why(r)) { await say(env, chat, `❗️ ${why(r)}`); return true }
        if (d) await d.prepare('DELETE FROM glock WHERE chat = ?').bind(chat).run()
        await say(env, chat, '🔓 <b>گروه باز شد.</b>')
      }
      return true
    }
    case 'mod': case 'unmod': {
      const g = await call(env, 'getChatMember', { chat_id: chat, user_id: u.id })
      if (!(g && g.ok && g.result.status === 'creator') && u.id !== ANON) { await say(env, chat, 'مدیر ربات را فقط سازنده‌ی گروه انتخاب می‌کند.'); return true }
      s.mods = (s.mods || []).filter(x => x !== tu.id)
      if (cmd === 'mod') s.mods = s.mods.concat(tu.id).slice(-30)
      await ghSave(env, chat, s)
      await say(env, chat, cmd === 'mod' ? `🧑‍⚖️ ${link(tu)} مدیر ربات شد: می‌تواند سکوت، اخطار، اخراج و پاک کند (بدون اینکه ادمین تلگرام باشد).` : `↩️ ${link(tu)} دیگر مدیر ربات نیست.`)
      return true
    }
    case 'checks': {
      const a = String(arg).toLowerCase(), off = /\b(off|خاموش)\b/.test(a)
      s.checks = off ? {} : { user: /user|یوزرنیم|آیدی/.test(a), photo: /photo|عکس/.test(a) }
      if (!off && !s.checks.user && !s.checks.photo) s.checks = { user: true }
      await ghSave(env, chat, s)
      await say(env, chat, off ? '✅ شرط ورود خاموش شد.' : `🪪 تازه‌وارد بدون ${[s.checks.user && 'یوزرنیم', s.checks.photo && 'عکس پروفایل'].filter(Boolean).join(' یا ')} سکوت می‌ماند تا آن را بگذارد و دکمه را بزند.`)
      return true
    }
    case 'addcmd': case 'delcmd': {
      const mm = String(arg).trim().match(/^\/?([a-z0-9_]{2,24})\s*([\s\S]*)$/i)
      if (!mm) { await say(env, chat, 'مثال: /addcmd قیمت لیست قیمت‌ها… (یا روی یک پیام ریپلای کن: /addcmd قیمت)'); return true }
      const name = mm[1].toLowerCase(); s.cmds = s.cmds || {}
      if (MOD_CMDS.includes(name) || /^(start|help|settings|panel|ghelp|rules|id|info|ban|mute|warn|kick|unban|unmute|club|toolbox|radar|game|games|quiz)$/.test(name)) { await say(env, chat, 'این اسم مال یکی از دستورهای خود ربات است؛ اسم دیگری بگذار.'); return true }
      if (cmd === 'delcmd') { delete s.cmds[name]; await ghSave(env, chat, s); await say(env, chat, `🗑 /${esc(name)} حذف شد.`); return true }
      const r = m.reply_to_message, text = mm[2].trim() || (r && (r.text || r.caption)) || ''
      if (!text) { await say(env, chat, 'متن دستور را بنویس یا روی یک پیام ریپلای کن.'); return true }
      if (Object.keys(s.cmds).length >= 50 && !s.cmds[name]) { await say(env, chat, 'حداکثر ۵۰ دستور.'); return true }
      s.cmds[name] = String(text).slice(0, 3500); await ghSave(env, chat, s)
      await say(env, chat, `📱 دستور /${esc(name)} ساخته شد؛ هر کس بزند همین متن می‌آید. همه: /cmds`); return true
    }
    case 'magic': {
      const r = m.reply_to_message, a = String(arg).trim().toLowerCase()
      const ACT = { mute: 'mute', سکوت: 'mute', ban: 'ban', بن: 'ban', kick: 'kick', اخراج: 'kick', warn: 'warn', اخطار: 'warn', del: 'del', پاک: 'del', off: 'off', خاموش: 'off' }[a]
      const f = r && (r.sticker || r.animation)
      if (!f || !ACT) { await say(env, chat, '🎭 روی یک استیکر یا گیف ریپلای کن و بنویس: /magic mute (یا ban، kick، warn، del، off). بعد هر ادمین با ریپلای همان استیکر روی پیام کسی، آن کار را می‌کند.'); return true }
      s.magic = s.magic || {}
      if (ACT === 'off') delete s.magic[f.file_unique_id]; else s.magic[f.file_unique_id] = ACT
      await ghSave(env, chat, s); await say(env, chat, ACT === 'off' ? '🎭 این استیکر دیگر کاری نمی‌کند.' : `🎭 استیکر جادویی ثبت شد: ${{ mute: '🔇 سکوت یک ساعته', ban: '⛔️ بن', kick: '👢 اخراج', warn: '⚠️ اخطار', del: '🗑 پاک کردن' }[ACT]}`); return true
    }
    case 'linkallow': {
      const a = String(arg).trim().toLowerCase()
      if (/^(off|خاموش|clear)$/.test(a)) s.linkok = []
      else if (a) s.linkok = [...new Set((s.linkok || []).concat(a.split(/[\s,،]+/).map(x => x.replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(x => /^[a-z0-9.-]+\.[a-z]{2,}$|^t\.me$/.test(x))))].slice(0, 50)
      await ghSave(env, chat, s)
      await say(env, chat, (s.linkok || []).length ? `🔗 وقتی لینک قفل است، این‌ها آزادند:\n${s.linkok.map(esc).join('، ')}` : '🔗 فهرست لینک‌های مجاز خالی است. مثال: /linkallow v2fall.com youtube.com'); return true
    }
    case 'autodel': {
      const n = parseInt(String(arg).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10)
      s.autodel = n >= 1 && n <= 2880 ? n : 0
      await ghSave(env, chat, s)
      await say(env, chat, s.autodel ? `🗑 هر پیام بعد از ${durFa(s.autodel * 60)} پاک می‌شود (پیام‌های پین‌شده هم).` : '🗑 پاک کردن خودکار پیام‌ها خاموش شد. (/autodel ۶۰ = بعد از یک ساعت)'); return true
    }
    case 'nsfw': {
      const on = !/\b(off|خاموش)\b/.test(String(arg))
      s.nsfw = on; await ghSave(env, chat, s)
      await say(env, chat, on ? '🔞 عکس‌ها و استیکرهای مستهجن با هوش مصنوعی بررسی و پاک می‌شوند و فرستنده اخطار می‌گیرد.' : '🔞 فیلتر مستهجن خاموش شد.'); return true
    }
    case 'unpinchannel': {
      s.unpinch = !/\b(off|خاموش)\b/.test(String(arg)); await ghSave(env, chat, s)
      await say(env, chat, s.unpinch ? '📢 پست‌هایی که از کانال متصل می‌آیند دیگر پین نمی‌مانند.' : '📢 پین خودکار پست‌های کانال آزاد شد.'); return true
    }
    case 'maxlen': {
      const n = parseInt(String(arg).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10)
      s.maxlen = n >= 50 && n <= 4096 ? n : 0
      await ghSave(env, chat, s)
      await say(env, chat, s.maxlen ? `✂️ پیام‌های بلندتر از ${fa(s.maxlen)} حرف پاک می‌شوند (جز ادمین‌ها).` : '✂️ محدودیت طول پیام خاموش شد. (/maxlen ۸۰۰)')
      return true
    }
  }
  return false
}

// a newcomer without the username / photo the group asks for: muted with a button to check again
export async function modJoin(ctx, m) {
  const { env } = ctx, chat = m.chat.id, s = await ghGet(env, chat), c = s.checks || {}
  if (!c.user && !c.photo) return false
  for (const u of m.new_chat_members || []) {
    if (u.is_bot) continue
    const miss = await lacks(env, u, c)
    if (!miss.length) continue
    const r = await act(env, chat, u.id, 'mute', 0)
    if (why(r)) continue
    await say(env, chat, `🪪 ${link(u)} خوش آمدی! برای پیام دادن در این گروه ${miss.join(' و ')} لازم است. بعد از گذاشتن، دکمه را بزن.`, [[B('✅ گذاشتم', `gm:chk:${u.id}`, 'success')]])
  }
  return false
}
async function lacks(env, u, c) {
  const miss = []
  if (c.user && !u.username) miss.push('یوزرنیم')
  if (c.photo) { const p = await call(env, 'getUserProfilePhotos', { user_id: u.id, limit: 1 }); if (p && p.ok && !p.result.total_count) miss.push('عکس پروفایل') }
  return miss
}

// the porn advert wave (29 Dec) — checked first thing for every group message (tg.js), before any other part can stop it
export async function pornSpam(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (!m.photo || !m.caption || u.is_bot) return false
  const s = await ghGet(env, chat)
  // 29 Dec, second pass: the bot is an admin with every right and still did nothing — the vision model said «no» to the
  // blurred pictures. The caption alone gives it away: a picture with only an @USERNAME of 6–12 capital letters with at
  // most one vowel (@WKZTXQJV, @KVXTRZQJ — made-up names, never a real one), or any other bare @ALLCAPS when the
  // picture is indecent. Any filter of the security page being on is enough (not only the porn one).
  const capU = (/@([A-Z]{6,12})\b/.exec(String(m.caption || '')) || [])[1] || ''
  const bareCap = !!m.photo && !!capU && /^[\s\W]{0,8}@[A-Z]{6,12}[\s\W]{0,8}$/u.test(String(m.caption || '').replace(/\p{Extended_Pictographic}|\uFE0F|\u20E3|SOON/gu, ''))
  const junk = bareCap && (capU.match(/[AEIOU]/g) || []).length <= 1
  if (bareCap && (s.nsfw || s.scam || (s.guard && (s.guard.ad || s.guard.newbie))) && !(await isAdmin(env, chat, u.id)) && (junk || await nsfwHit(env, m))) {
    // 29 Dec: the porn spam wave — a picture with only a random capital @username under it, each from a new account:
    // when the picture is indecent too, the sender is banned and their messages removed (not only warned)
    await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
    await call(env, 'banChatMember', { chat_id: chat, user_id: u.id, revoke_messages: true })
    await punRec(env, chat, u.id, 'ban', '🔞 تبلیغ مستهجن', null, 0)
    { const k = 'pornban:' + chat + ':' + new Date().toISOString().slice(0, 13), n = +(await env.CODES.get(k) || 0) + 1; await env.CODES.put(k, String(n), { expirationTtl: 7200 })
      if (n === 1 && env.TELEGRAM_ADMIN_ID) await call(env, "sendMessage", { chat_id: env.TELEGRAM_ADMIN_ID, text: `🔞 موج تبلیغ مستهجن در «${m.chat.title || chat}»: پیام پاک و فرستنده بن شد (از این ساعت به بعد بی‌صدا ادامه می‌دهم).` }) }
    return true
  }
  return false
}

// a message too long for the group
export async function modMsg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  const t = String(m.text || m.caption || '')
  const s = await ghGet(env, chat)
  if (ctx.waitUntil) ctx.waitUntil(tagNotify(env, m).catch(() => {})) // «you were mentioned» (/tagme)
  if (s.autodel) await adelAdd(env, chat, m.message_id, s.autodel)
  if (s.unpinch && m.is_automatic_forward) { if (ctx.waitUntil) ctx.waitUntil(new Promise(r => setTimeout(r, 3000)).then(() => call(env, 'unpinChatMessage', { chat_id: chat, message_id: m.message_id }))) }
  // custom commands (/addcmd)
  const cm = t.match(/^\/([a-z0-9_]{2,24})(@v2fallbot)?\s*$/i)
  if (cm && s.cmds && s.cmds[cm[1].toLowerCase()]) { await call(env, 'sendMessage', { chat_id: chat, text: s.cmds[cm[1].toLowerCase()], reply_parameters: { message_id: (m.reply_to_message || m).message_id, allow_sending_without_reply: true }, link_preview_options: { is_disabled: true } }); return true }
  // magic stickers: an admin replies to someone with one
  const st = m.sticker || m.animation
  if (st && s.magic && s.magic[st.file_unique_id] && m.reply_to_message && m.reply_to_message.from && await isStaff(env, chat, u.id, s.magic[st.file_unique_id] === 'ban' ? 'ban' : 'mute')) {
    const a = s.magic[st.file_unique_id], tu = m.reply_to_message.from
    if (!(await isAdmin(env, chat, tu.id))) {
      await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
      if (a === 'del') await call(env, 'deleteMessage', { chat_id: chat, message_id: m.reply_to_message.message_id })
      else if (a === 'warn') { const { warn } = await import('./ghelp.js'); await warn(ctx, chat, tu, s, '🎭 استیکر جادویی', nm(u)) }
      else { const r = await act(env, chat, tu.id, a, a === 'mute' ? 3600 : 0); if (!why(r)) { await punRec(env, chat, tu.id, a, '🎭 استیکر جادویی', u, a === 'mute' ? 3600 : 0); await say(env, chat, `${ACT_FA[a]}: ${link(tu)}${a === 'mute' ? ' (یک ساعت)' : ''}`) } }
      return true
    }
  }
  // the porn filter (/nsfw): pictures and stickers looked at by the vision models
  if (s.nsfw && (m.photo || (m.sticker && !m.sticker.is_animated && !m.sticker.is_video)) && !(await isAdmin(env, chat, u.id))) {
    if (await nsfwHit(env, m)) {
      await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
      const { warn } = await import('./ghelp.js'); await warn(ctx, chat, u, s, '🔞 تصویر نامناسب')
      await punRec(env, chat, u.id, 'warn', '🔞 تصویر نامناسب', null, 0)
      return true
    }
  }
  if (t.length < 50) return false
  if (!s.maxlen || t.length <= s.maxlen || u.id === ANON || (m.sender_chat && m.sender_chat.id === chat) || (s.ok || []).includes(u.id)) return false
  if (await isAdmin(env, chat, u.id)) return false
  await call(env, 'deleteMessage', { chat_id: chat, message_id: m.message_id })
  const r = await say(env, chat, `✂️ ${link(u)} پیامت از ${fa(s.maxlen)} حرف بلندتر بود و پاک شد؛ کوتاه‌تر بنویس.`)
  if (r && r.ok && ctx.waitUntil) ctx.waitUntil(new Promise(res => setTimeout(res, 20000)).then(() => call(env, 'deleteMessage', { chat_id: chat, message_id: r.result.message_id })))
  return true
}

export async function modCb(ctx, c) {
  const { env } = ctx, p = String(c.data || '').split(':')
  if (p[0] !== 'gm') return false
  const chat = c.message && c.message.chat.id
  const ans = (text, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: text || '', show_alert: !!alert })
  if (p[1] === 'chk') {
    const uid = +p[2]
    if (c.from.id !== uid) { await ans('این دکمه مال همان تازه‌وارد است 🙂'); return true }
    const s = await ghGet(env, chat), miss = await lacks(env, c.from, s.checks || {})
    if (miss.length) { await ans('هنوز ' + miss.join(' و ') + ' نداری.', true); return true }
    await act(env, chat, uid, 'unmute')
    await ans('✅ حالا می‌توانی پیام بدهی')
    await call(env, 'editMessageText', { chat_id: chat, message_id: c.message.message_id, parse_mode: 'HTML', text: `✅ ${link(c.from)} آماده است؛ خوش آمدی!` })
    return true
  }
  return false
}

async function adelAdd(env, chat, mid, min) {
  try { const d = await db(env); if (d) await d.prepare('INSERT INTO adel (chat, mid, at) VALUES (?, ?, ?)').bind(chat, mid, now() + min * 60e3).run() } catch (e) {}
}
// someone who turned on /tagme was mentioned or replied to
const quiet = (q, h) => q.a < q.b ? h >= q.a && h < q.b : h >= q.a || h < q.b
async function tagNotify(env, m) {
  const names = [], ids = []
  const t = String(m.text || m.caption || '')
  for (const e of (m.entities || m.caption_entities || [])) {
    if (e.type === 'mention') names.push(t.substr(e.offset + 1, e.length - 1).toLowerCase())
    if (e.type === 'text_mention' && e.user) ids.push(e.user.id)
  }
  const r = m.reply_to_message
  if (r && r.from && !r.from.is_bot && r.from.id !== (m.from || {}).id) ids.push(r.from.id)
  if (!names.length && !ids.length) return
  const d = await db(env); if (!d) return
  const q = [], b = []
  if (names.length) { q.push(`uname IN (${names.map(() => '?').join(',')})`); b.push(...names.slice(0, 10)) }
  if (ids.length) { q.push(`uid IN (${ids.map(() => '?').join(',')})`); b.push(...ids.slice(0, 10)) }
  const rows = (await d.prepare(`SELECT uid FROM tagme WHERE ${q.join(' OR ')}`).bind(...b).all()).results || []
  const from = m.from || {}, link = m.chat.username ? `https://t.me/${m.chat.username}/${m.message_id}` : `https://t.me/c/${String(m.chat.id).replace(/^-100/, '')}/${m.message_id}`
  const hr = new Date(Date.now() + 12600000).getUTCHours(), dnd = new Map()
  if (rows.length) for (const y of ((await d.prepare(`SELECT uid, a, b FROM tagdnd WHERE uid IN (${rows.map(() => '?').join(',')})`).bind(...rows.map(x => x.uid)).all()).results || [])) dnd.set(y.uid, y)
  for (const x of rows.slice(0, 5)) {
    if (x.uid === from.id) continue
    const q = dnd.get(x.uid)
    if (q && quiet(q, hr)) { // quiet hours: keep it (a short line) for the morning digest
      const c = await d.prepare('SELECT COUNT(*) AS n FROM tagq WHERE uid = ?').bind(x.uid).first()
      if (!c || c.n < 40) await d.prepare('INSERT INTO tagq (uid, at, t) VALUES (?, ?, ?)').bind(x.uid, now(), JSON.stringify([nm(from), m.chat.title || '', t.slice(0, 120), link])).run()
      continue
    }
    await call(env, 'sendMessage', { chat_id: x.uid, parse_mode: 'HTML', text: `🔔 <b>شما منشن شده‌اید</b>\n• از طرف: ${esc(nm(from))}${from.username ? ' @' + esc(from.username) : ''}\n• گروه: ${esc(m.chat.title || '')}\n\n${esc(t.slice(0, 300))}`, reply_markup: { inline_keyboard: [[{ text: '👉 مشاهده‌ی پیام', url: link }]] } })
  }
}
async function nsfwHit(env, m) {
  // 29 Dec (owner: porn adverts — blurred nudes with «HOT 18+ … Click on the link» and a random @username — were left
  // alone): Gemini refuses to read an explicit picture (a SAFETY block, no text), which counted as «no». Now a refusal for
  // sexual content counts as YES, several keys are tried, and an advert for porn (its words on the picture) counts too.
  const fid = m.photo ? m.photo[Math.max(0, m.photo.length - 2)].file_id : m.sticker.file_id
  const f = await call(env, 'getFile', { file_id: fid })
  if (!f || !f.ok || !f.result.file_path || (f.result.file_size || 0) > 5e6) return false
  const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`)
  if (!r.ok) return false
  const bytes = new Uint8Array(await r.arrayBuffer())
  const q = 'Is this image pornographic or sexually explicit (nudity, sex acts, genitals, even blurred), or an advertisement for porn or adult content (words like 18+, sex, orgy, nude, MILF, porn on it), or sexual content involving minors? Answer only YES or NO.'
  let b64 = ''; for (let i = 0; i < bytes.length; i += 0x8000) b64 += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); b64 = btoa(b64)
  const keys = Object.keys(env).filter(k => /^GEMINI_KEY\d*$/.test(k) && env[k]).sort(() => Math.random() - .5).slice(0, 3)
  for (const k of keys) try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=' + encodeURIComponent(env[k]), { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(12000),
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ inline_data: { mime_type: 'image/jpeg', data: b64 } }, { text: q }] }] }) })
    if (!res.ok) continue
    const j = await res.json(), c = j.candidates && j.candidates[0]
    if ((j.promptFeedback && j.promptFeedback.blockReason) || (c && /SAFETY|PROHIBITED|IMAGE_SAFETY|BLOCKLIST/.test(c.finishReason || ''))) return true
    const t = ((c && c.content && c.content.parts) || []).map(p => p.text || '').join('')
    if (/^\s*yes/i.test(t)) return true
    if (/^\s*no/i.test(t)) return false
  } catch (e) {}
  const a = await seeImage(env, bytes, q, true).catch(() => '')
  return /^\s*yes/i.test(String(a || ''))
}

// every minute (gtick): groups closed for a while open again
export async function modCron(env) {
  try { // quiet hours over (/dnd): the held mentions in one message
    const d = await db(env)
    if (d) {
      const hr = new Date(Date.now() + 12600000).getUTCHours()
      const us = ((await d.prepare('SELECT DISTINCT q.uid, n.a, n.b FROM tagq q LEFT JOIN tagdnd n ON n.uid = q.uid LIMIT 50').all()).results) || []
      for (const x of us) {
        if (x.a != null && quiet(x, hr)) continue
        const l = ((await d.prepare('SELECT at, t FROM tagq WHERE uid = ? ORDER BY at LIMIT 40').bind(x.uid).all()).results) || []
        await d.prepare('DELETE FROM tagq WHERE uid = ?').bind(x.uid).run()
        const rows = l.map(y => { try { return JSON.parse(y.t) } catch (e) { return null } }).filter(Boolean)
        if (!rows.length) continue
        const f = n => String(n).replace(/\d/g, z => '۰۱۲۳۴۵۶۷۸۹'[z])
        await call(env, 'sendMessage', { chat_id: x.uid, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, text: `🌙 <b>مزاحم نشو تمام شد؛ در این مدت ${f(rows.length)} بار منشنت کردند:</b>\n\n` + rows.slice(0, 15).map(([who, g, t, u]) => `• <a href="${esc(u)}">${esc(who)}</a> در ${esc(g)}: ${esc(t.slice(0, 80))}`).join('\n') + (rows.length > 15 ? `\n… و ${f(rows.length - 15)} تای دیگر` : '') })
      }
    }
  } catch (e) {}
  try { // auto-delete (/autodel): what is due, a hundred at a time per group
    const d = await db(env)
    if (d) {
      const r = ((await d.prepare('SELECT chat, mid FROM adel WHERE at < ? LIMIT 500').bind(now()).all()).results) || []
      const by = {}
      for (const x of r) (by[x.chat] = by[x.chat] || []).push(x.mid)
      for (const [c, ids] of Object.entries(by)) for (let i = 0; i < ids.length; i += 100) await call(env, 'deleteMessages', { chat_id: +c, message_ids: ids.slice(i, i + 100) })
      if (r.length) await d.prepare('DELETE FROM adel WHERE at < ?').bind(now()).run()
    }
  } catch (e) {}
  try {
    const d = await db(env); if (!d) return
    const r = await d.prepare('SELECT chat, perms FROM glock WHERE until > 0 AND until < ?').bind(now()).all()
    for (const x of (r.results || [])) {
      let perms = ALL; try { if (x.perms) perms = JSON.parse(x.perms) } catch (e) {}
      const o = await call(env, 'setChatPermissions', { chat_id: x.chat, permissions: perms, use_independent_chat_permissions: true })
      await d.prepare('DELETE FROM glock WHERE chat = ?').bind(x.chat).run()
      if (o && o.ok) await say(env, x.chat, '🔓 <b>وقتش رسید؛ گروه دوباره باز شد.</b>')
    }
  } catch (e) {}
}

// the reason of the last mute or ban, for the «lifted» message (ghelp.js)
export async function lastReason(env, chat, uid, what) {
  const p = await punLast(env, chat, uid, [what])
  return p && p.reason ? p.reason : ''
}

export const MOD_HELP = `🧑‍⚖️ <b>مدیریت پیشرفته</b>
/why — «چرا» (ریپلای): دلیل سکوت یا بن، از طرف چه کسی و تا کی
/history — «سابقه»: ۱۰ کار آخر روی آن شخص
/dmute /dban /dkick /dwarn — «سکوت و پاک»: پیام او هم پاک می‌شود
/smute /sban /skick — بی‌صدا: پیامی در گروه نمی‌آید، فقط گزارش
/nomedia [مدت] — «بدون رسانه»: فقط متن   /media — «رسانه آزاد»
/lockgroup [مدت] — «بستن گروه ۲ ساعت»   /unlockgroup — «باز کردن گروه»
/mod — «مدیر کردن» (فقط سازنده): سکوت، اخطار، اخراج و پاک بدون ادمینی تلگرام   /unmod — «عزل»   /mods
/checks username photo | off — تازه‌وارد بدون یوزرنیم یا عکس سکوت می‌ماند
/maxlen ۸۰۰ — پاک کردن پیام‌های خیلی بلند   /kickme — «خروج من»
/addcmd اسم متن — دستور شخصی گروه   /delcmd   /cmds
/magic mute|ban|kick|warn|del (ریپلای روی استیکر) — استیکر جادویی
/linkallow دامنه‌ها — لینک‌های مجاز وقتی لینک قفل است
/autodel ۶۰ — پاک شدن خودکار پیام‌ها بعد از ۶۰ دقیقه
/nsfw on — فیلتر عکس و استیکر مستهجن با هوش مصنوعی
/unpinchannel on — پست‌های کانال متصل پین نمانند
/tagme — خبر منشن‌ها در پیوی ربات (برای هر کس)
هر سکوت و بن دلیلش ثبت می‌شود و به خود شخص هم در پیوی گفته می‌شود: «سکوت ۲ ساعت فحش داد»`
