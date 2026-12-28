// The group panel as a mini app (owner, 28 Dec): dl.v2fall.com/gpanel → POST /gp/groups · /gp/view · /gp/act with
// Telegram's signed initData. Only an admin of the group sees or changes it; the switches are exactly the /panel ones
// (ghelp.js ghApply), so the chat panel and this page always agree. Runs on the bot's server (the middleware forwards /gp).
import { ghGet, ghApply, panel } from '../../lib/ghelp.js'
import { isAdmin } from '../../lib/groupbot.js'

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
    let l = []; try { l = JSON.parse(await env.CODES.get('adg:' + u.id) || '[]') } catch (e) {}
    const out = []; for (const [chat, title] of l.slice(0, 20)) if (await isAdmin(env, chat, u.id).catch(() => false)) out.push({ id: chat, t: title || String(chat) })
    return J({ ok: true, groups: out })
  }
  const chat = +j.chat; if (!chat || !(await isAdmin(env, chat, u.id).catch(() => false))) return J({ error: 'not admin' }, 403)
  if (params.action === 'view') return J({ ok: true, ...view(await ghGet(env, chat), j.page) })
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
