// 🏢 Round 32 business, class and group tools:
//  /fund («صندوق گروه»)          — a shared fund book: /fund in 500 هزار علی · /fund out 200 هزار کیک (admins); the bot never holds money
//  /bill («قبض»)                  — monthly bill and instalment reminders with a «پرداخت شد» button; /bill 5 اجاره 12 میلیون 4 (split by 4)
//  /form («فرم بساز»)             — a form: questions → members answer in private → answers go to the admins
//  /exam («آزمون»)                — a teacher's quiz: questions with the right option, auto marks, each student gets the score in private
//  /order («سفارش غذا»)           — a group food order: each writes theirs, the total and each share
//  /fairdraw («قرعه شفاف»)        — a provably fair draw: the hash of the seed is posted first, the seed after
//  /rank («رأی رتبه‌ای»)           — ranked-choice vote: everyone orders the options, instant-runoff counting
//  /catalog («کاتالوگ»)           — products with an «order» button that sends the order to the seller in private
//  /kind on («مأموریت مهربانی»)   — every Friday a few members get a private nudge to say something kind to someone
//  «کارت ماه گروه»               — the month in a picture (activity chart) and numbers
//  «تماس واتساپ وصل میشه؟»       — the call radar: members report calls by operator; the last 2 hours
import { rlOver } from './rl.js'
import { isAdmin, groupAdmins } from './groupbot.js'
import { link } from './ghelp.js'
import { ISP } from './radar.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[٬,](?=\d{3})/g, '')
const B = (text, data) => ({ text, callback_data: data })
const nm = u => String((u && (u.first_name || u.username)) || '').slice(0, 24)
const rid = () => Math.random().toString(36).slice(2, 9)
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const post = (env, chat, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}))
const edit = (env, msg, text, rows) => call(env, 'editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: rows || [] } })
const UNIT = { میلیارد: 1e9, میلیون: 1e6, ملیون: 1e6, هزار: 1e3, تومان: 1, تومن: 1 }
const money = t => { const m = /(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|ملیون|هزار|تومان|تومن)?/.exec(en(t)); return m ? [Math.round(+m[1] * (UNIT[m[2]] || 1)), en(t).replace(m[0], ' ').replace(/\s+/g, ' ').trim()] : [0, t] }
const toman = n => n >= 1e9 ? fa(+(n / 1e9).toFixed(2)) + ' میلیارد' : n >= 1e6 ? fa(+(n / 1e6).toFixed(2)) + ' میلیون' : n >= 1e3 ? fa(+(n / 1e3).toFixed(1)) + ' هزار' : fa(n)

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS bz_kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS bz_fund (chat INTEGER, amt INTEGER, note TEXT, by TEXT, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS bz_bill (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, day INTEGER, name TEXT, amt INTEGER, split INTEGER, paid TEXT DEFAULT \'\')'),
      d.prepare('CREATE TABLE IF NOT EXISTS bz_ans (k TEXT, uid INTEGER, n TEXT, v TEXT, at INTEGER, PRIMARY KEY (k, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS bz_call (h INTEGER, a INTEGER, app TEXT, ok INTEGER, n INTEGER, PRIMARY KEY (h, a, app, ok))')])
    READY = true
  }
  return d
}
const kget = async (d, k) => { const r = await d.prepare('SELECT v FROM bz_kv WHERE k = ?').bind(k).first(); try { return r ? JSON.parse(r.v) : null } catch (e) { return null } }
const kput = (d, k, v) => d.prepare('INSERT OR REPLACE INTO bz_kv (k, v, at) VALUES (?, ?, ?)').bind(k, JSON.stringify(v), now()).run()
async function sha(t) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))); return Array.from(h, b => b.toString(16).padStart(2, '0')).join('') }

export const BIZ_CMDS = ['fund', 'bill', 'form', 'exam', 'order', 'fairdraw', 'rankvote', 'catalog', 'kind'] // /rank is the level card (gpro.js)
const APPS = [['wa', 'واتس‌اپ'], ['ig', 'اینستاگرام'], ['tg', 'تلگرام'], ['gm', 'گوگل میت']]
export function bizWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  const map = [[/^صندوق گروه$/, 'fund'], [/^قبض ?ها$|^قبض‌ها$|^قسط ?ها$/, 'bill'], [/^فرم بساز$/, 'form'], [/^آزمون بساز$/, 'exam'], [/^سفارش غذا$/, 'order'], [/^قرعه (شفاف|منصفانه)$/, 'fairdraw'], [/^رأی ?گیری رتبه ای$|^رای رتبه ای$/, 'rank'], [/^کاتالوگ$/, 'catalog'], [/^مأموریت مهربانی$|^ماموریت مهربونی$/, 'kind'], [/^کارت ماه گروه$/, 'monthcard'], [/^(تماس|کال) (تصویری )?(واتس ?اپ|واتساپ|اینستا|تلگرام)(ی)? (وصل میشه|کار میکنه|کار می‌کنه)[؟?]*$/, 'calls']]
  for (const [r, k] of map) if (r.test(t)) return k
  return ''
}

