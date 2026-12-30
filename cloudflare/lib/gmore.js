// Still more for @v2fallbot:
//  🤫 whispers and quick answers in inline mode · 🏦 loan calculator · 💸 «دنگ» (trip expenses) · 📢 announcements with
//  «خوندم» · 🔒 read-only for a while · 🗳 a poll made from the discussion · 🎮 looking for players · 🏃 daily check-ins
//  · 🇬🇧 a daily English word list · 📇 a directory of public groups · 💼 Telegram Business away replies
import { isAdmin, calcEval } from './groupbot.js'
import { runChain } from './llm.js'
import { ghGet, ghSave, link } from './ghelp.js'
import { proDb } from './gpro.js'
import { load, save, mutate, gameDb, leagueWeek } from './games.js'
import { act } from './ghelp.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nm = u => String((u && ([u.first_name, u.last_name].filter(Boolean).join(' ') || u.username)) || 'کاربر').slice(0, 30)
const B = (text, data, style) => Object.assign({ text, callback_data: data }, style ? { style } : {})
const now = () => Date.now()
const rid = n => Math.random().toString(36).slice(2, 2 + n)
const MED = ['🥇', '🥈', '🥉']
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const toman = n => fa(Math.round(n)) + ' تومان'
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
const tday = () => new Date(now() + 3.5 * 3600e3).toISOString().slice(0, 10)
// «۱۰۰ میلیون»، «۲.۵ م»، «۵۰۰ هزار»، «1,200,000»
function money(t) {
  const s = en(t).replace(/[,٬]/g, '')
  const m = s.match(/(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|ملیون|م\b|هزار|ه\b|k|m|b)?/i)
  if (!m) return 0
  const k = { 'میلیارد': 1e9, b: 1e9, 'میلیون': 1e6, 'ملیون': 1e6, 'م': 1e6, m: 1e6, 'هزار': 1e3, 'ه': 1e3, k: 1e3 }[(m[2] || '').toLowerCase()] || 1
  return +m[1] * k
}

let MT = false
async function db(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!MT) { await d.batch([d.prepare('CREATE TABLE IF NOT EXISTS dong (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, uid INTEGER, n TEXT, amt REAL, what TEXT, t INTEGER)'), d.prepare('CREATE TABLE IF NOT EXISTS dongp (chat INTEGER, uid INTEGER, n TEXT, PRIMARY KEY (chat, uid))'), d.prepare('CREATE TABLE IF NOT EXISTS fit (chat INTEGER, uid INTEGER, n TEXT, day TEXT, v INTEGER, PRIMARY KEY (chat, uid, day))')]); MT = true }
  return d
}

// ================= 🏦 loans =================
async function loan(ctx, m, a) {
  const { env } = ctx, s = en(a)
  const P = money(s.split(/\s+/).slice(0, 2).join(' ')), nums = (s.match(/\d+(?:\.\d+)?/g) || []).map(Number)
  const rate = nums.length >= 3 ? nums[nums.length - 2] : NaN, n = nums.length >= 2 ? nums[nums.length - 1] : NaN
  if (!P || !(rate >= 0 && rate < 200) || !(n >= 1 && n <= 600)) { await say(env, m.chat.id, '🏦 مثال: <code>/loan 100 میلیون 23 36</code>\n(مبلغ، سود سالانه به درصد، تعداد ماه)', null, rp(m)); return }
  const r = rate / 1200, q = r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n, tot = q * n
  await say(env, m.chat.id, `🏦 <b>محاسبه‌ی وام</b>\n\n💰 مبلغ: ${toman(P)}\n📈 سود: ${fa(rate)}٪ سالانه · ${fa(n)} ماه\n\n🗓 قسط ماهانه: <b>${toman(q)}</b>\n💵 کل بازپرداخت: ${toman(tot)}\n➕ کل سود: ${toman(tot - P)}\n\n<i>با فرمول قسط مساوی (اقساط ثابت). کارمزد و بیمه‌ی بانک حساب نشده.</i>`, null, rp(m))
}

