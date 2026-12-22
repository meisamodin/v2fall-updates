// games in groups: a quiz (first right answer scores), XO (two people, or against the bot), rock-paper-scissors and
// Hokm for four (empty seats can be bots; each player's cards come in a private chat with the bot, so nobody sees
// another hand). State lives in D1 (table games) with a version number, so two taps at once cannot both count.
import { QB } from './quizbank.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Date.now()
const rid = n => Math.random().toString(36).slice(2, 2 + n)
const nm = u => String((u && (u.first_name || u.username)) || 'کاربر').slice(0, 20)
const B = (text, data) => ({ text, callback_data: data })
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const LIFE = 6 * 3600e3
const BOT_LINK = 'https://t.me/v2fallbot?start=hk'

// ---- storage ----
let GT = false
async function store(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!GT) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, v INTEGER, t INTEGER, s TEXT)'),
      d.prepare('CREATE TABLE IF NOT EXISTS game_pts (chat INTEGER, uid INTEGER, g TEXT, n TEXT, p INTEGER, PRIMARY KEY (chat, uid, g))')])
    GT = true
  }
  return d
}
async function load(env, id) {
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
// a new game (no _v) replaces whatever was there; an old one is written only if nobody wrote it in between
async function save(env, id, s) {
  const { _v, ...rest } = s, body = JSON.stringify(rest)
  const d = await store(env)
  if (!d) { await env.CODES.put('game:' + id, body, { expirationTtl: 21600 }); s._v = 0; return true }
  if (_v == null) { await d.prepare('INSERT OR REPLACE INTO games (id, v, t, s) VALUES (?, 1, ?, ?)').bind(id, now(), body).run(); s._v = 1; return true }
  const r = await d.prepare('UPDATE games SET s = ?, v = v + 1, t = ? WHERE id = ? AND v = ?').bind(body, now(), id, _v).run()
  if (r && r.meta && r.meta.changes) { s._v = _v + 1; return true }
  return false
}
async function drop(env, id) { const d = await store(env); if (d) await d.prepare('DELETE FROM games WHERE id = ?').bind(id).run(); else await env.CODES.delete('game:' + id) }
// read, change, write; tried again from a fresh read if someone else wrote in between. fn returns false to change nothing
async function mutate(env, id, fn) {
  for (let i = 0; i < 4; i++) {
    const s = await load(env, id)
    if (!s) return { s: null, r: null }
    const r = await fn(s)
    if (r === false) return { s, r: false }
    if (await save(env, id, s)) return { s, r }
  }
  return { s: null, r: 'busy' }
}
async function addPts(env, chat, list, g) {
  const d = await store(env), l = list.filter(x => x[0] > 0 && x[2] > 0)
  if (!d || !l.length) return
  await d.batch(l.map(([uid, n, p]) => d.prepare('INSERT INTO game_pts (chat, uid, g, n, p) VALUES (?, ?, ?, ?, ?) ON CONFLICT (chat, uid, g) DO UPDATE SET p = p + excluded.p, n = excluded.n').bind(chat, uid, g, n, p)))
}

// ---- Telegram ----
function T(ctx) {
  const { env, tg } = ctx
  return {
    send: (chat, text, rows, th) => tg(env, 'sendMessage', Object.assign({ chat_id: chat, text, link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, th ? { message_thread_id: th } : {})),
    edit: (chat, mid, text, rows) => tg(env, 'editMessageText', { chat_id: chat, message_id: mid, text, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: rows || [] } }),
    ans: (c, text, alert) => tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: text || '', show_alert: !!alert }),
  }
}

export const GAME_CMDS = ['games', 'game', 'quiz', 'xo', 'rps', 'hokm', 'top', 'stopgame']
export const GAME_WORD = /^(بازی|بازی ?ها|game|games)$/i

const MENU_TEXT = '🎮 بازی‌های گروه\n\n❓ کویز: ۱۰ سؤال؛ هر کس زودتر درست بزند امتیاز می‌گیرد\n❌⭕ دوز: دونفره یا با ربات\n✊ سنگ کاغذ قیچی: دونفره یا با ربات\n🃏 حکم: چهارنفره؛ جای خالی را ربات پر می‌کند و کارت‌ها در پی‌وی ربات می‌آید\n🏆 جدول امتیاز گروه: /top'
const MENU_ROWS = [[B('❓ کویز', 'gm:quiz'), B('❌⭕ دوز', 'gm:xo')], [B('✊ سنگ کاغذ قیچی', 'gm:rps'), B('🃏 حکم', 'gm:hokm')], [B('🏆 جدول امتیاز', 'gm:top')]]

