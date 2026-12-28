// Every request gets:
//  • the cached D1 (lib/health.js cachedDB): the heavy statistics SELECTs (radar, cdns…) with the same values come from
//    the edge cache for 5 minutes (27 Dec: the radar tables were read ~8M rows a day, over the free 5M);
//  • a D1 that never throws: when the database fails (over the free daily limit, or busy) a read gives nothing and a
//    write is dropped, instead of an exception that silently kills the whole answer — the bot keeps talking, only the
//    features that need the database wait for the next day.
import { cachedDB } from '../lib/health.js'
const EMPTY = { results: [], success: false, meta: {} }
let downUntil = 0
function safe(db) {
  if (!db || !db.prepare || db.__safe) return db
  const guard = (p, empty) => Date.now() < downUntil ? Promise.resolve(empty) : Promise.resolve().then(p).catch(e => { if (/limit|exceeded|quota|D1_ERROR.*(overloaded|reset)/i.test(String(e && e.message || e))) downUntil = Date.now() + 60e3; return empty })
  const wrapSt = st => new Proxy(st, { get(t, k) {
    if (k === '__raw') return t
    if (k === 'bind') return (...a) => wrapSt(t.bind(...a))
    if (k === 'all') return () => guard(() => t.all(), EMPTY)
    if (k === 'first') return c => guard(() => t.first(c), null)
    if (k === 'run') return () => guard(() => t.run(), EMPTY)
    if (k === 'raw') return o => guard(() => t.raw(o), [])
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v
  } })
  return new Proxy(db, { get(t, k) {
    if (k === '__safe') return true
    if (k === 'prepare') return sql => wrapSt(t.prepare(sql))
    if (k === 'batch') return l => guard(() => t.batch(l.map(x => x && x.__raw ? x.__raw : x)), [])
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v
  } })
}
// the bot's own server keeps the statistics now (no daily read limit there): the app's counters are passed on to it, the
// /stats page lives there (same password), the download counter tells it about each download
const BOT = 'https://bot.v2fall.com'
// the Filter Radar too (27 Dec): its reports and everything read from them live on the bot's server, out of reach of
// Cloudflare's daily database limit (the radar's own queries were what used it up)
const FWD = /^\/(s\/hit|s\/total|aw\/ping|aw\/rep|crash|radar|radar\/feed|tg|gp\/(?:groups|view|act))$/ // tg (28 Dec): the webhook went back to dl.v2fall.com and Cloudflare's old copy answered everyone — Telegram's messages now always reach the bot's server // radar joined 28 Dec after radarsync copied the full history
export async function onRequest(ctx) {
  const env = ctx.env || {}, u = new URL(ctx.request.url)
  if (env.BOT_ELSEWHERE && !env.BOT_HOST) {
    if (u.pathname === '/stats') return Response.redirect(BOT + '/stats' + u.search, 302)
    if (FWD.test(u.pathname)) {
      try {
        const h = new Headers(ctx.request.headers); h.set('x-cc', (ctx.request.cf && ctx.request.cf.country) || ''); h.delete('host')
        // 28 Dec: the reporter's operator travels with the request (signed), so «?me=1» and the reports keep their ASN on
        // the bot's server — without it every app was told «operator 0» and the radar went almost empty
        try { const c = ctx.request.cf || {}, x = encodeURIComponent(JSON.stringify({ asn: c.asn || 0, country: c.country || '', asOrganization: String(c.asOrganization || '').slice(0, 80), colo: c.colo || '', region: c.region || '', city: c.city || '' }))
          const sig = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('v2fall-cf:' + (env.TELEGRAM_BOT_TOKEN || '') + ':' + x)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32)
          h.set('x-cf', x); h.set('x-cf-sig', sig) } catch (e) {}
        const r = await fetch(BOT + u.pathname + u.search, { method: ctx.request.method, headers: h, body: /GET|HEAD/.test(ctx.request.method) ? undefined : await ctx.request.arrayBuffer(), signal: AbortSignal.timeout(8000) })
        if (r.status < 500) return new Response(r.body, { status: r.status, headers: r.headers })
      } catch (e) {}
    }
  }
  try { if (ctx.env && ctx.env.STATS) ctx.env.STATS = safe(cachedDB(ctx.env.STATS, 300)) } catch (e) {}
  return ctx.next()
}
