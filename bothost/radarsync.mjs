// one-time: the Filter Radar's history that Cloudflare kept (radar, radar_day, radar_inc, radar_net, radar_site,
// radar_site_day, radar_speed, radar_tag) copied into this server's database, which takes the radar over. Rows the
// server already has are kept as they are. Runs once (meta 'radarsync').
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
const d = new DatabaseSync('/var/lib/v2fall-bot/bot.sqlite')
d.exec('PRAGMA busy_timeout = 8000')
d.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)')
if (d.prepare("SELECT v FROM meta WHERE k = 'radarsync'").get()) { console.log('already copied once'); process.exit(0) }
const J = JSON.parse(fs.readFileSync('/var/lib/v2fall-bot/radarsync.json', 'utf8'))
d.exec('BEGIN')
for (const [t, o] of Object.entries(J)) {
  if (!/^radar[a-z_]*$/.test(t) || !o || !o.sql) continue
  d.exec(String(o.sql).replace(/^CREATE TABLE\s+(IF NOT EXISTS\s+)?/i, 'CREATE TABLE IF NOT EXISTS '))
  for (const ix of o.idx || []) try { d.exec(String(ix).replace(/^CREATE (UNIQUE )?INDEX\s+(IF NOT EXISTS\s+)?/i, (m, u) => `CREATE ${u || ''}INDEX IF NOT EXISTS `)) } catch (e) {}
  const rows = o.rows || []; if (!rows.length) { console.log(t, 0); continue }
  const cols = Object.keys(rows[0]), st = d.prepare(`INSERT OR IGNORE INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
  let n = 0; for (const r of rows) { try { st.run(...cols.map(c => r[c])); n++ } catch (e) {} }
  console.log(t, n, 'of', rows.length)
}
d.prepare("INSERT INTO meta (k, v) VALUES ('radarsync', ?)").run(new Date().toISOString())
d.exec('COMMIT')