// a command in a group: m is the message, arg the text after the command
export async function gameCmd(ctx, m, cmd, arg) {
  const t = T(ctx), chat = m.chat.id, th = m.is_topic_message ? m.message_thread_id : 0, u = m.from || {}
  if (cmd === 'games' || cmd === 'game') { await t.send(chat, MENU_TEXT, MENU_ROWS, th); return true }
  if (cmd === 'top') { await t.send(chat, await topText(ctx.env, chat), null, th); return true }
  if (cmd === 'quiz') return quizStart(ctx, chat, th, u, parseInt(String(arg).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10))
  const rep = m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot && m.reply_to_message.from.id !== u.id ? m.reply_to_message.from : null
  if (cmd === 'xo') return xoStart(ctx, chat, th, u, rep)
  if (cmd === 'rps') return rpsStart(ctx, chat, th, u, rep)
  if (cmd === 'hokm') return hkStart(ctx, chat, th, u, /۳|3|کوتاه|short/.test(String(arg)) ? 3 : 7)
  if (cmd === 'stopgame') {
    const [q, h] = await Promise.all([load(ctx.env, 'q' + chat), load(ctx.env, 'h' + chat)])
    const adm = await ctx.isAdmin(ctx.env, chat, u.id)
    let n = 0
    if (q && (adm || q.by === u.id)) { await drop(ctx.env, 'q' + chat); n++ }
    if (h && (adm || h.seats.some(x => x.id === u.id))) { await drop(ctx.env, 'h' + chat); if (h.mid) await t.edit(chat, h.mid, '🃏 بازی حکم تمام شد (متوقف شد).'); n++ }
    await t.send(chat, n ? '⏹ بازی متوقف شد.' : 'بازیِ فعالی که بتوانی متوقفش کنی نیست. (کویز: سازنده یا ادمین؛ حکم: بازیکن‌ها یا ادمین)', null, th)
    return true
  }
  return false
}

// a button; true when it was one of ours
export async function gameCb(ctx, c) {
  const d = c.data || ''
  if (!/^(gm|qz|xo|rp|hk):/.test(d)) return false
  const t = T(ctx)
  try {
    if (d.startsWith('gm:')) {
      const m = c.message, k = d.slice(3), th = m.is_topic_message ? m.message_thread_id : 0
      await t.ans(c)
      if (k === 'top') await t.send(m.chat.id, await topText(ctx.env, m.chat.id), null, th)
      else if (k === 'quiz') await quizStart(ctx, m.chat.id, th, c.from, 10)
      else if (k === 'xo') await xoStart(ctx, m.chat.id, th, c.from, null)
      else if (k === 'rps') await rpsStart(ctx, m.chat.id, th, c.from, null)
      else if (k === 'hokm') await hkStart(ctx, m.chat.id, th, c.from, 7)
    } else if (d.startsWith('qz:')) await quizCb(ctx, c, d.split(':'))
    else if (d.startsWith('xo:')) await xoCb(ctx, c, d.split(':'))
    else if (d.startsWith('rp:')) await rpsCb(ctx, c, d.split(':'))
    else await hkCb(ctx, c, d.split(':'))
  } catch (e) { await t.ans(c, '⚠️ یه لحظه دیگه دوباره بزن') }
  return true
}

async function topText(env, chat) {
  const d = await store(env)
  if (!d) return '🏆 هنوز امتیازی ثبت نشده.'
  const r = await d.prepare('SELECT uid, g, n, p FROM game_pts WHERE chat = ? ORDER BY p DESC').bind(chat).all()
  const rows = (r && r.results) || []
  if (!rows.length) return '🏆 هنوز امتیازی ثبت نشده. یک بازی شروع کنید: /games'
  const G = { quiz: '❓ کویز', xo: '❌⭕ دوز', rps: '✊ سنگ کاغذ قیچی', hokm: '🃏 حکم (بُرد)' }, M = ['🥇', '🥈', '🥉']
  return '🏆 جدول امتیاز این گروه\n' + Object.keys(G).map(g => { const l = rows.filter(x => x.g === g).slice(0, 5); return l.length ? '\n' + G[g] + '\n' + l.map((x, i) => `${M[i] || '▫️'} ${x.n}: ${fa(x.p)}`).join('\n') : '' }).join('')
}

