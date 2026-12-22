// Games in inline mode: in any chat (a friend's private chat too) type «@v2fallbot بازی» and pick one —
// ❌⭕ two-player XO, ✊ rock-paper-scissors (first to 2), 📜 Hafez, 🪙 coin, 🎯 truth or dare. The message lives in that
// chat; taps come back as callbacks with an inline_message_id, and the game state is kept in D1 (games.js).
import { load, save } from './games.js'
import { HAF } from './toolsdata.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && (u.first_name || u.username)) || 'کاربر').slice(0, 16)
const rid = () => Math.random().toString(36).slice(2, 10)
const pick = a => a[Math.floor(Math.random() * a.length)]
const B = (text, data) => ({ text, callback_data: data })
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
export const INLINE_GAME = /^(بازی|بازی ها|بازی‌ها|game|games|دوز|xo|سنگ|سنگ کاغذ قیچی|rps|فال|حافظ|فال حافظ|شیر یا خط|سکه|جرئت|حقیقت|جرئت یا حقیقت)$/i
const TD = ['آخرین باری که از ته دل خندیدی کی بود؟', 'یه عادت عجیب که داری؟', 'اگه یه روز نامرئی بودی چیکار می‌کردی؟', 'بهترین سفری که رفتی؟', 'بچگی‌هات می‌خواستی چه‌کاره بشی؟', 'یه آهنگ که یواشکی خیلی دوستش داری؟', 'اگه یه میلیارد بهت می‌دادن اول چی می‌خریدی؟', 'یه کاری که بهش افتخار می‌کنی؟']
const DR = ['یه ویس ۱۰ ثانیه‌ای با لهجه‌ی یه شهر دیگه بفرست.', 'یه استیکر که نماینده‌ی حال الانته بفرست.', 'تا ۳ پیام بعدی فقط با ایموجی جواب بده.', 'یه جوک تمیز تعریف کن.', 'به من یه لقب بامزه بده.', 'یه خاطره‌ی خنده‌دار از بچگیت بگو.']
const xoWin = b => { for (const [a, c, d] of [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]) if (b[a] !== '.' && b[a] === b[c] && b[a] === b[d]) return b[a]; return b.includes('.') ? '' : 'd' }
function xoView(s) {
  const w = xoWin(s.b), X = s.p[0], O = s.p[1]
  const head = `❌⭕ <b>دوز</b>\n❌ ${esc(X.n)}  —  ⭕ ${O ? esc(O.n) : '…منتظر حریف (اولین کسی که بعد از ❌ بزند)'}\n` + (w === 'd' ? '\n🤝 مساوی!' : w ? `\n🏆 ${esc((w === 'x' ? X : O).n)} برد!` : `\nنوبت: ${s.t ? '⭕ ' + (O ? esc(O.n) : 'حریف') : '❌ ' + esc(X.n)}`)
  const rows = [0, 3, 6].map(r => [0, 1, 2].map(k => { const i = r + k, v = s.b[i]; return B(v === 'x' ? '❌' : v === 'o' ? '⭕' : '·', w ? 'ix:' + s.id + ':n' : 'ix:' + s.id + ':' + i) }))
  if (w) rows.push([B('🔁 دوباره', 'ix:' + s.id + ':r')])
  return { text: head, rows }
}
const RPS = ['✊', '✋', '✌️'], RPSN = ['سنگ', 'کاغذ', 'قیچی']
function rpView(s, last) {
  const A = s.p[0], Z = s.p[1], end = s.w[0] >= 2 || s.w[1] >= 2
  const head = `✊✋✌️ <b>سنگ کاغذ قیچی</b> (هر کس ۲ بار ببرد)\n${esc(A.n)} ${fa(s.w[0])} — ${fa(s.w[1])} ${Z ? esc(Z.n) : '…منتظر حریف'}${last ? '\n\n' + last : ''}${end ? `\n\n🏆 ${esc(s.w[0] >= 2 ? A.n : Z.n)} برد!` : '\n\nانتخابت را بزن (مخفی می‌ماند):'}`
  return { text: head, rows: end ? [[B('🔁 دوباره', 'ir:' + s.id + ':r')]] : [RPS.map((e, i) => B(e + ' ' + RPSN[i], 'ir:' + s.id + ':' + i))] }
}
export async function inlineGames(env, iq) {
  const q = String(iq.query || '').trim(); if (!INLINE_GAME.test(q)) return []
  const u = iq.from, out = []
  const xo = { id: rid(), g: 'ix', p: [{ id: u.id, n: nm(u) }], b: '.........', t: 0 }, rp = { id: rid(), g: 'ir', p: [{ id: u.id, n: nm(u) }], w: [0, 0], c: [null, null] }
  await save(env, 'ix' + xo.id, xo); await save(env, 'ir' + rp.id, rp)
  const xv = xoView(xo), rv = rpView(rp)
  out.push({ type: 'article', id: 'xo' + xo.id, title: '❌⭕ دوز دو نفره', description: 'تو ❌ هستی؛ اولین کسی که یک خانه بزند ⭕ می‌شود', input_message_content: { message_text: xv.text, parse_mode: 'HTML' }, reply_markup: { inline_keyboard: xv.rows } })
  out.push({ type: 'article', id: 'rp' + rp.id, title: '✊ سنگ کاغذ قیچی', description: 'دو نفره، هر کس ۲ بار ببرد؛ انتخاب‌ها مخفی‌اند', input_message_content: { message_text: rv.text, parse_mode: 'HTML' }, reply_markup: { inline_keyboard: rv.rows } })
  const f = pick(HAF); out.push({ type: 'article', id: 'hf' + rid(), title: '📜 فال حافظ', description: 'یک بیت و برداشتش', input_message_content: { message_text: `📜 <b>فال حافظ</b>\n\n<i>${esc(f[0])}\n${esc(f[1])}</i>\n\n💭 ${esc(f[2])}`, parse_mode: 'HTML' } })
  out.push({ type: 'article', id: 'cn' + rid(), title: '🪙 شیر یا خط', description: 'نتیجه همان لحظه معلوم می‌شود', input_message_content: { message_text: `🪙 ${esc(nm(u))} سکه انداخت: <b>${Math.random() < .5 ? 'شیر' : 'خط'}</b>`, parse_mode: 'HTML' } })
  out.push({ type: 'article', id: 'td' + rid(), title: '🎯 جرئت یا حقیقت', description: 'یک سؤال یا چالش تصادفی', input_message_content: { message_text: Math.random() < .5 ? '💬 <b>حقیقت</b>: ' + esc(pick(TD)) : '🔥 <b>جرئت</b>: ' + esc(pick(DR)), parse_mode: 'HTML' } })
  return out
}
// taps on an inline game (no message in the update, only inline_message_id)
export async function inlineGameCb(env, c) {
  const d = c.data || ''; if (!/^i[xr]:/.test(d) || !c.inline_message_id) return false
  const [k, id, a] = d.split(':'), key = k + id, u = c.from
  const ans = (t, al) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!al })
  const show = v => call(env, 'editMessageText', { inline_message_id: c.inline_message_id, text: v.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: v.rows } })
  const s = await load(env, key); if (!s) { await ans('این بازی قدیمی شده؛ دوباره @v2fallbot بازی را بزن.', true); return true }
  if (k === 'ix') {
    if (a === 'n') return ans(), true
    if (a === 'r') { if (!s.p.some(p => p.id === u.id)) return ans('فقط بازیکن‌ها.'), true; s.b = '.........'; s.t = 0; s.p = s.p[1] ? [s.p[1], s.p[0]] : s.p; await save(env, key, s); await ans(); await show(xoView(s)); return true }
    let joined = false
    if (!s.p[1] && u.id !== s.p[0].id) { s.p[1] = { id: u.id, n: nm(u) }; joined = true }
    const me = s.p.findIndex(p => p.id === u.id); if (me < 0) return ans('این بازی دو نفره است و پر شده.'), true
    if (me !== s.t) { if (joined) { await save(env, key, s); await ans('تو ⭕ هستی؛ صبر کن ❌ بازی کند.'); await show(xoView(s)) } else await ans('نوبت تو نیست ⏳'); return true }
    const i = +a; if (s.b[i] !== '.' || xoWin(s.b)) return ans(), true
    s.b = s.b.slice(0, i) + (s.t ? 'o' : 'x') + s.b.slice(i + 1); s.t = 1 - s.t
    if (!(await save(env, key, s))) return ans('یه لحظه دیگه دوباره بزن'), true
    await ans(); await show(xoView(s)); return true
  }
  if (a === 'r') { if (!s.p.some(p => p.id === u.id)) return ans('فقط بازیکن‌ها.'), true; s.w = [0, 0]; s.c = [null, null]; await save(env, key, s); await ans(); await show(rpView(s)); return true }
  if (!s.p[1] && u.id !== s.p[0].id) s.p[1] = { id: u.id, n: nm(u) }
  const me = s.p.findIndex(p => p.id === u.id); if (me < 0) return ans('این بازی دو نفره است و پر شده.'), true
  if (s.c[me] != null) return ans('انتخابت را کرده‌ای 🤫'), true
  s.c[me] = +a
  let last = ''
  if (s.c[0] != null && s.c[1] != null) {
    const [x, y] = s.c, r = (x - y + 3) % 3
    last = `${esc(s.p[0].n)}: ${RPS[x]}  —  ${esc(s.p[1].n)}: ${RPS[y]}  → ${r === 0 ? 'مساوی' : r === 1 ? esc(s.p[0].n) + ' برد' : esc(s.p[1].n) + ' برد'}`
    if (r === 1) s.w[0]++; else if (r === 2) s.w[1]++
    s.c = [null, null]
  }
  if (!(await save(env, key, s))) return ans('یه لحظه دیگه دوباره بزن'), true
  await ans('🤫 ' + RPSN[+a] + ' ثبت شد'); await show(rpView(s, last)); return true
}
