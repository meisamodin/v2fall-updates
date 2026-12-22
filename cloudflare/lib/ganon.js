// 📨 A personal anonymous link («لینک ناشناس»): anyone writes «لینک ناشناس بهم بده» (or /anonlink) and gets
// t.me/v2fallbot?start=nl_<code> to put in their bio, channel or groups. Whoever opens it writes a message that
// reaches the owner without the sender's name; the owner answers with a button, and the answer goes back still
// without names — a conversation both ways. The owner can block a sender, turn the link off or make a new one.
// Nothing about the sender is shown; the bot keeps only what it needs to pass the answer back (D1, 30 days).
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const now = () => Date.now()
const BOT = 'v2fallbot'
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return { ok: false } }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})

export const ANON_WORD = /^(لینک ناشناس(?: بهم بده| می‌خوام| میخوام)?|پیام ناشناس|\/anonlink)$/i

let T = false
async function db(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!T) {
    await d.batch([
      d.prepare('CREATE TABLE IF NOT EXISTS nl_link (code TEXT PRIMARY KEY, owner INTEGER, off INTEGER DEFAULT 0, at INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS nl_owner ON nl_link(owner)'),
      d.prepare('CREATE TABLE IF NOT EXISTS nl_msg (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT, owner INTEGER, sender INTEGER, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS nl_state (uid INTEGER PRIMARY KEY, kind TEXT, ref TEXT, exp INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS nl_block (owner INTEGER, sender INTEGER, PRIMARY KEY (owner, sender))'),
    ])
    T = true
  }
  return d
}
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('')
const linkOf = code => `https://t.me/${BOT}?start=nl_${code}`

async function myLink(env, uid, fresh) {
  const d = await db(env); if (!d) return ''
  let r = await d.prepare('SELECT code FROM nl_link WHERE owner = ? AND off = 0 ORDER BY at DESC LIMIT 1').bind(uid).first()
  if (fresh && r) { await d.prepare('UPDATE nl_link SET off = 1 WHERE owner = ?').bind(uid).run(); r = null }
  if (r) return r.code
  const code = newCode()
  await d.prepare('INSERT INTO nl_link (code, owner, off, at) VALUES (?, ?, 0, ?)').bind(code, uid, now()).run()
  return code
}
async function setState(env, uid, kind, ref) { const d = await db(env); if (d) await d.prepare('INSERT OR REPLACE INTO nl_state (uid, kind, ref, exp) VALUES (?, ?, ?, ?)').bind(uid, kind, String(ref), now() + 30 * 60e3).run() }
async function getState(env, uid) { const d = await db(env); if (!d) return null; const r = await d.prepare('SELECT kind, ref, exp FROM nl_state WHERE uid = ?').bind(uid).first(); return r && r.exp > now() ? r : null }
async function clearState(env, uid) { const d = await db(env); if (d) await d.prepare('DELETE FROM nl_state WHERE uid = ?').bind(uid).run() }
// is this person in the middle of writing an anonymous message or an answer (the private-chat gate lets them through)
export async function anonActive(env, uid) { try { return !!(await getState(env, uid)) } catch (e) { return false } }

// «لینک ناشناس بهم بده»: in private the link and its buttons; in a group a short answer with the link
export async function anonLink(ctx, m) {
  const { env } = ctx, u = m.from || {}, priv = m.chat.type === 'private'
  const code = await myLink(env, u.id, false)
  if (!code) return false
  const url = linkOf(code)
  const text = `📨 <b>لینک ناشناس تو</b>\n\n${url}\n\nاین لینک را در بیو، کانال یا گروه‌ها بگذار؛ هر کس بازش کند می‌تواند بدون اسم به تو پیام بدهد و تو با دکمه‌ی «جواب» جوابش را می‌دهی (باز هم بدون اسم).`
  const rows = [[{ text: '📤 فرستادن لینک', url: 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent('📨 به من پیام ناشناس بده:') }], [B('🔄 لینک تازه (قبلی از کار می‌افتد)', 'nl:new'), B('⛔️ خاموش', 'nl:off')]]
  if (priv) { await say(env, m.chat.id, text, rows); return true }
  const r = await say(env, u.id, text, rows)
  await say(env, m.chat.id, r && r.ok ? `📨 لینک ناشناس <a href="tg://user?id=${u.id}">${esc(u.first_name || 'تو')}</a>:\n${url}` : `📨 اول یک بار ربات را در پیوی استارت کن (@${BOT}) تا پیام‌های ناشناس به تو برسد، بعد دوباره بزن.`, null, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } })
  return true
}

