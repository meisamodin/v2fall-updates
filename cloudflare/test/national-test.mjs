// National layer (lib/national.js): signals as % of usual, an outage posts once and a recovery follows.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const N = await import(pathToFileURL(path.join(dir, '../lib/national.js')).href);
const kv = new Map(); const env = { TELEGRAM_BOT_TOKEN: 'x', CODES: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => kv.delete(k) } };
let down = true; const sent = [];
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (u.includes('api.telegram.org')) { sent.push(JSON.parse(o.body).text); return new Response('{}'); }
  if (u.includes('/signals/raw/')) {
    const q = new URL(u), from = +q.searchParams.get('from'), until = +q.searchParams.get('until'), step = 3600, n = (until - from) / step;
    const vals = Array.from({ length: n }, (_, i) => (down && i >= n - 3 ? 500 : 1000));
    const isIR = u.includes('/country/IR');
    return Response.json({ data: [[{ datasource: 'ping-slash24', from, step, values: isIR ? vals : vals.map(() => 1000) }, { datasource: 'bgp', from, step, values: vals.map(() => 2000) }]] });
  }
  return new Response('x', { status: 404 });
};
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const s = await N.national(env);
ok(s.ir && s.ir.probe.length >= 40 && s.ir.probe.at(-1)[1] === 50 && s.ir.bgp.at(-1)[1] === 100, 'IR as % of usual');
ok(s.ops.length === 8, 'operators measured');
await N.nationalAlerts(env, 'SIG');
ok(sent.length === 1 && sent[0].includes('کل ایران') && sent[0].endsWith('SIG'), 'country outage posted');
kv.delete('nat:chk'); kv.delete('nat:sum'); sent.length = 0; await N.nationalAlerts(env, 'SIG');
ok(sent.length === 0, 'once');
down = false; kv.set('nat:ir', String(Date.now() - 2 * 3600e3)); kv.delete('nat:chk'); kv.delete('nat:sum'); await N.nationalAlerts(env, 'SIG');
ok(sent.length === 1 && sent[0].includes('برگشت'), 'recovery posted');
process.exit(fails ? 1 : 0);
