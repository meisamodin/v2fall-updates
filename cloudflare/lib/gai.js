// 🧠 One-word AI helpers on a reply (round 31): reply to a message and write the word (or mention the bot with it)
//  «مؤدبانه کن» / «رسمی کن» / «کوتاه کن»   — a politer, more formal or shorter version
//  «خلاصه کن»                             — a link's page (or a long text) in three lines
//  «این درسته؟» / «شایعه‌ست؟»              — the claim checked against the web: true, false or unclear, with sources
//  «این عکس چیه؟»                         — what is in a picture (a plant, a dish, a place…)
//  «حلش کن»                               — homework help: a question (text or photo) explained step by step
//  «غلط‌گیری»                             — Persian spelling and style fixed
//  «ترجمه کن»                             — to Persian (or to English when it is Persian)
//  «جواب خوب چی بدم؟»                     — three good answers to a hard message
// Limited per group (30 an hour) so the free models are not used up by one chat.
import { runChain } from './llm.js'
import { seeImage, readPages } from './groupbot.js'
import { rlOver } from './rl.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return { ok: false } }
}

const WORDS = [
  [/^(مؤدبانه|مودبانه|محترمانه)(ش)? ?کن$/, 'polite'], [/^رسمی(ش)? ?کن$/, 'formal'], [/^کوتاه(ش)? ?کن$/, 'short'],
  [/^خلاصه(ش)? ?کن$/, 'sum'], [/^(این )?(درسته|راسته|شایعه[‌ ]?(است|ست|اس))\s*[؟?]*$/, 'fact'],
  [/^(این )?(عکس )?چیه\s*[؟?]*$/, 'pic'], [/^(حلش ?کن|کمک درسی|توضیح بده)$/, 'hw'],
  [/^(غلط[‌ ]?گیری|غلط[‌ ]?هاش رو بگیر|ویرایش کن)$/, 'proof'], [/^ترجمه(ش)? ?کن$/, 'tr'],
  [/^(جواب خوب چی بدم|چی جواب بدم)\s*[؟?]*$/, 'reply'],
]
export function aiWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').trim()
  for (const [re, k] of WORDS) if (re.test(t)) return k
  return ''
}

const SYS = {
  polite: 'Rewrite the user message so it is polite and kind but says the same thing. Persian if the original is Persian. Output only the rewritten text.',
  formal: 'Rewrite the message in a formal, official register (اداری). Same language. Output only the text.',
  short: 'Shorten the message to its essentials, at most two sentences, same language. Output only the text.',
  sum: 'Summarise in Persian in exactly three short lines starting with •. No intro.',
  proof: 'Fix Persian spelling, spacing (نیم‌فاصله), punctuation and grammar without changing the meaning or tone. Output only the corrected text.',
  tr: 'Translate. If the text is Persian, translate to natural English; otherwise translate to natural Persian. Output only the translation.',
  reply: 'Write three different good replies (in the same language) to the message: one warm, one neutral, one firm but polite. Number them 1-3. Short.',
  hw: 'You are a patient tutor for Iranian students. Explain the solution step by step in Persian, simply, ending with the final answer on its own line. Do not only give the answer.',
  fact: 'You check a claim against the given web snippets. Answer in Persian: first line one of «✅ درست است»، «❌ نادرست است»، «⚠️ معلوم نیست»; then two short sentences why; then up to two source domains. Never invent sources; if the snippets do not settle it, say unclear. Never take sides on politics; for political claims only say what sources report.',
}
const strip = h => String(h).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

async function photoBytes(env, msg) {
  const ph = msg.photo ? msg.photo[msg.photo.length - 1] : msg.document && /^image\//.test(msg.document.mime_type || '') ? msg.document : null
  if (!ph) return null
  const f = await call(env, 'getFile', { file_id: ph.file_id })
  if (!f || !f.ok || (f.result.file_size || 0) > 8e6) return null
  const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`)
  return r.ok ? new Uint8Array(await r.arrayBuffer()) : null
}

export async function aiHelp(ctx, m, kind) {
  const { env } = ctx, chat = m.chat.id, r = m.reply_to_message
  const reply = { reply_parameters: { message_id: (r || m).message_id, allow_sending_without_reply: true } }
  const say = text => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, reply))
  if (!r) { await say('روی پیام یا عکس مورد نظر ریپلای کن و همین را بنویس 🙂'); return true }
  if (await rlOver('ai:' + chat, 30, 3600)) { await say('⏳ این گروه در این ساعت زیاد از هوش مصنوعی استفاده کرده؛ کمی بعد دوباره.'); return true }
  call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
  const text = String(r.text || r.caption || '').trim()
  const run = async (sys, user) => { const a = await runChain(env, sys, [{ role: 'system', content: sys }, { role: 'user', content: user }], { budget: 22000, maxTokens: 900 }).catch(() => null); return a && a.answer ? String(a.answer).trim() : '' }
  let out = ''
  if (kind === 'pic' || (kind === 'hw' && !text)) {
    const b = await photoBytes(env, r)
    if (!b) { await say('روی یک عکس ریپلای کن.'); return true }
    const seen = await seeImage(env, b, kind === 'pic' ? 'Say in Persian what this picture shows: the object, plant, animal, dish or place, and one or two useful facts. Short. Never identify real people by their face.' : 'Copy the exact question text and any numbers, formulas or figure labels from this picture.', true).catch(() => '')
    if (!seen) { await say('😕 الان نتوانستم عکس را بخوانم؛ کمی بعد دوباره.'); return true }
    out = kind === 'pic' ? String(seen).trim() : await run(SYS.hw, seen)
  } else if (kind === 'sum') {
    const url = (text.match(/https?:\/\/[^\s]+/) || [])[0] || ((r.entities || r.caption_entities || []).find(e => e.type === 'text_link') || {}).url
    let body = text
    if (url) { try { const p = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; V2FallBot/1.0)' }, signal: AbortSignal.timeout(7000), redirect: 'follow' }); if (p.ok && /text\/html|text\/plain/.test(p.headers.get('content-type') || '')) body = strip((await p.text()).slice(0, 300000)).slice(0, 9000) } catch (e) {} }
    if (body.length < 80) { await say('متن یا صفحه برای خلاصه کردن خیلی کوتاه است.'); return true }
    out = await run(SYS.sum, body)
  } else if (kind === 'fact') {
    if (text.length < 10) { await say('روی یک خبر یا ادعا ریپلای کن.'); return true }
    const web = await readPages(text.slice(0, 200)).catch(() => '')
    out = web ? await run(SYS.fact, `Claim: ${text.slice(0, 1500)}\n\nWeb snippets:\n${web}`) : '⚠️ الان نتوانستم در وب بگردم؛ کمی بعد دوباره.'
  } else {
    if (!text) { await say('روی یک پیام متنی ریپلای کن.'); return true }
    out = await run(SYS[kind], text.slice(0, 4000))
  }
  if (!out) { await say('😕 الان جوابی نیامد؛ کمی بعد دوباره.'); return true }
  const head = { polite: '🕊 نسخه‌ی مؤدبانه', formal: '🏛 نسخه‌ی رسمی', short: '✂️ کوتاه‌شده', sum: '🧾 خلاصه', fact: '🔎 بررسی', pic: '🖼 این عکس', hw: '📚 حل قدم‌به‌قدم', proof: '🖊 غلط‌گیری‌شده', tr: '🌐 ترجمه', reply: '💬 سه جواب پیشنهادی' }[kind]
  await say(`<b>${head}</b>\n\n${esc(out.slice(0, 3500))}`)
  return true
}
