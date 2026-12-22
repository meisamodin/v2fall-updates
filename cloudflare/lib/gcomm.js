// 🌱 Community and fun, round 31f/31h/31i:
//  /invitelink 50 (admins)       — a join link that stops after N people
//  /streak · /streaks            — days in a row someone wrote in the group (🔥), and the group's longest
//  /city شیراز · /from شیراز     — who is from where; «کی شیرازیه؟» calls them (only people who added their city)
//  /provinces («بازی استان»)     — a city appears, the first right province scores (10 rounds)
//  /song … · /playlist           — the group radio: members suggest songs, the week's list with votes
//  «من تو این گروه چطورم؟»       — a fun card from one's own messages, sent only to that person in private
//  /story …                      — a group story, one sentence each; /story end turns it into a short tale
//  «فاکتور: ۲ کفش ۸۰۰ هزار، …»    — a clean numbered invoice with the total
//  /plant                        — the group's plant grows with the week's activity and wilts when it is quiet
//  «برنامه سفر ۳ روزه شیراز»      — a day-by-day plan, packing list and rough costs
//  «لینک سه کلمه» · «لینک نمره»  — a personal link: friends leave three words or a 1–10 score, anonymously
import { runChain } from './llm.js'
import { rlOver } from './rl.js'
import { link } from './ghelp.js'
import { isAdmin, memRead } from './groupbot.js'
import { load, save, mutate, drop, addPts } from './games.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const now = () => Math.floor(Date.now() / 1000)
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[٬,](?=\d{3})/g, '')
const norm = t => String(t || '').trim().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u200c\u200d]/g, '').replace(/\s+/g, ' ').toLowerCase()
const pick = a => a[Math.floor(Math.random() * a.length)]
const B = (text, data) => ({ text, callback_data: data })
const BOT = 'v2fallbot'
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const say = (env, m, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: m.chat.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, rp(m)))
const dm = (env, uid, text, rows) => call(env, 'sendMessage', Object.assign({ chat_id: uid, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}))
async function ai(env, sys, text, max = 700) { const a = await runChain(env, sys, [{ role: 'user', content: String(text).slice(0, 12000) }], { budget: 20000, maxTokens: max }).catch(() => null); return a && a.answer ? a.answer.trim() : '' }
const day = t => Math.floor((t + 12600) / 86400)

let READY = false
async function db(env) {
  const d = env.STATS; if (!d || !d.prepare) return null
  if (!READY) {
    await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS ucity (chat INTEGER, uid INTEGER, n TEXT, city TEXT, PRIMARY KEY (chat, uid))'),
      d.prepare('CREATE TABLE IF NOT EXISTS gsong (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, uid INTEGER, n TEXT, t TEXT, v INTEGER DEFAULT 0, voters TEXT DEFAULT \'\', at INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS gsong_c ON gsong (chat, at)'),
      d.prepare('CREATE TABLE IF NOT EXISTS gstory (chat INTEGER, uid INTEGER, n TEXT, t TEXT, at INTEGER)'),
      d.prepare('CREATE TABLE IF NOT EXISTS plink (code TEXT PRIMARY KEY, uid INTEGER, k TEXT)'),
      d.prepare('CREATE TABLE IF NOT EXISTS pword (owner INTEGER, k TEXT, w TEXT, by INTEGER, at INTEGER)'),
      d.prepare('CREATE INDEX IF NOT EXISTS pword_o ON pword (owner, k)'),
      d.prepare('CREATE TABLE IF NOT EXISTS pstate (uid INTEGER PRIMARY KEY, owner INTEGER, k TEXT, at INTEGER)')])
    READY = true
  }
  return d
}

