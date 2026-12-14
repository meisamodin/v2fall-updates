// node test/join-test.mjs — forced join: non-members get the join message, members get the menu
import assert from 'node:assert/strict'
import { onRequestPost } from '../functions/tg.js'
const kv = () => { const m = new Map(); return { get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v) }, delete: async k => m.delete(k), getWithMetadata: async k => ({ value: m.get(k) ?? null, metadata: null }), list: async () => ({ keys: [] }) } }
const TOKEN = 'x:y'
let sent = [], member = 'left'
globalThis.fetch = async (u, o) => { const m = String(u).split('/').pop(); const b = o && o.body ? JSON.parse(o.body) : {}; sent.push([m, b]); if (m === 'getChatMember') return new Response(JSON.stringify({ ok: true, result: { status: member } })); return new Response(JSON.stringify({ ok: true, result: {} })) }
const env = { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_ADMIN_ID: '1', CODES: kv() }
const src = (await import('node:fs')).readFileSync(new URL('../functions/tg.js', import.meta.url), 'utf8')
const s2 = src.match(/async function secretOf\(token\) \{([\s\S]*?)\n\}/)
const enc = new TextEncoder(); const secretOf = async token => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('v2fall-tg:' + token))); return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('') }
const H = await secretOf(TOKEN)
const call = async (upd, hdr) => onRequestPost({ request: new Request('https://x/tg', { method: 'POST', body: JSON.stringify(upd), headers: { 'X-Telegram-Bot-Api-Secret-Token': hdr } }), env })
const msg = { message: { message_id: 1, text: '/start', chat: { id: 42, type: 'private' }, from: { id: 42 } } }
await call(msg, H)
assert.ok(sent.some(([m, b]) => m === 'sendMessage' && /عضو کانال تلگرام/.test(b.text)), 'join message for a non-member')
sent = []; member = 'member'
await call({ callback_query: { id: 'c', data: 'jchk', from: { id: 42 }, message: { chat: { id: 42, type: 'private' } } } }, H)
assert.ok(sent.some(([m, b]) => m === 'sendMessage' && !/عضو کانال تلگرام/.test(b.text || '')), 'menu after joining')
sent = []; await call(msg, H)
assert.ok(!sent.some(([m]) => m === 'getChatMember'), 'membership cached')
console.log('join-test: all passed')
