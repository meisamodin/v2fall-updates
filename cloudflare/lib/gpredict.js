// 28 Dec (owner: «predict the match from the games, the line-ups and the past results, and warn that it is not the
// real result»): «پیش‌بینی استقلال و پرسپولیس», «تحلیل بازی رئال و بارسا», «استقلال پرسپولیس کی می‌بره؟»,
// «پیش‌بینی بازی بعدی استقلال». Not the /predict game (that one is people guessing in a group).
//
// The numbers come from a small Poisson model, not from the AI: each side's goals scored and conceded per game (home
// and away separately when the source has them), pulled toward the league average when few games were played, nudged
// by the last five results, and the usual home edge. The AI only writes two or three sentences about those numbers,
// and every answer ends with the warning that this is a guess from statistics, not the result.
import { jget, board, same, nm, when, TEAMS, LN, tableRows, lineups, f11, API, iranNews } from './gfoot.js'
import { runChain } from './llm.js'
import { sendTablePhoto } from './gtable.js'

const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const fa1 = x => fa((Math.round(x * 10) / 10).toFixed(1)).replace('.', '٫')
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const strip = x => String(x || '').replace(/<[^>]+>/g, ' ').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
export const PRED_WARN = '⚠️ این فقط یک پیش‌بینی آماری از روی نتایج و آمار گذشته است، نه نتیجه‌ی واقعی بازی. فوتبال غیرقابل‌پیش‌بینی است؛ برای شرط‌بندی یا هر تصمیم مالی از آن استفاده نکنید.'

// ---- the question ----
const SEP = /\s+(?:و|با|-|–|—|مقابل|برابر|در برابر|vs\.?|ضد)\s+/i
const TAIL = /\s+(?:امروز|امشب|فردا|این هفته|چی ?میشه|چه ?میشه|چند ?چند ?میشه|کی ?می ?بره|کی ?برنده ?(?:میشه|است)?|نتیجه ?(?:اش|ش)? ?چی ?میشه)\s*$/
export function predWord(t) {
  t = String(t || '').replace(/\u200c/g, ' ').replace(/[؟?!.]+$/, '').replace(/\s+/g, ' ').trim(); if (t.length > 70) return null
  let m = /^(?:پیش ?بینی|پیشبینی|پیش‌بینی|تحلیل|آنالیز|انالیز)(?: ی)?(?: (?:آماری|بازی|مسابقه|نتیجه(?: ی)?|دیدار))*(?: (?:بعدی|آینده))? (.{2,60})$/.exec(t)
  let body = m ? m[1] : ''
  // 28 Dec: the verb at the end — «بازی استقلال و خیبر که فردا هست رو پیش بینی کن», «استقلال خیبر رو پیش‌بینی کن»
  if (!body) { const e = /^(.{2,60}?)\s*(?:(?:را|رو|و)\s+)?(?:پیش ?بینی|پیشبینی|تحلیل|آنالیز|انالیز)\s*(?:کن|بکن|کنید|بکنید|کن ببینم|می ?کنی|میکنی|کن لطفا|لطفا)?$/.exec(t); if (e) body = e[1] }
  // chat fillers: «ک / که فردا هست(و)», «هستو», «امروزو»
  if (body) body = body.replace(/\s+(?:ک|که)\s+(?:امروز|امشب|فردا|پس ?فردا|این هفته)?\s*(?:هست|است|داره|دارن|داریم)?\s*(?:و|رو|را)?$/, '').replace(/\s+(?:هستو|هست|رو|را)$/, '').replace(/(امروز|امشب|فردا)و$/, '$1').trim()
  if (!body) { const q = /^(?:بازی |مسابقه |دیدار )?(.{2,50}?)(?:\s+(?:کی ?می ?بره|کی ?برنده ?(?:میشه|است)|چند ?چند ?میشه|نتیجه ?(?:اش|ش)? ?چی ?میشه|چی ?میشه))$/.exec(t); if (q && SEP.test(' ' + q[1].trim() + ' ') || (q && q[1].split(' ').length <= 4)) body = q ? q[1] : '' }
  if (!body) return null
  body = body.replace(TAIL, '').replace(/^(?:بازی|مسابقه|دیدار) /, '').replace(/ (?:بعدی|آینده)$/, '').trim()
  const parts = body.split(SEP).map(x => x.replace(/^(?:تیم|بازی) /, '').trim()).filter(Boolean)
  if (!parts.length || parts.length > 2 || parts.some(p => p.length < 2 || p.length > 30)) return null
  // only football: a known team, or «بازی / مسابقه / دیدار» in the question (not «پیش‌بینی هوا» or «قیمت دلار»)
  if (!parts.some(p => TEAMS.some(x => x[3].test(p))) && !(/(?:^|\s)(?:بازی|مسابقه|دیدار)(?:\s|$)/.test(t) && parts.length === 2)) return null
  if (/هوا|باران|برف|دما|قیمت|دلار|طلا|بورس|ارز|بیت ?کوین|کنکور|انتخابات/.test(body)) return null
  // two teams written with no «و» between them: «استقلال پرسپولیس»
  if (parts.length === 1) { const two = splitTwo(parts[0]); if (two) return ['pred', ...two] }
  return ['pred', ...parts]
}
function splitTwo(s) {
  const hit = TEAMS.filter(x => x[3].test(s)).map(x => [x, s.search(x[3])]).sort((a, b) => a[1] - b[1])
  return hit.length >= 2 && hit[0][0] !== hit[1][0] ? [hit[0][0][0], hit[1][0][0]] : null
}