export const COMM_CMDS = ['invitelink', 'streak', 'streaks', 'city', 'from', 'provinces', 'song', 'playlist', 'story', 'plant', 'mywords', 'myscore']
export function commWord(text) {
  const t = String(text || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  if (/^من (تو|توی|در) (این )?گروه چطور(م|ی هستم)[؟?]*$/.test(t)) return ['aboutme', '']
  const k = /^کی (.{2,20}?)یه[؟?]*$/.exec(t); if (k && !/راست|چی|کجا/.test(k[1])) return ['fromq', k[1]]
  if (/^بازی ?(استان|استانها|استان ها)$/.test(t)) return ['provinces', '']
  if (/^(گیاه گروه|گلدون گروه|گلدان گروه)$/.test(t)) return ['plant', '']
  if (/^(فاکتور|صورت ?حساب)[:：]\s*\S/.test(t)) return ['invoice', t.replace(/^(فاکتور|صورت ?حساب)[:：]\s*/, '')]
  const tr = /^برنامه (?:ی )?سفر[:：]?\s*([\s\S]{3,200})$/.exec(t); if (tr) return ['tripplan', tr[1]]
  if (/^(لینک )?سه کلمه( من)?$/.test(t)) return ['w3link', '']
  if (/^(لینک )?(نمره|امتیاز) ?(بده|به من|من)?$/.test(t) && /لینک|بده/.test(t)) return ['r10link', '']
  if (/^(استریک|زنجیره ی? روزهام)$/.test(t)) return ['streak', '']
  if (/^(لیست|پلی ?لیست) (آهنگ|اهنگ)(های)? گروه$/.test(t)) return ['playlist', '']
  return null
}

// ---- provinces ----
const PROV = [['تبریز', 'آذربایجان شرقی'], ['ارومیه', 'آذربایجان غربی'], ['اردبیل', 'اردبیل'], ['اصفهان', 'اصفهان'], ['کاشان', 'اصفهان'], ['کرج', 'البرز'], ['ایلام', 'ایلام'], ['بوشهر', 'بوشهر'], ['تهران', 'تهران'], ['شهرکرد', 'چهارمحال و بختیاری'],
  ['بیرجند', 'خراسان جنوبی'], ['مشهد', 'خراسان رضوی'], ['نیشابور', 'خراسان رضوی'], ['بجنورد', 'خراسان شمالی'], ['اهواز', 'خوزستان'], ['آبادان', 'خوزستان'], ['دزفول', 'خوزستان'], ['زنجان', 'زنجان'], ['سمنان', 'سمنان'], ['شاهرود', 'سمنان'],
  ['زاهدان', 'سیستان و بلوچستان'], ['چابهار', 'سیستان و بلوچستان'], ['شیراز', 'فارس'], ['مرودشت', 'فارس'], ['قزوین', 'قزوین'], ['قم', 'قم'], ['سنندج', 'کردستان'], ['کرمان', 'کرمان'], ['رفسنجان', 'کرمان'], ['کرمانشاه', 'کرمانشاه'],
  ['یاسوج', 'کهگیلویه و بویراحمد'], ['گرگان', 'گلستان'], ['رشت', 'گیلان'], ['انزلی', 'گیلان'], ['خرم آباد', 'لرستان'], ['بروجرد', 'لرستان'], ['ساری', 'مازندران'], ['بابل', 'مازندران'], ['آمل', 'مازندران'], ['اراک', 'مرکزی'],
  ['بندرعباس', 'هرمزگان'], ['کیش', 'هرمزگان'], ['قشم', 'هرمزگان'], ['همدان', 'همدان'], ['یزد', 'یزد'], ['میبد', 'یزد'], ['مراغه', 'آذربایجان شرقی'], ['خوی', 'آذربایجان غربی'], ['سبزوار', 'خراسان رضوی'], ['ملایر', 'همدان']]
async function provNext(env, chat, s) {
  const left = PROV.filter(p => !s.used.includes(p[0])), p = pick(left.length ? left : PROV); s.used.push(p[0]); s.round++; s.cur = p
  await save(env, 'pv' + chat, s)
  await call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `🗺 <b>بازی استان</b> — دور ${fa(s.round)} از ${fa(s.max)}\n\n📍 <b>${p[0]}</b> در کدام استان است؟`, reply_markup: { inline_keyboard: [[B('⏭ رد', 'cm:pvs')]] } })
}
async function provEnd(env, chat, s) {
  const l = Object.entries(s.pts).sort((a, b) => b[1][1] - a[1][1])
  await call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: '🏁 <b>پایان بازی استان</b>\n\n' + (l.length ? l.map(([id, [n, p]], i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${esc(n)} — ${fa(p)}`).join('\n') : 'کسی جواب نداد 😅') + '\n\nدوباره: /provinces' })
}

// ---- invoice: «۲ کفش ۸۰۰ هزار، ۱ جوراب ۵۰ هزار» (quantity, name, unit price) ----
const UNIT = { میلیون: 1e6, ملیون: 1e6, هزار: 1e3, تومان: 1, تومن: 1 }
function invoice(text, who) {
  const rows = []
  for (const part of text.split(/[،,\n؛]+/).map(x => x.trim()).filter(Boolean).slice(0, 25)) {
    const p = en(part), m = /^(\d+(?:\.\d+)?)?\s*(?:عدد|تا|بسته|کیلو)?\s*(.+?)\s+(\d+(?:\.\d+)?)\s*(میلیون|ملیون|هزار|تومان|تومن)?$/.exec(p)
    if (!m) continue
    const q = +(m[1] || 1), price = Math.round(+m[3] * (UNIT[m[4]] || 1))
    rows.push([m[2].trim().slice(0, 30), q, price, Math.round(q * price)])
  }
  if (!rows.length) return ''
  const tot = rows.reduce((a, r) => a + r[3], 0), no = String(Date.now()).slice(-6), t = new Date(Date.now() + 12600000)
  return `🧾 <b>فاکتور شماره‌ی ${fa(no).replace(/٬/g, '')}</b>\n${who ? 'فروشنده: ' + esc(who) + '\n' : ''}تاریخ: ${t.toISOString().slice(0, 10)}\n<code>` + rows.map((r, i) => `${String(i + 1).padStart(2)}. ${r[0]}  ×${r[1]}  ${r[2].toLocaleString('en-US')}  = ${r[3].toLocaleString('en-US')}`).join('\n') + `</code>\n\n💰 <b>جمع کل: ${fa(tot)} تومان</b>`
}

// ---- the plant: this week against last week ----
async function plantText(env, chat) {
  const d = env.STATS; let a = 0, b = 0
  try { const r = await d.prepare('SELECT SUM(CASE WHEN at > ? THEN 1 ELSE 0 END) AS a, SUM(CASE WHEN at <= ? THEN 1 ELSE 0 END) AS b FROM gmsg WHERE chat = ? AND at > ? AND bot = 0').bind(now() - 7 * 86400, now() - 7 * 86400, chat, now() - 14 * 86400).first(); a = (r && r.a) || 0; b = (r && r.b) || 0 } catch (e) {}
  const st = a < 20 ? ['🥀', 'پژمرده', 'این هفته خیلی ساکت بودید؛ آبش بدهید!'] : a < 100 ? ['🌱', 'جوانه', 'تازه دارد سبز می‌شود.'] : a < 400 ? ['🌿', 'نهال', 'دارد قد می‌کشد.'] : a < 1500 ? ['🪴', 'گلدان سرحال', 'حسابی سرحال است.'] : a < 4000 ? ['🌳', 'درخت', 'یک درخت پر برگ شده!'] : ['🌸🌳🌸', 'درخت پر گل', 'شکوفه داده! گروه خیلی زنده است.']
  const tr = b ? (a >= b * 1.2 ? '📈 بیشتر از هفته‌ی پیش' : a <= b * 0.8 ? '📉 کمتر از هفته‌ی پیش' : '➖ مثل هفته‌ی پیش') : ''
  return `${st[0]} <b>گیاه گروه: ${st[1]}</b>\n${st[2]}\n\nاین هفته ${fa(a)} پیام${tr ? ' · ' + tr : ''}\nهر پیام یک قطره آب است 💧`
}

export async function commCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  const d = await db(env); if (!d) return false
  const groupOnly = async () => { if (priv) { await say(env, m, 'این برای گروه‌هاست.'); return true } return false }
  if (cmd === 'invitelink') {
    if (await groupOnly()) return true
    if (!(await isAdmin(env, chat, u.id))) { await say(env, m, '⛔ فقط ادمین‌ها.'); return true }
    const n = Math.max(1, Math.min(99999, parseInt(en(arg), 10) || 0))
    if (!parseInt(en(arg), 10)) { await say(env, m, '🎫 بنویس: <code>/invitelink 50</code> — لینکی که بعد از ۵۰ نفر از کار می‌افتد.'); return true }
    const r = await call(env, 'createChatInviteLink', { chat_id: chat, member_limit: n, name: ('سهمیه ' + n + ' - ' + (u.first_name || '')).slice(0, 32) })
    await say(env, m, r && r.ok ? `🎫 لینک با سهمیه‌ی ${fa(n)} نفر:\n${esc(r.result.invite_link)}\n\nبعد از ${fa(n)} عضو خودش از کار می‌افتد.` : '❗️ ربات باید ادمین با اجازه‌ی «دعوت با لینک» باشد.')
    return true
  }
  if (cmd === 'streak' || cmd === 'streaks') {
    if (await groupOnly()) return true
    const rows = (await d.prepare('SELECT uid, MAX(n) AS n, GROUP_CONCAT(DISTINCT CAST((at + 12600) / 86400 AS INTEGER)) AS ds FROM gmsg WHERE chat = ? AND at > ? AND bot = 0' + (cmd === 'streak' ? ' AND uid = ?' : '') + ' GROUP BY uid').bind(...[chat, now() - 60 * 86400].concat(cmd === 'streak' ? [u.id] : [])).all().catch(() => ({ results: [] }))).results || []
    const today = day(now()), streak = ds => { const s = new Set(String(ds || '').split(',').map(Number)); let k = s.has(today) ? today : today - 1, n = 0; while (s.has(k)) { n++; k-- } return n }
    if (cmd === 'streak') { const n = rows.length ? streak(rows[0].ds) : 0; await say(env, m, n ? `🔥 ${link(u)}: <b>${fa(n)} روز پشت سر هم</b> در این گروه نوشته‌ای${n >= 7 ? ' — عالی!' : ''}\nفردا هم بنویس تا شعله خاموش نشود. جدول: /streaks` : '🔥 هنوز شعله‌ای نداری؛ امروز بنویس و فردا هم، تا شروع شود.'); return true }
    const l = rows.map(x => [x, streak(x.ds)]).filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 15)
    await say(env, m, l.length ? '🔥 <b>شعله‌های گروه</b> (روزهای پشت سر هم)\n\n' + l.map(([x, n], i) => `${['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'} ${esc(x.n)} — ${fa(n)} روز`).join('\n') : '🔥 هنوز کسی دو روز پشت سر هم ننوشته.')
    return true
  }
  if (cmd === 'city') {
    if (await groupOnly()) return true
    const c = norm(arg).slice(0, 24)
    if (!c) { const r = await d.prepare('SELECT city FROM ucity WHERE chat = ? AND uid = ?').bind(chat, u.id).first(); await say(env, m, r ? `🏙 شهرت: ${esc(r.city)} · برداشتن: <code>/city off</code>` : '🏙 بنویس <code>/city شیراز</code> تا اگر کسی پرسید «کی شیرازیه؟» صدایت بزنند. (اختیاری)'); return true }
    if (/^(off|حذف|خاموش)$/.test(c)) { await d.prepare('DELETE FROM ucity WHERE chat = ? AND uid = ?').bind(chat, u.id).run(); await say(env, m, '🏙 شهرت برداشته شد.'); return true }
    await d.prepare('INSERT OR REPLACE INTO ucity (chat, uid, n, city) VALUES (?, ?, ?, ?)').bind(chat, u.id, String(u.first_name || '').slice(0, 30), c).run()
    const k = (await d.prepare('SELECT COUNT(*) AS n FROM ucity WHERE chat = ? AND city = ?').bind(chat, c).first() || {}).n || 1
    await say(env, m, `🏙 ثبت شد: ${esc(c)} (${fa(k)} نفر از ${esc(c)} در این گروه)\n«کی ${esc(c)}یه؟» یا <code>/from ${esc(c)}</code>`)
    return true
  }
  if (cmd === 'from' || cmd === 'fromq') {
    if (priv) return false
    let c = norm(arg).replace(/ی$/, '')
    if (!c) { const r = (await d.prepare('SELECT city, COUNT(*) AS n FROM ucity WHERE chat = ? GROUP BY city ORDER BY n DESC LIMIT 25').bind(chat).all()).results || []; await say(env, m, r.length ? '🏙 <b>اهل کجاییم؟</b>\n' + r.map(x => `• ${esc(x.city)}: ${fa(x.n)}`).join('\n') + '\n\nشهر خودت: <code>/city شیراز</code>' : '🏙 هنوز کسی شهرش را نگفته. <code>/city شیراز</code>'); return true }
    let rows = (await d.prepare('SELECT uid, n, city FROM ucity WHERE chat = ? AND (city = ? OR city = ?) LIMIT 30').bind(chat, c, c + 'ی').all()).results || []
    if (!rows.length) { if (cmd === 'fromq') return false; await say(env, m, `🏙 کسی از ${esc(c)} شهرش را ثبت نکرده.`); return true }
    if (await rlOver('from:' + chat + ':' + c, 2, 600)) { await say(env, m, '⏳ همین تازگی صدا زده شدند.'); return true }
    await say(env, m, `🏙 <b>${esc(rows[0].city)}</b> — ${esc(u.first_name || '')} صدایتان می‌زند:\n` + rows.map(x => link({ id: x.uid, first_name: x.n })).join('، '))
    return true
  }
  if (cmd === 'provinces') {
    if (await groupOnly()) return true
    if (/^(stop|پایان)$/.test(arg)) { await drop(env, 'pv' + chat); await say(env, m, '🛑 بازی استان تمام شد.'); return true }
    await provNext(env, chat, { round: 0, max: 10, pts: {}, used: [] }); return true
  }
  if (cmd === 'song') {
    if (await groupOnly()) return true
    if (!arg) { await say(env, m, '📻 <b>رادیوی گروه</b>: <code>/song اسم آهنگ — خواننده</code> پیشنهاد بده؛ بقیه با 👍 رأی می‌دهند. فهرست هفته: /playlist'); return true }
    const c = await d.prepare('SELECT COUNT(*) AS n FROM gsong WHERE chat = ? AND at > ?').bind(chat, now() - 7 * 86400).first()
    if (c && c.n >= 60) { await say(env, m, 'فهرست این هفته پر است (۶۰ آهنگ).'); return true }
    const r = await d.prepare('INSERT INTO gsong (chat, uid, n, t, at) VALUES (?, ?, ?, ?, ?)').bind(chat, u.id, String(u.first_name || '').slice(0, 30), arg.slice(0, 80), now()).run()
    const id = r && r.meta ? r.meta.last_row_id : 0
    await say(env, m, `📻 «${esc(arg.slice(0, 80))}» به رادیوی گروه اضافه شد.`, [[B('👍 رأی', 'cm:sv:' + id), B('📋 فهرست هفته', 'cm:pl')]])
    return true
  }
  if (cmd === 'playlist') {
    if (await groupOnly()) return true
    await say(env, m, await playlistText(d, chat)); return true
  }
  if (cmd === 'story') {
    if (await groupOnly()) return true
    const rows = (await d.prepare('SELECT n, t FROM gstory WHERE chat = ? ORDER BY at').bind(chat).all()).results || []
    if (/^(end|پایان|تمام)$/.test(arg)) {
      if (rows.length < 3) { await say(env, m, '📖 داستان هنوز کوتاه است (دست‌کم ۳ جمله).'); return true }
      if (await rlOver('story:' + chat, 3, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
      await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
      const a = await ai(env, 'Turn these sentences, written one by one by members of a Persian Telegram group, into one short funny story in Persian (max 12 lines), keeping every idea, with a title. Keep it friendly.', rows.map(x => x.t).join('\n'), 900)
      await d.prepare('DELETE FROM gstory WHERE chat = ?').bind(chat).run()
      await say(env, m, `📖 <b>داستان گروه</b> (نویسندگان: ${esc([...new Set(rows.map(x => x.n))].join('، ').slice(0, 300))})\n\n` + esc((a || rows.map(x => x.t).join(' ')).slice(0, 3500)) + '\n\nداستان تازه: <code>/story جمله‌ی اول</code>')
      return true
    }
    if (!arg) { await say(env, m, rows.length ? '📖 <b>داستان تا اینجا</b>\n\n' + rows.map(x => esc(x.t)).join(' ') + '\n\nادامه: <code>/story جمله‌ات</code> · پایان: <code>/story end</code>' : '📖 <b>داستان گروهی</b>: هر کس یک جمله: <code>/story یک روز یک گربه…</code> — آخر هم /story end تا ربات داستان را مرتب کند.'); return true }
    if (rows.length >= 60) { await say(env, m, 'داستان بلند شد؛ /story end بزنید.'); return true }
    await d.prepare('INSERT INTO gstory (chat, uid, n, t, at) VALUES (?, ?, ?, ?, ?)').bind(chat, u.id, String(u.first_name || '').slice(0, 30), arg.slice(0, 200), now()).run()
    await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '✍' }] })
    return true
  }
  if (cmd === 'plant') { if (await groupOnly()) return true; await say(env, m, await plantText(env, chat)); return true }
  if (cmd === 'invoice') { const t = invoice(arg, u.first_name || ''); await say(env, m, t || '🧾 بنویس: «فاکتور: ۲ کفش ۸۰۰ هزار، ۱ جوراب ۵۰ هزار» (تعداد، اسم، قیمت هر عدد)'); return true }
  if (cmd === 'tripplan') {
    if (await rlOver('trip:' + chat, 10, 3600)) { await say(env, m, '⏳ کمی بعد.'); return true }
    await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' })
    const a = await ai(env, 'Plan a trip in Persian for an Iranian traveller: a short day-by-day plan (morning/afternoon/evening), a packing list in one line, and rough costs in toman as ranges (say they are estimates). Short lines with emoji. No politics.', arg, 1200)
    await say(env, m, a ? '🧳 <b>برنامه‌ی سفر</b>\n\n' + esc(a.slice(0, 3600)) + '\n\n<i>هزینه‌ها تقریبی‌اند. چک‌لیست تیک‌دار: /trip</i>' : 'الان نشد؛ دوباره بزن.')
    return true
  }
  if (cmd === 'aboutme') {
    if (priv) { await say(env, m, 'این را در گروه بپرس تا از پیام‌هایت در همان گروه بگویم.'); return true }
    if (await rlOver('aboutme:' + u.id, 2, 86400)) { await say(env, m, '⏳ روزی دو بار.'); return true }
    const mine = (await memRead(chat, env, 400)).filter(x => x.u === u.id && x.t).slice(-80)
    if (mine.length < 15) { await say(env, m, 'هنوز کم نوشته‌ای که چیزی بگویم 🙂'); return true }
    const a = await ai(env, 'From these messages one person wrote in a Telegram group, write a short, kind and funny Persian «کارت شخصیت» for that person only: their vibe in 2 words, 3 playful traits with emoji, their typical topics, and one funny title. Never mention anything private, health, religion or politics. Max 8 lines.', mine.map(x => x.t).join('\n'), 500)
    const r = a ? await dm(env, u.id, `🪞 <b>تو در «${esc(m.chat.title || 'گروه')}»</b>\n\n${esc(a.slice(0, 2000))}\n\n<i>فقط برای خودت فرستاده شد.</i>`) : null
    await say(env, m, r && r.ok ? '🪞 کارتت در پیوی ربات است؛ فقط خودت می‌بینی.' : '🪞 اول ربات را در پیوی استارت کن (@v2fallbot) و دوباره بپرس.')
    return true
  }
  if (cmd === 'w3link' || cmd === 'r10link' || cmd === 'mywords' || cmd === 'myscore') {
    const k = cmd === 'w3link' || cmd === 'mywords' ? 'w3' : 'r10'
    if (!priv) { await say(env, m, 'این را در پیوی ربات بزن: @' + BOT); return true }
    let row = await d.prepare('SELECT code FROM plink WHERE uid = ? AND k = ?').bind(u.id, k).first()
    if (!row) { const code = Math.random().toString(36).slice(2, 10); await d.prepare('INSERT INTO plink (code, uid, k) VALUES (?, ?, ?)').bind(code, u.id, k).run(); row = { code } }
    const url = `https://t.me/${BOT}?start=${k}_${row.code}`
    const res = await resultText(d, u.id, k)
    await say(env, m, (k === 'w3' ? `🔮 <b>دیگران درباره‌ی من چه می‌گویند؟</b>\nاین لینک را در بیو، کانال یا گروه‌هایت بگذار؛ هر کس سه کلمه درباره‌ات می‌نویسد، بی‌نام:\n${url}` : `🔟 <b>به من نمره بده</b>\nاین لینک را بگذار؛ هر کس از ۱ تا ۱۰ بی‌نام نمره می‌دهد:\n${url}`) + '\n\n' + res)
    return true
  }
  return false
}
async function playlistText(d, chat) {
  const r = (await d.prepare('SELECT t, n, v FROM gsong WHERE chat = ? AND at > ? ORDER BY v DESC, at LIMIT 25').bind(chat, now() - 7 * 86400).all()).results || []
  return r.length ? '📻 <b>رادیوی گروه — این هفته</b>\n\n' + r.map((x, i) => `${fa(i + 1)}. ${esc(x.t)}${x.v ? ' · 👍' + fa(x.v) : ''} <i>(${esc(x.n)})</i>`).join('\n') : '📻 این هفته هنوز آهنگی پیشنهاد نشده. <code>/song اسم آهنگ</code>'
}
async function resultText(d, uid, k) {
  if (k === 'w3') {
    const r = (await d.prepare("SELECT w, COUNT(*) AS n FROM pword WHERE owner = ? AND k = 'w3' GROUP BY w ORDER BY n DESC LIMIT 20").bind(uid).all()).results || []
    const tot = (await d.prepare("SELECT COUNT(DISTINCT by) AS n FROM pword WHERE owner = ? AND k = 'w3'").bind(uid).first() || {}).n || 0
    return r.length ? `<b>تا الان ${fa(tot)} نفر نوشته‌اند:</b>\n` + r.map(x => `${x.n >= 3 ? '🔥' : x.n === 2 ? '✨' : '•'} ${esc(x.w)}${x.n > 1 ? ' ×' + fa(x.n) : ''}`).join('\n') : 'هنوز کسی چیزی ننوشته.'
  }
  const r = (await d.prepare("SELECT w, COUNT(*) AS n FROM pword WHERE owner = ? AND k = 'r10' GROUP BY w").bind(uid).all()).results || []
  const tot = r.reduce((a, x) => a + x.n, 0); if (!tot) return 'هنوز کسی نمره نداده.'
  const avg = r.reduce((a, x) => a + (+x.w) * x.n, 0) / tot
  const hist = Array.from({ length: 10 }, (_, i) => (r.find(x => +x.w === i + 1) || { n: 0 }).n)
  return `<b>میانگین: ${fa(+avg.toFixed(1))} از ۱۰</b> (${fa(tot)} نفر)\n` + hist.map((n, i) => `${fa(i + 1).padStart(2, ' ')} ${'▇'.repeat(Math.round(n / Math.max(...hist) * 12)) || '·'} ${n ? fa(n) : ''}`).reverse().join('\n')
}

// private: /start w3_<code> · /start r10_<code>, then the words
export async function commPrivate(ctx, m) {
  const { env } = ctx, uid = m.from && m.from.id, text = String(m.text || '').trim(); if (!uid) return false
  const st = /^\/start\s+(w3|r10)_([a-z0-9]{6,12})$/.exec(text)
  const d = env.STATS && env.STATS.prepare ? await db(env) : null; if (!d) return false
  if (st) {
    const row = await d.prepare('SELECT uid FROM plink WHERE code = ? AND k = ?').bind(st[2], st[1]).first()
    if (!row) { await dm(env, uid, 'این لینک دیگر کار نمی‌کند.'); return true }
    if (row.uid === uid) { await commCmd(ctx, m, st[1] === 'w3' ? 'mywords' : 'myscore', ''); return true }
    if (st[1] === 'r10') { await dm(env, uid, '🔟 از ۱ تا ۱۰ چه نمره‌ای می‌دهی؟ (بی‌نام)', [[1, 2, 3, 4, 5].map(n => B(fa(n), `cm:r:${st[2]}:${n}`)), [6, 7, 8, 9, 10].map(n => B(fa(n), `cm:r:${st[2]}:${n}`))]); return true }
    await d.prepare('INSERT OR REPLACE INTO pstate (uid, owner, k, at) VALUES (?, ?, ?, ?)').bind(uid, row.uid, 'w3', now()).run()
    await dm(env, uid, '🔮 سه کلمه درباره‌ی صاحب این لینک بنویس (با فاصله یا «،» جدا کن). اسمت به او نشان داده نمی‌شود.\nفقط کلمه‌های مهربان یا بامزه؛ فحش ثبت نمی‌شود.')
    return true
  }
  if (!text || text.startsWith('/')) return false
  const ps = await d.prepare('SELECT owner, k, at FROM pstate WHERE uid = ?').bind(uid).first()
  if (!ps || now() - ps.at > 1800) return false
  await d.prepare('DELETE FROM pstate WHERE uid = ?').bind(uid).run()
  const words = text.split(/[،,\s]+/).map(w => w.replace(/[^\p{L}\p{N}‌]/gu, '').slice(0, 20)).filter(w => w.length >= 2 && !BAD.test(w)).slice(0, 3)
  if (!words.length) { await dm(env, uid, 'کلمه‌ای ثبت نشد.'); return true }
  await d.prepare("DELETE FROM pword WHERE owner = ? AND k = 'w3' AND by = ?").bind(ps.owner, uid).run()
  await d.batch(words.map(w => d.prepare("INSERT INTO pword (owner, k, w, by, at) VALUES (?, 'w3', ?, ?, ?)").bind(ps.owner, w, uid, now())))
  await dm(env, uid, '✅ ثبت شد، بی‌نام. لینک خودت را هم بساز: «لینک سه کلمه»')
  if (!(await rlOver('w3n:' + ps.owner, 1, 1800))) await dm(env, ps.owner, '🔮 یک نفر سه کلمه درباره‌ات نوشت! ببین: «لینک سه کلمه»')
  return true
}
const BAD = /^(کس.*|کیر.*|کون.*|جنده.*|حرومزاده|گاو|خر|احمق|عوضی|بیشعور|کثافت|سگ|آشغال|اشغال|لاشی|بی ?ناموس)$/

export async function commCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'cm') return false
  const { env } = ctx, d = await db(env), msg = c.message, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!d || !msg) return ans(), true
  if (p[1] === 'r') {
    const row = await d.prepare("SELECT uid FROM plink WHERE code = ? AND k = 'r10'").bind(p[2]).first(); if (!row) return ans('این لینک دیگر کار نمی‌کند.'), true
    if (row.uid === c.from.id) return ans('به خودت نمی‌شود 🙂'), true
    await d.prepare("DELETE FROM pword WHERE owner = ? AND k = 'r10' AND by = ?").bind(row.uid, c.from.id).run()
    await d.prepare("INSERT INTO pword (owner, k, w, by, at) VALUES (?, 'r10', ?, ?, ?)").bind(row.uid, String(+p[3]), c.from.id, now()).run()
    await ans('✅ ثبت شد'); await call(env, 'editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, text: `✅ نمره‌ی ${fa(+p[3])} بی‌نام ثبت شد. لینک خودت: «لینک نمره بده»` })
    if (!(await rlOver('r10n:' + row.uid, 1, 1800))) await dm(env, row.uid, '🔟 یک نفر به تو نمره داد! ببین: «لینک نمره بده»')
    return true
  }
  if (p[1] === 'sv') {
    const id = +p[2], r = await d.prepare('SELECT voters FROM gsong WHERE id = ? AND chat = ?').bind(id, msg.chat.id).first(); if (!r) return ans(), true
    if (String(r.voters).split(',').includes(String(c.from.id))) return ans('قبلاً رأی دادی'), true
    await d.prepare("UPDATE gsong SET v = v + 1, voters = voters || ',' || ? WHERE id = ?").bind(String(c.from.id), id).run(); await ans('👍'); return true
  }
  if (p[1] === 'pl') { await ans(); await call(env, 'sendMessage', { chat_id: msg.chat.id, parse_mode: 'HTML', text: await playlistText(d, msg.chat.id) }); return true }
  if (p[1] === 'pvs') { const s = await load(env, 'pv' + msg.chat.id); await ans(); if (!s || !s.cur) return true; await call(env, 'sendMessage', { chat_id: msg.chat.id, parse_mode: 'HTML', text: `⏭ ${esc(s.cur[0])} در استان <b>${esc(s.cur[1])}</b> است.` }); s.cur = null; if (s.round >= s.max) { await provEnd(env, msg.chat.id, s); await drop(env, 'pv' + msg.chat.id) } else await provNext(env, msg.chat.id, s); return true }
  await ans(); return true
}

// group messages: answers to the province game
export async function commMsg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, t = norm(m.text || '').replace(/^استان /, '')
  if (!t || t.length > 30 || t.startsWith('/')) return false
  const s0 = await load(env, 'pv' + chat); if (!s0 || !s0.cur || norm(s0.cur[1]) !== t) return false
  const { s, r } = await mutate(env, 'pv' + chat, s => { if (!s.cur || norm(s.cur[1]) !== t) return false; s.pts[u.id] = [String(u.first_name || '').slice(0, 18), ((s.pts[u.id] || [])[1] || 0) + 1]; const c = s.cur; s.cur = null; return c })
  if (!r || r === 'busy') return false
  await addPts(env, chat, [[u.id, String(u.first_name || '').slice(0, 18), 1]], 'provinces')
  await call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `✅ <b>${esc(u.first_name || '')}</b>: ${esc(r[0])} ← ${esc(r[1])}` })
  if (s.round >= s.max) { await provEnd(env, chat, s); await drop(env, 'pv' + chat) } else await provNext(env, chat, s)
  return true
}
