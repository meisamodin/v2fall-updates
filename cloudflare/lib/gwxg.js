// Weather groups (owner: «همه رو بساز»), each part off until a group's admin turns it on in /panel:
//   🌍 earthquakes in and around Iran (magnitude 4+), minutes after they happen, with the nearest towns
//   🌅 a 07:00 morning report: the V2Fall forecast radar picture + today in the big cities + yesterday's report card
//   ⚠️ automatic warnings when snow, hard frost, storms or strong wind are coming in the next 24 hours (once a day each)
// Sources are not named in the posts (the channel rule).
import { FS } from './feed.js'
import { IR_CITIES } from './iracities.js'

const fa = n => String(n).replace(/-/g, '−').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const f1 = n => fa((Math.round(n * 10) / 10).toFixed(1)).replace('.', '٫')
async function call(env, method, body) { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} } }
const teh = () => new Date(Date.now() + 3.5 * 3600e3)
let CITIES = null
const cities = () => CITIES || (CITIES = IR_CITIES.split(';').map(r => { const [n, en, p, la, lo] = r.split('|'); return { n, p, la: +la, lo: +lo } }))
const km = (a, b, c, d) => { const R = 6371, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)) }

// ---- who gets what ----
export const WXG = [['quake', '🌍 زلزله'], ['morning', '🌅 گزارش صبحگاهی هوا'], ['wxalert', '⚠️ هشدار خودکار هوا']]
export async function wxgToggle(env, chat, k) {
  const fs = FS(env), key = 'wxg:' + k, L = JSON.parse(await fs.get(key) || '[]'), on = !L.includes(chat)
  await fs.put(key, JSON.stringify(on ? [...L, chat] : L.filter(x => x !== chat)))
  return on
}
const list = async (env, k) => JSON.parse(await FS(env).get('wxg:' + k) || '[]')

// ---- earthquakes ----
export async function quakeCron(env) {
  const to = await list(env, 'quake'); if (!to.length) return
  const fs = FS(env), seen = JSON.parse(await fs.get('wxg:qseen') || '[]')
  const since = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 19)
  const j = await fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minlatitude=24&maxlatitude=40.5&minlongitude=43.5&maxlongitude=63.8&minmagnitude=4&starttime=${since}&orderby=time`, { signal: AbortSignal.timeout(10000) }).then(r => r.json()).catch(() => null)
  const evs = (j && j.features || []).filter(f => !seen.includes(f.id)).reverse()
  for (const f of evs.slice(0, 3)) {
    seen.push(f.id)
    const [lo, la, depth] = f.geometry.coordinates, m = f.properties.mag, t = new Date(f.properties.time + 3.5 * 3600e3)
    const near = cities().map(c => ({ c, d: km(la, lo, c.la, c.lo) })).sort((a, b) => a.d - b.d)
    const n0 = near[0], big = near.filter(x => x.d < 120).slice(0, 3).map(x => `${x.c.n} (${fa(Math.round(x.d))} کیلومتر)`).join('، ')
    const level = m >= 6 ? '🔴🔴' : m >= 5 ? '🔴' : '🟠'
    const text = `${level} <b>زلزله‌ی ${f1(m)} ریشتری</b>\n📍 حوالی ${n0.c.n}، استان ${n0.c.p}${n0.d > 15 ? ` (${fa(Math.round(n0.d))} کیلومتری)` : ''}\n🕒 ساعت ${fa(t.toISOString().slice(11, 16))} به وقت تهران\n⬇️ عمق ${fa(Math.round(depth))} کیلومتر${big ? `\n🏘 نزدیک‌ترین‌ها: ${big}` : ''}\n${m >= 5 ? '\n⚠️ اگر در این منطقه‌اید: از ساختمان‌های آسیب‌دیده دور بمانید و برای پس‌لرزه آماده باشید.' : ''}`
    for (const c of to) await call(env, 'sendMessage', { chat_id: c, text, parse_mode: 'HTML', disable_notification: m < 5 })
  }
  if (evs.length) await fs.put('wxg:qseen', JSON.stringify(seen.slice(-200)))
}

// ---- the big cities, today and yesterday ----
const BIG = [['تهران', 35.69, 51.39], ['مشهد', 36.30, 59.61], ['اصفهان', 32.65, 51.67], ['شیراز', 29.59, 52.58], ['تبریز', 38.08, 46.29], ['اهواز', 31.32, 48.67], ['کرمانشاه', 34.31, 47.07], ['رشت', 37.28, 49.58], ['ارومیه', 37.55, 45.07], ['زاهدان', 29.50, 60.86], ['بندرعباس', 27.18, 56.27], ['سنندج', 35.31, 47.00]]
async function big(daysPast = 1) {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${BIG.map(c => c[1]).join(',')}&longitude=${BIG.map(c => c[2]).join(',')}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_gusts_10m_max&hourly=weather_code&timezone=Asia%2FTehran&forecast_days=2&past_days=${daysPast}`
  const r = await fetch(u, { signal: AbortSignal.timeout(12000) }).then(x => x.json()).catch(() => null)
  return Array.isArray(r) ? r : r ? [r] : []
}
const EMO = c => c === 0 ? '☀️' : c <= 2 ? '🌤' : c === 3 ? '☁️' : c <= 48 ? '🌫' : c <= 67 ? '🌧' : c <= 77 ? '❄️' : c <= 82 ? '🌧' : c <= 86 ? '🌨' : '⛈'