// ================= quiz =================
async function quizStart(ctx, chat, th, u, n) {
  const { env } = ctx, t = T(ctx)
  const cur = await load(env, 'q' + chat)
  if (cur) { await t.send(chat, '❓ یک کویز همین الان در جریان است؛ جواب بدهید! (توقف: /stopgame)', null, th); return true }
  n = n >= 3 && n <= 20 ? n : 10
  let used = []
  try { used = JSON.parse(await env.CODES.get('qzu:' + chat) || '[]') } catch (e) {}
  let pool = shuffle(QB.map((_, i) => i).filter(i => !used.includes(i)))
  if (pool.length < n) { used = []; pool = shuffle(QB.map((_, i) => i)) }
  const qs = pool.slice(0, n)
  await env.CODES.put('qzu:' + chat, JSON.stringify(used.concat(qs).slice(-Math.floor(QB.length * 0.8))))
  const s = { k: 'q', no: rid(4), chat, th, by: u.id, n, i: 0, qs, sc: {}, wr: [], done: false, c: 0, at: 0, mid: 0 }
  await t.send(chat, `❓ کویز شروع شد! ${fa(n)} سؤال. هر کس زودتر جواب درست را بزند یک امتیاز می‌گیرد؛ هر نفر برای هر سؤال یک بار می‌تواند جواب بدهد.`, null, th)
  await quizAsk(ctx, s)
  await save(env, 'q' + chat, s)
  return true
}
async function quizAsk(ctx, s) {
  const q = QB[s.qs[s.i]], order = shuffle([1, 2, 3, 4])
  s.c = order.indexOf(1); s.wr = []; s.done = false; s.at = now()
  const opts = order.map((o, j) => B(q[o], `qz:${s.no}:${s.i}:${j}`))
  const long = order.some(o => q[o].length > 16)
  const rows = long ? opts.map(o => [o]) : [[opts[0], opts[1]], [opts[2], opts[3]]]
  rows.push([B('⏭ رد شو', `qz:${s.no}:${s.i}:s`), B('⏹ پایان', `qz:${s.no}:x`)])
  const r = await T(ctx).send(s.chat, `❓ سؤال ${fa(s.i + 1)} از ${fa(s.n)}\n\n${q[0]}`, rows, s.th)
  s.mid = r && r.result ? r.result.message_id : 0
}
async function quizCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), chat = c.message.chat.id, id = 'q' + chat, uid = c.from.id
  const [, no, iq, a] = p
  if (iq === 'x') {
    const s = await load(env, id)
    if (!s || s.no !== no) return t.ans(c, 'این کویز تمام شده.')
    if (s.by !== uid && !(await ctx.isAdmin(env, chat, uid))) return t.ans(c, 'فقط کسی که کویز را شروع کرد یا ادمین‌ها.', true)
    await t.ans(c, '⏹')
    return quizEnd(ctx, s)
  }
  const { s, r } = await mutate(env, id, s => {
    if (s.no !== no) return false
    if (+iq !== s.i || s.done) return false
    if (a === 's') { if (now() - s.at < 20000) return false; s.done = true; return 'skip' }
    if (s.wr.includes(uid)) return false
    if (+a === s.c) { s.done = true; const x = s.sc[uid] || [nm(c.from), 0]; s.sc[uid] = [nm(c.from), x[1] + 1]; return 'win' }
    s.wr.push(uid); return 'wrong'
  })
  if (!s) return t.ans(c, r === 'busy' ? 'شلوغ شد؛ دوباره بزن' : 'این کویز تمام شده.')
  if (r === false) {
    if (s.no !== no || +iq !== s.i || s.done) return t.ans(c, 'این سؤال بسته شده.')
    if (a === 's') return t.ans(c, `⏳ ${fa(Math.ceil((20000 - (now() - s.at)) / 1000))} ثانیه‌ی دیگر می‌شود رد کرد.`)
    return t.ans(c, 'یک بار جواب دادی 😅')
  }
  if (r === 'wrong') return t.ans(c, '❌ نه! برای این سؤال دیگر نمی‌توانی جواب بدهی.')
  const q = QB[s.qs[s.i]]
  await t.ans(c, r === 'win' ? '✅ آفرین!' : '⏭')
  await t.edit(chat, s.mid, `❓ سؤال ${fa(s.i + 1)} از ${fa(s.n)}\n\n${q[0]}\n\n` + (r === 'win' ? `✅ ${nm(c.from)} درست گفت: ${q[1]}` : `⏭ رد شد. جواب: ${q[1]}`))
  if (s.i + 1 >= s.n) return quizEnd(ctx, s)
  s.i++
  await quizAsk(ctx, s)
  await save(env, id, s)
}
async function quizEnd(ctx, s) {
  const { env } = ctx, l = Object.entries(s.sc).sort((a, b) => b[1][1] - a[1][1]), M = ['🥇', '🥈', '🥉']
  await drop(env, 'q' + s.chat)
  await addPts(env, s.chat, l.map(([uid, [n, p]]) => [+uid, n, p]), 'quiz')
  await T(ctx).send(s.chat, '🏁 کویز تمام شد!\n\n' + (l.length ? l.slice(0, 10).map(([, [n, p]], i) => `${M[i] || '▫️'} ${n}: ${fa(p)}`).join('\n') : 'کسی امتیاز نگرفت 😅') + '\n\nدوباره: /quiz · جدول کل گروه: /top', null, s.th)
}

