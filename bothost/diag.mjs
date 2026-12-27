// bot-host «diag»: what the live football, weather-group and silence parts see (no secrets)
import { DatabaseSync } from 'node:sqlite'
const d = new DatabaseSync('/var/lib/v2fall-bot/bot.sqlite')
const g = k => { try { return (d.prepare('SELECT v FROM feedkv WHERE k = ?').get(k) || {}).v } catch (e) { return 'ERR ' + e.message } }
const ch = JSON.parse(g('goals:chats') || '[]'); console.log('goals:chats', ch.length)
for (const c of ch) console.log('  ', c, g('goals:' + c))
const p = JSON.parse(g('self:parts') || '{}')
for (const k of ['goalsCron', 'footDailyCron', 'quakeCron', 'morningCron', 'wxAlertCron']) console.log(k, JSON.stringify(p[k] || null))
try { console.log('live:', d.prepare("SELECT k, v FROM feedkv WHERE k LIKE 'goals:m:%'").all().slice(-8).map(r => r.k + ' ' + r.v).join('\n  ')) } catch (e) { console.log(e.message) }
// can the server's Node read the live scoreboard the way gfoot.js does?
for (const lg of ['eng.1', 'irn.1']) {
  const t0 = Date.now()
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/scoreboard?limit=200&dates=` + new Date().toISOString().slice(0, 10).replace(/-/g, ''), { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36', 'Accept': 'application/json' }, signal: AbortSignal.timeout(7000), cf: { cacheTtl: 60 } })
    const j = await r.json(); console.log(lg, r.status, Date.now() - t0 + 'ms', (j.events || []).map(e => `${e.shortName} ${e.status.type.state} ${e.status.displayClock}`).join(' | '))
  } catch (e) { console.log(lg, 'ERR', e.message, e.cause && e.cause.message) }
}
