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

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url), now = Math.floor(Date.now() / 1000)
  const kv = env.CODES
  if (u.searchParams.get('d')) {
    const who = request.headers.get('CF-Connecting-IP') || 'x'
    if (limited('r:' + who, 20, 3600)) return J({ error: 'limit' }, 429)
    let j; try { j = JSON.parse(atob(u.searchParams.get('d').replace(/-/g, '+').replace(/_/g, '/'))) } catch (e) { return J({ error: 'bad' }, 400) }
    const a = +j.a
    if (!j || j.v !== 1 || !(a > 0 && a < 4294967296) || !Array.isArray(j.r)) return J({ error: 'bad' }, 400)
    const rows = j.r.slice(0, 12).filter(r => Array.isArray(r) && typeof r[0] === 'string').map(r => [r[0], +r[1]])
    const cur = await kv.get('cip:' + a, 'json')
    await kv.put('cip:' + a, JSON.stringify(merge(cur, a, rows, now)), { expirationTtl: 2 * 86400 })
    return J({ ok: true })
  }
  const a = +u.searchParams.get('a')
  if (!(a > 0)) return J({ error: 'a' }, 400)
  const cur = await kv.get('cip:' + a, 'json')
  return J({ a, ips: top(cur, now), at: now }, 200, 'public, max-age=300')
}
