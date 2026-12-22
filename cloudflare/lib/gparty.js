// Party games and price alerts for @v2fallbot:
//  🕵️ Mafia     — 5–15 players; roles in private (mafia, doctor, detective, citizens); night actions with buttons in
//                 private, day talk and a vote with buttons in the group; timers through /gtick
//  🔍 Spy       — 3–12 players; everyone gets the same place in private except the spy; talk, then vote out the spy
//  🎯 Truth or dare — clean questions and dares, for friendly groups
//  🟩 Wordle    — one Persian five-letter word a day, played in private; the coloured squares go to the group
//  💵 Price alerts — «وقتی دلار رسید ۱۲۰ هزار خبرم کن»: dollar/tether, 18k gold (per gram), gold ounce, bitcoin
// Game state: D1 games table through games.js (load/save/mutate), so two taps at once cannot both count.
import { load, save, drop, mutate, later, addPts, gameDb } from './games.js'
import { isAdmin, tetherToman, ounceUsd } from './groupbot.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && (u.first_name || u.username)) || 'کاربر').replace(/[\u200e\u200f]/g, '').slice(0, 18)
const now = () => Date.now()
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const pick = a => a[Math.floor(Math.random() * a.length)]
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const U = (text, url) => ({ text, url })
const BOT = 'https://t.me/v2fallbot'
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const tday = () => new Date(now() + 3.5 * 3600e3).toISOString().slice(0, 10)
const link = p => `<a href="tg://user?id=${p.id}">${esc(p.n)}</a>`
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const edit = (env, chat, mid, text, rows) => call(env, 'editMessageText', { chat_id: chat, message_id: mid, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: rows || [] } })
const ans = (env, c, text, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: text || '', show_alert: !!alert })
const thx = th => th ? { message_thread_id: th } : {}

export const PARTY_CMDS = ['mafia', 'spy', 'td', 'truth', 'wordle', 'alert', 'alerts']
export const PARTY_WORD = /^(مافیا|جاسوس|جرئت یا حقیقت|حقیقت یا جرئت|وردل)$/

