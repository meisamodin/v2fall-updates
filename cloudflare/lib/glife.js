// Everyday tools that keep something for you (D1, env.STATS):
//  🛒 /shop  a shared shopping list per chat (everyone adds, anyone ticks)   ✅ /todo  the same as a to-do list
//  💸 /spend a personal spending book (+ /budget a monthly limit with warnings)   🐷 /piggy one savings goal
// Lists belong to the chat; spending and the goal belong to the person (shown only to them in private; in a group
// the bot answers there, so the help suggests private). Nothing is shared between chats.
import { g2j, j2g } from './gfun.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫]/g, '.').replace(/[٬,](?=\d{3})/g, '')
const B = (text, data) => ({ text, callback_data: data })
const now = () => Math.floor(Date.now() / 1000)
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
// «۲۵۰ هزار»، «۱.۵ میلیون»، «۸۰ت» → toman
const UNIT = { میلیارد: 1e9, میلیون: 1e6, ملیون: 1e6, 'م': 1e6, هزار: 1e3, تومن: 1, تومان: 1, ت: 1, k: 1e3, m: 1e6 }
function money(t) {
  const m = en(t).match(/(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|ملیون|هزار|تومان|تومن|م(?=\s|$)|ت(?=\s|$)|k\b|m\b)?/i); if (!m) return [0, t]
  const u = String(m[2] || '').toLowerCase(), k = /^(ت|تومن|تومان)$/.test(u) && +m[1] < 1000 ? 1e3 : UNIT[u] || 1 // «۸۰ تومن» in speech is 80 thousand
  return [Math.round(+m[1] * k), en(t).replace(m[0], ' ').replace(/\s+/g, ' ').trim()]
}
const toman = n => n >= 1e9 ? fa(+(n / 1e9).toFixed(2)) + ' میلیارد' : n >= 1e6 ? fa(+(n / 1e6).toFixed(2)) + ' میلیون' : n >= 1e3 ? fa(+(n / 1e3).toFixed(1)) + ' هزار' : fa(n)
const bar = (p, w = 10) => '▰'.repeat(Math.max(0, Math.min(w, Math.round(p * w)))) + '▱'.repeat(Math.max(0, w - Math.min(w, Math.round(p * w))))
// the Jalali month of now (Tehran) and when it started (seconds)
function monthNow() {
  const t = new Date(Date.now() + 12600000), [jy, jm] = g2j(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()), [gy, gm, gd] = j2g(jy, jm, 1)
  return { jy, jm, start: Math.floor((Date.UTC(gy, gm - 1, gd) - 12600000) / 1000) }
}
const MONTH = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
const dayStart = () => { const t = Date.now() + 12600000; return Math.floor((t - t % 86400000 - 12600000) / 1000) }

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS lf_list (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, k TEXT, t TEXT, done INTEGER DEFAULT 0, by TEXT, at INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS lf_list_c ON lf_list (chat, k)'),
      d.prepare('CREATE TABLE IF NOT EXISTS lf_spend (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, at INTEGER, amt INTEGER, cat TEXT, note TEXT)'),
      d.prepare('CREATE INDEX IF NOT EXISTS lf_spend_u ON lf_spend (uid, at)'),
      d.prepare('CREATE TABLE IF NOT EXISTS lf_debt (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, a INTEGER, an TEXT, b INTEGER, bn TEXT, amt INTEGER, note TEXT, at INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS lf_debt_c ON lf_debt (chat)'),
      d.prepare('CREATE TABLE IF NOT EXISTS lf_user (uid INTEGER PRIMARY KEY, budget INTEGER DEFAULT 0, gname TEXT, gtarget INTEGER DEFAULT 0, ghave INTEGER DEFAULT 0, warned TEXT)')])
    READY = true
  }
  return d
}

