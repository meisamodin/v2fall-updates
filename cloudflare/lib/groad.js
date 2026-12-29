// 🛣 road weather (owner, 29 Dec): «هوای جاده چالوس», «جاده هراز چطوره», «جاده تهران به مشهد», /road …
// The well-known mountain roads have their own points (the passes, the tunnels); any «جاده A به B» between two Iranian
// cities is cut into points along the straight line. Each point: the next 12 hours from the models (snow, rain, freezing,
// fog, strong wind), then one line on how the road is. The bot never says a road is open or closed — that is the police's
// and 141's to say — it only says what the weather will do there.
import { IR_CITIES } from './iracities.js'

const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/\./g, '٫')
const norm = s => String(s || '').replace(/\u200c/g, ' ').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()

// name, words that call it, points [name, lat, lon]
export const ROADS = [
  ['چالوس (کرج – چالوس)', /چالوس|کندوان/, [['کرج', 35.84, 50.94], ['آسارا', 36.04, 51.21], ['تونل کندوان', 36.16, 51.32], ['مرزن‌آباد', 36.44, 51.29], ['چالوس', 36.65, 51.42]]],
  ['هراز (تهران – آمل)', /هراز|پلور|رینه/, [['رودهن', 35.73, 51.91], ['پلور', 35.85, 52.06], ['گزنک', 35.9, 52.2], ['بایجان', 36.05, 52.27], ['آمل', 36.47, 52.35]]],
  ['فیروزکوه (تهران – قائم‌شهر)', /فیروزکوه|گدوک|سوادکوه/, [['دماوند', 35.72, 52.06], ['فیروزکوه', 35.76, 52.77], ['گردنه گدوک', 35.94, 52.92], ['پل سفید', 36.11, 53.06], ['قائم‌شهر', 36.46, 52.86]]],
  ['قزوین – رشت', /رشت.{0,6}قزوین|قزوین.{0,6}رشت|منجیل|رودبار/, [['قزوین', 36.27, 50.0], ['لوشان', 36.63, 49.51], ['منجیل', 36.74, 49.4], ['رودبار', 36.82, 49.42], ['رشت', 37.28, 49.59]]],
  ['اسالم – خلخال', /اسالم|خلخال/, [['اسالم', 37.73, 48.95], ['گردنه الماس', 37.62, 48.75], ['خلخال', 37.62, 48.53]]],
  ['حیران (آستارا – اردبیل)', /حیران|آستارا.{0,6}اردبیل|اردبیل.{0,6}آستارا/, [['آستارا', 38.43, 48.87], ['گردنه حیران', 38.4, 48.62], ['نمین', 38.43, 48.48], ['اردبیل', 38.25, 48.3]]],
  ['ساری – کیاسر – دامغان', /کیاسر/, [['ساری', 36.56, 53.06], ['کیاسر', 36.24, 53.54], ['چهارده', 36.1, 53.95], ['دامغان', 36.17, 54.34]]],
  ['تهران – قم', /تهران.{0,6}قم|قم.{0,6}تهران/, [['تهران', 35.69, 51.39], ['حسن‌آباد', 35.37, 51.24], ['قم', 34.64, 50.88]]],
]

let CIT = null
function cities() {
  if (CIT) return CIT
  CIT = IR_CITIES.split(';').map(x => x.split('|')).filter(x => x.length >= 5).map(([n, e, p, la, lo]) => ({ n, la: +la, lo: +lo }))
  return CIT
}
const city = q => { q = norm(q).replace(/^(شهر|استان)\s+/, ''); return cities().find(c => norm(c.n) === q) || null }

export function roadWord(t) {
  t = norm(t).replace(/@\w+/g, '').trim()
  if (/^\/road\b/.test(t)) return t.replace(/^\/road(@\w+)?\s*/, '') || 'help'
  if (t.length > 60) return null
  const m = /^(?:هوای |وضعیت |وضع |آب و هوای )?(?:جاده|محور|مسیر)(?: ?ی)? (.+?)(?: (?:چطوره|چطور است|چطوریه|چه خبره|برف داره|برفیه|بازه|امنه|خوبه|الان|امروز|امشب|فردا))*[؟?!.]*$/.exec(t)
  return m ? m[1].trim() : null
}

// the points of the asked road: a known road, or «A به B» / «A تا B» / «A - B» between two cities
export function roadPoints(q) {
  q = norm(q)
  const k = ROADS.find(r => r[1].test(q)); if (k) return { name: k[0], pts: k[2] }
  const m = /^(.+?)\s*(?:به|تا|–|-|—)\s*(.+)$/.exec(q); if (!m) return null
  const a = city(m[1]), b = city(m[2]); if (!a || !b || a === b) return null
  const km = Math.hypot((a.la - b.la) * 111, (a.lo - b.lo) * 111 * Math.cos(a.la * Math.PI / 180))
  const n = Math.max(2, Math.min(6, Math.round(km / 120) + 1)), pts = []
  for (let i = 0; i <= n; i++) { const f = i / n; pts.push([i === 0 ? a.n : i === n ? b.n : `حدود ${fa(Math.round(km * f / 10) * 10)} کیلومتری ${a.n}`, a.la + (b.la - a.la) * f, a.lo + (b.lo - a.lo) * f]) }
  return { name: `${a.n} – ${b.n} (خط مستقیم، حدود ${fa(Math.round(km / 10) * 10)} کیلومتر)`, pts, rough: 1 }
}

