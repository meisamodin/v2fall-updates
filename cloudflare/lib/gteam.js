// 🏷 Member tags and 🐢 newcomer slow mode.
//  /tag designer (reply, admins): a label on a member · /untag designer · /tags: every label and who has it
//  /who designer (or «کی طراحه؟» is not guessed; only the command): mentions everyone with that label
//  /newslow on|off (admins): in their first day a newcomer may send one message a minute; the rest are removed
//  quietly (spam bots that join and flood drown, people barely notice). Off by default.
import { ghGet, ghSave, link } from './ghelp.js'
import { isAdmin } from './groupbot.js'
import { rlOver } from './rl.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rp(m)))
const nm = u => [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || String(u.id)
const clean = t => String(t || '').replace(/^#/, '').replace(/\s+/g, '_').replace(/[<>&"']/g, '').slice(0, 24).toLowerCase()

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS mtag (chat INTEGER, uid INTEGER, n TEXT, tag TEXT, PRIMARY KEY (chat, uid, tag))'),
      d.prepare('CREATE TABLE IF NOT EXISTS njoin (chat INTEGER, uid INTEGER, at INTEGER, PRIMARY KEY (chat, uid))')])
    READY = true
  }
  return d
}

export const TEAM_CMDS = ['tag', 'untag', 'tags', 'who', 'newslow']

