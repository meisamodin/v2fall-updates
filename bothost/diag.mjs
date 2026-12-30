// bot-host «diag»: what the live football, weather-group and silence parts see (no secrets)
import { DatabaseSync } from 'node:sqlite'
const d = new DatabaseSync('/var/lib/v2fall-bot/bot.sqlite')
const g = k => { try { return (d.prepare('SELECT v FROM feedkv WHERE k = ?').get(k) || {}).v } catch (e) { return 'ERR ' + e.message } }
const ch = JSON.parse(g('goals:chats') || '[]'); console.log('goals:chats', ch.length)
for (const c of ch) console.log('  ', c, g('goals:' + c))
const p = JSON.parse(g('self:parts') || '{}')
for (const k of ['goalsCron', 'feedCron', 'origCron', 'footDailyCron', 'quakeCron', 'morningCron', 'wxAlertCron']) console.log(k, JSON.stringify(p[k] || null))
try { console.log('live:', d.prepare("SELECT k, v FROM feedkv WHERE k LIKE 'goals:m:%'").all().slice(-8).map(r => r.k + ' ' + r.v).join('\n  ')) } catch (e) { console.log(e.message) }
// can the server's Node read the live scoreboard the way gfoot.js does?
for (const lg of ['eng.1', 'irn.1']) {
  const t0 = Date.now()
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/scoreboard?limit=200&dates=` + new Date().toISOString().slice(0, 10).replace(/-/g, ''), { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36', 'Accept': 'application/json' }, signal: AbortSignal.timeout(7000), cf: { cacheTtl: 60 } })
    const j = await r.json(); console.log(lg, r.status, Date.now() - t0 + 'ms', (j.events || []).map(e => `${e.shortName} ${e.status.type.state} ${e.status.displayClock}`).join(' | '))
  } catch (e) { console.log(lg, 'ERR', e.message, e.cause && e.cause.message) }
}
// the match summary the live posts read (key events, team numbers)
try {
  const H = { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' } }
  for (const lg of ['afc.champions', 'eng.1']) {
    const sb = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/scoreboard`, H)).json()
    const e = (sb.events || []).find(x => x.status.type.state !== 'pre'); if (!e) continue
    const j = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/summary?event=${e.id}`, H)).json()
    console.log('summary', lg, e.shortName, Object.keys(j).join(','))
    console.log(' key types:', [...new Set((j.keyEvents || []).map(k => k.type && k.type.text))].join(' | '))
    console.log(' stats:', ((j.boxscore && j.boxscore.teams || [])[0] || {}).homeAway, (((j.boxscore && j.boxscore.teams || [])[0] || {}).statistics || []).map(x => x.name + '=' + x.displayValue).join(' '))
  }
} catch (e) { console.log('summary ERR', e.message) }
// the stats page's data on this server (no values, only which keys and how many rows)
try {
  console.log('meta keys:', d.prepare('SELECT k, length(v) AS n FROM meta').all().map(r => r.k + ':' + r.n).join(' '))
  for (const t of ['counts', 'awi', 'awrep', 'crash', 'bot_users', 'bot_stats', 'gmsg']) { try { const r = d.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get(); const m = t === 'counts' ? d.prepare('SELECT MIN(day) a, MAX(day) b FROM counts').get() : t === 'awi' ? d.prepare('SELECT MAX(last) b FROM awi').get() : {}; console.log('table', t, r.n, JSON.stringify(m)) } catch (e) { console.log('table', t, 'none') } }
  console.log('kv tgu:', d.prepare("SELECT COUNT(*) AS n FROM _kv WHERE k LIKE 'tgu:%'").get().n)
} catch (e) { console.log('stats ERR', e.message) }
// 29 Dec: a group where the porn filter did nothing — the bot's role there, its switches, and whether its messages arrive
try {
  const kv = k => { try { return (d.prepare('SELECT v FROM _kv WHERE k = ?').get(k) || {}).v } catch (e) { return null } }
  const gs = d.prepare("SELECT k, v FROM _kv WHERE k LIKE 'grp:%'").all().map(r => { try { return [r.k.slice(4), JSON.parse(r.v)] } catch (e) { return null } }).filter(x => x && /arvan/i.test(x[1].title || ''))
  for (const [id, o] of gs) {
    const h = JSON.parse(kv('gh:' + id) || '{}')
    console.log('group', id, o.title, 'role=' + o.role, 'nsfw=' + h.nsfw, 'guard=' + JSON.stringify(h.guard || {}))
    try { console.log('  last msgs:', JSON.stringify(d.prepare('SELECT * FROM gmsg WHERE chat = ? ORDER BY rowid DESC LIMIT 3').all(Number(id)))) } catch (e) { console.log('  gmsg', e.message) }
  }
} catch (e) { console.log('groups ERR', e.message) }
// 30 Dec: what the AI answered on the last /fix (code proposals only, no secrets)
try { const x = JSON.parse(g('fix:last') || 'null'); if (x) console.log('fix:last', new Date(x.at).toISOString(), x.files, '\n' + String(x.answer).slice(0, 4000)) } catch (e) { console.log('fix:last ERR', e.message) }
console.log('dbg:feed', g('dbg:feed'), 'cron:last', g('cron:last'), 'now', Date.now())
try { console.log('feedlock', JSON.stringify(d.prepare("SELECT * FROM feedkv WHERE k LIKE 'lock%' OR k LIKE '%lock%'").all().slice(0, 5))) } catch (e) { console.log('lock ERR', e.message) }
console.log('dbg:feedday', g('dbg:feedday'))