// one point's next 12 hours → [emoji, words, level 0 ok … 3 bad]
function judge(h, i0) {
  const r = k => (h[k] || []).slice(i0, i0 + 12).map(v => v ?? 0)
  const T = r('temperature_2m'), S = r('snowfall'), P = r('precipitation'), G = r('wind_gusts_10m'), V = r('visibility')
  const snow = S.reduce((a, b) => a + b, 0), rain = P.reduce((a, b) => a + b, 0), tmin = Math.min(...T), gmax = Math.max(...G), vmin = V.length ? Math.min(...V) : 1e5
  const out = []; let lv = 0
  if (snow >= 0.5) { out.push(`❄️ برف ${fa(Math.round(snow))} سانت`); lv = Math.max(lv, snow >= 5 ? 3 : 2) }
  else if (rain >= 0.5) { out.push(`🌧 باران ${fa(Math.round(rain * 10) / 10)} میلی‌متر`); lv = Math.max(lv, 1) }
  if (tmin <= 0 && (snow > 0 || rain > 0.2 || tmin <= -3)) { out.push(`🧊 یخ‌زدگی (تا ${fa(Math.round(tmin))}°)`); lv = Math.max(lv, 2) }
  if (vmin < 1000) { out.push(`🌫 مه، دید ${fa(Math.round(vmin / 100) * 100)} متر`); lv = Math.max(lv, vmin < 300 ? 3 : 2) }
  if (gmax >= 60) { out.push(`💨 باد تا ${fa(Math.round(gmax))} کیلومتر`); lv = Math.max(lv, gmax >= 80 ? 3 : 1) }
  if (!out.length) out.push(`✅ صاف و خشک، ${fa(Math.round(tmin))} تا ${fa(Math.round(Math.max(...T)))}°`)
  return [['🟢', '🟡', '🟠', '🔴'][lv], out.join('، '), lv]
}

export async function roadText(q) {
  if (q === 'help') return `🛣 <b>هوای جاده</b>\nبنویس مثلاً «هوای جاده چالوس»، «جاده هراز»، «جاده فیروزکوه»، «جاده قزوین رشت» یا هر دو شهر: «جاده تهران به مشهد».\nبرای ۱۲ ساعت آینده: برف، یخ‌زدگی، مه و باد در گردنه‌ها و طول مسیر.`
  const R = roadPoints(q); if (!R) return `🛣 «${q}» را نشناختم. مثلاً بنویس «جاده چالوس» یا «جاده تهران به مشهد».`
  const la = R.pts.map(p => p[1].toFixed(3)).join(','), lo = R.pts.map(p => p[2].toFixed(3)).join(',')
  let J
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=temperature_2m,precipitation,snowfall,wind_gusts_10m,visibility&timezone=Asia%2FTehran&forecast_days=2`, { signal: AbortSignal.timeout(12000) })
    J = await r.json(); if (!Array.isArray(J)) J = [J]
  } catch (e) { return '🛣 داده‌ی هوا الان نرسید؛ چند دقیقه‌ی دیگر دوباره بپرس.' }
  const nowH = new Date(Date.now() + 3.5 * 36e5).toISOString().slice(0, 13)
  const rows = R.pts.map((p, i) => { const h = (J[i] || {}).hourly || {}, i0 = Math.max(0, (h.time || []).findIndex(t => t.slice(0, 13) === nowH)); return [p[0], ...judge(h, i0)] })
  const worst = Math.max(...rows.map(r => r[3]))
  const verdict = ['🟢 در ۱۲ ساعت آینده هوای مسیر مشکلی ندارد.', '🟡 کمی بارش یا باد؛ با احتیاط برانید.', '🟠 برف، یخ یا مه در بخشی از مسیر؛ زنجیر چرخ و لاستیک مناسب همراه داشته باشید.', '🔴 برف سنگین، یخ‌بندان یا مه غلیظ؛ اگر سفر واجب نیست، عقب بیندازید.'][worst]
  return `🛣 <b>هوای جاده‌ی ${R.name}</b>\n<i>۱۲ ساعت آینده</i>\n\n${rows.map(r => `${r[1]} <b>${r[0]}</b>: ${r[2]}`).join('\n')}\n\n${verdict}\n\n<i>این فقط پیش‌بینی هواست؛ باز یا بسته بودن جاده و ترافیک را از پلیس راه یا ۱۴۱ بپرسید.</i>`
}
