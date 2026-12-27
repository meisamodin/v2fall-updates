// POST /aw/ping — Arvan Weather counts its installs: a random id made on the phone (nothing personal), the version and
// where it runs (apk / web / win). One row per install in D1; the V2Fall /stats page shows the totals.
import { CORS } from '../../lib/backup-guard.js'
export const onRequestOptions = () => new Response(null, { headers: CORS })
export async function onRequestPost({ request, env }) {
  const d = env.STATS; if (!d || !d.prepare) return new Response('off', { status: 503, headers: CORS })
  let j; try { j = await request.json() } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  const id = String(j.id || ''), v = String(j.v || '').slice(0, 12), src = ['apk', 'web', 'win'].includes(j.src) ? j.src : 'web'
  if (!/^[a-z0-9]{12,40}$/i.test(id)) return new Response('bad', { status: 400, headers: CORS })
  const now = Date.now(), day = new Date(now).toISOString().slice(0, 10)
  await d.prepare('CREATE TABLE IF NOT EXISTS awi (id TEXT PRIMARY KEY, first INTEGER, last INTEGER, v TEXT, src TEXT)').run()
  await d.prepare('INSERT INTO awi (id, first, last, v, src) VALUES (?1, ?2, ?2, ?3, ?4) ON CONFLICT (id) DO UPDATE SET last = ?2, v = ?3, src = ?4').bind(id, now, v, src).run()
  return new Response('ok', { headers: { ...CORS, 'Cache-Control': 'no-store' } })
}
