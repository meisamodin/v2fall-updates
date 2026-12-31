import { tableSvg, sendTablePhoto } from './gtable.js'
import { predWord, predAnswer } from './gpredict.js'
// Football (owner asked 27 Dec: the bot should talk football in football groups). Live scores, fixtures, results and
// league tables from ESPN's public scoreboard (no key), Iranian football news from the varzesh3 channel's public page,
// all in Persian; the AI gets the same facts as context so it answers with today's numbers, not from memory.
//   «نتایج امروز» «بازی‌های امروز» «نتیجه پرسپولیس» «بازی بعدی رئال» «جدول لیگ برتر انگلیس» «جدول لالیگا»
//   /goals on پرسپولیس — a group follows a team: goals and the final whistle are posted live (admins; off by default)
import { readChannel, FS } from './feed.js'
import { callP } from './gemoji.js'
const call = async (env, method, body) => { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const API = 'https://site.api.espn.com/apis/site/v2/sports/soccer/'
async function jget(u, ttl = 60) { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36', 'Accept': 'application/json' }, signal: AbortSignal.timeout(7000), cf: { cacheTtl: ttl, cacheEverything: true } }); return r.ok ? await r.json() : null } catch (e) { return null } }

// 28 Dec (owner: «support every league»): lower divisions and more countries — the more specific names come first
export const LEAGUES = [['eng.2', 'چمپیونشیپ انگلیس', /چمپیونشیپ|championship|دسته (اول|یک) انگلیس|لیگ ?(دو|یک) انگلیس/i], ['eng.3', 'لیگ یک انگلیس', /لیگ وان|league one|دسته دوم انگلیس/i], ['eng.4', 'لیگ دو انگلیس', /لیگ تو |league two|دسته سوم انگلیس/i],
  ['esp.2', 'لالیگا ۲', /لالیگا ?(۲|2|دو)|دسته (اول|دوم) اسپانیا|segunda/i], ['ita.2', 'سری بی', /سری ?بی|serie b|دسته (اول|دوم) ایتالیا/i], ['ger.2', 'بوندسلیگا ۲', /بوندس ?لیگا ?(۲|2|دو)|دسته (اول|دوم) آلمان|2\. bundesliga/i], ['fra.2', 'لیگ دو فرانسه', /لیگ ?(دو|۲|2) فرانسه|دسته (اول|دوم) فرانسه|ligue 2/i],
  ['ned.1', 'اردیویسی هلند', /اردیویسی|لیگ هلند|eredivisie/i], ['por.1', 'لیگ پرتغال', /لیگ ?(برتر )?پرتغال|لیگا پرتغال|primeira/i], ['tur.1', 'سوپرلیگ ترکیه', /سوپر ?لیگ ترکیه|لیگ (برتر )?ترکیه|super lig/i],
  ['ksa.1', 'لیگ عربستان', /لیگ (برتر |روشن )?عربستان|روشن لیگ|saudi/i], ['qat.1', 'لیگ ستارگان قطر', /لیگ (ستارگان )?قطر|qatar/i], ['uae.1', 'لیگ امارات', /لیگ (برتر )?امارات|uae/i],
  ['sco.1', 'لیگ اسکاتلند', /لیگ (برتر )?اسکاتلند|scottish/i], ['bel.1', 'لیگ بلژیک', /لیگ (برتر )?بلژیک|belgian/i], ['gre.1', 'سوپرلیگ یونان', /لیگ (برتر )?یونان|سوپر ?لیگ یونان|greek/i],
  ['aut.1', 'بوندسلیگا اتریش', /لیگ اتریش|بوندس ?لیگا اتریش/i], ['sui.1', 'سوپرلیگ سوئیس', /لیگ سوئیس|سوپر ?لیگ سوئیس/i], ['den.1', 'سوپرلیگا دانمارک', /لیگ دانمارک/i], ['rus.1', 'لیگ برتر روسیه', /لیگ (برتر )?روسیه|russian/i],
  ['usa.1', 'MLS آمریکا', /\bmls\b|لیگ (آمریکا|ام ?ال ?اس)/i], ['mex.1', 'لیگا مکزیک', /لیگ مکزیک|لیگا ?ام ?ایکس|liga mx/i], ['bra.1', 'برازیلرائو', /برازیلرائو|لیگ برزیل|brasileir/i], ['arg.1', 'لیگ آرژانتین', /لیگ آرژانتین|argentin/i],
  ['jpn.1', 'جی‌لیگ ژاپن', /(^|\s)جی ?لیگ|لیگ ژاپن|j1|j-league/i], ['kor.1', 'کی‌لیگ کره', /(^|\s)کی ?لیگ|لیگ کره|k league/i], ['aus.1', 'ای‌لیگ استرالیا', /(^|\s)ای ?لیگ|لیگ استرالیا|a-league/i], ['chn.1', 'سوپرلیگ چین', /لیگ چین|سوپر ?لیگ چین/i],
  ['uefa.europa.conf', 'لیگ کنفرانس اروپا', /لیگ کنفرانس|کنفرانس لیگ|conference/i],
  ['eng.1', 'لیگ برتر انگلیس', /لیگ ?برتر انگلیس|پریمیر ?لیگ|premier|لیگ ?(?:برتر )?جزی[رز]ه|^جزی[رز]ه$/i], ['esp.1', 'لالیگا', /لالیگا|لیگ اسپانیا|laliga/i], ['ita.1', 'سری آ', /سری ?آ|لیگ ایتالیا|serie/i], ['ger.1', 'بوندسلیگا', /بوندس ?لیگا|لیگ آلمان|bundesliga/i], ['fra.1', 'لوشامپیونه', /لوشامپیونه|لیگ ?(یک )?فرانسه|ligue/i], ['uefa.champions', 'لیگ قهرمانان اروپا', /لیگ قهرمانان اروپا|چمپیونز|champions/i], ['uefa.europa', 'لیگ اروپا', /لیگ اروپا|europa/i], ['irn.1', 'لیگ برتر ایران', /لیگ برتر( ایران)?$|لیگ برتر ایران|خلیج فارس|لیگ ایران/i], ['afc.champions', 'لیگ نخبگان آسیا', /لیگ (نخبگان|قهرمانان) آسیا|afc/i]]
const LN = Object.fromEntries(LEAGUES.map(l => [l[0], l[1]]))
// a country alone («بهترین خط حمله امارات») means its top league
const COUNTRY = [[/اسپانیا/, 'esp.1'], [/انگلیس|جزی[رز]ه/, 'eng.1'], [/چکمه/, 'ita.1'], [/ستارگان/, 'qat.1'], [/خلیج ?فارس|لیگ ?برتر$|^لیگ ?برتر ایران/, 'irn.1'], [/ایتالیا/, 'ita.1'], [/آلمان/, 'ger.1'], [/فرانسه/, 'fra.1'], [/هلند/, 'ned.1'], [/پرتغال/, 'por.1'], [/ترکیه/, 'tur.1'], [/عربستان/, 'ksa.1'], [/قطر/, 'qat.1'], [/امارات/, 'uae.1'], [/ایران/, 'irn.1'],
  [/اسکاتلند/, 'sco.1'], [/بلژیک/, 'bel.1'], [/یونان/, 'gre.1'], [/اتریش/, 'aut.1'], [/سوئیس/, 'sui.1'], [/دانمارک/, 'den.1'], [/روسیه/, 'rus.1'], [/آمریکا/, 'usa.1'], [/مکزیک/, 'mex.1'], [/برزیل/, 'bra.1'], [/آرژانتین/, 'arg.1'], [/ژاپن/, 'jpn.1'], [/کره/, 'kor.1'], [/استرالیا/, 'aus.1'], [/چین/, 'chn.1']]
const leagueIn = t => { const l = LEAGUES.find(x => x[2].test(t)); if (l) return l[0]; const c = COUNTRY.find(x => x[0].test(t)); return c ? c[1] : '' }
// common teams: Persian name ↔ ESPN's name (the first is how it is said; the rest are other spellings)
const TEAMS = [['پرسپولیس', 'Persepolis', 'irn.1', /پرسپولیس|پرسپولیسی/], ['استقلال', 'Esteghlal', 'irn.1', /استقلال(?! خوزستان)/], ['سپاهان', 'Sepahan', 'irn.1', /سپاهان/], ['تراکتور', 'Tractor', 'irn.1', /تراکتور/], ['فولاد', 'Foolad', 'irn.1', /فولاد/], ['گل‌گهر', 'Gol Gohar', 'irn.1', /گل ?گهر/],
  ['ملوان', 'Malavan', 'irn.1', /ملوان/], ['ذوب‌آهن', 'Zob Ahan', 'irn.1', /ذوب ?آهن/], ['پیکان', 'Paykan', 'irn.1', /پیکان/], ['آلومینیوم', 'Aluminium', 'irn.1', /آلومینیوم/], ['مس رفسنجان', 'Mes Rafsanjan', 'irn.1', /مس رفسنجان/], ['شمس‌آذر', 'Shams Azar', 'irn.1', /شمس ?آذر/], ['چادرملو', 'Chadormalou', 'irn.1', /چادرملو/], ['خیبر', 'Kheybar', 'irn.1', /خیبر/], ['نساجی', 'Nassaji', 'irn.1', /نساجی/], ['هوادار', 'Havadar', 'irn.1', /هوادار/], ['استقلال خوزستان', 'Esteghlal Khuzestan', 'irn.1', /استقلال خوزستان/], ['فجر سپاسی', 'Fajr Sepasi', 'irn.1', /فجر سپاسی/], ['ایران', 'Iran', 'fifa.world', /تیم ملی|ایران(?! ?خودرو)/],
  ['رئال مادرید', 'Real Madrid', 'esp.1', /رئال( مادرید)?|ریال مادرید/], ['بارسلونا', 'Barcelona', 'esp.1', /بارسا|بارسلونا/], ['اتلتیکو مادرید', 'Atlético Madrid', 'esp.1', /اتلتیکو/],
  ['منچستریونایتد', 'Manchester United', 'eng.1', /منچستر ?یونایتد|منیونایتد|من یو/], ['منچسترسیتی', 'Manchester City', 'eng.1', /منچستر ?سیتی|من ?سیتی/], ['لیورپول', 'Liverpool', 'eng.1', /لیورپول/], ['آرسنال', 'Arsenal', 'eng.1', /آرسنال|ارسنال/], ['چلسی', 'Chelsea', 'eng.1', /چلسی/], ['تاتنهام', 'Tottenham Hotspur', 'eng.1', /تاتنهام/], ['نیوکاسل', 'Newcastle United', 'eng.1', /نیوکاسل/],
  ['بایرن مونیخ', 'Bayern Munich', 'ger.1', /بایرن/], ['دورتموند', 'Borussia Dortmund', 'ger.1', /دورتموند/], ['لورکوزن', 'Bayer Leverkusen', 'ger.1', /لورکوزن/],
  ['یوونتوس', 'Juventus', 'ita.1', /یوونتوس|یووه/], ['میلان', 'AC Milan', 'ita.1', /(?<!ا)میلان/], ['اینتر', 'Internazionale', 'ita.1', /اینتر( میلان)?/], ['ناپولی', 'Napoli', 'ita.1', /ناپولی/], ['رم', 'AS Roma', 'ita.1', /\bآ ?اس رم\b|تیم رم/],
  ['پاری‌سن‌ژرمن', 'Paris Saint-Germain', 'fra.1', /پاری ?سن ?ژرمن|پی ?اس ?جی|psg/i]]
const norm = x => String(x || '').toLowerCase().replace(/\b(fc|f\.c\.|cf|sc|club)\b|[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
const same = (espn, ours) => { const a = norm(espn), b = norm(ours); return !!a && (a === b || a.startsWith(b + ' ') || (b.length > 5 && a.includes(b))) && !(b === 'esteghlal' && a.includes('khuzestan')) }
const NMX = { 'Hull City': 'هال سیتی', 'Sunderland': 'ساندرلند', 'Leeds United': 'لیدز', 'Burnley': 'برنلی', 'Ipswich Town': 'ایپسویچ', 'Coventry City': 'کاونتری', 'Al Nassr': 'النصر', 'Al Hilal': 'الهلال', 'Al Ittihad': 'الاتحاد', 'Al Ahli': 'الاهلی', 'Al Ahli Saudi': 'الاهلی عربستان', 'Al Wasl': 'الوصل', 'Al Sadd': 'السد', 'Al Duhail': 'الدحیل', 'Al Gharafa': 'الغرافه', 'Al Rayyan': 'الریان', 'Sharjah': 'الشارجه', 'Al Ain': 'العین', 'Shabab Al Ahli': 'شباب الاهلی', 'Al Shorta': 'الشرطه', 'Al Wahda': 'الوحده', 'Al Taawoun': 'التعاون', 'Al Qadsiah': 'القادسیه', 'Al Shabab': 'الشباب', 'Al Fateh': 'الفتح', 'Pakhtakor': 'پاختاکور', 'Nasaf': 'نساف', 'Ulsan HD': 'اولسان', 'Al Hussein': 'الحسین', 'Kawasaki Frontale': 'کاوازاکی', 'Yokohama F. Marinos': 'یوکوهاما', 'Johor Darul Ta\'zim': 'جوهور', 'Buriram United': 'بوریرام', 'Shanghai Port': 'شانگهای پورت',
  'Tottenham Hotspur': 'تاتنهام', 'Newcastle United': 'نیوکاسل', 'Aston Villa': 'استون ویلا', 'West Ham United': 'وستهام', 'Everton': 'اورتون', 'Brighton & Hove Albion': 'برایتون', 'Crystal Palace': 'کریستال پالاس', 'Fulham': 'فولام', 'Brentford': 'برنتفورد', 'Wolverhampton Wanderers': 'ولوز', 'Nottingham Forest': 'ناتینگهام فارست', 'AFC Bournemouth': 'بورنموث', 'Leeds United': 'لیدز', 'Sunderland': 'ساندرلند', 'Burnley': 'برنلی', 'Coventry City': 'کاونتری', 'Ipswich Town': 'ایپسویچ', 'Leicester City': 'لستر', 'Southampton': 'ساوتهمپتون',
  'Sevilla': 'سویا', 'Real Sociedad': 'رئال سوسیداد', 'Villarreal': 'ویارئال', 'Real Betis': 'رئال بتیس', 'Athletic Club': 'اتلتیک بیلبائو', 'Valencia': 'والنسیا', 'Girona': 'جیرونا', 'Celta Vigo': 'سلتاویگو', 'AS Roma': 'رم', 'Lazio': 'لاتزیو', 'Atalanta': 'آتالانتا', 'Fiorentina': 'فیورنتینا', 'Bologna': 'بولونیا', 'Torino': 'تورینو', 'RB Leipzig': 'لایپزیش', 'Eintracht Frankfurt': 'آینتراخت فرانکفورت', 'VfB Stuttgart': 'اشتوتگارت', 'Borussia Mönchengladbach': 'مونشن‌گلادباخ', 'VfL Wolfsburg': 'ولفسبورگ', 'Olympique de Marseille': 'مارسی', 'Marseille': 'مارسی', 'Lyon': 'لیون', 'Monaco': 'موناکو', 'AS Monaco': 'موناکو', 'Lille': 'لیل', 'Benfica': 'بنفیکا', 'FC Porto': 'پورتو', 'Sporting CP': 'اسپورتینگ', 'Ajax Amsterdam': 'آژاکس', 'PSV Eindhoven': 'آیندهوون', 'Feyenoord Rotterdam': 'فاینورد', 'Galatasaray': 'گالاتاسرای', 'Fenerbahce': 'فنرباغچه', 'Celtic': 'سلتیک', 'Club Brugge': 'کلوب بروژ' }
const nm = n => { const t = TEAMS.find(x => same(n, x[1])); return t ? t[0] : NMX[n] || n }
const teh = t => new Date(new Date(t).getTime() + 3.5 * 36e5)
const when = t => { const d = teh(t), n = teh(Date.now()), day = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())) / 864e5); const hm = fa(String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0')); return (day === 0 ? 'امروز' : day === 1 ? 'فردا' : day === -1 ? 'دیروز' : new Date(t).toLocaleDateString('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long' })) + ' ' + hm }
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '')

async function board(lg, from, to, ttl = 60) { const j = await jget(API + lg + '/scoreboard?limit=200&dates=' + ymd(from) + (to ? '-' + ymd(to) : ''), ttl); return (j && j.events || []).map(e => ({ lg, ...ev(e) })) }
function ev(e) {
  const c = e.competitions && e.competitions[0] || {}, cs = c.competitors || [], h = cs.find(x => x.homeAway === 'home') || cs[0] || {}, a = cs.find(x => x.homeAway === 'away') || cs[1] || {}, st = (e.status || c.status || {}).type || {}
  const goals = (c.details || []).filter(d => d.scoringPlay).map(d => ({ min: d.clock && d.clock.displayValue, by: d.athletesInvolved && d.athletesInvolved[0] && d.athletesInvolved[0].displayName, team: d.team && d.team.id }))
  // every goal and red card, with an id that stays the same between reads (for the live posts)
  const evs = (c.details || []).filter(d => d.scoringPlay || d.redCard || d.yellowCard).map(d => { const tx = (d.type && d.type.text) || '', by = d.athletesInvolved && d.athletesInvolved[0] && d.athletesInvolved[0].displayName || '', min = d.clock && d.clock.displayValue || ''
    const as = d.scoringPlay && d.athletesInvolved && d.athletesInvolved[1] && d.athletesInvolved[1].displayName || ''
    return { k: (d.scoringPlay ? 'g' : d.redCard ? 'r' : 'y') + ':' + min + ':' + by, goal: !!d.scoringPlay, red: !!d.redCard && !d.scoringPlay, yellow: !!d.yellowCard && !d.redCard && !d.scoringPlay, pen: /penalty/i.test(tx), own: /own goal/i.test(tx), min, by, as, home: d.team && h.team && d.team.id === h.team.id } })
  return { id: e.id, t: e.date, h: h.team && h.team.displayName, a: a.team && a.team.displayName, hid: h.team && h.team.id, hl: h.team && h.team.logo || '', al: a.team && a.team.logo || '', hs: h.score, as: a.score, state: st.state, done: st.completed, half: /HALFTIME/i.test(st.name || '') || /^(HT|Halftime)$/i.test(st.shortDetail || st.description || ''), clock: (e.status || {}).displayClock, desc: st.shortDetail || st.description, goals, evs }
}
const line = m => m.state === 'pre' ? `🕒 ${when(m.t)} — ${nm(m.h)} و ${nm(m.a)}` : `${m.state === 'in' ? '🔴 زنده ' + (m.clock ? fa(m.clock) + ' ' : '') : '✅ '}${nm(m.h)} <b>${fa(m.hs ?? 0)}\u200f - \u200f${fa(m.as ?? 0)}</b> ${nm(m.a)}`

// facts for the AI and for direct answers
export async function footballFor(q) {
  q = String(q || '').replace(/\u200c/g, ' '); if (!/فوتبال|بازی|نتیج|گل(?!ه)|لیگ|جام|جدول|قهرمان|داربی|سرمربی|نقل ?و ?انتقال|بازیکن|football|soccer|match/.test(q) && !TEAMS.some(t => t[3].test(q)) && !LEAGUES.some(l => l[2].test(q))) return ''
  const team = TEAMS.find(t => t[3].test(q)), lg = LEAGUES.find(l => l[2].test(q))
  const now = new Date(), from = new Date(now - 7 * 864e5), to = new Date(+now + 10 * 864e5), out = []
  const lgs = team ? [team[2], 'uefa.champions', 'uefa.europa', 'afc.champions', ...(team[2] === 'irn.1' ? ['irn.cup'] : [])].filter((x, i, a) => a.indexOf(x) === i) : lg ? [lg[0]] : ['eng.1', 'esp.1', 'ita.1', 'irn.1', 'uefa.champions']
  const all = (await Promise.all(lgs.map(l => board(l, team || lg ? from : now, team || lg ? to : now)))).flat()
  const ms = team ? all.filter(m => same(m.h, team[1]) || same(m.a, team[1])) : all
  if (ms.length) { const past = ms.filter(m => m.state !== 'pre').slice(-5), next = ms.filter(m => m.state === 'pre').slice(0, 3); out.push('FOOTBALL — LIVE FROM ESPN (times in Tehran; use these, not memory):', ...past.map(m => `[${LN[m.lg] || m.lg}] ` + line(m).replace(/<\/?b>/g, '') + (m.goals.length ? ' (گل‌ها: ' + m.goals.map(g => (g.by || '') + ' ' + (g.min || '')).join('، ') + ')' : '')), ...next.map(m => `[${LN[m.lg] || m.lg}] ` + line(m))) }
  { const L = lg ? lg[0] : team ? team[2] : (COUNTRY.find(c => c[0].test(q)) || [])[1]
    if (/جدول|رده ?بندی|صدر|امتیاز/.test(q)) { const t = L ? await table(L).catch(() => '') : ''; out.push(t ? 'TABLE: ' + t.replace(/<\/?b>/g, '') : 'NO TABLE IS AVAILABLE for this question: do not list standings, ranks, points or leaders from memory; say the table is not available right now and that «جدول <league name>» brings it as a picture.') } }
  if (/پیش ?بینی|کی ?می ?بره|چند ?چند/.test(q)) out.push('PREDICTIONS: do not guess a score yourself; tell them to write «پیش‌بینی <team> و <team>» for the statistical prediction.')
  out.push('NEVER name news sites, channels, apps or TV (no «ورزش ۳», no @names, no links); never send people to another source.')
  if (!team || team[2] === 'irn.1' || /ایران|لیگ برتر$/.test(q)) { const n = await iranNews(); if (n) out.push('LATEST IRANIAN FOOTBALL NEWS (newest first; never name where it came from — no channel, site or @ names, no links):\n' + n) }
  return out.join('\n').slice(0, 3500)
}
async function iranNews() { try { const p = await readChannel('varzesh3'); return p.slice(-8).reverse().map(x => '• ' + String(x.text).replace(/@\w+|https?:\/\/\S+|t\.me\/\S+/g, '').replace(/\s+/g, ' ').slice(0, 220)).join('\n') } catch (e) { return '' } }
// ESPN has no table for Iran's league: Wikipedia's current-season article has it (the Sports table module's numbers,
// kept up to date by editors after each round); the order there is the standing
// Iran's table as rows (the freshest source first; then Wikipedia's season table); [] when neither answers
export async function iranRows() { // the last good table is kept for a day: a slow source no longer turns the picture into text (29 Dec)
  const c = globalThis.__irnRows
  if (c && Date.now() - c.t < 20 * 60e3) return c.R
  const R = await iranRows0().catch(() => [])
  if (R.length) { globalThis.__irnRows = { t: Date.now(), R }; return R }
  return c && Date.now() - c.t < 24 * 36e5 ? c.R : []
}
async function iranRows0() {
  // the freshest table first (updated right after each game); sources are never named in what the bot says
  try {
    const r = await fetch('https://footba11.co/tournament/27', { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36', 'Accept-Language': 'fa' }, signal: AbortSignal.timeout(14000), cf: { cacheTtl: 600, cacheEverything: true } })
    if (r.ok) {
      const b = await r.text(), i = b.indexOf('_overall'), part = i > 0 ? b.slice(i) : b
      const rows = [...part.split('data-teamId=').slice(1)].map(x => { const g = k => ((new RegExp('standings-value ' + k + '">([^<]*)<').exec(x) || [])[1] || '').trim(); return { n: ((/<a [^>]*>([^<]+)<\/a>/.exec(x) || [])[1] || '').trim(), g: g('played'), gl: g('goals'), p: g('points'), w: g('won') || g('win') || g('wins'), d: g('drawn') || g('draw') || g('draws'), l: g('lost') || g('loss') || g('lose') || g('losses') } }).filter(r => r.n && r.p !== '')
      const seen = new Set(), L = rows.filter(r => !seen.has(r.n) && seen.add(r.n))
      if (L.length >= 12) return L.slice(0, 24).map((r, k) => { const [f, a] = r.gl.split(':').map(Number); const n = x => (x === '' || isNaN(+x)) ? '' : +x; return { rank: k + 1, name: r.n, gp: n(r.g), w: n(r.w), d: n(r.d), l: n(r.l), gf: isNaN(f) ? '' : f, ga: isNaN(a) ? '' : a, gd: isNaN(f - a) ? 0 : f - a, pts: n(r.p) } })
    }
  } catch (e) {}
  const now = new Date(), y = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1, season = `${y}–${String(y + 1).slice(2)}`
  for (const page of [`${season} Persian Gulf Pro League`, `Template:${season} Persian Gulf Pro League table`]) {
    const j = await jget('https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&formatversion=2&origin=*&page=' + encodeURIComponent(page), 1800)
    const w = j && j.parse && j.parse.wikitext; if (!w || !/win_[A-Z]{2,4}\s*=/.test(w)) continue
    const order = ((/\|\s*team_order\s*=\s*([^|}]+)/.exec(w) || [])[1] || '').split(',').map(x => x.trim()).filter(Boolean)
    const v = (k, c) => +((new RegExp('\\|\\s*' + k + '_' + c + '\\s*=\\s*(-?\\d+)').exec(w) || [])[1] || 0)
    const name = c => { const m = new RegExp('\\|\\s*name_' + c + '\\s*=\\s*\\[\\[(?:[^\\]|]*\\|)?([^\\]]+)\\]\\]').exec(w); return m ? m[1].trim() : c }
    const rows = order.map(c => ({ c, n: name(c), w: v('win', c), d: v('draw', c), l: v('loss', c), gf: v('gf', c), ga: v('ga', c), adj: v('adjust_points', c) }))
      .map(r => ({ ...r, p: r.w * 3 + r.d + r.adj, g: r.w + r.d + r.l }))
    if (rows.length < 8) continue
    return rows.slice(0, 16).map((r, i) => ({ rank: i + 1, name: nm(r.n), gp: r.g, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, gd: r.gf - r.ga, pts: r.p }))
  }
  return []
}
export async function iranTable() {
  const R = await iranRows().catch(() => [])
  return R.length ? R.map(r => `${fa(r.rank)}. ${esc(r.name)} — <b>${fa(r.pts)}</b> امتیاز (${fa(r.gp)} بازی، تفاضل ${fa(r.gd)})`).join('\n') : ''
}
async function tableRows(lg, hl) {
  const j = await jget('https://site.api.espn.com/apis/v2/sports/soccer/' + lg + '/standings', 600); const ents = j && j.children && j.children[0] && j.children[0].standings && j.children[0].standings.entries
  if (!ents || !ents.length) { // Iran's league from its own sources (28 Dec, owner: «make the image for this one too»)
    if (lg !== 'irn.1') return null
    const R = await iranRows().catch(() => []), H = (hl || []).map(String)
    return R.length ? R.map(r => ({ ...r, hl: H.some(h => same(r.name, h) || h === r.name), zc: r.rank === 1 ? '#3b82f6' : r.rank >= R.length - 1 ? '#ef4444' : '', zn: r.rank === 1 ? 'Champion' : r.rank >= R.length - 1 ? 'Relegation' : '' })) : null
  }
  const st = (e, k) => { const s = (e.stats || []).find(x => x.name === k || x.abbreviation === k); return s ? s.value ?? s.displayValue : '' }
  const H = (hl || []).map(String), mark = e => H.some(h => same(e.team.displayName, h) || h === e.team.displayName)
  return ents.slice().sort((a, b) => (st(a, 'rank') || 99) - (st(b, 'rank') || 99)).map((e, i) => ({ rank: st(e, 'rank') || i + 1, name: nm(e.team.displayName), gp: st(e, 'gamesPlayed'), gd: st(e, 'pointDifferential') ?? 0, pts: st(e, 'points'), w: st(e, 'wins'), d: st(e, 'ties'), l: st(e, 'losses'), gf: st(e, 'pointsFor'), ga: st(e, 'pointsAgainst'), hl: mark(e), zc: e.note && e.note.color ? '#' + String(e.note.color).replace(/^#/, '') : '', zn: e.note && e.note.description || '' }))
}
async function table(lg, hl) {
  const j = await jget('https://site.api.espn.com/apis/v2/sports/soccer/' + lg + '/standings', 600); const ents = j && j.children && j.children[0] && j.children[0].standings && j.children[0].standings.entries
  if (!ents || !ents.length) return lg === 'irn.1' ? iranTable() : ''
  const st = (e, k) => { const s = (e.stats || []).find(x => x.name === k || x.abbreviation === k); return s ? s.value ?? s.displayValue : '' }
  const H = (hl || []).map(String); const all = ents.slice().sort((a, b) => (st(a, 'rank') || 99) - (st(b, 'rank') || 99)), mark = e => H.some(h => same(e.team.displayName, h) || h === e.team.displayName); const rows = all.slice(0, 12); all.slice(12).forEach(e => { if (mark(e)) rows.push(e) })
  return rows.map((e, i) => `${mark(e) ? '👉 ' : ''}${fa(st(e, 'rank') || i + 1)}. ${esc(nm(e.team.displayName))} — <b>${fa(st(e, 'points'))}</b> امتیاز (${fa(st(e, 'gamesPlayed'))} بازی، تفاضل ${fa(st(e, 'pointDifferential') ?? '')})`).join('\n')
}

// direct answers, without the AI
export function footWord(t) {
  t = String(t || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim(); if (t.length > 60) return null
  // 28 Dec (owner: «وی تو فال جدول لیگ‌آلمان رو بفرست» got an AI guess): drop the bot's name in front and «رو بفرست / بده / نشون بده» at the end
  t = t.replace(/^(?:(?:ای |هی )?(?:وی ?تو ?فال|v2fall|ربات|بات)[,،:]?\s+)/i, '').replace(/\s+(?:(?:رو|را|و)\s+)?(?:بفرست|بده|بگو|نشون ?بده|نشان ?بده|میخوام|می ?خوام|لطفا|لطفاً|بذار|بزار)(?:\s+(?:لطفا|لطفاً|ببینم|برام|بی ?زحمت))*[؟?!.]*$/, '').replace(/\s+(?:رو|را)$/, '').trim()
  t = t.replace(/^(?:لطفا|لطفاً|بی ?زحمت)\s+/, '').replace(/^جدول ?ی /, 'جدول ').replace(/^جدول (?:رده ?بندی|لیگ ?های?) (?=\S)/, 'جدول ')
  { const pw = predWord(t); if (pw) return pw }
  if (/^(نتایج|نتیجه ی|نتیجه‌ی|نتیجه)? ?(بازی ?(های|ها) )?(فوتبال )?(امروز|زنده)[؟?]*$|^نتایج امروز$|^بازی ?های (?:امروز|امشب)$|^فوتبال (?:امروز|امشب)$|^نتایج زنده$|^بازی ?های مهم (?:امروز|امشب)$/.test(t)) return ['today', '']
  if (/^(?:[^\n]{0,15}از )?(?:اخبار |خبرای |خبرهای )?نقل ?(?:و ?)?انتقالات?(?: فوتبال)?(?: لیگ)?(?: برتر)?(?: ایران)?(?: در)? ?(?:چه خبره?|چه حاله|چی شد|چه خبر داری)?[؟?!]*$/.test(t) && /نقل/.test(t) && t.length > 8) return ['transfer', '']
  // 28 Dec: «آقای گل لالیگا», «بهترین پاسور لیگ برتر انگلیس», «گلزنان برتر سری آ» — the players' list from ESPN, never the AI
  if (/آقای گل|(?:بهترین|برترین) (?:گل ?زن|گلزن)|گلزن(?:ان|های) (?:برتر|لیگ)|بیشترین گل (?:بازیکن|زده‌ی بازیکن)|(?:بهترین|برترین) پاسور|بیشترین پاس گل|پاس ?گل(?:های)? برتر|آقای پاس/.test(t)) {
    const l = leagueIn(t); if (l) return ['scorers', l, /پاس/.test(t) ? 'assists' : 'goals'] }
  // 29 Dec (owner): «آمار طاهری» / «آمار بازیکن کسری طاهری» — the player in the league leaders' lists (goals, assists, cards)
  { const pm = /^آمار (?:بازیکن )?([^\d؟?]{3,30}?)(?: (?:این فصل|در لیگ|تو لیگ))?[؟?]*$/.exec(t); if (pm && !TEAMS.some(x => x[3].test(pm[1])) && !/گروه|کانال|ربات|بات|سایت|بازی|لیگ|تیم|اعضا|هفته|امروز/.test(pm[1])) return ['player', pm[1].trim()] }
  // «ترکیب پرسپولیس», «ترکیب رئال مادرید امشب»
  { const lm = /^ترکیب(?: (?:تیم|احتمالی|اصلی))?(?: ی)? (.{2,30}?)(?: (?:امروز|امشب|چیه|چیست|چطوره))?[؟?]*$/.exec(t); if (lm) { const tm = TEAMS.find(x => x[3].test(lm[1])); if (tm) return ['lineup', tm[1]] } }
  // 28 Dec (owner): «بیشترین گل زده لیگ اسپانیا», «بهترین خط حمله امارات», «بدترین خط دفاع سری آ» — straight from the table
  { const k = /(?:بیشترین|بیش ?ترین) گل ?(?:های )?زده|(?:بهترین|قوی ?ترین|برترین) خط ?حمله|گل ?زن ?ترین تیم|پر ?گل ?ترین تیم/.test(t) ? 'gf_max'
      : /(?:کمترین|کم ?ترین) گل ?(?:های )?زده|(?:بدترین|ضعیف ?ترین) خط ?حمله/.test(t) ? 'gf_min'
      : /(?:بیشترین|بیش ?ترین) گل ?(?:های )?خورده|(?:بدترین|ضعیف ?ترین) خط ?دفاع/.test(t) ? 'ga_max'
      : /(?:کمترین|کم ?ترین) گل ?(?:های )?خورده|(?:بهترین|قوی ?ترین|برترین) خط ?دفاع/.test(t) ? 'ga_min'
      : /(?:بهترین|بیشترین) تفاضل/.test(t) ? 'gd_max' : ''
    if (k && !/آقای گل|گلزن(?:ان|ها)? |بازیکن/.test(t)) { const l = leagueIn(t); if (l) return ['lstat', l, k] } }
  let m = /^(?:رده ?بندی|جدول) (.{3,30})$/.exec(t); if (m) { const l = leagueIn(m[1]); if (l) return ['table', l] }
  m = /^(?:نتیجه|بازی بعدی|بازی|گل(?:های)?) ?(?:ی |‌ی )?(.{2,25}?)[؟?]*$/.exec(t); if (m) { const tm = TEAMS.find(x => x[3].test(m[1])); if (tm) return ['team', tm[1]] }
  return null
}
export async function footAnswer(env, chat, reply, w, cap) {
  if (w[0] === 'pred') return predAnswer(env, chat, reply, w, cap)
  const send = cap || (text => call(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', reply_to_message_id: reply, allow_sending_without_reply: true, link_preview_options: { is_disabled: true } }))
  if (w[0] === 'transfer') { // the latest transfer news, plain lines, no source named
    const raw = await readChannel('varzesh3').catch(() => []), RX = /انتقال|قرارداد|جذب|جدایی|خرید|مذاکره|بمب|امضا|تمدید|پیوست|توافق|رضایت ?نامه|مازاد|لژیونر|فسخ/
    const L = (raw || []).slice(-40).reverse().map(x => String(x.text || '').replace(/@\w+|https?:\/\/\S+|t\.me\/\S+|#\S+/g, '').replace(/[🆔📲🔻👇]+.*$/s, '').replace(/\s+/g, ' ').trim()).filter(x => x.length > 25 && RX.test(x))
    const seen = new Set(), U = L.filter(x => { const k = x.slice(0, 40); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 7)
    return send(U.length ? '🔁 <b>تازه‌ترین خبرهای نقل‌وانتقالات</b>\n\n' + U.map(x => '• ' + esc(x.slice(0, 230))).join('\n\n') : 'الان خبر تازه‌ای از نقل‌وانتقالات ندارم؛ کمی بعد دوباره بپرس.')
  }
  // 28 Dec (owner): «جدول لیگ فرانسه رو بفرست» in a chat gets the up-to-date table as the full picture, like after a match
  if (w[0] === 'table' && !cap && chat) {
    try {
    const rows = await tableRows(w[1]).catch(() => null), when = new Date().toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
    if (!rows || !rows.length) globalThis.__renderLast = { at: new Date().toISOString(), err: 'no rows ' + w[1] }
    if (rows && rows.length && await sendTablePhoto(env, chat, `📊 <b>جدول ${LN[w[1]] || ''}</b>`, tableSvg('جدول ' + (LN[w[1]] || ''), 'به‌روز تا ' + when, rows.slice(0, 24)), reply)) return { ok: true }

    } catch (e) { globalThis.__renderLast = { at: new Date().toISOString(), err: 'table ' + w[1] + ': ' + String(e && e.stack || e).slice(0, 300) } }
  }
  if (w[0] === 'player') {
    const q = keyN(w[1]), kinds = [['goals', '⚽ گل'], ['assists', '🅰️ پاس گل'], ['yellow', '🟨 کارت زرد'], ['red', '🟥 کارت قرمز']], hits = []
    for (const lg of ['irn.1', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1']) for (const [k, lab] of kinds) {
      if (lg !== 'irn.1' && /yellow|red/.test(k)) continue
      const L = await scorers(lg, k).catch(() => []), i = L.findIndex(x => keyN(x.n).includes(q) || (q.length > 3 && keyN(x.n).split(/\s/).some(p => p === q)))
      if (i >= 0) hits.push(`${lab}: <b>${fa(L[i].v)}</b> — رتبه‌ی ${fa(i + 1)} ${esc(LN[lg] || '')}${L[i].sub ? ' <i>(' + esc(fa(L[i].sub)) + ')</i>' : ''}`)
      if (hits.length && i >= 0) w.name = L[i].n
    }
    if (!hits.length) return send(`«${esc(w[1])}» را در فهرست گلزنان و پاسورهای برتر لیگ‌ها پیدا نکردم. آمار کامل فقط برای بازیکنان صدر این فهرست‌ها را دارم؛ مثلاً «آقای گل لیگ برتر ایران».`)
    return send(`📊 <b>آمار ${esc(w.name || w[1])}</b> (این فصل)\n\n${hits.join('\n')}`)
  }
  if (w[0] === 'scorers') {
    const L = await scorers(w[1], w[2]).catch(() => [])
    if (!L.length) return send(w[1] === 'irn.1' ? 'فهرست گلزنان لیگ ایران الان در دسترس نیست؛ کمی بعد دوباره بپرس.' : 'فهرست گلزنان این لیگ الان در دسترس نیست؛ کمی بعد دوباره بپرس.')
    const what = w[2] === 'assists' ? 'پاس گل' : 'گل'
    return send(`${w[2] === 'assists' ? '🅰️ بهترین پاسورهای' : '👟 گلزنان برتر'} ${LN[w[1]] || ''}\n\n` + L.map((x, i) => `${fa(i + 1)}. ${esc(x.n)}${x.team ? ' (' + esc(nm(x.team)) + ')' : ''} — <b>${fa(x.v)}</b> ${what}${x.sub ? ' <i>(' + esc(fa(x.sub)) + ')</i>' : ''}`).join('\n'))
  }
  if (w[0] === 'lineup') {
    const tm = TEAMS.find(x => x[1] === w[1]), now = new Date(), from = new Date(now - 4 * 36e5), to = new Date(+now + 30 * 36e5)
    const ms = (await Promise.all([tm[2], 'uefa.champions', 'uefa.europa', 'uefa.europa.conf', 'afc.champions'].filter(l => l !== 'irn.1').map(l => board(l, from, to).catch(() => [])))).flat().filter(m => same(m.h, w[1]) || same(m.a, w[1])).sort((a, b) => new Date(a.t) - new Date(b.t))
    const m = ms.find(x => x.state === 'in') || ms.find(x => x.state === 'pre') || ms[ms.length - 1]
    if (!m) return send(tm[2] === 'irn.1' ? 'ترکیب بازی‌های لیگ ایران را منبعی ندارم که دقیق بگویم.' : `امروز و فردا بازی‌ای برای ${esc(tm[0])} پیدا نکردم.`)
    const T = await lineups(m.lg || tm[2], m.id).catch(() => null)
    if (!T) return send(`📋 ترکیب ${esc(nm(m.h))} و ${esc(nm(m.a))} هنوز اعلام نشده؛ معمولاً حدود یک ساعت قبل از بازی (${when(m.t)}) می‌آید.`)
    return send(luText(T, m))
  }
  if (w[0] === 'lstat') { // exact numbers from the standings, no AI (28 Dec)
    const rows = await tableRows(w[1]).catch(() => null), k = w[2], key = k.slice(0, 2), asc = k.endsWith('min')
    const ok = rows && rows.length && rows.every(r => r[key] !== '' && r[key] != null && !isNaN(+r[key]))
    if (!ok) return send('آمار گل این لیگ الان در دسترس نیست؛ کمی بعد دوباره بپرس.')
    const S = rows.slice().sort((a, b) => asc ? a[key] - b[key] : b[key] - a[key]), cut = S[Math.min(4, S.length - 1)][key], top = S.filter(r => asc ? r[key] <= cut : r[key] >= cut).slice(0, 8)
    const T = { gf_max: ['⚽ بهترین خط حمله', 'گل زده'], gf_min: ['🥶 ضعیف‌ترین خط حمله', 'گل زده'], ga_max: ['🕳 ضعیف‌ترین خط دفاع', 'گل خورده'], ga_min: ['🧱 بهترین خط دفاع', 'گل خورده'], gd_max: ['📈 بهترین تفاضل گل', 'تفاضل'] }[k]
    const lead = top.filter(r => r[key] === top[0][key])
    return send(`${T[0]} ${LN[w[1]] || ''}\n\n` + top.map((r, i) => `${fa(i + 1)}. ${esc(nm(r.name))} — <b>${key === 'gd' && r[key] > 0 ? '+' : ''}${fa(r[key])}</b> ${T[1]} (${fa(r.gp)} بازی، رتبه‌ی ${fa(r.rank)} جدول)`).join('\n')
      + (lead.length > 1 ? `\n\n${lead.map(r => esc(nm(r.name))).join(' و ')} با ${fa(lead[0][key])} ${T[1]} مساوی‌اند.` : ''))
  }
  if (w[0] === 'table') { const t = await table(w[1]); return send(t ? `🏆 <b>جدول ${LN[w[1]]}</b>\n\n${t}` : 'جدول این لیگ الان در دسترس نیست.') }
  if (w[0] === 'today') {
    // 29 Dec (owner: «کل لیگ‌ها»): every league the bot knows and the main cups, the big ones first
    const B0 = ['irn.1', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'uefa.champions', 'uefa.europa', 'afc.champions'], CUPS = { 'eng.fa': 'جام حذفی انگلیس', 'eng.league_cup': 'جام اتحادیه انگلیس', 'esp.copa_del_rey': 'کوپا دل‌ری', 'ita.coppa_italia': 'جام حذفی ایتالیا', 'ger.dfb_pokal': 'جام حذفی آلمان', 'fra.coupe_de_france': 'جام حذفی فرانسه', 'afc.asian.cup': 'جام ملت‌های آسیا', 'fifa.world': 'جام جهانی' }
    for (const [k, v] of Object.entries(CUPS)) if (!LN[k]) LN[k] = v
    const now = new Date(), L = [...B0, ...Object.keys(CUPS), ...LEAGUES.map(x => x[0]).filter(l => !B0.includes(l))]
    const all = [...(await Promise.all(L.map(l => board(l, now).catch(() => [])))).flat().filter(m => m.lg !== 'irn.1'), ...(env ? await iranToday(env).catch(() => []) : [])]; if (!all.length) return send('⚽ امروز در هیچ لیگی بازی‌ای نیست.')
    // 28 Dec: one picture of the day's games (the text below when this host cannot draw)
    if (!cap && chat) try { const { gamesSvg } = await import('./gcards.js'), { sendTablePhoto } = await import('./gtable.js')
      const groups = L.map(l => ({ name: LN[l] || l, games: all.filter(m => m.lg === l).map(m => ({ h: nm(m.h), a: nm(m.a), hs: m.hs, as: m.as, state: m.state === 'pre' ? 'pre' : m.state === 'in' ? 'in' : 'post', at: when(m.t).replace(/^.*?(\d{1,2}:\d{2}|[۰-۹]{1,2}:[۰-۹]{2}).*$/, '$1'), clock: m.clock })).slice(0, 6) })).filter(g => g.games.length)
      if (await sendTablePhoto(env, chat, '⚽ <b>فوتبال امروز</b> (ساعت‌ها به وقت تهران)', gamesSvg('فوتبال امروز', new Date().toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long' }), groups.slice(0, 8)), reply)) return { ok: true }
    } catch (e) {}
    return send(('⚽ <b>فوتبال امروز</b>\n' + L.map(l => { const x = all.filter(m => m.lg === l); return x.length ? `\n<b>${LN[l] || l}</b>\n` + x.slice(0, 8).map(line).join('\n') : '' }).join('')).slice(0, 3800) + '\n\n<i>ساعت‌ها به وقت تهران</i>')
  }
  if (w[0] === 'team') {
    const tm = TEAMS.find(x => x[1] === w[1]), now = new Date(), all = (await Promise.all([tm[2], 'uefa.champions', 'uefa.europa', 'afc.champions'].map(l => board(l, new Date(now - 21 * 864e5), new Date(+now + 30 * 864e5))))).flat().filter(m => same(m.h, tm[1]) || same(m.a, tm[1])).sort((a, b) => new Date(a.t) - new Date(b.t))
    if (!all.length) return send(`برای ${tm[0]} بازی‌ای پیدا نکردم.`)
    const past = all.filter(m => m.state !== 'pre').slice(-4), next = all.filter(m => m.state === 'pre').slice(0, 3)
    return send(`⚽ <b>${tm[0]}</b>\n\n${past.length ? '<b>آخرین بازی‌ها</b>\n' + past.map(m => line(m) + (m.goals.length ? '\n   ⚽ ' + m.goals.map(g => esc(g.by || '') + ' ' + fa(g.min || '')).join('، ') : '')).join('\n') : ''}${next.length ? '\n\n<b>بازی‌های بعدی</b>\n' + next.map(m => line(m) + ` (${LN[m.lg] || ''})`).join('\n') : ''}\n\n<i>ساعت‌ها به وقت تهران</i>`)
  }
}

// /goals on|off <team> — goals live in the group (an admin turns it on)
// live match posts in a group: a team, a league, or all the big games — kick-off, every goal with its scorer and minute,
// red cards, half-time and full-time. Text only: no goal clips (they belong to the broadcasters).
const BIG = ['irn.1', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'uefa.champions', 'uefa.europa', 'afc.champions']
// 30 Dec (owner: «پخش زنده ساپورت نکرد، لیگ امارات یا قطر بود»): the live score («L:big») also follows the Gulf leagues
// where Iranians play, the Saudi league, Portugal, the Netherlands, Turkey and the cups — the daily list stays the big ones
const LIVE_BIG = [...BIG, 'ksa.1', 'uae.1', 'qat.1', 'por.1', 'ned.1', 'tur.1', 'uefa.europa.conf', 'eng.fa', 'eng.league_cup', 'esp.copa_del_rey', 'ita.coppa_italia', 'ger.dfb_pokal', 'fra.coupe_de_france', 'afc.asian.cup', 'fifa.world', 'irn.cup']
export async function goalsCmd(env, chat, arg, isAdm) {
  const fs = FS(env), k = 'goals:' + chat, cur = JSON.parse(await fs.get(k) || '[]')
  const on = !/(^|\s)(off|خاموش)(\s|$)/.test(arg), tm = TEAMS.find(x => x[3].test(arg)), lg = LEAGUES.find(l => l[2].test(arg)) || (/لیگ ?(برتر )?ایران|لیگ ?برتر$|خلیج ?فارس/.test(arg) ? ['irn.1', 'لیگ برتر ایران'] : null), all = /همه|all/i.test(arg)
  const label = x => x === 'L:big' ? 'همه‌ی بازی‌های مهم' : x.startsWith('L:') ? (LN[x.slice(2)] || x.slice(2)) : nm(x)
  if (!arg.trim()) return call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `⚽ <b>پخش زنده‌ی بازی‌ها در گروه</b>\nشروع بازی، هر گل با گلزن و دقیقه، کارت قرمز، بین دو نیمه و پایان بازی — فقط متن، بدون کلیپ.\n\nادمین بنویسد:\n<code>/goals on استقلال</code> — یک تیم\n<code>/goals on لیگ ایران</code> — همه‌ی بازی‌های یک لیگ\n<code>/goals on همه</code> — لیگ ایران، لیگ‌های بزرگ اروپا و جام‌ها\n<code>/goals off ...</code> — خاموش\n\nالان: ${cur.length ? cur.map(label).join('، ') : 'خاموش'}` })
  if (!isAdm) return call(env, 'sendMessage', { chat_id: chat, text: 'این را ادمین گروه روشن می‌کند.' })
  const key = all ? 'L:big' : tm ? tm[1] : lg ? 'L:' + lg[0] : null
  if (!key) return call(env, 'sendMessage', { chat_id: chat, text: 'تیم یا لیگ را نشناختم؛ مثلاً: /goals on استقلال یا /goals on لیگ ایران یا /goals on همه' })
  const l = on ? [...new Set([...cur, key])].slice(0, 8) : cur.filter(x => x !== key)
  await fs.put(k, JSON.stringify(l)); const allc = JSON.parse(await fs.get('goals:chats') || '[]'); await fs.put('goals:chats', JSON.stringify(l.length ? [...new Set([...allc, chat])] : allc.filter(x => x !== chat)))
  try { const g = JSON.parse(await env.CODES.get('gh:' + chat) || '{}'); g.foot = l.length > 0; await env.CODES.put('gh:' + chat, JSON.stringify(g)) } catch (e) {}
  return call(env, 'sendMessage', { chat_id: chat, text: on ? `✅ از این به بعد شروع، گل‌ها، کارت قرمز و نتیجه‌ی ${label(key)} همین‌جا می‌آید (بدون کلیپ).` : `↩️ پخش زنده‌ی ${label(key)} خاموش شد.` })
}
// the panel's switch (/panel → ⚽): all the big games on or off; returns the new state
export async function footToggle(env, chat) {
  const fs = FS(env), k = 'goals:' + chat, cur = JSON.parse(await fs.get(k) || '[]'), on = !cur.length
  const l = on ? ['L:big'] : []
  await fs.put(k, JSON.stringify(l)); const allc = JSON.parse(await fs.get('goals:chats') || '[]'); await fs.put('goals:chats', JSON.stringify(on ? [...new Set([...allc, chat])] : allc.filter(x => x !== chat).filter(x => String(x) !== String(chat))))
  if (on) { // what is being played right now, at once — so the group sees it works even mid-game
    const live = (await Promise.all(BIG.map(l => board(l, new Date())))).flat().filter(m => m.state === 'in')
    const u = [...new Map(live.map(m => [m.id, m])).values()].slice(0, 10)
    if (u.length) await call(env, 'sendMessage', { chat_id: chat, parse_mode: 'HTML', disable_web_page_preview: true, text: '🔴 <b>بازی‌های در جریان</b>\n\n' + u.map(m => line(m) + (m.goals.length ? '\n   ⚽ ' + m.goals.map(g => esc(g.by || '') + ' ' + fa(String(g.min || '').replace(/'/g, ''))).join('، ') : '') + (LN[m.lg] ? ` (${LN[m.lg]})` : '')).join('\n') + '\n\nاز این به بعد هر گل و کارت قرمز همین‌جا اعلام می‌شود.' })
  }
  return on
}
// every minute: the scoreboards of what groups follow, and what happened since the last look
// the match's extras and numbers (ESPN's match summary): woodwork, missed or saved penalties, VAR; corners, offsides…
// both teams' starting eleven and formation (ESPN publishes them about an hour before kick-off); null until both are there
async function lineups(lg, id) {
  const j = await jget(API + lg + '/summary?event=' + id, 120); if (!j || !Array.isArray(j.rosters)) return null
  const T = j.rosters.map(r => ({ side: r.homeAway, team: r.team && r.team.displayName, form: r.formation || '', xi: (r.roster || []).filter(p => p.starter).map(p => ({ n: p.athlete && (p.athlete.displayName || p.athlete.shortName) || '', no: p.jersey || '', pos: p.position && (p.position.abbreviation || p.position.name) || '', fp: +p.formationPlace || 0 })) }))
  return T.length === 2 && T.every(x => x.xi.length >= 11) ? T : null
}
// 29 Dec: the Iranian site's starting elevens (shown on the match page from about an hour before kick-off until the end):
// 22 player rows, the home side's eleven first; number, name and position of each
function iranLineup(b, m) {
  // 29 Dec: on the line-ups page each side's players come in player-row links, the side's coach (manager-row) after
  // them — so the rows before the first coach are the home side, those up to the second coach the away side
  if (!b) return null
  const parts = b.split(/(?=<a [^>]*class="[^"]*player-row)/).slice(1), sides = [[], []]; let k = 0
  for (const r0 of parts) {
    const r = r0.slice(0, 2500)
    if (/manager-row/.test(r.slice(0, 300))) { k++; if (k > 1) break; continue }
    const n = strip((/player-name[^>]*>([\s\S]*?)<\/span>/.exec(r) || [])[1] || ''); if (!n) continue
    sides[k].push({ n, no: strip((/shirt-(?:no|number)[^>]*>([^<]*)</.exec(r) || [])[1] || ''), pos: strip((/player-position[^>]*>([^<]*)</.exec(r) || [])[1] || ''), rt: parseFloat(strip((/rating[^>]*>([^<]*)</.exec(r) || [])[1] || '')) || null })
  }
  if (sides[0].length < 9 || sides[1].length < 9) return null
  const P = p => /دروازه|^G/.test(p) ? 'G' : /مدافع|دفاع|^D/.test(p) ? 'D' : /هافبک|میانی|^M/.test(p) ? 'M' : /مهاجم|حمله|^F/.test(p) ? 'F' : p
  const xi = a => a.slice(0, 11).map(x => ({ n: x.n, no: x.no, pos: P(x.pos), rt: x.rt }))
  return [{ side: 'home', team: m.h, form: '', xi: xi(sides[0]) }, { side: 'away', team: m.a, form: '', xi: xi(sides[1]) }]
}
// 29 Dec (owner): the last meetings of the two sides — ESPN's head-to-head for the foreign leagues, the match page's
// «previous games» tab for Iran's; '' when there is none. Counted for the home side of this game.
async function h2h(m) {
  try {
    let G = []
    if (String(m.id).startsWith('f11:')) {
      const b = await f11('/match/' + String(m.id).slice(4), 300), u = b && (/https:\/\/footba11\.co(\/match\/\d+\/matches\/[^"]+)"/.exec(b) || [])[1]; if (!u) return ''
      const pg = await f11(encodeURI(decodeURI(u)), 3600); if (!pg) return ''
      const tid = n => (TEAMS.find(x => x[2] === 'irn.1' && x[3].test(n)) || [])[1] || n
      for (const blk of pg.split('class="match-row').slice(1)) {
        const tn = [...blk.matchAll(/class="teamname">([^<]+)</g)].map(x => tid(x[1].trim())); if (tn.length < 2) continue
        const hs = (/home-score[^>]*>\s*(\d+)/.exec(blk) || [])[1], as = (/away-score[^>]*>\s*(\d+)/.exec(blk) || [])[1]; if (hs == null || as == null) continue
        if (![tn[0], tn[1]].includes(m.h) || ![tn[0], tn[1]].includes(m.a)) continue
        G.push({ h: tn[0], a: tn[1], hs: +hs, as: +as })
      }
    } else {
      const j = await jget(API + m.lg + '/summary?event=' + m.id, 3600), H = j && j.headToHeadGames && j.headToHeadGames[0]; if (!H || !Array.isArray(H.events)) return ''
      const me = H.team && H.team.displayName
      for (const e of H.events) { const r = String(e.gameResult || ''), sc = /(\d+)\s*-\s*(\d+)/.exec(e.score || ''); if (!sc) continue; const f = same(me, m.h); G.push({ res: r === 'D' ? 'D' : (r === 'W') === f ? 'H' : 'A', txt: sc[1] + '-' + sc[2] }) }
    }
    G = G.slice(0, 6); if (G.length < 2) return ''
    const r = g => g.res || (g.hs === g.as ? 'D' : (g.hs > g.as) === (g.h === m.h) ? 'H' : 'A')
    const w = G.filter(g => r(g) === 'H').length, d = G.filter(g => r(g) === 'D').length, l = G.filter(g => r(g) === 'A').length
    return `\n\n🔁 <b>${fa(G.length)} دیدار آخر</b>: ${esc(nm(m.h))} ${fa(w)} برد · ${fa(d)} مساوی · ${esc(nm(m.a))} ${fa(l)} برد`
  } catch (e) { return '' }
}
// the line-ups page of an Iranian game (its address carries the two names, so it is read from the match page's tab link)
async function iranLineupPage(id, ttl = 60) {
  const b = await f11('/match/' + id, ttl); if (!b) return null
  if ((b.match(/player-row/g) || []).length >= 18) return b
  const u = (/https:\/\/footba11\.co(\/match\/\d+\/lineups\/[^"]+)"/.exec(b) || [])[1]; if (!u) return null
  return f11(encodeURI(decodeURI(u)), ttl)
}
const POSO = { G: 0, GK: 0, D: 1, CD: 1, LB: 1, RB: 1, 'CD-L': 1, 'CD-R': 1, DM: 2, M: 2, CM: 2, LM: 2, RM: 2, AM: 3, 'AM-L': 3, 'AM-R': 3, F: 4, CF: 4, LF: 4, RF: 4, ST: 4 }
const luText = (T, m) => `📋 <b>ترکیب اصلی</b>${m && LN[m.lg] ? ' — ' + LN[m.lg] : ''}\n` + T.map(x => `\n<b>${esc(nm(x.team))}</b>${x.form ? ' (\u2066' + fa(x.form) + '\u2069)' : ''}\n` + x.xi.slice().sort((a, b) => (a.fp && b.fp) ? a.fp - b.fp : (POSO[a.pos] ?? 2.5) - (POSO[b.pos] ?? 2.5)).map(p => `${p.no ? fa(p.no) + '. ' : '• '}${esc(p.n)}${p.pos === 'G' || p.pos === 'GK' ? ' 🧤' : ''}`).join('\n')).join('\n')
// a league's top scorers / assist makers, straight from ESPN (two places it keeps them)
async function scorers(lg, kind) {
  // 29 Dec: Iran's league leaders from the Iranian site's player-stats page (the first few of each list: goals,
  // assists, cards, clean sheets)
  if (lg === 'irn.1') {
    const b = await f11('/tournament/27/player-stats/' + encodeURIComponent('آمار-بازیکنان-لیگ-برتر-ایران'), 1800); if (!b) return []
    const box = b.split('stat-box-title').slice(1).find(x => (kind === 'assists' ? /href="#assist"/ : kind === 'yellow' ? /href="#yellowCard"/ : kind === 'red' ? /href="#redCard"/ : /href="#goal"/).test(x.slice(0, 200)))
    if (!box) return []
    return box.split('stat-item').slice(1).map(x => ({ n: strip((/stat-name[^>]*>([^<]*)</.exec(x) || [])[1] || ''), team: '', v: +(strip((/stat-value[^>]*>([^<]*)</.exec(x) || [])[1] || '')) || 0, sub: strip((/stat-subtitle[^>]*>([^<]*)</.exec(x) || [])[1] || '') })).filter(x => x.n).slice(0, 10)
  }
  const pick = arr => (arr || []).map(x => ({ n: x.athlete && (x.athlete.displayName || x.athlete.shortName), team: x.athlete && x.athlete.team && x.athlete.team.displayName || x.team && x.team.displayName || '', v: +(x.value ?? x.displayValue) })).filter(x => x.n && !isNaN(x.v))
  const j = await jget('https://site.api.espn.com/apis/site/v2/sports/soccer/' + lg + '/statistics', 1800)
  const cats = j && (j.stats || (j.leaders && j.leaders.categories) || j.categories || [])
  const want = kind === 'assists' ? /assist/i : /goal/i
  const c = Array.isArray(cats) ? cats.find(x => want.test(String(x.name || x.displayName || x.abbreviation || ''))) : null
  return c ? pick(c.leaders).slice(0, 10) : []
}
async function summary(lg, id) {
  const j = await jget(API + lg + '/summary?event=' + id, 45); if (!j) return null
  const ke = (j.keyEvents || []).map(e => ({ id: e.id, t: String(e.type && (e.type.text || e.type.type) || ''), tx: String(e.text || e.shortText || ''), min: e.clock && e.clock.displayValue || '', team: e.team && e.team.displayName || '', who: (e.participants || []).map(p => p.athlete && p.athlete.displayName).filter(Boolean)[0] || '', who2: (e.participants || []).map(p => p.athlete && p.athlete.displayName).filter(Boolean)[1] || '' }))
  const st = {}; for (const t of (j.boxscore && j.boxscore.teams) || []) { const o = {}; for (const x of t.statistics || []) o[x.name] = x.displayValue; st[t.homeAway || (Object.keys(st).length ? 'away' : 'home')] = o }
  return { ke, st }
}
const STATS = [['possessionPct', 'مالکیت توپ', '٪'], ['totalShots', 'شوت'], ['shotsOnTarget', 'شوت در چارچوب'], ['wonCorners', 'کرنر'], ['offsides', 'آفساید'], ['foulsCommitted', 'خطا'], ['yellowCards', 'کارت زرد'], ['saves', 'سیو دروازه‌بان']]
const f11Stats = () => '' // the Iranian site shows no match numbers during the game (29 Dec)
const statLines = (S, m) => { if (!S || !S.home || !S.away) return ''; const r = STATS.filter(([k]) => S.home[k] != null && S.away[k] != null).map(([k, n, u]) => `${fa(Math.round(parseFloat(S.home[k]) || 0))}${u || ''} ${n} ${fa(Math.round(parseFloat(S.away[k]) || 0))}${u || ''}`); return r.length ? `\n\n📊 <b>آمار</b> (${esc(nm(m.h))} | ${esc(nm(m.a))})\n` + r.join('\n') : '' }
const XTRA = [[/woodwork|hits? the (left |right )?(post|bar|crossbar)/i, '🪵 <b>توپ به تیرک خورد!</b>'], [/penalty (missed|saved)|misses? the penalty|penalty.{0,20}saved/i, '🧤 <b>پنالتی از دست رفت!</b>'], [/\bVAR\b|goal disallowed|decision overturned/, '📺 <b>بازبینی VAR</b>']] // the type or text of a key event, never a player's name (Vareta is not VAR)

// Iran's league, read from a Persian football site (ESPN has no Iranian games): the league page lists the round,
// each match page has the score and every incident (goal with assist, cards)
const F11 = 'https://footba11.co'
async function f11(path, ttl = 50) { try { const r = await fetch(F11 + path, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36', 'Accept-Language': 'fa' }, signal: AbortSignal.timeout(9000), cf: { cacheTtl: ttl, cacheEverything: true } }); return r.ok ? await r.text() : '' } catch (e) { return '' } }
const strip = x => String(x || '').replace(/<[^>]+>/g, ' ').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
function f11Match(b, id) {
  const sb = /class="scoreboard[^"]*"[^>]*data-status="(\d+)"[^>]*data-time="(\d+)"/.exec(b); if (!sb) return null
  const tn = [...b.matchAll(/class="teamname[^"]*">\s*<a[^>]*>([^<]+)<\/a>/g)].map(x => x[1].trim()); if (tn.length < 2) return null
  const status = +sb[1], t0 = +sb[2] * 1000, evs = []; let hs = 0, as = 0
  // 29 Dec: the score and the minute from the scoreboard itself (the goal rows can come later than the score)
  const sbx = b.slice(sb.index, sb.index + 4000), sbh = /home-score[^>]*>\s*(\d+)/.exec(sbx), sba = /away-score[^>]*>\s*(\d+)/.exec(sbx), clock = strip((/class="elapsed[^"]*"[^>]*>\s*(?:<span[^>]*>\s*)?([^<]*)</.exec(b) || [])[1] || '')
  for (const row of b.split('incident-row').slice(1)) {
    const tm = strip((/class="flex-item time">([^<]*)</.exec(row) || [])[1] || '')
    const hi = row.indexOf('flex-item home'), ti = row.indexOf('flex-item time'), ai = row.indexOf('flex-item away')
    for (const [side, part] of [['h', hi >= 0 && ti > hi ? row.slice(hi, ti) : ''], ['a', ai >= 0 ? row.slice(ai) : '']]) {
      if (!part) continue
      const names = [...part.matchAll(/incident-icon ([a-zA-Z]+)"[\s\S]*?<a [^>]*>\s*([^<]+?)\s*<\/a>/g)].map(x => [x[1], x[2]])
      const sr = /score-result">\s*(\d+)\s*-\s*(\d+)/.exec(part)
      for (let i = 0; i < names.length; i++) {
        const [ic, who] = names[i]
        if (/goal/i.test(ic) && !/assist|miss|disallow|cancel|var/i.test(ic)) { const ast = names[i + 1] && /assist/i.test(names[i + 1][0]) ? names[i + 1][1] : ''; evs.push({ k: 'g:' + tm + ':' + who, goal: true, own: /own/i.test(ic), pen: /pen/i.test(ic), min: tm, by: who, as: ast, home: side === 'h' }); if (sr && +sr[1] + +sr[2] >= hs + as) { hs = +sr[1]; as = +sr[2] } }
        else if (/red/i.test(ic)) evs.push({ k: 'r:' + tm + ':' + who, red: true, min: tm, by: who, home: side === 'h' })
        else if (/yellow/i.test(ic)) evs.push({ k: 'y:' + tm + ':' + who, yellow: true, min: tm, by: who, home: side === 'h' })
        else if (ic === 'subOn') { const o = names[i + 1] && names[i + 1][0] === 'subOff' ? names[i + 1][1] : ''; evs.push({ k: 'u:' + tm + ':' + who, sub: true, min: tm, by: who, out: o, home: side === 'h' }) }
        else if (/missed|penaltyMiss|woodwork|post/i.test(ic)) evs.push({ k: 'x:' + tm + ':' + who + ic, xtra: /post|woodwork/i.test(ic) ? '🪵 <b>توپ به تیرک خورد!</b>' : '🧤 <b>پنالتی از دست رفت!</b>', min: tm, by: who, home: side === 'h' })
      }
    }
  }
  if (sbh && sba && +sbh[1] + +sba[1] >= hs + as) { hs = +sbh[1]; as = +sba[1] }
  // 29 Dec (a yellow card shown twice: «۳ سعید سحرخیزان» ×2): cards and substitutions once per minute and player
  { const seen = new Set(); for (let i = evs.length - 1; i >= 0; i--) if (!evs[i].goal) { if (seen.has(evs[i].k)) evs.splice(i, 1); else seen.add(evs[i].k) } }
  // 29 Dec: a player who scores twice in what the site lists as the same minute is two goals — keys made unique
  { const n = {}; for (const e of evs) if (e.goal) { n[e.k] = (n[e.k] || 0) + 1; if (n[e.k] > 1) e.k += '#' + n[e.k] } }
  // the same goal listed twice (29 Dec: «۱۲ عیسی مرادی» twice at 2-0): more goal rows than the score → each minute+player once
  { const g = evs.filter(e => e.goal); if (g.length > hs + as) { const seen = new Set(); for (let i = evs.length - 1; i >= 0; i--) if (evs[i].goal) { const b = evs[i].k.split('#')[0]; if (seen.has(b) && evs.filter(e => e.goal).length > hs + as) evs.splice(i, 1); else seen.add(b) } } }
  const tmap = n => (TEAMS.find(x => x[2] === 'irn.1' && x[3].test(n)) || [])[1] || n
  const logos = [...sbx.matchAll(/teams\/logo\/(\d+)\.png/g)].map(x => 'https://static.footba11.net/images/teams/logo/' + x[1] + '.png')
  const live = status !== 6 && Date.now() >= t0 && Date.now() - t0 < 3 * 36e5
  return { id: 'f11:' + id, lg: 'irn.1', t: new Date(t0).toISOString(), h: tmap(tn[0]), a: tmap(tn[1]), hs, as, state: status === 6 ? 'post' : live ? 'in' : 'pre', done: status === 6, half: /پایان نیمه اول/.test(strip(b)) && !/پایان نیمه دوم/.test(strip(b)) && evs.every(e => !/^(4[6-9]|[5-9]\d)/.test(e.min)) && !(parseInt(clock) >= 46) && !(/\d/.test(clock) && Date.now() - t0 > 62 * 6e4), // 29 Dec: the second half running with no event yet was still «بین دو نیمه»
 hl: logos[0] || '', al: logos[1] || '', min: Math.round((Date.now() - t0) / 6e4), clock: /\d/.test(clock) ? clock.replace(/[^\d+']/g, '') : '', evs: evs.reverse() }
}
// 29 Dec (owner: today's picture missed «استقلال – خیبر»): ESPN has no Iranian league fixtures, so today's games come
// from the Iranian site — every match of the league page whose kick-off (kept in KV once read) is today in Tehran
export async function iranToday(env) {
  const fs = FS(env), page = await f11('/tournament/27', 300); if (!page) return []
  const day = d => new Date(d + 3.5 * 36e5).toISOString().slice(0, 10), today = day(Date.now()), out = []
  for (const x of [...page.matchAll(/match\/(\d+)[^"]*"[^>]*data-status="(\d+)"/g)].slice(0, 40)) {
    const id = x[1], tk = 'f11:t:' + id; let t = +(await fs.get(tk) || 0)
    if (t && day(t) !== today) continue
    const b = await f11('/match/' + id, 120); const m = b && f11Match(b, id); if (!m) continue
    t = new Date(m.t).getTime(); await fs.put(tk, String(t), { expirationTtl: 10 * 86400 })
    if (day(t) === today) out.push(m)
  }
  return out
}
// 29 Dec (owner: «از ورزش ۳ یا سایت دیگه کمک بگیر که سریع‌تر بشه»): Varzesh3 cannot be reached from the server and
// SofaScore/FotMob refuse it, but LiveScore's public feed has Iran's league with the score and minute — often minutes
// ahead of the Iranian site. Its score, minute, half-time and full-time are merged in; the names stay the Iranian site's.
let LS = null
async function lsIran() {
  if (LS && Date.now() - LS.at < 20e3) return LS.ev
  try {
    const j = await fetch('https://prod-public-api.livescore.com/v1/api/app/stage/soccer/iran/persian-gulf-pro-league/3.5', { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null)
    const ev = ((j && j.Stages) || []).flatMap(st => st.Events || []).map(e => { const d = String(e.Esd || ''); return { t: Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), +d.slice(8, 10), +d.slice(10, 12)) - 3.5 * 36e5, h: e.T1 && e.T1[0] && e.T1[0].Nm, a: e.T2 && e.T2[0] && e.T2[0].Nm, hs: e.Tr1, as: e.Tr2, st: String(e.Eps || '') } })
    LS = { at: Date.now(), ev }; return ev
  } catch (e) { return LS ? LS.ev : [] }
}
function lsMerge(m, L) {
  const t = new Date(m.t).getTime(), near = L.filter(x => Math.abs(x.t - t) < 10 * 6e4)
  const x = near.length === 1 ? near[0] : near.find(x => same(x.h, m.h) || same(x.a, m.a)); if (!x || x.hs == null || x.hs === '') return m
  const hs = +x.hs, as = +x.as, st = x.st
  if (hs + as > (+m.hs || 0) + (+m.as || 0)) { m.hs = hs; m.as = as }
  if (/^\d+(\+\d+)?'?$/.test(st) && !m.done) { m.clock = st.replace(/'/g, ''); if (parseInt(st) >= 46) m.half = false }
  if (/^HT$/i.test(st) && !m.done) m.half = true
  // full time from LiveScore only once every goal has a name on the Iranian site, so the end post lists the scorers
  if (/^(FT|AET|AP)$/i.test(st) && !m.done) { const g = (m.evs || []).filter(e => e.goal).length; m.lsFt = 1; if (g >= hs + as) { m.done = true; m.state = 'post' } }
  return m
}
async function iranLive(env) {
  const fs = FS(env), page = await f11('/tournament/27', 25); if (!page) return []
  const out = []
  for (const x of [...page.matchAll(/match\/(\d+)[^"]*"[^>]*data-status="(\d+)"/g)].slice(0, 40)) {
    const id = x[1], st = +x[2], tk = 'f11:t:' + id
    let t = +(await fs.get(tk) || 0)
    if (st === 6 && !(await fs.get('goals:m:f11:' + id))) continue // long finished, never followed
    if (!t || Math.abs(Date.now() - t) < 4 * 36e5) {
      const b = await f11('/match/' + id, 20); const m = b && f11Match(b, id); if (!m) continue
      t = new Date(m.t).getTime(); await fs.put(tk, String(t), { expirationTtl: 10 * 86400 })
      if (m.state !== 'pre') out.push(m)
    }
  }
  if (out.length) { const L = await lsIran(); for (const m of out) if (!m.done) lsMerge(m, L) }
  return out
}

// 29 Dec (owner): «با این نتیجه … چندم می‌شود» — the table as it would be if the game ended now (the table does not
// count the game yet while it is played); a line for the live card and the goal posts, '' for cups or unknown teams
const keyN = x => String(x || '').replace(/[\u200c\s]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک')
async function liveTable(m) {
  if (!/\.1$/.test(m.lg || '')) return ''
  try {
    const R = await tableRows(m.lg); if (!R || R.length < 8) return ''
    const find = n => R.find(r => keyN(r.name) === keyN(nm(n)) || same(n, r.name)) || R.find(r => keyN(r.name).includes(keyN(nm(n))) || keyN(nm(n)).includes(keyN(r.name)))
    const H = find(m.h), A = find(m.a); if (!H || !A || H === A) return ''
    // 29 Dec: the Iranian site's table already counts a game while it is played (Tractor showed 34 = 31 + this win, and
    // adding the win again put them first) — so for Iran the table is taken as it is, only ESPN's gets the live result
    const live = m.lg !== 'irn.1'
    const hs = live ? parseInt(m.hs, 10) || 0 : 0, as = live ? parseInt(m.as, 10) || 0 : 0, add = !live ? {} : { [H.name]: [hs > as ? 3 : hs === as ? 1 : 0, hs - as], [A.name]: [as > hs ? 3 : as === hs ? 1 : 0, as - hs] }
    const T = R.map(r => ({ n: r.name, p: (+r.pts || 0) + (add[r.name] ? add[r.name][0] : 0), d: (+r.gd || 0) + (add[r.name] ? add[r.name][1] : 0), was: +r.rank })).sort((a, b) => b.p - a.p || b.d - a.d)
    const at = n => T.findIndex(x => x.n === n) + 1, mv = (n, w) => { const k = at(n); return !live ? '' : k < w ? ' ⬆️' : k > w ? ' ⬇️' : '' }
    return `\n📊 با همین نتیجه: ${esc(nm(m.h))} ${fa(at(H.name))}م (${fa(T[at(H.name) - 1].p)} امتیاز)${mv(H.name, +H.rank)} · ${esc(nm(m.a))} ${fa(at(A.name))}م (${fa(T[at(A.name) - 1].p)} امتیاز)${mv(A.name, +A.rank)}`
  } catch (e) { return '' }
}
// the live score in one message (edited as the game goes): the minute, the score, every goal and red card, the numbers
function cardText(m, all, S, lgN, mn, tl = '') {
  const em = e => { const q = String(e.min || '').replace(/'/g, '').split('+'); return (+q[0] || 0) + (+q[1] || 0) / 100 }
  const side = e => e.home === undefined ? (e.team ? ' (' + esc(nm(e.team)) + ')' : '') : ' (' + esc(nm(e.home ? m.h : m.a)) + ')'
  const st = m.done ? '🏁 <b>پایان بازی</b>' : m.half ? '⏸ <b>بین دو نیمه</b>' : `🔴 <b>زنده</b>${m.clock ? ' · دقیقه‌ی ' + mn(m.clock) : ''}`
  // 29 Dec (owner: «فلان بازیکن گل زد، کارت گرفت، تعویض شد»): every goal, card and substitution with the player's name
  const ev = all.filter(e => e.goal || e.red || (e.yellow && e.by) || (e.sub && e.by)).sort((a, b) => em(a) - em(b)).map(e => e.goal ? `⚽ <b>${mn(e.min)} ${esc(e.by || '')}</b>${e.own ? ' (به خودی)' : e.pen ? ' (پنالتی)' : ''}${e.as ? ' — پاس: ' + esc(e.as) : ''}${side(e)}` : e.red ? `🟥 ${mn(e.min)} ${esc(e.by || '')}${side(e)}` : e.yellow ? `🟨 ${mn(e.min)} ${esc(e.by)}${side(e)}` : `🔄 ${mn(e.min)} ${esc(e.by)}${e.out ? ' به‌جای ' + esc(e.out) : ''}${side(e)}`)
  const yl = all.filter(e => e.yellow && !e.by).length, at = new Date().toLocaleTimeString('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit' })
  return `${st}${lgN}\n\n${esc(nm(m.h))} <b>${fa(m.hs ?? 0)}\u200f - \u200f${fa(m.as ?? 0)}</b> ${esc(nm(m.a))}\n${ev.length ? '\n' + ev.join('\n') : ''}${yl ? '\n🟨 ' + fa(yl) + ' کارت زرد' : ''}${S ? statLines(S.st, m) : ''}${tl ? '\n' + tl : ''}\n\n<i>به‌روز: ${at} · این پیام خودش به‌روز می‌شود</i>`
}
// 29 Dec (owner: «۳۰ ثانیه یک بار آپدیت شه»): the server calls this every 30 seconds; one run at a time (a slow source
// must not let two runs post the same goal twice)
export async function goalsCron(env) {
  if (globalThis.__goalsBusy && Date.now() - globalThis.__goalsBusy < 110e3) return
  globalThis.__goalsBusy = Date.now()
  try { return await goalsCron0(env) } finally { globalThis.__goalsBusy = 0 }
}
async function goalsCron0(env) {
  const fs = FS(env), chats = JSON.parse(await fs.get('goals:chats') || '[]'); if (!chats.length) return
  // groups that want the live score as one edited message (gnext10.js, /panel «📺 نتیجه‌ی زنده در یک پیام»)
  const LC = new Set(JSON.parse(await fs.get('n10:livecard') || '[]').map(String))
  const subs = {}; for (const c of chats) for (const t of JSON.parse(await fs.get('goals:' + c) || '[]')) (subs[t] = subs[t] || []).push(c)
  const lgs = [...new Set(Object.keys(subs).flatMap(t => t === 'L:big' ? LIVE_BIG : t.startsWith('L:') ? [t.slice(2)] : (x => x ? [x[2], 'uefa.champions', 'afc.champions'] : [])(TEAMS.find(y => y[1] === t))))]
  const who = m => [...new Set(Object.keys(subs).filter(t => t === 'L:big' ? LIVE_BIG.includes(m.lg) : t.startsWith('L:') ? t.slice(2) === m.lg : same(m.h, t) || same(m.a, t)).flatMap(t => subs[t]))]
  const B0 = (await Promise.all(lgs.filter(l => l !== 'irn.1').map(l => board(l, new Date(), undefined, 25).then(r => r.map(m => ({ ...m, lg: m.lg || l })))))).flat()
  const ms = B0.filter(m => m.state !== 'pre')
  // 28 Dec: the starting elevens, once, as soon as ESPN has both (about an hour before kick-off)
  // a chat that follows a TEAM (not a whole league) gets «in an hour» once, with the time (28 Dec)
  for (const m of B0.filter(m => m.state === 'pre' && new Date(m.t) - Date.now() < 65 * 6e4 && new Date(m.t) - Date.now() > 40 * 6e4)) {
    const tto = [...new Set(Object.keys(subs).filter(t => !t.startsWith('L:') && (same(m.h, t) || same(m.a, t))).flatMap(t => subs[t]))]; if (!tto.length) continue
    const k = 'goals:rm:' + m.id; if (await fs.get(k)) continue
    await fs.put(k, '1', { expirationTtl: 2 * 86400 })
    for (const c of tto) await callP(env, call, 'sendMessage', { chat_id: c, text: `⏰ <b>حدود یک ساعت دیگر</b>\n${esc(nm(m.h))} — ${esc(nm(m.a))}\n🕒 ${when(m.t)}${LN[m.lg] ? '\n🏆 ' + LN[m.lg] : ''}`, parse_mode: 'HTML', disable_web_page_preview: true })
  }
  const IR = lgs.includes('irn.1') ? (await iranToday(env).catch(() => [])).filter(m => !m.done && new Date(m.t) - Date.now() < 80 * 6e4 && new Date(m.t) - Date.now() > -15 * 6e4) : []
  for (const m of [...B0.filter(m => m.state === 'pre' && new Date(m.t) - Date.now() < 80 * 6e4 && new Date(m.t) - Date.now() > -5 * 6e4), ...IR]) {
    const to = who(m); if (!to.length) continue
    const k = 'goals:lu:' + m.id; if (await fs.get(k)) continue
    const T = String(m.id).startsWith('f11:') ? iranLineup(await iranLineupPage(String(m.id).slice(4)), m) : await lineups(m.lg, m.id).catch(() => null); if (!T) continue
    await fs.put(k, '1', { expirationTtl: 2 * 86400 })
    // 29 Dec (owner): under the line-ups, the statistical prediction (gpredict.js: this season's goals, home/away, form)
    let pr = ''
    try {
      const { build } = await import('./gpredict.js'), P = await Promise.race([build(m.h, m.a, m.lg, m), new Promise(r => setTimeout(() => r(null), 15000))])
      if (P && P.m && P.hn && P.an) { const pc = x => fa(Math.round(x * 100)) + '٪', t0 = P.m.top[0]
        pr = `\n\n🔮 <b>پیش‌بینی آماری</b>\nبرد ${esc(P.hn)} <b>${pc(P.m.ph)}</b> · مساوی <b>${pc(P.m.pd)}</b> · برد ${esc(P.an)} <b>${pc(P.m.pa)}</b>\n🎯 محتمل‌ترین نتیجه: ${esc(P.hn)} ${fa(t0[0])}-${fa(t0[1])} ${esc(P.an)}\n<i>از روی نتایج و آمار این فصل؛ قطعی نیست.</i>` }
    } catch (e) {}
    pr = (await Promise.race([h2h(m), new Promise(r => setTimeout(() => r(''), 8000))])) + pr
    // 29 Dec (owner): the big clubs' line-ups also in the channel, as a picture of the pitch with the prediction under it
    try { const { origLineup } = await import('./gorig.js'); await origLineup(env, m, T, pr, { TEAMS, same, nm, LN, when }) } catch (e) {}
    for (const c of to) await callP(env, call, 'sendMessage', { chat_id: c, text: luText(T, m) + pr + `\n\n🕒 شروع بازی ${when(m.t)}`, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: true })
  }
  if (lgs.includes('irn.1')) ms.push(...await iranLive(env).catch(() => []))
  const tblQ = []
  const seenId = new Set(), mn = x => fa(String(x || '').replace(/'/g, '').replace(/^(\d+)\+(\d+)$/, '$1+$2'))
  for (const m of ms) {
    if (seenId.has(m.id)) continue; seenId.add(m.id)
    const to = who(m); if (!to.length) continue
    const k = 'goals:m:' + m.id, old = JSON.parse(await fs.get(k) || 'null')
    // the extras and numbers, only for games being played or just ended (one read each)
    const S = !String(m.id).startsWith('f11:') && (m.state === 'in' || (m.done && old && !old.done)) ? await summary(m.lg, m.id).catch(() => null) : null
    const xk = S ? S.ke.filter(e => !/^(Yellow Card|Red Card|Goal|Substitution|Kickoff|Halftime|Start|End)/i.test(e.t) && XTRA.some(([re]) => re.test(e.t + ' ' + e.tx))).map(e => ({ k: 'x:' + e.id, xtra: XTRA.find(([re]) => re.test(e.t + ' ' + e.tx))[1], min: e.min, by: e.who, team: e.team })) : []
    const subs2 = S ? S.ke.filter(e => /substitut/i.test(e.t)).map(e => { const r = /(?:\.\s*|^)([^.]+?) replaces ([^.]+?)(?: because of an injury)?\.?\s*$/i.exec(e.tx); return { k: 'u:' + e.id, sub: true, min: e.min, by: r ? r[1].trim() : e.who, out: r ? r[2].trim() : e.who2, team: e.team } }) : []
    const all = [...m.evs, ...xk, ...subs2]
    // half-time also from the match's own events (the scoreboard's status can lag): «Halftime» seen, «Start 2nd Half» not yet
    if (S && !m.half && !m.done && S.ke.some(e => /^Halftime/i.test(e.t)) && !S.ke.some(e => /2nd Half/i.test(e.t))) m.half = true
    // the score: the goal list is often a minute ahead of the scoreboard numbers — count the goals too
    { const gh = m.evs.filter(e => e.goal && e.home === true).length, ga = m.evs.filter(e => e.goal && e.home === false).length
      if (gh + ga >= (+m.hs || 0) + (+m.as || 0) && (gh > (+m.hs || 0) || ga > (+m.as || 0))) { m.hs = gh; m.as = ga } }
    const now = { hs: m.hs, as: m.as, done: !!m.done, half: !!m.half, seen: all.map(e => e.k), ko: m.state === 'in' || !!(old && old.ko) }
    const sc = `${esc(nm(m.h))} <b>${fa(m.hs ?? 0)}\u200f - \u200f${fa(m.as ?? 0)}</b> ${esc(nm(m.a))}`, lgN = LN[m.lg] ? `\n🏆 ${LN[m.lg]}` : ''
    const minute = parseInt(String(m.clock || m.min || '0')) || 0
    const posts = []
    if (!old) { // first look: only a game that has really just started is announced (no flood, no repeat of the list)
      if (m.state === 'in' && !m.done && minute <= 12 && !(+m.hs || +m.as)) posts.push(`⏰ <b>بازی شروع شد</b>\n${sc}${lgN}`)
    } else {
      // kick-off missed on the first look (a restart at that moment, or the game was first seen before it began)
      if (!old.ko && m.state === 'in' && !m.done && minute <= 12 && !(+m.hs || +m.as)) posts.push(`⏰ <b>بازی شروع شد</b>\n${sc}${lgN}`)
      // only what has just happened: never old cards or replays of a game (after a restart or a new kind of event)
      const em = e => { const q = String(e.min || '').replace(/'/g, '').split('+'); return (+q[0] || 0) + (+q[1] || 0) }
      const fresh = e => e.goal || e.red ? !m.done || !old.done : m.state === 'in' && !m.done && (!minute || em(e) >= minute - 12) // goals and red cards always (the source can list them minutes late); the rest only while fresh
      for (const e of all.filter(e => !(old.seen || []).includes(e.k) && fresh(e))) {
        const side = e.home === undefined ? (e.team ? ` (${esc(nm(e.team))})` : '') : ` (${esc(nm(e.home ? m.h : m.a))})`
        if (e.goal) posts.push(`⚽ <b>گــــل${e.own ? ' (به خودی)' : e.pen ? ' (پنالتی)' : ''}!</b>${e.by ? '\n👟 ' + esc(e.by) : ''}${e.min ? ' — دقیقه‌ی ' + mn(e.min) : ''}${e.as ? '\n🅰️ پاس گل: ' + esc(e.as) : ''}\n${sc}${lgN}${await liveTable(m)}`)
        else if (e.red) posts.push(`🟥 <b>کارت قرمز</b>${e.by ? '\n' + esc(e.by) : ''}${e.min ? ' — دقیقه‌ی ' + mn(e.min) : ''}${side}\n${sc}`)
        else if (e.yellow) posts.push(`🟨 کارت زرد: ${esc(e.by || '')}${e.min ? ' — دقیقه‌ی ' + mn(e.min) : ''}${side}`)
        else if (e.sub) posts.push(`🔄 <b>تعویض</b>${side}${e.min ? ' — دقیقه‌ی ' + mn(e.min) : ''}${e.by ? '\n🟢 ورود: ' + esc(e.by) : ''}${e.out ? '\n🔴 خروج: ' + esc(e.out) : ''}`)
        else if (e.xtra) posts.push(`${e.xtra}${e.by ? '\n' + esc(e.by) : ''}${e.min ? ' — دقیقه‌ی ' + mn(e.min) : ''}${side}\n${sc}`)
      }
      if (now.half && !old.half && !old.halfSaid) { posts.push(`⏸ <b>پایان نیمه‌ی اول</b>${lgN}\n${sc}${(() => { const gl = m.evs.filter(e => e.goal && e.by).map(e => `⚽ ${esc(e.by)} ${mn(e.min)}`).join('\n'); return gl ? '\n' + gl : '' })()}${S ? statLines(S.st, m) : ''}`); now.halfSaid = 1 }
      if (old.halfSaid) now.halfSaid = 1
      if (now.done && !old.done) tblQ.push([m.lg, to, [m.h, m.a]])
      if (now.done && !old.done) { const gl = m.evs.filter(e => e.goal && e.by).map(e => `⚽ ${esc(e.by)} ${mn(e.min)}${e.as ? ' (پاس: ' + esc(e.as) + ')' : ''}`).join('\n'); posts.push(`🏁 <b>پایان بازی</b>\n${sc}${gl ? '\n' + gl : ''}${lgN}${S ? statLines(S.st, m) : ''}`) }
    }
    await fs.put(k, JSON.stringify(now), { expirationTtl: 2 * 86400 })
    const cardTo = to.filter(c => LC.has(String(c))), postTo = to.filter(c => !LC.has(String(c)))
    if (cardTo.length && (m.state === 'in' || (m.done && old && !old.done))) {
      const txt = cardText(m, all, S, lgN, mn, m.done ? '' : await liveTable(m)), h = txt.length + ':' + [...txt].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 0)
      for (const c of cardTo) {
        // 29 Dec (owner): pinned while the game is on (unpinned at the end), AND a fresh copy at the bottom of the chat every
        // 10 minutes (the previous copy deleted) — «پیام گم شده، هر ده دقیقه یک بار دیگه بفرسته». Both copies are kept up to date.
        const ck = 'goals:card:' + m.id + ':' + c, cur = JSON.parse(await fs.get(ck) || 'null')
        const keep = x => fs.put(ck, JSON.stringify(x), { expirationTtl: 2 * 86400 })
        const edit = mid => callP(env, call, 'editMessageText', { chat_id: c, message_id: mid, text: txt, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }).then(r => r && (r.ok || /not modified/i.test(r.description || '')))
        if (!cur || !cur.mid) {
          const r = await callP(env, call, 'sendMessage', { chat_id: c, text: txt, parse_mode: 'HTML', link_preview_options: { is_disabled: true } })
          if (r && r.ok) { let pin = 0; if (!m.done) { const p = await call(env, 'pinChatMessage', { chat_id: c, message_id: r.result.message_id, disable_notification: true }); pin = p && p.ok ? 1 : 0 } await keep({ mid: r.result.message_id, h, pin, at: Date.now() }) }
          continue
        }
        const due = !m.done && Date.now() - (cur.at || 0) > 10 * 6e4
        if (cur.h === h && !due) continue
        let ok = await edit(cur.mid), cp = cur.cp || 0
        if (!ok) { const r = await callP(env, call, 'sendMessage', { chat_id: c, text: txt, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }); if (r && r.ok) { cur.mid = r.result.message_id; cur.pin = 0 } }
        if (cp && !due) await edit(cp)
        if (due) {
          if (cp) await call(env, 'deleteMessage', { chat_id: c, message_id: cp })
          const r = await callP(env, call, 'sendMessage', { chat_id: c, text: txt, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, disable_notification: true })
          cp = r && r.ok ? r.result.message_id : 0
        }
        if (m.done) { if (cur.pin) await call(env, 'unpinChatMessage', { chat_id: c, message_id: cur.mid }); if (cp) await edit(cp) }
        await keep({ mid: cur.mid, h, pin: m.done ? 0 : cur.pin, at: due ? Date.now() : cur.at, cp })
      }
    }
    // 28 Dec: groups with «🏁 کارت پایان بازی» get the final whistle as a picture (score, scorers, red cards) — no clips
    let endCard = null
    if (now.done && old && !old.done && postTo.length) try { const EC = new Set(JSON.parse(await fs.get('n10:endcard') || '[]').map(String)); if (postTo.some(c => EC.has(String(c)))) { const { endSvg } = await import('./gcards.js')
      endCard = { set: EC, svg: endSvg({ lg: LN[m.lg] || '', h: nm(m.h), a: nm(m.a), hs: m.hs, as: m.as, goals: m.evs.filter(e => e.goal && e.by).map(e => ({ side: e.home ? 'h' : 'a', by: e.by + (e.pen ? ' (پ)' : e.own ? ' (گل به خودی)' : ''), min: e.min })), reds: m.evs.filter(e => e.red && e.by).map(e => ({ side: e.home ? 'h' : 'a', by: e.by, min: e.min })) }) } } } catch (e) {}
    if (endCard) { const { sendTablePhoto } = await import('./gtable.js'); for (const text of posts.filter(x => /^🏁/.test(x))) for (const c of postTo.filter(c => endCard.set.has(String(c)))) if (await sendTablePhoto(env, c, text.slice(0, 1000), endCard.svg).catch(() => false)) endCard.got = (endCard.got || new Set()).add(String(c)) }
    // 29 Dec (owner): half-time and the final whistle also as their own post in groups with the one-message score, and
    // in the channel as a picture with the numbers (gorig.js origLive)
    for (const text of posts.filter(x => /^(⏸|🏁)/.test(x))) for (const c of cardTo) await callP(env, call, 'sendMessage', { chat_id: c, text, parse_mode: 'HTML', disable_web_page_preview: true })
    for (const text of posts.filter(x => /^(⏸|🏁)/.test(x))) try { const { origLive } = await import('./gorig.js'); await origLive(env, m, /^⏸/.test(text) ? 'half' : 'end', S ? statLines(S.st, m) : (m.st ? f11Stats(m) : ''), { TEAMS, same, nm, LN }) } catch (e) {}
    for (const text of posts.slice(0, 8)) for (const c of postTo) if (!(endCard && endCard.got && endCard.got.has(String(c)) && /^🏁/.test(text))) await callP(env, call, 'sendMessage', { chat_id: c, text, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: /^(🟨|🔄)/.test(text), parse_mode: 'HTML' })
  }
  // after the final whistle: the competition's table, a few minutes later (once per league even when several games end
  // together), with the two teams marked
  const Q = JSON.parse(await fs.get('goals:tblq') || '{}')
  for (const [lg, to, teams] of tblQ) for (const c of to) { const k = c + '|' + lg, q = Q[k] || { t: [] }; q.due = Date.now() + 4 * 6e4; q.t = [...new Set([...(q.t || []), ...teams])].slice(-20); Q[k] = q }
  for (const [k, q] of Object.entries(Q)) {
    if (q.due > Date.now()) continue
    delete Q[k]; const [c, lg] = [k.slice(0, k.lastIndexOf('|')), k.slice(k.lastIndexOf('|') + 1)]
    const rows = await tableRows(lg, q.t).catch(() => null), cap = `📊 <b>جدول ${LN[lg] || ''}</b> — بعد از بازی‌های امروز`
    if (rows && rows.length && await sendTablePhoto(env, c, cap, tableSvg('جدول ' + (LN[lg] || ''), 'بعد از بازی‌های امروز', rows.slice(0, 24)))) continue
    const tb = lg === 'irn.1' ? await iranTable().catch(() => '') : await table(lg, q.t).catch(() => '')
    if (tb) await callP(env, call, 'sendMessage', { chat_id: c, text: `📊 <b>جدول ${LN[lg] || ''} بعد از بازی‌های امروز</b>\n\n${tb}`, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: true })
  }
  if (tblQ.length || Object.keys(Q).length !== Object.keys(JSON.parse(await fs.get('goals:tblq') || '{}')).length) await fs.put('goals:tblq', JSON.stringify(Q))
}

// ---- football groups (owner, 27 Dec): with live posts on, a group also gets at 11:00 Tehran the day's big games and,
// if a group turned it on, a prediction poll on the biggest game of the day ----
const BIGT = ['Persepolis', 'Esteghlal', 'Sepahan', 'Tractor', 'Real Madrid', 'Barcelona', 'Manchester United', 'Manchester City', 'Liverpool', 'Arsenal', 'Chelsea', 'Bayern Munich', 'Paris Saint-Germain', 'Juventus', 'Internazionale', 'AC Milan']
const weight = m => (BIGT.some(t => same(m.h, t)) ? 3 : TEAMS.some(t => same(m.h, t[1])) ? 1 : 0) + (BIGT.some(t => same(m.a, t)) ? 3 : TEAMS.some(t => same(m.a, t[1])) ? 1 : 0) + (m.lg === 'irn.1' ? 2 : /champions/.test(m.lg) ? 2 : 0)
export async function pollToggle(env, chat) {
  const fs = FS(env), L = JSON.parse(await fs.get('goals:polls') || '[]'), on = !L.includes(chat)
  await fs.put('goals:polls', JSON.stringify(on ? [...L, chat] : L.filter(x => x !== chat))); return on
}
export async function footDailyCron(env) {
  const fs = FS(env), open = JSON.parse(await fs.get('goals:autopred') || '[]')
  // the automatic prediction game (the same as /predict) closes itself with the real score when the game ends
  if (open.length && new Date().getUTCMinutes() % 2 === 0) {
    const { predEnd } = await import('./gnext9.js'), left = []
    for (const p of open) {
      const m = (await board(p.lg, new Date(p.t), new Date(p.t + 864e5))).find(x => x.id === p.id)
      if (m && m.done) await call(env, 'sendMessage', { chat_id: p.c, text: '⚽️ بازی تمام شد — نتیجه‌ی پیش‌بینی‌ها:\n\n' + await predEnd(env, p.c, `/result ${m.hs ?? 0}-${m.as ?? 0}`) })
      else if (Date.now() - p.t < 864e5) left.push(p)
    }
    if (left.length !== open.length) await fs.put('goals:autopred', JSON.stringify(left))
  }
  const t = new Date(Date.now() + 3.5 * 36e5); if (t.getUTCHours() !== 11) return
  const day = t.toISOString().slice(0, 10); if ((await fs.get('goals:daily')) === day) return
  const chats = []; for (const c of JSON.parse(await fs.get('goals:chats') || '[]')) if (JSON.parse(await fs.get('goals:' + c) || '[]').includes('L:big')) chats.push(c)
  const polls = JSON.parse(await fs.get('goals:polls') || '[]')
  if (!chats.length && !polls.length) return
  await fs.put('goals:daily', day)
  const end = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 23, 59) - 3.5 * 36e5)
  const ms = (await Promise.all(BIG.map(l => board(l, new Date(), new Date(Date.now() + 864e5))))).flat().filter(m => m.state === 'pre' && new Date(m.t) <= end && new Date(m.t) > Date.now())
  const uniq = [...new Map(ms.map(m => [m.id, m])).values()]
  if (!uniq.length) return
  const by = {}; for (const m of uniq.sort((a, b) => weight(b) - weight(a) || new Date(a.t) - new Date(b.t)).slice(0, 14)) (by[m.lg] = by[m.lg] || []).push(m)
  const text = `📅 <b>بازی‌های مهم امروز</b> (ساعت‌ها به وقت تهران)\n\n${BIG.filter(l => by[l]).map(l => `🏆 <b>${LN[l] || l}</b>\n${by[l].sort((a, b) => new Date(a.t) - new Date(b.t)).map(m => `🕒 ${fa(teh(m.t).toISOString().slice(11, 16))} ${esc(nm(m.h))} - ${esc(nm(m.a))}`).join('\n')}`).join('\n\n')}\n\n⚽ گل‌ها و نتیجه‌ها همین‌جا زنده اعلام می‌شوند.`
  for (const c of chats) await call(env, 'sendMessage', { chat_id: c, text, parse_mode: 'HTML', disable_web_page_preview: true })
  const top = uniq.sort((a, b) => weight(b) - weight(a))[0]
  if (top && weight(top) >= 3 && polls.length) {
    const { predNew } = await import('./gnext9.js')
    for (const c of polls) {
      if (await env.CODES.get('pred:' + c)) continue // a game someone opened by hand stays as it is
      const msg = await predNew(env, c, `/predict ${nm(top.h)} - ${nm(top.a)}`)
      await call(env, 'sendMessage', { chat_id: c, text: `🎯 بازی روز (ساعت ${fa(teh(top.t).toISOString().slice(11, 16))})\n` + msg.replace(/بعد از بازی ادمین می‌زند: \/result ۲-۱/, 'بعد از سوت پایان، ربات خودش نتیجه و برنده‌ها را اعلام می‌کند.') })
      open.push({ c, id: top.id, lg: top.lg, t: new Date(top.t).getTime() })
    }
    await fs.put('goals:autopred', JSON.stringify(open))
  }
}
// for the match predictions (gpredict.js)
export { jget, board, same, nm, when, TEAMS, LN, tableRows, lineups, f11, f11Match, API, iranNews }
