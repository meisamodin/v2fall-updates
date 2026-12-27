// bot-host «diag»: what the live football, weather-group and silence parts see (no secrets)
import { DatabaseSync } from 'node:sqlite'
const d = new DatabaseSync('/var/lib/v2fall-bot/bot.sqlite')
const g = k => { try { return (d.prepare('SELECT v FROM feedkv WHERE k = ?').get(k) || {}).v } catch (e) { return 'ERR ' + e.message } }
const ch = JSON.parse(g('goals:chats') || '[]'); console.log('goals:chats', ch.length)
for (const c of ch) console.log('  ', c, g('goals:' + c))
const p = JSON.parse(g('self:parts') || '{}')
for (const k of ['goalsCron', 'footDailyCron', 'quakeCron', 'morningCron', 'wxAlertCron']) console.log(k, JSON.stringify(p[k] || null))
try { console.log('live:', d.prepare("SELECT k, v FROM feedkv WHERE k LIKE 'goals:m:%'").all().slice(-8).map(r => r.k + ' ' + r.v).join('\n  ')) } catch (e) { console.log(e.message) }