// ---- Iran: the league page has the tables (all games, home, away), a team's page its games and last-five form ----
async function iranTables() {
  const b = await f11('/tournament/27', 600); if (!b) return null
  const out = {}
  for (const sec of b.split('data-pitch="').slice(1)) {
    const kind = sec.slice(0, sec.indexOf('"')); if (!/^(overall|home|away)$/.test(kind) || out[kind]) continue
    const rows = sec.split('data-teamId="').slice(1).map(x => {
      const g = k => strip((new RegExp('standings-value ' + k + '">([^<]*)<').exec(x) || [])[1] || '')
      const name = strip((/<a [^>]*>([^<]+)<\/a>/.exec(x) || [])[1] || ''), href = (/href="https?:\/\/footba11\.co(\/team\/\d+\/[^"]+)"/.exec(x) || [])[1] || ''
      const [gf, ga] = g('goals').split(':').map(Number)
      return { id: x.slice(0, x.indexOf('"')), name, href, gp: +g('played') || 0, w: +g('wins') || 0, d: +g('draws') || 0, l: +g('losses') || 0, gf: gf || 0, ga: ga || 0, pts: +g('points') || 0 }
    }).filter(r => r.name)
    const seen = new Set(); out[kind] = rows.filter(r => !seen.has(r.id) && seen.add(r.id))
  }
  return out.overall && out.overall.length >= 10 ? out : null
}
// a team's page: its games (played with the score, and the next ones) and its last five in the league table
async function iranTeam(href) {
  const b = await f11(encodeURI(decodeURI(href)), 900); if (!b) return null
  const games = []
  for (const blk of b.split('class="match-row').slice(1)) {
    const tn = [...blk.matchAll(/class="teamname">([^<]+)</g)].map(x => x[1].trim()); if (tn.length < 2) continue
    const hs = (/home-score">\s*(\d+)/.exec(blk) || [])[1], as = (/away-score">\s*(\d+)/.exec(blk) || [])[1]
    const date = strip((/class="kickoff">\s*<div>([^<]+)<\/div>/.exec(blk) || [])[1] || ''), clock = strip((/class="elapsed[^"]*">([^<]*)</.exec(blk) || [])[1] || '')
    games.push({ h: tn[0], a: tn[1], hs: hs == null ? null : +hs, as: as == null ? null : +as, date, clock, done: hs != null && /FT|پایان/.test(clock) })
  }
  const forms = {}
  for (const row of b.split('data-teamId="').slice(1)) { const n = strip((/<a [^>]*>([^<]+)<\/a>/.exec(row) || [])[1] || ''); const f = [...row.slice(0, 2500).matchAll(/class="form ([wdl])"/g)].map(x => x[1]); if (n && f.length && !forms[n]) forms[n] = f }
  return { games, forms }
}
// «05/10/08» (the site's Jalali yy/mm/dd) → «۸ دی»
const JM = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
const jd = s => { const m = /(\d{1,2})\/(\d{1,2})\/(\d{1,2})$/.exec(String(s || '')); return m && +m[2] >= 1 && +m[2] <= 12 ? fa(+m[3]) + ' ' + JM[+m[2] - 1] : fa(s || '') }
const findIran = (rows, q) => { const s = String(q).trim(); const t = TEAMS.find(x => x[2] === 'irn.1' && x[3].test(s)); return rows.find(r => t ? t[3].test(r.name) && !(t[1] === 'Esteghlal' && /خوزستان/.test(r.name)) : r.name === s) || rows.find(r => !t && (r.name.includes(s) || s.includes(r.name))) }

// ---- ESPN (every other league) ----
async function espnTeams(lg) { const j = await jget(API + lg + '/teams', 3600); return ((j && j.sports && j.sports[0] && j.sports[0].leagues && j.sports[0].leagues[0] && j.sports[0].leagues[0].teams) || []).map(x => x.team) }
async function espnForm(lg, id) {
  const j = await jget(API + lg + '/teams/' + id + '/schedule', 900); const ev = (j && j.events) || []
  const R = []
  for (const e of ev) { const c = e.competitions && e.competitions[0]; if (!c || !(c.status && c.status.type && c.status.type.completed)) continue
    const me = (c.competitors || []).find(x => String(x.id) === String(id)), op = (c.competitors || []).find(x => String(x.id) !== String(id)); if (!me || !op) continue
    const a = +(me.score && (me.score.value ?? me.score.displayValue)), b = +(op.score && (op.score.value ?? op.score.displayValue)); if (isNaN(a) || isNaN(b)) continue
    R.push({ t: e.date, gf: a, ga: b, home: me.homeAway === 'home', op: op.team && op.team.displayName, r: a > b ? 'w' : a < b ? 'l' : 'd' }) }
  return R.sort((x, y) => new Date(x.t) - new Date(y.t)).slice(-6)
}

// ---- the model ----
const pois = (k, l) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p }
const shrink = (x, n, k = 5) => (n * x + k) / (n + k) // a ratio pulled toward 1 (the average) while n is small
const formAdj = f => { if (!f || !f.length) return 1; const p = f.slice(-5).reduce((s, r) => s + (r === 'w' ? 3 : r === 'd' ? 1 : 0), 0) / (3 * Math.min(5, f.length)); return 1 + 0.18 * (p - 0.5) }
function model(H, A, avg, venue, derby) {
  // H, A: { gp, gf, ga, hgp, hgf, hga, agp, agf, aga, form } · avg: { g (goals per team per game), h, a } · venue: 'home' | 'neutral'
  const useSplit = venue === 'home' && H.hgp >= 3 && A.agp >= 3 && avg.h && avg.a
  let lh, la
  if (useSplit) {
    lh = avg.h * shrink((H.hgf / H.hgp) / avg.h, H.hgp) * shrink((A.aga / A.agp) / avg.h, A.agp)
    la = avg.a * shrink((A.agf / A.agp) / avg.a, A.agp) * shrink((H.hga / H.hgp) / avg.a, H.hgp)
  } else {
    const g = avg.g || 1.3, hf = venue === 'home' ? 1.12 : 1
    lh = g * shrink((H.gf / Math.max(1, H.gp)) / g, H.gp) * shrink((A.ga / Math.max(1, A.gp)) / g, A.gp) * hf
    la = g * shrink((A.gf / Math.max(1, A.gp)) / g, A.gp) * shrink((H.ga / Math.max(1, H.gp)) / g, H.gp) / hf
  }
  lh *= formAdj(H.form) / Math.sqrt(formAdj(A.form)); la *= formAdj(A.form) / Math.sqrt(formAdj(H.form))
  if (derby) { lh *= 0.88; la *= 0.88 } // big derbies are tight: fewer goals than either side's average
  lh = Math.min(4, Math.max(0.15, lh)); la = Math.min(4, Math.max(0.15, la))
  let ph = 0, pd = 0, pa = 0, o25 = 0, btts = 0; const sc = []
  for (let i = 0; i <= 7; i++) for (let j = 0; j <= 7; j++) { const p = pois(i, lh) * pois(j, la); if (i > j) ph += p; else if (i === j) pd += p; else pa += p; if (i + j >= 3) o25 += p; if (i && j) btts += p; sc.push([i, j, p]) }
  // a little more weight on the draw than Poisson gives (it is known to under-count draws)
  { const b = 0.04 * (1 - Math.abs(ph - pa)), w = ph + pa; pd += b; ph -= b * ph / w; pa -= b * pa / w }
  const s = ph + pd + pa; ph /= s; pd /= s; pa /= s
  sc.sort((x, y) => y[2] - x[2])
  return { lh, la, ph, pd, pa, o25, btts, top: sc.slice(0, 3) }
}
const DERBY = [['Esteghlal', 'Persepolis'], ['Real Madrid', 'Barcelona'], ['Internazionale', 'AC Milan'], ['Liverpool', 'Everton'], ['Manchester United', 'Manchester City'], ['Arsenal', 'Tottenham Hotspur'], ['Sepahan', 'Zob Ahan'], ['Tractor', 'Persepolis']]
const isDerby = (a, b) => DERBY.some(([x, y]) => (same(a, x) && same(b, y)) || (same(a, y) && same(b, x)) || (a === x && b === y) || (a === y && b === x))