// ================= 🕵️ Mafia =================
const MF_NIGHT = 60e3, MF_DAY = 90e3, MF_VOTE = 45e3
const ROLE = { m: '🔪 مافیا', d: '💉 دکتر', q: '🔎 کارآگاه', c: '👤 شهروند' }
function mfRoles(n) {
  const mafia = n <= 6 ? 1 : n <= 10 ? 2 : 3
  const r = Array(mafia).fill('m').concat(['d'], n >= 6 ? ['q'] : [])
  while (r.length < n) r.push('c')
  return shuffle(r)
}
const alive = s => s.pl.filter(p => p.a)
function mfWin(s) {
  const al = alive(s), m = al.filter(p => p.r === 'm').length
  if (!m) return 't'
  if (m >= al.length - m) return 'm'
  return ''
}
function mfJoinView(s) {
  return {
    text: `🕵️ <b>مافیا</b>\n\nبرای بازی «🙋 من هستم» را بزن. نقش هر کس <b>در پی‌وی ربات</b> می‌آید، پس اول ربات را استارت کن.\nحداقل ۵ و حداکثر ۱۵ نفر.\n\nبازیکن‌ها (${fa(s.pl.length)}): ${s.pl.map(link).join('، ') || '—'}`,
    rows: [[B('🙋 من هستم', 'pf:mj', 'success'), B('🚪 انصراف', 'pf:ml')], [B('▶️ شروع بازی', 'pf:ms', 'primary'), B('⏹ لغو', 'pf:mx', 'danger')], [U('🤖 استارت ربات', BOT)]],
  }
}
async function mafiaNew(ctx, m) {
  const { env } = ctx, chat = m.chat.id, th = m.is_topic_message ? m.message_thread_id : 0
  const old = await load(env, 'mf' + chat)
  if (old && old.ph !== 'end') { await say(env, chat, '🕵️ یک بازی مافیا در جریان است. (سازنده یا ادمین با /mafia stop متوقفش می‌کند)', null, thx(th)); return true }
  const s = { g: 'mf', chat, th, by: m.from.id, ph: 'join', pl: [], n: 0, day: 0 }
  const v = mfJoinView(s), r = await say(env, chat, v.text, v.rows, thx(th))
  s.mid = r && r.result && r.result.message_id
  await save(env, 'mf' + chat, s)
  return true
}
function mfNightRows(s, role, me) {
  const tg = alive(s).filter(p => role === 'd' ? true : role === 'm' ? p.r !== 'm' : p.id !== me)
  const rows = []
  for (let i = 0; i < tg.length; i += 2) rows.push(tg.slice(i, i + 2).map(p => B((role === 'm' ? '🔪 ' : role === 'd' ? '💉 ' : '🔎 ') + p.n, `pf:n${role}:${s.chat}:${p.id}:${s.n}`)))
  return rows
}
async function mfNight(ctx, s) {
  const { env } = ctx
  s.ph = 'night'; s.n++; s.kill = {}; s.save = 0; s.seen = 0; s.until = now() + MF_NIGHT
  await say(env, s.chat, `🌙 <b>شب ${fa(s.day + 1)}</b>\nشهر خوابید… مافیا، دکتر و کارآگاه در پی‌وی ربات کارشان را انجام می‌دهند (${fa(MF_NIGHT / 1000)} ثانیه).`, null, thx(s.th))
  const mafia = alive(s).filter(p => p.r === 'm')
  for (const p of alive(s)) {
    if (p.r === 'm') await say(env, p.id, `🌙 شب ${fa(s.day + 1)}: چه کسی را حذف کنیم؟${mafia.length > 1 ? '\n(هم‌تیمی‌ها: ' + mafia.filter(x => x.id !== p.id).map(x => esc(x.n)).join('، ') + '؛ رأی بیشتر برنده است)' : ''}`, mfNightRows(s, 'm', p.id))
    else if (p.r === 'd') await say(env, p.id, `🌙 شب ${fa(s.day + 1)}: چه کسی را نجات بدهی؟`, mfNightRows(s, 'd', p.id))
    else if (p.r === 'q') await say(env, p.id, `🌙 شب ${fa(s.day + 1)}: از چه کسی استعلام بگیری؟`, mfNightRows(s, 'q', p.id))
  }
  later(ctx, { g: 'pmf', chat: s.chat, n: s.n }, s.until)
}
async function mfDay(ctx, s) {
  const { env } = ctx
  const votes = Object.values(s.kill || {}), cnt = {}
  for (const v of votes) cnt[v] = (cnt[v] || 0) + 1
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])
  let victim = top.length ? +(top.filter(x => x[1] === top[0][1]).map(x => x[0]).sort(() => Math.random() - 0.5)[0]) : 0
  let msg
  if (!victim) msg = '☀️ صبح شد. دیشب مافیا کسی را انتخاب نکرد.'
  else if (victim === s.save) msg = '☀️ صبح شد. مافیا به یک نفر حمله کرد، ولی 💉 دکتر نجاتش داد! کسی حذف نشد.'
  else { const p = s.pl.find(x => x.id === victim); p.a = false; msg = `☀️ صبح شد. دیشب ${link(p)} توسط مافیا حذف شد. 🪦` }
  s.day++
  const w = mfWin(s)
  if (w) return mfEnd(ctx, s, w, msg)
  s.ph = 'day'; s.n++; s.until = now() + MF_DAY
  await say(env, s.chat, `${msg}\n\n🗣 <b>روز ${fa(s.day)}</b>: ${fa(MF_DAY / 1000)} ثانیه صحبت کنید؛ بعد رأی‌گیری می‌شود.\nزنده‌ها: ${alive(s).map(link).join('، ')}`, [[B('⏩ رأی‌گیری همین الان', 'pf:mvnow:' + s.n)]], thx(s.th))
  later(ctx, { g: 'pmf', chat: s.chat, n: s.n }, s.until)
}
function mfVoteRows(s) {
  const al = alive(s), rows = []
  for (let i = 0; i < al.length; i += 2) rows.push(al.slice(i, i + 2).map(p => B(`${p.n} (${fa(Object.values(s.votes || {}).filter(v => v === p.id).length)})`, `pf:mv:${p.id}:${s.n}`)))
  rows.push([B('🙅 رأی نمی‌دهم', `pf:mv:0:${s.n}`)])
  return rows
}
async function mfVote(ctx, s) {
  s.ph = 'vote'; s.n++; s.votes = {}; s.until = now() + MF_VOTE
  const r = await say(ctx.env, s.chat, `🗳 <b>رأی‌گیری روز ${fa(s.day)}</b> (${fa(MF_VOTE / 1000)} ثانیه): به نظرتان چه کسی مافیاست؟ فقط بازیکن‌های زنده رأی می‌دهند.`, mfVoteRows(s), thx(s.th))
  s.vmid = r && r.result && r.result.message_id
  later(ctx, { g: 'pmf', chat: s.chat, n: s.n }, s.until)
}
async function mfVoteEnd(ctx, s) {
  const cnt = {}
  for (const v of Object.values(s.votes || {})) if (v) cnt[v] = (cnt[v] || 0) + 1
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])
  let msg
  if (!top.length || (top[1] && top[1][1] === top[0][1])) msg = '🗳 رأی‌ها به نتیجه نرسید (مساوی یا بدون رأی)؛ کسی حذف نشد.'
  else { const p = s.pl.find(x => x.id === +top[0][0]); p.a = false; msg = `🗳 شهر ${link(p)} را با ${fa(top[0][1])} رأی بیرون کرد. نقشش: <b>${ROLE[p.r]}</b>` }
  if (s.vmid) await edit(ctx.env, s.chat, s.vmid, '🗳 رأی‌گیری تمام شد.')
  const w = mfWin(s)
  if (w) return mfEnd(ctx, s, w, msg)
  await say(ctx.env, s.chat, msg, null, thx(s.th))
  await mfNight(ctx, s)
}
async function mfEnd(ctx, s, w, msg) {
  s.ph = 'end'; s.n++
  const win = s.pl.filter(p => w === 'm' ? p.r === 'm' : p.r !== 'm')
  await say(ctx.env, s.chat, `${msg}\n\n🏁 <b>${w === 'm' ? '🔪 مافیا برد!' : '🏙 شهر برد!'}</b>\n\n${s.pl.map(p => `${p.a ? '' : '🪦 '}${link(p)}: ${ROLE[p.r]}`).join('\n')}\n\nبازی دوباره: /mafia`, null, thx(s.th))
  await addPts(ctx.env, s.chat, win.map(p => [p.id, p.n, 1]), 'mafia')
}
async function mafiaCb(ctx, c, p) {
  const { env } = ctx, k = p[1]
  // night actions come from private chats: pf:n<role>:<chat>:<target>:<n>
  if (k[0] === 'n' && k.length === 2) {
    const role = k[1], chat = +p[2], target = +p[3], n = +p[4]
    let note = ''
    const { s, r } = await mutate(env, 'mf' + chat, s => {
      if (s.ph !== 'night' || s.n !== n) return false
      const me = s.pl.find(x => x.id === c.from.id)
      if (!me || !me.a || me.r !== role) return false
      if (role === 'm') s.kill[me.id] = target
      else if (role === 'd') s.save = target
      else { if (s.seen) return false; s.seen = target; const t = s.pl.find(x => x.id === target); note = `🔎 ${t ? esc(t.n) : '?'} ${t && t.r === 'm' ? '<b>مافیاست!</b> 🔪' : 'مافیا <b>نیست</b>.'}` }
      return true
    })
    if (r !== true) { await ans(env, c, 'این انتخاب دیگر معتبر نیست.', true); return true }
    const t = s.pl.find(x => x.id === target)
    await ans(env, c, '✅ ثبت شد')
    await edit(env, c.message.chat.id, c.message.message_id, (role === 'm' ? `🔪 هدف تو: ${esc(t.n)}` : role === 'd' ? `💉 امشب ${esc(t.n)} را نجات می‌دهی.` : note) + '\n(تا پایان شب می‌توانی عوضش کنی؛ کارآگاه فقط یک بار)', role === 'q' ? [] : mfNightRows(s, role, c.from.id))
    // everyone with a job has acted: end the night early
    const need = alive(s).filter(x => x.r !== 'c')
    if (need.every(x => x.r === 'm' ? s.kill[x.id] : x.r === 'd' ? s.save : s.seen)) {
      const { r: r2 } = await mutate(env, 'mf' + chat, s2 => { if (s2.ph !== 'night' || s2.n !== n) return false; s2.n++; return true })
      if (r2 === true) { const s3 = await load(env, 'mf' + chat); s3.n--; await mfDay(ctx, s3); await save(env, 'mf' + chat, s3) }
    }
    return true
  }
  const chat = c.message.chat.id, u = c.from
  if (k === 'mj' || k === 'ml') {
    if (k === 'mj') { const t = await call(env, 'sendChatAction', { chat_id: u.id, action: 'typing' }); if (!t || !t.ok) { await ans(env, c, '🤖 اول ربات را در پی‌وی استارت کن (دکمه‌ی «استارت ربات»)، بعد دوباره «من هستم» را بزن؛ نقشت آنجا می‌آید.', true); return true } }
    const { s, r } = await mutate(env, 'mf' + chat, s => {
      if (s.ph !== 'join') return false
      const i = s.pl.findIndex(x => x.id === u.id)
      if (k === 'mj') { if (i >= 0 || s.pl.length >= 15) return false; s.pl.push({ id: u.id, n: nm(u), a: true }) } else { if (i < 0) return false; s.pl.splice(i, 1) }
      return true
    })
    if (r !== true) { await ans(env, c, k === 'mj' ? 'قبلاً اضافه شده‌ای یا ظرفیت پر است.' : 'در لیست نیستی.'); return true }
    await ans(env, c, k === 'mj' ? '🙋 اضافه شدی' : 'خارج شدی')
    const v = mfJoinView(s); await edit(env, chat, s.mid, v.text, v.rows)
    return true
  }
  if (k === 'mx') {
    const s = await load(env, 'mf' + chat)
    if (!s) { await ans(env, c); return true }
    if (s.by !== u.id && !(await isAdmin(env, chat, u.id))) { await ans(env, c, 'فقط سازنده یا ادمین.', true); return true }
    await drop(env, 'mf' + chat); await ans(env, c); await edit(env, chat, c.message.message_id, '🕵️ بازی مافیا لغو شد.')
    return true
  }
  if (k === 'ms') {
    const s0 = await load(env, 'mf' + chat)
    if (!s0 || s0.ph !== 'join') { await ans(env, c); return true }
    if (s0.by !== u.id && !(await isAdmin(env, chat, u.id))) { await ans(env, c, 'فقط کسی که بازی را ساخته یا ادمین شروعش می‌کند.', true); return true }
    if (s0.pl.length < 5) { await ans(env, c, `حداقل ۵ نفر لازم است (الان ${fa(s0.pl.length)}).`, true); return true }
    const { s, r } = await mutate(env, 'mf' + chat, s => { if (s.ph !== 'join') return false; const rl = mfRoles(s.pl.length); s.pl.forEach((p, i) => { p.r = rl[i] }); s.ph = 'start'; return true })
    if (r !== true) { await ans(env, c); return true }
    await ans(env, c, '▶️ شروع شد')
    await edit(env, chat, s.mid, `🕵️ <b>مافیا شروع شد!</b>\nبازیکن‌ها: ${s.pl.map(link).join('، ')}\n\nنقش‌ها: ${fa(s.pl.filter(p => p.r === 'm').length)} مافیا، دکتر${s.pl.some(p => p.r === 'q') ? '، کارآگاه' : ''} و شهروندها. نقشت را در پی‌وی ربات ببین.`)
    const mafia = s.pl.filter(p => p.r === 'm')
    for (const p of s.pl) await say(env, p.id, `🕵️ نقش تو در مافیای «${esc(c.message.chat.title || 'گروه')}»: <b>${ROLE[p.r]}</b>\n` + (p.r === 'm' ? `هر شب یک نفر را حذف کن.${mafia.length > 1 ? ' هم‌تیمی‌ها: ' + mafia.filter(x => x.id !== p.id).map(x => esc(x.n)).join('، ') : ''}` : p.r === 'd' ? 'هر شب یک نفر را (حتی خودت) نجات بده.' : p.r === 'q' ? 'هر شب از یک نفر استعلام بگیر که مافیاست یا نه.' : 'روزها با بقیه حرف بزن و مافیا را پیدا کن.'))
    await mfNight(ctx, s)
    await save(env, 'mf' + chat, s)
    return true
  }
  if (k === 'mvnow') {
    const s0 = await load(env, 'mf' + chat)
    if (!s0 || s0.ph !== 'day' || s0.n !== +p[2]) { await ans(env, c); return true }
    if (s0.by !== u.id && !(await isAdmin(env, chat, u.id))) { await ans(env, c, 'فقط سازنده یا ادمین.', true); return true }
    const { s, r } = await mutate(env, 'mf' + chat, s => { if (s.ph !== 'day' || s.n !== +p[2]) return false; return true })
    if (r !== true) { await ans(env, c); return true }
    await ans(env, c); await mfVote(ctx, s); await save(env, 'mf' + chat, s)
    return true
  }
  if (k === 'mv') {
    const target = +p[2], n = +p[3]
    const { s, r } = await mutate(env, 'mf' + chat, s => {
      if (s.ph !== 'vote' || s.n !== n) return 'old'
      const me = s.pl.find(x => x.id === u.id)
      if (!me || !me.a) return 'no'
      s.votes[u.id] = target
      return true
    })
    if (r !== true) { await ans(env, c, r === 'no' ? 'فقط بازیکن‌های زنده رأی می‌دهند.' : 'رأی‌گیری تمام شده.', r === 'no'); return true }
    await ans(env, c, '🗳 رأیت ثبت شد')
    await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: c.message.message_id, reply_markup: { inline_keyboard: mfVoteRows(s) } })
    if (alive(s).every(x => s.votes[x.id] !== undefined)) { // everyone voted
      const { r: r2 } = await mutate(env, 'mf' + chat, s2 => { if (s2.ph !== 'vote' || s2.n !== n) return false; s2.n++; return true })
      if (r2 === true) { const s3 = await load(env, 'mf' + chat); await mfVoteEnd(ctx, s3); await save(env, 'mf' + chat, s3) }
    }
    return true
  }
  await ans(env, c)
  return true
}
async function mafiaTick(ctx, job) {
  const { env } = ctx
  let ph = ''
  const { s, r } = await mutate(env, 'mf' + job.chat, s => { if (s.n !== job.n || !['night', 'day', 'vote'].includes(s.ph)) return false; ph = s.ph; return true })
  if (r !== true) return
  if (ph === 'night') await mfDay(ctx, s)
  else if (ph === 'day') await mfVote(ctx, s)
  else await mfVoteEnd(ctx, s)
  await save(env, 'mf' + job.chat, s)
}

