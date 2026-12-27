// Every request gets the cached D1 (lib/health.js cachedDB): the heavy statistics SELECTs (radar, cdns…) with the
// same values are answered from the edge cache for 5 minutes. 27 Dec: D1 went past its free 5M rows a day — the
// radar tables were read ~8M rows a day, the same few queries thousands of times, from places that did not use it.
import { cachedDB } from '../lib/health.js'
export async function onRequest(ctx) {
  try { if (ctx.env && ctx.env.STATS) ctx.env.STATS = cachedDB(ctx.env.STATS, 300) } catch (e) {}
  return ctx.next()
}
