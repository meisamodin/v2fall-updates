// Global outages (lib/global.js): a new incident posts once, an old one stays quiet, a resolved one gets a follow-up.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const G = await import(pathToFileURL(path.join(dir, '../lib/global.js')).href);
const kv = new Map(); const env = { TELEGRAM_BOT_TOKEN: 'x', CODES: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
let open = [{ id: 'a1', name: 'Elevated errors on ChatGPT', impact: 'major', created_at: new Date().toISOString(), components: [{ name: 'Chat' }], shortlink: 'https://stspg.io/x' },
  { id: 'old', name: 'Old one', impact: 'minor', created_at: new Date(Date.now() - 9 * 3600e3).toISOString() }];
const sent = [];
globalThis.fetch = async (u, o) => {
  if (String(u).includes('api.telegram.org')) { sent.push(JSON.parse(o.body).text); return new Response('{}'); }
  if (String(u).includes('status.openai.com')) return Response.json({ incidents: open });
  if (String(u).includes('cloudflarestatus')) return Response.json({ incidents: [{ id: 'c', name: 'minor CF', impact: 'minor', created_at: new Date().toISOString() }] });
  return new Response('no', { status: 404 });
};
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
await G.globalCheck(env, 'SIG');
ok(sent.length === 1 && sent[0].includes('ChatGPT') && sent[0].includes('Elevated errors') && sent[0].endsWith('SIG'), 'new incident posted; old and minor Cloudflare quiet');
kv.delete('gl:chk'); sent.length = 0; await G.globalCheck(env, 'SIG');
ok(sent.length === 0, 'not posted twice');
open = []; kv.delete('gl:chk'); await G.globalCheck(env, 'SIG');
ok(sent.length === 1 && sent[0].includes('درست شد'), 'resolved follow-up only for the posted one');
process.exit(fails ? 1 : 0);