// ================= 🔍 Spy =================
const SPY_TALK = 180e3, SPY_VOTE = 45e3
const PLACES = ['فرودگاه', 'بیمارستان', 'مدرسه', 'سینما', 'ساحل', 'رستوران', 'کتابخانه', 'ورزشگاه', 'بانک', 'باغ‌وحش', 'نانوایی', 'آرایشگاه', 'مترو', 'کشتی', 'هواپیما', 'پارک', 'موزه', 'عروسی', 'پمپ بنزین', 'بازار', 'دانشگاه', 'کوهستان', 'استخر', 'کافه', 'هتل', 'ایستگاه قطار', 'آشپزخانه', 'شهربازی', 'کلانتری', 'داروخانه', 'جنگل', 'کویر', 'سیرک', 'آتش‌نشانی', 'باشگاه بدنسازی', 'آزمایشگاه', 'ایستگاه فضایی', 'زیردریایی', 'مزرعه', 'قصر']
function spJoinView(s) {
  return {
    text: `🔍 <b>جاسوس</b>\n\nهمه به جز یک نفر یک «مکان» مشترک می‌گیرند (در پی‌وی ربات). جاسوس مکان را نمی‌داند! با سؤال و جواب جاسوس را پیدا کنید، بدون اینکه مکان لو برود.\n۳ تا ۱۲ نفر.\n\nبازیکن‌ها (${fa(s.pl.length)}): ${s.pl.map(link).join('، ') || '—'}`,
    rows: [[B('🙋 من هستم', 'pf:sj', 'success'), B('🚪 انصراف', 'pf:sl')], [B('▶️ شروع', 'pf:ss', 'primary'), B('⏹ لغو', 'pf:sx', 'danger')], [U('🤖 استارت ربات', BOT)]],
  }
}
async function spyNew(ctx, m) {
  const { env } = ctx, chat = m.chat.id, th = m.is_topic_message ? m.message_thread_id : 0
  const old = await load(env, 'sp' + chat)
  if (old && old.ph !== 'end') { await say(env, chat, '🔍 یک بازی جاسوس در جریان است.', null, thx(th)); return true }
  const s = { g: 'sp', chat, th, by: m.from.id, ph: 'join', pl: [], n: 0 }
  const v = spJoinView(s), r = await say(env, chat, v.text, v.rows, thx(th))
  s.mid = r && r.result && r.result.message_id
  await save(env, 'sp' + chat, s)
  return true
}
function spVoteRows(s) {
  const rows = []
  for (let i = 0; i < s.pl.length; i += 2) rows.push(s.pl.slice(i, i + 2).map(p => B(`${p.n} (${fa(Object.values(s.votes || {}).filter(v => v === p.id).length)})`, `pf:sv:${p.id}:${s.n}`)))
  return rows
}
async function spVote(ctx, s) {
  s.ph = 'vote'; s.n++; s.votes = {}
  const r = await say(ctx.env, s.chat, `🗳 <b>جاسوس کیست؟</b> (${fa(SPY_VOTE / 1000)} ثانیه)`, spVoteRows(s), thx(s.th))
  s.vmid = r && r.result && r.result.message_id
  later(ctx, { g: 'psp', chat: s.chat, n: s.n }, now() + SPY_VOTE)
}
async function spEnd(ctx, s) {
  s.ph = 'end'; s.n++
  const cnt = {}
  for (const v of Object.values(s.votes || {})) cnt[v] = (cnt[v] || 0) + 1
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]), spy = s.pl.find(p => p.id === s.spy)
  const caught = top.length && +top[0][0] === s.spy && !(top[1] && top[1][1] === top[0][1])
  if (s.vmid) await edit(ctx.env, s.chat, s.vmid, '🗳 رأی‌گیری تمام شد.')
  await say(ctx.env, s.chat, `🔍 جاسوس ${link(spy)} بود! مکان: <b>${esc(s.place)}</b>\n\n${caught ? '🎉 جاسوس پیدا شد؛ بقیه بردند!' : '🕶 جاسوس قسر در رفت و برد!'}\n\nدوباره: /spy`, null, thx(s.th))
  await addPts(ctx.env, s.chat, caught ? s.pl.filter(p => p.id !== s.spy).map(p => [p.id, p.n, 1]) : [[spy.id, spy.n, 1]], 'spy')
}
async function spyCb(ctx, c, p) {
  const { env } = ctx, k = p[1], chat = c.message.chat.id, u = c.from
  if (k === 'sj' || k === 'sl') {
    if (k === 'sj') { const t = await call(env, 'sendChatAction', { chat_id: u.id, action: 'typing' }); if (!t || !t.ok) { await ans(env, c, '🤖 اول ربات را در پی‌وی استارت کن، بعد دوباره «من هستم» را بزن.', true); return true } }
    const { s, r } = await mutate(env, 'sp' + chat, s => {
      if (s.ph !== 'join') return false
      const i = s.pl.findIndex(x => x.id === u.id)
      if (k === 'sj') { if (i >= 0 || s.pl.length >= 12) return false; s.pl.push({ id: u.id, n: nm(u) }) } else { if (i < 0) return false; s.pl.splice(i, 1) }
      return true
    })
    if (r !== true) { await ans(env, c); return true }
    await ans(env, c, k === 'sj' ? '🙋 اضافه شدی' : 'خارج شدی')
    const v = spJoinView(s); await edit(env, chat, s.mid, v.text, v.rows)
    return true
  }
  if (k === 'sx') {
    const s = await load(env, 'sp' + chat)
    if (s && s.by !== u.id && !(await isAdmin(env, chat, u.id))) { await ans(env, c, 'فقط سازنده یا ادمین.', true); return true }
    if (s) await drop(env, 'sp' + chat)
    await ans(env, c); await edit(env, chat, c.message.message_id, '🔍 بازی جاسوس لغو شد.')
    return true
  }
  if (k === 'ss') {
    const s0 = await load(env, 'sp' + chat)
    if (!s0 || s0.ph !== 'join') { await ans(env, c); return true }
    if (s0.by !== u.id && !(await isAdmin(env, chat, u.id))) { await ans(env, c, 'فقط سازنده یا ادمین.', true); return true }
    if (s0.pl.length < 3) { await ans(env, c, 'حداقل ۳ نفر لازم است.', true); return true }
    const { s, r } = await mutate(env, 'sp' + chat, s => { if (s.ph !== 'join') return false; s.ph = 'talk'; s.n++; s.spy = pick(s.pl).id; s.place = pick(PLACES); return true })
    if (r !== true) { await ans(env, c); return true }
    await ans(env, c, '▶️ شروع شد')
    for (const x of s.pl) await say(env, x.id, x.id === s.spy ? '🕶 <b>تو جاسوسی!</b> مکان را نمی‌دانی؛ از حرف بقیه حدسش بزن و لو نرو.' : `📍 مکان: <b>${esc(s.place)}</b>\nجاسوس را پیدا کن، ولی مکان را لو نده!`)
    await edit(env, chat, s.mid, `🔍 <b>جاسوس شروع شد!</b> ${fa(SPY_TALK / 60000)} دقیقه به نوبت از هم سؤال بپرسید.\nبازیکن‌ها: ${s.pl.map(link).join('، ')}`, [[B('⏩ رأی‌گیری همین الان', 'pf:svnow:' + s.n)]])
    later(ctx, { g: 'psp', chat, n: s.n }, now() + SPY_TALK)
    return true
  }
  if (k === 'svnow') {
    const { s, r } = await mutate(env, 'sp' + chat, s => s.ph === 'talk' && s.n === +p[2] && s.pl.some(x => x.id === u.id))
    if (r !== true) { await ans(env, c); return true }
    await ans(env, c); await spVote(ctx, s); await save(env, 'sp' + chat, s)
    return true
  }
  if (k === 'sv') {
    const target = +p[2], n = +p[3]
    const { s, r } = await mutate(env, 'sp' + chat, s => { if (s.ph !== 'vote' || s.n !== n) return 'old'; if (!s.pl.some(x => x.id === u.id)) return 'no'; s.votes[u.id] = target; return true })
    if (r !== true) { await ans(env, c, r === 'no' ? 'فقط بازیکن‌ها رأی می‌دهند.' : 'تمام شده.'); return true }
    await ans(env, c, '🗳 ثبت شد')
    await call(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: c.message.message_id, reply_markup: { inline_keyboard: spVoteRows(s) } })
    if (s.pl.every(x => s.votes[x.id] !== undefined)) {
      const { r: r2 } = await mutate(env, 'sp' + chat, s2 => { if (s2.ph !== 'vote' || s2.n !== n) return false; s2.n++; return true })
      if (r2 === true) { const s3 = await load(env, 'sp' + chat); await spEnd(ctx, s3); await save(env, 'sp' + chat, s3) }
    }
    return true
  }
  await ans(env, c)
  return true
}
async function spyTick(ctx, job) {
  let ph = ''
  const { s, r } = await mutate(ctx.env, 'sp' + job.chat, s => { if (s.n !== job.n || !['talk', 'vote'].includes(s.ph)) return false; ph = s.ph; return true })
  if (r !== true) return
  if (ph === 'talk') await spVote(ctx, s); else await spEnd(ctx, s)
  await save(ctx.env, 'sp' + job.chat, s)
}

