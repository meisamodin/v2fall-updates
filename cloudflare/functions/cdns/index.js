import { cachedDB } from '../../lib/health.js';
// Crowd DNS (idea 53): the true addresses of the sites Iran's DNS lies about. V2Fall apps that are connected look a
// few well-known names up over the tunnel (DoH outside Iran) and report what they got; an address counts once three
// different networks (by the reporting exit's /24, hashed) saw it within three days. «No server» mode then uses these
// addresses instead of the poisoned local answers. Nothing about the user is kept: a name, an address, a hash, a time.
//   POST /cdns {r: [[name, [ip…]], …]}     report (at most 40 names)
//   GET  /cdns                             {v: 1, t, h: {name: [ip…]}}  (cached 30 minutes)
const J = (o, s = 200, cache = 'no-store') => Response.json(o, { status: s, headers: { 'Cache-Control': cache, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' } })
const RL = new Map()
function limited(key, n, sec) {
  const now = Date.now(), e = RL.get(key) || { t: now, n: 0 }
  if (now - e.t > sec * 1000) { e.t = now; e.n = 0 }
  e.n++; RL.set(key, e)
  if (RL.size > 20000) for (const [k, v] of RL) if (now - v.t > 3600000) RL.delete(k)
  return e.n > n
}
let ready = false
async function init(db) {
  if (ready) return
  await db.prepare('CREATE TABLE IF NOT EXISTS cdns (d TEXT NOT NULL, ip TEXT NOT NULL, src TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (d, ip, src))').run()
  ready = true
}
const NAME = /^(?=.{3,120}$)([a-z0-9-]+\.)+[a-z]{2,}$/
const V4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/
function publicV4(ip) {
  if (!V4.test(ip)) return false
  const [a, b] = ip.split('.').map(Number)
  return !(a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b < 128) || a >= 224 || (a === 169 && b === 254) || (a === 10))
}
async function srcOf(ip) {
  const net = String(ip || '').split('.').slice(0, 3).join('.')
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cdns|' + net))
  return [...new Uint8Array(h).slice(0, 8)].map(x => x.toString(16).padStart(2, '0')).join('')
}
export const onRequestOptions = () => new Response(null, { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } })

export async function onRequestPost({ request, env }) {
  const db = env.STATS; if (!db) return J({ error: 'off' }, 503)
  const ip = request.headers.get('CF-Connecting-IP') || ''
  if (limited('p:' + ip, 30, 3600)) return J({ error: 'limit' }, 429)
  if ((request.cf && request.cf.country) === 'IR') return J({ ok: true, skipped: 'inside' }) // answers from inside Iran may be the poisoned ones
  let j; try { j = await request.json() } catch (e) { return J({ error: 'bad' }, 400) }
  const rows = Array.isArray(j && j.r) ? j.r.slice(0, 40) : []
  await init(db)
  const src = await srcOf(ip), now = Math.floor(Date.now() / 1000), st = []
  for (const [d, ips] of rows) {
    const name = String(d || '').toLowerCase()
    if (!NAME.test(name) || !Array.isArray(ips)) continue
    for (const a of ips.slice(0, 8)) if (publicV4(String(a))) st.push(db.prepare('INSERT OR REPLACE INTO cdns (d, ip, src, t) VALUES (?1, ?2, ?3, ?4)').bind(name, String(a), src, now))
  }
  if (st.length) await db.batch(st)
  if (Math.random() < 0.05) await db.prepare('DELETE FROM cdns WHERE t < ?1').bind(now - 3 * 86400).run()
  return J({ ok: true, n: st.length })
}

export async function onRequestGet({ env }) {
  const db = cachedDB(env.STATS); if (!db) return J({ error: 'off' }, 503)
  await init(db)
  const now = Math.floor(Date.now() / 1000)
  const r = await db.prepare('SELECT d, ip, COUNT(DISTINCT src) AS n FROM cdns WHERE t > ?1 GROUP BY d, ip HAVING n >= 3 ORDER BY d, n DESC').bind(Math.floor(now / 600) * 600 - 3 * 86400).all() // rounded: the same answer for 10 minutes (cached)
  const h = {}
  for (const x of (r.results || [])) { (h[x.d] = h[x.d] || []); if (h[x.d].length < 4) h[x.d].push(x.ip) }
  return J({ v: 1, t: now, h }, 200, 'public, max-age=1800')
}