export async function bizCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  const d = await db(env); if (!d) return false
  const admin = () => priv ? Promise.resolve(true) : isAdmin(env, chat, u.id)
  if (cmd === 'fund') {
    const mm = /^(in|out|واریز|برداشت)\s+(.+)$/.exec(arg)
    if (mm) {
      if (!(await admin())) { await say(env, m, '⛔ ثبت در صندوق با ادمین‌هاست.'); return true }
      const [amt, note] = money(mm[2]); if (!amt) { await say(env, m, 'مبلغ را بنویس.'); return true }
      await d.prepare('INSERT INTO bz_fund (chat, amt, note, by, at) VALUES (?, ?, ?, ?, ?)').bind(chat, /out|برداشت/.test(mm[1]) ? -amt : amt, note.slice(0, 60), nm(u), now()).run()
    }
    const r = (await d.prepare('SELECT amt, note, at FROM bz_fund WHERE chat = ? ORDER BY at DESC LIMIT 10').bind(chat).all()).results || []
    const tot = (await d.prepare('SELECT SUM(amt) AS s, SUM(CASE WHEN amt > 0 THEN amt ELSE 0 END) AS i, SUM(CASE WHEN amt < 0 THEN -amt ELSE 0 END) AS o FROM bz_fund WHERE chat = ?').bind(chat).first()) || {}
    await say(env, m, `💰 <b>صندوق گروه</b>\nموجودی: <b>${toman(tot.s || 0)}</b> تومان · ورودی: ${toman(tot.i || 0)} · خروجی: ${toman(tot.o || 0)}\n\n` + (r.length ? r.map(x => `${x.amt > 0 ? '⬆️' : '⬇️'} ${toman(Math.abs(x.amt))}${x.note ? ' — ' + esc(x.note) : ''}`).join('\n') : 'هنوز چیزی ثبت نشده.') + '\n\nادمین: <code>/fund in 500 هزار علی</code> · <code>/fund out 200 هزار کیک</code>\n<i>ربات فقط حساب نگه می‌دارد؛ پولی دستش نیست.</i>')
    return true
  }
  if (cmd === 'bill') {
    const mm = /^([\d۰-۹]{1,2})\s+(.+?)\s+([\d۰-۹.,٬]+\s*(?:میلیون|هزار|تومان)?)(?:\s+([\d۰-۹]{1,2}))?$/.exec(arg)
    if (/^(del|حذف)\s+(.+)$/.test(arg)) { await d.prepare('DELETE FROM bz_bill WHERE chat = ? AND name = ?').bind(chat, arg.replace(/^(del|حذف)\s+/, '')).run() }
    else if (mm) {
      if (!(await admin())) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
      const day = Math.max(1, Math.min(30, +en(mm[1]))), [amt] = money(mm[3]), split = Math.max(1, Math.min(50, +en(mm[4] || '1')))
      await d.prepare('INSERT INTO bz_bill (chat, day, name, amt, split) VALUES (?, ?, ?, ?, ?)').bind(chat, day, mm[2].slice(0, 40), amt, split).run()
    } else if (arg) { await say(env, m, '🧾 مثال: <code>/bill 5 اجاره 12 میلیون 4</code> (روز ۵ هر ماه شمسی، تقسیم بر ۴ نفر) · <code>/bill 15 قسط وام 3 میلیون</code> · حذف: <code>/bill del اجاره</code>'); return true }
    const r = (await d.prepare('SELECT id, day, name, amt, split, paid FROM bz_bill WHERE chat = ? ORDER BY day').bind(chat).all()).results || []
    await say(env, m, '🧾 <b>قبض‌ها و قسط‌های ماهانه</b> (روز ماه شمسی)\n' + (r.length ? r.map(x => `• روز ${fa(x.day)}: ${esc(x.name)} — ${toman(x.amt)}${x.split > 1 ? ` (هر نفر ${toman(Math.round(x.amt / x.split))})` : ''}`).join('\n') : 'خالی است.') + '\n\nصبح همان روز یادآوری با دکمه‌ی «پرداخت شد» می‌آید.\n<code>/bill 5 اجاره 12 میلیون 4</code>')
    return true
  }
  if (cmd === 'form') {
    if (priv) { await say(env, m, 'فرم را در گروه بساز؛ جواب‌ها در پیوی گرفته می‌شود.'); return true }
    if (!(await admin())) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const qs = arg.split(/\n|\s*\|\s*/).map(x => x.trim()).filter(Boolean).slice(0, 10)
    if (qs.length < 2) { await say(env, m, '📝 <b>فرم ساز</b>\n<code>/form عنوان فرم | سؤال ۱ | سؤال ۲ | سؤال ۳</code>\nاولی عنوان است؛ اعضا با دکمه در پیوی جواب می‌دهند و جواب‌ها برای ادمین‌ها می‌رود. نتیجه: «نتایج فرم» روی پیام فرم.'); return true }
    const id = rid(); await kput(d, 'form:' + id, { chat, title: qs[0], qs: qs.slice(1), by: u.id, n: 0 })
    await say(env, m, `📝 <b>${esc(qs[0])}</b>\n${fa(qs.length - 1)} سؤال · جواب‌ها فقط برای ادمین‌ها می‌رود.`, [[{ text: '✍️ پر کردن فرم', url: `https://t.me/v2fallbot?start=fm_${id}` }], [B('📊 نتایج (ادمین)', 'bz:fr:' + id)]])
    return true
  }
  if (cmd === 'exam') {
    if (priv) { await say(env, m, 'آزمون را در گروه کلاس بساز.'); return true }
    if (!(await admin())) { await say(env, m, '⛔ فقط معلم (ادمین).'); return true }
    const blocks = arg.split(/\n\s*\n|\s*\|\|\s*/).map(b => b.split(/\n|\s*\|\s*/).map(x => x.trim()).filter(Boolean)).filter(b => b.length >= 3).slice(0, 20)
    if (!blocks.length) { await say(env, m, '🧑‍🏫 <b>آزمون</b>\nهر سؤال: سؤال | *گزینه‌ی درست | گزینه | گزینه — سؤال‌ها را با || جدا کن.\n<code>/exam ۲+۲؟ | *۴ | ۳ | ۵ || پایتخت ژاپن؟ | توکیو* | کیوتو</code>\n(ستاره کنار گزینه‌ی درست؛ ترتیب گزینه‌ها برای هر شاگرد قاطی می‌شود.) نمره در پیوی شاگرد و کارنامه برای معلم.'); return true }
    const qs = blocks.map(b => { const opts = b.slice(1).map(o => o.replace(/^\*|\*$/g, '')), right = b.slice(1).findIndex(o => /^\*|\*$/.test(o)); return [b[0], opts, Math.max(0, right)] })
    const id = rid(); await kput(d, 'exam:' + id, { chat, qs, by: u.id })
    await say(env, m, `🧑‍🏫 <b>آزمون</b> — ${fa(qs.length)} سؤال\nشروع در پیوی ربات؛ هر کس یک بار.`, [[{ text: '📝 شروع آزمون', url: `https://t.me/v2fallbot?start=ex_${id}` }], [B('📋 کارنامه (معلم)', 'bz:er:' + id)]])
    return true
  }
  if (cmd === 'order') {
    if (priv) return false
    const id = rid(); await kput(d, 'order:' + id, { chat, items: {}, title: arg.slice(0, 40) || 'سفارش' })
    await say(env, m, orderText({ items: {}, title: arg || 'سفارش غذا' }), [[B('✍️ سفارش من (روی همین پیام ریپلای کن)', 'bz:oh')], [B('🧾 جمع و سهم‌ها', 'bz:os:' + id)]])
    await kput(d, 'orderchat:' + chat, { id })
    return true
  }
  if (cmd === 'fairdraw') {
    if (priv) return false
    if (!(await admin())) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const names = arg.split(/[،,\n]+/).map(x => x.trim()).filter(Boolean).slice(0, 200)
    if (names.length < 2) { await say(env, m, '🎲 <b>قرعه‌ی شفاف</b>: <code>/fairdraw علی، سارا، رضا، مینا</code>\nاول اثر انگشت (هش) کد مخفی منتشر می‌شود؛ بعد از قرعه خود کد هم منتشر می‌شود تا هر کس بتواند درستی‌اش را چک کند.'); return true }
    const seed = rid() + rid(), h = await sha(seed + '|' + names.join(','))
    await say(env, m, `🎲 <b>قرعه‌ی شفاف</b> بین ${fa(names.length)} نفر\nاثر انگشت (SHA-256):\n<code>${h}</code>\n\nتا ۱۰ ثانیه دیگر نتیجه…`)
    const pick = parseInt((await sha(seed)).slice(0, 12), 16) % names.length
    if (ctx.waitUntil) ctx.waitUntil(new Promise(r => setTimeout(r, 10000)).then(() => post(env, chat, `🏆 برنده: <b>${esc(names[pick])}</b>\n\nکد مخفی: <code>${seed}</code>\nبررسی: SHA-256 از «${seed}|${esc(names.join(','))}» باید همان اثر انگشت بالا شود؛ برنده = ۱۲ رقم اول SHA-256(کد) به مبنای ۱۶، باقی‌مانده بر ${fa(names.length)} (از صفر).`)))
    return true
  }
  if (cmd === 'rank' || cmd === 'rankvote') {
    if (priv) return false
    const ops = arg.split(/[،,\n]+/).map(x => x.trim()).filter(Boolean).slice(0, 6)
    if (ops.length < 3) { await say(env, m, '🗳 <b>رأی رتبه‌ای</b>: <code>/rankvote پیتزا، کباب، سوشی، آش</code>\nهر کس گزینه‌ها را به ترتیب دلخواه می‌زند؛ شمارش با حذف مرحله‌ای (منصفانه‌تر از رأی ساده).'); return true }
    const id = rid(); await kput(d, 'rank:' + id, { ops, v: {} })
    await say(env, m, rankText({ ops, v: {} }), rankRows(id, ops))
    return true
  }
  if (cmd === 'catalog') {
    if (priv) return false
    const mm = /^add\s+(.+?)\s+([\d۰-۹.,٬]+\s*(?:میلیون|هزار|تومان)?)$/.exec(arg)
    const k = 'cat:' + chat, cat = (await kget(d, k)) || { items: [], seller: 0 }
    if (mm || /^del\s+/.test(arg)) {
      if (!(await admin())) { await say(env, m, '⛔ فقط فروشنده (ادمین).'); return true }
      if (mm) { cat.items.push([mm[1].slice(0, 40), money(mm[2])[0]]); cat.items = cat.items.slice(-30) } else cat.items = cat.items.filter(x => x[0] !== arg.replace(/^del\s+/, ''))
      cat.seller = u.id; await kput(d, k, cat)
    }
    if (!cat.items.length) { await say(env, m, '🛍 <b>کاتالوگ</b> خالی است.\nفروشنده: <code>/catalog add کفش چرم 850 هزار</code> · <code>/catalog del کفش چرم</code>'); return true }
    await say(env, m, '🛍 <b>کاتالوگ</b> — روی کالا بزن تا سفارشت برای فروشنده برود\n\n' + cat.items.map((x, i) => `${fa(i + 1)}. ${esc(x[0])} — ${toman(x[1])} تومان`).join('\n'), cat.items.map((x, i) => [B(`🛒 ${x[0]}`.slice(0, 40), 'bz:co:' + i)]))
    return true
  }
  if (cmd === 'kind') {
    if (priv) return false
    if (!(await admin())) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const on = /^(on|روشن)$/.test(arg), off = /^(off|خاموش)$/.test(arg)
    if (on) await kput(d, 'kind:' + chat, 1); if (off) await d.prepare('DELETE FROM bz_kv WHERE k = ?').bind('kind:' + chat).run()
    const st = await kget(d, 'kind:' + chat)
    await say(env, m, `💌 <b>مأموریت مهربانی</b>: ${st ? 'روشن' : 'خاموش'}\nهر جمعه سه نفر از اعضای فعال در پیوی یک مأموریت می‌گیرند: به یک نفر از گروه حرف خوب بزن. <code>/kind on</code> · <code>/kind off</code>`)
    return true
  }
  if (cmd === 'monthcard') {
    if (priv) return false
    if (await rlOver('mcard:' + chat, 2, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
    const r = ((await env.STATS.prepare('SELECT CAST((at + 12600) / 86400 AS INTEGER) AS dd, COUNT(*) AS k, COUNT(DISTINCT uid) AS p FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY dd ORDER BY dd').bind(chat, now() - 30 * 86400).all().catch(() => ({ results: [] }))).results) || []
    if (r.length < 3) { await say(env, m, 'داده‌ی کافی نیست.'); return true }
    const tot = r.reduce((a, x) => a + x.k, 0), best = r.reduce((a, x) => x.k > a.k ? x : a)
    const cfg = { type: 'bar', data: { labels: r.map(x => new Date(x.dd * 86400000).toISOString().slice(5, 10)), datasets: [{ label: 'پیام‌ها', data: r.map(x => x.k), backgroundColor: '#7c5cff' }] }, options: { legend: { display: false }, title: { display: true, text: (m.chat.title || 'Group') + ' — 30 days' } } }
    await call(env, 'sendPhoto', Object.assign({ chat_id: chat, photo: 'https://quickchart.io/chart?w=900&h=450&bkg=white&f=png&c=' + encodeURIComponent(JSON.stringify(cfg)), caption: `📅 ماه گروه: ${fa(tot)} پیام · روزی ${fa(Math.round(tot / r.length))} پیام به‌طور میانگین · شلوغ‌ترین روز: ${new Date(best.dd * 86400000).toISOString().slice(5, 10)} (${fa(best.k)})\nبیشتر: «سال ما» · /top15` }, rp(m)))
    return true
  }
  if (cmd === 'calls') {
    const h = Math.floor(Date.now() / 3600000), r = (await d.prepare('SELECT a, app, ok, SUM(n) AS n FROM bz_call WHERE h >= ? GROUP BY a, app, ok').bind(h - 2).all()).results || []
    const by = {}; for (const x of r) { const k = x.app + ':' + x.a; by[k] = by[k] || [0, 0]; by[k][x.ok ? 0 : 1] += x.n }
    const lines = Object.entries(by).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1])).slice(0, 12).map(([k, [ok, bad]]) => { const [app, a] = k.split(':'); const p = ok / (ok + bad); return `${p >= 0.7 ? '🟢' : p >= 0.4 ? '🟡' : '🔴'} ${(APPS.find(x => x[0] === app) || [, app])[1]} روی ${(ISP[a] || ['؟'])[0]}: ${fa(Math.round(p * 100))}٪ وصل (${fa(ok + bad)} گزارش)` })
    await say(env, m, '📞 <b>رادار تماس</b> (۲ ساعت اخیر، از گزارش اعضا)\n\n' + (lines.length ? lines.join('\n') : 'هنوز گزارشی نیست.') + '\n\nتماس گرفتی؟ گزارش بده 👇', [APPS.slice(0, 2).map(x => B('✅ ' + x[1], 'bz:cl:' + x[0] + ':1')), APPS.slice(0, 2).map(x => B('❌ ' + x[1], 'bz:cl:' + x[0] + ':0')), APPS.slice(2).map(x => B('✅ ' + x[1], 'bz:cl:' + x[0] + ':1')), APPS.slice(2).map(x => B('❌ ' + x[1], 'bz:cl:' + x[0] + ':0'))])
    return true
  }
  return false
}
const orderText = s => { const l = Object.values(s.items), tot = l.reduce((a, x) => a + x[2], 0); return `🍕 <b>${esc(s.title)}</b>\nهر کس روی این پیام ریپلای کند: «پیتزا مخصوص ۳۲۰ هزار»\n\n` + (l.length ? l.map(x => `• ${esc(x[0])}: ${esc(x[1])}${x[2] ? ' — ' + toman(x[2]) : ''}`).join('\n') + `\n\n💰 جمع: <b>${toman(tot)}</b> تومان` : 'هنوز سفارشی نیست.') }
const IRV = (ops, ballots) => { let left = ops.map((_, i) => i); const rounds = []
  while (left.length > 1) { const c = {}; left.forEach(i => c[i] = 0); for (const b of ballots) { const top = b.find(i => left.includes(i)); if (top != null) c[top]++ } const tot = Object.values(c).reduce((a, x) => a + x, 0); rounds.push(c); const best = left.reduce((a, i) => c[i] > c[a] ? i : a, left[0]); if (tot && c[best] * 2 > tot) return [best, rounds]; const worst = left.reduce((a, i) => c[i] < c[a] ? i : a, left[0]); left = left.filter(i => i !== worst) }
  return [left[0], rounds] }