// ================= XO =================
const XL = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
const xoWin = b => { for (const [a, c, d] of XL) if (b[a] !== '.' && b[a] === b[c] && b[a] === b[d]) return b[a]; return b.includes('.') ? '' : 'd' }
function xoBest(b, me) { // minimax; me is 'x' or 'o'
  const op = me === 'x' ? 'o' : 'x'
  const sc = (b, turn, depth) => { const w = xoWin(b); if (w === me) return 10 - depth; if (w === op) return depth - 10; if (w === 'd') return 0
    let best = turn === me ? -99 : 99
    for (let i = 0; i < 9; i++) if (b[i] === '.') { const v = sc(b.slice(0, i) + turn + b.slice(i + 1), turn === 'x' ? 'o' : 'x', depth + 1); best = turn === me ? Math.max(best, v) : Math.min(best, v) }
    return best }
  const free = [...b].map((v, i) => v === '.' ? i : -1).filter(i => i >= 0)
  if (Math.random() < 0.15) return free[Math.floor(Math.random() * free.length)] // now and then a human mistake
  let bi = free[0], bv = -99
  for (const i of shuffle(free.slice())) { const v = sc(b.slice(0, i) + me + b.slice(i + 1), op, 1); if (v > bv) { bv = v; bi = i } }
  return bi
}
const xoMark = { x: '❌', o: '⭕', '.': '▫️' }
function xoView(s) {
  const [a, b] = s.p, w = xoWin(s.b)
  let text = `❌⭕ دوز\n❌ ${a.n}  در برابر  ⭕ ${b ? b.n : '…'}\n\n`
  if (!b) text += s.inv ? `${s.inv.n} دعوت شده؛ «بازی می‌کنم» را بزن.` : 'منتظر حریف…'
  else if (w === 'd') text += '🤝 مساوی!'
  else if (w) text += `🏆 ${s.p[w === 'x' ? 0 : 1].n} برد!`
  else text += `نوبت: ${s.t ? '⭕' : '❌'} ${s.p[s.t].n}`
  const rows = []
  if (!b) rows.push([B('⚔️ بازی می‌کنم', `xo:${s.no}:j`), B('🤖 با ربات', `xo:${s.no}:b`)])
  else {
    for (let r = 0; r < 3; r++) rows.push([0, 1, 2].map(k => B(xoMark[s.b[r * 3 + k]], `xo:${s.no}:${r * 3 + k}`)))
    if (w) rows.push([B('🔁 دوباره', `xo:${s.no}:r`)])
  }
  return { text, rows }
}
async function xoStart(ctx, chat, th, u, rep) {
  const s = { k: 'x', no: rid(6), chat, th, p: [{ id: u.id, n: nm(u) }, null], inv: rep ? { id: rep.id, n: nm(rep) } : null, b: '.........', t: 0 }
  const v = xoView(s), r = await T(ctx).send(chat, v.text, v.rows, th)
  s.mid = r && r.result ? r.result.message_id : 0
  await save(ctx.env, 'x' + s.no, s)
  return true
}
async function xoCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), no = p[1], a = p[2], uid = c.from.id
  let msg = ''
  const { s, r } = await mutate(env, 'x' + no, s => {
    if (a === 'j') {
      if (s.p[1]) { msg = 'این بازی حریف دارد.'; return false }
      if (uid === s.p[0].id) { msg = 'منتظر یک نفر دیگر باش، یا «با ربات» را بزن.'; return false }
      if (s.inv && s.inv.id !== uid) { msg = `این بازی دعوت ${s.inv.n} است.`; return false }
      s.p[1] = { id: uid, n: nm(c.from) }; return 'ok'
    }
    if (a === 'b') {
      if (s.p[1]) { msg = 'این بازی حریف دارد.'; return false }
      if (uid !== s.p[0].id) { msg = 'فقط کسی که بازی را شروع کرد.'; return false }
      s.p[1] = { id: 0, n: '🤖 ربات', bot: 1 }; return 'ok'
    }
    if (a === 'r') {
      if (!xoWin(s.b)) return false
      if (!s.p.some(x => x.id === uid)) { msg = 'فقط بازیکن‌ها.'; return false }
      const bot = s.p.find(x => x.bot), h = s.p.find(x => !x.bot)
      s.p = bot ? (Math.random() < 0.5 ? [h, bot] : [bot, h]) : s.p.reverse() // against the bot, who goes first is a coin toss
      s.b = '.........'; s.t = 0
      if (s.p[0].bot) { const i = xoBest(s.b, 'x'); s.b = s.b.slice(0, i) + 'x' + s.b.slice(i + 1); s.t = 1 }
      return 'ok'
    }
    const i = +a
    if (!s.p[1] || xoWin(s.b)) return false
    if (s.p[s.t].id !== uid) { msg = s.p.some(x => x.id === uid) ? 'نوبت تو نیست ⏳' : 'تو توی این بازی نیستی؛ خودت یکی شروع کن: /xo'; return false }
    if (s.b[i] !== '.') { msg = 'این خانه پُر است.'; return false }
    const mk = s.t ? 'o' : 'x'
    s.b = s.b.slice(0, i) + mk + s.b.slice(i + 1); s.t = 1 - s.t
    if (!xoWin(s.b) && s.p[s.t].bot) { const me = s.t ? 'o' : 'x', j = xoBest(s.b, me); s.b = s.b.slice(0, j) + me + s.b.slice(j + 1); s.t = 1 - s.t }
    return 'move'
  })
  if (!s) return t.ans(c, r === 'busy' ? 'دوباره بزن' : 'این بازی تمام شده؛ یکی تازه: /xo')
  if (r === false) return t.ans(c, msg)
  await t.ans(c)
  const v = xoView(s)
  await t.edit(s.chat, c.message.message_id, v.text, v.rows)
  const w = xoWin(s.b)
  if (r === 'move' && w && w !== 'd') { const pl = s.p[w === 'x' ? 0 : 1]; if (!pl.bot) await addPts(env, s.chat, [[pl.id, pl.n, 1]], 'xo') }
}

