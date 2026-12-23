// 🎮 Round 32 games:
//  «اسم فامیل» (/esmfamil)  — a letter; everyone answers «اسم، فامیل، شهر، حیوان، غذا، اشیا» in one message; 60 s; unique answers score more
//  «بیست سؤالی» (/twenty)   — the bot thinks of something; yes/no questions; 20 tries
//  «دوئل» (reply, /duel)    — five quick quiz questions between two people
//  «بینگو» (/bingo)         — cards in private, numbers drawn every few seconds, the first full row wins
//  «شخصیت شاهنامه»          — a fun three-question test with a result card
//  «کارآگاه» (/detective)   — a short mystery with three clues; the group names the culprit
//  «حدس عدد» (/number)      — 1–100, «بالاتر / پایین‌تر»
//  «تیم کشی» (/teams)       — the active members split into two random teams
//  «جمله سازی»              — three random words; the best sentence by ❤️
//  «پانتومیم صوتی»           — the bot DMs one member a sound to make in a voice note; the group guesses
import { runChain } from './llm.js'
import { rlOver } from './rl.js'
import { load, save, mutate, drop, addPts, later } from './games.js'
import { QB as QUIZ } from './quizbank.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
const pick = a => a[Math.floor(Math.random() * a.length)]
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const norm = t => String(t || '').trim().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u200c\u200d]/g, '').replace(/\s+/g, ' ').toLowerCase()
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
const nm = u => String((u && (u.first_name || u.username)) || '').slice(0, 20)
const B = (text, data) => ({ text, callback_data: data })
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null }
}
const post = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const MED = ['🥇', '🥈', '🥉']
const table = pts => Object.entries(pts).sort((a, b) => b[1][1] - a[1][1]).map(([, [n, p]], i) => `${MED[i] || fa(i + 1) + '.'} ${esc(n)} — ${fa(p)}`).join('\n')

const LETTERS = 'ابپتجچحخدرزسشصطعغفقکگلمنوهی'.split('')
const CATS = ['اسم', 'فامیل', 'شهر', 'حیوان', 'غذا', 'اشیا']
const TWENTY = ['فیل', 'یخچال', 'هواپیما', 'گوجه', 'زرافه', 'مداد', 'ساعت', 'چتر', 'دوچرخه', 'پنگوئن', 'تلویزیون', 'سیب', 'کتاب', 'عینک', 'موبایل', 'گربه', 'پیتزا', 'آسانسور', 'قطار', 'ماه', 'درخت', 'کلید', 'بستنی', 'شتر', 'فوتبال', 'پروانه', 'آینه', 'چای', 'کفش', 'باران']
const SHAH = [['رستم', 'نیرومند و قابل‌اعتماد؛ همه روی تو حساب می‌کنند 💪'], ['سیمرغ', 'دانا و آرام؛ کمک‌کننده‌ی بی‌ادعا 🦅'], ['تهمینه', 'شجاع و صادق؛ دلت را دنبال می‌کنی 💫'], ['زال', 'متفاوت و خردمند؛ از تنهایی قوی بیرون آمدی 🤍'], ['کاوه آهنگر', 'عدالت‌خواه؛ کنار مردم می‌ایستی ⚒️'], ['سیاوش', 'پاک و بااصول؛ از آتش هم سربلند بیرون می‌آیی 🔥'], ['گردآفرید', 'زرنگ و جسور؛ هیچ‌کس دستت نمی‌گیرد 🛡️'], ['فریدون', 'رهبر مهربان؛ آدم‌ها را دور هم جمع می‌کنی 👑']]
const SHAH_Q = [['آخر هفته ترجیح می‌دی…', ['🏔 کوه و طبیعت', '📚 کتاب و آرامش', '🎉 دورهمی شلوغ']], ['وقتی دعوا می‌شه تو…', ['🛡 وسط می‌ری آشتی بدی', '🗡 طرف حق رو می‌گیری', '🌙 کنار می‌کشی و فکر می‌کنی']], ['بزرگ‌ترین ترست…', ['⏳ وقت تلف کردن', '💔 از دست دادن عزیزان', '🔗 محدود شدن']]]
const MYST = [['چه کسی کیک تولد را خورد؟', ['علی', 'سارا', 'رضا'], ['روی لباس یکی خامه‌ی سفید بود، ولی کیک شکلاتی بود.', 'سارا تمام عصر بیرون بود و رسید پارکینگ دارد.', 'رضا گفت «اصلاً کیک توت‌فرنگی دوست ندارم» در حالی که کسی نگفته بود کیک چی بوده.'], 'رضا', 'فقط کسی که کیک را دیده می‌دانست توت‌فرنگی بوده.'],
  ['چه کسی گلدان را شکست؟', ['مینا', 'بهرام', 'نگار'], ['مینا قدش به طاقچه نمی‌رسد.', 'بهرام از صبح سر کار بود و پیام‌هایش ساعت دارد.', 'جای کفش ورزشی سایز ۳۸ کنار گلدان بود؛ نگار سایز ۳۸ می‌پوشد.'], 'نگار', 'رد کفش و دسترسی به طاقچه.'],
  ['چه کسی رمز وای‌فای را عوض کرد؟', ['کامران', 'لیلا', 'امید'], ['روتر فقط با گوشی‌ای که از قبل وصل بوده باز می‌شود.', 'گوشی لیلا از دیشب خراب است.', 'امید رمز جدید را بدون پرسیدن می‌دانست ولی کامران نه.'], 'امید', 'فقط کسی که رمز را عوض کرده، رمز تازه را می‌دانست.'],
  ['چه کسی پیام ناشناس را فرستاد؟', ['پری', 'سهیل', 'نیما'], ['پیام ساعت ۳ شب آمد.', 'سهیل ساعت ۱۰ خوابید و گوشی‌اش شارژ نداشت.', 'پری همیشه «میشه» را «می‌شود» می‌نویسد، مثل همان پیام؛ نیما همیشه «میشه» می‌نویسد.'], 'پری', 'سبک نوشتن و ساعت.']]