// ================= 🎯 Truth or dare =================
const TRUTH = ['آخرین باری که از ته دل خندیدی کی بود؟', 'بدترین غذایی که تا حالا خوردی چی بوده؟', 'اگر یک روز نامرئی بودی چه کار می‌کردی؟', 'بزرگ‌ترین ترست چیه؟', 'یه عادت عجیب که داری؟', 'کدوم اپ رو بیشتر از همه باز می‌کنی؟', 'آخرین دروغ کوچیکی که گفتی چی بود؟', 'اگه می‌تونستی یه مهارت رو یه‌شبه یاد بگیری، چی بود؟', 'بهترین سفری که رفتی کجا بود؟', 'خجالت‌آورترین اتفاق مدرسه‌ات؟', 'اگه یه روز جای یکی از اعضای گروه بودی، کی رو انتخاب می‌کردی؟', 'یه آهنگ که یواشکی خیلی دوستش داری؟', 'آخرین چیزی که سرچ کردی چی بود؟', 'اگه یه میلیارد بهت می‌دادن اول چی می‌خریدی؟', 'بچگی‌هات می‌خواستی چه‌کاره بشی؟', 'بدترین هدیه‌ای که گرفتی؟', 'یه چیزی که هیچ‌وقت نتونستی یاد بگیری؟', 'اگه می‌تونستی با یه شخصیت تاریخی شام بخوری، کی؟', 'کدوم فیلم رو بیشتر از همه دیدی؟', 'یه کاری که همیشه می‌خواستی بکنی ولی جرئتش رو نداشتی؟', 'زودترین ساعتی که از خواب بیدار شدی؟', 'اگه یه حیوون بودی چی بودی؟', 'بهترین تعریفی که ازت کردن؟', 'یه کاری که بهش افتخار می‌کنی؟', 'تنبل‌ترین کاری که کردی؟']
const DARE = ['یه ویس ۱۰ ثانیه‌ای بفرست و با لهجه‌ی یه شهر دیگه سلام کن.', 'آخرین عکس گالریت رو (اگه مشکلی نداره) بفرست.', 'یه شعر دوبیتی برای گروه بگو.', 'تا ۳ پیام بعدی همه‌ی جمله‌هات رو با «قربونت برم» تموم کن.', 'یه تعریف قشنگ از نفر بالایی بکن.', 'با ایموجی یه فیلم رو توصیف کن تا بقیه حدس بزنن.', '۵ تا اسم میوه رو از آخر به اول بنویس.', 'یه جوک تمیز تعریف کن.', 'اسم خودت رو برعکس بنویس و ۱۰ دقیقه بذارش بیو.', 'یه استیکر که نماینده‌ی حال الانته بفرست.', 'یه جمله بنویس که همه‌ی کلمه‌هاش با «س» شروع بشه.', 'به ۳ نفر از گروه یه لقب بامزه بده.', 'تا ۵ دقیقه فقط با ایموجی جواب بده.', 'یه خاطره‌ی خنده‌دار از بچگیت تعریف کن.', 'یه ویس بفرست و یه آهنگ رو با «لا لا لا» بخون.', 'یه شعار تبلیغاتی برای گروه بنویس.', 'اسم ۵ تا شهر ایران رو بدون مکث بنویس.', 'یه عکس از آسمون الان (اگه می‌تونی) بفرست.', 'یه پیام انگیزشی برای همه‌ی گروه بنویس.', 'یه کلمه‌ی جدید از خودت بساز و معنیش رو بگو.']
async function tdSend(ctx, chat, th) {
  await say(ctx.env, chat, '🎯 <b>جرئت یا حقیقت؟</b>\nهر کس دکمه را بزند، سؤال یا چالش مخصوص خودش را می‌گیرد.', [[B('💬 حقیقت', 'pf:tt', 'primary'), B('🔥 جرئت', 'pf:td', 'danger')], [B('🎲 هر کدوم', 'pf:tr')]], thx(th))
  return true
}
async function tdCb(ctx, c, p) {
  const { env } = ctx, k = p[1], u = c.from, key = new Request(`https://mem.v2fall.internal/td/${c.message.chat.id}/${u.id}`)
  try { if (await caches.default.match(key)) { await ans(env, c, 'یه کم صبر کن، بعد دوباره بزن 🙂'); return true } await caches.default.put(key, new Response('1', { headers: { 'Cache-Control': 'max-age=8' } })) } catch (e) {}
  const t = k === 'tr' ? (Math.random() < 0.5 ? 'tt' : 'td') : k
  await ans(env, c)
  await say(env, c.message.chat.id, `${t === 'tt' ? '💬 <b>حقیقت</b>' : '🔥 <b>جرئت</b>'} برای ${link({ id: u.id, n: nm(u) })}:\n${esc(pick(t === 'tt' ? TRUTH : DARE))}`, [[B('💬 حقیقت', 'pf:tt'), B('🔥 جرئت', 'pf:td'), B('🎲', 'pf:tr')]], thx(c.message.is_topic_message ? c.message.message_thread_id : 0))
  return true
}

