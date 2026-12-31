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
import { radarSubCron } from '../lib/gnext7.js'
import { fixCron, nightCron } from '../lib/gnext8.js'
import { mornCron } from '../lib/gnext9.js'
import { alertCheck } from '../lib/radar.js'
import { minorAlerts, quickAlerts } from '../lib/radar2.js'
import { nationalAlerts } from '../lib/national.js'
import { healCron } from '../lib/gheal.js'
import { wxPostCron } from '../lib/gwx.js'
import { track, selfTestCron } from '../lib/gself.js'
import { weekCron, hoursLearn } from '../lib/gweek.js'
import { earsCron } from '../lib/gears.js'
import { backupCron, usageCron } from '../lib/gstrong.js'
import { pxCron } from '../lib/galert.js'
import { goalsCron, footDailyCron } from '../lib/gfoot.js'
import { quakeCron, morningCron, wxAlertCron } from '../lib/gwxg.js'
import { sportsCron } from '../lib/gsports.js'
import { wrapCron } from '../lib/gwrap.js'
import { preCardCron, wxCityCron } from '../lib/gnext10.js'
import { dayPicCron } from '../lib/gcards.js'
import { origCron } from '../lib/gorig.js'
import { predGradeCron } from '../lib/gpredict.js'
// the radar's channel posts every minute from the ticker too (before: only when reports came in), each with its own lock
const RSIGN = '🆔 @v2fall\n⬇️ دانلود رایگان: v2fall.com\n📺 یوتیوب: youtube.com/@v2fall\n🤖 ربات: @v2fallbot'
async function radarAlertCron(env) { await quickAlerts(env, RSIGN).catch(() => {}); await alertCheck(env).catch(() => {}); await minorAlerts(env, RSIGN).catch(() => {}); await nationalAlerts(env, RSIGN).catch(() => {}) }

