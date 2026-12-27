// GET /aw/om?u=<open-meteo url> — Arvan Weather's fallback road to Open-Meteo, for when a phone is rate-limited (Iranian
// mobile networks put many people behind one address) or the direct road is slow. Only Open-Meteo's own hosts and only
// GET; answers are kept at the edge for 20 minutes, so the same map view asked by many people is fetched once.
import { CORS } from '../../lib/backup-guard.js'
const HOSTS = /^(api|air-quality-api|archive-api|marine-api|ensemble-api|seasonal-api)\.open-meteo\.com$/
export const onRequestOptions = () => new Response(null, { headers: CORS })
export async function onRequestGet({ request, waitUntil }) {
  const q = new URL(request.url).searchParams.get('u') || ''
  let u; try { u = new URL(q) } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  if (u.protocol !== 'https:' || !HOSTS.test(u.hostname) || q.length > 12000) return new Response('bad', { status: 400, headers: CORS })
  u.searchParams.delete('apikey')
  const key = new Request('https://om-cache.v2fall.internal/' + u.hostname + u.pathname + '?' + u.searchParams.toString()), c = caches.default
  const hit = await c.match(key); if (hit) { const r = new Response(hit.body, hit); r.headers.set('X-Cache', 'hit'); Object.entries(CORS).forEach(([k, v]) => r.headers.set(k, v)); return r }
  let r; try { r = await fetch(u.toString(), { headers: { 'User-Agent': 'ArvanWeather/1 (+https://meisamodin.github.io/arvan-weather)' }, signal: AbortSignal.timeout(25000) }) } catch (e) { return new Response(JSON.stringify({ error: true, reason: 'upstream timeout' }), { status: 504, headers: { ...CORS, 'Content-Type': 'application/json' } }) }
  const body = await r.text()
  const out = new Response(body, { status: r.status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': r.ok ? 'public, max-age=1200' : 'no-store', 'X-Cache': 'miss' } })
  if (r.ok) waitUntil(c.put(key, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=1200' } })))
  return out
}