// ---- the card ----
// numbers inside a Persian line keep their place (resvg lays bidi text out on its own)
const rtl = t => '\u200f' + String(t).replace(/([۰-۹0-9][۰-۹0-9:٫.\/]*)/g, '\u200f$1\u200f')
export function predSvg(P) {
  const W = 1080, H = 1080, pc = x => Math.round(x * 100)
  const bar = (y, label, p, c) => `<text x="${W - 70}" y="${y}" text-anchor="end" direction="rtl" font-size="34" font-weight="700" fill="#e2e8f0">${esc(label)}</text><text x="70" y="${y}" font-size="34" font-weight="800" fill="${c}">${fa(pc(p))}٪</text>
<rect x="70" y="${y + 18}" width="${W - 140}" height="22" rx="11" fill="#ffffff" fill-opacity=".08"/><rect x="${W - 70 - (W - 140) * p}" y="${y + 18}" width="${(W - 140) * p}" height="22" rx="11" fill="${c}"/>`
  // 29 Dec (owner: «عکس هم یه‌دست باشه»): drawn ✓ / − / ✗ like the text's ✅ ➖ ❌ (were the letters ب م ش), and oldest on
  // the right as the text says («از راست: قدیمی تا جدید»)
  const fchip = (f, x0, y) => { const a = (f || []).slice(-5); return a.map((r, i) => { const x = x0 + (a.length - 1 - i) * 62, cx = x + 26, cy = y + 26
    const mark = r === 'w' ? `<path d="M${cx - 13} ${cy + 1} L${cx - 4} ${cy + 10} L${cx + 14} ${cy - 10}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`
      : r === 'd' ? `<line x1="${cx - 12}" y1="${cy}" x2="${cx + 12}" y2="${cy}" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`
      : `<path d="M${cx - 11} ${cy - 11} L${cx + 11} ${cy + 11} M${cx + 11} ${cy - 11} L${cx - 11} ${cy + 11}" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`
    return `<rect x="${x}" y="${y}" width="52" height="52" rx="14" fill="${r === 'w' ? '#22c55e' : r === 'd' ? '#64748b' : '#ef4444'}"/>${mark}` }).join('') }
  const [s1, s2] = P.m.top[0]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Vazirmatn">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1222"/><stop offset="1" stop-color="#14213d"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<g opacity=".05" font-size="46" font-weight="800" fill="#fff">${Array.from({ length: 6 }, (_, r) => Array.from({ length: 3 }, (_, c) => `<text x="${80 + c * 380 + (r % 2) * 190}" y="${120 + r * 180}" transform="rotate(-24 ${80 + c * 380} ${120 + r * 180})">V2Fall</text>`).join('')).join('')}</g>
<text x="${W - 70}" y="92" text-anchor="end" direction="rtl" font-size="30" fill="#94a3b8">پیش‌بینی آماری${P.lg ? ' · ' + esc(P.lg) : ''}</text>
<text x="${W - 270}" y="200" text-anchor="middle" direction="rtl" font-size="${P.hn.length > 12 ? 40 : 52}" font-weight="800" fill="#f8fafc">${esc(P.hn)}</text>
<text x="270" y="200" text-anchor="middle" direction="rtl" font-size="${P.an.length > 12 ? 40 : 52}" font-weight="800" fill="#f8fafc">${esc(P.an)}</text>
<text x="${W - 270}" y="236" text-anchor="middle" font-size="24" fill="#64748b">${P.whenTxt.includes('میزبان') ? 'میزبان' : ''}</text>
<text x="${W - 270}" y="380" text-anchor="middle" font-size="130" font-weight="800" fill="#7dd3fc">${fa(s1)}</text>
<text x="${W / 2}" y="360" text-anchor="middle" font-size="70" font-weight="800" fill="#475569">–</text>
<text x="270" y="380" text-anchor="middle" font-size="130" font-weight="800" fill="#7dd3fc">${fa(s2)}</text>
<text x="${W / 2}" y="270" text-anchor="middle" direction="rtl" font-size="26" fill="#94a3b8">${esc(rtl(P.whenTxt.replace(/ · میزبان.*$/, '')))}</text>
<text x="${W / 2}" y="448" text-anchor="middle" direction="rtl" font-size="28" fill="#cbd5e1">محتمل‌ترین نتیجه</text>
${bar(530, 'برد ' + P.hn, P.m.ph, '#22c55e')}${bar(620, 'مساوی', P.m.pd, '#94a3b8')}${bar(710, 'برد ' + P.an, P.m.pa, '#f59e0b')}
<text x="${W - 70}" y="822" text-anchor="end" direction="rtl" font-size="28" fill="#e2e8f0">فرم ۵ بازی آخر ${esc(P.hn)}</text>${fchip(P.hf, 70, 790)}
<text x="${W - 70}" y="896" text-anchor="end" direction="rtl" font-size="28" fill="#e2e8f0">فرم ۵ بازی آخر ${esc(P.an)}</text>${fchip(P.af, 70, 864)}
<text x="${W / 2}" y="975" text-anchor="middle" direction="rtl" font-size="25" fill="#fbbf24">این پیش‌بینی آماری است، نه نتیجه‌ی واقعی بازی</text>
<g font-size="26" font-weight="700" fill="#94a3b8"><text x="${W / 2 + 150}" y="${H - 40}" text-anchor="end" direction="rtl">ساخته شده توسط</text><text x="${W / 2 - 60}" y="${H - 40}" text-anchor="end" fill="#e2e8f0">V2Fall</text></g></svg>`
}

// ---- the answer ----
const say = (x, hn, an) => x[0] === x[1] ? `مساوی ${fa(x[0])}–${fa(x[1])}` : `${fa(Math.max(x[0], x[1]))}–${fa(Math.min(x[0], x[1]))} به سود ${x[0] > x[1] ? hn : an}`
const FAR = { w: 'ب', d: 'م', l: 'ش' }
// 29 Dec (owner: «اون م م م اینا چیه؟»): the form as ✅ ➖ ❌ (oldest first, as the letters were) instead of ب م ش
// second look (owner: «خیلی بد فرم نیست با تیک‌ها؟»): small same-size dots and the count in words
const fIcons = f => (f && f.length ? f.slice(-5).map(r => ({ w: '🟢', d: '⚪️', l: '🔴' })[String(r).toLowerCase()] || '⚪️').join('') : '—')
const fSum = f => { const a = (f || []).slice(-5).map(r => String(r).toLowerCase()), n = k => a.filter(x => x === k).length; return a.length ? [n('w') && fa(n('w')) + ' برد', n('d') && fa(n('d')) + ' مساوی', n('l') && fa(n('l')) + ' باخت'].filter(Boolean).join('، ') : '' }
const fLine = f => (f && f.length ? f.slice(-5).map(r => FAR[r]).join(' ') : '—')
export async function predAnswer(env, chat, reply, w, cap, built, tail = '') {
  const send = cap || (text => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, parse_mode: 'HTML', reply_to_message_id: reply, allow_sending_without_reply: true, link_preview_options: { is_disabled: true } }) }).catch(() => null))
  const qa = w[1], qb = w[2] || ''
  const P = built || await build(qa, qb).catch(e => ({ err: String(e && e.message || e) }))
  if (!P || P.err) return send(P && P.msg ? P.msg : 'برای این بازی آمار کافی پیدا نکردم که پیش‌بینی درستی بدهم. نام دو تیم را کامل بنویس، مثلاً: «پیش‌بینی استقلال و سپاهان»')
  // two or three sentences from the AI about these numbers only (cached per match for half an hour)
  const key = 'pr:' + [P.hn, P.an, P.whenTxt].join('|').slice(0, 200)
  let note = ''
  try { note = (await env.CODES.get(key)) || '' } catch (e) {}
  if (!note) {
    const facts = [`MATCH: ${P.hn} vs ${P.an} (${P.venueTxt})`, `MODEL (Poisson from this season): ${P.hn} win ${Math.round(P.m.ph * 100)}%, draw ${Math.round(P.m.pd * 100)}%, ${P.an} win ${Math.round(P.m.pa * 100)}%; expected goals ${P.m.lh.toFixed(2)}-${P.m.la.toFixed(2)}; most likely ${P.m.top.map(x => x[0] + '-' + x[1]).join(', ')}`,
      `${P.hn}: ${P.hs}`, `${P.an}: ${P.as}`, P.extra || ''].filter(Boolean).join('\n')
    const r = await Promise.race([runChain(env, 'You write two or three short sentences in Persian for a Telegram football group: a neutral pre-match read of the numbers below (form, attack, defence, home/away). Use ONLY these facts, no other numbers, no players unless listed, no source or website names. Never cheer for a side. Do not repeat the percentages. Plain text, no lists, no emojis.', [{ role: 'user', content: facts }], { maxTokens: 260, role: 'bg', budget: 12000 }).catch(() => null), new Promise(r => setTimeout(() => r(null), 12000))])
    note = String(r && r.answer || '').replace(/\s+/g, ' ').trim().slice(0, 500)
    if (note) { const cut = note.lastIndexOf('.'), cut2 = Math.max(cut, note.lastIndexOf('؛')); if (cut2 > 80 && cut2 < note.length - 1) note = note.slice(0, cut2 + 1) }
    if (note) try { await env.CODES.put(key, note, { expirationTtl: 1800 }) } catch (e) {}
  }
  await predRecord(env, P).catch(() => {})
  const pc = x => fa(Math.round(x * 100)) + '٪'
  const text = `🔮 <b>پیش‌بینی آماری: ${esc(P.hn)} – ${esc(P.an)}</b>\n🗓 ${esc(P.whenTxt)}\n\n`
    + `📊 برد ${esc(P.hn)} <b>${pc(P.m.ph)}</b> · مساوی <b>${pc(P.m.pd)}</b> · برد ${esc(P.an)} <b>${pc(P.m.pa)}</b>\n`
    + `🎯 محتمل‌ترین نتیجه: <b>${esc(say(P.m.top[0], P.hn, P.an))}</b> (${pc(P.m.top[0][2])})، بعد ${P.m.top.slice(1).map(x => esc(say(x, P.hn, P.an))).join(' یا ')}\n`
    + `⚽ گل‌های مورد انتظار ${fa1(P.m.lh)} – ${fa1(P.m.la)} · بیش از ۲٫۵ گل ${pc(P.m.o25)} · گلزنی هر دو تیم ${pc(P.m.btts)}\n`
    + `📈 <b>فرم ۵ بازی اخیر</b> <i>(🟢 برد · ⚪️ مساوی · 🔴 باخت، جدیدترین سمت چپ)</i>\n▫️ ${esc(P.hn)}: ${fIcons(P.hf)}  <i>${fSum(P.hf)}</i>\n▫️ ${esc(P.an)}: ${fIcons(P.af)}  <i>${fSum(P.af)}</i>`
    + (P.lu ? `\n📋 ترکیب‌ها اعلام شده: ${esc(P.lu)}` : '')
    + (note ? `\n\n🧠 ${esc(note)}` : '') + `\n\n<i>${PRED_WARN}</i>` + tail
  if (!cap && chat) { const ok = await sendTablePhoto(env, chat, text.length <= 1024 ? text : `🔮 <b>پیش‌بینی آماری: ${esc(P.hn)} – ${esc(P.an)}</b>\n\n<i>${PRED_WARN}</i>` + tail, predSvg(P), reply).catch(() => false); if (ok) { if (text.length > 1024) await send(text); return { ok: true } } }
  return send(text)
}

export async function build(qa, qb, lgHint, fx0) {
  // 29 Dec: the channel's prediction knows its game (fx0: t, h, a, lg, id) — used when the schedule search misses it
  // («این دو تیم در برنامه‌ی سه هفته‌ی آینده نیستند» was written above a game an hour away)
  // 29 Dec: also ESPN's own English names (the line-ups post passes them with the league), not only the Persian ones
  const find = q => TEAMS.find(x => x[3].test(q) || same(q, x[1])) || (lgHint && lgHint !== 'irn.1' ? [q, q, lgHint, /^$/] : null)
  const ta = find(qa), tb = qb ? find(qb) : null
  const iran = (!ta || ta[2] === 'irn.1') && (!qb || !tb || tb[2] === 'irn.1')
  if (iran) {
    const T = await iranTables(); if (!T) return { msg: 'جدول لیگ ایران الان در دسترس نیست؛ کمی بعد دوباره بپرس.' }
    const A = findIran(T.overall, qa); if (!A) return null
    const pa = await iranTeam(A.href); if (!pa) return null
    // the fixture: the next unplayed game of A against B (or A's next game when only one team was named)
    let B = qb ? findIran(T.overall, qb) : null, fx = null
    const nexts = pa.games.filter(g => !g.done && g.hs == null)
    fx = B ? nexts.find(g => [g.h, g.a].includes(B.name) && [g.h, g.a].includes(A.name)) : nexts.find(g => g.h === A.name || g.a === A.name)
    if (!B && fx) B = T.overall.find(r => r.name === (fx.h === A.name ? fx.a : fx.h))
    if (!B) return { msg: qb ? `«${esc(qb)}» را در تیم‌های لیگ برتر پیدا نکردم.` : `بازی بعدی ${esc(A.name)} را در لیگ پیدا نکردم؛ نام هر دو تیم را بنویس.` }
    const pb = await iranTeam(B.href).catch(() => null)
    const home = fx ? (fx.h === A.name ? A : B) : A, away = home === A ? B : A
    const row = (k, n) => (T[k] || []).find(r => r.name === n) || { gp: 0, gf: 0, ga: 0 }
    const pack = (r, frm) => { const h = row('home', r.name), a = row('away', r.name); return { gp: r.gp, gf: r.gf, ga: r.ga, hgp: h.gp, hgf: h.gf, hga: h.ga, agp: a.gp, agf: a.gf, aga: a.ga, form: frm } }
    const formOf = n => (pa.forms[n] || (pb && pb.forms[n]) || [])
    const sum = (k, f) => (T[k] || []).reduce((s, r) => s + r[f], 0)
    const avg = { g: sum('overall', 'gf') / Math.max(1, sum('overall', 'gp')), h: sum('home', 'gf') / Math.max(1, sum('home', 'gp')), a: sum('away', 'gf') / Math.max(1, sum('away', 'gp')) }
    const H = pack(home, formOf(home.name)), Aw = pack(away, formOf(away.name))
    const derby = isDerby(TEAMS.find(x => x[3].test(home.name))?.[1] || home.name, TEAMS.find(x => x[3].test(away.name))?.[1] || away.name)
    const m = model(H, Aw, avg, fx ? 'home' : 'neutral', derby)
    const rk = r => T.overall.findIndex(x => x.id === r.id) + 1
    const desc = (r, p) => `rank ${rk(r)}/${T.overall.length}, ${r.pts} pts, ${r.gp} games W${r.w} D${r.d} L${r.l}, goals ${r.gf}:${r.ga}; at home ${p.hgp} games ${p.hgf}:${p.hga}; away ${p.agp} games ${p.agf}:${p.aga}; last five ${(p.form || []).join('') || 'unknown'}`
    const last = (p, n) => (p ? p.games.filter(g => g.done).slice(-4).map(g => `${g.h} ${g.hs}-${g.as} ${g.a}`).join('; ') : '')
    let news = ''; try { news = (await iranNews()).split('\n').filter(l => [home.name, away.name].some(n => l.includes(n))).slice(0, 4).join('\n') } catch (e) {}
    return { m, hn: home.name, an: away.name, hf: H.form, af: Aw.form, lg: 'لیگ برتر ایران', derby, rec: fx ? { src: 'iran', k: 'f11:' + home.name + '|' + away.name + '|' + fx.date, href: home.href, t: jt(fx.date, fx.clock) } : null,
      whenTxt: fx ? `${jd(fx.date)}${fx.clock && !/FT/.test(fx.clock) ? '، ساعت ' + fa(fx.clock) : ''} · میزبان ${home.name}` : 'این دو تیم در برنامه‌ی بازی‌های پیش رو نیستند · با فرض زمین بی‌طرف',
      venueTxt: fx ? `${home.name} at home, ${fx.date}` : 'not on the fixture list; neutral ground assumed',
      hs: desc(home, H) + (last(home === A ? pa : pb) ? '; recent: ' + last(home === A ? pa : pb) : ''), as: desc(away, Aw) + (last(away === A ? pa : pb) ? '; recent: ' + last(away === A ? pa : pb) : ''),
      extra: (derby ? 'This is a big derby (usually tight and low scoring).\n' : '') + (news ? 'RECENT NEWS LINES (do not name where they came from):\n' + news : '') }
  }
  // ESPN leagues
  if (!ta) return null
  const lg = ta[2], teams = await espnTeams(lg), A = teams.find(t => same(t.displayName, ta[1])); if (!A) return null
  const now = new Date(), cups = [lg, 'uefa.champions', 'uefa.europa', 'uefa.europa.conf'].filter((x, i, a) => a.indexOf(x) === i)
  const up = (await Promise.all(cups.map(l => board(l, now, new Date(+now + 21 * 864e5)).catch(() => [])))).flat().filter(x => x.state === 'pre' && (same(x.h, ta[1]) || same(x.a, ta[1]))).sort((x, y) => new Date(x.t) - new Date(y.t))
  let fx = tb ? up.find(x => same(x.h, tb[1]) || same(x.a, tb[1])) : up[0]
  if (!fx) { // the three-week search can come back empty (29 Dec: a game that evening was «not in the schedule») — today and tomorrow one by one
    for (const d of [0, 1]) { const day = (await Promise.all(cups.map(l => board(l, new Date(+now + d * 864e5)).catch(() => [])))).flat().filter(x => x.state === 'pre' && (same(x.h, ta[1]) || same(x.a, ta[1])) && (!tb || same(x.h, tb[1]) || same(x.a, tb[1]))); if (day.length) { fx = day[0]; break } }
  }
  if (!fx && fx0 && fx0.t && fx0.lg !== 'irn.1') fx = fx0
  const bName = tb ? tb[1] : fx ? (same(fx.h, ta[1]) ? fx.a : fx.h) : ''
  if (!bName) return { msg: `بازی بعدی ${esc(ta[0])} را پیدا نکردم؛ نام هر دو تیم را بنویس.` }
  const rows = await tableRows(lg).catch(() => null) || []
  const R = n => rows.find(r => same(n, r.name) || r.name === nm(n))
  const B = teams.find(t => same(t.displayName, bName)) || (await espnTeams(fx ? fx.lg : lg)).find(t => same(t.displayName, bName))
  const [fA, fB] = await Promise.all([espnForm(lg, A.id).catch(() => []), B ? espnForm(fx ? fx.lg : lg, B.id).catch(() => []) : []])
  const homeIsA = fx === fx0 ? true : fx ? same(fx.h, ta[1]) : true
  const pk = (nmE, F) => { const r = R(nmE) || {}; const gp = +r.gp || F.length, gf = +r.gf || F.reduce((s, x) => s + x.gf, 0), ga = +r.ga || F.reduce((s, x) => s + x.ga, 0); return { gp, gf, ga, form: F.map(x => x.r), r } }
  const PA = pk(ta[1], fA), PB = pk(bName, fB)
  const tot = rows.reduce((s, r) => s + (+r.gf || 0), 0), gps = rows.reduce((s, r) => s + (+r.gp || 0), 0)
  const H = homeIsA ? PA : PB, Aw = homeIsA ? PB : PA, hn = nm(homeIsA ? ta[1] : bName), an = nm(homeIsA ? bName : ta[1])
  const derby = isDerby(homeIsA ? ta[1] : bName, homeIsA ? bName : ta[1])
  const m = model(H, Aw, { g: gps ? tot / gps : 1.35 }, fx ? 'home' : 'neutral', derby)
  let lu = ''
  if (fx && new Date(fx.t) - now < 90 * 60e3) { const L = await lineups(fx.lg, fx.id).catch(() => null); if (L) lu = L.map(x => nm(x.team) + (x.form ? ' ' + x.form : '')).join(' · ') }
  const d = (P, F) => `${P.r && P.r.rank ? 'rank ' + P.r.rank + ', ' + P.r.pts + ' pts, ' : ''}${P.gp} games, goals ${P.gf}:${P.ga}; last results ${F.slice(-5).map(x => (x.home ? 'vs ' : 'at ') + x.op + ' ' + x.gf + '-' + x.ga).join('; ')}`
  return { m, hn, an, hf: H.form, af: Aw.form, lg: LN[fx ? fx.lg : lg] || '', lu, derby, rec: fx ? { src: 'espn', k: 'e:' + fx.id, id: fx.id, lgc: fx.lg, t: +new Date(fx.t), h: fx.h, a: fx.a } : null,
    whenTxt: fx ? `${when(fx.t)} · میزبان ${hn}` : 'این دو تیم در برنامه‌ی سه هفته‌ی آینده نیستند · با فرض زمین بی‌طرف', venueTxt: fx ? `${hn} at home` : 'neutral ground assumed',
    hs: d(H, homeIsA ? fA : fB), as: d(Aw, homeIsA ? fB : fA), extra: (derby ? 'This is a big derby (usually tight).\n' : '') + (lu ? 'Line-ups are out: ' + lu : '') }
}

// ---- the scorecard (owner, 28 Dec: «make them all»): every prediction of a scheduled game is kept and checked
// against the final score after the game; «دقت پیش‌بینی» shows how often the bot was right ----
// the site's Jalali «05/10/08» + «15:30» (Tehran) → a time
function j2g(jy, jm, jd) { jy += 1595; let days = -355668 + 365 * jy + ~~(jy / 33) * 8 + ~~(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186); let gy = 400 * ~~(days / 146097); days %= 146097; if (days > 36524) { gy += 100 * ~~(--days / 36524); days %= 36524; if (days >= 365) days++ } gy += 4 * ~~(days / 1461); days %= 1461; if (days > 365) { gy += ~~((days - 1) / 365); days = (days - 1) % 365 } let gd = days + 1; const sal = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; let gm; for (gm = 0; gm < 13 && gd > sal[gm]; gm++) gd -= sal[gm]; return [gy, gm, gd] }
function jt(date, clock) { const m = /(\d{1,2})\/(\d{1,2})\/(\d{1,2})$/.exec(String(date || '')); if (!m) return 0; const [y, mo, d] = j2g(1400 + +m[1], +m[2], +m[3]); const c = /(\d{1,2}):(\d{2})/.exec(String(clock || '')) || [0, 18, 0]; return Date.UTC(y, mo - 1, d, +c[1], +c[2]) - 3.5 * 36e5 }
const outc = (x, y) => x > y ? 'h' : x < y ? 'a' : 'd'
async function predRecord(env, P) {
  if (!P.rec || !P.rec.t || !env.CODES) return
  const L = JSON.parse(await env.CODES.get('prl:pend') || '[]'); if (L.some(x => x.k === P.rec.k)) return
  const pick = P.m.ph >= P.m.pd && P.m.ph >= P.m.pa ? 'h' : P.m.pa >= P.m.pd ? 'a' : 'd'
  L.push({ ...P.rec, hn: P.hn, an: P.an, lg: P.lg, ph: +P.m.ph.toFixed(3), pd: +P.m.pd.toFixed(3), pa: +P.m.pa.toFixed(3), top: P.m.top[0].slice(0, 2), pick, at: Date.now() })
  await env.CODES.put('prl:pend', JSON.stringify(L.slice(-200)), { expirationTtl: 60 * 86400 })
}
// every 30 minutes: the games that ended (kick-off + 2½ hours) get their score and go to the record
export async function predGradeCron(env) {
  if (!env.CODES) return
  const last = +(await env.CODES.get('prl:at') || 0); if (Date.now() - last < 30 * 6e4) return
  await env.CODES.put('prl:at', String(Date.now()), { expirationTtl: 86400 })
  const L = JSON.parse(await env.CODES.get('prl:pend') || '[]'); if (!L.length) return
  const D = JSON.parse(await env.CODES.get('prl:done') || '[]'), keep = []
  for (const r of L) {
    if (Date.now() < r.t + 150 * 6e4) { keep.push(r); continue }
    if (Date.now() > r.t + 5 * 864e5) continue // never found: dropped
    let res = null
    try {
      if (r.src === 'espn') { const B = await board(r.lgc, new Date(r.t - 864e5), new Date(r.t + 864e5)); const g = B.find(x => String(x.id) === String(r.id)); if (g && g.done && g.hs != null) res = [+g.hs, +g.as] }
      else { const p = await iranTeam(r.href); const g = p && p.games.find(x => x.done && x.h === r.hn && x.a === r.an && Math.abs(jt(x.date, '12:00') - r.t) < 2 * 864e5); if (g) res = [g.hs, g.as] }
    } catch (e) {}
    if (!res) { keep.push(r); continue }
    const o = outc(res[0], res[1])
    D.push({ hn: r.hn, an: r.an, lg: r.lg, t: r.t, pick: r.pick, top: r.top, res, ok: r.pick === o, exact: r.top[0] === res[0] && r.top[1] === res[1], p: o === 'h' ? r.ph : o === 'd' ? r.pd : r.pa })
  }
  await env.CODES.put('prl:pend', JSON.stringify(keep), { expirationTtl: 60 * 86400 })
  await env.CODES.put('prl:done', JSON.stringify(D.slice(-500)), { expirationTtl: 400 * 86400 })
}
export function accWord(t) { return /^(?:\/predacc|دقت (?:پیش ?بینی|پیشبینی)(?: ?های)?(?: ربات| بات| تو| شما)?|پیش ?بینی ?(?:‌?های)? (?:ربات|بات) چقدر درست (?:بوده|بود|است|هست)|کارنامه ?ی? پیش ?بینی)[؟?!.]*$/.test(String(t || '').replace(/\u200c/g, ' ').replace(/@\w+/g, '').trim()) }
export async function accText(env) {
  const D = JSON.parse(await env.CODES.get('prl:done') || '[]'), pend = JSON.parse(await env.CODES.get('prl:pend') || '[]')
  if (!D.length) return `📒 <b>کارنامه‌ی پیش‌بینی ربات</b>

هنوز بازی‌ای تمام نشده که پیش‌بینی‌اش را بسنجم${pend.length ? ` (${fa(pend.length)} پیش‌بینی منتظر نتیجه است)` : ''}. هر پیش‌بینی بازیِ در برنامه، بعد از سوت پایان با نتیجه‌ی واقعی مقایسه می‌شود.`
  const part = X => { const n = X.length, ok = X.filter(x => x.ok).length, ex = X.filter(x => x.exact).length, p = X.reduce((s, x) => s + x.p, 0) / n; return { n, ok, ex, p } }
  const all = part(D), M = D.filter(x => x.t > Date.now() - 30 * 864e5), mo = M.length ? part(M) : null
  const pc = (a, b) => fa(Math.round(100 * a / Math.max(1, b))) + '٪'
  const line = x => `${x.ok ? (x.exact ? '🎯' : '✅') : '❌'} ${esc(x.hn)} ${fa(x.res[0])}–${fa(x.res[1])} ${esc(x.an)} <i>(پیش‌بینی: ${x.pick === 'd' ? 'مساوی' : 'برد ' + esc(x.pick === 'h' ? x.hn : x.an)} · محتمل‌ترین نتیجه ${fa(x.top[0])}–${fa(x.top[1])})</i>`
  return `📒 <b>کارنامه‌ی پیش‌بینی ربات</b>

` + (mo ? `<b>۳۰ روز گذشته</b> (${fa(mo.n)} بازی)
✅ برنده یا مساوی درست: <b>${pc(mo.ok, mo.n)}</b>
🎯 نتیجه‌ی دقیق: <b>${pc(mo.ex, mo.n)}</b>
📈 احتمالی که به نتیجه‌ی واقعی داده بود: به‌طور میانگین ${pc(mo.p, 1)}

` : '')
    + `<b>از اول</b> (${fa(all.n)} بازی): درست ${pc(all.ok, all.n)} · دقیق ${pc(all.ex, all.n)}

<b>آخرین‌ها</b>
` + D.slice(-6).reverse().map(line).join('\n')
    + `

<i>برای مقایسه: حدس تصادفی بین برد، مساوی و باخت حدود ۳۳٪ درست درمی‌آید.</i>${pend.length ? `
⏳ ${fa(pend.length)} پیش‌بینی منتظر نتیجه` : ''}`
}
