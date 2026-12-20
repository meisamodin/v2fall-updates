// Postal mode (idea 49): short end-to-end encrypted letters between V2Fall users for bad days. The writing app keeps
// the letter and sends it whenever any way out works (a VPN, a DNS tunnel, a moment of open internet); the reading app
// picks it up the same way. The box id and the key come from the reader's address on the devices; this server sees
// only { box, ciphertext }, kept seven days.
//   POST /pm {id, d}            one letter into a box
//   GET  /pm?id=<id>&after=<n>  the letters of a box after n
const J = (o, s = 200) => Response.json(o, { status: s, headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' } })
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
  await db.prepare('CREATE TABLE IF NOT EXISTS pm (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, d TEXT NOT NULL, t INTEGER NOT NULL)').run()
  await db.prepare('CREATE INDEX IF NOT EXISTS pm_id ON pm(id, n)').run()
  ready = true
}
const okId = id => /^[0-9a-f]{32}$/.test(String(id || ''))
const WEEK = 7 * 86400
export const onRequestOptions = () => new Response(null, { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } })

export async function onRequestPost({ request, env }) {
  const db = env.STATS; if (!db) return J({ error: 'off' }, 503)
  if (limited('p:' + (request.headers.get('CF-Connecting-IP') || 'x'), 120, 3600)) return J({ error: 'limit' }, 429)
  let j; try { j = await request.json() } catch (e) { return J({ error: 'bad' }, 400) }
  const d = String(j && j.d || '')
  if (!okId(j.id) || !d || d.length > 16384 || !/^[A-Za-z0-9_-]+$/.test(d)) return J({ error: 'bad' }, 400)
  await init(db)
  const now = Math.floor(Date.now() / 1000)
  const c = await db.prepare('SELECT COUNT(*) AS c FROM pm WHERE id = ?1 AND t > ?2').bind(j.id, now - WEEK).first()
  if (c && c.c >= 200) return J({ error: 'full' }, 429)
  const r = await db.prepare('INSERT INTO pm (id, d, t) VALUES (?1, ?2, ?3)').bind(j.id, d, now).run()
  if (Math.random() < 0.05) await db.prepare('DELETE FROM pm WHERE t < ?1').bind(now - WEEK).run()
  return J({ ok: true, n: r.meta && r.meta.last_row_id })
}

export async function onRequestGet({ request, env }) {
  const db = env.STATS; if (!db) return J({ error: 'off' }, 503)
  const u = new URL(request.url), id = u.searchParams.get('id'), after = +u.searchParams.get('after') || 0
  if (!okId(id)) return J({ error: 'bad' }, 400)
  if (limited('g:' + (request.headers.get('CF-Connecting-IP') || 'x'), 600, 3600)) return J({ error: 'limit' }, 429)
  await init(db)
  const now = Math.floor(Date.now() / 1000)
  const r = await db.prepare('SELECT n, d, t FROM pm WHERE id = ?1 AND n > ?2 AND t > ?3 ORDER BY n LIMIT 50').bind(id, after, now - WEEK).all()
  return J({ m: (r.results || []).map(x => ({ n: x.n, d: x.d, t: x.t })) })
}
