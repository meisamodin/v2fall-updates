// POST /tg/job: one hop of a long answer (see handoff in ../tg.js). Only the bot itself can call it (a secret made
// from the bot token); it answers at once and works in the background, so every hop gets its own ~30 s.
import { secretOf, jobHop } from '../tg.js'
export async function onRequestPost(ctx) {
  const { request, env } = ctx
  if (!env.TELEGRAM_BOT_TOKEN || request.headers.get('X-Job') !== await secretOf(env.TELEGRAM_BOT_TOKEN)) return new Response('forbidden', { status: 403 })
  let p = null
  try { p = await request.json() } catch (e) {}
  if (!p || !p.check || !p.d) return new Response('bad', { status: 400 })
  ctx.waitUntil(jobHop(env, new URL(request.url).origin, p).catch(() => {}))
  return new Response('queued')
}
