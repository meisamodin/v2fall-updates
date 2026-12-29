// The V2Fall bot on its own server (27 Dec): the same code as on Cloudflare (cloudflare/functions + lib), run by
// Node with small stand-ins for what Cloudflare gave it — D1 and KV in one SQLite file, the edge cache in memory,
// Workers AI through Cloudflare's REST API, and the 1-minute timer. No daily limits: only the server's own size.
// Everything else (the website, mini app, radar, Arvan Weather's APIs) stays on Cloudflare; a call the code makes to
// its own bot routes (/tg, /gtick…) on dl.v2fall.com is answered here instead of going back to Cloudflare.
//   node server.mjs        (env: BOT_ROOT = the cloudflare/ folder, BOT_DATA = the data folder, PORT)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { omHandle, omStats } from './om.mjs'
import { DatabaseSync } from 'node:sqlite'
import { createRequire } from 'node:module'
// pictures (league tables): resvg + the Vazirmatn font, installed once by setup.sh in /opt/v2fall-bot/render; the bot
// works without them (it then sends text)
try {
  const RD = process.env.RENDER_DIR || '/opt/v2fall-bot/render', req = createRequire(path.join(RD, 'x.js')), { Resvg } = req('@resvg/resvg-js')
  const fd = path.join(RD, 'node_modules/vazirmatn/fonts/ttf'), files = ['Regular', 'SemiBold', 'Bold', 'ExtraBold'].map(w => path.join(fd, `Vazirmatn-${w}.ttf`)).filter(f => fs.existsSync(f))
  globalThis.__render = { fonts: files.length }
  if (files.length) globalThis.__svgPng = svg => new Resvg(svg, { font: { fontFiles: files, loadSystemFonts: false, defaultFontFamily: 'Vazirmatn' } }).render().asPng()
} catch (e) { globalThis.__render = { off: String(e && e.message || e).slice(0, 120) }; console.log('render: off (' + String(e && e.message || e).slice(0, 80) + ')') }
// voice replies (28 Dec): raw speech (16-bit PCM) → an OGG/Opus voice note with ffmpeg, when ffmpeg is installed
try {
  const { spawnSync } = await import('node:child_process')
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0)
    globalThis.__toOgg = (pcm, rate = 24000) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '32k', '-f', 'ogg', 'pipe:1'], { input: pcm, maxBuffer: 64 << 20, timeout: 30000 }); return r.status === 0 && r.stdout && r.stdout.length ? r.stdout : null }
} catch (e) {}

const ROOT = process.env.BOT_ROOT || '/opt/v2fall-bot/app/cloudflare'
const DATA = process.env.BOT_DATA || '/var/lib/v2fall-bot'
const PORT = +(process.env.PORT || 8787)
const HOST = process.env.BIND || '127.0.0.1'
fs.mkdirSync(DATA, { recursive: true })
const log = (...a) => console.log(new Date().toISOString(), ...a)