export const LIFE_CMDS = ['shop', 'todo', 'spend', 'budget', 'piggy', 'lend', 'paid', 'debts', 'settle']
// words without a slash: «لیست خرید»، «کارهام»، «خرج ۲۵۰ هزار ناهار»، «خرج‌هام»، «قلک»
export function lifeWord(t) {
  const o = String(t || '').replace(/@\w+/g, '').trim(), s = o.replace(/\u200c/g, ' ')
  if (/^(لیست|فهرست) خرید$/.test(s)) return ['shop', '']
  if (/^(لیست|فهرست) خرید[:：]?\s+\S/.test(s)) return ['shop', o.replace(/^(لیست|فهرست)[\s\u200c]خرید[:：]?\s+/, '')]
  if (/^(کارهام|کارهای من|لیست کارها|تو ?دو)$/.test(s)) return ['todo', '']
  if (/^خرج\s+[\d۰-۹]/.test(s)) return ['spend', o.replace(/^خرج\s+/, '')]
  if (/^(خرج ?هام|خرج های من|دخل و خرج|حساب خرج)$/.test(s)) return ['spend', '']
  if (/^(قلک|قلکم|پس ?انداز من)$/.test(s)) return ['piggy', '']
  if (/^(قرض دادم|بهش قرض دادم)\s+[\d۰-۹]/.test(s)) return ['lend', o.replace(/^(بهش )?قرض دادم\s+/, '')]
  if (/^(پس دادم|بهش دادم|پرداخت کردم)\s+[\d۰-۹]/.test(s)) return ['paid', o.replace(/^(پس دادم|بهش دادم|پرداخت کردم)\s+/, '')]
  if (/^(حساب ?کتاب|بدهی ?ها|کی به کی بدهکاره)[؟?]?$/.test(s)) return ['debts', '']
  return null
}

// ---- lists ----
const LT = { shop: ['🛒', 'لیست خرید', 'خریده‌شده'], todo: ['✅', 'کارها', 'انجام‌شده'] }
async function listView(d, chat, k) {
  const r = (await d.prepare('SELECT id, t, done, by FROM lf_list WHERE chat = ? AND k = ? ORDER BY done, id LIMIT 60').bind(chat, k).all()).results || []
  const [e, name, doneW] = LT[k], open = r.filter(x => !x.done).length
  const text = r.length ? `${e} <b>${name}</b> — ${fa(open)} مانده از ${fa(r.length)}\nروی هر مورد بزن تا تیک بخورد. افزودن: <code>/${k} ${k === 'shop' ? 'شیر، نان' : 'کار تازه'}</code>` : `${e} <b>${name}</b> خالی است.\nافزودن: <code>/${k} ${k === 'shop' ? 'شیر، نان، ۲ کیلو برنج' : 'زنگ به بانک، خرید هدیه'}</code> (با «،» یا خط جدا کن)`
  const rows = []
  for (let i = 0; i < r.length; i += 2) rows.push(r.slice(i, i + 2).map(x => B((x.done ? '✅ ' : '⬜️ ') + String(x.t).slice(0, 28), `lf:t:${x.id}`)))
  if (r.some(x => x.done)) rows.push([B(`🧹 پاک کردن ${doneW}‌ها`, `lf:c:${k}`)])
  if (r.length) rows.push([B('🔄 تازه کن', `lf:v:${k}`), B('🗑 خالی کردن همه', `lf:z:${k}`)])
  return { text, rows }
}
async function listAdd(d, m, k, arg) {
  const items = arg.split(/[،,\n؛;]+/).map(x => x.trim().slice(0, 60)).filter(Boolean).slice(0, 20)
  const have = await d.prepare('SELECT COUNT(*) AS n FROM lf_list WHERE chat = ? AND k = ?').bind(m.chat.id, k).first()
  const room = Math.max(0, 60 - ((have && have.n) || 0))
  if (!room) return 'این فهرست پر است (۶۰ مورد)؛ اول تیک‌خورده‌ها را پاک کن.'
  const by = String((m.from && (m.from.first_name || m.from.username)) || '').slice(0, 30)
  await d.batch(items.slice(0, room).map(t => d.prepare('INSERT INTO lf_list (chat, k, t, by, at) VALUES (?, ?, ?, ?, ?)').bind(m.chat.id, k, t, by, now())))
  return ''
}