const rankText = s => { const b = Object.values(s.v).filter(x => x.length >= 2); const [w] = b.length ? IRV(s.ops, b) : [null]; return `🗳 <b>رأی رتبه‌ای</b> — گزینه‌ها را به ترتیب علاقه بزن (اولی = بیشترین)\n\n` + s.ops.map((o, i) => `${fa(i + 1)}. ${esc(o)}`).join('\n') + `\n\n${fa(b.length)} رأی${w != null ? ` · پیشتاز با حذف مرحله‌ای: <b>${esc(s.ops[w])}</b>` : ''}` }
const rankRows = (id, ops) => [ops.map((o, i) => B(String(i + 1) + '. ' + o.slice(0, 12), `bz:rk:${id}:${i}`)).slice(0, 3), ops.map((o, i) => B(String(i + 1) + '. ' + o.slice(0, 12), `bz:rk:${id}:${i}`)).slice(3), [B('↩️ از نو', `bz:rk:${id}:x`)]].filter(r => r.length)

export async function bizCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'bz') return false
  const { env } = ctx, d = await db(env), msg = c.message, u = c.from, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!d || !msg) return ans(), true
  const chat = msg.chat.id
  if (p[1] === 'fr' || p[1] === 'er') {
    const isEx = p[1] === 'er', k = (isEx ? 'exam:' : 'form:') + p[2], s = await kget(d, k); if (!s) return ans('پیدا نشد'), true
    if (!(await isAdmin(env, s.chat, u.id))) return ans('فقط ادمین‌ها', true), true
    const r = (await d.prepare('SELECT n, v FROM bz_ans WHERE k = ? ORDER BY at').bind(k).all()).results || []
    const text = isEx ? `📋 <b>کارنامه</b> (${fa(r.length)} نفر)\n` + r.map(x => { const v = JSON.parse(x.v); return `• ${esc(x.n)}: ${fa(v.score)} از ${fa(s.qs.length)}` }).join('\n') : `📊 <b>${esc(s.title)}</b> — ${fa(r.length)} پاسخ\n\n` + r.slice(0, 30).map(x => { const v = JSON.parse(x.v); return `👤 <b>${esc(x.n)}</b>\n` + s.qs.map((q, i) => `${esc(q)}: ${esc(v[i] || '—')}`).join('\n') }).join('\n\n')
    const sent = await call(env, 'sendMessage', { chat_id: u.id, parse_mode: 'HTML', text: text.slice(0, 4000) || 'خالی' })
    return ans(sent && sent.ok ? 'در پیوی فرستادم' : 'اول ربات را در پیوی استارت کن', !(sent && sent.ok)), true
  }
  if (p[1] === 'oh') return ans('روی پیام سفارش ریپلای کن و بنویس چه می‌خواهی، مثلاً «پیتزا ۳۲۰ هزار»', true), true
  if (p[1] === 'os') { const s = await kget(d, 'order:' + p[2]); if (!s) return ans(), true; const l = Object.values(s.items), tot = l.reduce((a, x) => a + x[2], 0); await ans(); await post(env, chat, `🧾 <b>جمع سفارش</b>: ${toman(tot)} تومان\n` + l.map(x => `• ${esc(x[0])}: ${toman(x[2])}`).join('\n') + (l.length ? `\nمیانگین هر نفر: ${toman(Math.round(tot / l.length))}` : '')); return true }
  if (p[1] === 'rk') {
    const k = 'rank:' + p[2], s = await kget(d, k); if (!s) return ans(), true
    const mine = p[3] === 'x' ? [] : (s.v[u.id] || []).filter(i => i !== +p[3]).concat(+p[3]); s.v[u.id] = mine.slice(0, s.ops.length)
    await kput(d, k, s); await ans(mine.length ? 'ترتیب تو: ' + mine.map(i => s.ops[i]).join(' > ') : 'پاک شد', false)
    await edit(env, msg, rankText(s), rankRows(p[2], s.ops)); return true
  }
  if (p[1] === 'co') {
    const cat = await kget(d, 'cat:' + chat), it = cat && cat.items[+p[2]]; if (!it) return ans('این کالا دیگر نیست'), true
    const r = await call(env, 'sendMessage', { chat_id: cat.seller, parse_mode: 'HTML', text: `🛒 <b>سفارش تازه</b> از ${link(u)}${u.username ? ' @' + esc(u.username) : ''}\nکالا: ${esc(it[0])} — ${toman(it[1])} تومان\nگروه: ${esc(msg.chat.title || '')}` })
    return ans(r && r.ok ? '✅ سفارشت برای فروشنده رفت؛ با تو تماس می‌گیرد.' : 'الان به فروشنده نرسید', true), true
  }
  if (p[1] === 'cl') {
    const { personGet } = await import('./groupbot.js'), me = await personGet(env, u.id).catch(() => ({}))
    if (!me || !me.op) return ans('اول اپراتورت را بگو: «مشکل از منه؟» را بزن و اپراتور را انتخاب کن', true), true
    if (await rlOver('call:' + u.id + ':' + p[2], 1, 1800)) return ans('گزارشت ثبت شده'), true
    await d.prepare('INSERT INTO bz_call (h, a, app, ok, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT(h, a, app, ok) DO UPDATE SET n = n + 1').bind(Math.floor(Date.now() / 3600000), me.op, p[2], +p[3]).run()
    return ans('ممنون! ثبت شد'), true
  }
  if (p[1] === 'bp') { const r = await d.prepare('SELECT paid FROM bz_bill WHERE id = ?').bind(+p[2]).first(); if (!r) return ans(), true; const list = String(r.paid || '').split(',').filter(Boolean); if (!list.includes(nm(u))) list.push(nm(u)); await d.prepare('UPDATE bz_bill SET paid = ? WHERE id = ?').bind(list.join(','), +p[2]).run(); await ans('✅ ثبت شد'); await edit(env, msg, msg.text.split('\n✅')[0] + '\n✅ پرداخت کردند: ' + list.map(esc).join('، '), [[B('✅ پرداخت شد', 'bz:bp:' + p[2])]]); return true }
  await ans(); return true
}

