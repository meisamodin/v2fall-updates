// /aw/rep — what people say the weather is right now (Arvan Weather). Nothing personal: the place is rounded to
// about 5 km, the reporter is a one-way hash of the app's random id (only to stop flooding), reports older than a day
// are deleted. GET answers with the last 2 hours around a place.
import { CORS } from '../../lib/backup-guard.js'
const CATS = ['clear', 'cloud', 'rain', 'snow', 'fog', 'dust', 'storm']
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('awrep:' + s)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('')
async function db(env) { const d = env.STATS; if (!d || !d.prepare) return null; await d.prepare('CREATE TABLE IF NOT EXISTS awrep (t INTEGER, la REAL, lo REAL, cat TEXT, temp REAL, h TEXT)').run(); return d }
export const onRequestOptions = () => new Response(null, { headers: CORS })
export async function onRequestPost({ request, env }) {
  const d = await db(env); if (!d) return new Response('off', { status: 503, headers: CORS })
  let j; try { j = await request.json() } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  const la = Math.round(+j.lat * 20) / 20, lo = Math.round(+j.lon * 20) / 20, cat = String(j.cat || ''), temp = j.temp == null || j.temp === '' ? null : +j.temp
  if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180 || !CATS.includes(cat) || (temp != null && !(temp > -60 && temp < 60)) || !/^[a-z0-9]{12,40}$/i.test(String(j.id || ''))) return new Response('bad', { status: 400, headers: CORS })
  const h = await hash(j.id), now = Date.now()
  const last = await d.prepare('SELECT MAX(t) AS t FROM awrep WHERE h = ?1').bind(h).first()
  if (last && last.t && now - last.t < 15 * 60e3) return Response.json({ ok: false, wait: true }, { headers: CORS })
  await d.prepare('INSERT INTO awrep (t, la, lo, cat, temp, h) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(now, la, lo, cat, temp, h).run()
  if (Math.random() < 0.05) await d.prepare('DELETE FROM awrep WHERE t < ?1').bind(now - 864e5).run()
  return Response.json({ ok: true }, { headers: CORS })
}
export async function onRequestGet({ request, env }) {
  const d = await db(env); if (!d) return new Response('off', { status: 503, headers: CORS })
  const u = new URL(request.url), la = +u.searchParams.get('lat'), lo = +u.searchParams.get('lon')
  if (!isFinite(la) || !isFinite(lo)) return new Response('bad', { status: 400, headers: CORS })
  const r = 0.3 // about 30 km
  const rows = (await d.prepare('SELECT t, la, lo, cat, temp FROM awrep WHERE t > ?1 AND la BETWEEN ?2 AND ?3 AND lo BETWEEN ?4 AND ?5 ORDER BY t DESC LIMIT 300').bind(Date.now() - 2 * 3600e3, la - r, la + r, lo - r, lo + r).all()).results || []
  const by = {}; let ts = 0, tn = 0
  for (const x of rows) { by[x.cat] = (by[x.cat] || 0) + 1; if (x.temp != null) { ts += x.temp; tn++ } }
  return Response.json({ n: rows.length, by, temp: tn ? Math.round(ts / tn * 10) / 10 : null, tn, last: rows[0] ? rows[0].t : null }, { headers: { ...CORS, 'Cache-Control': 'public, max-age=60' } })
}