// ---- spending ----
async function spendView(d, uid, note) {
  const mo = monthNow(), ds = dayStart()
  const [tot, cats, last, u] = await Promise.all([
    d.prepare('SELECT SUM(CASE WHEN at >= ? THEN amt ELSE 0 END) AS day, SUM(amt) AS month, COUNT(*) AS n FROM lf_spend WHERE uid = ? AND at >= ?').bind(ds, uid, mo.start).first(),
    d.prepare('SELECT cat, SUM(amt) AS s FROM lf_spend WHERE uid = ? AND at >= ? GROUP BY cat ORDER BY s DESC LIMIT 6').bind(uid, mo.start).all(),
    d.prepare('SELECT amt, cat, note FROM lf_spend WHERE uid = ? ORDER BY id DESC LIMIT 5').bind(uid).all(),
    d.prepare('SELECT budget FROM lf_user WHERE uid = ?').bind(uid).first()])
  const day = (tot && tot.day) || 0, month = (tot && tot.month) || 0, bud = (u && u.budget) || 0
  const L = [note ? note + '\n' : '', `💸 <b>دفتر خرج — ${MONTH[mo.jm - 1]} ${fa(mo.jy).replace(/٬/g, '')}</b>`, `امروز: <b>${toman(day)}</b> · این ماه: <b>${toman(month)}</b> تومان`]
  if (bud) { const p = month / bud; L.push(`بودجه‌ی ماه: ${toman(bud)} ${bar(p)} ${fa(Math.round(p * 100))}٪${p > 1 ? ' ⚠️ رد شده' : ` · مانده ${toman(bud - month)}`}`) }
  const cr = (cats && cats.results) || []
  if (cr.length) { L.push('', '<b>بیشترین‌ها:</b>'); for (const c of cr) L.push(`${bar(month ? c.s / month : 0, 8)} ${esc(c.cat)}: ${toman(c.s)}`) }
  const lr = (last && last.results) || []
  if (lr.length) { L.push('', '<b>آخرین‌ها:</b>'); for (const x of lr) L.push(`• ${toman(x.amt)} ${esc(x.cat)}${x.note && x.note !== x.cat ? ' — ' + esc(x.note) : ''}`) }
  if (!lr.length) L.push('', 'ثبت: <code>/spend 250 هزار ناهار</code> یا بنویس «خرج ۲۵۰ هزار ناهار»\nاولین کلمه بعد از مبلغ دسته‌بندی می‌شود (ناهار، تاکسی، قسط…).\nبودجه‌ی ماهانه: <code>/budget 15 میلیون</code>')
  return { text: L.filter((x, i) => x || i).join('\n').trim(), rows: lr.length ? [[B('↩️ حذف آخری', 'lf:u'), B('🔄 تازه کن', 'lf:s')]] : null }
}

// what b owes a (negative: a owes b)
async function pairNet(d, chat, a, b) {
  const r = await d.prepare('SELECT SUM(CASE WHEN a = ? THEN amt ELSE -amt END) AS s FROM lf_debt WHERE chat = ? AND ((a = ? AND b = ?) OR (a = ? AND b = ?))').bind(a, chat, a, b, b, a).first()
  return (r && r.s) || 0
}

// ---- piggy ----
async function piggyView(d, uid, note) {
  const u = await d.prepare('SELECT gname, gtarget, ghave FROM lf_user WHERE uid = ?').bind(uid).first()
  if (!u || !u.gtarget) return { text: (note ? note + '\n\n' : '') + '🐷 <b>قلک</b>: هنوز هدفی نداری.\nهدف بگذار: <code>/piggy 50 میلیون لپ‌تاپ</code>\nبعد هر بار پس‌انداز کردی: <code>/piggy +2 میلیون</code> (برداشت: <code>/piggy -1 میلیون</code>)' }
  const p = u.ghave / u.gtarget
  return { text: `${note ? note + '\n\n' : ''}🐷 <b>قلک: ${esc(u.gname || 'هدف من')}</b>\n${bar(p, 12)} ${fa(Math.min(100, Math.round(p * 100)))}٪\nجمع شده: <b>${toman(u.ghave)}</b> از ${toman(u.gtarget)} تومان${p >= 1 ? '\n🎉 به هدفت رسیدی!' : `\nمانده: ${toman(u.gtarget - u.ghave)}`}`,
    rows: [[B('🗑 حذف هدف', 'lf:pz')]] }
}