const WORDS3 = ['چتر', 'زرافه', 'قطار', 'بستنی', 'کوه', 'موبایل', 'مادربزرگ', 'دزد', 'ماه', 'فوتبال', 'کتاب', 'آشپزخانه', 'گربه', 'رادیو', 'باران', 'عروسی', 'امتحان', 'تاکسی', 'شیرینی', 'دریا', 'پنکه', 'جادوگر', 'کلید', 'ساعت']
const SOUNDS = ['صدای گربه‌ای که گرسنه است', 'صدای قطار', 'صدای کتری جوش', 'صدای مرغ بعد از تخم گذاشتن', 'صدای موتور سیکلت', 'صدای بچه‌ای که بستنی می‌خواهد', 'صدای باد در زمستان', 'صدای خروس صبح', 'صدای آژیر آمبولانس', 'صدای مگس مزاحم', 'صدای اسب', 'صدای آدامس باد کردن']

export const NEXT_CMDS = ['esmfamil', 'twenty', 'duel', 'bingo', 'detective', 'number', 'teams']
export function nextWord(t) {
  t = String(t || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  const map = [[/^اسم ?فامیل$/, 'esmfamil'], [/^(بیست|۲۰|20) ?سوالی$|^(بیست|۲۰|20) ?سؤالی$/, 'twenty'], [/^دوئل$/, 'duel'], [/^بینگو$/, 'bingo'], [/^(شخصیت|تست) شاهنامه$|^کدوم شخصیت شاهنامه ام[؟?]*$/, 'shah'], [/^کارآگاه$|^کاراگاه$/, 'detective'], [/^حدس عدد$/, 'number'], [/^تیم ?کشی$/, 'teams'], [/^جمله ?سازی$/, 'sentence'], [/^پانتومیم ?(صوتی)?$/, 'panto']]
  for (const [r, k] of map) if (r.test(t)) return k
  return ''
}

export async function nextCmd(ctx, m, cmd, arg) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, priv = m.chat.type === 'private'
  arg = String(arg || '').trim()
  if (priv && cmd !== 'shah') { await post(env, chat, 'این بازی گروهی است؛ در گروه بزن.'); return true }
  if (cmd === 'esmfamil') {
    const s0 = await load(env, 'ef' + chat); if (s0 && Date.now() - s0.at < 75000) { await post(env, chat, 'یک دور در جریان است.'); return true }
    const L = pick(LETTERS), s = { L, at: Date.now(), ans: {} }
    await save(env, 'ef' + chat, s)
    await post(env, chat, `🔤 <b>اسم فامیل</b> — حرف: <b>«${L}»</b>\n\nدر <b>یک پیام</b> و به همین ترتیب بنویس (با «،» جدا کن):\n${CATS.join('، ')}\n\nمثال برای «ب»: بهار، بهرامی، بوشهر، ببر، باقالی‌پلو، بشقاب\n⏱ ۶۰ ثانیه! جواب تکراری کمتر امتیاز دارد.`)
    later(ctx, { g: 'nxef', chat }, Date.now() + 60000)
    return true
  }
  if (cmd === 'twenty') {
    const s0 = await load(env, 'tw' + chat); if (s0 && s0.left > 0) { await post(env, chat, `🤔 هنوز چیزی را که در ذهنم است پیدا نکرده‌اید (${fa(s0.left)} سؤال مانده). /twenty stop برای پایان.`); return true }
    if (/^(stop|پایان)$/.test(arg)) { const s = await load(env, 'tw' + chat); await drop(env, 'tw' + chat); await post(env, chat, s ? `🛑 جواب «${s.w}» بود.` : 'بازی‌ای نیست.'); return true }
    await save(env, 'tw' + chat, { w: pick(TWENTY), left: 20, at: Date.now() })
    await post(env, chat, '🤔 <b>بیست سؤالی</b>\nیک چیز در ذهنم است (حیوان، خوراکی یا وسیله). با سؤال بله/نه پیدایش کنید؛ ۲۰ سؤال فرصت دارید.\nسؤال را با «؟» تمام کنید، مثلاً «زنده است؟». حدس: «جواب: فیل»')
    return true
  }
  if (cmd === 'duel') {
    const o = m.reply_to_message && m.reply_to_message.from && !m.reply_to_message.from.is_bot && m.reply_to_message.from.id !== u.id ? m.reply_to_message.from : null
    if (!o) { await post(env, chat, '⚔️ روی پیام حریفت ریپلای کن و بنویس «دوئل».', null, rp(m)); return true }
    const qs = shuffle((QUIZ || []).filter(q => Array.isArray(q) && q.length >= 5).slice()).slice(0, 5)
    const s = { a: [u.id, nm(u)], b: [o.id, nm(o)], qs, i: 0, sc: { [u.id]: 0, [o.id]: 0 }, done: {} }
    await save(env, 'du' + chat, s); await duelQ(env, chat, s)
    return true
  }
  if (cmd === 'bingo') {
    const s0 = await load(env, 'bg' + chat); if (s0 && !s0.over && Date.now() - s0.at < 600000) { await post(env, chat, 'یک بینگو در جریان است.'); return true }
    await save(env, 'bg' + chat, { at: Date.now(), cards: {}, drawn: [], over: false })
    const r = await post(env, chat, '🎱 <b>بینگو</b>\n«کارت بگیر» را بزن تا کارتت در پیوی بیاید (ربات را استارت کرده باش). ۴۵ ثانیه بعد عددها درمی‌آیند؛ هر کس اول یک ردیف (افقی) کامل کند برنده است.', [[B('🎫 کارت بگیر', 'nx:bc')]])
    if (r && r.ok) later(ctx, { g: 'nxbg', chat }, Date.now() + 45000)
    return true
  }
  if (cmd === 'shah') { await shahQ(env, chat, 0, [], m); return true }
  if (cmd === 'detective') {
    const k = Math.floor(Math.random() * MYST.length), s = { k, at: Date.now(), tried: [] }, x = MYST[k]
    await save(env, 'dt' + chat, s)
    await post(env, chat, `🕵️ <b>کارآگاه</b>: ${x[0]}\nمظنون‌ها: ${x[1].join('، ')}\n\n🔎 سرنخ‌ها:\n` + x[2].map((c, i) => `${fa(i + 1)}. ${c}`).join('\n') + '\n\nهر کس یک بار رأی می‌دهد:', [x[1].map(n => B(n, 'nx:dt:' + n))])
    return true
  }
  if (cmd === 'number') {
    await save(env, 'nm' + chat, { n: 1 + Math.floor(Math.random() * 100), tries: 0, at: Date.now() })
    await post(env, chat, '🔢 <b>حدس عدد</b>: یک عدد بین ۱ تا ۱۰۰ انتخاب کردم. عدد بفرستید!')
    return true
  }
  if (cmd === 'teams') {
    const d = env.STATS; let rows = []
    try { rows = ((await d.prepare('SELECT uid, MAX(n) AS n FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY uid ORDER BY MAX(at) DESC LIMIT 30').bind(chat, Math.floor(Date.now() / 1000) - 3 * 86400).all()).results) || [] } catch (e) {}
    if (rows.length < 4) { await post(env, chat, '👥 دست‌کم ۴ نفر باید در سه روز اخیر حرف زده باشند.'); return true }
    const l = shuffle(rows.slice()), h = Math.ceil(l.length / 2)
    await post(env, chat, `👥 <b>تیم‌کشی</b>\n\n🔴 تیم قرمز: ${l.slice(0, h).map(x => esc(x.n)).join('، ')}\n\n🔵 تیم آبی: ${l.slice(h).map(x => esc(x.n)).join('، ')}\n\nحالا یک بازی بزنید: /quiz یا «اسم فامیل»`)
    return true
  }
  if (cmd === 'sentence') {
    const w = shuffle(WORDS3.slice()).slice(0, 3)
    await post(env, chat, `✍️ <b>جمله‌سازی</b>\nبا این سه کلمه یک جمله‌ی خنده‌دار بساز:\n<b>${w.join(' · ')}</b>\n\nبهترین جمله با ❤️ بیشتر برنده است.`)
    return true
  }
  if (cmd === 'panto') {
    const snd = pick(SOUNDS), r = await call(env, 'sendMessage', { chat_id: u.id, text: `🎙 پانتومیم صوتی: این را با ویس در گروه دربیاور (بدون گفتن اسمش): «${snd}»` })
    if (!r || !r.ok) { await post(env, chat, '🎙 اول ربات را در پیوی استارت کن.'); return true }
    await save(env, 'pt' + chat, { w: snd, by: u.id, n: nm(u), at: Date.now() })
    await post(env, chat, `🎙 <b>پانتومیم صوتی</b>: ${esc(nm(u))} یک صدا در پیوی گرفت و با ویس درمی‌آورد. حدس بزنید چه صدایی است! (جواب را بنویسید؛ ${esc(nm(u))} با ریپلای «آره» تأیید می‌کند)`)
    return true
  }
  return false
}

