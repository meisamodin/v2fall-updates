// Radar, second layer: datacenter (passive + passport), cover sites, provinces, anomaly, daily text.
// node cloudflare/test/radar-dc-test.mjs
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const radar = await import(pathToFileURL(path.join(dir, '../functions/radar.js')).href);
const dcf = await import(pathToFileURL(path.join(dir, '../functions/radar/dc.js')).href);
const sql = new DatabaseSync(':memory:');
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), first: async () => /^\s*select/i.test(q) ? (sql.prepare(q).get(...args) ?? null) : (sql.prepare(q).run(...args), null), all: async () => ({ results: sql.prepare(q).all(...args) }), run: async () => { sql.prepare(q).run(...args); return {}; } });
const kv = new Map();
const env = { STATS: { prepare: q => stmt(q), batch: async l => { for (const s of l) await s.run(); } }, CODES: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, list: async () => ({ keys: [], list_complete: true }), delete: async k => kv.delete(k) } };
const store = new Map(); globalThis.caches = { default: { match: async r => store.get(r.url)?.clone(), put: async (r, v) => { store.set(r.url, v); } } };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const get = async (q, ip = '5.5.5.5') => (await radar.onRequestGet({ request: new Request('https://dl.v2fall.com/radar' + q, { headers: { 'CF-Connecting-IP': ip } }), env, waitUntil: () => {} })).json();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const L = await (await dcf.onRequestGet()).json();
ok(L.p.length > 20 && L.r.split(';').length > 10000 && L.t[1], 'provider list served with ranges and probe hosts');
// connection reports: Hetzner (1) works, OVH (2) fails; a CDN one with a provider is ignored for the datacenter table
const row = (ok, dc, pv, x = 0) => [44244, 'IR', 'VLESS', 'tcp', 'reality', 0, ok, ok ? 1 : 9, 0, x, 0, 0, dc, pv];
await get('?d=' + b64({ v: 1, r: [row(1, 1, 12), row(1, 1, 12), row(1, 1, 18), row(0, 2, 12), row(0, 2, 12), row(0, 2, 12), row(1, 3, 12, 16)] }));
ok((await get('?d=' + b64({ v: 1, r: [row(1, 99, 0)] }))).n === 0, 'bad provider number refused');
// passport: probe bits in the order of the provider ids that have a probe host
const ids = Object.keys(L.t).map(Number).sort((a, b) => a - b), bit = id => 1 << ids.indexOf(id);
for (let i = 0; i < 3; i++) await get('?ap=' + b64({ v: 1, a: 44244, dct: bit(1) | bit(2), dc: bit(1), sn: 7, st: 7, ss: 5 }), '7.7.7.' + i);
let j = await get('?dc=44244');
const op = j.ops[0], h = op.rows.find(x => x.i === 1), o = op.rows.find(x => x.i === 2);
ok(h && h.u[0] === 3 && h.t[0] === 3 && h.t[1] === 3 && o && o.u[1] === 0 && o.t[1] === 0 && h.lo > o.lo, 'datacenter: Hetzner above OVH, from use and checks');
ok(!op.rows.find(x => x.i === 3), 'a CDN config does not count for its provider');
j = await get('?sni=44244');
const s2 = j.rows.find(x => x.i === 2);
ok(j.rows.length === 3 && s2 && s2.tcp === 3 && s2.ok === 0 && s2.cut === 1 && j.rows[0].ok === 3, 'cover sites: TCP fine + TLS cut = filtered name');
j = await get('?pv=1');
const teh = j.rows.find(x => x.pv === 12);
ok(j.pv.length === 31 && teh && teh.n === 6 && teh.ok === 3, 'provinces counted');
j = await get('?q=44244');
ok('an' in j, 'q carries the anomaly field');
j = await get('?daily=1');
ok(j && 'text' in j, 'daily text endpoint');
process.exit(fails ? 1 : 0);