// ---- SQLite: D1 and KV in one file ----
const db = new DatabaseSync(path.join(DATA, 'bot.sqlite'))
db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS _kv (k TEXT PRIMARY KEY, v BLOB, bin INTEGER DEFAULT 0, exp INTEGER, meta TEXT)")
const stCache = new Map()
const prep = sql => { let s = stCache.get(sql); if (!s) { s = db.prepare(sql); stCache.set(sql, s); if (stCache.size > 2000) stCache.delete(stCache.keys().next().value) } return s }
const conv = v => v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v instanceof ArrayBuffer ? Buffer.from(v) : ArrayBuffer.isView(v) ? Buffer.from(v.buffer, v.byteOffset, v.byteLength) : v
const plain = r => r ? Object.assign({}, r) : r
const isRead = sql => /^\s*(SELECT|WITH|PRAGMA|VALUES|EXPLAIN)\b/i.test(sql) || /\bRETURNING\b/i.test(sql)
class Stmt {
  constructor(sql, args = []) { this.sql = sql; this.args = args }
  bind(...a) { return new Stmt(this.sql, a) }
  async all() { const s = prep(this.sql); const rows = isRead(this.sql) ? s.all(...this.args.map(conv)) : (s.run(...this.args.map(conv)), []); return { results: rows.map(plain), success: true, meta: {} } }
  async first(col) { const s = prep(this.sql); if (!isRead(this.sql)) { s.run(...this.args.map(conv)); return null } const r = s.get(...this.args.map(conv)); return r ? (col ? r[col] : plain(r)) : null }
  async run() { const s = prep(this.sql); if (isRead(this.sql)) { const rows = s.all(...this.args.map(conv)); return { results: rows.map(plain), success: true, meta: { changes: 0 } } } const r = s.run(...this.args.map(conv)); return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } } }
  async raw() { const s = prep(this.sql); return s.all(...this.args.map(conv)).map(r => Object.values(r)) }
}
const D1 = {
  prepare: sql => new Stmt(sql),
  async batch(list) { db.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out } catch (e) { try { db.exec('ROLLBACK') } catch (x) {} throw e } },
  async exec(sql) { db.exec(sql); return { count: 1 } },
  async dump() { return new ArrayBuffer(0) }
}
const now = () => Date.now()
const KV = {
  async get(k, o) {
    const type = typeof o === 'string' ? o : o && o.type || 'text', r = prep('SELECT v, bin, exp FROM _kv WHERE k = ?').get(String(k))
    if (!r || (r.exp && r.exp < now())) return null
    if (type === 'json') { try { return JSON.parse(r.bin ? Buffer.from(r.v).toString() : r.v) } catch (e) { return null } }
    if (type === 'arrayBuffer') { const b = Buffer.from(r.bin ? r.v : String(r.v)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
    if (type === 'stream') return new Response(r.bin ? r.v : r.v).body
    return r.bin ? Buffer.from(r.v).toString() : r.v
  },
  async getWithMetadata(k, o) { const v = await KV.get(k, o), r = prep('SELECT meta FROM _kv WHERE k = ?').get(String(k)); return { value: v, metadata: r && r.meta ? JSON.parse(r.meta) : null } },
  async put(k, v, o = {}) {
    const exp = o.expirationTtl ? now() + o.expirationTtl * 1000 : o.expiration ? o.expiration * 1000 : null
    let bin = 0; if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) { v = conv(v); bin = 1 } else if (v && typeof v.getReader === 'function') { v = Buffer.from(await new Response(v).arrayBuffer()); bin = 1 } else v = String(v)
    prep('INSERT INTO _kv (k, v, bin, exp, meta) VALUES (?, ?, ?, ?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v, bin = excluded.bin, exp = excluded.exp, meta = excluded.meta').run(String(k), v, bin, exp, o.metadata ? JSON.stringify(o.metadata) : null)
  },
  async delete(k) { prep('DELETE FROM _kv WHERE k = ?').run(String(k)) },
  async list(o = {}) {
    const pre = o.prefix || '', lim = Math.min(1000, o.limit || 1000), after = o.cursor || ''
    const rows = prep('SELECT k, exp, meta FROM _kv WHERE k >= ? AND k > ? AND (exp IS NULL OR exp > ?) ORDER BY k LIMIT ?').all(pre, after, now(), lim + 1).filter(r => r.k.startsWith(pre))
    const more = rows.length > lim, ks = rows.slice(0, lim)
    return { keys: ks.map(r => ({ name: r.k, expiration: r.exp ? Math.floor(r.exp / 1000) : undefined, metadata: r.meta ? JSON.parse(r.meta) : undefined })), list_complete: !more, cursor: more ? ks[ks.length - 1].k : undefined }
  }
}
setInterval(() => { try { prep('DELETE FROM _kv WHERE exp IS NOT NULL AND exp < ?').run(now()) } catch (e) {} }, 3600e3)

// ---- the edge cache, in memory ----
const CACHE = new Map()
globalThis.caches = { default: {
  async match(req) { const k = typeof req === 'string' ? req : req.url, e = CACHE.get(k); if (!e) return undefined; if (e.exp < now()) { CACHE.delete(k); return undefined } return new Response(e.body, { status: e.status, headers: e.headers }) },
  async put(req, res) {
    const k = typeof req === 'string' ? req : req.url, cc = res.headers.get('Cache-Control') || '', m = /s-maxage=(\d+)/.exec(cc) || /max-age=(\d+)/.exec(cc)
    if (/no-store/.test(cc)) return
    const body = Buffer.from(await res.arrayBuffer()); CACHE.set(k, { body, status: res.status, headers: [...res.headers], exp: now() + (m ? +m[1] : 3600) * 1000 })
    if (CACHE.size > 5000) for (const [kk, e] of CACHE) { if (e.exp < now() || CACHE.size > 4000) CACHE.delete(kk); else break }
  },
  async delete(req) { return CACHE.delete(typeof req === 'string' ? req : req.url) }
} }

// ---- the environment ----
const envFile = path.join(DATA, 'env.json')
const ENV = Object.assign({}, fs.existsSync(envFile) ? JSON.parse(fs.readFileSync(envFile, 'utf8')) : {})
for (const [k, v] of Object.entries(process.env)) if (/^[A-Z][A-Z0-9_]+$/.test(k) && !(k in ENV) && /KEY|TOKEN|ADMIN|CHANNEL|CHAT|ACCOUNT|RATE|CAP/.test(k)) ENV[k] = v
ENV.STATS = D1; ENV.CODES = KV; ENV.CF_PAGES_BRANCH = 'main'
try { ENV.CF_PAGES_COMMIT_SHA = fs.readFileSync(path.join(ROOT, '..', '.commit'), 'utf8').trim() } catch (e) {}
ENV.BOT_HOST = 'self' // the code can tell it runs on its own server
// Workers AI through Cloudflare's REST API (the same free daily allowance as before)
if (ENV.CF_API_TOKEN && (ENV.CF_ACCOUNT_ID || ENV.CLOUDFLARE_ACCOUNT_ID)) ENV.AI = { async run(model, input) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ENV.CF_ACCOUNT_ID || ENV.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`, { method: 'POST', headers: { Authorization: 'Bearer ' + ENV.CF_API_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(input, (k, v) => v instanceof Uint8Array || v instanceof ArrayBuffer ? [...new Uint8Array(v)] : v) })
  const ct = r.headers.get('content-type') || ''
  if (!ct.includes('json')) { if (!r.ok) throw new Error('Workers AI ' + r.status); return new Uint8Array(await r.arrayBuffer()) }
  const j = await r.json(); if (!j.success) throw new Error('Workers AI: ' + JSON.stringify(j.errors || j).slice(0, 200)); return j.result
} }
// static files: from the site on Cloudflare
ENV.ASSETS = { fetch: req => fetch('https://dl.v2fall.com' + new URL(typeof req === 'string' ? req : req.url).pathname) }

// ---- routes: Pages Functions file names → paths ----
const FN = path.join(ROOT, 'functions'), routes = []
function walk(dir) { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js') && f !== '_middleware.js') {
  const rel = path.relative(FN, p).replace(/\\/g, '/').replace(/\.js$/, '').replace(/(^|\/)index$/, '')
  const parts = rel ? rel.split('/') : [], names = []
  const re = '^/' + parts.map(s => { let m = /^\[\[(\w+)\]\]$/.exec(s); if (m) { names.push([m[1], 1]); return '(.*)' } m = /^\[(\w+)\]$/.exec(s); if (m) { names.push([m[1], 0]); return '([^/]+)' } return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }).join('/') + '/?$'
  routes.push({ re: new RegExp(re), names, file: p, score: parts.filter(s => !s.startsWith('[')).length * 10 - (re.includes('(.*)') ? 5 : 0) })
} } }
walk(FN); routes.sort((a, b) => b.score - a.score)
const mods = new Map(), load = f => { let m = mods.get(f); if (!m) { m = import(pathToFileURL(f).href); mods.set(f, m) } return m }
const MW = fs.existsSync(path.join(FN, '_middleware.js')) ? path.join(FN, '_middleware.js') : null

const pending = new Set()
async function handle(request) {
  const u0 = new URL(request.url)
  if (u0.pathname === '/tg' && request.method === 'POST') globalThis.__tgAt = Date.now() // the watchdog: Telegram's messages still reach this server
  // Cloudflare's view of the caller (operator/ASN, country), passed on by the Pages middleware and signed with the bot
  // token — the radar's «?me=1» and its reports need it (28 Dec)
  { const x = request.headers.get('x-cf'), sig = request.headers.get('x-cf-sig')
    if (x && sig && sig === crypto.createHash('sha256').update('v2fall-cf:' + (ENV.TELEGRAM_BOT_TOKEN || '') + ':' + x).digest('hex').slice(0, 32)) {
      try { Object.defineProperty(request, 'cf', { value: JSON.parse(decodeURIComponent(x)), configurable: true }) } catch (e) {} } }
  if (u0.pathname === '/om' || u0.pathname === '/aw/om') return omHandle(request) // Open-Meteo shared cache for the app (om.mjs)
  if (u0.pathname === '/hz') { // health for the owner's workflow (bot-host «diag»): which AI services fail and why — no secrets
    if (request.headers.get('x-tick') !== tickKey) return new Response('no', { status: 403 })
    let llm = {}; try { llm = await import(pathToFileURL(path.join(ROOT, 'lib/llm.js')).href) } catch (e) {}
    const keys = Object.keys(ENV).filter(k => /KEY|TOKEN/.test(k)).map(k => k + (ENV[k] ? ':set' : ':empty'))
    return new Response(JSON.stringify({ up: Math.round(process.uptime()), mem: Math.round(process.memoryUsage().rss / 1e6) + 'MB', tick: globalThis.__tick || null, hushed: [...hushed()], aid: llm.AID || null, board: (() => { try { return llm.modelBoard().filter(x => /gemini|groq|gpt-oss|kimi|llama|github|gpt-4/i.test(x.m)).slice(0, 25).map(x => x.m + ' ok' + x.ok + ' bad' + x.bad) } catch (e) { return [] } })(), cool2: llm.COOL ? [...llm.COOL.keys()].slice(0, 30) : [], render: { ...(globalThis.__render || {}), fn: typeof globalThis.__svgPng === 'function', test: (() => { try { return globalThis.__svgPng ? globalThis.__svgPng('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><text x="2" y="15">جدول</text></svg>').length : 0 } catch (e) { return String(e && e.message || e).slice(0, 120) } })(), last: globalThis.__renderLast || null }, om: omStats(), lasterr: llm.LASTERR || {}, cool: llm.COOL ? [...llm.COOL.entries()].map(([k, v]) => [k, Math.round((v - Date.now()) / 1000)]) : [], keys }, null, 1), { headers: { 'content-type': 'application/json' } })
  }
  if (u0.pathname === '/om/stats') return new Response(JSON.stringify(omStats()), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } })
  const u = u0, r = routes.find(x => x.re.test(u.pathname))
  if (!r) return new Response('not found', { status: 404 })
  const mm = r.re.exec(u.pathname), params = {}; r.names.forEach(([n, all], i) => { params[n] = all ? (mm[i + 1] || '').split('/').filter(Boolean) : decodeURIComponent(mm[i + 1]) })
  const mod = await load(r.file), M = request.method[0] + request.method.slice(1).toLowerCase()
  const fn = mod['onRequest' + M] || mod.onRequest
  if (!fn) return new Response('method not allowed', { status: 405 })
  const ctx = { request, env: Object.assign({}, ENV), params, data: {}, functionPath: u.pathname, waitUntil: p => { const q = Promise.resolve(p).catch(e => log('waitUntil:', e && e.message)); pending.add(q); q.finally(() => pending.delete(q)) }, passThroughOnException() {} }
  if (MW) { const mw = await load(MW); if (mw.onRequest) { ctx.next = async () => fn(ctx); return mw.onRequest(ctx) } }
  return fn(ctx)
}

// a call the code makes to its own bot routes on Cloudflare comes here instead
const SELF_HOSTS = new Set(['dl.v2fall.com', 'multiap-files.pages.dev', 'dl.multiapvps.org', ...(process.env.SELF_HOSTS || '').split(',').filter(Boolean)])
const SELF_PATHS = /^\/(tg|gtick)(\/|$)/
let HUSH = { at: 0, set: new Set() }
const hushed = () => { if (Date.now() - HUSH.at > 15000) { HUSH.at = Date.now(); try { const r = prep('SELECT v FROM _kv WHERE k = ?').get('hush:chats'); const ids = r ? Object.keys(JSON.parse(String(r.v))) : []; HUSH.set = new Set(ids) } catch (e) {} } return HUSH.set }
// 28 Dec: Node's AbortSignal.timeout takes only whole numbers (Cloudflare took 14597.000000000002); a time budget worked
// out with a fraction crashed a whole answer (the bot said nothing to «انتگرال یعنی چی؟»). Every timeout is rounded here.
{ const T = AbortSignal.timeout.bind(AbortSignal); AbortSignal.timeout = ms => T(Math.max(1, Math.round(+ms || 1))) }
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const req = input instanceof Request ? input : null, url = new URL(req ? req.url : String(input))
  if (SELF_HOSTS.has(url.hostname) && SELF_PATHS.test(url.pathname)) return handle(new Request(req || url.href, req ? init : Object.assign({ duplex: 'half' }, init)))
  // the owner's silence switch (lib/ghush.js): nothing the bot sends — answers, scheduled posts, polls — reaches a silenced group
  if (url.hostname === 'api.telegram.org' && /\/(send\w+|copyMessages?|forwardMessages?)$/.test(url.pathname) && !req) {
    const b = init && init.body, chat = typeof b === 'string' ? (() => { try { return JSON.parse(b).chat_id } catch (e) { return null } })() : b && typeof b.get === 'function' ? b.get('chat_id') : url.searchParams.get('chat_id')
    if (chat != null && hushed().has(String(chat))) return new Response(JSON.stringify({ ok: true, result: { message_id: 0, chat: { id: chat } }, hushed: true }), { headers: { 'content-type': 'application/json' } })
  }
  // 29 Dec (owner: «همه جای بات رو ایموجی پرمیوم بزن»): every message, caption and button the bot sends gets the premium
  // version of each emoji that has one in the bot's map (tg:emoji) — HTML text gets <tg-emoji>, plain text custom_emoji
  // entities, a button's first emoji becomes its icon. If Telegram refuses (no right to premium emoji), sent as it was.
  if (url.hostname === 'api.telegram.org' && !req && /\/(sendMessage|editMessageText|sendPhoto|sendVideo|sendAnimation|sendDocument|sendAudio|sendVoice|editMessageCaption|editMessageReplyMarkup|sendPoll|sendMediaGroup|answerInlineQuery)$/.test(url.pathname) && init && typeof init.body === 'string' && init.body[0] === '{') {
    try {
      const { premiumBody } = await import(pathToFileURL(path.join(ROOT, 'lib/gemoji.js')).href)
      const nb = await premiumBody(ENV, url.pathname.split('/').pop(), init.body)
      if (nb && nb !== init.body) {
        const r = await realFetch(input, Object.assign({}, init, { body: nb })), t = await r.clone().text()
        if (r.status === 400 && /emoji|entit|can't parse|button/i.test(t)) return realFetch(input, init)
        return r
      }
    } catch (e) {}
  }
  return realFetch(input, init)
}
Object.defineProperty(Request.prototype, 'cf', { get() { return {} }, configurable: true })

// ---- HTTP ----
http.createServer(async (req, res) => {
  try {
    const chunks = []; for await (const c of req) chunks.push(c)
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost'
    const r = new Request('https://' + host + req.url, { method: req.method, headers: Object.entries(req.headers).filter(([k]) => !/^(connection|transfer-encoding|keep-alive|upgrade)$/i.test(k)).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v]), body: /GET|HEAD/.test(req.method) ? undefined : Buffer.concat(chunks), duplex: 'half' })
    const t0 = Date.now(), out = await handle(r)
    // 28 Dec: slow answers (over 2 s) are remembered for the owner's section of the web panel
    { const ms = Date.now() - t0; if (ms > 2000 && /^\/(tg|gp\/)/.test(req.url)) { const L = globalThis.__slow = globalThis.__slow || []; let w = ''; try { const u = JSON.parse(Buffer.concat(chunks).toString()); const m = u.message || u.edited_message || {}; w = u.callback_query ? 'دکمه ' + String(u.callback_query.data || '').split(':').slice(0, 2).join(':') : u.inline_query ? 'اینلاین' : String(m.text || m.caption || (m.photo ? '[عکس]' : m.voice ? '[ویس]' : '')).split(/\s+/)[0].slice(0, 14) } catch (e) {}
      L.unshift({ at: new Date().toISOString(), ms, p: req.url.slice(0, 20), w }); L.length = Math.min(L.length, 20) } }
    const body = out.body ? Buffer.from(await out.arrayBuffer()) : null
    res.writeHead(out.status, Object.fromEntries([...out.headers].filter(([k]) => !/^content-(length|encoding)$/i.test(k))))
    res.end(body)
  } catch (e) { log('error', req.url, e && e.stack || e); if (!res.headersSent) res.writeHead(500); res.end('error') }
}).listen(PORT, HOST, () => log(`v2fall bot on ${HOST}:${PORT} — ${routes.length} routes`))

// ---- the timer: what GitHub Actions' bot-cron did every 5 minutes, now every minute from here ----
const tickKey = crypto.createHash('sha256').update('v2fall-gtick:' + (ENV.TELEGRAM_BOT_TOKEN || '')).digest('hex').slice(0, 32)
// 28 Dec: the whole database every night (04:15 Tehran) — a compact copy (VACUUM INTO), gzipped, to the owner in
// Telegram when under 48 MB, and the last 3 kept on the server; a broken disk or a bad deploy loses at most a day
async function fullBackup() {
  try {
    const zlib = await import('node:zlib'), dir = path.join(DATA, 'backups'); fs.mkdirSync(dir, { recursive: true })
    const day = new Date(Date.now() + 3.5 * 36e5).toISOString().slice(0, 10), tmp = path.join(dir, 'tmp.sqlite'), out = path.join(dir, `bot-${day}.sqlite.gz`)
    if (fs.existsSync(out)) return
    try { fs.unlinkSync(tmp) } catch (e) {}
    db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`)
    fs.writeFileSync(out, zlib.gzipSync(fs.readFileSync(tmp), { level: 9 })); fs.unlinkSync(tmp)
    for (const f of fs.readdirSync(dir).filter(f => /^bot-.*\.sqlite\.gz$/.test(f)).sort().slice(0, -3)) fs.unlinkSync(path.join(dir, f))
    const size = fs.statSync(out).size, T = ENV.TELEGRAM_BOT_TOKEN, A = ENV.TELEGRAM_ADMIN_ID
    if (T && A && size < 48e6) { const fd = new FormData(); fd.append('chat_id', String(A)); fd.append('disable_notification', 'true')
      fd.append('caption', `🗄 پشتیبان کامل دیتابیس ربات — ${day} (${(size / 1e6).toFixed(1)} MB)\nسه نسخه‌ی آخر روی خود سرور هم نگه داشته می‌شود.`)
      fd.append('document', new Blob([fs.readFileSync(out)]), path.basename(out)); await fetch(`https://api.telegram.org/bot${T}/sendDocument`, { method: 'POST', body: fd }) }
    log('backup', path.basename(out), size)
  } catch (e) { log('backup failed', e && e.message) }
}
if (!process.env.NO_TICK) setInterval(() => { const t = new Date(Date.now() + 3.5 * 36e5); if (t.getUTCHours() === 4 && t.getUTCMinutes() >= 15 && t.getUTCMinutes() < 25) fullBackup() }, 5 * 60e3)
if (!process.env.NO_TICK) setInterval(() => { handle(new Request('https://dl.v2fall.com/gtick', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tick': tickKey }, body: '{"cron":1}' })).catch(e => log('tick', e && e.message)) }, 60e3)
// 29 Dec: the live scores also half-way between the minutes — every 30 seconds in all
if (!process.env.NO_TICK) setTimeout(() => setInterval(() => { handle(new Request('https://dl.v2fall.com/gtick', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tick': tickKey }, body: '{"cron":"live"}' })).catch(e => log('tick', e && e.message)) }, 60e3), 30e3)
// ---- the watchdog (28 Dec, after 1.5 hours with no timers and every message answered by Cloudflare's old copy): the owner
// hears in private when the timers stop, Telegram's messages stop reaching this server, or most people's AI asks fail.
// One note per kind per 2 hours, and one when it is fine again.
const WATCH = { up: Date.now(), sent: {}, bad: {} }; globalThis.__tgAt = globalThis.__tgAt || Date.now()
async function ownerNote(text) { const T = ENV.TELEGRAM_BOT_TOKEN, A = ENV.TELEGRAM_ADMIN_ID; if (!T || !A) return
  try { await realFetch(`https://api.telegram.org/bot${T}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: A, text }), signal: AbortSignal.timeout(10000) }) } catch (e) {} }
async function watchdog() {
  if (Date.now() - WATCH.up < 15 * 60e3) return // just started
  const h = new Date(Date.now() + 3.5 * 36e5).getUTCHours(), day = h >= 8
  const tk = globalThis.__tick, tickAt = tk && tk.at ? Date.parse(tk.at) : 0
  let llm = {}; try { llm = await import(pathToFileURL(path.join(ROOT, 'lib/llm.js')).href) } catch (e) {}
  const A = llm.AID || {}
  const checks = {
    tick: [!tickAt || Date.now() - tickAt > 10 * 60e3 || (tk && tk.run === false), '⏱ کارهای زمان‌دار ربات (فید، گل‌ها، هوا) بیش از ۱۰ دقیقه است اجرا نشده‌اند' + (tk && tk.run === false ? ' — سرور فکر می‌کند جای دیگری اجرا می‌شوند (وب‌هوک: ' + tk.hook + ')' : '')],
    tg: [day && Date.now() - globalThis.__tgAt > 40 * 60e3, '📭 ۴۰ دقیقه است هیچ پیامی از تلگرام به سرور ربات نرسیده — احتمالاً وب‌هوک جای دیگری است یا کلادفلر پیام‌ها را نمی‌فرستد'],
    ai: [(A.q || 0) >= 6 && (A.ok || 0) / A.q < 0.4, `🤖 هوش مصنوعی امروز فقط به ${A.ok || 0} از ${A.q || 0} سؤال مردم جواب داده — بیشتر سرویس‌ها محدود یا بی‌اعتبارند`]
  }
  for (const [k, [bad, msg]] of Object.entries(checks)) {
    if (bad && Date.now() - (WATCH.sent[k] || 0) > 2 * 3600e3) { WATCH.sent[k] = Date.now(); WATCH.bad[k] = 1; await ownerNote('⚠️ هشدار ربات\n\n' + msg); log('watchdog', k) }
    else if (!bad && WATCH.bad[k]) { WATCH.bad[k] = 0; await ownerNote('✅ ربات: ' + { tick: 'کارهای زمان‌دار دوباره اجرا می‌شوند', tg: 'پیام‌های تلگرام دوباره به سرور می‌رسند', ai: 'هوش مصنوعی دوباره جواب می‌دهد' }[k]) }
  }
}
if (!process.env.NO_TICK) setInterval(() => { watchdog().catch(() => {}) }, 5 * 60e3)
process.on('unhandledRejection', e => log('unhandled', e && e.message))
