// /aw/maps/<file> — the V2Fall model maps (branch v2fall-maps of arvan-weather) through our own address (owner, 29 Dec:
// the map viewer hung in Iran, where raw.githubusercontent.com is often slow or blocked). Only that branch, only its
// file names; cached at the edge for 5 minutes (the index for 1 minute, so a new run shows up quickly).
const CORS = { 'Access-Control-Allow-Origin': '*' }
export const onRequestOptions = () => new Response(null, { headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': '*' } })
export async function onRequestGet({ params }) {
  const f = (Array.isArray(params.path) ? params.path : [params.path]).join('/')
  if (!/^[\w.\-]{1,80}$/.test(f)) return new Response('bad', { status: 400, headers: CORS })
  const idx = /^index\.json$/.test(f), ttl = idx ? 60 : 300
  try {
    const r = await fetch('https://raw.githubusercontent.com/meisamodin/arvan-weather/v2fall-maps/' + f, { cf: { cacheTtl: ttl, cacheEverything: true }, signal: AbortSignal.timeout(20000) })
    if (!r.ok) return new Response('none', { status: r.status, headers: CORS })
    const type = /\.json$/.test(f) ? 'application/json' : /\.webp$/.test(f) ? 'image/webp' : /\.jpe?g$/.test(f) ? 'image/jpeg' : /\.png$/.test(f) ? 'image/png' : 'application/octet-stream'
    return new Response(r.body, { headers: { ...CORS, 'Content-Type': type, 'Cache-Control': 'public, max-age=' + ttl } })
  } catch (e) { return new Response('slow', { status: 504, headers: CORS }) }
}