// ================= 💸 dong =================
async function dong(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id, u = m.from, d = await db(env), t = String(a || '').trim()
  const sub = t.split(/\s+/)[0]
  if (/^(join|من|منم|هستم)$/.test(sub)) { await d.prepare('INSERT OR REPLACE INTO dongp (chat, uid, n) VALUES (?, ?, ?)').bind(chat, u.id, nm(u)).run(); await say(env, chat, `💸 ${link(u)} به حساب دنگ اضافه شد.`, null, rp(m)); return }
  if (/^(clear|پاک|تسویه‌شد)$/.test(sub)) { if (!(await isAdmin(env, chat, u.id)) && m.chat.type !== 'private') { await say(env, chat, 'فقط ادمین‌ها حساب را پاک می‌کنند.', null, rp(m)); return } await d.batch([d.prepare('DELETE FROM dong WHERE chat = ?').bind(chat), d.prepare('DELETE FROM dongp WHERE chat = ?').bind(chat)]); await say(env, chat, '💸 حساب دنگ از اول شروع شد.'); return }
  if (/^(list|لیست|حساب|settle|تسویه)$/.test(sub) || !t) {
    const ex = (await d.prepare('SELECT uid, n, amt, what FROM dong WHERE chat = ? ORDER BY t').bind(chat).all()).results || []
    const ps = new Map(((await d.prepare('SELECT uid, n FROM dongp WHERE chat = ?').bind(chat).all()).results || []).map(x => [x.uid, x.n]))
    for (const x of ex) ps.set(x.uid, x.n)
    if (!ex.length) { await say(env, chat, '💸 <b>دنگ</b>: هنوز خرجی ثبت نشده.\n<code>/dong 250 هزار شام</code> — ثبت خرجی که تو دادی\n<code>/dong join</code> — من هم در حسابم (بدون خرج)\n<code>/dong</code> — حساب و تسویه · <code>/dong clear</code> — از اول', null, rp(m)); return }
    const total = ex.reduce((s, x) => s + x.amt, 0), share = total / ps.size, bal = new Map([...ps.keys()].map(k => [k, -share]))
    for (const x of ex) bal.set(x.uid, bal.get(x.uid) + x.amt)
    const pos = [...bal].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]), neg = [...bal].filter(x => x[1] < -1).sort((a, b) => a[1] - b[1]), pay = []
    let i = 0, j = 0
    while (i < neg.length && j < pos.length) { const v = Math.min(-neg[i][1], pos[j][1]); pay.push(`• ${esc(ps.get(neg[i][0]))} ← به ${esc(ps.get(pos[j][0]))}: <b>${toman(v)}</b>`); neg[i][1] += v; pos[j][1] -= v; if (neg[i][1] > -1) i++; if (pos[j][1] < 1) j++ }
    await say(env, chat, `💸 <b>حساب دنگ</b>\n\n` + ex.slice(-15).map(x => `• ${esc(x.n)}: ${toman(x.amt)}${x.what ? ' — ' + esc(x.what) : ''}`).join('\n') + `\n\n💰 جمع: ${toman(total)} · 👥 ${fa(ps.size)} نفر · سهم هر نفر: ${toman(share)}\n\n<b>تسویه:</b>\n` + (pay.join('\n') || 'همه بی‌حساب‌اند 🎉'), null, rp(m))
    return
  }
  const amt = money(t)
  if (!amt) { await say(env, chat, 'مثال: <code>/dong 250 هزار شام</code>', null, rp(m)); return }
  const what = en(t).replace(/^[\d.,\s]+(میلیارد|میلیون|ملیون|هزار|تومان|تومن)?\s*/, '').replace(/^(تومان|تومن)\s*/, '').slice(0, 60)
  await d.prepare('INSERT INTO dong (chat, uid, n, amt, what, t) VALUES (?, ?, ?, ?, ?, ?)').bind(chat, u.id, nm(u), amt, what, now()).run()
  await say(env, chat, `💸 ثبت شد: ${link(u)} ${toman(amt)}${what ? ' — ' + esc(what) : ''}\nحساب: <code>/dong</code>`, null, rp(m))
}

