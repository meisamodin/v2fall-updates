// The bot's health (round 31): every error is kept (D1 botlog), the person who wrote gets «try again» instead of
// silence, the owner hears about errors as they happen (at most one message per 10 minutes, with a count), and /health
// in private shows the owner the timers, the feed, today's errors and the size of things.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fa = n => Number(n).toLocaleString('fa-IR')
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
let LT = false
async function ldb(env) {
  const d = env.STATS
  if (!d || !d.prepare) return null
  if (!LT) { await d.prepare('CREATE TABLE IF NOT EXISTS botlog (t INTEGER, w TEXT, m TEXT)').run(); LT = true }
  return d
}
// an error somewhere in the bot: keep it, tell the owner (throttled), and tell the person a short «try again»
export async function oops(env, where, e, u) {
  const msg = String((e && (e.stack || e.message)) || e).slice(0, 600)
  try { const d = await ldb(env); if (d) await d.prepare('INSERT INTO botlog (t, w, m) VALUES (?, ?, ?)').bind(Date.now(), String(where).slice(0, 40), msg).run() } catch (x) {}
  try {
    const m = u && (u.message || (u.callback_query && u.callback_query.message))
    if (u && u.callback_query) await call(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id, text: '⚠️ یه مشکلی پیش آمد؛ چند ثانیه‌ی دیگر دوباره بزن.' })
    else if (m && m.chat && m.chat.type === 'private' && m.text) await call(env, 'sendMessage', { chat_id: m.chat.id, text: '⚠️ یه مشکلی پیش آمد و کارت انجام نشد؛ چند ثانیه‌ی دیگر دوباره بفرست.' })
  } catch (x) {}
  try {
    const admin = env.TELEGRAM_ADMIN_ID, k = new Request('https://mem.v2fall.internal/oops/' + Math.floor(Date.now() / 600e3))
    if (!admin || await caches.default.match(k)) return
    await caches.default.put(k, new Response('1', { headers: { 'Cache-Control': 'max-age=700' } }))
    const d = await ldb(env), n = d ? ((await d.prepare('SELECT COUNT(*) AS n FROM botlog WHERE t > ?').bind(Date.now() - 600e3).first()) || {}).n : 1
    await call(env, 'sendMessage', { chat_id: admin, parse_mode: 'HTML', text: `🚨 <b>خطا در ربات</b> (${fa(n || 1)} بار در ۱۰ دقیقه‌ی اخیر)\nکجا: ${esc(where)}\n<code>${esc(msg.slice(0, 500))}</code>\n\nجزئیات: /health` })
  } catch (x) {}
}
// the feed has been quiet too long while it is on: one warning every 3 hours
export async function feedQuiet(env, lastFound, cfg) {
  if (!cfg || !cfg.on || !cfg.src || !cfg.src.length || !lastFound) return
  if (Date.now() - lastFound < 90 * 60e3) return
  const t = new Date(Date.now() + 3.5 * 3600e3).getUTCHours(); if (t < 9 || t >= 24) return // not at night
  const k = new Request('https://mem.v2fall.internal/feedquiet/' + Math.floor(Date.now() / (3 * 3600e3)))
  if (await caches.default.match(k)) return
  await caches.default.put(k, new Response('1', { headers: { 'Cache-Control': 'max-age=11000' } }))
  await call(env, 'sendMessage', { chat_id: env.TELEGRAM_ADMIN_ID, text: `🔕 فید ${Math.round((Date.now() - lastFound) / 60e3).toLocaleString('fa-IR')} دقیقه است هیچ پست تازه‌ای پیدا نکرده. علتش را ببین: /feed check` })
}
// /health (the owner, in private)
export async function healthText(env) {
  const d = await ldb(env), now = Date.now(), lines = []
  const get = async q => { try { return d ? await d.prepare(q).first() : null } catch (e) { return null } }
  const feedRun = await get("SELECT v FROM feedkv WHERE k = 'cron:last'"), found = await get("SELECT v FROM feedkv WHERE k = 'feed:found'")
  const ago = v => v ? fa(Math.round((now - +v) / 60000)) + ' دقیقه پیش' : 'هیچ‌وقت'
  lines.push(`⏱ آخرین اجرای تایمر: ${ago(feedRun && feedRun.v)}`)
  lines.push(`📰 آخرین پست تازه‌ی فید: ${ago(found && found.v)}`)
  const e1 = await get(`SELECT COUNT(*) AS n FROM botlog WHERE t > ${now - 3600e3}`), e24 = await get(`SELECT COUNT(*) AS n FROM botlog WHERE t > ${now - 86400e3}`)
  lines.push(`🚨 خطا: ${fa((e1 && e1.n) || 0)} در یک ساعت · ${fa((e24 && e24.n) || 0)} در ۲۴ ساعت`)
  let last = []; try { last = d ? ((await d.prepare('SELECT t, w, m FROM botlog ORDER BY t DESC LIMIT 3').all()).results || []) : [] } catch (e) {}
  if (last.length) lines.push('آخرین‌ها:\n' + last.map(x => `• ${ago(x.t)} — ${esc(x.w)}: <code>${esc(String(x.m).split('\n')[0].slice(0, 120))}</code>`).join('\n'))
  const g = await get('SELECT COUNT(DISTINCT chat) AS c FROM gmsg'), gm = await get(`SELECT COUNT(*) AS n FROM gmsg WHERE at > ${Math.floor(now / 1000) - 86400}`)
  if (g) lines.push(`👥 گروه‌هایی که ربات در آن‌ها حرف دیده: ${fa(g.c)} · پیام‌های ۲۴ ساعت: ${fa((gm && gm.n) || 0)}`)
  let kvOk = '✅'; try { await env.CODES.put('health:probe', String(now), { expirationTtl: 120 }) } catch (e) { kvOk = '❌ (سقف نوشتن روزانه‌ی KV پر شده؛ ساعت ۳:۳۰ بامداد تهران باز می‌شود)' }
  let dbOk = '✅'; try { await d.prepare('SELECT 1').first() } catch (e) { dbOk = '❌' }
  lines.push(`💾 KV: ${kvOk} · D1: ${d ? dbOk : '—'}`)
  return '🩺 <b>سلامت ربات</b>\n\n' + lines.join('\n')
}
// old log rows go after a week (from the cron, once a day is enough)
export async function healthClean(env) {
  if (new Date().getUTCMinutes() !== 7 || new Date().getUTCHours() !== 0) return
  try { const d = await ldb(env); if (d) await d.prepare('DELETE FROM botlog WHERE t < ?').bind(Date.now() - 7 * 86400e3).run() } catch (e) {}
}