// group messages: food order replies
export async function bizMsg(ctx, m) {
  const r = m.reply_to_message; if (!r || !r.from || !r.from.is_bot || !/^🍕/.test(r.text || '')) return false
  const { env } = ctx, d = await db(env); if (!d) return false
  const oc = await kget(d, 'orderchat:' + m.chat.id); if (!oc) return false
  const k = 'order:' + oc.id, s = await kget(d, k); if (!s) return false
  const [amt, rest] = money(m.text || ''); s.items[m.from.id] = [nm(m.from), (rest || m.text || '').slice(0, 60), amt]; await kput(d, k, s)
  await call(env, 'editMessageText', { chat_id: m.chat.id, message_id: r.message_id, parse_mode: 'HTML', text: orderText(s), reply_markup: { inline_keyboard: [[B('✍️ سفارش من (روی همین پیام ریپلای کن)', 'bz:oh')], [B('🧾 جمع و سهم‌ها', 'bz:os:' + oc.id)]] } })
  await call(env, 'setMessageReaction', { chat_id: m.chat.id, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👌' }] })
  return true
}

// private: filling a form (/start fm_<id>) and taking an exam (/start ex_<id>)
export async function bizPrivate(ctx, m) {
  const { env } = ctx, uid = m.from && m.from.id, text = String(m.text || '').trim(); if (!uid) return false
  const d = await db(env); if (!d) return false
  const st = /^\/start\s+(fm|ex)_([a-z0-9]{5,10})$/.exec(text)
  if (st) {
    const k = (st[1] === 'fm' ? 'form:' : 'exam:') + st[2], s = await kget(d, k); if (!s) { await post(env, uid, 'این فرم یا آزمون پیدا نشد.'); return true }
    if (await d.prepare('SELECT 1 FROM bz_ans WHERE k = ? AND uid = ?').bind(k, uid).first()) { await post(env, uid, 'قبلاً جواب داده‌ای ✅'); return true }
    await kput(d, 'st:' + uid, { k, i: 0, a: [], score: 0, order: st[1] === 'ex' ? s.qs.map(q => q[1].map((_, j) => j).sort(() => Math.random() - .5)) : null })
    if (st[1] === 'fm') await post(env, uid, `📝 <b>${esc(s.title)}</b>\n\n${fa(1)}. ${esc(s.qs[0])}`)
    else await examQ(env, uid, s, await kget(d, 'st:' + uid))
    return true
  }
  if (!text || text.startsWith('/')) return false
  const S = await kget(d, 'st:' + uid); if (!S || !S.k.startsWith('form:')) return false
  const s = await kget(d, S.k); if (!s) return false
  S.a.push(text.slice(0, 400)); S.i++
  if (S.i < s.qs.length) { await kput(d, 'st:' + uid, S); await post(env, uid, `${fa(S.i + 1)}. ${esc(s.qs[S.i])}`); return true }
  await d.prepare('DELETE FROM bz_kv WHERE k = ?').bind('st:' + uid).run()
  await d.prepare('INSERT OR REPLACE INTO bz_ans (k, uid, n, v, at) VALUES (?, ?, ?, ?, ?)').bind(S.k, uid, nm(m.from), JSON.stringify(S.a), now()).run()
  await post(env, uid, '✅ ممنون! جواب‌هایت ثبت شد.')
  const admins = (await groupAdmins(env, s.chat)).slice(0, 5); for (const a of admins) await post(env, a, `📝 پاسخ تازه به «${esc(s.title)}» از ${link(m.from)}\n` + s.qs.map((q, i) => `${esc(q)}: ${esc(S.a[i])}`).join('\n'))
  return true
}
async function examQ(env, uid, s, S) {
  const q = s.qs[S.i], ord = S.order[S.i]
  await post(env, uid, `🧑‍🏫 سؤال ${fa(S.i + 1)} از ${fa(s.qs.length)}\n\n${esc(q[0])}`, ord.map(j => [B(q[1][j].slice(0, 60), `bz:ex:${j}`)]))
}
export async function bizExamCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'bz' || p[1] !== 'ex') return false
  const { env } = ctx, d = await db(env), uid = c.from.id; await call(env, 'answerCallbackQuery', { callback_query_id: c.id })
  const S = d && await kget(d, 'st:' + uid); if (!S || !S.k.startsWith('exam:')) return true
  const s = await kget(d, S.k); if (!s) return true
  if (+p[2] === s.qs[S.i][2]) S.score++
  await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } })
  S.i++
  if (S.i < s.qs.length) { await kput(d, 'st:' + uid, S); await examQ(env, uid, s, S); return true }
  await d.prepare('DELETE FROM bz_kv WHERE k = ?').bind('st:' + uid).run()
  await d.prepare('INSERT OR REPLACE INTO bz_ans (k, uid, n, v, at) VALUES (?, ?, ?, ?, ?)').bind(S.k, uid, nm(c.from), JSON.stringify({ score: S.score }), now()).run()
  await post(env, uid, `🎓 نمره‌ی تو: <b>${fa(S.score)} از ${fa(s.qs.length)}</b> ${S.score === s.qs.length ? '🏆' : S.score * 2 >= s.qs.length ? '👏' : '💪'}`)
  return true
}

