// The setup wizard (owner, 28 Dec: «قوی‌تر از انتی‌دیجی و گروپ‌هلپ»): when the bot joins a new group it asks, in the group,
// what kind of group this is — one tap (an admin's) turns on the matching settings (the same templates as /template,
// plus football). Nothing changes without that tap; «بعداً» just removes the question. «/template undo» brings the old
// settings back.
import { applyTemplate } from './gfun.js'
import { footToggle } from './gfoot.js'
import { n10Toggle, n10On } from './gnext10.js'
import { isAdmin } from './groupbot.js'

async function call(env, method, body) { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})

const KINDS = [['sale', '🛒 فروش و تبلیغات'], ['study', '📚 درسی و آموزشی'], ['friends', '🎉 دوستانه و گپ'], ['football', '⚽ فوتبالی'], ['strict', '🛡 بزرگ و شلوغ (سخت‌گیر)']]
const WHAT = {
  sale: 'کپچا برای تازه‌واردها، ضد اسپم و کلاهبرداری، ضد جعل هویت ادمین',
  study: 'کپچا، بدون استیکر و گیف، حالت شب از ۰ تا ۶',
  friends: 'فیلتر فحش، ضد هجوم، سطح و رتبه و امتیاز تشکر',
  football: 'همه‌ی تنظیمات دوستانه + نتیجه‌ی زنده‌ی بازی‌ها در یک پیام',
  strict: 'کپچا، قفل لینک و فوروارد و منشن، ضد فلود سخت، ضد ربات'
}

const KIND_EN = { sale: '🛒 Sales & ads', study: '📚 Study', friends: '🎉 Friends & chat', football: '⚽ Football', strict: '🛡 Big & busy (strict)' }
const WHAT_EN = { sale: 'captcha for newcomers, anti-spam and anti-scam, admin impersonation guard', study: 'captcha, no stickers or GIFs, night mode 0–6', friends: 'bad-word filter, anti-raid, levels and thank-you points', football: 'everything in friends + live scores in one message', strict: 'captcha, links, forwards and mentions locked, strict anti-flood, anti-bot' }
async function wizardEn(env, chat, mid, title) {
  const rows = []; for (let i = 0; i < KINDS.length; i += 2) rows.push(KINDS.slice(i, i + 2).map(([k]) => B(KIND_EN[k], 'gw:' + k)))
  rows.push([B('⏭ Later, I will set it up myself', 'gw:later'), B('🇮🇷 فارسی', 'gw:fa')])
  const text = `👋 Hi! I'm <b>V2Fall</b>, here to help run «${esc(title || 'this group')}».\n\n<b>What kind of group is this?</b> One tap turns on the right settings (admins only; <code>/template undo</code> brings the old ones back).\n\n⚙️ Everything later in /panel\n⚠️ To moderate, the bot must be an admin (delete messages and restrict members).`
  return mid ? call(env, 'editMessageText', { chat_id: chat, message_id: mid, parse_mode: 'HTML', text, reply_markup: { inline_keyboard: rows } }) : call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text, reply_markup: { inline_keyboard: rows } })
}
export async function wizardAsk(env, chat, title) {
  const rows = []; for (let i = 0; i < KINDS.length; i += 2) rows.push(KINDS.slice(i, i + 2).map(([k, t]) => B(t, 'gw:' + k)))
  rows.push([B('⏭ بعداً، خودم تنظیم می‌کنم', 'gw:later'), B('🇬🇧 English', 'gw:en')])
  return call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `👋 سلام! من <b>V2Fall</b> هستم و از این به بعد کمک‌حال «${esc(title || 'گروه')}» هستم.\n\n<b>این گروه چه نوعی است؟</b> با یک لمس، تنظیمات مناسبش روشن می‌شود (فقط ادمین‌ها می‌توانند انتخاب کنند؛ هر وقت خواستید با <code>/template undo</code> برمی‌گردد).\n\n⚙️ بعداً همه‌چیز در /panel\n⚠️ برای مدیریت، ربات باید ادمین گروه باشد (با اجازه‌ی حذف پیام و محدود کردن اعضا).`, reply_markup: { inline_keyboard: rows } })
}

export async function wizardCb(ctx, c) {
  if (!/^gw:/.test(c.data || '')) return false
  const { env } = ctx, chat = c.message.chat.id, k = c.data.slice(3)
  const ans = (text, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: text || '', show_alert: !!alert })
  if (!(await isAdmin(env, chat, c.from.id))) { await ans('فقط ادمین‌های گروه می‌توانند انتخاب کنند 🙂', true); return true }
  if (k === 'en' || k === 'fa') { // the group's language: the wizard again in it, and the panel follows (gi18n.js)
    const { ghGet, ghSave } = await import('./ghelp.js'), s = await ghGet(env, chat); s.lang = k === 'en' ? 'en' : ''; await ghSave(env, chat, s); await ans('✅')
    if (k === 'en') await wizardEn(env, chat, c.message.message_id, c.message.chat.title)
    else { await call(env, 'deleteMessage', { chat_id: chat, message_id: c.message.message_id }); await wizardAsk(env, chat, c.message.chat.title) }
    return true
  }
  if (k === 'later') { await ans(); await call(env, 'deleteMessage', { chat_id: chat, message_id: c.message.message_id }); return true }
  const name = await applyTemplate(env, chat, k === 'football' ? 'friends' : k)
  if (!name) { await ans(); return true }
  if (k === 'football') {
    try { const r = await footToggle(env, chat); if (r === false) await footToggle(env, chat) } catch (e) {}
    try { if (!(await n10On(env, chat, 'livecard'))) await n10Toggle(env, chat, 'livecard') } catch (e) {}
  }
  await ans('✅')
  const t = (KINDS.find(x => x[0] === k) || [, name])[1]
  { const { ghGet } = await import('./ghelp.js'); if ((await ghGet(env, chat)).lang === 'en') { await call(env, 'editMessageText', { chat_id: chat, message_id: c.message.message_id, parse_mode: 'HTML', text: `✅ <b>«${esc(KIND_EN[k] || name)}» group is ready</b>\n\n${WHAT_EN[k] || ''}\n\nAll settings: /panel · Old settings back: <code>/template undo</code>` }); return true } }
  await call(env, 'editMessageText', { chat_id: chat, message_id: c.message.message_id, parse_mode: 'HTML', text: `✅ <b>گروه «${esc(t)}» آماده است</b>\n\n${WHAT[k] || ''}\n\nهمه‌ی تنظیمات: /panel · برگرداندن تنظیمات قبلی: <code>/template undo</code>\n📖 راهنمای کامل: v2fall.com/guide/bot` })
  return true
}
