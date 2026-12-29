// The group panel as a mini app (owner, 28 Dec): dl.v2fall.com/gpanel → POST /gp/groups · /gp/view · /gp/act with
// Telegram's signed initData. Only an admin of the group sees or changes it; the switches are exactly the /panel ones
// (ghelp.js ghApply), so the chat panel and this page always agree. Runs on the bot's server (the middleware forwards /gp).
import { ghGet, ghApply, panel } from '../../lib/ghelp.js'
import { isAdmin, grpList } from '../../lib/groupbot.js'

const J = (o, s = 200) => Response.json(o, { status: s })
const enc = new TextEncoder()
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data))) }
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
async function userOf(initData, token) {
  const p = new URLSearchParams(String(initData || '')), h = p.get('hash'); if (!h) return null; p.delete('hash')
  const dcs = [...p.entries()].sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => k + '=' + v).join('\n')
  if (hex(await hmac(await hmac('WebAppData', token), dcs)) !== h) return null
  if (Date.now() / 1000 - (+p.get('auth_date') || 0) > 86400) return null
  try { return JSON.parse(p.get('user') || 'null') } catch (e) { return null }
}
const RL = new Map()
const limited = (k, n, sec) => { const now = Date.now(), e = RL.get(k) || { t: now, n: 0 }; if (now - e.t > sec * 1000) { e.t = now; e.n = 0 } e.n++; RL.set(k, e); return e.n > n }
const plain = t => String(t || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const view = (s, page) => { const v = panel(s, 'w:', page || 'home'); return { text: plain(v.text), rows: v.rows.map(r => r.map(b => ({ t: b.text, d: String(b.callback_data || '').replace(/^w:/, ''), s: b.style || '' })).filter(b => b.d && !/^(close|help)$/.test(b.d))).filter(r => r.length) } }

export async function onRequestPost({ request, env, params }) {
  let j = {}; try { j = JSON.parse((await request.text()).slice(0, 6000)) } catch (e) { return J({ error: 'bad' }, 400) }
  if (!env.TELEGRAM_BOT_TOKEN) return J({ error: 'off' }, 503)
  const u = await userOf(j.initData, env.TELEGRAM_BOT_TOKEN); if (!u || !u.id) return J({ error: 'auth' }, 403)
  if (limited('gp:' + u.id, 120, 600)) return J({ error: 'too many' }, 429)
  if (params.action === 'groups') {
    // every group the bot is in (not only those where this admin once used a command): Telegram is asked who is admin
    let l = []; try { l = JSON.parse(await env.CODES.get('adg:' + u.id) || '[]') } catch (e) {}
    const C = new Map(l.map(([c, t]) => [String(c), t]))
    try { for (const g of await grpList(env)) if (!g.gone && /^-\d+$/.test(String(g.id)) && !C.has(String(g.id))) C.set(String(g.id), g.t || '') } catch (e) {}
    const all = [...C.entries()].slice(0, 120), out = []
    for (let i = 0; i < all.length; i += 12) {
      const part = await Promise.all(all.slice(i, i + 12).map(async ([c, t]) => (await isAdmin(env, +c, u.id).catch(() => false)) ? { id: +c, t: t || c } : null))
      out.push(...part.filter(Boolean))
    }
    if (out.length) { try { await env.CODES.put('adg:' + u.id, JSON.stringify(out.slice(0, 30).map(g => [g.id, g.t]))) } catch (e) {} }
    return J({ ok: true, groups: out })
  }
  const owner = String(u.id) === String(env.TELEGRAM_ADMIN_ID || '')
  // 28 Dec (owner: «یه بخش مخصوص خودم»): the owner's own section — the bot's health, the feed, silenced groups, every group
  if (params.action === 'me') return J({ ok: true, owner })
  if (params.action === 'own') {
    if (!owner) return J({ error: 'owner only' }, 403)
    const F = await import('../../lib/feed.js'), H = await import('../../lib/ghush.js'), op = String(j.op || '')
    const c = await F.cfgGet(env)
    if (op === 'feed:on' || op === 'feed:off') { c.on = op === 'feed:on'; await F.cfgSave(env, c) }
    if (op === 'orig:on' || op === 'orig:off') { c.orig = op === 'orig:on'; await F.cfgSave(env, c) }
    if (op === 'agencies:on' || op === 'agencies:off') { c.agencies = op === 'agencies:on'; if (!c.agencies) c.src = (c.src || []).filter(x => !String(x.name).startsWith('rss:')); await F.cfgSave(env, c) }
    if (op === 'feed:auto' || op === 'feed:review') { c.mode = op === 'feed:auto' ? 'auto' : 'review'; await F.cfgSave(env, c) }
    if (/^(hush|unhush):-?\d+$/.test(op)) { const [w, id] = op.split(':'); await H.hushDo(env, async (e, m, b) => { try { return await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${m}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json() } catch (x) { return {} } }, { op: w, arg: id }, '', '') }
    let llm = {}; try { llm = await import('../../lib/llm.js') } catch (e) {}
    const A = llm.AID || {}, tk = globalThis.__tick || {}, hl = await H.hushList(env.CODES)
    let gs = []; try { gs = (await grpList(env)).filter(g => !g.gone && /^-\d+$/.test(String(g.id))).map(g => ({ id: +g.id, t: g.t || String(g.id), n: g.n || 0, hushed: !!hl[String(g.id)] })).sort((a, b) => b.n - a.n).slice(0, 80) } catch (e) {}
    const keys = Object.keys(env).filter(k => /_KEY\d*$|_TOKEN$/.test(k) && env[k] && !/TELEGRAM|CLOUDFLARE|GH_FIX|CF_/.test(k))
    return J({ ok: true,
      health: { up: Math.round(process.uptime ? process.uptime() : 0), tickAt: tk.at || '', tickRun: tk.run !== false, hook: tk.hook || '', tgAt: globalThis.__tgAt ? new Date(globalThis.__tgAt).toISOString() : '', aiQ: A.q || 0, aiOk: A.ok || 0, bgQ: A.bq || 0, bgOk: A.bok || 0, by: A.by || {}, keys: keys.length, gemini: keys.filter(k => /^GEMINI/.test(k)).length, render: typeof globalThis.__svgPng === 'function' },
      feed: { on: !!c.on, mode: c.mode, to: c.to || '', src: (c.src || []).length, rate: c.rate || 0, orig: c.orig !== false, agencies: c.agencies !== false },
      slow: (globalThis.__slow || []).slice(0, 10), groups: gs })
  }
  const chat = +j.chat; if (!chat || !(owner || await isAdmin(env, chat, u.id).catch(() => false))) return J({ error: 'not admin' }, 403)
  if (params.action === 'view') return J({ ok: true, ...view(await ghGet(env, chat), j.page) })
  // 29 Dec (owner): the group's numbers — members, messages and joins/leaves per day (30 days), the busy hours and the most
  // active members (14 days), and what the guard did (30 days). Counts only; no message text leaves the server
  if (params.action === 'stats') {
    const d = env.STATS; if (!d || !d.prepare) return J({ error: 'off' }, 503)
    const tz = 12600, nowS = Math.floor(Date.now() / 1000), q = async (sql, ...b) => ((await d.prepare(sql).bind(...b).all().catch(() => ({ results: [] }))).results) || []
    const days = await q('SELECT CAST((at + ?) / 86400 AS INTEGER) AS dd, COUNT(*) AS n, COUNT(DISTINCT uid) AS p FROM gmsg WHERE chat = ? AND bot = 0 AND at > ? GROUP BY dd ORDER BY dd', tz, chat, nowS - 30 * 86400)
    const hours = await q('SELECT CAST(((at + ?) % 86400) / 3600 AS INTEGER) AS h, COUNT(*) AS n FROM gmsg WHERE chat = ? AND bot = 0 AND at > ? GROUP BY h', tz, chat, nowS - 14 * 86400)
    const top = await q('SELECT uid, MAX(n) AS n, COUNT(*) AS k FROM gmsg WHERE chat = ? AND bot = 0 AND at > ? GROUP BY uid ORDER BY k DESC LIMIT 10', chat, nowS - 14 * 86400)
    const jl = await q('SELECT day, j, l FROM gstat WHERE chat = ? ORDER BY day DESC LIMIT 30', chat)
    const mod = await q('SELECT act, COUNT(*) AS n FROM modlog WHERE chat = ? AND t > ? GROUP BY act ORDER BY n DESC LIMIT 12', chat, Date.now() - 30 * 864e5)
    let members = 0, title = ''; try { const r = await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getChatMemberCount?chat_id=${chat}`)).json(); members = r.ok ? r.result : 0 } catch (e) {}
    try { const r = await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getChat?chat_id=${chat}`)).json(); title = r.ok ? r.result.title || '' : '' } catch (e) {}
    return J({ ok: true, title, members, days: days.map(x => ({ d: new Date(x.dd * 864e5).toISOString().slice(0, 10), n: x.n, p: x.p })), hours: hours.map(x => [x.h, x.n]), top: top.map(x => ({ n: String(x.n || '').slice(0, 30), k: x.k })), jl: jl.reverse(), mod })
  }
  if (params.action === 'act') {
    const d = String(j.d || ''); if (!/^(t|l|w|wa|pg):[\w-]{1,20}$/.test(d)) return J({ error: 'bad' }, 400)
    const p = ['gh', ...d.split(':')]; let note = ''
    if (p[1] === 'pg') return J({ ok: true, ...view(await ghGet(env, chat), p[2]) })
    const r = await ghApply(env, chat, p, async t => { note = t || '' })
    const pageOf = (await import('../../lib/ghelp.js')).panelPage(p)
    return J({ ok: r === 'ok', note: r === 'stop' ? note : '', ...view(await ghGet(env, chat), pageOf) })
  }
  return J({ error: 'none' }, 404)
}
