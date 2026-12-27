// POST /tg/fix: the next step of an owner /fix (lib/gfix.js) in a fresh request; only the bot itself can call it
import { secretOf } from '../tg.js'
import { fixPlan } from '../../lib/gfix.js'
export async function onRequestPost(ctx) {
  const { request, env } = ctx
  if (!env.TELEGRAM_BOT_TOKEN || request.headers.get('X-Job') !== await secretOf(env.TELEGRAM_BOT_TOKEN)) return new Response('forbidden', { status: 403 })
  let p = null; try { p = await request.json() } catch (e) {}
  if (!p || p.stage !== 2 || !p.chat) return new Response('bad', { status: 400 })
  ctx.waitUntil(fixPlan(env, p.chat).catch(e => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: p.chat, text: '🔧 نشد: ' + String(e.message || e).slice(0, 200) }) })))
  return new Response('queued')
}