// ---- KV with a safety net: when KV's daily write allowance runs out (the error «KV put() limit exceeded for the day»),
// writes go to D1 (table kvx) and reads look there first until the allowance comes back (00:00 UTC = 03:30 Tehran);
// a few minutes after that the cron copies them back into KV. So the bot keeps working on a day it writes a lot.
let KT = false
// a lock that costs no KV write: the edge cache of this data centre holds it for `ttl` seconds (the ticker runs in one
// place, so this is enough to keep a job from running twice); KV's free plan allows only 1000 writes a day
export async function memLock(name, ttl) {
  const k = new Request('https://mem.v2fall.internal/lock/' + encodeURIComponent(name))
  try { if (await caches.default.match(k)) return false; await caches.default.put(k, new Response('1', { headers: { 'Cache-Control': 'max-age=' + Math.max(1, ttl) } })) } catch (e) {}
  return true
}
// big read-only queries over the radar tables give the same answer for a few minutes: kept in the edge cache, so
// D1's free 5 million rows a day are not read again for every request
const HEAVY = /\bFROM\s+(radar|radar_[a-z_]+|cdns|counts)\b/i, AGG = /\b(SUM|COUNT|AVG|GROUP BY)\b/i
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('') }
function cachedStmt(st, sql, args, ttl) {
  return new Proxy(st, { get(t, p) {
    if (p === 'bind') return (...a) => cachedStmt(t.bind(...a), sql, a, ttl)
    if (p === 'all' || p === 'first' || p === 'raw') return async (...x) => {
      let key = null; try { key = new Request('https://mem.v2fall.internal/d1/' + await sha(p + '|' + JSON.stringify(x) + '|' + sql + '|' + JSON.stringify(args))); const hit = await caches.default.match(key); if (hit) return await hit.json() } catch (e) {}
      const r = await t[p](...x)
      try { if (key) await caches.default.put(key, new Response(JSON.stringify(r === undefined ? null : r), { headers: { 'Cache-Control': 'max-age=' + ttl } })) } catch (e) {}
      return r
    }
    const v = t[p]; return typeof v === 'function' ? v.bind(t) : v
  } })
}
export function cachedDB(db, ttl = 150) {
  if (!db || !db.prepare || db.__cached) return db
  return new Proxy(db, { get(t, p) {
    if (p === '__cached') return true
    if (p === 'prepare') return sql => { const st = t.prepare(sql); return /^\s*SELECT/i.test(sql) && HEAVY.test(sql) && AGG.test(sql) ? cachedStmt(st, sql, [], ttl) : st }
    const v = t[p]; return typeof v === 'function' ? v.bind(t) : v
  } })
}
async function kdb(env) { const d = env.STATS; if (!d || !d.prepare) return null; if (!KT) { await d.prepare('CREATE TABLE IF NOT EXISTS kvx (k TEXT PRIMARY KEY, v TEXT, exp INTEGER)').run(); KT = true } return d }
const fullKey = () => new Request('https://mem.v2fall.internal/kvfull/' + new Date().toISOString().slice(0, 10))
async function isFull() { try { return !!(await caches.default.match(fullKey())) } catch (e) { return false } }
async function setFull() { try { const left = 86400 - Math.floor(Date.now() / 1000) % 86400; await caches.default.put(fullKey(), new Response('1', { headers: { 'Cache-Control': 'max-age=' + Math.max(60, left) } })) } catch (e) {} }
const asType = (v, o) => { const t = typeof o === 'string' ? o : o && o.type; if (v == null) return null; if (t === 'json') { try { return JSON.parse(v) } catch (e) { return null } } return v }
export function withKV(env) {
  const kv = env.CODES
  if (!kv || kv.__safe || !env.STATS) return env
  const safe = {
    __safe: true,
    async get(k, o) {
      if (await isFull()) { try { const d = await kdb(env), r = d && await d.prepare('SELECT v, exp FROM kvx WHERE k = ?').bind(k).first(); if (r && !(r.exp && r.exp < Date.now())) return asType(r.v, o) } catch (e) {} }
      return kv.get(k, o)
    },
    async put(k, v, o) {
      if (!(await isFull())) { try { return await kv.put(k, v, o) } catch (e) { if (!/limit/i.test(String(e && e.message))) throw e; await setFull() } }
      const d = await kdb(env); if (!d) throw new Error('KV full and no D1')
      await d.prepare('INSERT INTO kvx (k, v, exp) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v, exp = excluded.exp').bind(k, typeof v === 'string' ? v : String(v), o && o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0).run()
    },
    async delete(k) {
      try { const d = await kdb(env); if (d) await d.prepare('DELETE FROM kvx WHERE k = ?').bind(k).run() } catch (e) {}
      try { return await kv.delete(k) } catch (e) { if (!/limit/i.test(String(e && e.message))) throw e }
    },
    getWithMetadata: (...a) => kv.getWithMetadata(...a),
    async list(o) { // a listing is the same for a minute: the free plan allows 1000 listings a day
      let key = null; try { key = new Request('https://mem.v2fall.internal/kvlist/' + encodeURIComponent(JSON.stringify(o || {}))); const hit = await caches.default.match(key); if (hit) return await hit.json() } catch (e) {}
      const r = await kv.list(o); try { if (key) await caches.default.put(key, new Response(JSON.stringify(r), { headers: { 'Cache-Control': 'max-age=60' } })) } catch (e) {}
      return r
    },
  }
  return Object.assign({}, env, { CODES: safe, STATS: cachedDB(env.STATS) })
}
// after midnight UTC: what was written to D1 while KV was full goes back to KV
export async function kvBack(env) {
  const m = new Date(); if (m.getUTCHours() !== 0 || m.getUTCMinutes() < 5 || m.getUTCMinutes() > 50) return
  const d = await kdb(env).catch(() => null); if (!d) return
  const rows = (await d.prepare('SELECT k, v, exp FROM kvx LIMIT 200').all()).results || []
  for (const r of rows) {
    try {
      if (!(r.exp && r.exp < Date.now())) await env.CODES.put(r.k, r.v, r.exp ? { expirationTtl: Math.max(60, Math.floor((r.exp - Date.now()) / 1000)) } : undefined)
      await d.prepare('DELETE FROM kvx WHERE k = ?').bind(r.k).run()
    } catch (e) { break }
  }
}
