// Open-Meteo through the bot's own server, for the Arvan Weather app: one shared cache for everyone. The app's maps ask
// for the same grids for every user, so each grid is fetched from Open-Meteo once per few hours, not once per phone —
// and the phones' own (shared, mobile-carrier) addresses stop hitting Open-Meteo's free daily limit.
//   GET /om?u=<encoded https://*.open-meteo.com/... url>
// Disk cache in BOT_DATA/om (grids 3 h, single places 30 min), identical requests in flight are joined, and a daily
// budget keeps this server's own address under Open-Meteo's limit (cached answers are still served beyond it).
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const DIR = path.join(process.env.BOT_DATA || '/var/lib/v2fall-bot', 'om')
fs.mkdirSync(DIR, { recursive: true })
const HOSTS = /^https:\/\/(api|archive-api|air-quality-api|historical-forecast-api|previous-runs-api|ensemble-api|marine-api|flood-api|climate-api|geocoding-api|seasonal-api)\.open-meteo\.com\//
const BUDGET = +(process.env.OM_BUDGET || 8000)
const live = new Map()
let day = '', used = 0, cool = 0
const H = { 'access-control-allow-origin': '*', 'content-type': 'application/json; charset=utf-8' }

// Open-Meteo's own weighting: every location counts, and more than 10 variables or 2 weeks count more
function cost(u) {
  const q = new URL(u).searchParams, n = (q.get('latitude') || '').split(',').length
  const vars = ['hourly', 'daily', 'current', 'minutely_15'].reduce((s, k) => s + (q.get(k) ? q.get(k).split(',').length : 0), 0) * Math.max(1, (q.get('models') || '').split(',').length)
  const days = +(q.get('forecast_days') || 7) + +(q.get('past_days') || 0)
  return n * Math.max(1, vars / 10) * Math.max(1, days / 14)
}

export async function omHandle(request) {
  const url = new URL(request.url)
  if (request.method === 'OPTIONS') return new Response(null, { headers: { ...H, 'access-control-allow-methods': 'GET', 'access-control-max-age': '86400' } })
  const u = url.searchParams.get('u') || ''
  if (!HOSTS.test(u)) return new Response(JSON.stringify({ error: true, reason: 'only open-meteo.com' }), { status: 400, headers: H })
  const multi = (new URL(u).searchParams.get('latitude') || '').includes(',')
  const ttl = (multi ? 3 * 3600 : 30 * 60) * 1000
  const key = crypto.createHash('sha1').update(u).digest('hex'), file = path.join(DIR, key.slice(0, 2), key)
  let st = null; try { st = fs.statSync(file) } catch (e) {}
  if (st && Date.now() - st.mtimeMs < ttl) return new Response(fs.readFileSync(file), { headers: { ...H, 'x-cache': 'hit' } })
  const d = new Date().toISOString().slice(0, 10); if (d !== day) { day = d; used = 0 }
  const stale = () => st ? new Response(fs.readFileSync(file), { headers: { ...H, 'x-cache': 'stale' } }) : null
  if (Date.now() < cool || used > BUDGET) return stale() || new Response(JSON.stringify({ error: true, reason: 'Daily API request limit exceeded' }), { status: 429, headers: H })
  if (!live.has(key)) live.set(key, (async () => {
    try {
      used += cost(u)
      const r = await fetch(u, { headers: { 'user-agent': 'ArvanWeather-cache/1.0' }, signal: AbortSignal.timeout(30000) })
      const b = Buffer.from(await r.arrayBuffer())
      if (r.status === 429) cool = Date.now() + 15 * 60e3
      if (r.ok) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.t', b); fs.renameSync(file + '.t', file) }
      return { status: r.status, b }
    } finally { setTimeout(() => live.delete(key), 50) }
  })())
  try {
    const { status, b } = await live.get(key)
    if (status !== 200) return stale() || new Response(b, { status, headers: H })
    return new Response(b, { headers: { ...H, 'x-cache': 'miss' } })
  } catch (e) { return stale() || new Response(JSON.stringify({ error: true, reason: String(e.message || e) }), { status: 502, headers: H }) }
}

// old answers are removed once a day (anything not used for 2 days)
setInterval(() => {
  try { for (const d of fs.readdirSync(DIR)) for (const f of fs.readdirSync(path.join(DIR, d))) { const p = path.join(DIR, d, f); if (Date.now() - fs.statSync(p).mtimeMs > 2 * 864e5) fs.unlinkSync(p) } } catch (e) {}
}, 6 * 3600e3)
export const omStats = () => ({ day, used: Math.round(used), budget: BUDGET, cool: cool > Date.now() })
