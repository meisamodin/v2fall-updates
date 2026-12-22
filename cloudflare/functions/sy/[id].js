// Sync between a user's own devices (V2Fall «sync»): the devices share a long random sync key (shown as a QR / code on
// one, scanned on the other). The app turns it into a lookup id, a write token and an AES key on the device and keeps
// one encrypted blob here: servers, subscriptions and settings. This server sees only { id, ciphertext, time } — no
// key, nothing readable. Kept 60 days after the last write.
//   GET /sy/<id>            → {d, at} or 404
//   PUT /sy/<id>  X-Del: <token>  body {d, at}  — the first write sets the token, later writes must carry it
//   DELETE /sy/<id> X-Del  — turn sync off and remove it
import { CORS, ipOf } from '../../lib/backup-guard.js'
import { rlOver } from '../../lib/rl.js'

const TTL = 60 * 86400
const RL = new Map()
function limited(key, n, sec) {
  const now = Date.now(), e = RL.get(key) || { t: now, n: 0 }
  if (now - e.t > sec * 1000) { e.t = now; e.n = 0 }
  e.n++; RL.set(key, e)
  if (RL.size > 20000) for (const [k, v] of RL) if (now - v.t > 3600000) RL.delete(k)
  return e.n > n
}
const okId = id => /^[0-9a-f]{32}$/.test(id)
export const onRequestOptions = () => new Response(null, { headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Del' } })

export async function onRequestGet({ params, request, env }) {
  const id = String(params.id || '').toLowerCase()
  if (!okId(id)) return new Response('bad', { status: 400, headers: CORS })
  if (limited('g:' + ipOf(request), 120, 3600)) return new Response('too many', { status: 429, headers: CORS })
  const v = await env.CODES.get('sy:' + id, 'json')
  if (!v) return new Response('not found', { status: 404, headers: CORS })
  return Response.json({ d: v.d, at: v.at }, { headers: { ...CORS, 'Cache-Control': 'no-store' } })
}

export async function onRequestPut({ params, request, env }) {
  const id = String(params.id || '').toLowerCase(), del = request.headers.get('X-Del') || ''
  if (!okId(id) || !/^[0-9a-f]{64}$/.test(del)) return new Response('bad', { status: 400, headers: CORS })
  if (limited('p:' + ipOf(request), 60, 3600) || await rlOver('sy:p:' + ipOf(request), 60, 3600)) return new Response('too many', { status: 429, headers: CORS })
  let j; try { j = JSON.parse(await request.text()) } catch (e) { return new Response('bad body', { status: 400, headers: CORS }) }
  const d = String(j && j.d || ''), at = +j.at || Date.now()
  if (!d || d.length > 2 * 1048576 || !/^[A-Za-z0-9_-]+$/.test(d)) return new Response('bad body', { status: 400, headers: CORS })
  const cur = await env.CODES.get('sy:' + id, 'json')
  if (cur && cur.del !== del) return new Response('forbidden', { status: 403, headers: CORS })
  await env.CODES.put('sy:' + id, JSON.stringify({ d, at, del }), { expirationTtl: TTL })
  return Response.json({ ok: true, at }, { headers: CORS })
}

export async function onRequestDelete({ params, request, env }) {
  const id = String(params.id || '').toLowerCase()
  if (!okId(id)) return new Response('bad', { status: 400, headers: CORS })
  const cur = await env.CODES.get('sy:' + id, 'json')
  if (cur && cur.del !== (request.headers.get('X-Del') || '')) return new Response('forbidden', { status: 403, headers: CORS })
  await env.CODES.delete('sy:' + id)
  return new Response('deleted', { headers: CORS })
}