// ================= 🟩 Persian Wordle =================
const WORDS_RAW = 'پرنده آسمان ستاره باران پاییز مدرسه بیمار برادر خواهر دوستی لبخند گلدان پنجره آشپز بشقاب لیوان صندلی دیوار باغچه شکوفه بنفشه شقایق زنبور گنجشک کبوتر شاهین خرگوش سنجاب روباه زرافه میمون دلفین تمساح انگور خربزه گیلاس انجیر نارنج بادام شکلات بستنی نانوا امروز دیروز عروسی مهمان ایران تهران شیراز تبریز کرمان همدان قزوین زنجان بوشهر جزیره ماشین مسافر چمدان میدان بازار کلیسا سینما تئاتر نقاشی گیتار پیانو ویولن شطرنج جایزه پیروز دلتنگ تاریک طلایی یخچال بخاری شلوار دستکش جوراب مسواک صابون دندان انگشت کارگر مهندس خلبان شاگرد استاد جریمه قانون سرباز مهتاب سیاره'
const WORDS = [...new Set(WORDS_RAW.split(/\s+/))].filter(w => [...w].length === 5 && !/\u200c/.test(w))
const fixFa = s => String(s || '').trim().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u0652\u200c\s]/g, '')
const isWord = s => [...s].length === 5 && /^[\u0622-\u06CC]+$/.test(s)
const dayIdx = () => Math.floor((now() + 3.5 * 3600e3) / 86400e3)
const todayWord = () => WORDS[(dayIdx() * 7919) % WORDS.length]
function wdlColor(guess, word) {
  const g = [...guess], w = [...word], res = Array(5).fill('⬜'), left = {}
  g.forEach((ch, i) => { if (ch === w[i]) res[i] = '🟩'; else left[w[i]] = (left[w[i]] || 0) + 1 })
  g.forEach((ch, i) => { if (res[i] !== '🟩' && left[ch]) { res[i] = '🟨'; left[ch]-- } })
  return res.reverse().join('') // right to left, like the word
}
const wdlKey = uid => `wdl:${uid}:${tday()}`
async function wordleGroup(ctx, m) {
  const { env } = ctx, chat = m.chat.id, th = m.is_topic_message ? m.message_thread_id : 0
  await say(env, chat, '🟩 <b>وردل فارسی امروز</b>\nیک کلمه‌ی ۵ حرفی، ۶ بار حدس. برای همه یکی است و هر روز عوض می‌شود.\n🟩 حرف درست سر جای درست · 🟨 حرف درست جای دیگر · ⬜ نیست\n\nدر پی‌وی ربات بازی کن؛ نتیجه‌ات (فقط رنگ‌ها) این‌جا می‌آید.', [[U('🟩 بازی کن', `${BOT}?start=wdl_${String(chat).replace('-', 'm')}`)], [B('📊 نتایج امروز', 'pf:wr')]], thx(th))
  return true
}
export async function wordleStart(env, m, arg) {
  const g = String(arg || '').match(/^wdl_(m?\d+)$/), chat = g ? +g[1].replace('m', '-') : 0
  const k = wdlKey(m.from.id), st = JSON.parse(await env.CODES.get(k) || 'null')
  if (st && st.done) { await say(env, m.chat.id, `🟩 وردل امروز را بازی کرده‌ای:\n${st.g.map(x => x.c).join('\n')}\nفردا دوباره! 🙂`); return true }
  await env.CODES.put(k, JSON.stringify(Object.assign({ chat, g: [] }, st || {}, chat ? { chat } : {})), { expirationTtl: 2 * 86400 })
  await say(env, m.chat.id, `🟩 <b>وردل فارسی</b>\nیک کلمه‌ی ۵ حرفی فارسی بفرست (مثلاً «${esc(pick(WORDS.filter(w => w !== todayWord())))}»). ${fa(6 - ((st && st.g.length) || 0))} حدس داری.`)
  return true
}
// a 5-letter Persian word in private while a Wordle is open
export async function wordleGuess(env, m) {
  const t = fixFa(m.text)
  if (!isWord(t)) return false
  const k = wdlKey(m.from.id), st = JSON.parse(await env.CODES.get(k) || 'null')
  if (!st || st.done) return false
  const w = todayWord(), c = wdlColor(t, w)
  st.g.push({ t, c })
  const win = t === w, over = win || st.g.length >= 6
  if (over) st.done = 1
  await env.CODES.put(k, JSON.stringify(st), { expirationTtl: 2 * 86400 })
  const board = st.g.map(x => `${x.c}  ${esc(x.t)}`).join('\n')
  if (!over) { await say(env, m.chat.id, `${board}\n\n${fa(6 - st.g.length)} حدس دیگر.`); return true }
  await say(env, m.chat.id, `${board}\n\n${win ? `🎉 آفرین! با ${fa(st.g.length)} حدس پیدایش کردی.` : `😅 کلمه‌ی امروز «<b>${esc(w)}</b>» بود.`}${st.chat ? '\nنتیجه‌ات (بدون حروف) در گروه گذاشته شد.' : ''}`)
  if (st.chat) {
    const rk = `wdlr:${st.chat}:${tday()}`, l = JSON.parse(await env.CODES.get(rk) || '[]')
    l.push({ id: m.from.id, n: nm(m.from), s: win ? st.g.length : 0 })
    await env.CODES.put(rk, JSON.stringify(l.slice(-100)), { expirationTtl: 2 * 86400 })
    await say(env, st.chat, `🟩 وردل امروز — ${link({ id: m.from.id, n: nm(m.from) })}: ${win ? fa(st.g.length) : '✗'}/۶\n${st.g.map(x => x.c).join('\n')}`, [[U('🟩 من هم', `${BOT}?start=wdl_${String(st.chat).replace('-', 'm')}`)]])
    if (win) await addPts(env, st.chat, [[m.from.id, nm(m.from), 7 - st.g.length]], 'wordle')
  }
  return true
}
async function wordleResults(ctx, c) {
  const { env } = ctx, l = JSON.parse(await env.CODES.get(`wdlr:${c.message.chat.id}:${tday()}`) || '[]')
  await ans(env, c, l.length ? l.sort((a, b) => (a.s || 9) - (b.s || 9)).slice(0, 12).map(x => `${x.n}: ${x.s ? fa(x.s) + '/۶' : '✗'}`).join('\n') : 'امروز هنوز کسی بازی نکرده.', true)
  return true
}

