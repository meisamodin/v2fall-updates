// premium emoji for any HTML message (owner, 29 Dec: «ایموجی پرمیوم برای گزارش زنده»): every emoji that has a premium
// version in the bot's map (tg:emoji — the owner sends premium emoji or a pack link to the bot) goes out as that one.
// Emoji already inside a tag (<tg-emoji>, a link text is fine) are left alone; with an empty map the text is unchanged.
let EM = null, EMT = 0
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('fa', { granularity: 'grapheme' }) : null
async function map(env) { if (!EM || Date.now() - EMT > 300e3) { try { EM = JSON.parse(await env.CODES.get('tg:emoji') || '{}') } catch (e) { EM = {} } EMT = Date.now() } return EM }
export async function premium(env, text) {
  if (!text || !SEG) return text
  const M = await map(env).catch(() => ({})); if (!M || !Object.keys(M).length) return text
  let out = '', tag = false, inEmo = 0
  for (const { segment: g } of SEG.segment(String(text))) {
    if (g === '<') tag = true
    if (!tag && !inEmo && /\p{Extended_Pictographic}|\u20E3/u.test(g)) { const id = M[g] || M[g.replace(/\uFE0F/g, '')]; out += id ? `<tg-emoji emoji-id="${id}">${g}</tg-emoji>` : g } else out += g
    if (g === '>') { tag = false; if (/<tg-emoji[^>]*>$/.test(out)) inEmo++; else if (/<\/tg-emoji>$/.test(out)) inEmo = Math.max(0, inEmo - 1) }
  }
  return out
}
// a Telegram call whose HTML text/caption gets premium emoji; if Telegram refuses them (a bot without the right), sent plain
export async function callP(env, call, method, p) {
  const html = p && p.parse_mode === 'HTML', k = p && (p.text != null ? 'text' : p.caption != null ? 'caption' : '')
  if (!html || !k) return call(env, method, p)
  const t = await premium(env, p[k]); if (t === p[k]) return call(env, method, p)
  const r = await call(env, method, Object.assign({}, p, { [k]: t }))
  if (r && r.ok === false && /emoji|entit/i.test(r.description || '')) return call(env, method, p)
  return r
}

// the whole body of a Telegram call (JSON text) → the same with premium emoji (server.mjs, for every call the bot makes)
const PICT = /\p{Extended_Pictographic}|\u20E3/u
function plainEnts(M, text) { // plain text: custom_emoji entities (UTF-16 offsets)
  const ents = []; let off = 0
  for (const { segment: g } of SEG.segment(text)) { if (PICT.test(g)) { const id = M[g] || M[g.replace(/\uFE0F/g, '')]; if (id) ents.push({ type: 'custom_emoji', offset: off, length: g.length, custom_emoji_id: id }) } off += g.length }
  return ents
}
function rows(M, rm) {
  if (!rm || !Array.isArray(rm.inline_keyboard)) return false; let ch = false
  for (const r of rm.inline_keyboard) for (const b of r || []) {
    if (!b || !b.text || b.icon_custom_emoji_id) continue
    const first = [...SEG.segment(b.text)][0], g = first && first.segment, id = g && PICT.test(g) && (M[g] || M[g.replace(/\uFE0F/g, '')])
    const rest = id && b.text.slice(g.length).trim()
    if (id && rest) { b.text = rest; b.icon_custom_emoji_id = id; ch = true }
  }
  return ch
}
export async function premiumBody(env, method, body) {
  if (!SEG) return body
  const M = await map(env).catch(() => ({})); if (!M || !Object.keys(M).length) return body
  let o; try { o = JSON.parse(body) } catch (e) { return body }
  let ch = false
  const one = async (x, k, ek, pk) => {
    if (typeof x[k] !== 'string' || !x[k]) return
    const pm = x[pk]
    if (pm === 'HTML') { const t = await premium(env, x[k]); if (t !== x[k]) { x[k] = t; ch = true } }
    else if (!pm && !(x[ek] && x[ek].length)) { const e = plainEnts(M, x[k]); if (e.length) { x[ek] = e; ch = true } }
  }
  await one(o, 'text', 'entities', 'parse_mode')
  await one(o, 'caption', 'caption_entities', 'parse_mode')
  if (Array.isArray(o.media)) for (const m of o.media) await one(m, 'caption', 'caption_entities', 'parse_mode')
  if (rows(M, o.reply_markup)) ch = true
  return ch ? JSON.stringify(o) : body
}
