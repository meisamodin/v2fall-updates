// Round 38 (owner, 28 Dec: «بزن همشون»). Group parts are off until an admin turns them on in /panel:
//   🔮 a prediction card an hour before the games of the teams a group follows (/goals on <team>)
//   📺 the live score as ONE message that is edited (instead of a post for every goal and card)
//   🛡 scam guard: messages with a dangerous link or the known scam patterns are removed, the admins told
//   🌦 /wxcity <city>: rain, snow, thunder, strong wind or dust in the next hours for the group's own city
// and for everyone: «چی گفتن؟» (the /catchup summary), «جدول پیش‌بینی» (the /predict league, week and season),
// «دقت پیش‌بینی» (gpredict.js), «آمار امباپه» (a player's season numbers). The morning report to the owner also
// gets the AI's day (llm.js aiDay).
import { FS } from './feed.js'
import { IR_CITIES } from './iracities.js'
import { SCAM, urlsOf, checkLink } from './glink.js'
import { build, predAnswer, accWord, accText } from './gpredict.js'
import { board, same, nm, TEAMS, LEAGUES, jget, API, f11, f11Match } from './gfoot.js'

const fa = n => String(n).replace(/-/g, '−').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
async function call(env, method, body) { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} } }
const say = (env, chat, text, reply) => call(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(reply ? { reply_parameters: { message_id: reply, allow_sending_without_reply: true } } : {}) })
const teh = () => new Date(Date.now() + 3.5 * 36e5)

// ---- the on/off lists (KV), read at most once a minute per list ----
const MEM = {}
async function list(env, k) { const m = MEM[k]; if (m && Date.now() - m.t < 60e3) return m.v; let v = []; try { v = JSON.parse(await FS(env).get('n10:' + k) || '[]') } catch (e) {} MEM[k] = { t: Date.now(), v }; return v }
export async function n10Toggle(env, chat, k) {
  const L = await list(env, k), on = !L.some(x => String(x) === String(chat)), v = on ? [...L, chat] : L.filter(x => String(x) !== String(chat))
  await FS(env).put('n10:' + k, JSON.stringify(v)); MEM[k] = { t: Date.now(), v }; return on
}
export async function n10On(env, chat, k) { return (await list(env, k)).some(x => String(x) === String(chat)) }

