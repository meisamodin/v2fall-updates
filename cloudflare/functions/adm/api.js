// /adm/api — the owner's web panel for the bot. Login: the owner sends /web to the bot and gets a one-time link
// (adm:t:<token>, 10 minutes). The link starts a session cookie (adm:s:<sid>, 7 days, HttpOnly, path /adm).
// Every action is owner only, except for helpers (support people the owner adds in «مدیرها»): they see the dashboard,
// the reports (and answer them) and the errors. Secret values are never returned.
import { healthText } from '../../lib/health.js'
import { cfgGet, cfgSave, feedCmd } from '../../lib/feed.js'
import { gset, gsetSave } from '../../lib/groupbot.js'
import { secretOf } from '../tg.js'
import { currentAlert } from '../alert.js'

const J = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, h) })
const tehDay = () => Math.floor((Date.now() + 12600000) / 864e5)
const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('')
const cookieOf = (req, k) => ((req.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith(k + '=')) || '').slice(k.length + 1)
async function tg(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return { ok: false } }
}
async function session(env, req) { const sid = cookieOf(req, 'adm'); if (!/^[0-9a-f]{48}$/.test(sid)) return null; const v = await env.CODES.get('adm:s:' + sid); return v ? JSON.parse(v) : null }
const q = async (env, sql, ...b) => { try { return (await env.STATS.prepare(sql).bind(...b).all()).results || [] } catch (e) { return [] } }
const q1 = async (env, sql, ...b) => { try { return await env.STATS.prepare(sql).bind(...b).first() } catch (e) { return null } }

