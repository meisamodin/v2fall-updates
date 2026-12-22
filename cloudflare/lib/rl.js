// Rate-limit counters that cost no KV writes. KV allows only 1000 writes a day: counters kept there (a few writes per
// wrong backup code or per AI question) let anyone with a script use up the day's writes in minutes and stop the bot,
// the codes and the sales links until midnight. These live in the isolate's memory first and in the Cache API (per
// data centre, free, no daily limit) behind it — an attacker is stopped long before a limit matters, and no counter
// ever touches KV or D1.
const MEM = new Map()
const url = k => 'https://rl.v2fall.invalid/' + encodeURIComponent(k)

function prune(now) {
  if (MEM.size < 20000) return
  for (const [k, v] of MEM) if (v.exp < now) MEM.delete(k)
  if (MEM.size > 20000) MEM.clear()
}

// the counter's value now (0 when unknown)
export async function rlPeek(key) {
  const now = Date.now(), e = MEM.get(key)
  if (e && e.exp > now) return e.n
  try { const r = await caches.default.match(url(key)); if (r) { const n = +(await r.text()) || 0; MEM.set(key, { n, exp: now + 30000 }); return n } } catch (e) {}
  return 0
}

// add to a counter that lives `ttl` seconds from its first count; returns the new value
export async function rlAdd(key, ttl, add = 1) {
  const now = Date.now(), e = MEM.get(key)
  let n = 0, exp = now + ttl * 1000
  if (e && e.exp > now) { n = e.n; exp = e.exp }
  else {
    try { const r = await caches.default.match(url(key)); if (r) { n = +(await r.text()) || 0; const x = +r.headers.get('x-exp'); if (x > now) exp = x } } catch (e) {}
  }
  n += add
  MEM.set(key, { n, exp })
  prune(now)
  const left = Math.max(1, Math.ceil((exp - now) / 1000))
  try { await caches.default.put(url(key), new Response(String(n), { headers: { 'Cache-Control': 'max-age=' + left, 'x-exp': String(exp) } })) } catch (e) {}
  return n
}

// true when this call is over `n` in `sec` seconds for this key
export async function rlOver(key, n, sec) {
  return (await rlAdd(key, sec)) > n
}

export const ipOf = request => request.headers.get('CF-Connecting-IP') || 'x'
