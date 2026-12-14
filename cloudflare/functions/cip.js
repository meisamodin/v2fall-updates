// Clean Cloudflare IPs found by V2Fall users, per Iranian operator (crowd clean-IP scanner).
//   report: GET /cip?d=<base64url of {"v":1,"a":<asn>,"r":[["104.16.1.2", ms], …]}>   (sent through the app's own VPN,
//           so the address that reaches us is the VPN's exit — and only Cloudflare IPs are kept, never anything else)
//   read:   GET /cip?a=<asn> → {a, ips: [{ip, ms, n, ago}], at}  the IPs that answered for most people on that
//           operator in the last 12 hours (an IP many phones found beats one lucky phone)
import { cfIp } from '../lib/cfip.js'

const J = (o, s = 200, cache = 'no-store') => Response.json(o, { status: s, headers: { 'Cache-Control': cache, 'Access-Control-Allow-Origin': '*' } })
const RL = new Map()
function limited(key, n, sec) {
  const now = Date.now(), e = RL.get(key) || { t: now, n: 0 }
  if (now - e.t > sec * 1000) { e.t = now; e.n = 0 }
  e.n++; RL.set(key, e)
  if (RL.size > 20000) for (const [k, v] of RL) if (now - v.t > 3600000) RL.delete(k)
  return e.n > n
}
const KEEP = 12 * 3600, MAX = 80

export function merge(cur, asn, rows, now) {
  const m = (cur && cur.m) || {}
  for (const [ip, ms] of rows) {
    if (!cfIp(ip) || !(ms > 0 && ms < 5000)) continue
    const e = m[ip] || { n: 0, ms: 0, t: 0 }
    e.ms = e.n ? Math.round((e.ms * Math.min(e.n, 9) + ms) / (Math.min(e.n, 9) + 1)) : Math.round(ms)
    e.n = Math.min(e.n + 1, 999); e.t = now; m[ip] = e
  }
  for (const [ip, e] of Object.entries(m)) if (now - e.t > KEEP) delete m[ip]
  const keys = Object.keys(m).sort((a, b) => score(m[b], now) - score(m[a], now)).slice(0, MAX)
  return { a: asn, m: Object.fromEntries(keys.map(k => [k, m[k]])) }
}
const score = (e, now) => e.n * 40 - e.ms / 10 - (now - e.t) / 1800
export function top(cur, now, k = 12) {
  const m = (cur && cur.m) || {}
  return Object.entries(m).filter(([, e]) => now - e.t <= KEEP).sort((x, y) => score(y[1], now) - score(x[1], now)).slice(0, k)
    .map(([ip, e]) => ({ ip, ms: e.ms, n: e.n, ago: Math.round((now - e.t) / 60) }))
}

// stored in D1 (KV allows few writes a day on the free plan): one row per (operator, IP)
let ready = false
async function init(db) {
  if (ready) return
  await db.prepare('CREATE TABLE IF NOT EXISTS cip (a INTEGER NOT NULL, ip TEXT NOT NULL, n INTEGER NOT NULL, ms INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (a, ip))').run()
  await db.prepare('CREATE INDEX IF NOT EXISTS cip_t ON cip(a, t)').run()
  ready = true
}

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url), now = Math.floor(Date.now() / 1000)
  const db = env.STATS; if (!db) return J({ error: 'off' }, 503)
  await init(db)
  if (u.searchParams.get('d')) {
    const who = request.headers.get('CF-Connecting-IP') || 'x'
    if (limited('r:' + who, 20, 3600)) return J({ error: 'limit' }, 429)
    let j; try { j = JSON.parse(atob(u.searchParams.get('d').replace(/-/g, '+').replace(/_/g, '/'))) } catch (e) { return J({ error: 'bad' }, 400) }
    const a = +j.a
    if (!j || j.v !== 1 || !(a > 0 && a < 4294967296) || !Array.isArray(j.r)) return J({ error: 'bad' }, 400)
    const rows = j.r.slice(0, 12).filter(r => Array.isArray(r) && cfIp(r[0]) && +r[1] > 0 && +r[1] < 5000)
    if (rows.length) await db.batch(rows.map(([ip, ms]) => db.prepare('INSERT INTO cip (a, ip, n, ms, t) VALUES (?1, ?2, 1, ?3, ?4) ON CONFLICT(a, ip) DO UPDATE SET ms = (ms * MIN(n, 9) + ?3) / (MIN(n, 9) + 1), n = MIN(n + 1, 999), t = ?4').bind(a, ip, Math.round(+ms), now)))
    if (Math.random() < 0.02) await db.prepare('DELETE FROM cip WHERE t < ?1').bind(now - 2 * 86400).run()
    return J({ ok: true })
  }
  const a = +u.searchParams.get('a')
  if (!(a > 0)) return J({ error: 'a' }, 400)
  const r = await db.prepare('SELECT ip, n, ms, t FROM cip WHERE a = ?1 AND t > ?2 ORDER BY (n * 40 - ms / 10.0 - (?3 - t) / 1800.0) DESC LIMIT 12').bind(a, now - KEEP, now).all()
  return J({ a, ips: (r.results || []).map(x => ({ ip: x.ip, ms: x.ms, n: x.n, ago: Math.round((now - x.t) / 60) })), at: now }, 200, 'public, max-age=300')
}
