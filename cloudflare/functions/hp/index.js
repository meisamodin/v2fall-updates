// Remote help for family and friends: a short help code on the phone that needs help, typed on the helper's phone.
// Both apps turn the code into a channel id and an AES key on the device and exchange encrypted messages here (the
// state of the app one way, suggested steps the other way — the person being helped approves each step on their own
// phone). This server sees only { id, side, ciphertext }, kept one hour.
//   POST /hp {id, s: "p"|"h", d}     one message (p = the phone being helped, h = the helper)
//   GET  /hp?id=<id>&for=p|h&after=<n> the other side's messages after n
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
  await db.prepare('CREATE TABLE IF NOT EXISTS hp (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, s TEXT NOT NULL, d TEXT NOT NULL, t INTEGER NOT NULL)').run()
  await db.prepare('CREATE INDEX IF NOT EXISTS hp_id ON hp(id, n)').run()
  ready = true
}
const okId = id => /^[0-9a-f]{32}$/.test(String(id || ''))
export const onRequestOptions = () => new Response(null, { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } })

export async function onRequestPost({ request, env }) {
  const db = env.STATS; if (!db) return J({ error: 'off' }, 503)
  if (limited('p:' + (request.headers.get('CF-Connecting-IP') || 'x'), 400, 3600)) return J({ error: 'limit' }, 429)
  let j; try { j = await request.json() } catch (e) { return J({ error: 'bad' }, 400) }
  const d = String(j && j.d || '')
  if (!okId(j.id) || !['p', 'h'].includes(j.s) || !d || d.length > 65536 || !/^[A-Za-z0-9_-]+$/.test(d)) return J({ error: 'bad' }, 400)
  await init(db)
  const now = Math.floor(Date.now() / 1000)
  const r = await db.prepare('INSERT INTO hp (id, s, d, t) VALUES (?1, ?2, ?3, ?4)').bind(j.id, j.s, d, now).run()
  if (Math.random() < 0.05) await db.prepare('DELETE FROM hp WHERE t < ?1').bind(now - 3600).run()
  return J({ ok: true, n: r.meta && r.meta.last_row_id })
}

export async function onRequestGet({ request, env }) {
  const db = env.STATS; if (!db) return J({ error: 'off' }, 503)
  const u = new URL(request.url), id = u.searchParams.get('id'), side = u.searchParams.get('for'), after = +u.searchParams.get('after') || 0
  if (!okId(id) || !['p', 'h'].includes(side)) return J({ error: 'bad' }, 400)
  if (limited('g:' + (request.headers.get('CF-Connecting-IP') || 'x'), 2000, 3600)) return J({ error: 'limit' }, 429)
  await init(db)
  const now = Math.floor(Date.now() / 1000)
  const r = await db.prepare('SELECT n, d FROM hp WHERE id = ?1 AND s != ?2 AND n > ?3 AND t > ?4 ORDER BY n LIMIT 20').bind(id, side, after, now - 3600).all()
  return J({ m: (r.results || []).map(x => ({ n: x.n, d: x.d })) })
}
