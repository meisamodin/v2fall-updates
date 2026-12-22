// 🧠 More AI and community tools (round 31g–31j):
//  /minutes («صورتجلسه»)            — decisions, tasks and who does each, from the group's recent talk
//  /debate («بحث رو جمع کن»)         — a neutral summary of the sides of a discussion and where they agree
//  /judge («کی راست میگه؟»)          — a joke verdict for a fun argument (clearly for laughs)
//  «از حافظ بپرس: …»                 — an imagined answer in a historical figure's voice (learning and fun)
//  «نامه بنویس: …»                   — a letter in the right tone (leave request, birthday wish, complaint…)
//  «با مرغ و سیب‌زمینی چی بپزم؟»      — a dish and a short recipe from what is at home
//  /capsule («کپسول زمان»)            — a message posted back in the group one year later
//  /milestones on                    — a small celebration at round member counts (100, 500, 1000…)
//  /morning on                       — a morning card at about 9: outages, which sites open, global incidents
//  /missyou on                       — a weekly note to the admins about regulars who went quiet (admins only)
// Everything new is off until an admin turns it on, except the on-demand AI helpers.
import { runChain } from './llm.js'
import { rlOver } from './rl.js'
import { ghGet, ghSave, link } from './ghelp.js'
import { isAdmin, groupAdmins, memRead, downCount } from './groupbot.js'
import { ISP, SITES, siteSummary } from './radar.js'
import { globalIncidents } from './global.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rp(m)))
const post = (env, chat, text) => call(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } })
const typing = (env, chat) => call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
async function ai(env, sys, text, max = 700) { const a = await runChain(env, sys, [{ role: 'user', content: String(text).slice(0, 12000) }], { budget: 20000, maxTokens: max }).catch(() => null); return a && a.answer ? a.answer.trim() : '' }
const talk = rows => rows.filter(x => x.t && !/^\//.test(x.t)).map(x => `${x.n}${x.r ? ' (در جواب ' + x.r + ')' : ''}: ${String(x.t).slice(0, 300)}`).join('\n')

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) { await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS capsule (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, uid INTEGER, n TEXT, t TEXT, at INTEGER, due INTEGER)'), d.prepare('CREATE INDEX IF NOT EXISTS capsule_due ON capsule (due)'), d.prepare('CREATE TABLE IF NOT EXISTS gsmart_on (chat INTEGER, k TEXT, PRIMARY KEY (chat, k))')]); READY = true }
  return d
}

export const SMART_CMDS = ['minutes', 'debate', 'judge', 'capsule', 'milestones', 'morning', 'missyou']
const FIG = { حافظ: 'Hafez, the 14th-century Persian poet', سعدی: 'Saadi, the 13th-century Persian poet', مولانا: 'Rumi (Molana)', مولوی: 'Rumi (Molana)', فردوسی: 'Ferdowsi, the poet of the Shahnameh', خیام: 'Omar Khayyam, poet, mathematician and astronomer', 'ابن سینا': 'Avicenna (Ibn Sina), physician and philosopher', 'ابوعلی سینا': 'Avicenna (Ibn Sina)', کوروش: 'Cyrus the Great', انیشتین: 'Albert Einstein', 'رازی': 'Razi (Rhazes), the physician and chemist', 'پروین اعتصامی': 'Parvin Etesami, the poet', 'نیوتن': 'Isaac Newton', 'تسلا': 'Nikola Tesla', 'شکسپیر': 'William Shakespeare' }
const FIGRE = new RegExp('^(?:از|با) (' + Object.keys(FIG).join('|') + ') (?:بپرس|بپرسم|حرف بزن|سوال کن)[:：،]?\\s*([\\s\\S]{2,600})$')
// a word without a slash → [kind, arg]
export function smartWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  if (/^صورت ?جلسه( بنویس| کن)?$/.test(t)) return ['minutes', '']
  if (/^(بحث (رو|را) جمع (کن|بندی کن)|جمع ?بندی بحث|دو طرف بحث)$/.test(t)) return ['debate', '']
  if (/^کی راست (میگه|می ?گه|می ?گوید)[؟?]*$/.test(t)) return ['judge', '']
  { const c = /^کپسول زمان(?:\s+([\d۰-۹]{1,2})\s*(سال|ماه))?[:：]?\s*(\S[\s\S]*)$/.exec(t); if (c) return ['capsule', (c[1] ? c[1] + c[2] + '|' : '') + c[3]] }
  const f = FIGRE.exec(t); if (f) return ['figure', f[1] + '\n' + f[2]]
  const l = /^نامه بنویس[:：،]?\s*([\s\S]{3,500})$/.exec(t); if (l) return ['letter', l[1]]
  if (/^(امشب|امروز|ناهار|شام)? ?چی (بپزیم|بپزم|درست کنیم|درست کنم)[؟?]*$/.test(t)) return ['cook', '']
  const c = /^با ([\s\S]{2,120}) چی (بپزم|بپزیم|درست کنم|درست کنیم)[؟?]*$/.exec(t); if (c) return ['cook', c[1]]
  return null
}