// ================= rock-paper-scissors =================
const RPS = ['✊ سنگ', '✋ کاغذ', '✌️ قیچی']
function rpsView(s) {
  const { a, b } = s
  let text = `✊✋✌️ سنگ کاغذ قیچی\n${a.n} در برابر ${b ? b.n : (s.inv ? s.inv.n : '…')}\n\n`
  const both = a.c != null && b && b.c != null
  if (both) {
    const w = (a.c - b.c + 3) % 3
    text += `${a.n}: ${RPS[a.c]}\n${b.n}: ${RPS[b.c]}\n\n` + (w === 0 ? '🤝 مساوی!' : `🏆 ${w === 1 ? a.n : b.n} برد!`)
    return { text, rows: [[B('🔁 دوباره', `rp:${s.no}:r`)]] }
  }
  text += (a.c != null ? `✅ ${a.n} انتخاب کرد\n` : `⏳ ${a.n} هنوز انتخاب نکرده\n`) + (b ? (b.c != null ? `✅ ${b.n} انتخاب کرد` : `⏳ ${b.n} هنوز انتخاب نکرده`) : (s.inv ? `⏳ منتظر ${s.inv.n}` : '⏳ اولین نفری که انتخاب کند حریف می‌شود')) + '\n\nانتخابت را کسی نمی‌بیند تا هر دو بزنید.'
  const rows = [RPS.map((x, i) => B(x, `rp:${s.no}:${i}`))]
  if (!b) rows.push([B('🤖 با ربات', `rp:${s.no}:b`)])
  return { text, rows }
}
async function rpsStart(ctx, chat, th, u, rep) {
  const s = { k: 'r', no: rid(6), chat, th, a: { id: u.id, n: nm(u), c: null }, b: null, inv: rep ? { id: rep.id, n: nm(rep) } : null }
  const v = rpsView(s), r = await T(ctx).send(chat, v.text, v.rows, th)
  await save(ctx.env, 'r' + s.no, s)
  return !!r
}
async function rpsCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), no = p[1], a = p[2], uid = c.from.id
  let msg = ''
  const { s, r } = await mutate(env, 'r' + no, s => {
    const done = s.a.c != null && s.b && s.b.c != null
    if (a === 'r') { if (!done) return false; if (uid !== s.a.id && uid !== s.b.id) { msg = 'فقط بازیکن‌ها.'; return false } s.a.c = null; s.b.c = s.b.bot ? Math.floor(Math.random() * 3) : null; return 'ok' }
    if (done) return false
    if (a === 'b') { if (s.b) return false; if (uid !== s.a.id) { msg = 'فقط کسی که بازی را شروع کرد.'; return false } s.b = { id: 0, n: '🤖 ربات', bot: 1, c: Math.floor(Math.random() * 3) }; return 'ok' }
    const v = +a
    if (uid === s.a.id) { if (s.a.c != null) { msg = 'انتخابت را کرده‌ای 🤫'; return false } s.a.c = v; return 'pick' }
    if (s.b && s.b.id === uid) { if (s.b.c != null) { msg = 'انتخابت را کرده‌ای 🤫'; return false } s.b.c = v; return 'pick' }
    if (s.b) { msg = 'این بازی دونفره پر است؛ خودت یکی شروع کن: /rps'; return false }
    if (s.inv && s.inv.id !== uid) { msg = `این بازی دعوت ${s.inv.n} است.`; return false }
    s.b = { id: uid, n: nm(c.from), c: v }; return 'pick'
  })
  if (!s) return t.ans(c, r === 'busy' ? 'دوباره بزن' : 'این بازی تمام شده؛ یکی تازه: /rps')
  if (r === false) return t.ans(c, msg)
  await t.ans(c, r === 'pick' ? `🤫 ${RPS[+a]} ثبت شد` : '')
  const v = rpsView(s)
  await t.edit(s.chat, c.message.message_id, v.text, v.rows)
  if (s.a.c != null && s.b && s.b.c != null) {
    const w = (s.a.c - s.b.c + 3) % 3, pl = w === 1 ? s.a : w === 2 ? s.b : null
    if (pl && !pl.bot) await addPts(env, s.chat, [[pl.id, pl.n, 1]], 'rps')
  }
}