export async function onRequestPost({ request, env, waitUntil }) {
  const admin = String(env.TELEGRAM_ADMIN_ID || '')
  if (!admin || !env.CODES) return J({ error: 'not set up' }, 503)
  let b = {}; try { b = await request.json() } catch (e) {}
  const a = String(b.a || '')
  if (a === 'login') {
    const t = String(b.t || ''); if (!/^[0-9a-f]{32}$/.test(t)) return J({ error: 'bad link' }, 400)
    const k = 'adm:t:' + t, ok = await env.CODES.get(k); if (!ok) return J({ error: 'expired' }, 403)
    let who = { uid: admin, role: 'owner' }; try { const o = JSON.parse(ok); if (o && o.uid) who = { uid: String(o.uid), role: o.role === 'help' ? 'help' : 'owner' } } catch (e) {}
    await env.CODES.delete(k); const sid = rnd(24)
    await env.CODES.put('adm:s:' + sid, JSON.stringify({ uid: who.uid, role: who.role, at: Date.now(), ua: (request.headers.get('user-agent') || '').slice(0, 120) }), { expirationTtl: 7 * 86400 })
    return J({ ok: true }, 200, { 'set-cookie': `adm=${sid}; Path=/adm; Max-Age=${7 * 86400}; HttpOnly; Secure; SameSite=Strict` })
  }
  const s = await session(env, request); if (!s) return J({ error: 'login' }, 401)
  // a helper: only these; and a helper removed by the owner is out at once
  const HELP_OK = ['logout', 'me', 'overview', 'logs', 'reports', 'reportReply']
  if (s.role === 'help') {
    let hl = []; try { hl = JSON.parse(await env.CODES.get('adm:help') || '[]') } catch (e) {}
    if (!hl.some(h => String(h.id) === String(s.uid))) return J({ error: 'login' }, 401)
    if (!HELP_OK.includes(a)) return J({ error: 'not allowed' }, 403)
  }
  if (a === 'me') return J({ role: s.role || 'owner' })
  if (a === 'helpers') { let hl = []; try { hl = JSON.parse(await env.CODES.get('adm:help') || '[]') } catch (e) {} return J({ helpers: hl }) }
  if (a === 'helperSet') {
    let hl = []; try { hl = JSON.parse(await env.CODES.get('adm:help') || '[]') } catch (e) {}
    const id = String(b.id || '').trim()
    if (!/^\d{4,15}$/.test(id) || id === admin) return J({ error: 'bad id' }, 400)
    if (b.del) hl = hl.filter(h => String(h.id) !== id)
    else if (!hl.some(h => String(h.id) === id)) { if (hl.length >= 10) return J({ error: 'max 10' }, 400); const r = await tg(env, 'getChat', { chat_id: id }); hl.push({ id, name: r.ok ? ((r.result.first_name || '') + (r.result.username ? ' @' + r.result.username : '')).trim() : '', at: Date.now() }) }
    await env.CODES.put('adm:help', JSON.stringify(hl)); return J({ ok: true, helpers: hl })
  }
  if (a === 'reportReply') { // the same as answering «🐞 R-…» in Telegram: shown in that user's app
    const id = String(b.id || '').toUpperCase(), text = String(b.text || '').trim().slice(0, 2000)
    if (!/^[A-Z0-9]{6}$/.test(id) || !text) return J({ error: 'bad' }, 400)
    if (!(await env.CODES.get('r:' + id))) return J({ error: 'not found' }, 404)
    let r = []; try { r = JSON.parse(await env.CODES.get('ra:' + id) || '[]') } catch (e) {}
    r.push({ t: Date.now(), text, by: s.role === 'help' ? 'help:' + s.uid : 'owner' }); await env.CODES.put('ra:' + id, JSON.stringify(r.slice(-10)), { expirationTtl: 30 * 86400 })
    if (s.role === 'help') waitUntil(tg(env, 'sendMessage', { chat_id: admin, text: '💬 جواب گزارش R-' + id + ' از پشتیبان ' + s.uid + ':\n' + text.slice(0, 1000) }))
    return J({ ok: true, answers: r })
  }
  if (a === 'logout') { await env.CODES.delete('adm:s:' + cookieOf(request, 'adm')); return J({ ok: true }, 200, { 'set-cookie': 'adm=; Path=/adm; Max-Age=0; HttpOnly; Secure; SameSite=Strict' }) }

  if (a === 'overview') {
    const d = tehDay()
    const [tot, today, wk, mo, nw, st, inst, cr, lg] = await Promise.all([
      q1(env, 'SELECT COUNT(*) n FROM bot_users'), q1(env, 'SELECT COUNT(*) n FROM bot_users WHERE last >= ?', d), q1(env, 'SELECT COUNT(*) n FROM bot_users WHERE last >= ?', d - 6), q1(env, 'SELECT COUNT(*) n FROM bot_users WHERE last >= ?', d - 29),
      q(env, 'SELECT first d, COUNT(*) n FROM bot_users WHERE first >= ? GROUP BY first ORDER BY first', d - 29),
      q(env, 'SELECT d, SUM(n) n FROM bot_stats WHERE d >= ? GROUP BY d ORDER BY d', d - 29),
      q(env, 'SELECT day, kind, SUM(n) n FROM counts WHERE day >= ? GROUP BY day, kind ORDER BY day', new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)),
      q(env, 'SELECT v, p, m, n, last FROM crash ORDER BY last DESC LIMIT 8'),
      q(env, 'SELECT t, w, m FROM botlog ORDER BY t DESC LIMIT 12')])
    const top = await q(env, 'SELECT k, SUM(n) n FROM bot_stats WHERE d >= ? GROUP BY k ORDER BY n DESC LIMIT 15', d - 6)
    let health = ''; if (s.role !== 'help') try { health = await healthText(env) } catch (e) { health = 'health: ' + e.message }
    let inv = 0, invBy = 0; try { const l = await env.CODES.list({ prefix: 'ref:n:', limit: 1000 }); invBy = l.keys.length; for (const k of l.keys.slice(0, 300)) inv += +(await env.CODES.get(k.name)) || 0 } catch (e) {}
    return J({ invites: { n: inv, by: invBy }, day: d, users: { total: tot && tot.n || 0, today: today && today.n || 0, week: wk && wk.n || 0, month: mo && mo.n || 0 }, newUsers: nw, actions: st, top, installs: inst, crashes: cr, logs: lg, health })
  }
  if (a === 'logs') return J({ logs: await q(env, 'SELECT t, w, m FROM botlog ORDER BY t DESC LIMIT 200') })

  if (a === 'feed') {
    const c = await cfgGet(env); let last = 0; try { last = +(await env.STATS.prepare('SELECT v FROM feedkv WHERE k = ?').bind('cron:last').first('v')) || 0 } catch (e) {}
    return J({ cfg: c, lastRun: last })
  }
  if (a === 'feedSet') {
    const c = await cfgGet(env), p = b.p || {}
    if ('on' in p) c.on = !!p.on; if ('mode' in p) c.mode = p.mode === 'auto' ? 'auto' : 'review'; if ('rate' in p) c.rate = Math.max(1, Math.min(30, +p.rate || 6))
    for (const k of ['digest', 'top', 'week', 'marks']) if (k in p) c[k] = !!p[k]
    if ('gap' in p) c.gap = Math.max(0, Math.min(120, +p.gap || 0)); if ('quiet' in p) c.quiet = /^\d{1,2}-\d{1,2}$/.test(p.quiet) ? p.quiet : ''
    if ('sign' in p) c.sign = String(p.sign).slice(0, 300)
    if ('del' in p) c.src = c.src.filter(x => x.name.toLowerCase() !== String(p.del).toLowerCase())
    await cfgSave(env, c); return J({ ok: true, cfg: c })
  }
  if (a === 'feedCmd') { // add sources / check / to: the bot answers in the owner's Telegram chat
    const cmd = String(b.cmd || '').trim(); if (!/^(add|check|to|digest now|week now)\b/.test(cmd)) return J({ error: 'not allowed' }, 400)
    waitUntil(feedCmd(env, admin, cmd)); return J({ ok: true, note: 'sent' })
  }

  if (a === 'reports') {
    const l = await env.CODES.list({ prefix: 'r:', limit: 60 }), out = []
    for (const k of l.keys.slice(0, 40)) { try { const r = JSON.parse(await env.CODES.get(k.name) || 'null'); if (r) out.push({ id: k.name.slice(2), t: r.t || r.at || 0, v: r.v || r.ver || '', p: r.p || r.platform || '', dev: String(r.dev || r.device || '').slice(0, 60), msg: String(r.msg || r.text || r.note || '').slice(0, 400), log: String(r.log || '').slice(-1500) }) } catch (e) {} }
    await Promise.all(out.map(async r => { try { r.ans = JSON.parse(await env.CODES.get('ra:' + r.id) || '[]') } catch (e) { r.ans = [] } }))
    out.sort((x, y) => (y.t || 0) - (x.t || 0)); return J({ reports: out })
  }

  if (a === 'groups') {
    const l = await env.CODES.list({ prefix: 'gset:', limit: 200 }), ids = l.keys.map(k => k.name.slice(5)).filter(x => /^-?\d+$/.test(x)).slice(0, 120)
    const act = await q(env, 'SELECT chat, SUM(j) j, SUM(l) l FROM gstat WHERE day >= ? GROUP BY chat', new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10))
    const am = Object.fromEntries(act.map(r => [String(r.chat), r]))
    return J({ groups: ids.map(id => ({ id, j: (am[id] || {}).j || 0, l: (am[id] || {}).l || 0 })) })
  }
  if (a === 'group') {
    const id = String(b.id || ''); if (!/^-?\d+$/.test(id)) return J({ error: 'bad id' }, 400)
    const [g, cnt] = await Promise.all([tg(env, 'getChat', { chat_id: id }), tg(env, 'getChatMemberCount', { chat_id: id })])
    return J({ id, title: g.ok ? g.result.title : '', username: g.ok ? g.result.username || '' : '', members: cnt.ok ? cnt.result : null, settings: await gset(env, id) })
  }
  if (a === 'groupSet') {
    const id = String(b.id || ''), k = String(b.k || ''); if (!/^-?\d+$/.test(id) || !/^[\w.]{1,40}$/.test(k)) return J({ error: 'bad' }, 400)
    const st = await gset(env, id); if (typeof st[k] === 'boolean' || typeof b.v === 'boolean') st[k] = !!b.v; else if (typeof st[k] === 'number') st[k] = +b.v || 0; else st[k] = String(b.v).slice(0, 2000)
    await gsetSave(env, id, st); return J({ ok: true, settings: st })
  }
  if (a === 'groupTitles') { // titles for a page of groups (getChat is a Telegram call each)
    const ids = (b.ids || []).filter(x => /^-?\d+$/.test(x)).slice(0, 25)
    const r = await Promise.all(ids.map(id => tg(env, 'getChat', { chat_id: id }).then(g => [id, g.ok ? g.result.title : '—'])))
    return J({ titles: Object.fromEntries(r) })
  }

  if (a === 'broadcast') {
    const text = String(b.text || '').trim().slice(0, 3500); if (!text) return J({ error: 'empty' }, 400)
    const job = JSON.parse(await env.CODES.get('tg:bc') || 'null'); if (job && !job.done && Date.now() - job.t < 3600e3) return J({ error: 'busy', sent: job.sent }, 409)
    const m = await tg(env, 'sendMessage', { chat_id: admin, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } })
    if (!m.ok) return J({ error: 'telegram: ' + (m.description || 'failed') }, 400)
    if (b.test) return J({ ok: true, test: true })
    await env.CODES.put('tg:bc', JSON.stringify({ from: +admin, msg: m.result.message_id, cursor: '', sent: 0, failed: 0, t: Date.now() }))
    waitUntil(fetch(new URL('/tgbc', request.url), { method: 'POST', headers: { 'X-Bc': await secretOf(env.TELEGRAM_BOT_TOKEN) } }))
    return J({ ok: true })
  }
  if (a === 'alert') return J({ alert: await currentAlert(env) })
  if (a === 'alertSet') { // manual early warning shown in every app (lvl 0 clears it)
    const lvl = Math.max(0, Math.min(2, +b.lvl || 0))
    if (!lvl) await env.CODES.delete('alert:manual'); else await env.CODES.put('alert:manual', JSON.stringify({ lvl, fa: String(b.fa || '').slice(0, 400), en: String(b.en || '').slice(0, 400), t: Date.now() }), { expirationTtl: 3 * 86400 })
    return J({ ok: true, alert: await currentAlert(env) })
  }
  if (a === 'bcStatus') return J({ job: JSON.parse(await env.CODES.get('tg:bc') || 'null') })
  return J({ error: 'unknown action' }, 400)
}
export const onRequestGet = () => J({ error: 'POST only' }, 405)