// ================= 📢 announcements with «read» =================
async function announce(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id
  if (!a) { await say(env, chat, 'مثال: <code>/announce جلسه‌ی ماهانه جمعه ساعت ۸</code>', null, rp(m)); return }
  const no = rid(6), s = { k: 'an', no, chat, by: nm(m.from), text: a.slice(0, 3000), r: [] }
  const r = await say(env, chat, `📢 <b>اطلاعیه</b>\n\n${esc(s.text)}\n\n— ${esc(s.by)}`, [[B('✅ خوندم (۰)', `gm2:an:${no}:r`, 'success'), B('👀 کی خونده', `gm2:an:${no}:w`)]])
  if (r && r.ok) { s.mid = r.result.message_id; await save(env, 'an' + no, s); await call(env, 'pinChatMessage', { chat_id: chat, message_id: s.mid }) }
}
// ================= 🔒 read-only for a while =================
async function readOnly(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id, mins = Math.max(1, Math.min(1440, parseInt(en(a), 10) || 60))
  const g = await call(env, 'getChat', { chat_id: chat }), perms = g && g.ok && g.result.permissions
  const r = await call(env, 'setChatPermissions', { chat_id: chat, permissions: { can_send_messages: false, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false, can_add_web_page_previews: false }, use_independent_chat_permissions: true })
  if (!r || !r.ok) { await say(env, chat, '❗️ ربات دسترسی تغییر دسترسی‌های گروه را ندارد.', null, rp(m)); return }
  const d = await proDb(env)
  await d.prepare("INSERT INTO sched (chat, kind, hm, every, next, body, by) VALUES (?, 'o', '', 0, ?, ?, ?)").bind(chat, now() + mins * 60e3, JSON.stringify({ k: 'perm', p: perms || {} }), m.from.id).run()
  await say(env, chat, `🔒 گروه تا ${fa(mins)} دقیقه فقط‌خواندنی است (فقط ادمین‌ها می‌نویسند). بعدش خودکار باز می‌شود.`)
}
// ================= 🗳 a poll made from the discussion =================
async function makePoll(ctx, m, topic) {
  const { env } = ctx, chat = m.chat.id, d = env.STATS
  const r0 = d && await d.prepare('SELECT n, t FROM gmsg WHERE chat = ? AND bot = 0 ORDER BY at DESC LIMIT 60').bind(+chat).all().catch(() => null)
  const l = ((r0 && r0.results) || []).reverse()
  const r = await runChain(env, 'From this Telegram group discussion, make one fair poll in Persian about what they are deciding or arguing about' + (topic ? ' (topic: ' + topic + ')' : '') + '. Reply ONLY JSON {"q":"question (max 250 chars)","o":["2 to 6 short options (max 90 chars each)"]}.', [{ role: 'user', content: l.map(x => '- ' + x.n + ': ' + String(x.t).slice(0, 200)).join('\n').slice(0, 9000) || topic }], { budget: 20000, json: true, maxTokens: 400 })
  let p = null
  try { p = JSON.parse(String(r && r.answer || '').replace(/^[^{]*/, '').replace(/[^}]*$/, '')) } catch (e) {}
  if (!p || !p.q || !Array.isArray(p.o) || p.o.length < 2) { await say(env, chat, '🗳 از این بحث رأی‌گیری درنیامد؛ موضوع را بنویس: <code>/makepoll موضوع</code>', null, rp(m)); return }
  await call(env, 'sendPoll', { chat_id: chat, question: String(p.q).slice(0, 290), options: p.o.slice(0, 6).map(x => ({ text: String(x).slice(0, 95) })), is_anonymous: false })
}
// ================= 🎮 looking for players =================
async function lfg(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id, mm = en(a).match(/^(.*?)\s*(\d{1,2})?$/), game = (mm && mm[1] || '').trim().slice(0, 40) || 'بازی', need = Math.max(2, Math.min(20, +(mm && mm[2]) || 4))
  const no = rid(6), s = { k: 'lf', no, chat, game, need, p: [[m.from.id, nm(m.from)]] }
  const r = await say(env, chat, lfgText(s), [[B('🙋 من هستم', `gm2:lf:${no}:j`, 'success'), B('🚪 نیستم', `gm2:lf:${no}:l`)]])
  if (r && r.ok) { s.mid = r.result.message_id; await save(env, 'lf' + no, s) }
}
const lfgText = s => `🎮 <b>کی ${esc(s.game)} می‌آد؟</b> (${fa(s.p.length)}/${fa(s.need)})\n\n` + s.p.map((x, i) => `${fa(i + 1)}. ${esc(x[1])}`).join('\n') + (s.p.length >= s.need ? '\n\n✅ تیم کامل شد! ' + s.p.map(x => `<a href="tg://user?id=${x[0]}">${esc(x[1])}</a>`).join(' ') : '')
// ================= 🏃 check-ins =================
async function checkin(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id, u = m.from, d = await db(env), v = Math.max(1, Math.min(100000, parseInt(en(a), 10) || 1))
  await d.prepare('INSERT INTO fit (chat, uid, n, day, v) VALUES (?, ?, ?, ?, ?) ON CONFLICT (chat, uid, day) DO UPDATE SET v = excluded.v, n = excluded.n').bind(chat, u.id, nm(u), tday(), v).run()
  const wk = new Date(now() - 6 * 864e5 + 3.5 * 3600e3).toISOString().slice(0, 10)
  const top = (await d.prepare('SELECT n, SUM(v) s, COUNT(*) c FROM fit WHERE chat = ? AND day >= ? GROUP BY uid ORDER BY s DESC LIMIT 8').bind(chat, wk).all()).results || []
  await say(env, chat, `🏃 ثبت شد: ${link(u)} امروز ${fa(v)}${v > 1 ? '' : ' (یک روز ورزش)'} 💪\n\n<b>جدول ۷ روز</b>\n` + top.map((x, i) => `${MED[i] || '▫️'} ${esc(x.n)}: ${fa(x.s)} (${fa(x.c)} روز)`).join('\n'), null, rp(m))
}

