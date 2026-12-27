// Other sports for groups that turn it on in /panel (owner, 27 Dec: «NBA, wrestling, volleyball, everything»):
//   🏀 NBA: every morning at 08:30 Tehran, last night's results with each game's top scorer, and the conference leaders
//   🤼 Iran's other sports (wrestling, volleyball, futsal, basketball, taekwondo, weightlifting…): the day's news in short
//      lines at 22:00 — no channel or source is ever named
import { FS, readChannel, faFix } from './feed.js'
import { runChain } from './llm.js'
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
async function call(env, method, body) { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} } }
const UA = { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36', Accept: 'application/json' } }
const jget = async u => { try { const r = await fetch(u, { ...UA, signal: AbortSignal.timeout(9000) }); return r.ok ? await r.json() : null } catch (e) { return null } }
const teh = () => new Date(Date.now() + 3.5 * 36e5)
export async function sportsToggle(env, chat) {
  const fs = FS(env), L = JSON.parse(await fs.get('sp:chats') || '[]'), on = !L.some(x => String(x) === String(chat))
  await fs.put('sp:chats', JSON.stringify(on ? [...L, chat] : L.filter(x => String(x) !== String(chat)))); return on
}
const NBAFA = { 'Los Angeles Lakers': 'لیکرز', 'Golden State Warriors': 'گلدن استیت', 'Boston Celtics': 'سلتیکس', 'Milwaukee Bucks': 'باکس', 'Denver Nuggets': 'ناگتس', 'Phoenix Suns': 'سانز', 'Miami Heat': 'هیت', 'Dallas Mavericks': 'مِوریکس', 'Oklahoma City Thunder': 'تاندر', 'New York Knicks': 'نیکس', 'Philadelphia 76ers': 'سیکسرز', 'Minnesota Timberwolves': 'تیمبرولوز', 'Cleveland Cavaliers': 'کاوالیرز', 'LA Clippers': 'کلیپرز', 'Chicago Bulls': 'بولز', 'San Antonio Spurs': 'اسپرز', 'Houston Rockets': 'راکتس', 'Memphis Grizzlies': 'گریزلیز', 'Sacramento Kings': 'کینگز', 'Indiana Pacers': 'پیسرز', 'Orlando Magic': 'مجیک', 'Atlanta Hawks': 'هاکس', 'Brooklyn Nets': 'نتس', 'Toronto Raptors': 'رپترز', 'Charlotte Hornets': 'هورنتس', 'Detroit Pistons': 'پیستونز', 'Washington Wizards': 'ویزاردز', 'Utah Jazz': 'جاز', 'Portland Trail Blazers': 'بلیزرز', 'New Orleans Pelicans': 'پلیکانز' }
const nb = n => NBAFA[n] || n
export async function nbaText() {
  const d = new Date(Date.now() - 864e5 + 3.5 * 36e5), ymd = x => x.toISOString().slice(0, 10).replace(/-/g, '')
  const j = await jget('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=' + ymd(d) + '-' + ymd(new Date(d.getTime() + 864e5)))
  const ev = (j && j.events || []).filter(e => e.status && e.status.type && e.status.type.completed && Date.now() - Date.parse(e.date) < 30 * 36e5)
  if (!ev.length) return ''
  const rows = ev.map(e => { const c = e.competitions[0], h = c.competitors.find(x => x.homeAway === 'home'), a = c.competitors.find(x => x.homeAway === 'away')
    const lead = (c.competitors.flatMap(x => (x.leaders || []).filter(l => l.name === 'points' || l.name === 'pointsPerGame').flatMap(l => l.leaders || []).map(l => ({ n: l.athlete && l.athlete.displayName, v: l.displayValue }))).sort((p, q) => parseFloat(q.v) - parseFloat(p.v))[0]) || null
    const w = +h.score > +a.score ? h : a
    return `🏀 ${esc(nb(a.team.displayName))} <b>${fa(a.score)} - ${fa(h.score)}</b> ${esc(nb(h.team.displayName))}${lead && lead.n ? `\n   ⭐ ${esc(lead.n)} ${fa(String(lead.v).replace(/\D.*/, ''))} امتیاز` : ''}` })
  let st = ''
  try { const s = await jget('https://site.api.espn.com/apis/v2/sports/basketball/nba/standings')
    st = (s && s.children || []).map(cf => { const en = (cf.standings && cf.standings.entries || []).map(e => ({ n: e.team.displayName, w: (e.stats.find(x => x.name === 'wins') || {}).value, l: (e.stats.find(x => x.name === 'losses') || {}).value })).sort((p, q) => q.w / (q.w + q.l || 1) - p.w / (p.w + p.l || 1)).slice(0, 3)
      return `${/East/i.test(cf.name) ? 'شرق' : 'غرب'}: ` + en.map((e, i) => `${fa(i + 1)}. ${esc(nb(e.n))} (${fa(e.w)}-${fa(e.l)})`).join('، ') }).join('\n') } catch (e) {}
  return `🏀 <b>نتایج NBA دیشب</b>\n\n${rows.join('\n')}${st ? '\n\n🏆 <b>صدر کنفرانس‌ها</b>\n' + st : ''}`
}
const OTHER = /کشتی|والیبال|فوتسال|بسکتبال|تکواندو|وزنه[‌ ]?برداری|جودو|کاراته|تنیس|هندبال|ووشو|بوکس|دوومیدانی|شنا|تیراندازی|دوچرخه|اسکی|المپیک|بازی‌های آسیایی|قهرمانی جهان|لیگ ملت‌ها/
// without the AI: one clean line per news item — its first real sentence, no «tap the names…» or «follow…» lines
const CTA = /لمس|کلیک|ببینید|ببین|دنبال کن|عضو شو|عضو شوید|لینک|اینجا|👇|🔗|⬇️|join|کانال|صفحه‌ی ما|بیشتر بخوانید/i
function tidy(news) {
  const out = [], seen = new Set()
  for (const x of news) {
    const ls = String(x).split(/\n+/).map(l => l.replace(/^[\s\p{Extended_Pictographic}\uFE0F\u200D🇦-🇿]+/u, '').trim()).filter(l => l.length > 12 && !CTA.test(l))
    if (!ls.length) continue
    let t = ls[0]; const cut = t.search(/[.!؟?](\s|$)/); if (cut > 40) t = t.slice(0, cut + 1)
    if (t.length > 170) t = t.slice(0, t.lastIndexOf(' ', 165)) + '…'
    const k = t.slice(0, 30); if (seen.has(k)) continue; seen.add(k)
    const e = /والیبال/.test(t) ? '🏐' : /کشتی/.test(t) ? '🤼' : /فوتسال/.test(t) ? '⚽' : /بسکتبال/.test(t) ? '🏀' : /تکواندو|کاراته|جودو|ووشو|بوکس/.test(t) ? '🥋' : /وزنه/.test(t) ? '🏋️' : /تنیس/.test(t) ? '🎾' : '🏅'
    out.push(e + ' ' + t); if (out.length >= 6) break
  }
  return out.join('\n')
}
export async function otherText(env, fs) {
  const seen = JSON.parse(await fs.get('sp:seen') || '[]'), news = []
  for (const ch of ['varzesh3']) { const L = await readChannel(ch).catch(() => []); for (const p of L.slice(-40)) { const t = String(p.text || ''); if (!OTHER.test(t) || seen.includes(ch + p.id)) continue; seen.push(ch + p.id); news.push(t.replace(/@\w+|https?:\/\/\S+|t\.me\/\S+|#\S+/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, 600)) } }
  await fs.put('sp:seen', JSON.stringify(seen.slice(-300)))
  if (!news.length) return ''
  let body = ''
  try { const r = await runChain(env, 'You edit a Persian sports channel. Turn these news items about Iranian and world sports other than football (wrestling, volleyball, futsal, basketball, taekwondo…) into 4-8 short Persian bullet lines, each starting with a fitting emoji, the most important first, keeping every name, score and result exactly and fixing spelling. Never name a news agency, website, channel or @id. No opinion. Only the lines.', [{ role: 'user', content: news.slice(0, 14).join('\n---\n') }], { budget: 40000 })
    body = String(r && r.answer || '').trim() } catch (e) {}
  if (!body) body = tidy(news)
  body = esc(body.replace(/\*\*/g, '')).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
  return `🤼 <b>ورزش‌های دیگر امروز</b>\n\n${faFix(body)}`
}
export async function sportsCron(env) {
  const fs = FS(env), to = JSON.parse(await fs.get('sp:chats') || '[]'); if (!to.length) return
  const t = teh(), day = t.toISOString().slice(0, 10), hm = t.getUTCHours() * 60 + t.getUTCMinutes()
  if (hm >= 510 && hm < 540 && (await fs.get('sp:nba')) !== day) { await fs.put('sp:nba', day); const x = await nbaText(); if (x) for (const c of to) await call(env, 'sendMessage', { chat_id: c, text: x, parse_mode: 'HTML', disable_web_page_preview: true }) }
  if (hm >= 1320 && hm < 1350 && (await fs.get('sp:oth')) !== day) { await fs.put('sp:oth', day); const x = await otherText(env, fs); if (x) for (const c of to) await call(env, 'sendMessage', { chat_id: c, text: x, parse_mode: 'HTML', disable_web_page_preview: true }) }
}