// ---- words ----
const CATCH = /^(?:چی گفتن|چی گفتین|چیا گفتن|چیا گفتین|تا من نبودم چی (?:گفتن|شد|گفتین)|چی شد تا (?:من )?نبودم|عقب موندم|چه خبر بود تا (?:من )?نبودم)[؟?!.]*$/
const PTAB = /^(?:\/predtable|جدول (?:پیش ?بینی|پیشبینی)(?: ?ها)?(?: ی)?(?: گروه| هفته| فصل)?)[؟?!.]*$/
const NOTPLAYER = /^(?:من|گروه|هفته|امروز|ماه|دیروز|کلی|کل|اعضا|تیم|لیگ|بازی|سایت|ربات|بات|کانال|سرور|اتصال|ایرانسل|همراه اول|رایتل|هوا)/
export function n10Word(t) {
  t = String(t || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim(); if (t.length > 60) return null
  if (CATCH.test(t)) return ['catchup', '']
  if (PTAB.test(t)) return ['ptab', '']
  if (accWord(t)) return ['acc', '']
  const w = /^\/wxcity(?:@\w+)?(?:\s+(.+))?$/i.exec(t) || /^(?:شهر گروه|هشدار هوای (?:شهر )?(?:گروه )?)(?: ?[:،] ?| )(.+)$/.exec(t); if (w) return ['wxcity', (w[1] || '').trim()]
  const p = /^(?:آمار|گل ?های|پاس ?گل ?های)(?: بازیکن)? (.{2,30}?)(?: (?:این فصل|امسال|تو این فصل))?[؟?]*$/.exec(t)
  if (p && !NOTPLAYER.test(p[1]) && !TEAMS.some(x => x[3].test(p[1])) && !LEAGUES.some(l => l[2].test(p[1]))) return ['player', p[1]]
  return null
}

// ---- the /predict league (gnext9.js keeps the week; the season is added here) ----
const seasonOf = () => { const d = new Date(); return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1 }
export async function seasonAdd(env, chat, rows) { // rows: [name, points, uid]
  const k = 'preds:' + chat + ':' + seasonOf(); let s = {}; try { s = JSON.parse(await env.CODES.get(k) || '{}') } catch (e) {}
  for (const [n, p, uid] of rows) { const o = s[uid] || { n, p: 0, g: 0, x: 0 }; o.n = n; o.p += p; o.g += 1; if (p === 3) o.x += 1; s[uid] = o }
  await env.CODES.put(k, JSON.stringify(s), { expirationTtl: 400 * 86400 })
}
async function ptabText(env, chat) {
  let w = {}, s = {}; try { w = JSON.parse(await env.CODES.get('predw:' + chat + ':' + Math.floor(Date.now() / (7 * 864e5))) || '{}') } catch (e) {} try { s = JSON.parse(await env.CODES.get('preds:' + chat + ':' + seasonOf()) || '{}') } catch (e) {}
  const W = Object.values(w).sort((a, b) => b.p - a.p).slice(0, 10), S = Object.values(s).sort((a, b) => b.p - a.p || b.x - a.x).slice(0, 10), md = i => ['🥇', '🥈', '🥉'][i] || fa(i + 1) + '.'
  if (!W.length && !S.length) return '🏆 <b>لیگ پیش‌بینی گروه</b>\n\nهنوز امتیازی ثبت نشده. ادمین بازی را باز می‌کند: <code>/predict استقلال - سپاهان</code>، اعضا نتیجه را جواب می‌دهند (مثلاً ۲-۱) و بعد از بازی <code>/result ۲-۱</code>.'
  return '🏆 <b>لیگ پیش‌بینی گروه</b>\n' + (W.length ? '\n<b>این هفته</b>\n' + W.map((x, i) => `${md(i)} ${esc(x.n)} — ${fa(x.p)} امتیاز`).join('\n') + '\n' : '')
    + (S.length ? '\n<b>این فصل</b>\n' + S.map((x, i) => `${md(i)} ${esc(x.n)} — ${fa(x.p)} امتیاز (${fa(x.g)} بازی${x.x ? '، ' + fa(x.x) + ' نتیجه‌ی دقیق' : ''})`).join('\n') : '') + '\n\n<i>نتیجه‌ی دقیق ۳ امتیاز، برنده یا مساوی درست ۱ امتیاز</i>'
}

// ---- a player's season (ESPN): the English name from Wikipedia, the club from the article, the numbers from the club's squad list ----
const BIGL = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'por.1', 'ned.1', 'tur.1', 'ksa.1', 'usa.1']
const asc = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim()
async function enName(q) {
  if (/^[a-z .'-]+$/i.test(q)) return { name: q }
  const s = await jget('https://fa.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch=' + encodeURIComponent(q + ' فوتبالیست'), 86400)
  for (const h of (s && s.query && s.query.search) || []) {
    const l = await jget('https://fa.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang=en&format=json&origin=*&formatversion=2&titles=' + encodeURIComponent(h.title), 86400)
    const t = l && l.query && l.query.pages && l.query.pages[0] && l.query.pages[0].langlinks && l.query.pages[0].langlinks[0] && l.query.pages[0].langlinks[0].title
    if (t) return { name: t.replace(/\s*\(.*\)$/, ''), page: t }
  }
  return null
}
async function clubOf(page) {
  const j = await jget('https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&formatversion=2&origin=*&section=0&page=' + encodeURIComponent(page), 86400)
  const w = j && j.parse && j.parse.wikitext || ''; const m = /\|\s*currentclub\s*=\s*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/i.exec(w) || /\|\s*currentclub\s*=\s*([^\n|{}]+)/i.exec(w)
  return m ? (m[2] || m[1]).replace(/\s+(F\.?C\.?|C\.?F\.?)$/i, '').trim() : ''
}
const PSTAT = [[/^(appearances|gamesPlayed)$/i, 'بازی'], [/^(starts|gamesStarted)$/i, 'بازی در ترکیب اصلی'], [/^subIns$/i, 'ورود از نیمکت'], [/^(totalGoals|goals)$/i, 'گل'], [/^(goalAssists|assists)$/i, 'پاس گل'], [/^(totalShots|shots)$/i, 'شوت'], [/^shotsOnTarget$/i, 'شوت در چارچوب'], [/^yellowCards$/i, 'کارت زرد'], [/^redCards$/i, 'کارت قرمز'], [/^saves$/i, 'سیو'], [/^goalsConceded$/i, 'گل خورده'], [/^cleanSheets?$/i, 'کلین‌شیت'], [/^foulsCommitted$/i, 'خطا']]
async function playerText(q) {
  const en = await enName(q).catch(() => null); if (!en) return `«${esc(q)}» را پیدا نکردم؛ نام کامل بازیکن را بنویس (مثلاً «آمار مهدی طارمی»).`
  const club = en.page ? await clubOf(en.page).catch(() => '') : ''
  const lastN = asc(en.name).split(' ').pop()
  for (const lg of BIGL) {
    const tj = await jget(API + lg + '/teams', 3600), teams = ((tj && tj.sports && tj.sports[0] && tj.sports[0].leagues && tj.sports[0].leagues[0] && tj.sports[0].leagues[0].teams) || []).map(x => x.team)
    const cand = club ? teams.filter(t => same(t.displayName, club) || same(club, t.displayName) || asc(t.displayName).includes(asc(club)) || asc(club).includes(asc(t.shortDisplayName || t.name))) : []
    for (const t of cand) {
      const r = await jget(API + lg + '/teams/' + t.id + '/roster', 3600); const A = (r && r.athletes) || []
      const a = A.find(x => asc(x.displayName) === asc(en.name) || asc(x.fullName) === asc(en.name)) || A.find(x => asc(x.lastName) === lastN && asc(x.displayName).includes(asc(en.name).split(' ')[0].slice(0, 3)))
      if (!a) continue
      const S = {}; for (const c of (a.statistics && a.statistics.splits && a.statistics.splits.categories) || []) for (const s of c.stats || []) S[s.name] = s.value ?? s.displayValue
      const L = []; for (const [re, n] of PSTAT) { const k = Object.keys(S).find(x => re.test(x)); if (k && !isNaN(+S[k]) && (+S[k] > 0 || n === 'گل' || n === 'بازی') && !L.some(l => l.startsWith('• ' + n + ':'))) L.push(`• ${n}: <b>${fa(Math.round(+S[k]))}</b>`) }
      return `👟 <b>${esc(a.displayName)}</b> — ${esc(nm(t.displayName))}\n${a.position && a.position.displayName ? '🧩 ' + esc({ Goalkeeper: 'دروازه‌بان', Defender: 'مدافع', Midfielder: 'هافبک', Forward: 'مهاجم' }[a.position.displayName] || a.position.displayName) + ' · ' : ''}${a.age ? fa(a.age) + ' ساله' : ''}${a.jersey ? ' · شماره‌ی ' + fa(a.jersey) : ''}\n\n<b>این فصل در ${esc((LEAGUES.find(x => x[0] === lg) || [])[1] || lg)}</b>\n` + (L.length ? L.join('\n') : 'هنوز آماری ثبت نشده.') + (a.injuries && a.injuries.length ? '\n\n🩹 مصدوم' : '')
    }
  }
  return `آمار این فصل «${esc(q)}»${club ? ' (' + esc(club) + ')' : ''} را پیدا نکردم. فعلاً بازیکن‌های لیگ‌های بزرگ اروپا، عربستان و آمریکا را دارم؛ برای لیگ ایران منبع دقیقی ندارم.`
}

// ---- the group's city: rain, snow, thunder, wind, dust in the next 3 hours ----
const CITIES = IR_CITIES.split(';').map(x => x.split('|')).filter(x => x.length >= 5)
const findCity = q => { const s = String(q || '').replace(/\u200c/g, ' ').trim().toLowerCase(); return CITIES.find(c => c[0] === s || c[1] === s) || CITIES.find(c => c[0].replace(/\s/g, '') === s.replace(/\s/g, '')) || CITIES.find(c => c[0].startsWith(s) && s.length >= 3) }
async function wxCity(env, chat, arg, isAdm, reply) {
  const fs = FS(env), M = JSON.parse(await fs.get('n10:wx') || '{}')
  if (!arg) return say(env, chat, M[chat] ? `🌦 هشدار لحظه‌ای هوا برای <b>${esc(M[chat].n)}</b> روشن است.\nخاموش: <code>/wxcity off</code>` : '🌦 هشدار باران، برف، رعد و برق، باد شدید و گرد و خاکِ چند ساعت آینده برای شهر گروه.\nروشن کردن (ادمین): <code>/wxcity ایلام</code>', reply)
  if (!isAdm) return say(env, chat, '⛔ فقط ادمین‌های گروه', reply)
  if (/^(off|خاموش|حذف)$/i.test(arg)) { delete M[chat]; await fs.put('n10:wx', JSON.stringify(M)); return say(env, chat, '🌦 هشدار لحظه‌ای هوای گروه خاموش شد.', reply) }
  const c = findCity(arg); if (!c) return say(env, chat, `شهر «${esc(arg)}» را پیدا نکردم؛ نام شهر را فارسی بنویس، مثلاً <code>/wxcity ایوان</code>`, reply)
  M[chat] = { n: c[0], la: +c[3], lo: +c[4] }; await fs.put('n10:wx', JSON.stringify(M))
  return say(env, chat, `🌦 از این به بعد اگر در <b>${esc(c[0])}</b> تا چند ساعت آینده باران، برف، رعد و برق، باد شدید یا گرد و خاک باشد، این‌جا خبر می‌دهم (هر نوع حداکثر هر ۶ ساعت یک بار).\nخاموش: <code>/wxcity off</code>`, reply)
}
export async function wxCityCron(env) {
  const fs = FS(env), M = JSON.parse(await fs.get('n10:wx') || '{}'), chats = Object.keys(M); if (!chats.length) return
  const last = +(await fs.get('n10:wx:at') || 0); if (Date.now() - last < 15 * 6e4) return
  await fs.put('n10:wx:at', String(Date.now()), { expirationTtl: 86400 })
  const byCity = {}; for (const c of chats) { const k = M[c].la.toFixed(2) + ',' + M[c].lo.toFixed(2); (byCity[k] = byCity[k] || { ...M[c], chats: [] }).chats.push(c) }
  const hh = t => fa(+String(t).slice(11, 13)) + ':۰۰'
  for (const C of Object.values(byCity)) {
    let j = null, q = null
    try { j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${C.la}&longitude=${C.lo}&hourly=precipitation,precipitation_probability,snowfall,weather_code,wind_gusts_10m,visibility&timezone=Asia%2FTehran&forecast_days=2`, { signal: AbortSignal.timeout(10000) })).json() } catch (e) {}
    try { q = await (await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${C.la}&longitude=${C.lo}&hourly=dust&timezone=Asia%2FTehran&forecast_days=2`, { signal: AbortSignal.timeout(10000) })).json() } catch (e) {}
    if (!j || !j.hourly) continue
    const H = j.hourly, now = teh().toISOString().slice(0, 13) + ':00', i0 = Math.max(0, H.time.indexOf(now)), R = [...Array(4).keys()].map(k => i0 + k).filter(i => i < H.time.length)
    const A = []
    const ts = R.find(i => H.weather_code[i] >= 95); if (ts != null) A.push(['storm', `⛈ <b>رعد و برق</b> در ${esc(C.n)} از حدود ساعت ${hh(H.time[ts])}`])
    const sn = R.find(i => (H.snowfall[i] || 0) >= 0.2); if (sn != null) A.push(['snow', `🌨 <b>برف</b> در ${esc(C.n)} از حدود ساعت ${hh(H.time[sn])} (${fa(Math.round(R.reduce((s, i) => s + (H.snowfall[i] || 0), 0) * 10) / 10).replace('.', '٫')} سانتی‌متر تا ۴ ساعت)`])
    const rn = R.find(i => (H.precipitation[i] || 0) >= 0.5 && (H.precipitation_probability[i] || 0) >= 65 && !(H.snowfall[i] > 0)); if (rn != null && ts == null) A.push(['rain', `🌧 <b>باران</b> در ${esc(C.n)} از حدود ساعت ${hh(H.time[rn])} (احتمال ${fa(H.precipitation_probability[rn])}٪)`])
    const gw = R.reduce((b, i) => (H.wind_gusts_10m[i] || 0) > (H.wind_gusts_10m[b] || 0) ? i : b, R[0]); if ((H.wind_gusts_10m[gw] || 0) >= 60) A.push(['wind', `💨 <b>باد شدید</b> در ${esc(C.n)}، تندباد تا ${fa(Math.round(H.wind_gusts_10m[gw]))} کیلومتر بر ساعت حدود ساعت ${hh(H.time[gw])}`])
    if (q && q.hourly && q.hourly.dust) { const qi = Math.max(0, q.hourly.time.indexOf(now)), D = [0, 1, 2, 3].map(k => q.hourly.dust[qi + k] || 0), mx = Math.max(...D); if (mx >= 300) A.push(['dust', `🟤 <b>${mx >= 600 ? 'طوفان گرد و خاک' : 'گرد و خاک'}</b> در ${esc(C.n)} تا چند ساعت آینده — ماسک بزنید و پنجره‌ها را ببندید`]) }
    for (const c of C.chats) for (const [k, text] of A) {
      const key = 'n10:wxs:' + c + ':' + k; if (await fs.get(key)) continue
      await fs.put(key, '1', { expirationTtl: 6 * 3600 })
      await call(env, 'sendMessage', { chat_id: c, text: text + '\n<i>پیش‌بینی چند ساعت آینده، نه قطعی</i>', parse_mode: 'HTML' })
    }
    // 29 Dec (owner): with rain, snow or a storm on the way, the 12 h radar video follows the note (once per 6 h per group)
    if (A.some(([k]) => k === 'storm' || k === 'snow' || k === 'rain')) for (const c of C.chats) {
      const vk = 'n10:wxv:' + c; if (await fs.get(vk)) continue
      await fs.put(vk, '1', { expirationTtl: 6 * 3600 })
      try { const { sendWxRadar } = await import('./gwxradar.js'); await sendWxRadar(env, c, 0, 12) } catch (e) {}
    }
  }
}