// ================= Hokm =================
// a card is suit*13 + rank; rank 0 is a 2 and 12 an ace. Seats 0 and 2 are one team, 1 and 3 the other.
const SUIT = ['♠️', '♥️', '♦️', '♣️'], SUIT_FA = ['پیک', 'دل', 'خشت', 'گشنیز'], RANK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
const su = c => Math.floor(c / 13), rk = c => c % 13
const card = c => RANK[rk(c)] + SUIT[su(c)]
const team = seat => seat % 2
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

function hkName(s, i) { const x = s.seats[i]; return x ? x.n : '…' }
function hkStatus(s) {
  const tn = k => `${hkName(s, k)} + ${hkName(s, k + 2)}`
  let t = `🃏 حکم — بازی تا ${fa(s.tgt)} امتیاز\n`
  if (s.ph === 'lobby') {
    return t + 'نفر ۱ و ۳ یک تیم، نفر ۲ و ۴ تیم دیگر.\n\n' + [0, 1, 2, 3].map(i => `${fa(i + 1)}. ${s.seats[i] ? s.seats[i].n : '—'}`).join('\n') +
      '\n\nبرای نشستن «✋ می‌آم» را بزن. کارت‌ها در پی‌وی ربات می‌آید؛ اگر تا حالا ربات را استارت نکرده‌ای، اول «🤖 استارت ربات».\nجای خالی را می‌شود با ربات پر کرد.'
  }
  t += `👑 حاکم: ${hkName(s, s.hak)}   حکم: ${s.trump >= 0 ? SUIT[s.trump] + ' ' + SUIT_FA[s.trump] : '(حاکم دارد انتخاب می‌کند…)'}\n`
  t += `🔵 ${tn(0)}: ${fa(s.sc[0])} امتیاز | این دست ${fa(s.tk[0])}\n🔴 ${tn(1)}: ${fa(s.sc[1])} امتیاز | این دست ${fa(s.tk[1])}\n`
  if (s.last) t += `\nدست قبل: ${s.last.c.map(([p, c]) => `${hkName(s, p)} ${card(c)}`).join('، ')} → ${hkName(s, s.last.w)} برد\n`
  if (s.note) t += `\n${s.note}\n`
  if (s.ph === 'end') return t
  t += `\nروی میز: ${s.trick.length ? s.trick.map(([p, c]) => `${hkName(s, p)} ${card(c)}`).join('، ') : '—'}\n`
  t += s.ph === 'trump' ? `⏳ ${hkName(s, s.hak)} دارد حکم را انتخاب می‌کند` : `⏳ نوبت: ${hkName(s, s.turn)}`
  return t
}
function hkGroupRows(s) {
  const p = `hk:${s.chat}:${s.no}:`
  if (s.ph === 'lobby') return [[B('✋ می‌آم', p + 'j'), B('🚪 نمی‌آم', p + 'l')], [B('🤖 جای خالی را ربات پر کند', p + 'f')], [{ text: '🤖 استارت ربات', url: BOT_LINK }, B('⏹ لغو', p + 'x')]]
  if (s.ph === 'end') return [[B('🔁 بازی تازه', 'gm:hokm')]]
  return [[{ text: '🃏 کارت‌هام (پی‌وی ربات)', url: 'https://t.me/v2fallbot' }], [B('⏰ جای نفر معطل بازی کن', p + 'a'), B('⏹ پایان', p + 'x')]]
}
function hkDm(s, i) {
  const p = `hk:${s.chat}:${s.no}:`, mine = s.hands[i], mate = hkName(s, (i + 2) % 4)
  let text = hkStatus(s) + `\n\n👥 یار تو: ${mate}`
  const rows = []
  if (s.ph === 'trump' && s.hak === i) {
    text += '\n\n👑 تو حاکمی! این ۵ کارت اول توست؛ حکم را انتخاب کن:\n' + sortHand(mine.slice(0, 5), -1).map(card).join('  ')
    rows.push(SUIT.map((x, k) => B(x + ' ' + SUIT_FA[k], p + 't' + k)))
    return { text, rows }
  }
  if (s.ph === 'trump') return { text: text + '\n\nکارت‌هایت بعد از انتخاب حکم می‌آید.', rows }
  if (s.ph === 'end' || !mine.length) return { text, rows }
  const L = s.turn === i ? legal(mine, s.trick) : []
  if (s.turn === i) text += '\n\n👉 نوبت توست! یک کارت بزن:'
  else text += '\n\nکارت‌های تو:'
  const h = sortHand(mine, s.trump)
  for (const k of [s.trump, 0, 1, 2, 3].filter((x, j, all) => x >= 0 && all.indexOf(x) === j)) {
    const l = h.filter(c => su(c) === k)
    for (let j = 0; j < l.length; j += 7) rows.push(l.slice(j, j + 7).map(c => B((s.turn === i && !L.includes(c) ? '·' : '') + card(c), p + 'p' + c)))
  }
  return { text, rows }
}