export async function smartCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  const lim = async (k, n, sec) => { if (await rlOver(k + ':' + chat, n, sec)) { await say(env, m, '⏳ کمی بعد دوباره امتحان کن.'); return true } return false }
  if (cmd === 'minutes' || cmd === 'debate' || cmd === 'judge') {
    if (priv) { await say(env, m, 'این برای گروه‌هاست.'); return true }
    if (await lim('sm' + cmd, 6, 3600)) return true
    const rows = await memRead(chat, env, cmd === 'judge' ? 25 : cmd === 'debate' ? 80 : 150)
    const tx = talk(rows); if (tx.length < 200) { await say(env, m, 'هنوز حرف کافی نزده‌اید که جمع‌بندی کنم.'); return true }
    await typing(env, chat)
    const sys = {
      minutes: 'You write meeting minutes in Persian from a Telegram group discussion. Sections with emoji headings: ✅ تصمیم‌ها, 📋 کارها (each task with who does it, if said), ❓ سؤال‌های باز. Only what was really said; short bullet lines; if nothing was decided, say so. No commentary.',
      debate: 'Summarise a disagreement in a Persian Telegram group neutrally. Give: 🅰️ the first view and its best reasons, 🅱️ the second view and its best reasons, 🤝 what both agree on, 💡 one calm suggestion to move forward. Do not pick a winner. No names of people, describe the views. Short lines.',
      judge: 'You are a funny, kind joke-judge for a light argument in a Persian Telegram group. Read the last messages and give a playful «حکم دادگاه شوخی»: who is «right» and two silly reasons, then a funny «جریمه» like buying ice cream. Clearly for laughs; never insult, never touch religion, politics or appearance. Max 5 short lines in Persian.' }[cmd]
    const a = await ai(env, sys, tx, cmd === 'judge' ? 300 : 900)
    await say(env, m, a ? { minutes: '📜 <b>صورتجلسه</b>\n\n', debate: '⚖️ <b>جمع‌بندی بحث</b>\n\n', judge: '👨‍⚖️ <b>دادگاه شوخی</b>\n\n' }[cmd] + esc(a.slice(0, 3500)) + (cmd === 'judge' ? '\n\n<i>فقط برای خنده 😄</i>' : '') : 'الان نشد؛ دوباره بزن.')
    return true
  }
  if (cmd === 'figure') {
    if (await lim('smfig', 15, 3600)) return true
    const [who, q] = [arg.split('\n')[0], arg.split('\n').slice(1).join('\n')]
    await typing(env, chat)
    const a = await ai(env, `Answer in Persian as an imagined ${FIG[who] || who} would, in their voice and with what they knew in their own time (say so kindly if the question is about things after their time). Short: at most 6 lines. For learning and fun; never put modern political opinions in their mouth.`, q, 500)
    await say(env, m, a ? `🎭 <b>${esc(who)}</b> (خیالی):\n\n${esc(a.slice(0, 2500))}\n\n<i>پاسخ ساخته‌ی هوش مصنوعی است، نه سخن واقعی ${esc(who)}.</i>` : 'الان نشد؛ دوباره بزن.')
    return true
  }
  if (cmd === 'letter') {
    if (await lim('smlet', 15, 3600)) return true
    await typing(env, chat)
    const a = await ai(env, 'Write the letter or message the user describes, in Persian, in the right tone (formal for offices and managers, warm for family). Leave [ ] blanks for names or dates you do not know. Reply with the letter only.', arg, 900)
    await say(env, m, a ? '✉️ <b>نامه‌ات آماده است</b>\n\n' + esc(a.slice(0, 3500)) : 'الان نشد؛ دوباره بزن.')
    return true
  }
  if (cmd === 'cook') {
    if (await lim('smcook', 15, 3600)) return true
    await typing(env, chat)
    const a = await ai(env, 'Suggest Persian home cooking. ' + (arg ? 'The user has these at home: ' + arg + '. Suggest one dish that uses them (other common pantry items are fine)' : 'Suggest one Iranian dish for tonight that is easy and loved, and one quick alternative') + '. Give the dish name, ingredients in one line, and 4–6 short steps. Persian, short.', arg || 'شام امشب', 700)
    await say(env, m, a ? '🍽 <b>پیشنهاد آشپزی</b>\n\n' + esc(a.slice(0, 3000)) + '\n\n<i>رأی‌گیری بین چند غذا: /poll</i>' : 'الان نشد؛ دوباره بزن.')
    return true
  }
  const d = await db(env); if (!d) return false
  if (cmd === 'capsule') {
    if (!arg) { await say(env, m, '🕰 <b>کپسول زمان</b>: بنویس «کپسول زمان: …» (یک سال بعد) یا «کپسول زمان ۵ سال: …» / «کپسول زمان ۶ ماه: …» — در پیوی برای خودت، در گروه برای گروه.'); return true }
    const c = await d.prepare('SELECT COUNT(*) AS n FROM capsule WHERE chat = ?').bind(chat).first()
    if (c && c.n >= 200) { await say(env, m, 'این گفتگو ۲۰۰ کپسول دارد؛ کافی است 🙂'); return true }
    const pm = /^([\d۰-۹]{1,2})(سال|ماه)\|([\s\S]+)$/.exec(arg), nn = pm ? Math.max(1, Math.min(pm[2] === 'سال' ? 10 : 120, +String(pm[1]).replace(/[۰-۹]/g, z => '۰۱۲۳۴۵۶۷۸۹'.indexOf(z)))) : 1, unit = pm ? pm[2] : 'سال', body = pm ? pm[3] : arg
    await d.prepare('INSERT INTO capsule (chat, uid, n, t, at, due) VALUES (?, ?, ?, ?, ?, ?)').bind(chat, u.id || 0, String(u.first_name || '').slice(0, 30), body.slice(0, 1500), now(), now() + nn * (unit === 'سال' ? 365 : 30) * 86400).run()
    await say(env, m, `🕰 در کپسول زمان گذاشته شد؛ ${fa(nn)} ${unit} دیگر همین‌جا ${priv ? 'برایت می‌فرستم' : 'منتشر می‌شود'}. ✨`); return true
  }
  if (['milestones', 'morning', 'missyou'].includes(cmd)) {
    if (priv) { await say(env, m, 'این برای گروه‌هاست.'); return true }
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const on = /^(on|روشن|1)$/i.test(arg), off = /^(off|خاموش|0)$/i.test(arg)
    if (on) await d.prepare('INSERT OR IGNORE INTO gsmart_on (chat, k) VALUES (?, ?)').bind(chat, cmd).run()
    if (off) await d.prepare('DELETE FROM gsmart_on WHERE chat = ? AND k = ?').bind(chat, cmd).run()
    const st = await d.prepare('SELECT 1 FROM gsmart_on WHERE chat = ? AND k = ?').bind(chat, cmd).first()
    const what = { milestones: '🎉 <b>جشن عددهای رند</b>: وقتی گروه به ۱۰۰، ۲۰۰، … و ۱۰۰۰ عضو رسید، یک پیام جشن با اسم آن عضو', morning: '🚦 <b>کارت صبح</b>: حدود ساعت ۹ صبح وضعیت قطعی اپراتورها، سایت‌های باز و اختلال‌های جهانی', missyou: '🫂 <b>دلمون تنگ شده</b>: هفته‌ای یک بار به ادمین‌ها (در پیوی) اسم اعضای فعالی که دو هفته است ساکت شده‌اند؛ هیچ پیامی در گروه نمی‌رود' }[cmd]
    await say(env, m, `${what}: ${st ? 'روشن' : 'خاموش'}\n<code>/${cmd} on</code> · <code>/${cmd} off</code>`)
    return true
  }
  return false
}