// private messages: /start nl_<code>, then the anonymous text; or the owner's answer
export async function anonPrivate(ctx, m) {
  const { env } = ctx, u = m.from || {}, text = String(m.text || m.caption || '')
  const st0 = text.match(/^\/start\s+nl_([a-z0-9]{6})\b/)
  if (st0) {
    const d = await db(env), l = d && await d.prepare('SELECT code, owner, off FROM nl_link WHERE code = ?').bind(st0[1]).first()
    if (!l || l.off) { await say(env, m.chat.id, '📨 این لینک ناشناس دیگر کار نمی‌کند.'); return true }
    if (l.owner === u.id) { await say(env, m.chat.id, '📨 این لینک خودت است 🙂 آن را برای دیگران بفرست.'); return true }
    await setState(env, u.id, 'to', l.code)
    await say(env, m.chat.id, '📨 <b>پیام ناشناس</b>\n\nپیامت را بنویس (متن، عکس، ویس یا ویدیو). اسم و آیدی تو به او نشان داده نمی‌شود.', [[B('✖️ لغو', 'nl:x')]])
    return true
  }
  if (ANON_WORD.test(text.trim())) return anonLink(ctx, m)
  if (text.startsWith('/')) return false
  const st = await getState(env, u.id)
  if (!st) return false
  const d = await db(env); if (!d) return false
  const body = { from_chat_id: m.chat.id, message_id: m.message_id }
  if (st.kind === 'to') { // a stranger writes to a link's owner
    const l = await d.prepare('SELECT owner, off FROM nl_link WHERE code = ?').bind(st.ref).first()
    if (!l || l.off) { await clearState(env, u.id); await say(env, m.chat.id, '📨 این لینک دیگر کار نمی‌کند.'); return true }
    if (await d.prepare('SELECT 1 FROM nl_block WHERE owner = ? AND sender = ?').bind(l.owner, u.id).first()) { await clearState(env, u.id); await say(env, m.chat.id, '📨 پیامت فرستاده نشد.'); return true }
    const r = await d.prepare('INSERT INTO nl_msg (code, owner, sender, at) VALUES (?, ?, ?, ?)').bind(st.ref, l.owner, u.id, now()).run()
    const id = r.meta && r.meta.last_row_id
    await say(env, l.owner, '📨 <b>یک پیام ناشناس تازه</b>')
    const c = await call(env, 'copyMessage', Object.assign({ chat_id: l.owner, reply_markup: { inline_keyboard: [[B('↩️ جواب', 'nl:r:' + id, 'success'), B('🚫 مسدود', 'nl:b:' + id, 'danger')]] } }, body))
    await clearState(env, u.id)
    await say(env, m.chat.id, c && c.ok ? '✅ پیامت بدون اسم رسید. اگر جواب بدهد همین‌جا می‌آید.' : '📨 نرسید؛ شاید صاحب لینک ربات را بسته است.', c && c.ok ? [[B('✍️ یک پیام دیگر', 'nl:m:' + st.ref)]] : null)
    return true
  }
  if (st.kind === 'ans' || st.kind === 'back') { // the owner answers (ans), or the sender writes back (back)
    const row = await d.prepare('SELECT * FROM nl_msg WHERE id = ?').bind(+st.ref).first()
    if (!row) { await clearState(env, u.id); return false }
    const to = st.kind === 'ans' ? row.sender : row.owner
    if (st.kind === 'back' && await d.prepare('SELECT 1 FROM nl_block WHERE owner = ? AND sender = ?').bind(row.owner, u.id).first()) { await clearState(env, u.id); await say(env, m.chat.id, '📨 پیامت فرستاده نشد.'); return true }
    await say(env, to, st.kind === 'ans' ? '💬 <b>جواب پیام ناشناست رسید:</b>' : '📨 <b>ادامه‌ی همان گفتگوی ناشناس:</b>')
    const c = await call(env, 'copyMessage', Object.assign({ chat_id: to, reply_markup: { inline_keyboard: [st.kind === 'ans' ? [B('↩️ جواب دوباره', 'nl:k:' + row.id, 'success')] : [B('↩️ جواب', 'nl:r:' + row.id, 'success'), B('🚫 مسدود', 'nl:b:' + row.id, 'danger')]] } }, body))
    await clearState(env, u.id)
    await say(env, m.chat.id, c && c.ok ? '✅ فرستاده شد (بدون اسم).' : '📨 نرسید؛ طرف ربات را بسته است.')
    return true
  }
  return false
}

export async function anonCb(ctx, c) {
  const { env } = ctx, p = String(c.data || '').split(':'), uid = c.from.id
  if (p[0] !== 'nl') return false
  const ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  const d = await db(env); if (!d) { await ans('الان نشد'); return true }
  if (p[1] === 'x') { await clearState(env, uid); await ans('لغو شد'); return true }
  if (p[1] === 'new') { const code = await myLink(env, uid, true); await ans('لینک تازه ساخته شد'); await say(env, uid, '📨 لینک تازه‌ی تو (قبلی دیگر کار نمی‌کند):\n' + linkOf(code)); return true }
  if (p[1] === 'off') { await d.prepare('UPDATE nl_link SET off = 1 WHERE owner = ?').bind(uid).run(); await ans('خاموش شد'); await say(env, uid, '⛔️ لینک ناشناس خاموش شد. برای لینک تازه بنویس «لینک ناشناس».'); return true }
  if (p[1] === 'm') { await setState(env, uid, 'to', p[2]); await ans(); await say(env, uid, '✍️ پیام بعدی‌ات را بنویس:', [[B('✖️ لغو', 'nl:x')]]); return true }
  const row = await d.prepare('SELECT * FROM nl_msg WHERE id = ?').bind(+p[2]).first()
  if (!row) { await ans('این پیام قدیمی است', true); return true }
  if (p[1] === 'r') { if (row.owner !== uid) { await ans(); return true } await setState(env, uid, 'ans', row.id); await ans(); await say(env, uid, '↩️ جوابت را بنویس؛ بدون اسم به فرستنده می‌رسد:', [[B('✖️ لغو', 'nl:x')]]); return true }
  if (p[1] === 'k') { if (row.sender !== uid) { await ans(); return true } await setState(env, uid, 'back', row.id); await ans(); await say(env, uid, '↩️ جوابت را بنویس:', [[B('✖️ لغو', 'nl:x')]]); return true }
  if (p[1] === 'b') { if (row.owner !== uid) { await ans(); return true } await d.prepare('INSERT OR IGNORE INTO nl_block (owner, sender) VALUES (?, ?)').bind(uid, row.sender).run(); await ans('🚫 این فرستنده دیگر نمی‌تواند به تو پیام ناشناس بدهد', true); return true }
  await ans(); return true
}