// ---- 🛡 the scam guard (rules only, no AI per message) ----
let ADM = {}
async function adminsOf(env, chat) { const a = ADM[chat]; if (a && Date.now() - a.t < 3600e3) return a.v; const r = await call(env, 'getChatAdministrators', { chat_id: chat }); const v = r && r.ok ? r.result.filter(x => !x.user.is_bot).map(x => x.user.id) : []; ADM[chat] = { t: Date.now(), v }; return v }
export async function scamScan(env, m) {
  const t = String(m.text || m.caption || ''); if (t.length < 12 || !m.chat || m.chat.type === 'private') return false
  const urls = urlsOf(t), hits = SCAM.filter(([r]) => r.test(t)).map(x => x[1]); if (!urls.length && hits.length < 2) return false
  if (!(await n10On(env, m.chat.id, 'scam'))) return false
  const u = m.from || {}; if (m.sender_chat && m.sender_chat.id === m.chat.id) return false
  const admins = await adminsOf(env, m.chat.id); if (admins.includes(u.id)) return false
  let red = false, yellow = false, why = ''
  for (const x of urls) { const r = await checkLink(x).catch(() => null); if (!r) continue; if (r.flags.some(f => f[0] === '🔴')) { red = true; why = why || r.flags.find(f => f[0] === '🔴')[1].replace(/<[^>]+>/g, '') } else if (r.flags.length) yellow = true }
  const bad = red || (urls.length && hits.length >= 1 && (hits.length >= 2 || yellow)) || hits.length >= 3
  if (!bad) return false
  why = why || hits[0] || 'نشانه‌های رایج کلاهبرداری'
  await call(env, 'deleteMessage', { chat_id: m.chat.id, message_id: m.message_id })
  const who = esc((u.first_name || '') + (u.last_name ? ' ' + u.last_name : '')).slice(0, 40) || 'یک کاربر'
  const n = await say(env, m.chat.id, `🛡 یک پیام مشکوک به کلاهبرداری از ${who} پاک شد.\n<i>${esc(why.slice(0, 140))}</i>\nهیچ‌وقت رمز، کد تأیید و CVV2 را برای کسی نفرستید.`)
  if (n && n.ok) setTimeout(() => call(env, 'deleteMessage', { chat_id: m.chat.id, message_id: n.result.message_id }), 90e3)
  const rep = `🛡 <b>پیام مشکوک پاک شد</b> در «${esc(m.chat.title || 'گروه')}»\n👤 ${who}${u.username ? ' (@' + esc(u.username) + ')' : ''} · <code>${u.id}</code>\n⚠️ ${esc(why.slice(0, 160))}\n\n${esc(t.slice(0, 600))}\n\n<i>اگر اشتباه بود، ضد کلاهبرداری را در /panel خاموش کنید.</i>`
  for (const a of [...new Set([...admins, env.TELEGRAM_ADMIN_ID].filter(Boolean).map(String))].slice(0, 12)) await call(env, 'sendMessage', { chat_id: a, text: rep, parse_mode: 'HTML', link_preview_options: { is_disabled: true } })
  return true
}