// the cron: bill reminders on their Persian day at ~9, the Friday kindness mission
export async function bizCron(env) {
  const d = await db(env); if (!d) return
  const t = new Date(Date.now() + 12600000); if (t.getUTCHours() !== 9 || t.getUTCMinutes() > 20) return
  const day = t.toISOString().slice(0, 10); if (await rlOver('bizcron:' + day, 1, 86400)) return
  const { g2j } = await import('./gfun.js'), [, , jd] = g2j(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
  for (const b of ((await d.prepare('SELECT * FROM bz_bill WHERE day = ? LIMIT 500').bind(jd).all()).results || [])) {
    await d.prepare("UPDATE bz_bill SET paid = '' WHERE id = ?").bind(b.id).run()
    await post(env, b.chat, `🧾 <b>یادآوری: ${esc(b.name)}</b> — امروز\nمبلغ: ${toman(b.amt)} تومان${b.split > 1 ? ` · هر نفر ${toman(Math.round(b.amt / b.split))}` : ''}`, [[B('✅ پرداخت شد', 'bz:bp:' + b.id)]])
  }
  if (t.getUTCDay() === 5) for (const r of ((await d.prepare("SELECT k FROM bz_kv WHERE k LIKE 'kind:%' LIMIT 200").all()).results || [])) {
    const chat = +r.k.slice(5), ppl = ((await env.STATS.prepare('SELECT uid, MAX(n) AS n FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY uid ORDER BY RANDOM() LIMIT 6').bind(chat, now() - 7 * 86400).all().catch(() => ({ results: [] }))).results) || []
    for (let i = 0; i + 1 < ppl.length && i < 6; i += 2) await post(env, ppl[i].uid, `💌 <b>مأموریت مهربانی این هفته</b>\nامروز در گروه یک حرف خوب به ${esc(ppl[i + 1].n)} بزن؛ یک تشکر، یک تعریف یا یک احوال‌پرسی 🌱`)
  }
}