// on join: round member counts (only where /milestones is on)
export async function smartJoin(ctx, m) {
  const { env } = ctx, d = await db(env); if (!d) return
  if (!(await d.prepare("SELECT 1 FROM gsmart_on WHERE chat = ? AND k = 'milestones'").bind(m.chat.id).first())) return
  const r = await call(env, 'getChatMemberCount', { chat_id: m.chat.id }), n = r && r.ok ? r.result : 0
  const p = (m.new_chat_members || []).filter(x => !x.is_bot)[0]
  if (!p || n < 100 || n % (n >= 1000 ? 1000 : 100) !== 0) return
  if (await rlOver('mile:' + m.chat.id + ':' + n, 1, 86400 * 30)) return
  await post(env, m.chat.id, `🎉🎉🎉 <b>گروه ${fa(n)} نفره شد!</b>\n${link(p)} عضو شماره‌ی ${fa(n)} است — خوش آمدی! 🥳\nممنون از همه که این جمع را ساختید ❤️`)
}

// the cron: capsules that are due, the morning card around 9:00 Tehran, the weekly «we miss you» on Fridays
export async function smartCron(env) {
  const d = await db(env); if (!d) return
  const due = (await d.prepare('SELECT * FROM capsule WHERE due < ? LIMIT 30').bind(now()).all()).results || []
  for (const c of due) {
    await d.prepare('DELETE FROM capsule WHERE id = ?').bind(c.id).run()
    await post(env, c.chat, `🕰 <b>کپسول زمان</b> — ${fa(Math.max(1, Math.round((now() - c.at) / 86400 / 30)))} ماه پیش ${c.uid ? link({ id: c.uid, first_name: c.n }) : esc(c.n)} نوشت:\n\n${esc(c.t)}`)
  }
  const t = new Date(Date.now() + 12600000), h = t.getUTCHours(), day = t.toISOString().slice(0, 10)
  if (h === 9 && t.getUTCMinutes() < 20 && !(await rlOver('morning:' + day, 1, 86400))) {
    const chats = (await d.prepare("SELECT chat FROM gsmart_on WHERE k = 'morning' LIMIT 300").all()).results || []
    if (chats.length) { const card = await morningCard(env); for (const c of chats) { const r = await post(env, c.chat, card); if (r && !r.ok && /kicked|not found|chat not found/i.test(r.description || '')) await d.prepare("DELETE FROM gsmart_on WHERE chat = ? AND k = 'morning'").bind(c.chat).run() } }
  }
  if (t.getUTCDay() === 5 && h === 11 && !(await rlOver('missyou:' + day, 1, 86400))) {
    const chats = (await d.prepare("SELECT chat FROM gsmart_on WHERE k = 'missyou' LIMIT 200").all()).results || []
    for (const c of chats) {
      const q = (await d.prepare('SELECT uid, MAX(n) AS n, COUNT(*) AS k, MAX(at) AS last FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY uid HAVING k >= 30 AND last < ? ORDER BY k DESC LIMIT 10').bind(c.chat, now() - 75 * 86400, now() - 14 * 86400).all().catch(() => ({ results: [] }))).results || []
      if (!q.length) continue
      const ti = await call(env, 'getChat', { chat_id: c.chat }), title = ti && ti.ok ? ti.result.title : ''
      const text = `🫂 <b>دلمون تنگ شده</b> — ${esc(title)}\nاین اعضای فعال دو هفته است چیزی ننوشته‌اند؛ شاید یک سلام حالشان را خوب کند:\n\n` + q.map(x => `• ${link({ id: x.uid, first_name: x.n })} (${fa(x.k)} پیام در دو ماه)`).join('\n') + '\n\n<i>فقط برای ادمین‌ها؛ در گروه چیزی فرستاده نشد. خاموش کردن: /missyou off</i>'
      for (const a of (await groupAdmins(env, c.chat)).slice(0, 10)) await post(env, a, text)
    }
  }
}