// the Iranian games starting in 40–70 minutes (their kick-off times are kept by the live-goals timer, gfoot.js)
async function iranSoon(env) {
  const fs = FS(env), page = await f11('/tournament/27', 300); if (!page) return []
  const out = []
  for (const x of [...page.matchAll(/match\/(\d+)[^"]*"[^>]*data-status="(\d+)"/g)].slice(0, 40)) {
    if (+x[2] === 6) continue
    const t = +(await fs.get('f11:t:' + x[1]) || 0), d = t - Date.now(); if (!t || d > 70 * 6e4 || d < 40 * 6e4) continue
    const b = await f11('/match/' + x[1], 300), m = b && f11Match(b, x[1]); if (m && m.state === 'pre') out.push(m)
  }
  return out
}
// ---- 🔮 the card an hour before the game, for groups that follow a team (/goals on) and turned it on ----
export async function preCardCron(env) {
  const on = await list(env, 'precard'); if (!on.length) return
  const fs = FS(env), subs = {}
  for (const c of on) for (const t of JSON.parse(await fs.get('goals:' + c) || '[]')) if (!t.startsWith('L:')) (subs[t] = subs[t] || []).push(c)
  const ts = Object.keys(subs); if (!ts.length) return
  const lgs = [...new Set(ts.map(t => (TEAMS.find(y => y[1] === t) || [])[2]).filter(Boolean))]
  const now = Date.now(), soon = m => m.state === 'pre' && new Date(m.t) - now < 70 * 6e4 && new Date(m.t) - now > 40 * 6e4
  const ms = (await Promise.all(lgs.filter(l => l !== 'irn.1').concat(['uefa.champions', 'uefa.europa', 'afc.champions']).map(l => board(l, new Date()).then(r => r.map(m => ({ ...m, lg: m.lg || l }))).catch(() => [])))).flat().filter(soon)
  if (lgs.includes('irn.1')) ms.push(...await iranSoon(env).catch(() => []))
  for (const m of ms) {
    const to = [...new Set(ts.filter(t => same(m.h, t) || same(m.a, t)).flatMap(t => subs[t]))]; if (!to.length) continue
    const k = 'n10:pc:' + m.id; if (await fs.get(k)) continue
    await fs.put(k, '1', { expirationTtl: 2 * 86400 })
    const P = await build(nm(m.h), nm(m.a)).catch(() => null); if (!P || P.err || P.msg || !P.m) continue
    for (const c of to) await predAnswer(env, c, 0, ['pred', nm(m.h), nm(m.a)], null, P).catch(() => {})
  }
}

// ---- the commands ----
export async function n10Cmd(env, chat, m, w, isAdm) {
  const reply = m && m.message_id
  if (w[0] === 'ptab') return say(env, chat, await ptabText(env, chat), reply)
  if (w[0] === 'acc') return say(env, chat, await accText(env), reply)
  if (w[0] === 'player') { await call(env, 'sendChatAction', { chat_id: chat, action: 'typing' }); return say(env, chat, await playerText(w[1]).catch(() => 'آمار بازیکن الان در دسترس نیست؛ کمی بعد دوباره بپرس.'), reply) }
  if (w[0] === 'wxcity') return wxCity(env, chat, w[1], isAdm, reply)
}
