// Radar: operator lookup (?me), network reports (?nr / ?nq) and the per-kind freshness of ?q, on the real function.
// node cloudflare/test/radar-net-test.mjs
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const radar = await import(pathToFileURL(path.join(dir, '../functions/radar.js')).href);
const sql = new DatabaseSync(':memory:');
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), first: async () => /^\s*select/i.test(q) ? (sql.prepare(q).get(...args) ?? null) : (sql.prepare(q).run(...args), null), all: async () => ({ results: sql.prepare(q).all(...args) }), run: async () => { sql.prepare(q).run(...args); return {}; } });
const kv = new Map();
const env = { STATS: { prepare: q => stmt(q), batch: async l => { for (const s of l) await s.run(); } }, CODES: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
const store = new Map(); globalThis.caches = { default: { match: async r => store.get(r.url)?.clone(), put: async (r, v) => { store.set(r.url, v); } } };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const get = async (q, ip = '5.5.5.5', cf) => { const req = new Request('https://dl.v2fall.com/radar' + q, { headers: { 'CF-Connecting-IP': ip } }); if (cf) Object.defineProperty(req, 'cf', { value: cf }); return (await radar.onRequestGet({ request: req, env, waitUntil: () => {} })).json(); };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
let j = await get('?me=1', '1.2.3.4', { asn: 44244, country: 'IR', asOrganization: 'Irancell' });
ok(j.a === 44244 && j.cc === 'IR' && !('ip' in j), 'me gives the operator and country, no address');
for (let i = 0; i < 4; i++) j = await get('?nr=' + b64({ v: 1, a: 44244, x: { intl: 1, udp: i % 2, quic: 0, v6: 0, cf: 2, ports: 1 } }), '9.9.9.' + i);
ok(j.ok === 1 && j.n > 10, 'network report stored');
ok((await get('?nr=' + b64({ v: 1, a: 'x', x: {} }))).n === 0, 'bad report refused');
j = await get('?nq=44244');
ok(j.n === 4 && j.f.udp[0] === 4 && j.f.udp[1] === 2 && j.f.p443[1] === 4 && j.f.p8443[1] === 0 && j.f.cf2[0] === 4, 'summary counts per feature');
const r = b64({ v: 1, r: [[44244, 'IR', 'VLESS', 'tcp', 'reality', 0, 1, 1], [44244, 'IR', 'VLESS', 'tcp', 'reality', 0, 1, 1], [44244, 'IR', 'VLESS', 'tcp', 'reality', 0, 0, 0]] });
await get('?d=' + r);
j = await get('?q=44244');
ok(j.k[0].n === 3 && j.k[0].rn === 3 && j.k[0].rok === 2 && j.k[0].t === j.h, 'kinds carry recent counts and the newest hour');
process.exit(fails ? 1 : 0);
