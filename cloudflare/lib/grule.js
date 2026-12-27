// /rule (owner only): say what you want in plain Persian — «خبر خودرو نذار»، «شب‌ها از ۱ تا ۷ پست نکن»، «ساعتی ۴ تا
// پست بس است»، «پست روزانه‌ی هوا را در @x بزن» — the AI turns it into the bot's own settings, the owner sees exactly
// what will change, and nothing changes until they press «اعمال». Only known settings, each checked here.
import { FS, cfgGet, cfgSave } from './feed.js'
import { runChain } from './llm.js'
const SYS = `You turn the owner's instruction (Persian or English) into changes of a Telegram bot's settings. Answer ONE JSON object only:
{"feed":{"on":bool,"rate":int 1-30 posts per hour,"gap":int 0-120 minutes between posts,"quiet":"H-H" hours (Tehran) with no posts or "" for none,"digest":bool (21:00 daily summary),"tags":bool (hashtags),"mode":"auto"|"review" (review = owner approves each post),"block_add":[words never to post],"block_remove":[words]},"wxpost":"@channel" or "off","say":"one short Persian sentence describing the change"}
Include only the keys the instruction asks to change. If nothing matches these settings, answer {"say":"<short Persian sentence: what you can change>"}.`
const call = async (env, method, body) => { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
function clean(j) {
  const o = {}, f = j && j.feed
  if (f && typeof f === 'object') {
    const x = {}
    if (typeof f.on === 'boolean') x.on = f.on
    if (Number.isInteger(+f.rate) && +f.rate >= 1 && +f.rate <= 30) x.rate = +f.rate
    if (Number.isInteger(+f.gap) && +f.gap >= 0 && +f.gap <= 120) x.gap = +f.gap
    if (typeof f.quiet === 'string' && (/^\d{1,2}-\d{1,2}$/.test(f.quiet) || f.quiet === '')) x.quiet = f.quiet
    if (typeof f.digest === 'boolean') x.digest = f.digest
    if (typeof f.tags === 'boolean') x.tags = f.tags
    if (f.mode === 'auto' || f.mode === 'review') x.mode = f.mode
    for (const k of ['block_add', 'block_remove']) if (Array.isArray(f[k])) x[k] = f[k].map(w => String(w).trim().slice(0, 40)).filter(w => w.length >= 2).slice(0, 20)
    if (Object.keys(x).length) o.feed = x
  }
  if (typeof j.wxpost === 'string' && (/^@[A-Za-z0-9_]{5,}$/.test(j.wxpost) || j.wxpost === 'off')) o.wxpost = j.wxpost
  return o
}
const LBL = { on: 'فید روشن', rate: 'پست در ساعت', gap: 'فاصله‌ی پست‌ها (دقیقه)', quiet: 'ساعت‌های سکوت', digest: 'خلاصه‌ی ساعت ۲۱', tags: 'هشتگ', mode: 'حالت', block_add: 'کلمه‌های ممنوع جدید', block_remove: 'برداشتن از ممنوع‌ها' }
const show = v => v === true ? 'بله' : v === false ? 'خیر' : Array.isArray(v) ? v.join('، ') : v === 'auto' ? 'خودکار' : v === 'review' ? 'با تأیید تو' : v === '' ? 'ندارد' : String(v)
export async function ruleCmd(env, chat, text) {
  text = String(text || '').trim()
  if (text.length < 3) { const c = await cfgGet(env); return call(env, 'sendMessage', { chat_id: chat, text: `📜 قانون‌گذاری با زبان ساده\nبنویس «/rule» و بعد خواسته‌ات، مثلاً:\n• /rule خبر خودرو و فوتبال نذار\n• /rule شب‌ها از ۱ تا ۷ صبح پست نکن\n• /rule ساعتی ۴ پست بس است، بینشان ۱۰ دقیقه فاصله باشد\n• /rule هر شب خلاصه‌ی خبرها را بزن\n\nالان: فید ${c.on ? 'روشن' : 'خاموش'} · ${c.rate} پست در ساعت · فاصله ${c.gap || 0} دقیقه · سکوت ${c.quiet || 'ندارد'} · هشتگ ${c.tags === false ? 'خاموش' : 'روشن'} · ممنوع‌ها: ${(c.block || []).join('، ') || 'هیچ'}` }) }
  const r = await runChain(env, SYS, [{ role: 'system', content: SYS }, { role: 'user', content: text }], { maxTokens: 400, tries: 10, budget: 30000 }).catch(() => null)
  let j = null; try { j = JSON.parse(String(r && r.answer || '').match(/\{[\s\S]*\}/)[0]) } catch (e) {}
  if (!j) return call(env, 'sendMessage', { chat_id: chat, text: 'منظورت را نفهمیدم؛ ساده‌تر بنویس (مثلاً «خبر خودرو نذار»).' })
  const ch = clean(j)
  if (!Object.keys(ch).length) return call(env, 'sendMessage', { chat_id: chat, text: '🤔 ' + String(j.say || 'این را نمی‌توانم با تنظیمات ربات انجام بدهم.').slice(0, 300) + '\n\nفعلاً این‌ها را می‌توانم: روشن/خاموش فید، تعداد و فاصله‌ی پست‌ها، ساعت‌های سکوت، خلاصه‌ی شبانه، هشتگ، حالت تأیید، کلمه‌های ممنوع، پست روزانه‌ی هوا.' })
  const k = Math.random().toString(36).slice(2, 10)
  await FS(env).put('rule:' + k, JSON.stringify(ch), { expirationTtl: 3600 })
  const lines = [...Object.entries(ch.feed || {}).map(([a, v]) => `• ${LBL[a] || a}: ${show(v)}`), ...(ch.wxpost ? [`• پست روزانه‌ی هوا: ${ch.wxpost === 'off' ? 'خاموش' : ch.wxpost}`] : [])]
  return call(env, 'sendMessage', { chat_id: chat, text: `📜 ${String(j.say || 'این تغییرها:').slice(0, 200)}\n\n${lines.join('\n')}\n\nاعمال کنم؟`, reply_markup: { inline_keyboard: [[{ text: '✅ اعمال', callback_data: 'rule:y:' + k }, { text: '✖️ نه', callback_data: 'rule:n:' + k }]] } })
}
export async function ruleCb(env, c) {
  if (!/^rule:/.test(c.data || '')) return false
  const [, a, k] = c.data.split(':')
  const done = t => Promise.all([call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t }), call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } })])
  if (String(c.from.id) !== String(env.TELEGRAM_ADMIN_ID || '')) { await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'فقط صاحب ربات.', show_alert: true }); return true }
  if (a === 'n') { await done('لغو شد'); return true }
  const ch = JSON.parse(await FS(env).get('rule:' + k) || 'null'); if (!ch) { await done('منقضی شده؛ دوباره بنویس'); return true }
  if (ch.feed) { const cfg = await cfgGet(env); const f = ch.feed; for (const x of ['on', 'rate', 'gap', 'quiet', 'digest', 'tags', 'mode']) if (x in f) cfg[x] = f[x]
    let b = Array.isArray(cfg.block) ? cfg.block : []; if (f.block_add) b = [...new Set([...b, ...f.block_add])]; if (f.block_remove) b = b.filter(w => !f.block_remove.includes(w)); cfg.block = b.slice(0, 100); await cfgSave(env, cfg) }
  if (ch.wxpost) { const w = JSON.parse(await FS(env).get('wx:post') || '{}'); if (ch.wxpost === 'off') delete w.to; else w.to = ch.wxpost; await FS(env).put('wx:post', JSON.stringify(w)) }
  await FS(env).put('rule:' + k, '', { expirationTtl: 60 }); await done('✅ اعمال شد'); return true
}