export async function teamCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}
  if (m.chat.type === 'private') { await say(env, m, 'این دستور برای گروه‌هاست.'); return true }
  const d = await db(env); if (!d) return false
  arg = String(arg || '').trim()
  const admin = () => isAdmin(env, chat, u.id)
  if (cmd === 'tag' || cmd === 'untag') {
    const r = m.reply_to_message, t = clean(arg)
    if (!r || !r.from || r.from.is_bot || !t) { await say(env, m, `🏷 روی پیام کسی ریپلای کن و بنویس <code>/${cmd} designer</code> (یک کلمه؛ فارسی هم می‌شود: <code>/${cmd} طراح</code>).`); return true }
    if (!(await admin())) { await say(env, m, '⛔ برچسب‌ها را فقط ادمین‌ها می‌گذارند.'); return true }
    if (cmd === 'tag') {
      const c = await d.prepare('SELECT COUNT(*) AS n FROM mtag WHERE chat = ?').bind(chat).first()
      if (c && c.n >= 500) { await say(env, m, 'این گروه ۵۰۰ برچسب دارد؛ اول چند تا را بردار.'); return true }
      await d.prepare('INSERT OR REPLACE INTO mtag (chat, uid, n, tag) VALUES (?, ?, ?, ?)').bind(chat, r.from.id, nm(r.from).slice(0, 40), t).run()
      await say(env, m, `🏷 ${link(r.from)} برچسب <b>#${esc(t)}</b> گرفت. صدا زدن همه: <code>/who ${esc(t)}</code>`)
    } else {
      await d.prepare('DELETE FROM mtag WHERE chat = ? AND uid = ? AND tag = ?').bind(chat, r.from.id, t).run()
      await say(env, m, `🏷 برچسب #${esc(t)} از ${link(r.from)} برداشته شد.`)
    }
    return true
  }
  if (cmd === 'tags') {
    const rows = (await d.prepare('SELECT tag, COUNT(*) AS n, GROUP_CONCAT(n, \'، \') AS who FROM mtag WHERE chat = ? GROUP BY tag ORDER BY n DESC LIMIT 40').bind(chat).all()).results || []
    await say(env, m, rows.length ? '🏷 <b>برچسب‌های گروه</b>\n' + rows.map(x => `#${esc(x.tag)} (${fa(x.n)}): ${esc(String(x.who).slice(0, 120))}`).join('\n') + '\n\nصدا زدن: <code>/who برچسب</code>' : '🏷 هنوز برچسبی نیست. ادمین روی پیام کسی ریپلای کند: <code>/tag designer</code>')
    return true
  }
  if (cmd === 'who') {
    const t = clean(arg); if (!t) { await say(env, m, '🏷 بنویس: <code>/who designer</code>'); return true }
    if (await rlOver('who:' + chat + ':' + t, 2, 600)) { await say(env, m, '⏳ این برچسب همین تازگی صدا زده شد؛ چند دقیقه دیگر.'); return true }
    const rows = (await d.prepare('SELECT uid, n FROM mtag WHERE chat = ? AND tag = ? LIMIT 50').bind(chat, t).all()).results || []
    if (!rows.length) { await say(env, m, `🏷 کسی برچسب #${esc(t)} ندارد. /tags همه را نشان می‌دهد.`); return true }
    const ask = m.reply_to_message ? m.reply_to_message : m
    await call(env, 'sendMessage', Object.assign({ chat_id: chat, parse_mode: 'HTML', text: `📣 <b>#${esc(t)}</b> — ${esc(nm(u))} صدایتان می‌زند:\n` + rows.map(x => link({ id: x.uid, first_name: x.n })).join('، ') },
      { reply_parameters: { message_id: ask.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {}))
    return true
  }
  if (cmd === 'newslow') {
    if (!(await admin())) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const s = await ghGet(env, chat), on = /^(on|روشن|1)$/i.test(arg), off = /^(off|خاموش|0)$/i.test(arg)
    if (on || off) { s.nslow = on; await ghSave(env, chat, s) }
    await say(env, m, `🐢 <b>آرام برای تازه‌واردها</b>: ${s.nslow ? 'روشن' : 'خاموش'}\nروز اول هر عضو تازه فقط یک پیام در دقیقه؛ بقیه بی‌صدا پاک می‌شوند. ربات‌های اسپم که می‌آیند و پشت سر هم پیام می‌دهند خفه می‌شوند.\n<code>/newslow on</code> · <code>/newslow off</code>`)
    return true
  }
  return false
}

// on join: remember when (only where slow mode is on)
export async function teamJoin(ctx, m) {
  const { env } = ctx, s = await ghGet(env, m.chat.id); if (!s.nslow) return
  const d = await db(env); if (!d) return
  const l = (m.new_chat_members || []).filter(x => !x.is_bot)
  if (l.length) await d.batch(l.map(x => d.prepare('INSERT OR REPLACE INTO njoin (chat, uid, at) VALUES (?, ?, ?)').bind(m.chat.id, x.id, now())))
  if (Math.random() < 0.02) await d.prepare('DELETE FROM njoin WHERE at < ?').bind(now() - 86400).run()
}
const OLD = new Map() // chat:uid → known not new, until
// on every message: a newcomer's second message within a minute is removed; true when removed
export async function teamMsg(ctx, m) {
  const { env } = ctx, u = m.from || {}; if (!u.id || u.is_bot || m.sender_chat) return false
  const k = m.chat.id + ':' + u.id, o = OLD.get(k); if (o && o > Date.now()) return false
  const s = await ghGet(env, m.chat.id); if (!s.nslow) { OLD.set(k, Date.now() + 600000); return false }
  const d = await db(env); if (!d) return false
  const r = await d.prepare('SELECT at FROM njoin WHERE chat = ? AND uid = ?').bind(m.chat.id, u.id).first()
  if (!r || now() - r.at > 86400) { OLD.set(k, Date.now() + (r ? 86400000 : 600000)); if (OLD.size > 20000) OLD.clear(); return false }
  if (!(await rlOver('ns:' + k, 1, 60))) return false
  await call(env, 'deleteMessage', { chat_id: m.chat.id, message_id: m.message_id })
  if (!(await rlOver('nsn:' + k, 1, 3600))) await call(env, 'sendMessage', { chat_id: u.id, text: '🐢 در این گروه عضوهای تازه روز اول فقط یک پیام در دقیقه می‌فرستند. پیام قبلی‌ات پاک شد؛ یک دقیقه بعد دوباره بفرست.' })
  return true
}