// ================= commands and buttons =================
export const MORE_CMDS = ['league', 'inactive', 'loan', 'vam', 'dong', 'announce', 'readonly', 'makepoll', 'lfg', 'checkin', 'vocab', 'listgroup', 'directory', 'away']
export async function moreCmd(ctx, m, cmd, arg) {
  if (!MORE_CMDS.includes(cmd)) return false
  const { env } = ctx, chat = m.chat.id, grp = m.chat.type !== 'private'
  arg = String(arg || '').trim()
  if (cmd === 'loan' || cmd === 'vam') { await loan(ctx, m, arg); return true }
  if (cmd === 'dong') { await dong(ctx, m, arg); return true }
  if (cmd === 'directory') { await directory(ctx, m); return true }
  if (cmd === 'away') { await away(ctx, m, arg); return true }
  if (!grp) { await say(env, chat, 'این دستور مال گروه‌هاست.'); return true }
  if (cmd === 'lfg') { await lfg(ctx, m, arg); return true }
  if (cmd === 'league' && !/^(on|off|روشن|خاموش)$/.test(arg)) { await say(env, chat, await leagueText(env, chat), null, rp(m)); return true }
  if (cmd === 'checkin') { await checkin(ctx, m, arg); return true }
  if (!(await isAdmin(env, chat, m.from.id)) && !(m.sender_chat && m.sender_chat.id === chat)) { await say(env, chat, 'این دستور مال ادمین‌هاست 🙂', null, rp(m)); return true }
  if (cmd === 'announce') { await announce(ctx, m, arg); return true }
  if (cmd === 'readonly') { await readOnly(ctx, m, arg); return true }
  if (cmd === 'makepoll') { const j = makePoll(ctx, m, arg); ctx.waitUntil ? ctx.waitUntil(j.catch(() => {})) : await j; return true }
  if (cmd === 'vocab') { await vocabSet(ctx, m, arg); return true }
  if (cmd === 'league') { await leagueSet(ctx, m, arg); return true }
  if (cmd === 'inactive') { await inactive(ctx, m, arg); return true }
  if (cmd === 'listgroup') { await listGroup(ctx, m, arg); return true }
  return false
}
export async function moreCb(ctx, c) {
  const d = c.data || ''
  if (!d.startsWith('gm2:')) return false
  const { env } = ctx, p = d.split(':'), uid = c.from.id
  const ans = (t, a) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!a })
  if (p[1] === 'in') return inactiveCb(ctx, c)
  if (p[1] === 'x') { await ans(); return true }
  if (p[1] === 'an') {
    if (p[3] === 'w') { const s = await load(env, 'an' + p[2]); await ans(s ? (s.r.length ? '👀 ' + s.r.map(x => x[1]).join('، ').slice(0, 190) : 'هنوز کسی نزده.') : 'تمام شده.', true); return true }
    const { s, r } = await mutate(env, 'an' + p[2], s => { if (s.r.some(x => x[0] === uid)) return false; s.r.push([uid, nm(c.from)]); return 'r' })
    await ans(r === 'r' ? '✅ ممنون!' : 'قبلاً زده‌ای 🙂')
    if (s && r === 'r' && (s.r.length < 30 || s.r.length % 10 === 0)) await call(env, 'editMessageReplyMarkup', { chat_id: s.chat, message_id: s.mid, reply_markup: { inline_keyboard: [[B(`✅ خوندم (${fa(s.r.length)})`, `gm2:an:${s.no}:r`, 'success'), B('👀 کی خونده', `gm2:an:${s.no}:w`)]] } })
    return true
  }
  if (p[1] === 'lf') {
    let msg = ''
    const { s, r } = await mutate(env, 'lf' + p[2], s => { const i = s.p.findIndex(x => x[0] === uid); if (p[3] === 'j') { if (i >= 0) { msg = 'هستی 🙂'; return false } if (s.p.length >= s.need) { msg = 'تیم پر است.'; return false } s.p.push([uid, nm(c.from)]) } else { if (i < 0) return false; s.p.splice(i, 1) } return 'ok' })
    await ans(msg)
    if (s && r === 'ok') await call(env, 'editMessageText', { chat_id: s.chat, message_id: s.mid, text: lfgText(s), parse_mode: 'HTML', reply_markup: { inline_keyboard: s.p.length >= s.need ? [] : [[B('🙋 من هستم', `gm2:lf:${s.no}:j`, 'success'), B('🚪 نیستم', `gm2:lf:${s.no}:l`)]] } })
    return true
  }
  await ans(); return true
}

