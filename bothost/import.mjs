// Brings the bot's data from Cloudflare into the server's SQLite: a D1 SQL dump (heavy statistics tables already
// left out) and the KV keys as JSON lines {k, v, exp}. Run with the bot stopped:  node import.mjs dump.sql kv.jsonl
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
const DATA = process.env.BOT_DATA || '/var/lib/v2fall-bot'
const db = new DatabaseSync(DATA + '/bot.sqlite')
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS _kv (k TEXT PRIMARY KEY, v BLOB, bin INTEGER DEFAULT 0, exp INTEGER, meta TEXT)')
const [sqlFile, kvFile] = process.argv.slice(2)
if (sqlFile && fs.existsSync(sqlFile)) {
  const sql = fs.readFileSync(sqlFile, 'utf8').replace(/^CREATE TABLE (?!IF NOT EXISTS)/gm, 'CREATE TABLE IF NOT EXISTS ').replace(/^CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/gm, 'CREATE $1INDEX IF NOT EXISTS ').replace(/^INSERT INTO/gm, 'INSERT OR REPLACE INTO')
  db.exec('BEGIN'); let ok = 0, bad = 0
  for (const st of sql.split(/;\n(?=(?:CREATE|INSERT|PRAGMA|DELETE|BEGIN|COMMIT)\b)/)) { const s = st.trim(); if (!s || /^(BEGIN|COMMIT|PRAGMA)/i.test(s)) continue; try { db.exec(s); ok++ } catch (e) { bad++ } }
  db.exec('COMMIT'); console.log('D1:', ok, 'statements', bad ? '(' + bad + ' skipped)' : '')
}
if (kvFile && fs.existsSync(kvFile)) {
  const put = db.prepare((process.env.KV_KEEP ? 'INSERT OR IGNORE' : 'INSERT OR REPLACE') + ' INTO _kv (k, v, bin, exp) VALUES (?, ?, 0, ?)'); let n = 0
  db.exec('BEGIN')
  for (const line of fs.readFileSync(kvFile, 'utf8').split('\n')) { if (!line.trim()) continue; try { const o = JSON.parse(line); if (o.v == null) continue; put.run(o.k, typeof o.v === 'string' ? o.v : JSON.stringify(o.v), o.exp ? o.exp * 1000 : null); n++ } catch (e) {} }
  db.exec('COMMIT'); console.log('KV:', n, 'keys')
}