// ================= 💵 Price alerts =================
const ASSETS = {
  usd: { fa: 'دلار (تتر)', re: /دلار|تتر|usdt?|dollar/i, unit: 'تومان' },
  gold: { fa: 'طلای ۱۸ عیار (هر گرم، بدون حباب)', re: /طلا|gold/i, unit: 'تومان' },
  oz: { fa: 'انس طلا', re: /انس|ounce/i, unit: 'دلار' },
  btc: { fa: 'بیت‌کوین', re: /بیت ?کوین|btc|bitcoin/i, unit: 'دلار' },
}
export const ALERT_Q = /(وقتی|هر وقت|اگه|اگر).{0,20}(دلار|تتر|طلا|انس|بیت ?کوین).{0,30}(رسید|شد|رفت|برسه|بشه|بره).{0,20}(خبرم کن|خبر بده|بگو|اطلاع بده)/
let AT = false
async function adb(env) {
  const d = await gameDb(env)
  if (d && !AT) { await d.prepare('CREATE TABLE IF NOT EXISTS palert (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, chat INTEGER, a TEXT, dir INTEGER, v REAL, t INTEGER)').run(); AT = true }
  return d
}
async function priceNow() {
  const [tt, oz, b] = await Promise.all([tetherToman().catch(() => null), ounceUsd().catch(() => 0), fetch('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT', { signal: AbortSignal.timeout(4000) }).then(r => r.json()).catch(() => null)])
  const p = {}
  if (tt && tt.t) p.usd = tt.t
  if (oz) p.oz = oz
  if (tt && tt.t && oz) p.gold = oz / 31.1035 * tt.t * 0.75
  if (b && +b.price) p.btc = +b.price
  return p
}
function parseNum(t) {
  const s = en(t).replace(/[,٬]/g, '')
  const m = s.match(/(\d+(?:\.\d+)?)\s*(میلیون|ملیون|هزار|k|m)?/i)
  if (!m) return 0
  return +m[1] * ({ میلیون: 1e6, ملیون: 1e6, m: 1e6, M: 1e6, هزار: 1e3, k: 1e3, K: 1e3 }[m[2]] || 1)
}
const money = (v, unit) => (unit === 'دلار' ? Number(v.toFixed(v < 100 ? 2 : 0)).toLocaleString('fa-IR') : fa(Math.round(v))) + ' ' + unit
async function alertCmd(ctx, m, arg) {
  const { env } = ctx, uid = m.from.id, chat = m.chat.id, d = await adb(env), x = rpx(m)
  if (!d) return true
  arg = String(arg || '').trim()
  if (/^(del|حذف)\s*\d+/.test(en(arg))) { const id = +en(arg).match(/\d+/)[0]; await d.prepare('DELETE FROM palert WHERE id = ? AND uid = ?').bind(id, uid).run(); await say(env, chat, '🗑 حذف شد.', null, x); return true }
  if (!arg || /^(list|لیست)$/.test(arg)) {
    const l = (await d.prepare('SELECT * FROM palert WHERE uid = ? ORDER BY id').bind(uid).all()).results || []
    await say(env, chat, `💵 <b>هشدارهای قیمت تو</b>\n\n${l.map(a => `#${a.id} ${ASSETS[a.a].fa} ${a.dir > 0 ? '⬆️ بالای' : '⬇️ زیر'} ${money(a.v, ASSETS[a.a].unit)}`).join('\n') || '—'}\n\nساختن: <code>/alert دلار 120 هزار</code>\nیا بنویس: «وقتی طلا رسید ۸ میلیون خبرم کن»\nحذف: <code>/alert del 3</code>`, null, x)
    return true
  }
  const a = Object.keys(ASSETS).find(k => ASSETS[k].re.test(arg)), v = parseNum(arg.replace(/\d{2,}\s*عیار/, ''))
  if (!a || !v) { await say(env, chat, 'مثال: <code>/alert دلار 120 هزار</code> · <code>/alert طلا 8 میلیون</code> · <code>/alert بیت کوین 120000</code> · <code>/alert انس 4500</code>', null, x); return true }
  const p = await priceNow(), cur = p[a]
  if (!cur) { await say(env, chat, '⚠️ الان قیمت لحظه‌ای در دسترس نیست؛ چند دقیقه‌ی دیگر دوباره امتحان کن.', null, x); return true }
  const n = (await d.prepare('SELECT COUNT(*) AS n FROM palert WHERE uid = ?').bind(uid).first() || {}).n || 0
  if (n >= 5) { await say(env, chat, 'حداکثر ۵ هشدار فعال داری. با <code>/alerts</code> ببین و یکی را حذف کن.', null, x); return true }
  const dir = v > cur ? 1 : -1
  await d.prepare('INSERT INTO palert (uid, chat, a, dir, v, t) VALUES (?, ?, ?, ?, ?, ?)').bind(uid, chat, a, dir, v, now()).run()
  await say(env, chat, `🔔 باشه! وقتی ${ASSETS[a].fa} ${dir > 0 ? 'به' : 'زیر'} ${money(v, ASSETS[a].unit)} ${dir > 0 ? 'رسید' : 'آمد'} خبرت می‌کنم.\nالان: ${money(cur, ASSETS[a].unit)}${chat < 0 ? '\n(خبر در پی‌وی ربات می‌آید؛ اگر ربات را استارت نکرده باشی، همین‌جا.)' : ''}`, null, x)
  return true
}
const rpx = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
export async function alertCron(env) {
  const d = await adb(env)
  if (!d) return
  const l = (await d.prepare('SELECT * FROM palert LIMIT 500').all()).results || []
  if (!l.length) return
  const p = await priceNow()
  for (const a of l) {
    const cur = p[a.a]
    if (!cur || (a.dir > 0 ? cur < a.v : cur > a.v)) continue
    await d.prepare('DELETE FROM palert WHERE id = ?').bind(a.id).run()
    const text = `🔔 <b>هشدار قیمت</b>\n${ASSETS[a.a].fa} ${a.dir > 0 ? 'به' : 'زیر'} ${money(a.v, ASSETS[a.a].unit)} ${a.dir > 0 ? 'رسید' : 'آمد'}.\nالان: ${money(cur, ASSETS[a.a].unit)}${a.a === 'gold' ? '\n(قیمت حساب‌شده از انس جهانی و تتر؛ قیمت بازار حباب دارد)' : ''}`
    const r = await say(env, a.uid, text)
    if ((!r || !r.ok) && a.chat !== a.uid) await say(env, a.chat, `<a href="tg://user?id=${a.uid}">🔔</a> ` + text)
  }
}

// ================= entry points =================
export async function partyCmd(ctx, m, cmd, arg) {
  const grp = m.chat.type !== 'private', { env } = ctx
  arg = String(arg || '').trim()
  if (cmd === 'alert' || cmd === 'alerts') return alertCmd(ctx, m, cmd === 'alerts' ? '' : arg)
  if (cmd === 'wordle') return grp ? wordleGroup(ctx, m) : wordleStart(env, m, '')
  if (!grp) { await say(env, m.chat.id, 'این بازی مال گروه‌هاست؛ ربات را به گروهت اضافه کن.'); return true }
  if (cmd === 'td' || cmd === 'truth') return tdSend(ctx, m.chat.id, m.is_topic_message ? m.message_thread_id : 0)
  if ((cmd === 'mafia' || cmd === 'spy') && /^(stop|لغو)$/.test(arg)) {
    const id = (cmd === 'mafia' ? 'mf' : 'sp') + m.chat.id, s = await load(env, id)
    if (s && (s.by === m.from.id || await isAdmin(env, m.chat.id, m.from.id))) { await drop(env, id); await say(env, m.chat.id, '⏹ بازی متوقف شد.', null, rpx(m)) } else await say(env, m.chat.id, 'بازی فعالی نیست یا فقط سازنده/ادمین می‌تواند متوقفش کند.', null, rpx(m))
    return true
  }
  if (cmd === 'mafia') return mafiaNew(ctx, m)
  if (cmd === 'spy') return spyNew(ctx, m)
  return false
}
export function partyWord(t) {
  t = String(t || '').trim()
  return t === 'مافیا' ? 'mafia' : t === 'جاسوس' ? 'spy' : /^(جرئت یا حقیقت|حقیقت یا جرئت)$/.test(t) ? 'td' : t === 'وردل' ? 'wordle' : ''
}
export async function partyCb(ctx, c) {
  const d = c.data || ''
  if (!d.startsWith('pf:')) return false
  const p = d.split(':'), k = p[1]
  try {
    if (k === 'wr') return wordleResults(ctx, c)
    if (k === 'go' && /^(mafia|spy|td|wordle)$/.test(p[2])) { await ans(ctx.env, c); return partyCmd(ctx, { message_id: c.message.message_id, chat: c.message.chat, from: c.from, is_topic_message: c.message.is_topic_message, message_thread_id: c.message.message_thread_id }, p[2], '') }
    if (/^t[tdr]$/.test(k)) return tdCb(ctx, c, p)
    if (/^s/.test(k)) return spyCb(ctx, c, p)
    return mafiaCb(ctx, c, p)
  } catch (e) { console.log('party', e && e.stack); await ans(ctx.env, c, '⚠️ یه لحظه دیگه دوباره بزن'); return true }
}
export async function partyTick(ctx, job, at) {
  const w = at - now()
  if (w > 24000) { await new Promise(r => setTimeout(r, 20000)); return later(ctx, job, at) }
  if (w > 0) await new Promise(r => setTimeout(r, w))
  if (job.g === 'pmf') return mafiaTick(ctx, job)
  if (job.g === 'psp') return spyTick(ctx, job)
}