// ================= 🇬🇧 a daily word list (groups that turned it on) =================
async function vocabSet(ctx, m, a) {
  const { env } = ctx, chat = m.chat.id, on = !/(off|خاموش)/.test(a)
  let l = []
  try { l = JSON.parse(await env.CODES.get('vocabg') || '[]') } catch (e) {}
  l = on ? [...new Set(l.concat(chat))].slice(-500) : l.filter(x => x !== chat)
  await env.CODES.put('vocabg', JSON.stringify(l))
  await say(env, chat, on ? '🇬🇧 هر روز ساعت ۱۰ صبح ۵ لغت انگلیسی کاربردی با مثال می‌آید. خاموش: <code>/vocab off</code>' : '🇬🇧 لغت روزانه خاموش شد.')
}
export async function vocabCron(env) {
  const h = new Date(now() + 3.5 * 3600e3).getUTCHours(), day = tday()
  if (h < 10 || h > 20 || await env.CODES.get('vocabrun:' + day)) return
  await env.CODES.put('vocabrun:' + day, '1', { expirationTtl: 2 * 86400 })
  let l = []
  try { l = JSON.parse(await env.CODES.get('vocabg') || '[]') } catch (e) {}
  if (!l.length) return
  const r = await runChain(env, 'Make today\'s list of 5 useful everyday English words for Persian speakers (intermediate level, not too basic, different every day — today is ' + day + '). For each: the word, its pronunciation in Persian letters, the Persian meaning, and one short English example with its Persian translation. Plain text with emoji numbers, no intro.', [{ role: 'user', content: 'Day ' + day }], { role: 'bg', budget: 25000, maxTokens: 700 })
  if (!r || !r.answer) return
  const text = '🇬🇧 <b>۵ لغت امروز</b>\n\n' + esc(r.answer.replace(/\*\*/g, '').trim().slice(0, 3500))
  for (const c of l.slice(0, 200)) { const x = await say(env, c, text); if (x && !x.ok && /not found|kicked|blocked/i.test(x.description || '')) l = l.filter(y => y !== c) }
  await env.CODES.put('vocabg', JSON.stringify(l))
}

// ================= 📇 a directory of public groups (opt-in) =================
async function listGroup(ctx, m, a) {
  const { env } = ctx, chat = m.chat
  let l = []
  try { l = JSON.parse(await env.CODES.get('gdir') || '[]') } catch (e) {}
  if (/(off|خاموش|حذف)/.test(a)) { l = l.filter(x => x.c !== chat.id); await env.CODES.put('gdir', JSON.stringify(l)); await say(env, chat.id, '📇 گروه از فهرست برداشته شد.'); return }
  if (!chat.username) { await say(env, chat.id, '📇 فقط گروه‌های عمومی (با یوزرنیم) در فهرست می‌آیند.'); return }
  const n = await call(env, 'getChatMemberCount', { chat_id: chat.id })
  l = l.filter(x => x.c !== chat.id).concat({ c: chat.id, t: String(chat.title || '').slice(0, 50), u: chat.username, n: n && n.ok ? n.result : 0, d: a.slice(0, 80), at: now() }).slice(-400)
  await env.CODES.put('gdir', JSON.stringify(l))
  await say(env, chat.id, '📇 گروه در فهرست گروه‌های V2Fall آمد. همه با <code>/directory</code> می‌بینند. برداشتن: <code>/listgroup off</code>\nتوضیح کوتاه: <code>/listgroup موضوع گروه</code>')
}
async function directory(ctx, m) {
  const { env } = ctx
  let l = []
  try { l = JSON.parse(await env.CODES.get('gdir') || '[]') } catch (e) {}
  if (!l.length) { await say(env, m.chat.id, '📇 هنوز گروهی در فهرست نیست. ادمین‌ها در گروه عمومی‌شان بزنند: <code>/listgroup موضوع</code>', null, rp(m)); return }
  await say(env, m.chat.id, '📇 <b>گروه‌های V2Fall</b>\n\n' + l.sort((a, b) => b.n - a.n).slice(0, 30).map(x => `• <a href="https://t.me/${x.u}">${esc(x.t)}</a> — ${fa(x.n)} عضو${x.d ? ' · ' + esc(x.d) : ''}`).join('\n'), null, rp(m))
}

