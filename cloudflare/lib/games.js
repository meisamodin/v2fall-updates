// Group games for @v2fallbot.
//  ❓ quiz      — settings (category, difficulty, count, time, mode), timed questions, points by difficulty + speed + streak,
//                 questions from the built-in bank plus approved questions people sent with /addq
//  🃏 Hokm      — four seats, empty ones are bots, each hand in a private chat, coloured cards, turn timer
//  ❌⭕ XO, 🔴 Connect Four, ✊ rock-paper-scissors (series), 🔤 word guess
// State lives in D1 (table games) with a version number, so two taps at once cannot both count. Timers run through
// /gtick: a request that sleeps until the deadline (a new request every ~20 s for longer waits).
import { QB, QCATS } from './quizbank.js'
import { isAdmin } from './groupbot.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Date.now()
const sleep = ms => new Promise(r => setTimeout(r, ms))
const rid = n => Math.random().toString(36).slice(2, 2 + n)
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && (u.first_name || u.username)) || 'کاربر').replace(/[\u200e\u200f]/g, '').slice(0, 18)
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const LIFE = 6 * 3600e3
const BOT = 'https://t.me/v2fallbot'
const MED = ['🥇', '🥈', '🥉']

// ---- premium emoji: the same map as the rest of the bot (tg:emoji; the owner sends premium emoji or a pack link to
// the bot). Every emoji in a game text or at the start of a button that has a premium version is shown as premium.
let EM = null, EMT = 0
async function emo(env) { if (!EM || now() - EMT > 300e3) { try { EM = JSON.parse(await env.CODES.get('tg:emoji') || '{}') } catch (e) { EM = {} } EMT = now() } return EM }
const emId = g => EM && (EM[g] || EM[g.replace(/\uFE0F/g, '')])
const E = k => k
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('fa', { granularity: 'grapheme' }) : null
function deco(text) {
  if (!EM || !SEG || !Object.keys(EM).length) return text
  let out = '', inTag = false
  for (const { segment: g } of SEG.segment(text)) {
    if (g === '<') inTag = true
    if (!inTag && /\p{Extended_Pictographic}|\u20E3/u.test(g)) { const id = emId(g); out += id ? `<tg-emoji emoji-id="${id}">${g}</tg-emoji>` : g } else out += g
    if (g === '>') inTag = false
  }
  return out
}
function decoRows(rows) {
  if (!EM || !SEG || !rows) return rows
  return rows.map(r => r.map(b => {
    if (!b.text || b.icon_custom_emoji_id) return b
    const first = [...SEG.segment(b.text)][0], id = first && emId(first.segment)
    return id ? Object.assign({}, b, { text: b.text.slice(first.segment.length).trim() || b.text, icon_custom_emoji_id: id }) : b
  }))
}
const Bt = (text, data, style) => { const b = { text, callback_data: data }; if (style) b.style = style; return b }
const Ub = (text, url) => ({ text, url })
const adm = (ctx, chat, uid) => (ctx.isAdmin || isAdmin)(ctx.env, chat, uid)

// the league week: Saturday to Friday, Tehran time
export const leagueWeek = (t = Date.now()) => Math.floor((Math.floor((t + 3.5 * 3600e3) / 86400e3) - 2) / 7)
// ---- storage ----
let GT = false
async function store(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!GT) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, v INTEGER, t INTEGER, s TEXT)'),
      d.prepare('CREATE TABLE IF NOT EXISTS game_pts (chat INTEGER, uid INTEGER, g TEXT, n TEXT, p INTEGER, PRIMARY KEY (chat, uid, g))'),
      d.prepare('CREATE TABLE IF NOT EXISTS league (wk INTEGER, chat INTEGER, p INTEGER, PRIMARY KEY (wk, chat))'),
      d.prepare('CREATE TABLE IF NOT EXISTS quiz_q (id INTEGER PRIMARY KEY AUTOINCREMENT, cat TEXT, d INTEGER, q TEXT, a TEXT, w1 TEXT, w2 TEXT, w3 TEXT, by INTEGER, byn TEXT, ok INTEGER, t INTEGER)')])
    GT = true
  }
  return d
}
export { store as gameDb }
export async function load(env, id) {
  const d = await store(env)
  if (d) {
    const r = await d.prepare('SELECT v, t, s FROM games WHERE id = ?').bind(id).first()
    if (!r || now() - r.t > LIFE) return null
    const s = JSON.parse(r.s); s._v = r.v; return s
  }
  const r = await env.CODES.get('game:' + id)
  if (!r) return null
  const s = JSON.parse(r); s._v = 0; return s
}
export async function save(env, id, s) {
  const { _v, ...rest } = s, body = JSON.stringify(rest)
  const d = await store(env)
  if (!d) { await env.CODES.put('game:' + id, body, { expirationTtl: 21600 }); s._v = 0; return true }
  if (_v == null) { await d.prepare('INSERT OR REPLACE INTO games (id, v, t, s) VALUES (?, 1, ?, ?)').bind(id, now(), body).run(); s._v = 1; return true }
  const r = await d.prepare('UPDATE games SET s = ?, v = v + 1, t = ? WHERE id = ? AND v = ?').bind(body, now(), id, _v).run()
  if (r && r.meta && r.meta.changes) { s._v = _v + 1; return true }
  return false
}
export async function drop(env, id) { const d = await store(env); if (d) await d.prepare('DELETE FROM games WHERE id = ?').bind(id).run(); else await env.CODES.delete('game:' + id) }
export async function mutate(env, id, fn) {
  for (let i = 0; i < 4; i++) {
    const s = await load(env, id)
    if (!s) return { s: null, r: null }
    const r = await fn(s)
    if (r === false) return { s, r: false }
    if (await save(env, id, s)) return { s, r }
  }
  return { s: null, r: 'busy' }
}
export async function addPts(env, chat, list, g) {
  const d = await store(env), l = list.filter(x => x[0] > 0 && x[2] > 0)
  if (!d || !l.length) return
  await d.batch(l.map(([uid, n, p]) => d.prepare('INSERT INTO game_pts (chat, uid, g, n, p) VALUES (?, ?, ?, ?, ?) ON CONFLICT (chat, uid, g) DO UPDATE SET p = p + excluded.p, n = excluded.n').bind(chat, uid, g, n, p)))
  if (g === 'quiz') { const sum = l.reduce((a, x) => a + x[2], 0); await d.prepare('INSERT INTO league (wk, chat, p) VALUES (?, ?, ?) ON CONFLICT (wk, chat) DO UPDATE SET p = p + excluded.p').bind(leagueWeek(), chat, sum).run().catch(() => {}) } // the league between groups (gmore.js)
}

// ---- Telegram ----
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
function T(ctx) {
  const tg = ctx.tg || call, env = ctx.env
  const base = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } }
  return {
    send: (chat, text, rows, th) => tg(env, 'sendMessage', Object.assign({ chat_id: chat, text: deco(text) }, base, rows ? { reply_markup: { inline_keyboard: decoRows(rows) } } : {}, th ? { message_thread_id: th } : {})),
    edit: (chat, mid, text, rows) => tg(env, 'editMessageText', Object.assign({ chat_id: chat, message_id: mid, text: deco(text), reply_markup: { inline_keyboard: decoRows(rows || []) } }, base)),
    ans: (c, text, alert) => tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: text || '', show_alert: !!alert }),
  }
}

