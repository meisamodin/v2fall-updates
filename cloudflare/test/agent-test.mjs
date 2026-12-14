// node test/agent-test.mjs — V2Fall AI's plan endpoint with stand-in models (no network)
import assert from 'node:assert/strict'
import { onRequestPost, parsePlan } from '../functions/ai/agent.js'
const kv = () => { const m = new Map(); return { get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v) } } }
const req = (body, ip = '1.2.3.4') => new Request('https://x/ai/agent', { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': ip } })
const tools = [{ n: 'connect', d: 'connect', a: '{server:"best"|name}' }, { n: 'set_option', d: 'set', a: '{key,value}' }]
// 1. a wrapped JSON plan; an unknown tool is dropped
let seen
let env = { CODES: kv(), AI: { run: async (m, o) => { seen = o.messages; return { response: '```json\n{"say":"باشه","actions":[{"tool":"connect","args":{"server":"best"}},{"tool":"rm_rf","args":{}},{"tool":"set_option","args":{"key":"fragment","value":true}}]}\n```' } } } }
let j = await (await onRequestPost({ request: req({ text: 'وصلم کن و فرگمنت روشن', lang: 'fa', tools, state: 'conn=idle' }), env })).json()
assert.equal(j.say, 'باشه'); assert.deepEqual(j.actions.map(a => a.tool), ['connect', 'set_option']); assert.equal(j.actions[1].args.value, true)
assert.match(seen[0].content, /TOOLS:\n- connect/); assert.match(seen[0].content, /STATE:\nconn=idle/); assert.match(seen[0].content, /Persian/)
// 2. plain text answer: becomes "say" with no actions
assert.deepEqual(parsePlan('I cannot do that', ['connect']), { say: 'I cannot do that', actions: [] })
// 3. ask + panel kind
env = { CODES: kv(), AI: { run: async (m, o) => { seen = o.messages; return { response: '{"say":"","actions":[],"ask":"How many days?"}' } } } }
j = await (await onRequestPost({ request: req({ text: 'make users', lang: 'en', kind: 'panel', tools }), env })).json()
assert.equal(j.ask, 'How many days?'); assert.match(seen[0].content, /server panel/)
// 4. cap
env = { CODES: kv(), AI: { run: async () => ({ response: '{}' }) } }
for (let i = 0; i < 80; i++) await onRequestPost({ request: req({ text: 'q', tools }, '7.7.7.7'), env })
assert.equal((await onRequestPost({ request: req({ text: 'q', tools }, '7.7.7.7'), env })).status, 429)
console.log('agent-test: all passed')
import { parsePlan as pp2 } from '../functions/ai/agent.js'
{ const a = pp2('{"search":"رضا ساقی پابجی"}', []); if (a.search !== 'رضا ساقی پابجی' || a.actions.length) throw new Error('search not kept')
  const b = pp2('{"say":"hi","search":"x"}', []); if (b.search) throw new Error('search kept with an answer')
  console.log('search ok') }
