// node test/ai-test.mjs — the assistant's model chain with stand-ins (no network)
import assert from 'node:assert/strict'
import { onRequestPost } from '../functions/ai/server.js'
const kv = () => { const m = new Map(); return { get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v) } } }
const req = (body, ip = '1.2.3.4') => new Request('https://x/ai/server', { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': ip } })
let tried = []
// 1. Workers AI only: the first model fails, the second answers in chat-completions shape with a <think> block
let env = { CODES: kv(), AI: { run: async (m, o) => { tried.push(m); assert.equal(o.max_tokens, 2400); if (tried.length === 1) throw new Error('gone'); return { choices: [{ message: { content: '<think>hmm</think>Restart the service.' } }] } } } }
let r = await onRequestPost({ request: req({ text: 'xray does not start', lang: 'en' }), env })
let j = await r.json()
assert.equal(j.answer, 'Restart the service.'); assert.equal(tried[0], '@cf/openai/gpt-oss-120b'); assert.equal(j.by, 'qwen3.8-27b')
// 2. a Groq key: tried before Workers AI, its answer wins
const realFetch = globalThis.fetch; let calls = []
globalThis.fetch = async (u, o) => { calls.push(String(u)); return new Response(JSON.stringify({ choices: [{ message: { content: 'From Groq.' } }] }), { status: 200 }) }
tried = []; env = { CODES: kv(), GROQ_KEY: 'k', AI: { run: async m => { tried.push(m); return { response: 'cf' } } } }
j = await (await onRequestPost({ request: req({ text: 'why is my panel slow?', lang: 'fa' }), env })).json()
assert.equal(j.answer, 'From Groq.'); assert.equal(j.by, 'openai/gpt-oss-120b'); assert.equal(tried.length, 0); assert.match(calls[0], /groq/)
// 3. a Gemini key whose first model is gone (404): the next Gemini model answers
calls = []; globalThis.fetch = async (u) => { calls.push(String(u)); return /3\.8-flash/.test(u) ? new Response('{}', { status: 404 }) : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gemini ' }, { text: 'says hi.' }] } }] }), { status: 200 }) }
env = { CODES: kv(), GEMINI_KEY: 'g' }
j = await (await onRequestPost({ request: req({ text: 'hello there', lang: 'en' }), env })).json()
assert.equal(j.answer, 'Gemini says hi.'); assert.equal(j.by, 'gemini-3.6-flash')
globalThis.fetch = realFetch
// 4. the per-IP daily cap
env = { CODES: kv(), AI: { run: async () => ({ response: 'ok' }) } }
for (let i = 0; i < 30; i++) await onRequestPost({ request: req({ text: 'q' + i, lang: 'en' }, '9.9.9.9'), env })
r = await onRequestPost({ request: req({ text: 'one more', lang: 'en' }, '9.9.9.9'), env }); assert.equal(r.status, 429)
// 5. no AI and no key: off
r = await onRequestPost({ request: req({ text: 'x y', lang: 'en' }), env: { CODES: kv() } }); assert.equal(r.status, 503)
console.log('ai-test: all passed')