async function hkStart(ctx, chat, th, u, tgt) {
  const { env } = ctx, t = T(ctx)
  const cur = await load(env, 'h' + chat)
  if (cur && cur.ph !== 'end') { await t.send(chat, '🃏 یک بازی حکم همین الان در این گروه هست. (توقف: /stopgame)', null, th); return true }
  const s = { k: 'h', no: rid(4), chat, th, by: u.id, tgt, ph: 'lobby', seats: [null, null, null, null], sc: [0, 0], tk: [0, 0], hands: [[], [], [], []], trick: [], played: [], trump: -1, hak: 0, turn: 0, at: now(), gname: '' }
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
  s.trick = []; s.played = []; s.tk = [0, 0]; s.trump = -1; s.ph = 'trump'; s.turn = s.hak; s.at = now(); s.dmNew = true
  if (s.seats[s.hak].bot) { s.trump = botTrump(s.hands[s.hak].slice(0, 5)); s.ph = 'play' }
}
// one card; finishes the trick, the hand and the game as they come
function hkPlay(s, seat, c) {
  s.hands[seat] = s.hands[seat].filter(x => x !== c)
  s.trick.push([seat, c]); s.played.push(c); s.at = now(); s.note = ''
  if (s.trick.length < 4) { s.turn = (seat + 1) % 4; return }
  const w = trickWin(s.trick, s.trump)
  s.tk[team(w)]++; s.last = { c: s.trick, w }; s.trick = []; s.turn = w
  if (s.tk[team(w)] < 7) return
  const wt = team(w), lt = 1 - wt, ht = team(s.hak)
  const pts = s.tk[lt] === 0 ? (ht === lt ? 3 : 2) : 1
  s.sc[wt] += pts
  s.note = `🏁 این دست را ${wt ? '🔴' : '🔵'} ${hkName(s, wt)} + ${hkName(s, wt + 2)} برد (${fa(s.tk[wt])} به ${fa(s.tk[lt])})` + (pts === 3 ? ' — کُتِ حاکم! ۳ امتیاز' : pts === 2 ? ' — کُت! ۲ امتیاز' : '')
  if (s.sc[wt] >= s.tgt) { s.ph = 'end'; s.winner = wt; s.note += `\n\n🏆 بازی تمام شد! ${hkName(s, wt)} و ${hkName(s, wt + 2)} بردند (${fa(s.sc[wt])} به ${fa(s.sc[lt])}).`; return }
  if (ht !== wt) s.hak = (s.hak + 1) % 4
  const note = s.note; hkDeal(s); s.note = note
}
function hkBots(s) { let n = 0; while (s.ph === 'play' && s.seats[s.turn].bot && n++ < 60) hkPlay(s, s.turn, botCard(s, s.turn)) }

// the group message and every human's private message, after a change
async function hkRender(ctx, s) {
  const t = T(ctx), { env } = ctx
  const jobs = [s.mid ? t.edit(s.chat, s.mid, hkStatus(s), hkGroupRows(s)) : null]
  const fresh = s.dmNew; s.dmNew = false
  let changed = false
  await Promise.all(jobs.concat(s.seats.map(async (x, i) => {
    if (!x || x.bot) return
    const v = hkDm(s, i)
    if (fresh || !x.dm) {
      if (x.dm) await t.edit(x.id, x.dm, '🃏 دست تمام شد؛ کارت‌های دست تازه در پیام بعدی 👇').catch(() => null)
      const r = await t.send(x.id, v.text, v.rows)
      if (r && r.result) { x.dm = r.result.message_id; changed = true }
    } else await t.edit(x.id, x.dm, v.text, v.rows)
  })))
  if (changed || fresh) await save(env, 'h' + s.chat, s)
  if (s.ph === 'end') {
    await addPts(env, s.chat, [s.winner, s.winner + 2].map(i => s.seats[i]).filter(x => !x.bot).map(x => [x.id, x.n, 1]), 'hokm')
    await drop(env, 'h' + s.chat)
  }
}