async function efEnd(env, chat) {
  const s = await load(env, 'ef' + chat); if (!s || s.over) return
  await drop(env, 'ef' + chat)
  const people = Object.entries(s.ans); if (!people.length) { await post(env, chat, `⏱ وقت تمام شد؛ کسی برای «${s.L}» جواب نداد 😅`); return }
  const count = CATS.map((_, i) => { const c = {}; for (const [, a] of people) { const w = a[1][i]; if (w) c[w] = (c[w] || 0) + 1 } return c })
  const pts = {}
  for (const [id, a] of people) { let p = 0; a[1].forEach((w, i) => { if (w) p += count[i][w] > 1 ? 5 : 10 }); pts[id] = [a[0], p] }
  await addPts(env, chat, Object.entries(pts).map(([id, v]) => [+id, v[0], v[1]]), 'esmfamil')
  await post(env, chat, `🏁 <b>اسم فامیل «${s.L}»</b>\n\n` + people.map(([, a]) => `<b>${esc(a[0])}</b>: ${a[1].map((w, i) => w ? esc(w) : '—').join('، ')}`).join('\n') + `\n\n${table(pts)}\n\n(جواب یکتا ۱۰، تکراری ۵) · دور بعد: «اسم فامیل»`)
}
async function duelQ(env, chat, s) {
  const q = s.qs[s.i]; if (!q) return
  const opts = shuffle([q[3]].concat(q.slice(4, 7)).filter(Boolean)); s.ans = opts.indexOf(q[3]); s.done = {}; s.qat = Date.now()
  await save(env, 'du' + chat, s)
  await post(env, chat, `⚔️ <b>دوئل</b> ${esc(s.a[1])} 🆚 ${esc(s.b[1])} — سؤال ${fa(s.i + 1)} از ۵\n\n${esc(q[2])}`, [opts.slice(0, 2).map((o, i) => B(String(o).slice(0, 30), 'nx:du:' + i)), opts.slice(2, 4).map((o, i) => B(String(o).slice(0, 30), 'nx:du:' + (i + 2)))])
}
// one bingo step per timer: draw a number, check the cards, schedule the next
async function bingoStep(ctx, chat) {
  const env = ctx.env
  const { s } = await mutate(env, 'bg' + chat, s => { if (s.over) return false; if (!s.pool) { s.pool = shuffle(Array.from({ length: 50 }, (_, i) => i + 1)) } s.drawn.push(s.pool[s.drawn.length]) })
  if (!s || s.over) return
  if (!Object.keys(s.cards).length) { await drop(env, 'bg' + chat); await post(env, chat, '🎱 کسی کارت نگرفت؛ بینگو لغو شد.'); return }
  const win = Object.entries(s.cards).find(([, c]) => c[1].some(row => row.every(n => s.drawn.includes(n))))
  if (s.drawn.length === 1 || s.drawn.length % 4 === 0 || win) await post(env, chat, '🎱 ' + s.drawn.map(n => fa(n)).join(' · '))
  if (win) { await drop(env, 'bg' + chat); await addPts(env, chat, [[+win[0], win[1][0], 10]], 'bingo'); await post(env, chat, `🎉 <b>بینگو!</b> ${esc(win[1][0])} یک ردیف کامل کرد: ${win[1][1].find(row => row.every(n => s.drawn.includes(n))).map(n => fa(n)).join(' · ')} (+۱۰)`); return }
  if (s.drawn.length >= 45) { await drop(env, 'bg' + chat); await post(env, chat, '🎱 عددها تمام شد و کسی کامل نکرد!'); return }
  later(ctx, { g: 'nxbg', chat }, Date.now() + 4000)
}
export async function nextTick(ctx, job) {
  if (job.g === 'nxef') return efEnd(ctx.env, job.chat)
  if (job.g === 'nxbg') return bingoStep(ctx, job.chat)
  if (/^nxn5/.test(job.g)) { const x = await import('./gnext5.js'); return x.n5Tick(ctx, job) }
  if (/^nxn4/.test(job.g)) { const x = await import('./gnext4.js'); return x.n4Tick(ctx, job) }
  if (/^nxn3/.test(job.g)) { const x = await import('./gnext3.js'); return x.n3Tick(ctx, job) }
  if (job.g === 'nxrace') { const q = await import('./gquick.js'); return q.raceRun(ctx.env, job.chat, job.mid) }
}
async function shahQ(env, chat, i, picks, m) {
  const q = SHAH_Q[i]
  await post(env, chat, `📜 <b>کدام شخصیت شاهنامه‌ای؟</b> — ${fa(i + 1)} از ۳\n${q[0]}`, [q[1].map((o, k) => B(o, `nx:sh:${i}:${picks.concat(k).join('')}`))], m ? rp(m) : null)
}