// ---- timers: /gtick sleeps until the deadline; waits longer than ~25 s hop to a new request ----
export async function tickKey(env) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('v2fall-gtick:' + env.TELEGRAM_BOT_TOKEN)))
  return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('')
}
async function hop(ctx, job, at) {
  const host = /pages\.dev$/.test(ctx.host || '') ? 'https://dl.v2fall.com' : 'https://multiap-files.pages.dev'
  try { await fetch(host + '/gtick', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tick': await tickKey(ctx.env) }, body: JSON.stringify({ job, at }) }) } catch (e) {}
}
export function later(ctx, job, at) { if (ctx.waitUntil) ctx.waitUntil(hop(ctx, job, at)); else if (ctx.jobs) ctx.jobs.push([job, at]) }
// called by functions/gtick.js
export async function gameTick(ctx, job, at) {
  const wait = at - now()
  if (wait > 24000) { await sleep(20000); return hop(ctx, job, at) }
  if (wait > 0) await sleep(wait)
  await emo(ctx.env)
  if (job.g === 'q') return quizTick(ctx, job)
  if (job.g === 'h') return hkTick(ctx, job)
  if (/^nx/.test(job.g || '')) { const x = await import('./gnext.js'); return x.nextTick(ctx, job) } // round 32 timers (gnext.js, gquick.js)
}

// ================= menu, commands, buttons =================
export const GAME_CMDS = ['games', 'game', 'quiz', 'xo', 'rps', 'hokm', 'c4', 'word', 'top', 'stopgame', 'addq', 'designers']
export const GAME_WORD = /^(بازی|بازی ?ها|game|games)$/i

function menu() {
  return {
    text: `${E('🎮')} <b>بازی‌های گروه</b>\n\n${E('❓')} <b>کویز</b>: ${fa(Object.keys(QCATS).length)} دسته، سه سطح سختی، تایمر و امتیاز سرعت\n${E('🃏')} <b>حکم</b>: چهارنفره؛ جای خالی را ربات پر می‌کند\n${E('🔴')} <b>چهار در یک ردیف</b>: دونفره یا با ربات\n❌⭕ <b>دوز</b>: دونفره یا با ربات\n✊ <b>سنگ کاغذ قیچی</b>: سه‌دسته\n🔤 <b>حدس کلمه</b>: همه با هم\n\n${E('🏆')} جدول امتیاز: /top   ✍️ سؤال بفرست: /addq   ✍️ طراحان: /designers`,
    rows: [[Bt('❓ کویز', 'gm:quiz', 'primary'), Bt('🃏 حکم', 'gm:hokm', 'primary')], [Bt('🔴 چهار در ردیف', 'gm:c4'), Bt('❌⭕ دوز', 'gm:xo')], [Bt('✊ سنگ کاغذ قیچی', 'gm:rps'), Bt('🔤 حدس کلمه', 'gm:word')], [Bt('🕵️ مافیا', 'pf:go:mafia'), Bt('🔍 جاسوس', 'pf:go:spy')], [Bt('🎯 جرئت یا حقیقت', 'pf:go:td'), Bt('🟩 وردل', 'pf:go:wordle')], [Bt('🏆 جدول امتیاز', 'gm:top', 'success'), Ub('✍️ سؤال بفرست', BOT + '?start=addq')]],
  }
}

export async function gameCmd(ctx, m, cmd, arg) {
  await emo(ctx.env)
  const t = T(ctx), chat = m.chat.id, th = m.is_topic_message ? m.message_thread_id : 0, u = m.from || {}
  arg = String(arg || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  if (cmd === 'games' || cmd === 'game') { const v = menu(); await t.send(chat, v.text, v.rows, th); return true }
  if (cmd === 'top') { await t.send(chat, await topText(ctx.env, chat), null, th); return true }
  if (cmd === 'designers') { await t.send(chat, await designersText(ctx.env), [[Ub('✍️ من هم سؤال طرح می‌کنم', BOT + '?start=addq')]], th); return true }
  if (cmd === 'addq') { await t.send(chat, '✍️ سؤال‌هایت را در پی‌وی ربات بفرست؛ بعد از تأیید به کویز همه‌ی گروه‌ها اضافه می‌شود و اسمت پای سؤال می‌آید.', [[Ub('✍️ افزودن سؤال', BOT + '?start=addq')]], th); return true }
  const rep = m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot && m.reply_to_message.from.id !== u.id ? m.reply_to_message.from : null
  if (cmd === 'quiz') return quizNew(ctx, chat, th, u)
  if (cmd === 'xo') return xoStart(ctx, chat, th, u, rep)
  if (cmd === 'c4') return c4Start(ctx, chat, th, u, rep)
  if (cmd === 'rps') return rpsStart(ctx, chat, th, u, rep)
  if (cmd === 'word') return wdStart(ctx, chat, th, u)
  if (cmd === 'hokm') return hkStart(ctx, chat, th, u)
  if (cmd === 'stopgame') {
    const [q, h, w] = await Promise.all([load(ctx.env, 'q' + chat), load(ctx.env, 'h' + chat), load(ctx.env, 'w' + chat)])
    const isA = await adm(ctx, chat, u.id)
    let n = 0
    if (q && (isA || q.by === u.id)) { await drop(ctx.env, 'q' + chat); n++ }
    if (w && (isA || w.by === u.id)) { await drop(ctx.env, 'w' + chat); n++ }
    if (h && (isA || h.seats.some(x => x && x.id === u.id))) { await drop(ctx.env, 'h' + chat); if (h.mid) await t.edit(chat, h.mid, '🃏 بازی حکم متوقف شد.'); n++ }
    await t.send(chat, n ? '⏹ بازی متوقف شد.' : 'بازیِ فعالی که بتوانی متوقفش کنی نیست. (سازنده یا ادمین؛ در حکم بازیکن‌ها)', null, th)
    return true
  }
  return false
}

export async function gameCb(ctx, c) {
  const d = c.data || ''
  if (!/^(gm|qz|qa|xo|c4|rp|wd|hk):/.test(d)) return false
  await emo(ctx.env)
  const t = T(ctx)
  try {
    if (d.startsWith('gm:')) {
      const m = c.message, k = d.slice(3), th = m.is_topic_message ? m.message_thread_id : 0, chat = m.chat.id
      await t.ans(c)
      if (k === 'top') await t.send(chat, await topText(ctx.env, chat), null, th)
      else if (k === 'quiz') await quizNew(ctx, chat, th, c.from)
      else if (k === 'xo') await xoStart(ctx, chat, th, c.from, null)
      else if (k === 'c4') await c4Start(ctx, chat, th, c.from, null)
      else if (k === 'rps') await rpsStart(ctx, chat, th, c.from, null)
      else if (k === 'word') await wdStart(ctx, chat, th, c.from)
      else if (k === 'hokm') await hkStart(ctx, chat, th, c.from)
    } else if (d.startsWith('qz:')) await quizCb(ctx, c, d.split(':'))
    else if (d.startsWith('qa:')) await addqCb(ctx, c, d.split(':'))
    else if (d.startsWith('xo:')) await xoCb(ctx, c, d.split(':'))
    else if (d.startsWith('c4:')) await c4Cb(ctx, c, d.split(':'))
    else if (d.startsWith('rp:')) await rpsCb(ctx, c, d.split(':'))
    else if (d.startsWith('wd:')) await wdCb(ctx, c, d.split(':'))
    else await hkCb(ctx, c, d.split(':'))
  } catch (e) { console.log('game', e && e.stack); await t.ans(c, '⚠️ یه لحظه دیگه دوباره بزن') }
  return true
}

async function topText(env, chat) {
  const d = await store(env)
  const rows = d ? ((await d.prepare('SELECT uid, g, n, p FROM game_pts WHERE chat = ? ORDER BY p DESC').bind(chat).all()).results || []) : []
  if (!rows.length) return `${E('🏆')} هنوز امتیازی ثبت نشده. یک بازی شروع کنید: /games`
  const G = { quiz: '❓ کویز (امتیاز)', hokm: '🃏 حکم (بُرد)', c4: '🔴 چهار در ردیف (بُرد)', xo: '❌⭕ دوز (بُرد)', rps: '✊ سنگ کاغذ قیچی (بُرد)', word: '🔤 حدس کلمه (امتیاز)', mafia: '🕵️ مافیا (بُرد)', spy: '🔍 جاسوس (بُرد)', wordle: '🟩 وردل (امتیاز)' }
  return `${E('🏆')} <b>جدول امتیاز این گروه</b>\n` + Object.keys(G).map(g => { const l = rows.filter(x => x.g === g).slice(0, 5); return l.length ? `\n<b>${G[g]}</b>\n` + l.map((x, i) => `${MED[i] || '▫️'} ${esc(x.n)}: ${fa(x.p)}`).join('\n') : '' }).join('')
}

export async function designersText(env) {
  const d = await store(env)
  const r = d ? ((await d.prepare('SELECT byn, by, COUNT(*) n, SUM(d) w FROM quiz_q WHERE ok = 1 GROUP BY by ORDER BY n DESC LIMIT 15').all()).results || []) : []
  if (!r.length) return `✍️ <b>طراحان سؤال</b>\n\nهنوز کسی سؤال نفرستاده. اولین طراح باش! سؤال‌ها با اسم طراحشان در کویز همه‌ی گروه‌ها پخش می‌شوند.`
  return `✍️ <b>طراحان برتر سؤال کویز</b>\n\n` + r.map((x, i) => `${MED[i] || '▫️'} ${esc(x.byn)}: ${fa(x.n)} سؤال (${fa(x.w)} ستاره)`).join('\n') + `\n\n⭐ هر سؤال آسان ۱، متوسط ۲ و سخت ۳ ستاره. اسم طراح پای هر سؤالش در کویز می‌آید.`
}

// ================= quiz =================
const DIF = [['🎲', 'قاطی'], ['🟢', 'آسان'], ['🟡', 'متوسط'], ['🔴', 'سخت']]
const QMODE = { s: ['⚡', 'سرعتی', 'اولین جواب درست امتیاز می‌گیرد'], a: ['👥', 'همه بازی', 'همه تا آخر وقت جواب می‌دهند؛ هر کس درست بزند امتیاز می‌گیرد، سریع‌تر بیشتر'], t: ['🏁', 'مسابقه‌ی تیمی', 'از ۲ تا ۱۰۰ نفر در تیم‌ها؛ امتیاز تیم میانگین امتیاز اعضاست تا تیم پرجمعیت‌تر برتری نداشته باشد'] }
const QTEAM = [['🔵', 'آبی'], ['🔴', 'قرمز'], ['🟢', 'سبز'], ['🟡', 'زرد']]
const teamAvg = (s, k) => { const m = Object.entries(s.tm || {}).filter(([, x]) => x[0] === k); if (!m.length) return 0; return Math.round(m.reduce((t, [u]) => t + ((s.sc[u] || [0, 0])[1]), 0) / m.length) }
const teamSize = (s, k) => Object.values(s.tm || {}).filter(x => x[0] === k).length
function teamsView(s) {
  let text = `🏁 <b>مسابقه‌ی تیمی کویز</b> — ${fa(s.n)} سؤال

تیمت را انتخاب کن (از ۲ تا ۱۰۰ نفر). امتیاز هر تیم میانگین امتیاز اعضایش است.
`
  for (let k = 0; k < s.set.teams; k++) {
    const m = Object.values(s.tm).filter(x => x[0] === k).map(x => esc(x[1]))
    text += `
${QTEAM[k][0]} <b>تیم ${QTEAM[k][1]}</b> (${fa(m.length)} نفر)` + (m.length ? ': ' + m.slice(0, 25).join('، ') + (m.length > 25 ? ` و ${fa(m.length - 25)} نفر دیگر` : '') : '')
  }
  text += `

شروع با ${esc(s.byn)} یا ادمین‌ها. کسی که دیرتر برسد با اولین جوابش به تیم کم‌جمعیت‌تر می‌رود.`
  const rows = []
  for (let k = 0; k < s.set.teams; k += 2) rows.push([k, k + 1].filter(x => x < s.set.teams).map(x => Bt(`${QTEAM[x][0]} عضو تیم ${QTEAM[x][1]}`, `qz:${s.no}:tj:${x}`, x === 1 ? 'danger' : x === 0 ? 'primary' : 'success')))
  rows.push([Bt('⚖️ تقسیم مساوی', `qz:${s.no}:tb`), Bt('▶️ شروع مسابقه', `qz:${s.no}:ts`, 'success')])
  rows.push([Bt('✖️ لغو', `qz:${s.no}:x`, 'danger')])
  return { text, rows }
}

async function userQs(env, cat, dif) {
  const d = await store(env)
  if (!d) return []
  let q = 'SELECT id, cat, d, q, a, w1, w2, w3, byn FROM quiz_q WHERE ok = 1', b = []
  if (cat !== 'all') { q += ' AND cat = ?'; b.push(cat) }
  if (dif) { q += ' AND d = ?'; b.push(dif) }
  const r = await d.prepare(q + ' ORDER BY RANDOM() LIMIT 60').bind(...b).all()
  return ((r && r.results) || []).map(x => [x.cat, x.d, x.q, x.a, x.w1, x.w2, x.w3, x.byn, 'u' + x.id])
}
async function poolCount(env, cat, dif) {
  const b = QB.filter(x => (cat === 'all' || x[0] === cat) && (!dif || x[1] === dif)).length
  const d = await store(env)
  let u = 0
  if (d) { let q = 'SELECT COUNT(*) n FROM quiz_q WHERE ok = 1', a = []; if (cat !== 'all') { q += ' AND cat = ?'; a.push(cat) } if (dif) { q += ' AND d = ?'; a.push(dif) } const r = await d.prepare(q).bind(...a).first(); u = (r && r.n) || 0 }
  return b + u
}
async function quizSetupView(env, s) {
  const st = s.set, cn = await poolCount(env, st.cat, st.dif)
  const cl = st.cat === 'all' ? '🌐 همه' : QCATS[st.cat].join(' ')
  const text = `${E('🎯')} <b>تنظیمات کویز</b>\n\n📂 دسته: <b>${cl}</b>\n📶 سختی: <b>${DIF[st.dif].join(' ')}</b>\n🔢 تعداد سؤال: <b>${fa(st.n)}</b>\n${E('⏱')} زمان هر سؤال: <b>${fa(st.t)} ثانیه</b>\n🎮 حالت: <b>${QMODE[st.mode][0]} ${QMODE[st.mode][1]}</b> — ${QMODE[st.mode][2]}\n\n📦 سؤال‌های موجود با این تنظیم: ${fa(cn)}\n🟢 آسان ۱۰ امتیاز · 🟡 متوسط ۲۰ · 🔴 سخت ۳۰ + تا ۱۰ امتیاز سرعت + ${E('🔥')} پاداش پشت‌سرهم\n\nفقط ${esc(s.byn)} یا ادمین‌ها تنظیم می‌کنند؛ بعد «شروع».`
  const p = `qz:${s.no}:s:`, on = (a, b) => a === b ? 'success' : undefined
  const cats = [['all', '🌐 همه'], ...Object.entries(QCATS).map(([k, v]) => [k, v.join(' ')])]
  const rows = []
  for (let i = 0; i < cats.length; i += 3) rows.push(cats.slice(i, i + 3).map(([k, l]) => Bt(l, p + 'c:' + k, on(st.cat, k))))
  rows.push(DIF.map((x, i) => Bt(x.join(' '), p + 'd:' + i, on(st.dif, i))))
  rows.push([5, 10, 15, 20].map(n => Bt('🔢 ' + fa(n), p + 'n:' + n, on(st.n, n))))
  rows.push([10, 15, 20, 25].map(n => Bt('⏱ ' + fa(n) + 'ث', p + 't:' + n, on(st.t, n))))
  rows.push(Object.entries(QMODE).map(([k, v]) => Bt(v[0] + ' ' + v[1], p + 'm:' + k, on(st.mode, k))))
  if (st.mode === 't') rows.push([2, 3, 4].map(n => Bt(`🏁 ${fa(n)} تیم`, p + 'k:' + n, on(st.teams, n))))
  rows.push([Bt('▶️ شروع', `qz:${s.no}:go`, 'success'), Bt('✖️ لغو', `qz:${s.no}:x`, 'danger')])
  return { text, rows }
}
async function quizNew(ctx, chat, th, u) {
  const { env } = ctx, t = T(ctx)
  const cur = await load(env, 'q' + chat)
  if (cur && cur.ph !== 'setup') {
    if (cur.ph === 'q' && now() > cur.dl + 15000) { await quizTick(ctx, { g: 'q', a: 'due', no: cur.no, i: cur.i, chat, force: 1 }); return true }
    if (cur.ph === 'r' && now() > cur.at + 15000) { await quizTick(ctx, { g: 'q', a: 'ask', no: cur.no, i: cur.i + 1, chat }); return true }
    await t.send(chat, `${E('❓')} یک کویز همین الان در جریان است؛ جواب بدهید! (توقف: /stopgame)`, null, th); return true
  }
  let last = {}
  try { last = JSON.parse(await env.CODES.get('qzset:' + chat) || '{}') } catch (e) {}
  const s = { k: 'q', no: rid(4), chat, th, by: u.id, byn: nm(u), ph: 'setup', set: Object.assign({ cat: 'all', dif: 0, n: 10, t: 20, mode: 's', teams: 2 }, last) }
  const v = await quizSetupView(env, s), r = await t.send(chat, v.text, v.rows, th)
  s.mid = r && r.result ? r.result.message_id : 0
  await save(env, 'q' + chat, s)
  return true
}
async function quizBegin(ctx, s) {
  const { env } = ctx, st = s.set
  let used = []
  try { used = JSON.parse(await env.CODES.get('qzu:' + s.chat) || '[]') } catch (e) {}
  const bank = QB.map((x, i) => [...x, '', 'b' + i]).filter(x => (st.cat === 'all' || x[0] === st.cat) && (!st.dif || x[1] === st.dif))
  const all = bank.concat(await userQs(env, st.cat, st.dif))
  let pool = shuffle(all.filter(x => !used.includes(x[8])))
  if (pool.length < st.n) pool = pool.concat(shuffle(all.filter(x => used.includes(x[8]))))
  // in a mixed game easy questions come first and hard ones last
  const qs = pool.slice(0, st.n)
  if (!st.dif) qs.sort((a, b) => a[1] - b[1])
  await env.CODES.put('qzu:' + s.chat, JSON.stringify(used.concat(qs.map(x => x[8])).slice(-400)))
  await env.CODES.put('qzset:' + s.chat, JSON.stringify(st))
  Object.assign(s, { ph: 'r', qs, i: -1, sc: {}, at: 0, dl: 0, ans: {}, n: qs.length })
}
function quizHead(s) {
  const q = s.qs[s.i], c = QCATS[q[0]] || ['💡', '']
  return `${E('❓')} <b>سؤال ${fa(s.i + 1)} از ${fa(s.n)}</b>   ${c[0]} ${c[1]}   ${DIF[q[1]][0]} ${DIF[q[1]][1]}\n` + (q[7] ? `✍️ طراح سؤال: <b>${esc(q[7])}</b>\n` : '') + `\n<b>${esc(q[2])}</b>`
}
async function quizAsk(ctx, s) {
  const q = s.qs[s.i], order = shuffle([3, 4, 5, 6])
  s.c = order.indexOf(3); s.ans = {}; s.ph = 'q'; s.at = now(); s.dl = s.at + s.set.t * 1000; s.first = 0
  const opts = order.map((o, j) => Bt(['🅰', '🅱', '🅲', '🅳'][j] + ' ' + q[o], `qz:${s.no}:${s.i}:${j}`, 'primary'))
  const long = order.some(o => q[o].length > 15)
  const rows = long ? opts.map(o => [o]) : [[opts[0], opts[1]], [opts[2], opts[3]]]
  const r = await T(ctx).send(s.chat, quizHead(s) + `\n\n${E('⏱')} ${fa(s.set.t)} ثانیه — ${s.set.mode === 's' ? 'اولین جواب درست می‌برد!' : 'همه جواب بدهید!'}`, rows, s.th)
  s.mid = r && r.result ? r.result.message_id : 0
}
const qPts = (s, ms) => [10, 10, 20, 30][s.qs[s.i][1]] + Math.max(0, Math.round(10 * (1 - ms / (s.set.t * 1000))))
// close the question: score, show who got it, then the next one in 4 seconds
function quizClose(s) {
  const q = s.qs[s.i], right = [], wrong = []
  for (const [uid, [j, ms, n]] of Object.entries(s.ans)) {
    const x = s.sc[uid] || [n, 0, 0, 0, 0, 99e3]
    x[0] = n
    if (j === s.c) { const p = qPts(s, ms) + Math.min(15, Math.max(0, x[3] - 1) * 5); x[1] += p; x[2]++; x[3]++; x[4] = Math.max(x[4], x[3]); x[5] = Math.min(x[5], ms); right.push([(s.tm && s.tm[uid] ? QTEAM[s.tm[uid][0]][0] + ' ' : '') + n, p, ms, x[3]]) } else { x[3] = 0; wrong.push(n) }
    s.sc[uid] = x
  }
  for (const [uid, x] of Object.entries(s.sc)) if (!s.ans[uid]) x[3] = 0
  right.sort((a, b) => a[2] - b[2])
  s.ph = 'r'; s.at = now()
  let t = quizHead(s) + `\n\n${E('✅')} جواب: <b>${esc(q[3])}</b>\n`
  if (right.length) t += '\n' + right.slice(0, 8).map(([n, p, ms, st], k) => `${k === 0 ? E('⚡') : '✅'} ${esc(n)} <b>+${fa(p)}</b> (${fa((ms / 1000).toFixed(1))} ثانیه)${st >= 3 ? ' ' + E('🔥') + fa(st) : ''}`).join('\n') + (right.length > 8 ? `\n… و ${fa(right.length - 8)} نفر دیگر` : '')
  else t += '\n😶 کسی درست نزد.'
  if (wrong.length) t += `\n${E('❌')} ${fa(wrong.length)} نفر غلط زدند`
  const lb = Object.values(s.sc).sort((a, b) => b[1] - a[1]).slice(0, 3)
  if (s.set.mode === 't') t += '\n\n🏁 ' + [...Array(s.set.teams).keys()].map(k => [k, teamAvg(s, k)]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${QTEAM[k][0]} ${fa(v)}`).join('   ')
  else if (lb.length && s.i + 1 < s.n) t += '\n\n📊 ' + lb.map((x, k) => `${MED[k]} ${esc(x[0])} ${fa(x[1])}`).join('   ')
  if (s.i + 1 < s.n) t += `\n\n⏭ سؤال بعد تا چند ثانیه‌ی دیگر…`
  return t
}
async function quizCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), chat = c.message.chat.id, id = 'q' + chat, uid = c.from.id
  const [, no, k, a, b] = p
  if (k === 's' || k === 'go' || k === 'x') {
    const s0 = await load(env, id)
    if (!s0 || s0.no !== no) return t.ans(c, 'این کویز تمام شده.')
    if (s0.by !== uid && !(await adm(ctx, chat, uid))) return t.ans(c, `فقط ${s0.byn} یا ادمین‌ها.`, true)
    if (k === 'x') { await t.ans(c, '⏹'); if (s0.ph === 'setup') { await drop(env, id); return t.edit(chat, s0.mid, '❓ کویز لغو شد.') } return quizEnd(ctx, s0) }
    const { s, r } = await mutate(env, id, async s => {
      if (s.ph !== 'setup') return false
      if (k === 'go') { await quizBegin(ctx, s); if (s.n && s.set.mode === 't') { s.ph = 'teams'; s.tm = {}; return 'teams' } return s.n ? 'go' : 'empty' }
      const st = s.set
      if (a === 'c' && (b === 'all' || QCATS[b])) st.cat = b
      else if (a === 'd') st.dif = Math.min(3, Math.max(0, +b))
      else if (a === 'n') st.n = [5, 10, 15, 20].includes(+b) ? +b : 10
      else if (a === 't') st.t = [10, 15, 20, 25].includes(+b) ? +b : 20
      else if (a === 'm' && QMODE[b]) st.mode = b
      else if (a === 'k') st.teams = Math.min(4, Math.max(2, +b))
      return 'set'
    })
    if (!s) return t.ans(c, 'دوباره بزن')
    if (r === false) return t.ans(c)
    if (r === 'empty') { s.ph = 'setup'; await save(env, id, s); return t.ans(c, 'با این تنظیم سؤالی نیست؛ دسته یا سختی را عوض کن.', true) }
    await t.ans(c, r === 'go' ? '🚀' : '')
    if (r === 'set') { const v = await quizSetupView(env, s); return t.edit(chat, s.mid, v.text, v.rows) }
    if (r === 'teams') { const v = teamsView(s); return t.edit(chat, s.mid, v.text, v.rows) }
    return quizGo(ctx, s)
  }
  if (k === 'tj' || k === 'tb' || k === 'ts') { // the team lobby
    let msg = ''
    const isA = k === 'tj' ? false : await adm(ctx, chat, uid)
    const { s, r } = await mutate(env, id, s => {
      if (s.no !== no || s.ph !== 'teams') { msg = 'این مسابقه شروع شده یا تمام شده.'; return false }
      if (k === 'tj') { const x = Math.min(s.set.teams - 1, Math.max(0, +a)); if (s.tm[uid] && s.tm[uid][0] === x) { msg = 'در همین تیمی 🙂'; return false } if (!s.tm[uid] && Object.keys(s.tm).length >= 100) { msg = 'ظرفیت ۱۰۰ نفر پر است.'; return false } s.tm[uid] = [x, nm(c.from)]; return 'tj' }
      if (s.by !== uid && !isA) { msg = `فقط ${s.byn} یا ادمین‌ها.`; return false }
      if (k === 'tb') { const l = shuffle(Object.keys(s.tm)); l.forEach((u, i) => { s.tm[u][0] = i % s.set.teams }); return 'tb' }
      const used = new Set(Object.values(s.tm).map(x => x[0]))
      if (Object.keys(s.tm).length < 2 || used.size < 2) { msg = 'دست‌کم دو تیم باید عضو داشته باشند.'; return false }
      s.ph = 'r'; return 'go'
    })
    if (!s) return t.ans(c, 'دوباره بزن')
    if (r === false) return t.ans(c, msg, true)
    await t.ans(c, r === 'tj' ? `${QTEAM[s.tm[uid][0]][0]} عضو تیم ${QTEAM[s.tm[uid][0]][1]} شدی` : r === 'go' ? '🚀' : '⚖️')
    if (r !== 'go') { const v = teamsView(s); return t.edit(chat, s.mid, v.text, v.rows) }
    return quizGo(ctx, s)
  }
  // an answer
  const qi = +k, j = +a
  const s0 = await load(env, id)
  if (!s0 || s0.no !== no || s0.ph !== 'q' || s0.i !== qi) {
    if (s0 && s0.no === no && s0.ph === 'q' && now() > s0.dl + 5000) await quizTick(ctx, { g: 'q', a: 'due', no, i: s0.i, chat, force: 1 })
    return t.ans(c, 'این سؤال بسته شده.')
  }
  if (now() > s0.dl) { await t.ans(c, `${'⏰'} وقت تمام شد!`); return quizTick(ctx, { g: 'q', a: 'due', no, i: qi, chat, force: 1 }) }
  if (s0.ans[uid]) return t.ans(c, 'یک بار جواب دادی 😅')
  const { s, r } = await mutate(env, id, s => {
    if (s.no !== no || s.ph !== 'q' || s.i !== qi || s.ans[uid]) return false
    if (s.set.mode === 't' && !s.tm[uid]) { let best = 0; for (let k = 1; k < s.set.teams; k++) if (teamSize(s, k) < teamSize(s, best)) best = k; s.tm[uid] = [best, nm(c.from)] }
    s.ans[uid] = [j, now() - s.at, nm(c.from)]
    if (s.set.mode === 's') {
      if (j === s.c) return 'win'
      return 'wrong'
    }
    return 'in'
  })
  if (!s) return t.ans(c, 'دوباره بزن')
  if (r === false) return t.ans(c, 'یک بار جواب دادی 😅')
  if (r === 'in') return t.ans(c, s.set.mode === 't' ? `🤫 جوابت برای ${QTEAM[s.tm[uid][0]][0]} تیم ${QTEAM[s.tm[uid][0]][1]} ثبت شد.` : '🤫 جوابت ثبت شد؛ آخر وقت معلوم می‌شود.')
  if (r === 'wrong') return t.ans(c, '❌ نه! دیگر نمی‌توانی این سؤال را جواب بدهی.')
  await t.ans(c, '✅ آفرین! تو اول شدی!')
  return quizTick(ctx, { g: 'q', a: 'due', no, i: qi, chat, force: 1 })
}
async function quizGo(ctx, s) {
  const st = s.set, t = T(ctx)
  let extra = ''
  if (st.mode === 't') extra = '\n\n' + [...Array(st.teams).keys()].map(k => `${QTEAM[k][0]} تیم ${QTEAM[k][1]}: ${fa(teamSize(s, k))} نفر`).join('   ')
  await t.edit(s.chat, s.mid, `${E('❓')} <b>کویز شروع شد!</b>\n\n📂 ${st.cat === 'all' ? '🌐 همه‌ی دسته‌ها' : QCATS[st.cat].join(' ')}   📶 ${DIF[st.dif].join(' ')}\n🔢 ${fa(s.n)} سؤال   ${E('⏱')} ${fa(st.t)} ثانیه   🎮 ${QMODE[st.mode][0]} ${QMODE[st.mode][1]}\n\n${QMODE[st.mode][2]}. هر نفر برای هر سؤال فقط یک بار می‌تواند بزند.` + extra)
  later(ctx, { g: 'q', a: 'ask', no: s.no, i: 0, chat: s.chat }, now() + 2500)
}
async function quizTick(ctx, job) {
  const { env } = ctx, t = T(ctx), id = 'q' + job.chat
  if (job.a === 'due') {
    let text = ''
    const { s, r } = await mutate(env, id, s => {
      if (s.no !== job.no || s.ph !== 'q' || s.i !== job.i) return false
      if (s.set.mode === 'a' && now() < s.dl - 500 && !job.force) return false
      text = quizClose(s); return 'closed'
    })
    if (!s || r !== 'closed') return
    await t.edit(s.chat, s.mid, text)
    if (s.i + 1 >= s.n) return quizEnd(ctx, s)
    later(ctx, { g: 'q', a: 'ask', no: s.no, i: s.i + 1, chat: s.chat }, now() + 4000)
    return
  }
  if (job.a === 'ask') {
    const { s, r } = await mutate(env, id, s => {
      if (s.no !== job.no || s.ph !== 'r' || s.i !== job.i - 1) return false
      s.i++; s.ph = 'q'; s.at = now(); s.dl = s.at + s.set.t * 1000; return 'ask'
    })
    if (!s || r !== 'ask') return
    await quizAsk(ctx, s)
    await save(env, id, s)
    later(ctx, { g: 'q', a: 'due', no: s.no, i: s.i, chat: s.chat }, s.dl)
  }
}
async function quizEnd(ctx, s) {
  const { env } = ctx
  const l = Object.entries(s.sc || {}).sort((a, b) => b[1][1] - a[1][1])
  await drop(env, 'q' + s.chat)
  await addPts(env, s.chat, l.map(([uid, x]) => [+uid, x[0], x[1]]), 'quiz')
  let t = `${E('🏆')} <b>کویز تمام شد!</b>\n\n`
  if (!l.length) t += 'کسی امتیاز نگرفت 😅'
  else {
    t += l.slice(0, 10).map(([, x], i) => `${MED[i] || '▫️'} <b>${esc(x[0])}</b>: ${fa(x[1])} امتیاز — ${fa(x[2])} درست`).join('\n')
    const fast = l.filter(([, x]) => x[5] < 99e3).sort((a, b) => a[1][5] - b[1][5])[0], strk = l.slice().sort((a, b) => b[1][4] - a[1][4])[0]
    if (fast) t += `\n\n${E('⚡')} سریع‌ترین جواب: ${esc(fast[1][0])} (${fa((fast[1][5] / 1000).toFixed(1))} ثانیه)`
    if (strk && strk[1][4] >= 2) t += `\n${E('🔥')} بیشترین پشت‌سرهم: ${esc(strk[1][0])} (${fa(strk[1][4])})`
  }
  if (s.set && s.set.mode === 't' && s.tm) {
    const tr = [...Array(s.set.teams).keys()].filter(k => teamSize(s, k)).map(k => [k, teamAvg(s, k)]).sort((a, b) => b[1] - a[1])
    t = `${E('🏆')} <b>مسابقه‌ی تیمی تمام شد!</b>\n\n` + tr.map(([k, v], i) => { const best = Object.entries(s.tm).filter(([, x]) => x[0] === k).map(([u, x]) => [x[1], (s.sc[u] || [0, 0])[1]]).sort((a, b) => b[1] - a[1])[0]; return `${MED[i] || '▫️'} ${QTEAM[k][0]} <b>تیم ${QTEAM[k][1]}</b>: ${fa(v)} (میانگین ${fa(teamSize(s, k))} نفر)` + (best && best[1] ? `\n      ⭐ بهترین بازیکن: ${esc(best[0])} ${fa(best[1])}` : '') }).join('\n') + '\n\n<b>بازیکن‌ها</b>\n' + l.slice(0, 5).map(([, x], i) => `${MED[i] || '▫️'} ${esc(x[0])}: ${fa(x[1])}`).join('\n')
  }
  const des = {}
  for (const q of s.qs || []) if (q[7]) des[q[7]] = (des[q[7]] || 0) + 1
  if (Object.keys(des).length) t += `\n\n✍️ <b>طراحان سؤال‌های این دور</b>: ` + Object.entries(des).sort((a, b) => b[1] - a[1]).map(([n, k]) => `${esc(n)} (${fa(k)})`).join('، ') + ' — ممنون! 🙏'
  t += '\n\n🔁 دوباره: /quiz   📊 جدول کل گروه: /top   ✍️ طراحان برتر: /designers'
  await T(ctx).send(s.chat, t, [[Bt('🔁 کویز تازه', 'gm:quiz', 'success'), Ub('✍️ سؤال بفرست', BOT + '?start=addq')]], s.th)
}

// ================= questions from people (/addq in private, approved by the owner) =================
export async function addqStart(ctx, chat, uid) {
  await emo(ctx.env)
  await ctx.env.CODES.put('addq:' + uid, JSON.stringify({ st: 'cat' }), { expirationTtl: 3600 })
  const rows = []
  const cats = Object.entries(QCATS)
  for (let i = 0; i < cats.length; i += 3) rows.push(cats.slice(i, i + 3).map(([k, v]) => Bt(v.join(' '), 'qa:c:' + k, 'primary')))
  await T(ctx).send(chat, '✍️ <b>افزودن سؤال به کویز</b>\n\nسؤالت بعد از تأیید به کویز همه‌ی گروه‌ها اضافه می‌شود و اسمت پای آن می‌آید.\n\n۱. اول دسته را انتخاب کن:', rows)
}
async function addqCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), uid = c.from.id, a = p[1], b = p[2]
  if (a === 'y' || a === 'n') { // owner's decision
    if (String(uid) !== String(env.TELEGRAM_ADMIN_ID || '')) return t.ans(c, 'فقط صاحب ربات.', true)
    const d = await store(env), q = d && await d.prepare('SELECT * FROM quiz_q WHERE id = ?').bind(+b).first()
    if (!q) return t.ans(c, 'پیدا نشد.')
    if (a === 'y') await d.prepare('UPDATE quiz_q SET ok = 1 WHERE id = ?').bind(+b).run(); else await d.prepare('UPDATE quiz_q SET ok = -1 WHERE id = ?').bind(+b).run()
    await t.ans(c, a === 'y' ? '✅ تأیید شد' : '❌ رد شد')
    await t.edit(c.message.chat.id, c.message.message_id, (c.message.text ? esc(c.message.text) : '') + (a === 'y' ? '\n\n✅ تأیید شد' : '\n\n❌ رد شد'))
    if (q.by) await t.send(q.by, a === 'y' ? `${E('✅')} سؤالت تأیید شد و به کویز اضافه شد:\n«${esc(q.q)}»\n\nممنون! سؤال بعدی: /addq` : `سؤالت («${esc(q.q)}») این بار اضافه نشد. شاید تکراری یا نادرست بود؛ می‌توانی یکی دیگر بفرستی: /addq`)
    return
  }
  let st = {}
  try { st = JSON.parse(await env.CODES.get('addq:' + uid) || '{}') } catch (e) {}
  if (a === 'c' && QCATS[b]) {
    st = { st: 'dif', cat: b }
    await env.CODES.put('addq:' + uid, JSON.stringify(st), { expirationTtl: 3600 })
    await t.ans(c)
    return t.edit(c.message.chat.id, c.message.message_id, `✍️ دسته: <b>${QCATS[b].join(' ')}</b>\n\n۲. سختی سؤال؟`, [DIF.slice(1).map((x, i) => Bt(x.join(' '), 'qa:d:' + (i + 1), ['success', 'primary', 'danger'][i]))])
  }
  if (a === 'd' && st.cat) {
    st = { st: 'text', cat: st.cat, d: Math.min(3, Math.max(1, +b)) }
    await env.CODES.put('addq:' + uid, JSON.stringify(st), { expirationTtl: 3600 })
    await t.ans(c)
    return t.edit(c.message.chat.id, c.message.message_id, `✍️ دسته: <b>${QCATS[st.cat].join(' ')}</b>   سختی: <b>${DIF[st.d].join(' ')}</b>\n\n۳. حالا سؤال را در <b>۵ خط</b> بفرست:\nخط ۱: سؤال\nخط ۲: جواب درست\nخط ۳ تا ۵: سه گزینه‌ی غلط\n\nمثال:\nپایتخت ژاپن کجاست؟\nتوکیو\nکیوتو\nاوزاکا\nسئول`)
  }
  return t.ans(c, 'از اول: /addq')
}
// a private message while someone is adding a question; true when it was taken
export async function addqText(ctx, m) {
  const { env } = ctx, uid = m.from && m.from.id
  if (!uid || !m.text || m.text.startsWith('/')) return false
  const raw = await env.CODES.get('addq:' + uid)
  if (!raw) return false
  let st = {}
  try { st = JSON.parse(raw) } catch (e) { return false }
  if (st.st !== 'text') return false
  await emo(env)
  const t = T(ctx), L = m.text.split('\n').map(x => x.trim()).filter(Boolean)
  if (L.length !== 5) { await t.send(uid, 'باید دقیقاً ۵ خط باشد: سؤال، جواب درست، سه گزینه‌ی غلط. دوباره بفرست 🙂'); return true }
  if (L[0].length < 8 || L[0].length > 200 || L.slice(1).some(x => x.length > 60)) { await t.send(uid, 'سؤال بین ۸ تا ۲۰۰ حرف و هر گزینه حداکثر ۶۰ حرف باشد.'); return true }
  if (new Set(L.slice(1)).size !== 4) { await t.send(uid, 'گزینه‌ها نباید تکراری باشند.'); return true }
  if (/https?:|t\.me|@\w{4,}/i.test(m.text)) { await t.send(uid, 'لینک و آیدی در سؤال مجاز نیست.'); return true }
  const d = await store(env)
  if (!d) { await t.send(uid, 'الان نمی‌شود؛ کمی بعد.'); return true }
  const dup = QB.some(x => x[2] === L[0]) || await d.prepare('SELECT id FROM quiz_q WHERE q = ? AND ok >= 0').bind(L[0]).first()
  if (dup) { await t.send(uid, 'این سؤال قبلاً هست 🙂 یکی دیگر بفرست.'); return true }
  const mine = await d.prepare('SELECT COUNT(*) n FROM quiz_q WHERE by = ? AND t > ?').bind(uid, now() - 86400e3).first()
  if (mine && mine.n >= 30) { await t.send(uid, 'امروز ۳۰ سؤال فرستادی؛ دستت درد نکند! فردا ادامه بده.'); return true }
  const owner = String(uid) === String(env.TELEGRAM_ADMIN_ID || '')
  const r = await d.prepare('INSERT INTO quiz_q (cat, d, q, a, w1, w2, w3, by, byn, ok, t) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(st.cat, st.d, L[0], L[1], L[2], L[3], L[4], uid, nm(m.from), owner ? 1 : 0, now()).run()
  const qid = r && r.meta && r.meta.last_row_id
  await env.CODES.put('addq:' + uid, JSON.stringify(st), { expirationTtl: 3600 }) // the next message adds another one with the same category and difficulty
  await t.send(uid, (owner ? `${E('✅')} اضافه شد.` : `${E('✅')} ثبت شد! بعد از تأیید به کویز اضافه می‌شود و خبرت می‌کنم.`) + `\n\nسؤال بعدی را با همین دسته و سختی بفرست، یا از اول: /addq`)
  if (!owner && env.TELEGRAM_ADMIN_ID && qid) await t.send(env.TELEGRAM_ADMIN_ID, `✍️ سؤال تازه از ${esc(nm(m.from))} (#${uid})\n${QCATS[st.cat].join(' ')} · ${DIF[st.d].join(' ')}\n\n<b>${esc(L[0])}</b>\n✅ ${esc(L[1])}\n❌ ${esc(L[2])}\n❌ ${esc(L[3])}\n❌ ${esc(L[4])}`, [[Bt('✅ تأیید', 'qa:y:' + qid, 'success'), Bt('❌ رد', 'qa:n:' + qid, 'danger')]])
  return true
}
// ================= XO =================
const XL = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
const xoWin = b => { for (const [a, c, d] of XL) if (b[a] !== '.' && b[a] === b[c] && b[a] === b[d]) return b[a]; return b.includes('.') ? '' : 'd' }
function xoBest(b, me, lvl) {
  const op = me === 'x' ? 'o' : 'x', free = [...b].map((v, i) => v === '.' ? i : -1).filter(i => i >= 0)
  if (Math.random() < (lvl === 1 ? 0.55 : 0.05)) return free[Math.floor(Math.random() * free.length)]
  const sc = (b, turn, depth) => { const w = xoWin(b); if (w === me) return 10 - depth; if (w === op) return depth - 10; if (w === 'd') return 0
    let best = turn === me ? -99 : 99
    for (let i = 0; i < 9; i++) if (b[i] === '.') { const v = sc(b.slice(0, i) + turn + b.slice(i + 1), turn === 'x' ? 'o' : 'x', depth + 1); best = turn === me ? Math.max(best, v) : Math.min(best, v) }
    return best }
  let bi = free[0], bv = -99
  for (const i of shuffle(free.slice())) { const v = sc(b.slice(0, i) + me + b.slice(i + 1), op, 1); if (v > bv) { bv = v; bi = i } }
  return bi
}
function xoView(s) {
  const [a, b] = s.p, w = xoWin(s.b), sc = s.w || {}
  const pn = (x, k) => `${k ? '⭕' : '❌'} ${esc(x ? x.n : '…')}${x && s.w ? ` <b>${fa(sc[x.id] || 0)}</b>` : ''}`
  let text = `❌⭕ <b>دوز</b>${s.r > 1 ? ` — دست ${fa(s.r)}` : ''}\n${pn(a, 0)}  ⚔️  ${pn(b, 1)}${s.dr ? `   🤝 ${fa(s.dr)}` : ''}\n\n`
  if (!b) text += s.inv ? `${esc(s.inv.n)} دعوت شده؛ «بازی می‌کنم» را بزن.` : 'منتظر حریف… یا با ربات بازی کن.'
  else if (w === 'd') text += '🤝 مساوی!'
  else if (w) text += `${E('🏆')} <b>${esc(s.p[w === 'x' ? 0 : 1].n)}</b> برد!`
  else text += `نوبت: ${s.t ? '⭕' : '❌'} <b>${esc(s.p[s.t].n)}</b>`
  const rows = []
  if (!b) rows.push([Bt('⚔️ بازی می‌کنم', `xo:${s.no}:j`, 'success')], [Bt('🤖 ربات آسان', `xo:${s.no}:b1`), Bt('🤖 ربات سخت', `xo:${s.no}:b2`, 'danger')])
  else {
    for (let r = 0; r < 3; r++) rows.push([0, 1, 2].map(k => { const v = s.b[r * 3 + k]; return Bt(v === 'x' ? '❌' : v === 'o' ? '⭕' : '▫️', `xo:${s.no}:${r * 3 + k}`, v === 'x' ? 'danger' : v === 'o' ? 'primary' : undefined) }))
    if (w) rows.push([Bt('🔁 دست بعد', `xo:${s.no}:r`, 'success')])
  }
  return { text, rows }
}
async function xoStart(ctx, chat, th, u, rep) {
  const s = { k: 'x', no: rid(6), chat, th, p: [{ id: u.id, n: nm(u) }, null], inv: rep ? { id: rep.id, n: nm(rep) } : null, b: '.........', t: 0, r: 1, w: {}, dr: 0 }
  const v = xoView(s); await T(ctx).send(chat, v.text, v.rows, th)
  await save(ctx.env, 'x' + s.no, s)
  return true
}
function xoBotMove(s) { if (!xoWin(s.b) && s.p[s.t] && s.p[s.t].bot) { const me = s.t ? 'o' : 'x', j = xoBest(s.b, me, s.p[s.t].bot); s.b = s.b.slice(0, j) + me + s.b.slice(j + 1); s.t = 1 - s.t } }
function xoTally(s) { const w = xoWin(s.b); if (!w) return; if (w === 'd') s.dr++; else { const pl = s.p[w === 'x' ? 0 : 1]; s.w[pl.id] = (s.w[pl.id] || 0) + 1; return pl } }
async function xoCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), no = p[1], a = p[2], uid = c.from.id
  let msg = '', won = null
  const { s, r } = await mutate(env, 'x' + no, s => {
    if (a === 'j') {
      if (s.p[1]) { msg = 'این بازی حریف دارد.'; return false }
      if (uid === s.p[0].id) { msg = 'منتظر یک نفر دیگر باش، یا با ربات بازی کن.'; return false }
      if (s.inv && s.inv.id !== uid) { msg = `این بازی دعوت ${s.inv.n} است.`; return false }
      s.p[1] = { id: uid, n: nm(c.from) }; return 'ok'
    }
    if (a === 'b1' || a === 'b2') {
      if (s.p[1]) { msg = 'این بازی حریف دارد.'; return false }
      if (uid !== s.p[0].id) { msg = 'فقط کسی که بازی را شروع کرد.'; return false }
      s.p[1] = { id: a === 'b1' ? -1 : -2, n: a === 'b1' ? '🤖 ربات آسان' : '🤖 ربات سخت', bot: a === 'b1' ? 1 : 2 }; return 'ok'
    }
    if (a === 'r') {
      if (!xoWin(s.b)) return false
      if (!s.p.some(x => x.id === uid)) { msg = 'فقط بازیکن‌ها.'; return false }
      s.p.reverse(); s.b = '.........'; s.t = 0; s.r++
      xoBotMove(s); return 'ok'
    }
    const i = +a
    if (!s.p[1] || xoWin(s.b)) return false
    if (s.p[s.t].id !== uid) { msg = s.p.some(x => x.id === uid) ? 'نوبت تو نیست ⏳' : 'تو در این بازی نیستی؛ خودت یکی شروع کن: /xo'; return false }
    if (s.b[i] !== '.') { msg = 'این خانه پُر است.'; return false }
    s.b = s.b.slice(0, i) + (s.t ? 'o' : 'x') + s.b.slice(i + 1); s.t = 1 - s.t
    xoBotMove(s); won = xoTally(s)
    return 'move'
  })
  if (!s) return t.ans(c, r === 'busy' ? 'دوباره بزن' : 'این بازی تمام شده؛ یکی تازه: /xo')
  if (r === false) return t.ans(c, msg)
  await t.ans(c)
  const v = xoView(s)
  await t.edit(s.chat, c.message.message_id, v.text, v.rows)
  if (won && !won.bot) await addPts(env, s.chat, [[won.id, won.n, 1]], 'xo')
}

// ================= Connect Four =================
const C4R = 6, C4C = 7
const c4At = (b, r, c) => b[r * C4C + c]
function c4Drop(b, col, m) { for (let r = C4R - 1; r >= 0; r--) if (b[r * C4C + col] === '.') return b.slice(0, r * C4C + col) + m + b.slice(r * C4C + col + 1); return null }
function c4Win(b) {
  const D = [[0, 1], [1, 0], [1, 1], [1, -1]]
  for (let r = 0; r < C4R; r++) for (let c = 0; c < C4C; c++) { const v = c4At(b, r, c); if (v === '.') continue
    for (const [dr, dc] of D) { let k = 1; while (k < 4) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= C4R || cc < 0 || cc >= C4C || c4At(b, rr, cc) !== v) break; k++ } if (k === 4) return v } }
  return b.includes('.') ? '' : 'd'
}
function c4Score(b, me) {
  const op = me === 'r' ? 'y' : 'r'; let s = 0
  for (let r = 0; r < C4R; r++) if (c4At(b, r, 3) === me) s += 3
  const D = [[0, 1], [1, 0], [1, 1], [1, -1]]
  for (let r = 0; r < C4R; r++) for (let c = 0; c < C4C; c++) for (const [dr, dc] of D) {
    let m = 0, o = 0, e = 0
    for (let k = 0; k < 4; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= C4R || cc < 0 || cc >= C4C) { m = -9; break } const v = c4At(b, rr, cc); if (v === me) m++; else if (v === op) o++; else e++ }
    if (m < 0) continue
    if (m === 3 && e === 1) s += 5; else if (m === 2 && e === 2) s += 2
    if (o === 3 && e === 1) s -= 4
  }
  return s
}
function c4Best(b, me, lvl) {
  const op = me === 'r' ? 'y' : 'r', cols = [3, 2, 4, 1, 5, 0, 6].filter(c => c4At(b, 0, c) === '.')
  if (lvl === 1 && Math.random() < 0.35) return cols[Math.floor(Math.random() * cols.length)]
  const depth = lvl === 1 ? 2 : 5
  const mm = (b, d, a, z, max) => {
    const w = c4Win(b); if (w === me) return 1e6 + d; if (w === op) return -1e6 - d; if (w === 'd') return 0; if (!d) return c4Score(b, me)
    const cs = [3, 2, 4, 1, 5, 0, 6].filter(c => c4At(b, 0, c) === '.')
    if (max) { let v = -Infinity; for (const c of cs) { v = Math.max(v, mm(c4Drop(b, c, me), d - 1, a, z, false)); a = Math.max(a, v); if (a >= z) break } return v }
    let v = Infinity; for (const c of cs) { v = Math.min(v, mm(c4Drop(b, c, op), d - 1, a, z, true)); z = Math.min(z, v); if (a >= z) break } return v
  }
  let best = cols[0], bv = -Infinity
  for (const c of cols) { const v = mm(c4Drop(b, c, me), depth - 1, -Infinity, Infinity, false); if (v > bv) { bv = v; best = c } }
  return best
}
function c4View(s) {
  const [a, b] = s.p, w = c4Win(s.b), sc = s.w
  const pn = (x, k) => `${k ? '🟡' : '🔴'} ${esc(x ? x.n : '…')}${x ? ` <b>${fa(sc[x.id] || 0)}</b>` : ''}`
  let text = `${E('🔴')} <b>چهار در یک ردیف</b>${s.r > 1 ? ` — دست ${fa(s.r)}` : ''}\n${pn(a, 0)}  ⚔️  ${pn(b, 1)}\n\n`
  for (let r = 0; r < C4R; r++) { let l = ''; for (let c = 0; c < C4C; c++) { const v = c4At(s.b, r, c); l += v === 'r' ? '🔴' : v === 'y' ? '🟡' : '⚪' } text += l + '\n' }
  text += '1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣\n\n'
  if (!b) text += s.inv ? `${esc(s.inv.n)} دعوت شده؛ «بازی می‌کنم» را بزن.` : 'منتظر حریف… یا با ربات بازی کن.'
  else if (w === 'd') text += '🤝 مساوی!'
  else if (w) text += `${E('🏆')} <b>${esc(s.p[w === 'r' ? 0 : 1].n)}</b> برد!`
  else text += `نوبت: ${s.t ? '🟡' : '🔴'} <b>${esc(s.p[s.t].n)}</b> — ستون را بزن`
  const rows = []
  if (!b) rows.push([Bt('⚔️ بازی می‌کنم', `c4:${s.no}:j`, 'success')], [Bt('🤖 ربات آسان', `c4:${s.no}:b1`), Bt('🤖 ربات سخت', `c4:${s.no}:b2`, 'danger')])
  else if (!w) rows.push([...Array(C4C).keys()].map(c => Bt(['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣'][c], `c4:${s.no}:${c}`, s.t ? 'primary' : 'danger')))
  else rows.push([Bt('🔁 دست بعد', `c4:${s.no}:r`, 'success')])
  return { text, rows }
}
async function c4Start(ctx, chat, th, u, rep) {
  const s = { k: 'c4', no: rid(6), chat, th, p: [{ id: u.id, n: nm(u) }, null], inv: rep ? { id: rep.id, n: nm(rep) } : null, b: '.'.repeat(C4R * C4C), t: 0, r: 1, w: {} }
  const v = c4View(s); await T(ctx).send(chat, v.text, v.rows, th)
  await save(ctx.env, 'c' + s.no, s)
  return true
}
async function c4Cb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), no = p[1], a = p[2], uid = c.from.id
  let msg = '', won = null
  const bot = s => { if (!c4Win(s.b) && s.p[s.t] && s.p[s.t].bot) { const m = s.t ? 'y' : 'r'; s.b = c4Drop(s.b, c4Best(s.b, m, s.p[s.t].bot), m); s.t = 1 - s.t } }
  const tally = s => { const w = c4Win(s.b); if (w && w !== 'd') { const pl = s.p[w === 'r' ? 0 : 1]; s.w[pl.id] = (s.w[pl.id] || 0) + 1; return pl } }
  const { s, r } = await mutate(env, 'c' + no, s => {
    if (a === 'j') { if (s.p[1]) { msg = 'این بازی حریف دارد.'; return false } if (uid === s.p[0].id) { msg = 'منتظر یک نفر دیگر باش، یا با ربات بازی کن.'; return false } if (s.inv && s.inv.id !== uid) { msg = `این بازی دعوت ${s.inv.n} است.`; return false } s.p[1] = { id: uid, n: nm(c.from) }; return 'ok' }
    if (a === 'b1' || a === 'b2') { if (s.p[1]) return false; if (uid !== s.p[0].id) { msg = 'فقط کسی که بازی را شروع کرد.'; return false } s.p[1] = { id: a === 'b1' ? -1 : -2, n: a === 'b1' ? '🤖 ربات آسان' : '🤖 ربات سخت', bot: a === 'b1' ? 1 : 2 }; return 'ok' }
    if (a === 'r') { if (!c4Win(s.b)) return false; if (!s.p.some(x => x.id === uid)) { msg = 'فقط بازیکن‌ها.'; return false } s.p.reverse(); s.b = '.'.repeat(C4R * C4C); s.t = 0; s.r++; bot(s); return 'ok' }
    const col = +a
    if (!s.p[1] || c4Win(s.b)) return false
    if (s.p[s.t].id !== uid) { msg = s.p.some(x => x.id === uid) ? 'نوبت تو نیست ⏳' : 'تو در این بازی نیستی؛ خودت یکی شروع کن: /c4'; return false }
    const nb = c4Drop(s.b, col, s.t ? 'y' : 'r')
    if (!nb) { msg = 'این ستون پر است.'; return false }
    s.b = nb; s.t = 1 - s.t
    won = tally(s); bot(s); won = won || tally(s)
    return 'move'
  })
  if (!s) return t.ans(c, r === 'busy' ? 'دوباره بزن' : 'این بازی تمام شده؛ یکی تازه: /c4')
  if (r === false) return t.ans(c, msg)
  await t.ans(c)
  const v = c4View(s)
  await t.edit(s.chat, c.message.message_id, v.text, v.rows)
  if (won && !won.bot) await addPts(env, s.chat, [[won.id, won.n, 1]], 'c4')
}

