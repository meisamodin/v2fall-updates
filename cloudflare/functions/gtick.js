// Timers of the group games (lib/games.js): the bot posts a job here with a key made from its token; this request
// sleeps until the deadline and then closes the quiz question or plays for a Hokm player who ran out of time.
// Waits longer than ~25 s hop to a fresh request, so no single request runs too long.
import { gameTick, tickKey } from '../lib/games.js'

export async function onRequestPost(ctx) {
  const { request, env } = ctx
  if (!env.TELEGRAM_BOT_TOKEN || request.headers.get('x-tick') !== await tickKey(env)) return new Response('no', { status: 403 })
  let b
  try { b = await request.json() } catch (e) { return new Response('bad', { status: 400 }) }
  if (!b || !b.job || !b.at || b.at - Date.now() > 3600e3) return new Response('bad', { status: 400 })
  const gctx = { env, waitUntil: p => ctx.waitUntil(p), host: new URL(request.url).hostname }
  ctx.waitUntil(gameTick(gctx, b.job, +b.at).catch(e => console.log('gtick', e && e.stack)))
  return new Response('ok')
}