export async function nextCb(ctx, c) {
  const p = String(c.data || '').split(':'); if (p[0] !== 'nx') return false
  const { env } = ctx, msg = c.message, u = c.from, ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (!msg) return ans(), true
  const chat = msg.chat.id
  if (p[1] === 'sh') {
    const i = +p[2], picks = p[3].split('').map(Number); await ans()
    if (i < 2) { await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: `📜 <b>کدام شخصیت شاهنامه‌ای؟</b> — ${fa(i + 2)} از ۳\n${SHAH_Q[i + 1][0]}`, reply_markup: { inline_keyboard: [SHAH_Q[i + 1][1].map((o, k) => B(o, `nx:sh:${i + 1}:${picks.concat(k).join('')}`))] } }); return true }
    const r = SHAH[(picks[0] * 9 + picks[1] * 3 + picks[2] + (u.id % 3)) % SHAH.length]
    await call(env, 'editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: `📜 <b>${esc(nm(u))}، تو «${r[0]}» هستی!</b>\n${r[1]}\n\nبرای خنده است 😄 · دوباره: «شخصیت شاهنامه»` })
    return true
  }
  if (p[1] === 'du') {
    const { s, r } = await mutate(env, 'du' + chat, s => { if (![s.a[0], s.b[0]].includes(u.id)) return 'not'; if (s.done[u.id] != null) return 'again'; s.done[u.id] = +p[2]; if (+p[2] === s.ans && !s.first) { s.first = u.id; s.sc[u.id] += 1 } return Object.keys(s.done).length === 2 || s.first ? 'next' : 'wait' })
    if (!s) return ans('تمام شده'), true
    if (r === 'not') return ans('این دوئل مال دو نفر دیگر است'), true
    if (r === 'again') return ans('جواب دادی'), true
    await ans(+p[2] === s.ans ? '✅' : '❌')
    if (r === 'next') {
      const q = s.qs[s.i], who = s.first ? (s.first === s.a[0] ? s.a[1] : s.b[1]) : ''
      await post(env, chat, `${who ? '✅ ' + esc(who) + ' زودتر درست زد' : '❌ هیچ‌کدام'} — جواب: ${esc(q[3])}\n${esc(s.a[1])} ${fa(s.sc[s.a[0]])} : ${fa(s.sc[s.b[0]])} ${esc(s.b[1])}`)
      s.i++; s.first = 0
      if (s.i >= 5) { await drop(env, 'du' + chat); const w = s.sc[s.a[0]] === s.sc[s.b[0]] ? null : s.sc[s.a[0]] > s.sc[s.b[0]] ? s.a : s.b; if (w) await addPts(env, chat, [[w[0], w[1], 3]], 'duel'); await post(env, chat, w ? `🏆 <b>${esc(w[1])}</b> دوئل را برد! (+۳)` : '🤝 مساوی!') }
      else { await save(env, 'du' + chat, s); await duelQ(env, chat, s) }
    }
    return true
  }
  if (p[1] === 'bc') {
    const s0 = await load(env, 'bg' + chat); if (!s0 || s0.drawn.length) return ans('دیر شد؛ عددها شروع شده'), true
    if (s0.cards[u.id]) return ans('کارت داری؛ پیوی را ببین'), true
    const nums = shuffle(Array.from({ length: 50 }, (_, i) => i + 1)).slice(0, 9), rows = [nums.slice(0, 3).sort((a, b) => a - b), nums.slice(3, 6).sort((a, b) => a - b), nums.slice(6, 9).sort((a, b) => a - b)]
    const r = await call(env, 'sendMessage', { chat_id: u.id, parse_mode: 'HTML', text: `🎫 <b>کارت بینگوی تو</b> (${esc(msg.chat.title || '')})\n\n<code>${rows.map(r => r.map(n => String(n).padStart(2)).join('  ')).join('\n')}</code>\n\nیک ردیف کامل = برنده. ربات خودش چک می‌کند.` })
    if (!r || !r.ok) return ans('اول ربات را در پیوی استارت کن', true), true
    await mutate(env, 'bg' + chat, s => { s.cards[u.id] = [nm(u), rows] }); await ans('🎫 کارتت در پیوی است'); return true
  }
  if (p[1] === 'dt') {
    const { s, r } = await mutate(env, 'dt' + chat, s => { if (s.tried.includes(u.id)) return 'again'; s.tried.push(u.id); return MYST[s.k][3] === p[2] ? 'win' : 'no' })
    if (!s) return ans('این پرونده بسته شده'), true
    if (r === 'again') return ans('یک بار فقط!'), true
    if (r === 'no') return ans('❌ اشتباه!'), true
    await drop(env, 'dt' + chat); await ans('✅ آفرین کارآگاه!'); await addPts(env, chat, [[u.id, nm(u), 3]], 'detective')
    await post(env, chat, `🕵️ <b>${esc(nm(u))}</b> پرونده را حل کرد: <b>${esc(MYST[s.k][3])}</b> (+۳)\n💡 ${esc(MYST[s.k][4])}`)
    return true
  }
  await ans(); return true
}