export async function morningCron(env) {
  const to = await list(env, 'morning'); if (!to.length) return
  const t = teh(), day = t.toISOString().slice(0, 10); if (t.getUTCHours() !== 7) return
  const fs = FS(env); if ((await fs.get('wxg:mday')) === day) return; await fs.put('wxg:mday', day)
  const L = await big(1); if (L.length < BIG.length) return
  // the report card: yesterday's forecast (kept at 07:00 yesterday) against what yesterday turned out to be
  let card = ''
  try {
    const was = JSON.parse(await fs.get('wxg:fcst') || 'null')
    if (was && was.day) { const err = BIG.map((c, i) => { const f = was.v[i], d = L[i].daily; return f ? (Math.abs(f[0] - d.temperature_2m_max[0]) + Math.abs(f[1] - d.temperature_2m_min[0])) / 2 : null }).filter(x => x != null)
      if (err.length) card = `\n📊 <b>کارنامه‌ی دیروز:</b> میانگین خطای دمای پیش‌بینی ما در ${fa(err.length)} شهر <b>${f1(err.reduce((a, b) => a + b, 0) / err.length)}°</b> بود.` }
  } catch (e) {}
  await fs.put('wxg:fcst', JSON.stringify({ day, v: L.map(x => [x.daily.temperature_2m_max[1], x.daily.temperature_2m_min[1]]) }))
  const rows = BIG.map(([n], i) => { const d = L[i].daily; const s = d.snowfall_sum[1] || 0, p = d.precipitation_sum[1] || 0; return `${EMO(d.weather_code[1])} ${n}: ${fa(Math.round(d.temperature_2m_min[1]))}° تا ${fa(Math.round(d.temperature_2m_max[1]))}°${s >= 0.5 ? ` · برف ${f1(s)} سانتی‌متر` : p >= 0.5 ? ` · باران ${f1(p)} میلی‌متر` : ''}` })
  const when = t.toLocaleDateString('fa-IR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const caption = `🌅 <b>صبح بخیر — هوای امروز، ${when}</b>\n\n${rows.join('\n')}${card}\n\n🛰 تصویر: رادار پیش‌بینی V2Fall برای ظهر امروز\n<code>/v2map رادار</code> · <code>/v2map برف</code> · «آب و هوای شهرت» را بپرس`
  let photo = ''
  try { const I = await fetch('https://raw.githubusercontent.com/meisamodin/arvan-weather/v2fall-maps/index.json', { signal: AbortSignal.timeout(8000) }).then(r => r.json())
    const h0 = (Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 9) - Date.parse(I.run.replace(/T(\d\d)Z$/, 'T$1:00:00Z'))) / 3600e3
    const st = (I.radar_steps || []).reduce((a, b) => Math.abs(b - h0) < Math.abs(a - h0) ? b : a, (I.radar_steps || [])[0])
    if (st != null) photo = `https://raw.githubusercontent.com/meisamodin/arvan-weather/v2fall-maps/radar_${String(st).padStart(3, '0')}.${I.ext || 'jpg'}?r=${encodeURIComponent(I.made || I.run)}` } catch (e) {}
  for (const c of to) { const r = photo ? await call(env, 'sendPhoto', { chat_id: c, photo, caption, parse_mode: 'HTML' }) : null; if (!r || !r.ok) await call(env, 'sendMessage', { chat_id: c, text: caption, parse_mode: 'HTML' }) }
}

// ---- warnings: once a day each, when the next 24 h hold something worth saying ----
export async function wxAlertCron(env) {
  const to = await list(env, 'wxalert'); if (!to.length) return
  const t = teh(); if (t.getUTCMinutes() > 5 || ![8, 14, 20].includes(t.getUTCHours())) return
  const fs = FS(env), day = t.toISOString().slice(0, 10), done = JSON.parse(await fs.get('wxg:adone:' + day) || '[]')
  const L = await big(0); if (L.length < BIG.length) return
  const W = []
  BIG.forEach(([n], i) => { const d = L[i].daily, k = ix => [d.snowfall_sum[ix] || 0, d.temperature_2m_min[ix], d.wind_gusts_10m_max[ix] || 0, d.precipitation_sum[ix] || 0, d.weather_code[ix]]
    for (const ix of [0, 1]) { const [s, tn, g, p, wc] = k(ix), when = ix ? 'فردا' : 'امروز'
      if (s >= 5) W.push([`snow:${n}`, `❄️ ${n}: برف سنگین ${when}، حدود ${f1(s)} سانتی‌متر`])
      else if (s >= 1.5) W.push([`snow:${n}`, `🌨 ${n}: بارش برف ${when}، حدود ${f1(s)} سانتی‌متر`])
      if (tn <= -8) W.push([`cold:${n}`, `🥶 ${n}: سرمای شدید ${when}، کمینه ${fa(Math.round(tn))}°`])
      if (g >= 70) W.push([`wind:${n}`, `💨 ${n}: تندباد ${when} تا ${fa(Math.round(g))} کیلومتر بر ساعت`])
      if (wc >= 95) W.push([`storm:${n}`, `⛈ ${n}: رعد و برق ${when}`])
      if (p >= 25) W.push([`rain:${n}`, `🌧 ${n}: باران شدید ${when}، حدود ${fa(Math.round(p))} میلی‌متر`]) } })
  const fresh = W.filter(([k]) => !done.includes(k)); if (!fresh.length) return
  await fs.put('wxg:adone:' + day, JSON.stringify([...done, ...fresh.map(x => x[0])]), { expirationTtl: 2 * 86400 })
  const text = `⚠️ <b>هشدار هوا</b> (پیش‌بینی V2Fall و مدل‌های جهانی)\n\n${[...new Map(fresh.map(x => [x[0], x[1]])).values()].slice(0, 12).join('\n')}\n\n🛰 نقشه: <code>/v2map برف</code> · <code>/v2map رادار</code>`
  for (const c of to) await call(env, 'sendMessage', { chat_id: c, text, parse_mode: 'HTML' })
}