// ================= rock-paper-scissors, first to two =================
const RPS = ['✊ سنگ', '✋ کاغذ', '✌️ قیچی'], RW = 2
function rpsView(s) {
  const { a, b } = s
  let text = `✊✋✌️ <b>سنگ کاغذ قیچی</b> — هر کس زودتر ${fa(RW)} دست ببرد\n${esc(a.n)} <b>${fa(a.w)}</b>  ⚔️  <b>${fa(b ? b.w : 0)}</b> ${esc(b ? b.n : (s.inv ? s.inv.n : '…'))}\n`
  if (s.log.length) text += '\n' + s.log.slice(-3).map((l, i) => `دست ${fa(s.log.length - Math.min(3, s.log.length) + i + 1)}: ${l}`).join('\n') + '\n'
  const over = a.w >= RW || (b && b.w >= RW)
  if (over) { text += `\n${E('🏆')} <b>${esc(a.w >= RW ? a.n : b.n)}</b> برد!`; return { text, rows: [[Bt('🔁 دوباره', `rp:${s.no}:r`, 'success')]] } }
  text += '\n' + (a.c != null ? `✅ ${esc(a.n)} انتخاب کرد` : `⏳ ${esc(a.n)}`) + '\n' + (b ? (b.c != null ? `✅ ${esc(b.n)} انتخاب کرد` : `⏳ ${esc(b.n)}`) : (s.inv ? `⏳ منتظر ${esc(s.inv.n)}` : '⏳ اولین نفری که انتخاب کند حریف می‌شود')) + '\n\n🤫 انتخابت را کسی نمی‌بیند تا هر دو بزنید.'
  const rows = [RPS.map((x, i) => Bt(x, `rp:${s.no}:${i}`, 'primary'))]
  if (!b) rows.push([Bt('🤖 با ربات', `rp:${s.no}:b`)])
  return { text, rows }
}
async function rpsStart(ctx, chat, th, u, rep) {
  const s = { k: 'r', no: rid(6), chat, th, a: { id: u.id, n: nm(u), c: null, w: 0 }, b: null, inv: rep ? { id: rep.id, n: nm(rep) } : null, log: [] }
  const v = rpsView(s); await T(ctx).send(chat, v.text, v.rows, th)
  await save(ctx.env, 'r' + s.no, s)
  return true
}
async function rpsCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), no = p[1], a = p[2], uid = c.from.id
  let msg = '', champ = null
  const settle = s => {
    if (s.a.c == null || !s.b || s.b.c == null) return
    const w = (s.a.c - s.b.c + 3) % 3
    s.log.push(`${RPS[s.a.c]} / ${RPS[s.b.c]} → ${w === 0 ? '🤝 مساوی' : '🏅 ' + (w === 1 ? s.a.n : s.b.n)}`)
    if (w === 1) s.a.w++; else if (w === 2) s.b.w++
    s.a.c = null; s.b.c = s.b.bot ? Math.floor(Math.random() * 3) : null
    if (s.a.w >= RW) champ = s.a; else if (s.b.w >= RW) champ = s.b
  }
  const { s, r } = await mutate(env, 'r' + no, s => {
    const over = s.a.w >= RW || (s.b && s.b.w >= RW)
    if (a === 'r') { if (!over) return false; if (uid !== s.a.id && uid !== s.b.id) { msg = 'فقط بازیکن‌ها.'; return false } s.a.w = 0; s.b.w = 0; s.log = []; s.a.c = null; s.b.c = s.b.bot ? Math.floor(Math.random() * 3) : null; return 'ok' }
    if (over) return false
    if (a === 'b') { if (s.b) return false; if (uid !== s.a.id) { msg = 'فقط کسی که بازی را شروع کرد.'; return false } s.b = { id: 0, n: '🤖 ربات', bot: 1, c: Math.floor(Math.random() * 3), w: 0 }; settle(s); return 'ok' } // the starter may have picked already: play that hand now
    const v = +a
    if (uid === s.a.id) { if (s.a.c != null) { msg = 'انتخابت را کرده‌ای 🤫'; return false } s.a.c = v; settle(s); return 'pick' }
    if (s.b && s.b.id === uid) { if (s.b.c != null) { msg = 'انتخابت را کرده‌ای 🤫'; return false } s.b.c = v; settle(s); return 'pick' }
    if (s.b) { msg = 'این بازی دونفره پر است؛ خودت یکی شروع کن: /rps'; return false }
    if (s.inv && s.inv.id !== uid) { msg = `این بازی دعوت ${s.inv.n} است.`; return false }
    s.b = { id: uid, n: nm(c.from), c: v, w: 0 }; settle(s); return 'pick'
  })
  if (!s) return t.ans(c, r === 'busy' ? 'دوباره بزن' : 'این بازی تمام شده؛ یکی تازه: /rps')
  if (r === false) return t.ans(c, msg)
  await t.ans(c, r === 'pick' ? `🤫 ${RPS[+a]} ثبت شد` : '')
  const v = rpsView(s)
  await t.edit(s.chat, c.message.message_id, v.text, v.rows)
  if (champ && !champ.bot) await addPts(env, s.chat, [[champ.id, champ.n, 1]], 'rps')
}