// ================= 💼 Telegram Business: away replies =================
async function away(ctx, m, a) {
  const { env } = ctx, uid = m.from.id
  if (m.chat.type !== 'private') { await say(env, m.chat.id, 'این را در پی‌وی ربات بزن.', null, rp(m)); return }
  if (!a) { const cur = await env.CODES.get('away:' + uid); await say(env, uid, `💼 <b>منشی تلگرام بیزینس</b>\nوقتی نیستی، به کسانی که در پی‌وی‌ات پیام می‌دهند خودکار جواب می‌دهم (هر نفر هر ۶ ساعت یک بار).\n\n۱. تلگرام ← تنظیمات ← Telegram Business ← Chatbots ← @v2fallbot را اضافه کن (تلگرام پرمیوم لازم است)\n۲. اینجا بنویس: <code>/away الان نیستم، ساعت ۸ جواب می‌دهم 🙏</code>\nخاموش: <code>/away off</code>\n\nالان: ${cur ? '✅ «' + esc(cur) + '»' : '⬜️ خاموش'}`); return }
  if (/^(off|خاموش)$/i.test(a)) { await env.CODES.delete('away:' + uid); await say(env, uid, '💼 جواب خودکار خاموش شد.'); return }
  await env.CODES.put('away:' + uid, a.slice(0, 1000)); await say(env, uid, '💼 جواب خودکار روشن شد:\n«' + esc(a.slice(0, 1000)) + '»')
}
export async function business(ctx, u) {
  const { env } = ctx
  if (u.business_connection) { const b = u.business_connection; if (b.is_enabled) await env.CODES.put('bc:' + b.id, String(b.user.id)); else await env.CODES.delete('bc:' + b.id); if (b.is_enabled) await say(env, b.user_chat_id || b.user.id, '💼 به حساب بیزینست وصل شدم. متن جواب خودکار: <code>/away متن</code>'); return true }
  const m = u.business_message
  if (!m) return !!(u.edited_business_message || u.deleted_business_messages)
  const owner = await env.CODES.get('bc:' + m.business_connection_id)
  if (!owner || !m.from || String(m.from.id) === owner) return true
  const t = await env.CODES.get('away:' + owner)
  if (!t) return true
  const k = new Request(`https://mem.v2fall.internal/away/${owner}/${m.chat.id}`)
  try { if (await caches.default.match(k)) return true; await caches.default.put(k, new Response('1', { headers: { 'Cache-Control': 'max-age=21600' } })) } catch (e) {}
  await call(env, 'sendMessage', { business_connection_id: m.business_connection_id, chat_id: m.chat.id, text: t })
  return true
}

// ================= inline mode: whispers, maths, dates, translation =================
export async function inlineMore(env, iq) {
  const q = String(iq.query || '').trim(), out = []
  const w = q.match(/^(?:نجوا|whisper)\s+@?([\w]{4,32})\s+([\s\S]{1,180})$/i)
  if (w) {
    const id = rid(10)
    await env.CODES.put('wh:' + id, JSON.stringify({ f: iq.from.id, to: w[1].toLowerCase(), t: w[2] }), { expirationTtl: 7 * 86400 })
    out.push({ type: 'article', id: 'wh' + id, title: `🤫 نجوا برای @${w[1]}`, description: 'فقط او (و خودت) می‌تواند بخواند', input_message_content: { message_text: `🤫 یک نجوا برای @${w[1]}\nفقط خودش می‌تواند بازش کند.` }, reply_markup: { inline_keyboard: [[{ text: '🔓 باز کردن نجوا', callback_data: 'wh:' + id }]] } })
    return out
  }
  if (/^(نجوا|whisper)\b/i.test(q)) { out.push({ type: 'article', id: 'whh', title: '🤫 نجوا: @یوزرنیم متن', description: 'مثال: نجوا @ali سلام، فردا ساعت ۵', input_message_content: { message_text: '🤫 برای نجوا بنویس: @v2fallbot نجوا @یوزرنیم متن' } }); return out }
  const ex = en(q).replace(/×/g, '*').replace(/÷/g, '/').replace(/[\s=]+$/, '')
  if (/^[\d\s.+\-*/()%^]+$/.test(ex) && /\d/.test(ex) && /[+\-*/^%]/.test(ex) && ex.length < 60) {
    try { const v = calcEval(ex); if (Number.isFinite(v)) out.push({ type: 'article', id: 'calc', title: `🧮 ${q} = ${fa(+v.toFixed(8))}`, input_message_content: { message_text: `🧮 ${q} = ${fa(+v.toFixed(8))}` } }) } catch (e) {}
  }
  if (/^(تاریخ|امروز|date|today)$/i.test(q)) {
    const d = new Date(), f = c => new Intl.DateTimeFormat('fa-IR-u-ca-' + c, { timeZone: 'Asia/Tehran', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(d)
    const t = `📅 ${f('persian')}\n🌍 ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d)}\n🌙 ${f('islamic-umalqura')}`
    out.push({ type: 'article', id: 'date', title: '📅 تاریخ امروز', description: f('persian'), input_message_content: { message_text: t } })
  }
  const tr = q.match(/^(?:ترجمه|translate)\s+([\s\S]{2,300})$/i)
  if (tr) {
    const r = await runChain(env, 'Translate into natural ' + (/[\u0600-\u06FF]/.test(tr[1]) ? 'English' : 'Persian') + '. Reply with the translation only.', [{ role: 'user', content: tr[1] }], { budget: 6000, maxTokens: 300 })
    if (r && r.answer) out.push({ type: 'article', id: 'tr', title: '🌍 ' + r.answer.slice(0, 60), description: 'ترجمه', input_message_content: { message_text: r.answer.slice(0, 3000) } })
  }
  return out
}
export async function whisperCb(env, c) {
  if (!/^wh:/.test(c.data || '')) return false
  const v = JSON.parse(await env.CODES.get('wh:' + c.data.slice(3)) || 'null'), u = c.from
  const ok = v && (u.id === v.f || (u.username || '').toLowerCase() === v.to || String(u.id) === v.to)
  await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: !v ? 'این نجوا دیگر نیست.' : ok ? '🤫 ' + v.t : '🙊 این نجوا مال تو نیست!', show_alert: true })
  return true
}