// group messages: esm-famil answers, twenty questions, number guesses, pantomime answers
export async function nextMsg(ctx, m) {
  const { env } = ctx, chat = m.chat.id, u = m.from || {}, raw = String(m.text || '').trim(); if (!raw || raw.startsWith('/') || u.is_bot) return false
  const t = norm(raw)
  if (/[،,]/.test(raw) && raw.length < 200) {
    const s0 = await load(env, 'ef' + chat)
    if (s0 && Date.now() - s0.at < 62000) {
      const parts = raw.split(/[،,]+/).map(x => norm(x)).slice(0, 6)
      if (parts.length >= 3) {
        const ok = parts.map(w => w && w.startsWith(s0.L === 'آ' ? 'ا' : s0.L) || (s0.L === 'ا' && w.startsWith('آ')) ? w : '')
        await mutate(env, 'ef' + chat, s => { if (!s.ans[u.id]) s.ans[u.id] = [nm(u), ok] })
        await call(env, 'setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '✍' }] })
        return true
      }
    }
  }
  if (/^\d{1,3}$/.test(en(raw))) {
    const s0 = await load(env, 'nm' + chat)
    if (s0) {
      const g = +en(raw); const { s } = await mutate(env, 'nm' + chat, s => { s.tries++ })
      if (g === s0.n) { await drop(env, 'nm' + chat); await addPts(env, chat, [[u.id, nm(u), 2]], 'number'); await post(env, chat, `🎉 <b>${esc(nm(u))}</b> درست گفت: ${fa(g)}! (بعد از ${fa((s && s.tries) || 1)} حدس) +۲`, null, rp(m)) }
      else await post(env, chat, g < s0.n ? '⬆️ بالاتر' : '⬇️ پایین‌تر', null, rp(m))
      return true
    }
  }
  const tw = /[؟?]$|^جواب[:：]/.test(raw) && raw.length < 120 ? await load(env, 'tw' + chat) : null
  if (tw && tw.left > 0) {
    const guess = /^جواب[:：]\s*(.+)$/.exec(raw)
    if (guess) {
      if (norm(guess[1]) === norm(tw.w)) { await drop(env, 'tw' + chat); await addPts(env, chat, [[u.id, nm(u), 5]], 'twenty'); await post(env, chat, `🎉 <b>${esc(nm(u))}</b> پیدا کرد: «${tw.w}»! (+۵)`, null, rp(m)); return true }
      const { s } = await mutate(env, 'tw' + chat, s => { s.left-- }); await post(env, chat, `❌ نه! ${fa((s && s.left) || 0)} فرصت مانده.`, null, rp(m))
      if (s && s.left <= 0) { await drop(env, 'tw' + chat); await post(env, chat, `⌛ تمام شد؛ جواب «${tw.w}» بود.`) }
      return true
    }
    if (await rlOver('tw:' + chat, 40, 600)) return false
    const a = await runChain(env, `We play twenty questions in Persian. The secret thing is «${tw.w}». Answer the user's yes/no question about it with exactly one of: «بله»، «نه»، «تا حدی»، «ربطی ندارد». Never reveal the word.`, [{ role: 'user', content: raw.slice(0, 200) }], { budget: 3000, maxTokens: 20 }).catch(() => null)
    const word = a && a.answer ? (a.answer.match(/بله|نه|تا حدی|ربطی ندارد/) || ['تا حدی'])[0] : 'تا حدی'
    const { s } = await mutate(env, 'tw' + chat, s => { s.left-- })
    await post(env, chat, `${word === 'بله' ? '✅' : word === 'نه' ? '❌' : '🤷'} ${word} — ${fa((s && s.left) || 0)} سؤال مانده`, null, rp(m))
    if (s && s.left <= 0) { await drop(env, 'tw' + chat); await post(env, chat, `⌛ سؤال‌ها تمام شد؛ جواب «${tw.w}» بود.`) }
    return true
  }
  const pt = m.reply_to_message && /^(آره|اره|درسته|بله)$/.test(t) ? await load(env, 'pt' + chat) : null
  if (pt && u.id === pt.by && m.reply_to_message.from && m.reply_to_message.from.id !== u.id) {
    const w = m.reply_to_message.from; await drop(env, 'pt' + chat); await addPts(env, chat, [[w.id, nm(w), 3], [pt.by, pt.n, 2]], 'panto')
    await post(env, chat, `🎙 <b>${esc(nm(w))}</b> درست حدس زد: «${esc(pt.w)}» (+۳) و ${esc(pt.n)} هم +۲`); return true
  }
  return false
}