async function hkCb(ctx, c, p) {
  const { env } = ctx, t = T(ctx), uid = c.from.id
  const chat = +p[1], no = p[2], a = p[3] || '', id = 'h' + chat
  let msg = '', alert = false
  if (a === 'j') { // sitting down needs a private chat with the bot, where the cards will come
    const pre = await load(env, id)
    if (pre && pre.no === no && pre.ph === 'lobby' && !pre.seats.some(x => x && x.id === uid)) {
      const r = await ctx.tg(env, 'sendMessage', { chat_id: uid, text: `🃏 در بازی حکم «${String(c.message.chat.title || 'گروه').slice(0, 40)}» نشستی. وقتی بازی شروع شد کارت‌هایت همین‌جا می‌آید.` })
      if (!r || !r.ok) return t.ans(c, 'اول یک بار ربات را استارت کن (دکمه‌ی «🤖 استارت ربات» زیر پیام)، بعد دوباره «✋ می‌آم» را بزن.', true)
    }
  }
  const { s, r } = await mutate(env, id, s => {
    if (s.no !== no) { msg = 'این بازی تمام شده.'; return false }
    const me = s.seats.findIndex(x => x && x.id === uid)
    if (a === 'x') {
      if (me < 0 && s.by !== uid) return 'admin?'
      s.ph = 'end'; s.winner = -1; s.note = `⏹ بازی را ${nm(c.from)} تمام کرد.`; return 'stop'
    }
    if (s.ph === 'lobby') {
      if (a === 'j') { if (me >= 0) { msg = 'نشسته‌ای 🙂'; return false } const f = s.seats.indexOf(null); if (f < 0) { msg = 'جا پر است.'; return false } s.seats[f] = { id: uid, n: nm(c.from) } }
      else if (a === 'l') { if (me < 0) { msg = 'ننشسته‌ای.'; return false } s.seats[me] = null }
      else if (a === 'f') { if (me < 0) { msg = 'اول خودت بنشین («✋ می‌آم»).'; alert = true; return false } let k = 1; s.seats = s.seats.map(x => x || { id: -(k), n: '🤖 ربات ' + fa(k++), bot: 1 }) }
      else return false
      if (s.seats.every(Boolean)) { s.hak = Math.floor(Math.random() * 4); hkDeal(s); hkBots(s); return 'begin' }
      return 'lobby'
    }
    if (s.ph === 'end') { msg = 'بازی تمام شده.'; return false }
    if (a === 'a') { // someone is not playing: after a minute anyone at the table can let the bot play their card
      if (me < 0 && !s.seats.some(x => x && x.id === uid)) { msg = 'فقط بازیکن‌ها.'; return false }
      const wait = 60000 - (now() - s.at)
      if (wait > 0) { msg = `⏳ ${fa(Math.ceil(wait / 1000))} ثانیه‌ی دیگر.`; return false }
      if (s.ph === 'trump') { s.trump = botTrump(s.hands[s.hak].slice(0, 5)); s.ph = 'play'; s.note = `⏰ ربات جای ${hkName(s, s.hak)} حکم را ${SUIT_FA[s.trump]} انتخاب کرد.` }
      else { const who = s.turn; hkPlay(s, who, botCard(s, who)); if (s.ph === 'play' || s.ph === 'trump') s.note = s.note || `⏰ ربات جای ${hkName(s, who)} بازی کرد.` }
      hkBots(s); return 'move'
    }
    if (a[0] === 't') {
      if (s.ph !== 'trump' || me !== s.hak) { msg = 'الان وقت انتخاب حکم نیست.'; return false }
      s.trump = +a.slice(1); s.ph = 'play'; s.at = now(); s.note = `👑 حکم: ${SUIT[s.trump]} ${SUIT_FA[s.trump]}`; hkBots(s); return 'move'
    }
    if (a[0] === 'p') {
      const cd = +a.slice(1)
      if (me < 0) { msg = 'تو در این بازی نیستی.'; return false }
      if (c.message.message_id !== s.seats[me].dm) { msg = 'این پیام قدیمی است؛ آخرین پیام را ببین.'; return false }
      if (s.ph !== 'play') { msg = 'هنوز حکم انتخاب نشده.'; return false }
      if (s.turn !== me) { msg = `نوبت ${hkName(s, s.turn)} است ⏳`; return false }
      if (!s.hands[me].includes(cd)) { msg = 'این کارت دستت نیست.'; return false }
      if (!legal(s.hands[me], s.trick).includes(cd)) { msg = `باید ${SUIT_FA[su(s.trick[0][1])]} بزنی ${SUIT[su(s.trick[0][1])]}`; alert = true; return false }
      hkPlay(s, me, cd); hkBots(s); return 'move'
    }
    return false
  })
  if (!s) return t.ans(c, r === 'busy' ? 'دوباره بزن' : 'این بازی تمام شده؛ یکی تازه: /hokm')
  if (r === false) return t.ans(c, msg, alert)
  if (r === 'admin?') {
    if (!(await ctx.isAdmin(env, chat, uid))) return t.ans(c, 'فقط بازیکن‌ها یا ادمین‌ها.', true)
    s.ph = 'end'; s.winner = -1; s.note = `⏹ بازی را ${nm(c.from)} تمام کرد.`
  }
  await t.ans(c, r === 'move' ? '✅' : '')
  if (s.ph === 'end' && s.winner < 0) { await t.edit(chat, s.mid, hkStatus(s), [[B('🔁 بازی تازه', 'gm:hokm')]]); for (const x of s.seats) if (x && !x.bot && x.dm) await t.edit(x.id, x.dm, '⏹ بازی حکم تمام شد.'); await drop(env, id); return }
  await hkRender(ctx, s)
}