// ================= 🏆 the quiz league between groups =================
// Each group's quiz points of the week (games.js addPts → D1 league). Only groups that joined (/league on, an admin) are
// in the table and get the Friday 20:00 result; a group that did not join is never named anywhere.
async function leagueChats(env) { try { return JSON.parse(await env.CODES.get('league:chats') || '{}') } catch (e) { return {} } }
async function leagueSet(ctx, m, arg) {
  const { env } = ctx, chat = m.chat.id, on = /^(on|روشن)$/.test(arg), l = await leagueChats(env)
  if (on) l[chat] = String(m.chat.title || 'گروه').slice(0, 40); else delete l[chat]
  await env.CODES.put('league:chats', JSON.stringify(l))
  await say(env, chat, on ? '🏆 گروه وارد <b>لیگ کویز</b> شد!\nامتیاز هر کویز (/quiz) برای گروه حساب می‌شود؛ جمعه ساعت ۲۰ گروه اول هفته اعلام می‌شود.\nجدول: /league' : '🏆 گروه از لیگ کویز بیرون آمد.', null, rp(m))
}
async function leagueRows(env, wk) {
  const d = await gameDb(env), l = await leagueChats(env)
  if (!d) return []
  const r = (await d.prepare('SELECT chat, p FROM league WHERE wk = ? ORDER BY p DESC LIMIT 200').bind(wk).all()).results || []
  return r.filter(x => l[x.chat]).map(x => ({ chat: x.chat, p: x.p, t: l[x.chat] }))
}
async function leagueText(env, chat) {
  const l = await leagueChats(env), rows = await leagueRows(env, leagueWeek())
  const me = rows.findIndex(x => x.chat === chat)
  return `🏆 <b>لیگ کویز گروه‌ها</b> (این هفته، شنبه تا جمعه)\n\n` + (rows.slice(0, 10).map((x, i) => `${MED[i] || fa(i + 1) + '.'} ${esc(x.t)} — ${fa(x.p)}`).join('\n') || 'هنوز امتیازی ثبت نشده؛ با /quiz شروع کنید!') +
    (l[chat] ? (me >= 10 ? `\n…\n${fa(me + 1)}. ${esc(rows[me].t)} — ${fa(rows[me].p)}` : '') : '\n\n⬜️ این گروه در لیگ نیست؛ ادمین با <code>/league on</code> واردش می‌کند.')
}
export async function leagueCron(env) {
  const t = new Date(now() + 3.5 * 3600e3)
  if (t.getUTCDay() !== 5 || t.getUTCHours() !== 20) return // Friday 20:00 Tehran
  const wk = leagueWeek(), flag = 'league:done:' + wk
  if (await env.CODES.get(flag)) return
  await env.CODES.put(flag, '1', { expirationTtl: 9 * 86400 })
  const rows = await leagueRows(env, wk)
  if (!rows.length) return
  const top = rows.slice(0, 5).map((x, i) => `${MED[i] || fa(i + 1) + '.'} ${esc(x.t)} — ${fa(x.p)}`).join('\n')
  for (const [i, x] of rows.entries()) {
    await say(env, x.chat, `🏆 <b>نتیجه‌ی لیگ کویز این هفته</b>\n\n${top}\n\n${i === 0 ? '🎉 گروه شما قهرمان هفته شد!' : `رتبه‌ی گروه شما: ${fa(i + 1)} از ${fa(rows.length)}`}\nهفته‌ی تازه از فردا شروع می‌شود — /quiz`)
  }
}

