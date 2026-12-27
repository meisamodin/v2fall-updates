// one-time: the app statistics Cloudflare kept until the counters moved to this server (counts, Arvan Weather installs,
// app errors) added to what this server has counted since — sums for counts, earliest/latest for installs. Runs once.
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
const d = new DatabaseSync('/var/lib/v2fall-bot/bot.sqlite')
d.exec('PRAGMA busy_timeout = 8000')
d.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)')
if (d.prepare("SELECT v FROM meta WHERE k = 'statsync'").get()) { console.log('already merged once'); process.exit(0) }
const J = JSON.parse(fs.readFileSync('/var/lib/v2fall-bot/statsync.json', 'utf8'))
d.exec('CREATE TABLE IF NOT EXISTS counts (day TEXT, kind TEXT, platform TEXT, channel TEXT, version TEXT, country TEXT, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, platform, channel, version, country))')
d.exec('CREATE TABLE IF NOT EXISTS awi (id TEXT PRIMARY KEY, first INTEGER, last INTEGER, v TEXT, src TEXT)')
d.exec('CREATE TABLE IF NOT EXISTS crash (h TEXT PRIMARY KEY, v TEXT, p TEXT, k TEXT, m TEXT, s TEXT, n INTEGER NOT NULL DEFAULT 0, first INTEGER, last INTEGER)')
d.exec('BEGIN')
const c = d.prepare('INSERT INTO counts (day, kind, platform, channel, version, country, n) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (day, kind, platform, channel, version, country) DO UPDATE SET n = n + excluded.n')
for (const r of J.counts || []) c.run(r.day, r.kind, r.platform, r.channel, r.version, r.country, r.n)
const a = d.prepare('INSERT INTO awi (id, first, last, v, src) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET first = MIN(first, excluded.first), last = MAX(last, excluded.last), v = CASE WHEN excluded.last > last THEN excluded.v ELSE v END')
for (const r of J.awi || []) a.run(r.id, r.first, r.last, r.v, r.src)
const k = d.prepare('INSERT INTO crash (h, v, p, k, m, s, n, first, last) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (h) DO UPDATE SET n = n + excluded.n, first = MIN(first, excluded.first), last = MAX(last, excluded.last)')
for (const r of J.crash || []) k.run(r.h, r.v, r.p, r.k, r.m, r.s, r.n, r.first, r.last)
d.prepare("INSERT INTO meta (k, v) VALUES ('statsync', ?)").run(new Date().toISOString())
d.exec('COMMIT')
console.log('merged', (J.counts || []).length, 'counts rows,', (J.awi || []).length, 'installs,', (J.crash || []).length, 'errors')