const OPS = [197207, 44244, 58224, 57218, 31549, 43754, 16322]
export async function morningCard(env) {
  const [sum, inc, downs] = await Promise.all([env.STATS ? siteSummary(env.STATS).catch(() => null) : null, globalIncidents().catch(() => []), Promise.all(OPS.map(async a => [a, await downCount(env, a).catch(() => 0)]))])
  const nm = a => (ISP[a] || [])[0] || 'AS' + a
  const L = ['🚦 <b>چراغ اینترنت امروز</b>', '']
  const hot = downs.filter(x => x[1] >= 3)
  L.push(hot.length ? '🔴 قطعی گزارش‌شده: ' + hot.map(([a, n]) => `${nm(a)} (${fa(n)})`).join('، ') : '🟢 الان قطعی گسترده‌ای گزارش نشده.')
  for (const o of ((sum && sum.ops) || []).filter(o => ISP[o.a]).slice(0, 3)) {
    const open = o.s.filter(x => x.n >= 3 && (x.now != null ? x.now : x.ok / x.n * 100) >= 70).map(x => SITES[x.s][1])
    const shut = o.s.filter(x => x.n >= 3 && (x.now != null ? x.now : x.ok / x.n * 100) < 30).map(x => SITES[x.s][1])
    const light = shut.length > open.length ? '🔴' : shut.length ? '🟡' : '🟢'
    L.push(`${light} ${nm(o.a)}: ${open.length ? 'باز: ' + open.slice(0, 5).join('، ') : ''}${open.length && shut.length ? ' · ' : ''}${shut.length ? 'بسته: ' + shut.slice(0, 5).join('، ') : ''}`)
  }
  if (inc.length) L.push('🌐 اختلال جهانی: ' + inc.slice(0, 3).map(i => i.fa).join('، '))
  L.push('', 'وضعیت لحظه‌ای: «مشکل از منه؟» · «اینستا بازه؟» · نقشه: v2fall.com/radar')
  return L.join('\n')
}