const CFHOSTS = ['dl.v2fall.com', 'multiap-files.pages.dev', 'dl.multiapvps.org']
let HOOK = { t: 0, url: '' }
async function hookUrl(env) {
  if (Date.now() - HOOK.t < 600e3) return HOOK.url
  try { const j = await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getWebhookInfo`, { signal: AbortSignal.timeout(4000) })).json(); HOOK = { t: Date.now(), url: j && j.result && j.result.url || '' } } catch (e) { HOOK.t = Date.now() - 540e3 }
  return HOOK.url
}
export async function onRequestPost(ctx) {
  const { request } = ctx, env = withKV(ctx.env) // KV with a D1 safety net (health.js)
  if (!env.TELEGRAM_BOT_TOKEN || request.headers.get('x-tick') !== await tickKey(env)) return new Response('no', { status: 403 })
  if (env.BOT_ELSEWHERE && !env.BOT_HOST) return new Response('elsewhere') // the bot runs on its own server (bothost/): its timers run there
  // the timers run only where Telegram's webhook points: on Cloudflare, or on the bot's own server (bothost/)
  { const u = await hookUrl(env); let h = ''; try { h = new URL(u).hostname } catch (e) {} const onCF = !u || CFHOSTS.includes(h)
    // 28 Dec: the webhook went back to dl.v2fall.com (Cloudflare forwards it here), so the server thought Cloudflare ran the
    // timers and Cloudflare (BOT_ELSEWHERE) thought the server did — nothing ran for 1.5 h. The own server now always runs them:
    // while it exists Cloudflare never does, and «back» to Cloudflare stops the server
    const run = env.BOT_HOST ? true : !onCF; globalThis.__tick = { at: new Date().toISOString(), hook: h || '(none)', run }; if (!run) return new Response('elsewhere') } // the own server runs its timers only once Telegram surely points to it
  let b
  try { b = await request.json() } catch (e) { return new Response('bad', { status: 400 }) }
  // the feed and the newer jobs each get a request of their own: one request may open only ~50 connections, and the
  // feed alone reads up to 24 channel pages; sharing one request starved it (posts stopped being collected)
  const hop = kind => fetch(new URL(request.url).hostname.endsWith('pages.dev') ? 'https://dl.v2fall.com/gtick' : 'https://multiap-files.pages.dev/gtick', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tick': request.headers.get('x-tick') }, body: JSON.stringify({ cron: kind }) }).catch(e => oops(env, 'cron hop ' + kind, e))
  if (b && b.cron === 'live') { await track(env, 'goalsCron', () => goalsCron(env)).catch(e => oops(env, 'goalsCron', e)); return new Response('ok') } // the half-minute live scores (server.mjs)
  if (b && b.cron === 'feed') { ctx.waitUntil(track(env, 'feedCron', () => feedCron(env)).catch(e => oops(env, 'feedCron', e))); return new Response('ok') }
  if (b && b.cron === 'more') {
    for (const [n, f] of [['watchCron', watchCron], ['smartCron', smartCron], ['plusCron', plusCron], ['workCron', workCron], ['alert2Cron', alert2Cron], ['bizCron', bizCron], ['n3Cron', n3Cron], ['radarSubCron', radarSubCron], ['fixCron', fixCron], ['mornCron', mornCron], ['nightCron', e => nightCron(e, RSIGN)], ['radarAlertCron', radarAlertCron], ['n4Cron', n4Cron]]) ctx.waitUntil(track(env, n, () => f(env)).catch(e => oops(env, n, e)))
    return new Response('ok')
  }
  if (b && b.cron) { // every 5 minutes from GitHub Actions (bot-cron.yml) or the bot's own traffic (tg.js selfTick): scheduled messages, giveaways, birthdays
    const lk = new Request('https://mem.v2fall.internal/cronlock/' + Math.floor(Date.now() / 55e3)) // one run a minute, whoever calls
    if (await caches.default.match(lk)) return new Response('ok')
    await caches.default.put(lk, new Response('1', { headers: { 'Cache-Control': 'max-age=120' } }))
    await track(env, 'proCron', () => proCron({ env, waitUntil: p => ctx.waitUntil(p) })).catch(e => oops(env, 'proCron', e)); await hop('feed'); await hop('more')
    ctx.waitUntil(track(env, 'vocabCron', () => vocabCron(env)).catch(e => oops(env, 'vocabCron', e)))
    ctx.waitUntil(track(env, 'leagueCron', () => leagueCron(env)).catch(e => oops(env, 'leagueCron', e)))
    ctx.waitUntil(hop('feed'))
    ctx.waitUntil(hop('more'))
    ctx.waitUntil(track(env, 'alertCron', () => alertCron(env)).catch(e => oops(env, 'alertCron', e)))
    ctx.waitUntil(healthClean(env))
    ctx.waitUntil(track(env, 'clubCron', () => clubCron(env)).catch(e => oops(env, 'clubCron', e)))
    ctx.waitUntil(track(env, 'modCron', () => modCron(env)).catch(e => oops(env, 'modCron', e)))
    ctx.waitUntil(kvBack(ctx.env).catch(() => {}))
    ctx.waitUntil(track(env, 'healCron', () => healCron(env, { rerunFeed: () => hop('feed') })).catch(e => oops(env, 'healCron', e)))
    ctx.waitUntil(selfTestCron(env).catch(e => oops(env, 'selfTestCron', e)))
    ctx.waitUntil(track(env, 'weekCron', () => weekCron(env)).catch(e => oops(env, 'weekCron', e)))
    ctx.waitUntil(track(env, 'earsCron', () => earsCron(env)).catch(e => oops(env, 'earsCron', e)))
    ctx.waitUntil(track(env, 'backupCron', () => backupCron(env)).catch(e => oops(env, 'backupCron', e)))
    ctx.waitUntil(track(env, 'usageCron', () => usageCron(env)).catch(e => oops(env, 'usageCron', e)))
    ctx.waitUntil(track(env, 'pxCron', () => pxCron(env)).catch(e => oops(env, 'pxCron', e)))
    ctx.waitUntil(track(env, 'goalsCron', () => goalsCron(env)).catch(e => oops(env, 'goalsCron', e)))
    ctx.waitUntil(track(env, 'hoursLearn', () => hoursLearn(env)).catch(e => oops(env, 'hoursLearn', e)))
    ctx.waitUntil(track(env, 'footDailyCron', () => footDailyCron(env)).catch(e => oops(env, 'footDailyCron', e)))
    if (new Date().getUTCMinutes() % 3 === 0) ctx.waitUntil(track(env, 'quakeCron', () => quakeCron(env)).catch(e => oops(env, 'quakeCron', e)))
    ctx.waitUntil(track(env, 'sportsCron', () => sportsCron(env)).catch(e => oops(env, 'sportsCron', e)))
    ctx.waitUntil(track(env, 'wrapCron', () => wrapCron(env)).catch(e => oops(env, 'wrapCron', e)))
    ctx.waitUntil(track(env, 'preCardCron', () => preCardCron(env)).catch(e => oops(env, 'preCardCron', e))) // round 38 (gnext10.js)
    ctx.waitUntil(track(env, 'wxCityCron', () => wxCityCron(env)).catch(e => oops(env, 'wxCityCron', e)))
    ctx.waitUntil(track(env, 'dayPicCron', () => dayPicCron(env)).catch(e => oops(env, 'dayPicCron', e)))
    ctx.waitUntil(track(env, 'origCron', () => origCron(env)).catch(e => oops(env, 'origCron', e))) // the channel's own picture posts (gorig.js)
    ctx.waitUntil(track(env, 'predGradeCron', () => predGradeCron(env)).catch(e => oops(env, 'predGradeCron', e)))
    ctx.waitUntil(track(env, 'morningCron', () => morningCron(env)).catch(e => oops(env, 'morningCron', e)))
    ctx.waitUntil(track(env, 'wxAlertCron', () => wxAlertCron(env)).catch(e => oops(env, 'wxAlertCron', e)))
    ctx.waitUntil(track(env, 'wxPostCron', () => wxPostCron(env)).catch(e => oops(env, 'wxPostCron', e)))
    return new Response('ok')
  }
  if (!b || !b.job || !b.at || b.at - Date.now() > 3600e3) return new Response('bad', { status: 400 })
  const gctx = { env, waitUntil: p => ctx.waitUntil(p), host: new URL(request.url).hostname }
  const run = b.job.g === 'cap' ? async () => { const w = +b.at - Date.now(); if (w > 24000) { await new Promise(r => setTimeout(r, 20000)); return fetch(new URL(request.url).hostname.endsWith('pages.dev') ? 'https://dl.v2fall.com/gtick' : 'https://multiap-files.pages.dev/gtick', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tick': request.headers.get('x-tick') }, body: JSON.stringify(b) }) } if (w > 0) await new Promise(r => setTimeout(r, w)); return capTick(gctx, b.job) } : /^p/.test(b.job.g || '') ? () => partyTick(gctx, b.job, +b.at) : () => gameTick(gctx, b.job, +b.at)
  ctx.waitUntil(run().catch(e => oops(env, 'gtick ' + (b.job.g || ''), e)))
  return new Response('ok')
}