// ================= word guess =================
const WORDS = {
  '🐾 حیوان': ['زرافه', 'پلنگ', 'خرگوش', 'سنجاب', 'کانگورو', 'دلفین', 'کرگدن', 'شترمرغ', 'طاووس', 'لاک‌پشت', 'عقاب', 'گورخر', 'کفتار', 'هشت‌پا', 'خفاش', 'جغد', 'گوزن', 'بوقلمون', 'پنگوئن', 'تمساح'],
  '🍎 خوراکی': ['قورمه‌سبزی', 'فسنجان', 'زرشک‌پلو', 'آش‌رشته', 'بستنی', 'شیرینی', 'انار', 'هندوانه', 'خربزه', 'آلبالو', 'پسته', 'زعفران', 'کشمش', 'باقلوا', 'کوفته', 'دیزی', 'شله‌زرد', 'سوهان', 'گز', 'ترشی'],
  '🌍 شهر و کشور': ['اصفهان', 'شیراز', 'تبریز', 'کرمانشاه', 'همدان', 'زاهدان', 'بندرعباس', 'ارومیه', 'یزد', 'قزوین', 'ژاپن', 'برزیل', 'آرژانتین', 'استرالیا', 'نروژ', 'مکزیک', 'ترکیه', 'ایتالیا', 'کانادا', 'اندونزی'],
  '💼 شغل': ['خلبان', 'آتش‌نشان', 'معلم', 'پزشک', 'نجار', 'آشپز', 'خیاط', 'برنامه‌نویس', 'عکاس', 'باغبان', 'نانوا', 'مهندس', 'پرستار', 'وکیل', 'قاضی', 'کشاورز', 'نقاش', 'خبرنگار', 'دندانپزشک', 'داروساز'],
  '🏠 وسیله': ['یخچال', 'تلویزیون', 'جاروبرقی', 'ساعت', 'عینک', 'چتر', 'قیچی', 'کلید', 'بخاری', 'پنکه', 'مداد', 'دوچرخه', 'هواپیما', 'موبایل', 'لپ‌تاپ', 'هدفون', 'آینه', 'چمدان', 'کتابخانه', 'اتو'],
}
const ALPHA = ['ا', 'ب', 'پ', 'ت', 'ث', 'ج', 'چ', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'ژ', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ک', 'گ', 'ل', 'م', 'ن', 'و', 'ه', 'ی']
const norm = ch => ch === 'آ' ? 'ا' : ch
function wdView(s) {
  const shown = [...s.w].map(ch => ch === '‌' || ch === ' ' || ch === '-' ? '  ' : s.g.includes(norm(ch)) ? ch : '◻️').join(' ')
  const lives = '❤️'.repeat(s.l) + '🖤'.repeat(Math.max(0, 7 - s.l))
  let text = `🔤 <b>حدس کلمه</b> — ${s.cat}\n\n<b>${shown}</b>\n\n${lives}\n`
  const done = [...s.w].every(ch => ch === '‌' || ch === ' ' || ch === '-' || s.g.includes(norm(ch)))
  const lb = Object.values(s.sc).sort((a, b) => b[1] - a[1]).slice(0, 5)
  if (done) text += `\n${E('🏆')} پیدا شد: <b>${esc(s.w)}</b>${s.last ? ` — حرف آخر را ${esc(s.last)} زد` : ''}`
  else if (s.l <= 0) text += `\n💀 جان‌ها تمام شد! کلمه: <b>${esc(s.w)}</b>`
  else text += `\nهر کس یک حرف بزند؛ حرف درست +۲، حرف آخر +۱۰`
  if (lb.length) text += '\n\n📊 ' + lb.map((x, i) => `${MED[i] || '▫️'} ${esc(x[0])} ${fa(x[1])}`).join('   ')
  const rows = []
  if (done || s.l <= 0) rows.push([Bt('🔁 کلمه‌ی بعد', `wd:${s.no}:n`, 'success'), Bt('⏹ پایان', `wd:${s.no}:x`, 'danger')])
  else for (let i = 0; i < ALPHA.length; i += 8) rows.push(ALPHA.slice(i, i + 8).map(ch => Bt(s.g.includes(ch) ? (s.w.includes(ch) || (ch === 'ا' && s.w.includes('آ')) ? '✅' : '✖️') : ch, `wd:${s.no}:${ch}`, s.g.includes(ch) ? undefined : 'primary')))
  return { text, rows, done, dead: s.l <= 0 }
}
function wdPick(s) { const cats = Object.keys(WORDS), cat = cats[Math.floor(Math.random() * cats.length)], l = WORDS[cat]; s.cat = cat; s.w = l[Math.floor(Math.random() * l.length)]; s.g = []; s.l = 7; s.last = '' }
async function wdStart(ctx, chat, th, u) {
  const { env } = ctx, cur = await load(env, 'w' + chat)
  if (cur) { await T(ctx).send(chat, '🔤 یک حدس کلمه در جریان است. (توقف: /stopgame)', null, th); return true }
  const s = { k: 'w', no: rid(4), chat, th, by: u.id, sc: {} }
  wdPick(s)
  const v = wdView(s), r = await T(ctx).send(chat, v.text, v.rows, th)
  s.mid = r && r.result ? r.result.message_id : 0
  await save(env, 'w' + chat, s)
  return true
}
async function wdCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), chat = c.message.chat.id, id = 'w' + chat, uid = c.from.id, no = p[1], a = p[2]
  let msg = '', gain = 0
  const { s, r } = await mutate(env, id, async s => {
    if (s.no !== no) { msg = 'این بازی تمام شده.'; return false }
    const v0 = wdView(s)
    if (a === 'x') { if (uid !== s.by && !(await adm(ctx, chat, uid))) { msg = 'فقط سازنده یا ادمین‌ها.'; return false } return 'end' }
    if (a === 'n') { if (!v0.done && !v0.dead) return false; wdPick(s); return 'new' }
    if (v0.done || v0.dead) return false
    if (!ALPHA.includes(a) || s.g.includes(a)) { msg = 'این حرف را زده‌اند.'; return false }
    s.g.push(a)
    const hit = [...s.w].filter(ch => norm(ch) === a).length
    const x = s.sc[uid] || [nm(c.from), 0]
    if (hit) { gain = 2 * hit; x[1] += gain; const v1 = wdView(s); if (v1.done) { x[1] += 10; gain += 10; s.last = nm(c.from) } } else s.l--
    s.sc[uid] = x
    return hit ? 'hit' : 'miss'
  })
  if (!s) return t.ans(c, r === 'busy' ? 'دوباره بزن' : 'این بازی تمام شده؛ یکی تازه: /word')
  if (r === false) return t.ans(c, msg)
  if (r === 'end') {
    await t.ans(c, '⏹'); await drop(env, id)
    await addPts(env, chat, Object.entries(s.sc).map(([u, x]) => [+u, x[0], x[1]]), 'word')
    const lb = Object.values(s.sc).sort((a, b) => b[1] - a[1])
    return t.edit(chat, c.message.message_id, `🔤 <b>حدس کلمه تمام شد</b>\n\n` + (lb.length ? lb.slice(0, 10).map((x, i) => `${MED[i] || '▫️'} ${esc(x[0])}: ${fa(x[1])}`).join('\n') : 'کسی امتیاز نگرفت.') + '\n\nدوباره: /word', [[Bt('🔁 بازی تازه', 'gm:word', 'success')]])
  }
  await t.ans(c, r === 'hit' ? `✅ +${fa(gain)}` : r === 'miss' ? '✖️ نبود! یک جان کم شد' : '')
  const v = wdView(s)
  await t.edit(chat, c.message.message_id, v.text, v.rows)
}