export async function lifeCmd(ctx, m, cmd, arg) {
  const { env } = ctx, d = await db(env); if (!d) return false
  arg = String(arg || '').trim()
  const uid = (m.from && m.from.id) || 0, priv = m.chat.type === 'private'
  if (cmd === 'shop' || cmd === 'todo') {
    if (arg) { const e = await listAdd(d, m, cmd, arg); if (e) { await say(env, m, e); return true } }
    const v = await listView(d, m.chat.id, cmd); await say(env, m, v.text, v.rows); return true
  }
  if (cmd === 'spend') {
    let note = ''
    if (arg) {
      const [amt, rest] = money(arg)
      if (!amt || amt > 1e12) { await say(env, m, '💸 بنویس: <code>/spend 250 هزار ناهار</code>'); return true }
      const cat = (rest.split(/\s+/)[0] || 'سایر').slice(0, 20), mo = monthNow()
      await d.prepare('INSERT INTO lf_spend (uid, at, amt, cat, note) VALUES (?, ?, ?, ?, ?)').bind(uid, now(), amt, cat, rest.slice(0, 80)).run()
      note = `✅ ثبت شد: ${toman(amt)} تومان «${esc(cat)}»`
      const [u, t] = await Promise.all([d.prepare('SELECT budget, warned FROM lf_user WHERE uid = ?').bind(uid).first(), d.prepare('SELECT SUM(amt) AS s FROM lf_spend WHERE uid = ? AND at >= ?').bind(uid, mo.start).first()])
      if (u && u.budget) { const p = ((t && t.s) || 0) / u.budget, key = mo.jy * 100 + mo.jm + (p >= 1 ? ':100' : p >= .8 ? ':80' : '')
        if (p >= .8 && u.warned !== key) { note += p >= 1 ? '\n🚨 از بودجه‌ی این ماه رد شدی.' : '\n⚠️ ۸۰٪ بودجه‌ی این ماه خرج شده.'; await d.prepare('UPDATE lf_user SET warned = ? WHERE uid = ?').bind(key, uid).run() } }
      if (!priv) { await say(env, m, note + '\nگزارش کامل در پی‌وی ربات: «خرج‌هام»'); return true }
    }
    const v = await spendView(d, uid, note); await say(env, m, v.text, v.rows); return true
  }
  if (cmd === 'lend' || cmd === 'paid' || cmd === 'settle') { // 🤝 friends' ledger, per chat: reply to the other person
    const r = m.reply_to_message, o = r && r.from && !r.from.is_bot && r.from.id !== uid ? r.from : null
    const help = { lend: 'روی پیام کسی که بهش قرض دادی ریپلای کن: <code>/lend 500 هزار ناهار</code> (یا «قرض دادم ۵۰۰ هزار»)', paid: 'روی پیام کسی که بهش پول پس دادی ریپلای کن: <code>/paid 200 هزار</code> (یا «پس دادم ۲۰۰ هزار»)', settle: 'روی پیام کسی که بدهی‌اش به تو صاف شد ریپلای کن: <code>/settle</code>' }[cmd]
    if (!o) { await say(env, m, '🤝 ' + help); return true }
    const me = String((m.from.first_name || m.from.username || '')).slice(0, 30), him = String(o.first_name || o.username || '').slice(0, 30)
    if (cmd === 'settle' && (await pairNet(d, m.chat.id, uid, o.id)) < 0) { await say(env, m, '🤝 تو بدهکاری؛ صاف کردن حساب با طلبکار است (یا با /paid پرداختت را ثبت کن).'); return true }
    if (cmd === 'settle') { await d.prepare('DELETE FROM lf_debt WHERE chat = ? AND ((a = ? AND b = ?) OR (a = ? AND b = ?))').bind(m.chat.id, uid, o.id, o.id, uid).run(); await say(env, m, `✅ حساب ${esc(me)} و ${esc(him)} صاف شد.`); return true }
    const [amt, note] = money(arg)
    if (!amt || amt > 1e12) { await say(env, m, '🤝 ' + help); return true }
    // a row (a → b) means b owes a: «lend» and «paid» are both money from me to him
    await d.prepare('INSERT INTO lf_debt (chat, a, an, b, bn, amt, note, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(m.chat.id, uid, me, o.id, him, amt, String(note || (cmd === 'paid' ? 'پس داد' : '')).slice(0, 60), now()).run()
    const net = await pairNet(d, m.chat.id, uid, o.id)
    await say(env, m, `${cmd === 'lend' ? '🤝 ثبت شد: ' + esc(me) + ' به ' + esc(him) + ' ' + toman(amt) + ' تومان قرض داد' : '💵 ثبت شد: ' + esc(me) + ' به ' + esc(him) + ' ' + toman(amt) + ' تومان داد'}${note ? ' («' + esc(note) + '»)' : ''}\n\n${net > 0 ? `حالا ${esc(him)} به ${esc(me)} <b>${toman(net)}</b> تومان بدهکار است.` : net < 0 ? `حالا ${esc(me)} به ${esc(him)} <b>${toman(-net)}</b> تومان بدهکار است.` : 'حسابتان صاف است ✅'}\nهمه‌ی حساب‌ها: /debts`)
    return true
  }
  if (cmd === 'debts') {
    const rows = (await d.prepare('SELECT a, an, b, bn, SUM(amt) AS s FROM lf_debt WHERE chat = ? GROUP BY a, b').bind(m.chat.id).all()).results || []
    const net = new Map(), names = {}
    for (const x of rows) { names[x.a] = x.an; names[x.b] = x.bn; const k = x.a < x.b ? x.a + ':' + x.b : x.b + ':' + x.a, sign = x.a < x.b ? 1 : -1; net.set(k, (net.get(k) || 0) + sign * x.s) }
    const L = []
    for (const [k, v] of net) { if (!v) continue; const [p1, p2] = k.split(':'); const [cr, db] = v > 0 ? [p1, p2] : [p2, p1]; L.push(`• ${esc(names[db] || '؟')} به ${esc(names[cr] || '؟')}: <b>${toman(Math.abs(v))}</b> تومان`) }
    await say(env, m, L.length ? '🤝 <b>حساب‌کتاب این گروه</b> (کی به کی بدهکار است)\n\n' + L.slice(0, 40).join('\n') + '\n\nصاف کردن: روی پیام طرف <code>/settle</code>' : '🤝 هیچ بدهی‌ای ثبت نشده.\nقرض دادی؟ روی پیام طرف ریپلای کن: <code>/lend 500 هزار</code>')
    return true
  }
  if (cmd === 'budget') {
    const [amt] = money(arg)
    if (!amt) { const u = await d.prepare('SELECT budget FROM lf_user WHERE uid = ?').bind(uid).first(); await say(env, m, u && u.budget ? `💰 بودجه‌ی ماهانه‌ات: ${toman(u.budget)} تومان. عوض کردن: <code>/budget 20 میلیون</code> · برداشتن: <code>/budget 0</code>` : '💰 بنویس: <code>/budget 15 میلیون</code> — وقتی ۸۰٪ و ۱۰۰٪ خرج شد خبرت می‌کنم.'); return true }
    await d.prepare('INSERT INTO lf_user (uid, budget) VALUES (?, ?) ON CONFLICT(uid) DO UPDATE SET budget = excluded.budget, warned = NULL').bind(uid, /^0+$/.test(en(arg).trim()) ? 0 : amt).run()
    await say(env, m, `💰 بودجه‌ی ماهانه: ${toman(amt)} تومان. با /spend خرج‌ها را ثبت کن.`); return true
  }
  if (cmd === 'piggy') {
    let note = ''
    if (arg) {
      const sign = (en(arg).match(/^\s*([+\-−])/) || [])[1], [amt, rest] = money(arg.replace(/^\s*[+\-−]/, ''))
      if (!amt) { await say(env, m, '🐷 بنویس: <code>/piggy 50 میلیون لپ‌تاپ</code> یا <code>/piggy +2 میلیون</code>'); return true }
      if (sign) {
        const u = await d.prepare('SELECT gtarget, ghave FROM lf_user WHERE uid = ?').bind(uid).first()
        if (!u || !u.gtarget) { await say(env, m, '🐷 اول هدف بگذار: <code>/piggy 50 میلیون لپ‌تاپ</code>'); return true }
        const have = Math.max(0, u.ghave + (sign === '+' ? amt : -amt))
        await d.prepare('UPDATE lf_user SET ghave = ? WHERE uid = ?').bind(have, uid).run()
        note = sign === '+' ? `✅ ${toman(amt)} به قلک اضافه شد.` : `↩️ ${toman(amt)} از قلک برداشتی.`
      } else {
        await d.prepare('INSERT INTO lf_user (uid, gname, gtarget, ghave) VALUES (?, ?, ?, 0) ON CONFLICT(uid) DO UPDATE SET gname = excluded.gname, gtarget = excluded.gtarget, ghave = 0').bind(uid, rest.slice(0, 40) || 'هدف من', amt).run()
        note = '🎯 هدف تازه ثبت شد.'
      }
    }
    const v = await piggyView(d, uid, note); await say(env, m, v.text, v.rows); return true
  }
  return false
}

export async function lifeCb(ctx, c) {
  const dt = c.data || ''; if (!dt.startsWith('lf:')) return false
  const { env } = ctx, d = await db(env), msg = c.message, p = dt.split(':'), uid = c.from.id
  const ans = (t, al) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!al })
  if (!d || !msg) return ans(), true
  const edit = v => call(env, 'editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, text: v.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: v.rows || [] } })
  const chat = msg.chat.id
  if (p[1] === 't') { const id = +p[2], r = await d.prepare('SELECT k FROM lf_list WHERE id = ? AND chat = ?').bind(id, chat).first(); if (!r) return ans('این مورد دیگر نیست.'), true
    await d.prepare('UPDATE lf_list SET done = 1 - done WHERE id = ?').bind(id).run(); await ans(); await edit(await listView(d, chat, r.k)); return true }
  if (['c', 'v', 'z'].includes(p[1]) && LT[p[2]]) {
    if (p[1] === 'z' && msg.chat.type !== 'private') { const m2 = await call(env, 'getChatMember', { chat_id: chat, user_id: uid }); if (!m2 || !m2.ok || !['creator', 'administrator'].includes(m2.result.status)) return ans('خالی کردن کل فهرست فقط برای ادمین‌ها.', true), true }
    if (p[1] === 'c') await d.prepare('DELETE FROM lf_list WHERE chat = ? AND k = ? AND done = 1').bind(chat, p[2]).run()
    if (p[1] === 'z') await d.prepare('DELETE FROM lf_list WHERE chat = ? AND k = ?').bind(chat, p[2]).run()
    await ans(); await edit(await listView(d, chat, p[2])); return true }
  // spending and the goal are personal: only the owner of the message the bot answered may press
  const owner = msg.reply_to_message && msg.reply_to_message.from ? msg.reply_to_message.from.id : msg.chat.type === 'private' ? msg.chat.id : 0
  if (owner !== uid) return ans('این دکمه مال صاحب این حساب است.', true), true
  if (p[1] === 'u') { const r = await d.prepare('SELECT id, amt FROM lf_spend WHERE uid = ? ORDER BY id DESC LIMIT 1').bind(uid).first(); if (r) await d.prepare('DELETE FROM lf_spend WHERE id = ?').bind(r.id).run()
    await ans(r ? '↩️ حذف شد: ' + toman(r.amt) : ''); await edit(await spendView(d, uid, '')); return true }
  if (p[1] === 's') { await ans(); await edit(await spendView(d, uid, '')); return true }
  if (p[1] === 'pz') { await d.prepare('UPDATE lf_user SET gname = NULL, gtarget = 0, ghave = 0 WHERE uid = ?').bind(uid).run(); await ans('🗑 حذف شد'); await edit(await piggyView(d, uid, '')); return true }
  await ans(); return true
}
