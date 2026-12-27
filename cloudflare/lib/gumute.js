// The owner's per-person mute (27 Dec: «if someone uses the bot too much, let me silence them»):
//   • whoever asks the bot more than LIMIT times in an hour → the owner gets a private note with buttons:
//     🔇 1 hour · 🔇 1 day · 🔇 for good · ignore
//   • by hand: reply to the person's message in a group with /mute (or /mute 1h|1d), or in private /mute <numeric id>
//     /botok <id> · /mutelist
// A muted person is simply not answered (in groups and in private); nobody is told. The owner is never muted.
const K = 'umute', LIMIT = 12
const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export async function muteList(kv) { try { return JSON.parse(await kv.get(K) || '{}') } catch (e) { return {} } }
export async function isMuted(kv, uid) {
  if (!uid) return false; const L = await muteList(kv), x = L[String(uid)]; if (!x) return false
  if (x.until && x.until < Date.now()) { delete L[String(uid)]; await kv.put(K, JSON.stringify(L)); return false }
  return true
}
const DUR = { '1h': 36e5, '1d': 864e5, '0': 0 }, DLBL = { '1h': 'یک ساعت', '1d': 'یک روز', '0': 'همیشه' }
async function setMute(kv, uid, name, d) { const L = await muteList(kv); L[String(uid)] = { n: name || '', at: Date.now(), until: DUR[d] ? Date.now() + DUR[d] : 0 }; await kv.put(K, JSON.stringify(L)) }
const who = f => (f ? [f.first_name, f.last_name].filter(Boolean).join(' ') + (f.username ? ' @' + f.username : '') : '') || 'کاربر'
export function muteWord(t) { const m = String(t || '').trim().match(/^\/(nobotlist|botok|nobot)\b(@\w+)?(?:\s+(\S+))?(?:\s+(\S+))?/i); return m ? { op: m[1].toLowerCase(), a: m[3] || '', b: m[4] || '' } : null }
export async function muteDo(kv, w, reply) {
  const L = await muteList(kv)
  if (w.op === 'nobotlist') { const e = Object.entries(L).filter(([, x]) => !x.until || x.until > Date.now()); return e.length ? '🔇 <b>ساکت‌شده‌ها</b>\n\n' + e.map(([id, x]) => `• ${esc(x.n || id)} (<code>${id}</code>) — ${x.until ? 'تا ' + new Date(x.until + 3.5 * 36e5).toISOString().slice(11, 16) : 'همیشه'}\n  /botok ${id}`).join('\n') : '🔇 کسی ساکت نیست.' }
  const f = reply && reply.from, id = f && !f.is_bot ? String(f.id) : /^\d+$/.test(w.a) ? w.a : ''
  if (!id) return 'روی پیام همان کاربر ریپلای کن و /nobot بزن، یا آیدی عددی‌اش را بنویس: <code>/nobot 123456</code>'
  if (w.op === 'botok') { if (!L[id]) return 'این کاربر ساکت نبود.'; const n = L[id].n; delete L[id]; await kv.put(K, JSON.stringify(L)); return `🔊 بات دوباره به ${esc(n || id)} جواب می‌دهد.` }
  const d = [w.a, w.b].map(x => ({ '1h': '1h', '1d': '1d', '24h': '1d', 'ساعت': '1h', 'روز': '1d' })[x]).find(Boolean) || '0'
  const name = f ? who(f) : (L[id] && L[id].n) || ''
  await setMute(kv, id, name, d); return `🔇 بات به ${esc(name || id)} (<code>${id}</code>) دیگر جواب نمی‌دهد — ${DLBL[d]}.\nبرگرداندن: /botok ${id}`
}
// every time the bot answers someone: count it, and tell the owner once when it gets too much
export async function noteUse(env, tg, admin, f, chat) {
  if (!f || !f.id || String(f.id) === admin || !admin) return
  const kv = env.CODES, h = Math.floor(Date.now() / 36e5), k = 'uuse:' + f.id + ':' + h
  const n = (+(await kv.get(k)) || 0) + 1; await kv.put(k, String(n), { expirationTtl: 7200 })
  if (n !== LIMIT || await isMuted(kv, f.id)) return
  await tg(env, 'sendMessage', { chat_id: admin, parse_mode: 'HTML', text: `⚠️ <b>استفاده‌ی زیاد از بات</b>\n• ${esc(who(f))} (<code>${f.id}</code>)\n• ${chat && chat.title ? 'گروه: ' + esc(chat.title) : 'در پیوی'}\n• ${LIMIT} بار در همین یک ساعت\n\nساکتش کنم؟`,
    reply_markup: { inline_keyboard: [[{ text: '🔇 یک ساعت', callback_data: `um:${f.id}:1h` }, { text: '🔇 یک روز', callback_data: `um:${f.id}:1d` }, { text: '🔇 همیشه', callback_data: `um:${f.id}:0` }], [{ text: 'نه، کاری نکن', callback_data: `um:${f.id}:x` }]] } })
  await kv.put('umn:' + f.id, who(f), { expirationTtl: 7 * 86400 })
}
export async function muteCb(env, tg, q) {
  const m = String(q.data || '').match(/^um:(\d+):(1h|1d|0|x|u)$/); if (!m) return false
  const kv = env.CODES, [, id, d] = m, name = (await kv.get('umn:' + id)) || id
  if (d === 'x') await tg(env, 'editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: q.message.text + '\n\n— کاری نکردم.' })
  else if (d === 'u') { const L = await muteList(kv); delete L[id]; await kv.put(K, JSON.stringify(L)); await tg(env, 'editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: q.message.text.replace(/\n\n— .*$/s, '') + '\n\n— 🔊 دوباره جواب می‌گیرد.' }) }
  else { await setMute(kv, id, name, d); await tg(env, 'editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: q.message.text.replace(/\n\n— .*$/s, '') + `\n\n— 🔇 ساکت شد (${DLBL[d]}).`, reply_markup: { inline_keyboard: [[{ text: '🔊 برگردان', callback_data: `um:${id}:u` }]] } }) }
  await tg(env, 'answerCallbackQuery', { callback_query_id: q.id }).catch(() => null); return true
}
