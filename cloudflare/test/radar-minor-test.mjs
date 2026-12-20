// Small-disruption channel posts (lib/radar2.js minorAlerts): each fires on a clear drop, once, and not on thin data.
// node cloudflare/test/radar-minor-test.mjs
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const R2 = await import(pathToFileURL(path.join(dir, '../lib/radar2.js')).href);
const sql = new DatabaseSync(':memory:');
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), first: async () => (sql.prepare(q).get(...args) ?? null), all: async () => ({ results: sql.prepare(q).all(...args) }), run: async () => { sql.prepare(q).run(...args); return {}; } });
const kv = new Map();
const env = { TELEGRAM_BOT_TOKEN: 'x', STATS: { prepare: q => stmt(q), batch: async l => { for (const s of l) await s.run(); } }, CODES: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => kv.delete(k) } };
const sent = []; globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body).text); return new Response('{}'); };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
await R2.init2(env.STATS);
sql.exec('CREATE TABLE radar (h INTEGER, a INTEGER, k TEXT, n INTEGER, ok INTEGER, ms INTEGER, PRIMARY KEY (h, a, k))');
const h = Math.floor(Date.now() / 3600000), A = 44244;
// usual: 90% at these hours for 7 days; now: 60% of 30
for (let d = 1; d <= 7; d++) for (const k of [0, 1]) sql.prepare('INSERT INTO radar VALUES (?,?,?,?,?,0)').run(h - 24 * d - k, A, 'VLESS|tcp|reality|0', 20, 18 + (d % 2));
for (const k of [0, 1]) sql.prepare('INSERT INTO radar VALUES (?,?,?,?,?,0)').run(h - k, A, 'VLESS|tcp|reality|0', 15, 9);
// Hetzner on MCI: fine for days, cut in the last hours; a thin provider that must not post
for (let k = 7; k < 70; k += 3) sql.prepare('INSERT INTO radar_dc VALUES (?,?,?,?,?,?)').run(h - k, 197207, 1, 0, 2, 2);
sql.prepare('INSERT INTO radar_dc VALUES (?,?,?,?,?,?)').run(h - 1, 197207, 1, 0, 10, 1);
sql.prepare('INSERT INTO radar_dc VALUES (?,?,?,?,?,?)').run(h - 1, 197207, 2, 0, 3, 0);
// SNI microsoft (2) cut on Irancell today, fine before
sql.prepare('INSERT INTO radar_sni VALUES (?,?,?,?,?,?)').run(h - 30, A, 2, 8, 8, 8);
sql.prepare('INSERT INTO radar_sni VALUES (?,?,?,?,?,?)').run(h - 2, A, 2, 8, 8, 0);
// province Tehran (12) worse now
sql.prepare('INSERT INTO radar_pv VALUES (?,?,?,?,?)').run(h - 20, A, 12, 100, 90);
sql.prepare('INSERT INTO radar_pv VALUES (?,?,?,?,?)').run(h - 1, A, 12, 30, 15);
const n = await R2.minorAlerts(env, 'SIG');
ok(n === 4 && sent.length === 4, 'four kinds of small disruption posted (' + n + ')');
ok(sent.some(t => t.includes('اختلال جزئی') && t.includes('ایرانسل')), 'operator anomaly');
ok(sent.some(t => t.includes('هتزنر') && t.includes('همراه اول')) && !sent.some(t => t.includes('OVH')), 'datacenter cut, thin one quiet');
ok(sent.some(t => t.includes('www.microsoft.com')), 'cover name cut');
ok(sent.some(t => t.includes('تهران')), 'province');
ok(sent.every(t => t.endsWith('SIG')), 'signed');
kv.delete('rad:chk2'); sent.length = 0;
await R2.minorAlerts(env, 'SIG');
ok(sent.length === 0, 'not posted twice');
process.exit(fails ? 1 : 0);