// ================= Hokm =================
// a card is suit*13 + rank (rank 0 is a 2, 12 an ace). Seats 0 and 2 are one team, 1 and 3 the other.
const SUIT = ['♠️', '♥️', '♦️', '♣️'], SUIT_FA = ['پیک', 'دل', 'خشت', 'گشنیز'], RANK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
const su = c => Math.floor(c / 13), rk = c => c % 13
const card = c => RANK[rk(c)] + SUIT[su(c)]
const team = seat => seat % 2
const TEAM = ['🔵', '🔴']
const legal = (hand, trick) => { if (!trick.length) return hand; const l = hand.filter(c => su(c) === su(trick[0][1])); return l.length ? l : hand }
function trickWin(trick, trump) {
  let w = trick[0]
  for (const x of trick.slice(1)) { const a = x[1], b = w[1]; if ((su(a) === trump && su(b) !== trump) || (su(a) === su(b) && rk(a) > rk(b))) w = x }
  return w[0]
}
const sortHand = (h, trump) => h.slice().sort((a, b) => ((su(a) === trump ? -1 : su(a)) - (su(b) === trump ? -1 : su(b))) || rk(b) - rk(a))
function botTrump(five) {
  let best = 0, bv = -1
  for (let s = 0; s < 4; s++) { const v = five.filter(c => su(c) === s).reduce((t, c) => t + rk(c) + 6, 0); if (v > bv) { bv = v; best = s } }
  return best
}
function botCard(s, seat) {
  const hand = s.hands[seat], L = legal(hand, s.trick), tr = s.trump
  const low = l => l.slice().sort((a, b) => ((su(a) === tr ? 100 : 0) + rk(a)) - ((su(b) === tr ? 100 : 0) + rk(b)))[0]
  const top = c => { for (let r = rk(c) + 1; r < 13; r++) { const x = su(c) * 13 + r; if (!s.played.includes(x) && !hand.includes(x)) return false } return true }
  if (!s.trick.length) {
    const tops = L.filter(c => su(c) !== tr && top(c))
    if (tops.length) return tops[0]
    const non = L.filter(c => su(c) !== tr)
    if (non.length) { const cnt = x => non.filter(c => su(c) === su(x)).length; return non.slice().sort((a, b) => cnt(b) - cnt(a) || rk(a) - rk(b))[0] }
    const tt = L.filter(top); return tt.length ? tt[0] : low(L)
  }
  const cur = trickWin(s.trick, tr), mate = (seat + 2) % 4
  if (cur === mate && (s.trick.length === 3 || top(s.trick.find(x => x[0] === mate)[1]))) return low(L)
  const wins = L.filter(c => trickWin([...s.trick, [seat, c]], tr) === seat)
  if (wins.length) {
    if (s.trick.length === 3) return low(wins)
    const tw = wins.filter(c => su(c) !== tr && top(c)); return tw.length ? tw[0] : low(wins)
  }
  return low(L)
}
const hn = (s, i) => { const x = s.seats[i]; return x ? esc(x.n) : '…' }
function hkStatus(s, me) {
  const tn = k => `${hn(s, k)} و ${hn(s, k + 2)}`
  let t = `${E('🃏')} <b>حکم</b> — بازی تا ${fa(s.tgt)} امتیاز\n`
  if (s.ph === 'lobby') {
    return t + `${E('⏱')} زمان هر نوبت: ${s.tm ? fa(s.tm) + ' ثانیه' : 'بدون محدودیت'}\n\n` + [0, 1, 2, 3].map(i => `${TEAM[i % 2]} ${fa(i + 1)}. ${s.seats[i] ? esc(s.seats[i].n) : '—'}`).join('\n') +
      `\n\n${TEAM[0]} نفر ۱ و ۳ یک تیم، ${TEAM[1]} نفر ۲ و ۴ تیم دیگر.\nبرای نشستن «✋ می‌آم» را بزن. کارت‌ها در پی‌وی ربات می‌آید؛ اگر تا حالا ربات را استارت نکرده‌ای اول «🤖 استارت ربات».\nجای خالی را می‌شود با ربات پر کرد. تنظیمات با ${esc(s.byn)}.`
  }
  t += `${E('👑')} حاکم: <b>${hn(s, s.hak)}</b>   حکم: ${s.trump >= 0 ? `<b>${SUIT[s.trump]} ${SUIT_FA[s.trump]}</b>` : '(در حال انتخاب…)'}\n`
  t += `${TEAM[0]} ${tn(0)}: <b>${fa(s.sc[0])}</b> امتیاز │ این دست ${fa(s.tk[0])} از ۷\n${TEAM[1]} ${tn(1)}: <b>${fa(s.sc[1])}</b> امتیاز │ این دست ${fa(s.tk[1])} از ۷\n`
  if (s.last) t += `\n↩️ دست قبل: ${s.last.c.map(([p, c]) => `${hn(s, p)} ${card(c)}`).join('، ')} → <b>${hn(s, s.last.w)}</b>\n`
  if (s.note) t += `\n${s.note}\n`
  if (s.ph === 'end') return t
  t += `\n🎴 روی میز: ${s.trick.length ? s.trick.map(([p, c]) => `${hn(s, p)} <b>${card(c)}</b>`).join('، ') : '—'}\n`
  t += s.ph === 'trump' ? `⏳ ${hn(s, s.hak)} دارد حکم را انتخاب می‌کند` : (me === s.turn ? `👉 <b>نوبت توست!</b>` : `⏳ نوبت: <b>${hn(s, s.turn)}</b>`) + (s.tm && s.ph === 'play' ? ` (${fa(s.tm)} ثانیه)` : '')
  return t
}
function hkGroupRows(s) {
  const p = `hk:${s.chat}:${s.no}:`
  if (s.ph === 'lobby') return [[Bt('✋ می‌آم', p + 'j', 'success'), Bt('🚪 نمی‌آم', p + 'l')], [Bt('🤖 جای خالی را ربات پر کند', p + 'f', 'primary')],
    [3, 5, 7].map(n => Bt(`🎯 تا ${fa(n)}`, p + 'g' + n, s.tgt === n ? 'success' : undefined)), [0, 30, 60, 90].map(n => Bt(n ? `⏱ ${fa(n)}ث` : '⏱ آزاد', p + 'm' + n, s.tm === n ? 'success' : undefined)),
    [Ub('🤖 استارت ربات', BOT + '?start=hk'), Bt('⏹ لغو', p + 'x', 'danger')]]
  if (s.ph === 'end') return [[Bt('🔁 بازی تازه', 'gm:hokm', 'success')]]
  return [[Ub('🃏 کارت‌هام (پی‌وی ربات)', BOT)], [Bt('⏰ جای نفر معطل بازی کن', p + 'a'), Bt('⏹ پایان', p + 'x', 'danger')]]
}
const cardStyle = (c, s) => su(c) === s.trump ? 'success' : (su(c) === 1 || su(c) === 2) ? 'danger' : 'primary'
function hkDm(s, i) {
  const p = `hk:${s.chat}:${s.no}:`, mine = s.hands[i]
  let text = hkStatus(s, i) + `\n\n👥 یار تو: <b>${hn(s, (i + 2) % 4)}</b>`
  const rows = []
  if (s.ph === 'trump' && s.hak === i) {
    text += `\n\n${E('👑')} <b>تو حاکمی!</b> این ۵ کارت اول توست؛ حکم را انتخاب کن:\n` + sortHand(mine.slice(0, 5), -1).map(card).join('  ')
    rows.push(SUIT.map((x, k) => Bt(x + ' ' + SUIT_FA[k], p + 't' + k, k === 1 || k === 2 ? 'danger' : 'primary')))
    return { text, rows }
  }
  if (s.ph === 'trump') return { text: text + '\n\nکارت‌هایت بعد از انتخاب حکم می‌آید.', rows }
  if (s.ph === 'end' || !mine.length) return { text, rows }
  const my = s.turn === i, L = my ? legal(mine, s.trick) : []
  text += my ? '\n\n👉 <b>یک کارت بزن:</b>' : '\n\n🎴 کارت‌های تو:'
  const h = sortHand(mine, s.trump)
  for (const k of [s.trump, 0, 1, 2, 3].filter((x, j, all) => x >= 0 && all.indexOf(x) === j)) {
    const l = h.filter(c => su(c) === k)
    for (let j = 0; j < l.length; j += 7) rows.push(l.slice(j, j + 7).map(c => Bt(card(c), p + 'p' + c, my && !L.includes(c) ? undefined : cardStyle(c, s))))
  }
  return { text, rows }
}
async function hkStart(ctx, chat, th, u) {
  const { env } = ctx, t = T(ctx)
  const cur = await load(env, 'h' + chat)
  if (cur && cur.ph !== 'end') { await t.send(chat, `${E('🃏')} یک بازی حکم همین الان در این گروه هست. (توقف: /stopgame)`, null, th); return true }
  const s = { k: 'h', no: rid(4), chat, th, by: u.id, byn: nm(u), tgt: 7, tm: 60, ph: 'lobby', seats: [null, null, null, null], sc: [0, 0], tk: [0, 0], hands: [[], [], [], []], trick: [], played: [], trump: -1, hak: 0, turn: 0, at: now(), mv: 0 }
  const r = await t.send(chat, hkStatus(s), hkGroupRows(s), th)
  s.mid = r && r.result ? r.result.message_id : 0
  await save(env, 'h' + chat, s)
  return true
}
function hkDeal(s) {
  const deck = shuffle([...Array(52).keys()])
  s.hands = [0, 1, 2, 3].map(() => [])
  s.hands[s.hak] = deck.slice(0, 13)
  let k = 13
  for (let i = 0; i < 4; i++) if (i !== s.hak) { s.hands[i] = deck.slice(k, k + 13); k += 13 }
  s.trick = []; s.played = []; s.tk = [0, 0]; s.trump = -1; s.ph = 'trump'; s.turn = s.hak; s.at = now(); s.dmNew = true; s.mv++
  if (s.seats[s.hak].bot) { s.trump = botTrump(s.hands[s.hak].slice(0, 5)); s.ph = 'play' }
}
function hkPlay(s, seat, c) {
  s.hands[seat] = s.hands[seat].filter(x => x !== c)
  s.trick.push([seat, c]); s.played.push(c); s.at = now(); s.note = ''; s.mv++
  if (s.trick.length < 4) { s.turn = (seat + 1) % 4; return }
  const w = trickWin(s.trick, s.trump)
  s.tk[team(w)]++; s.last = { c: s.trick, w }; s.trick = []; s.turn = w
  if (s.tk[team(w)] < 7) return
  const wt = team(w), lt = 1 - wt, ht = team(s.hak)
  const pts = s.tk[lt] === 0 ? (ht === lt ? 3 : 2) : 1
  s.sc[wt] += pts
  s.note = `${E('🏆')} این دست را ${TEAM[wt]} ${hn(s, wt)} و ${hn(s, wt + 2)} بردند (${fa(s.tk[wt])} به ${fa(s.tk[lt])})` + (pts === 3 ? ` — <b>کُتِ حاکم!</b> ۳ امتیاز ${E('🔥')}` : pts === 2 ? ` — <b>کُت!</b> ۲ امتیاز ${E('🔥')}` : '')
  if (s.sc[wt] >= s.tgt) { s.ph = 'end'; s.winner = wt; s.note += `\n\n${E('🏆')} <b>بازی تمام شد!</b> ${hn(s, wt)} و ${hn(s, wt + 2)} بردند (${fa(s.sc[wt])} به ${fa(s.sc[lt])}).`; return }
  if (ht !== wt) s.hak = (s.hak + 1) % 4
  const note = s.note; hkDeal(s); s.note = note
}
function hkBots(s) { let n = 0; while (s.ph === 'play' && s.seats[s.turn].bot && n++ < 60) hkPlay(s, s.turn, botCard(s, s.turn)) }
// the turn timer: when a human has to play, a tick at the deadline plays for them if nothing moved
function hkArm(ctx, s) {
  if (!s.tm || s.ph === 'end' || s.ph === 'lobby') return
  const who = s.ph === 'trump' ? s.hak : s.turn
  if (s.seats[who] && !s.seats[who].bot) later(ctx, { g: 'h', chat: s.chat, no: s.no, mv: s.mv }, now() + s.tm * 1000)
}
async function hkTick(ctx, job) {
  const { s, r } = await mutate(ctx.env, 'h' + job.chat, s => {
    if (s.no !== job.no || s.mv !== job.mv || s.ph === 'end' || s.ph === 'lobby') return false
    hkAuto(s); return 'move'
  })
  if (s && r === 'move') { await hkRender(ctx, s); hkArm(ctx, s) }
}
function hkAuto(s) {
  if (s.ph === 'trump') { s.trump = botTrump(s.hands[s.hak].slice(0, 5)); s.ph = 'play'; s.mv++; s.at = now(); s.note = `${E('⏱')} وقت ${hn(s, s.hak)} تمام شد؛ ربات حکم را <b>${SUIT[s.trump]} ${SUIT_FA[s.trump]}</b> کرد.` }
  else { const who = s.turn; hkPlay(s, who, botCard(s, who)); if (s.ph !== 'end') s.note = s.note || `${E('⏱')} وقت ${hn(s, who)} تمام شد؛ ربات جایش بازی کرد.` }
  hkBots(s)
}
async function hkRender(ctx, s) {
  const t = T(ctx), { env } = ctx
  const fresh = s.dmNew; s.dmNew = false
  let changed = false
  await Promise.all([s.mid ? t.edit(s.chat, s.mid, hkStatus(s), hkGroupRows(s)) : null].concat(s.seats.map(async (x, i) => {
    if (!x || x.bot) return
    const v = hkDm(s, i)
    if (fresh || !x.dm) {
      if (x.dm) await t.edit(x.id, x.dm, '🃏 این دست تمام شد؛ کارت‌های دست تازه در پیام بعدی 👇')
      const r = await t.send(x.id, v.text, v.rows)
      if (r && r.result) { x.dm = r.result.message_id; changed = true }
    } else await t.edit(x.id, x.dm, v.text, v.rows)
  })))
  if (changed || fresh) await save(env, 'h' + s.chat, s)
  if (s.ph === 'end') {
    if (s.winner >= 0) await addPts(env, s.chat, [s.winner, s.winner + 2].map(i => s.seats[i]).filter(x => !x.bot).map(x => [x.id, x.n, 1]), 'hokm')
    await drop(env, 'h' + s.chat)
  }
}
async function hkCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), uid = c.from.id
  const chat = +p[1], no = p[2], a = p[3] || '', id = 'h' + chat
  let msg = '', alert = false
  if (a === 'j') {
    const pre = await load(env, id)
    if (pre && pre.no === no && pre.ph === 'lobby' && !pre.seats.some(x => x && x.id === uid)) {
      const r = await (ctx.tg || call)(env, 'sendMessage', { chat_id: uid, text: `🃏 در بازی حکم «${String(c.message.chat.title || 'گروه').slice(0, 40)}» نشستی. وقتی بازی شروع شد کارت‌هایت همین‌جا می‌آید.` })
      if (!r || !r.ok) return t.ans(c, 'اول یک بار ربات را استارت کن (دکمه‌ی «🤖 استارت ربات» زیر پیام)، بعد دوباره «✋ می‌آم» را بزن.', true)
    }
  }
  const { s, r } = await mutate(env, id, async s => {
    if (s.no !== no) { msg = 'این بازی تمام شده.'; return false }
    const me = s.seats.findIndex(x => x && x.id === uid)
    if (a === 'x') {
      if (me < 0 && s.by !== uid && !(await adm(ctx, chat, uid))) { msg = 'فقط بازیکن‌ها یا ادمین‌ها.'; alert = true; return false }
      s.ph = 'end'; s.winner = -1; s.note = `⏹ بازی را ${esc(nm(c.from))} تمام کرد.`; return 'stop'
    }
    if (s.ph === 'lobby') {
      if (a[0] === 'g' || a[0] === 'm') {
        if (uid !== s.by && !(await adm(ctx, chat, uid))) { msg = `تنظیمات با ${s.byn} است.`; return false }
        const n = +a.slice(1)
        if (a[0] === 'g' && [3, 5, 7].includes(n)) s.tgt = n; else if (a[0] === 'm' && [0, 30, 60, 90].includes(n)) s.tm = n
        return 'lobby'
      }
      if (a === 'j') { if (me >= 0) { msg = 'نشسته‌ای 🙂'; return false } const f = s.seats.indexOf(null); if (f < 0) { msg = 'جا پر است.'; return false } s.seats[f] = { id: uid, n: nm(c.from) } }
      else if (a === 'l') { if (me < 0) { msg = 'ننشسته‌ای.'; return false } s.seats[me] = null }
      else if (a === 'f') { if (me < 0) { msg = 'اول خودت بنشین («✋ می‌آم»).'; alert = true; return false } let k = 1; s.seats = s.seats.map(x => x || { id: -(k), n: '🤖 ربات ' + fa(k++), bot: 1 }) }
      else return false
      if (s.seats.every(Boolean)) { s.hak = Math.floor(Math.random() * 4); s.note = `${E('👑')} قرعه: حاکم <b>${hn(s, s.hak)}</b> شد.`; const n0 = s.note; hkDeal(s); s.note = n0; hkBots(s); return 'begin' }
      return 'lobby'
    }
    if (s.ph === 'end') { msg = 'بازی تمام شده.'; return false }
    if (a === 'a') {
      if (me < 0) { msg = 'فقط بازیکن‌ها.'; return false }
      const wait = 45000 - (now() - s.at)
      if (wait > 0) { msg = `⏳ ${fa(Math.ceil(wait / 1000))} ثانیه‌ی دیگر.`; return false }
      hkAuto(s); return 'move'
    }
    if (a[0] === 't') {
      if (s.ph !== 'trump' || me !== s.hak) { msg = 'الان وقت انتخاب حکم نیست.'; return false }
      s.trump = +a.slice(1); s.ph = 'play'; s.at = now(); s.mv++; s.note = `${E('👑')} حکم: <b>${SUIT[s.trump]} ${SUIT_FA[s.trump]}</b>`; hkBots(s); return 'move'
    }
    if (a[0] === 'p') {
      const cd = +a.slice(1)
      if (me < 0) { msg = 'تو در این بازی نیستی.'; return false }
      if (c.message.message_id !== s.seats[me].dm) { msg = 'این پیام قدیمی است؛ آخرین پیام را ببین.'; return false }
      if (s.ph !== 'play') { msg = 'هنوز حکم انتخاب نشده.'; return false }
      if (s.turn !== me) { msg = `نوبت ${s.seats[s.turn].n} است ⏳`; return false }
      if (!s.hands[me].includes(cd)) { msg = 'این کارت دستت نیست.'; return false }
      if (!legal(s.hands[me], s.trick).includes(cd)) { msg = `باید ${SUIT_FA[su(s.trick[0][1])]} ${SUIT[su(s.trick[0][1])]} بزنی`; alert = true; return false }
      hkPlay(s, me, cd); hkBots(s); return 'move'
    }
    return false
  })
  if (!s) return t.ans(c, r === 'busy' ? 'دوباره بزن' : 'این بازی تمام شده؛ یکی تازه: /hokm')
  if (r === false) return t.ans(c, msg, alert)
  await t.ans(c, r === 'move' ? '✅' : '')
  if (r === 'stop') { await t.edit(chat, s.mid, hkStatus(s), [[Bt('🔁 بازی تازه', 'gm:hokm', 'success')]]); for (const x of s.seats) if (x && !x.bot && x.dm) await t.edit(x.id, x.dm, '⏹ بازی حکم تمام شد.'); await drop(env, id); return }
  if (r === 'lobby') return t.edit(chat, s.mid, hkStatus(s), hkGroupRows(s))
  await hkRender(ctx, s)
  hkArm(ctx, s)
}
