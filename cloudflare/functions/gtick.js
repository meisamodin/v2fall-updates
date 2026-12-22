// Timers of the group games (lib/games.js): the bot posts a job here with a key made from its token; this request
// sleeps until the deadline and then closes the quiz question or plays for a Hokm player who ran out of time.
// Waits longer than ~25 s hop to a fresh request, so no single request runs too long.
import { gameTick, tickKey } from '../lib/games.js'
import { capTick } from '../lib/ghelp.js'
import { proCron } from '../lib/gpro.js'
import { vocabCron, leagueCron } from '../lib/gmore.js'
import { feedCron } from '../lib/feed.js'
import { partyTick, alertCron } from '../lib/gparty.js'
import { oops, healthClean, withKV, kvBack } from '../lib/health.js'
import { clubCron } from '../lib/gclub.js'
import { modCron } from '../lib/gmod.js'
import { watchCron } from '../lib/gwho.js'
import { smartCron } from '../lib/gsmart.js'
import { plusCron } from '../lib/gplus.js'
import { workCron } from '../lib/gwork.js'
import { alert2Cron } from '../lib/galert.js'
import { bizCron } from '../lib/gbiz.js'
import { n3Cron } from '../lib/gnext3.js'
import { n4Cron } from '../lib/gnext4.js'

export async function onRequestPost(ctx) {
  const { request } = ctx, env = withKV(ctx.env) // KV with a D1 safety net (health.js)
  if (!env.TELEGRAM_BOT_TOKEN || request.headers.get('x-tick') !== await tickKey(env)) return new Response('no', { status: 403 })
  let b
  try { b = await request.json() } catch (e) { return new Response('bad', { status: 400 }) }
  if (b && b.cron) { // every 5 minutes from GitHub Actions (bot-cron.yml) or the bot's own traffic (tg.js selfTick): scheduled messages, giveaways, birthdays
    const lk = new Request('https://mem.v2fall.internal/cronlock/' + Math.floor(Date.now() / 55e3)) // one run a minute, whoever calls
    if (await caches.default.match(lk)) return new Response('ok')
    await caches.default.put(lk, new Response('1', { headers: { 'Cache-Control': 'max-age=120' } }))
    await proCron({ env, waitUntil: p => ctx.waitUntil(p) }).catch(e => oops(env, 'proCron', e))
    ctx.waitUntil(vocabCron(env).catch(e => oops(env, 'vocabCron', e)))
    ctx.waitUntil(leagueCron(env).catch(e => oops(env, 'leagueCron', e)))
    ctx.waitUntil(feedCron(env).catch(e => oops(env, 'feedCron', e)))
    ctx.waitUntil(alertCron(env).catch(e => oops(env, 'alertCron', e)))
    ctx.waitUntil(healthClean(env))
    ctx.waitUntil(clubCron(env).catch(e => oops(env, 'clubCron', e)))
    ctx.waitUntil(modCron(env).catch(e => oops(env, 'modCron', e)))
    ctx.waitUntil(watchCron(env).catch(e => oops(env, 'watchCron', e)))
    ctx.waitUntil(smartCron(env).catch(e => oops(env, 'smartCron', e)))
    ctx.waitUntil(plusCron(env).catch(e => oops(env, 'plusCron', e)))
    ctx.waitUntil(workCron(env).catch(e => oops(env, 'workCron', e)))
    ctx.waitUntil(alert2Cron(env).catch(e => oops(env, 'alert2Cron', e)))
    ctx.waitUntil(bizCron(env).catch(e => oops(env, 'bizCron', e)))
    ctx.waitUntil(n3Cron(env).catch(e => oops(env, 'n3Cron', e)))
    ctx.waitUntil(n4Cron(env).catch(e => oops(env, 'n4Cron', e)))
    ctx.waitUntil(kvBack(ctx.env).catch(() => {}))
    return new Response('ok')
  }
  if (!b || !b.job || !b.at || b.at - Date.now() > 3600e3) return new Response('bad', { status: 400 })
  const gctx = { env, waitUntil: p => ctx.waitUntil(p), host: new URL(request.url).hostname }
  const run = b.job.g === 'cap' ? async () => { const w = +b.at - Date.now(); if (w > 24000) { await new Promise(r => setTimeout(r, 20000)); return fetch(new URL(request.url).hostname.endsWith('pages.dev') ? 'https://dl.v2fall.com/gtick' : 'https://multiap-files.pages.dev/gtick', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tick': request.headers.get('x-tick') }, body: JSON.stringify(b) }) } if (w > 0) await new Promise(r => setTimeout(r, w)); return capTick(gctx, b.job) } : /^p/.test(b.job.g || '') ? () => partyTick(gctx, b.job, +b.at) : () => gameTick(gctx, b.job, +b.at)
  ctx.waitUntil(run().catch(e => oops(env, 'gtick ' + (b.job.g || ''), e)))
  return new Response('ok')
}
