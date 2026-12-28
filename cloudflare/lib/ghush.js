// The owner's silence switch (27 Dec): when a group misuses the bot, the owner silences it there — the bot then says
// nothing in that group (no answers, no buttons, no scheduled posts) until the owner lets it speak again.
//   in the group (owner only): /hush  ·  /unhush          in private: /hush -100… | @group · /unhush … · /hushlist
// The bot's answers about this go to the owner in private, never into the group.
const K = 'hush:chats'
export async function hushList(kv) { try { return JSON.parse(await kv.get(K) || '{}') } catch (e) { return {} } }
export async function isHushed(kv, chat) { const L = await hushList(kv); return !!L[String(chat)] }
export function hushWord(t) { const m = String(t || '').trim().match(/^\/(hush|unhush|hushlist)(@\w+)?(?:\s+(\S+))?/i); return m ? { op: m[1].toLowerCase(), arg: m[3] || '' } : null }
export async function hushDo(env, tg, w, here, title) {
  const kv = env.CODES, L = await hushList(kv)
  if (w.op === 'hushlist') { const e = Object.entries(L); return e.length ? '🤐 گروه‌های ساکت:\n\n' + e.map(([id, x]) => `• ${x.t || 'گروه'} (${id})\n  /unhush ${id}`).join('\n') : '🤐 هیچ گروهی ساکت نیست.' }
  let id = w.arg ? w.arg : here ? String(here) : '', name = title || ''
  if (!id) return 'بنویس کدام گروه: «/hush -100…» یا «/hush @group»، یا همین دستور را داخل خود گروه بزن.'
  if (/^@?[A-Za-z]\w{4,}$/.test(id) || /^-?\d+$/.test(id)) {
    const r = await tg(env, 'getChat', { chat_id: /^-?\d+$/.test(id) ? id : '@' + id.replace(/^@/, '') }).catch(() => null)
    if (r && r.ok && r.result) { id = String(r.result.id); name = r.result.title || name } else if (!/^-\d+$/.test(id)) return 'این گروه پیدا نشد؛ آیدی عددی‌اش را بفرست (مثل -100…).'
  } else return 'آیدی گروه درست نیست.'
  if (w.op === 'unhush') { if (!L[id]) return `🔊 «${name || id}» ساکت نبود.`; delete L[id]; await kv.put(K, JSON.stringify(L)); return `🔊 ربات در «${name || id}» دوباره حرف می‌زند.` }
  L[id] = { t: name, at: Date.now() }; await kv.put(K, JSON.stringify(L))
  return `🤐 ربات در «${name || id}» دیگر هیچ چیزی نمی‌گوید: نه جواب، نه دکمه، نه پست زمان‌دار.\nبرگرداندن: /unhush ${id}\nفهرست: /hushlist`
}