// ================= 💤 inactive members (admins) =================
// The last day each member wrote in the group (D1 seen, written at most once a day per person). Admins see only rough
// «more than N days» lists, and can remove those people with one button.
let ST = false
async function seenDb(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!ST) { await d.prepare('CREATE TABLE IF NOT EXISTS seen (chat INTEGER, uid INTEGER, n TEXT, t INTEGER, PRIMARY KEY (chat, uid))').run(); ST = true }
  return d
}
export async function seenIn(env, chat, u) {
  if (!u || !u.id || u.is_bot) return
  const key = new Request(`https://mem.v2fall.internal/seen/${chat}/${u.id}/${tday()}`)
  try { if (u.username && !(await caches.default.match(key))) await env.CODES.put('uname:' + u.username.toLowerCase(), String(u.id), { expirationTtl: 180 * 86400 }) } catch (e) {} // /vip @username (30 Dec)
  try { if (await caches.default.match(key)) return } catch (e) {}
  const d = await seenDb(env)
  if (d) await d.prepare('INSERT INTO seen (chat, uid, n, t) VALUES (?, ?, ?, ?) ON CONFLICT (chat, uid) DO UPDATE SET t = excluded.t, n = excluded.n').bind(chat, u.id, nm(u), now()).run().catch(() => {})
  try { await caches.default.put(key, new Response('1', { headers: { 'Cache-Control': 'max-age=86400' } })) } catch (e) {}
}
async function inactive(ctx, m, arg) {
  const { env } = ctx, chat = m.chat.id, days = [30, 60, 90].includes(+en(arg)) ? +en(arg) : 30, d = await seenDb(env)
  if (!d) return
  const since = (await d.prepare('SELECT MIN(t) AS t FROM seen WHERE chat = ?').bind(chat).first() || {}).t || now()
  const r = (await d.prepare('SELECT uid, n, t FROM seen WHERE chat = ? AND t < ? ORDER BY t LIMIT 50').bind(chat, now() - days * 86400e3).all()).results || []
  const start = Math.floor((now() - since) / 86400e3)
  if (!r.length) { await say(env, chat, `💤 کسی نیست که بیشتر از ${fa(days)} روز ساکت مانده باشد.\n${start < days ? `(ربات از ${fa(start)} روز پیش پیام‌ها را می‌بیند؛ کسانی که از آن موقع اصلاً ننوشته‌اند در این لیست نیستند.)` : ''}`, null, rp(m)); return }
  const k = rid(8)
  await env.CODES.put('inact:' + k, JSON.stringify({ chat, by: m.from.id, ids: r.map(x => x.uid) }), { expirationTtl: 3600 })
  const ago = t => { const n = Math.floor((now() - t) / 86400e3); return n >= 90 ? 'بیش از ۳ ماه' : n >= 60 ? 'بیش از ۲ ماه' : 'بیش از یک ماه' }
  await say(env, chat, `💤 <b>اعضای ساکت</b> (بیش از ${fa(days)} روز)\n\n${r.map(x => `• <a href="tg://user?id=${x.uid}">${esc(x.n)}</a> — ${ago(x.t)}`).join('\n')}\n\n<i>فقط کسانی که ربات دیده؛ ${fa(start)} روز است که ربات پیام‌ها را می‌بیند.</i>\n/inactive 60 · /inactive 90`, [[B(`👢 اخراج این ${fa(r.length)} نفر`, 'gm2:in:' + k, 'danger')]], rp(m))
}
export async function inactiveCb(ctx, c) {
  const { env } = ctx, k = c.data.split(':')[2], x = JSON.parse(await env.CODES.get('inact:' + k) || 'null')
  if (!x) { await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'این لیست قدیمی شده؛ دوباره /inactive بزن.', show_alert: true }); return true }
  if (!(await isAdmin(env, x.chat, c.from.id))) { await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'فقط ادمین‌ها.', show_alert: true }); return true }
  if (c.data.endsWith(':no')) { await env.CODES.delete('inact:' + k); await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: 'انصراف' }); await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true }
  if (!c.data.endsWith(':ok')) { await call(env, 'answerCallbackQuery', { callback_query_id: c.id }); await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [[B('✅ آره، اخراج کن', 'gm2:in:' + k + ':ok', 'danger'), B('انصراف', 'gm2:in:' + k + ':no')]] } }); return true }
  await env.CODES.delete('inact:' + k)
  let n = 0
  for (const uid of x.ids) { const r = await act(env, x.chat, uid, 'kick'); if (r && r.ok) n++ }
  const d = await seenDb(env); if (d) await d.batch(x.ids.map(uid => d.prepare('DELETE FROM seen WHERE chat = ? AND uid = ?').bind(x.chat, uid))).catch(() => {})
  await call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: `${fa(n)} نفر اخراج شدند (می‌توانند دوباره بیایند).`, show_alert: true })
  await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [[B(`👢 ${fa(n)} نفر اخراج شدند`, 'gm2:x')]] } })
  return true
}
