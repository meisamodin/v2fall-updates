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
export async function onRequest(ctx) {
  try { if (ctx.env && ctx.env.STATS) ctx.env.STATS = safe(cachedDB(ctx.env.STATS, 300)) } catch (e) {}
  return ctx.next()
}
