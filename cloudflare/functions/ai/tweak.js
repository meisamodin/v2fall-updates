// POST /ai/tweak — the theme lab's «change anything»: the user writes what they want different in the app, in their own
// words («rounder buttons», «take the tools tab away», «home: only speed and subscription», «bigger text for my dad»),
// and the AI answers with a list of the app's own settings to change. Only names and values from the catalog the app
// sends come back (the app checks them again against its own lists), so nothing from the AI ever runs. A bug report
// goes to the owner on Telegram instead.
import { CORS } from '../../lib/backup-guard.js'
import { PROVIDERS, runChain, underCap } from '../../lib/llm.js'

const SYS = `You change the V2Fall VPN app for one user, from their words in any language. You can only set the app's own settings listed in CATALOG (name -> allowed values, or a type). The CURRENT values are given.
Answer with ONE JSON object only, no other text:
{"kind":"change|theme|bug|none","say":"<one or two short sentences to the user, in their language, saying what you changed or why not>","set":{"<setting>":<value>, ...}}
- kind "change": what they asked can be done with the settings; put only the settings that need to change in "set".
- kind "theme": they want new colours or a whole new look/theme (colours are made by another tool); "set" may stay empty.
- kind "bug": they report something broken, wrong or a crash; "say" thanks them and says it was sent to the team; "set" empty.
- kind "none": it cannot be done with these settings (new features, the VPN itself, servers, anything else); say so kindly and, if one exists, name the closest thing they can do.
Rules: use only names and values from CATALOG; lists (homeOrder, toolTiles, tabOrder) are full lists in the wanted order; homeHide lists the home cards to hide; never touch anything they did not ask for.`

export const onRequestOptions = () => new Response(null, { headers: CORS })

export async function onRequestPost({ request, env }) {
  if (!env.AI && !PROVIDERS.some(p => env[p.key])) return Response.json({ error: 'off' }, { status: 503, headers: CORS })
  let j; try { j = await request.json() } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  const text = String(j.text || '').replace(/\s+/g, ' ').slice(0, 500).trim()
  if (text.length < 2) return new Response('short', { status: 400, headers: CORS })
  let cat = {}, cur = {}
  try { cat = j.catalog && typeof j.catalog === 'object' ? j.catalog : {}; cur = j.current && typeof j.current === 'object' ? j.current : {} } catch (e) {}
  const catS = JSON.stringify(cat).slice(0, 4000), curS = JSON.stringify(cur).slice(0, 2500)
  if (!await underCap(env, request, 'aitw', 30, 4000)) return Response.json({ error: 'limit' }, { status: 429, headers: CORS })
  for (let tries = 0; tries < 2; tries++) {
    const r = await runChain(env, SYS, [{ role: 'system', content: SYS }, { role: 'user', content: 'CATALOG: ' + catS + '\nCURRENT: ' + curS + '\nUser: ' + text }]).catch(() => null)
    const m = r && String(r.answer || '').match(/\{[\s\S]*\}/); if (!m) continue
    let a; try { a = JSON.parse(m[0]) } catch (e) { continue }
    const kind = ['change', 'theme', 'bug', 'none'].includes(a.kind) ? a.kind : 'none'
    const set = {}
    if (kind === 'change' && a.set && typeof a.set === 'object') for (const [k, v] of Object.entries(a.set).slice(0, 30)) {
      if (!(k in cat)) continue
      const allow = cat[k]
      if (Array.isArray(allow)) { if (allow.map(String).includes(String(v))) set[k] = v }
      else if (allow === 'bool') set[k] = !!v
      else if (typeof allow === 'string' && allow.startsWith('list:')) { const ok = allow.slice(5).split(','); if (Array.isArray(v)) set[k] = [...new Set(v.map(String).filter(x => ok.includes(x)))] }
      else if (allow === 'hex') { if (/^#[0-9a-f]{6}$/i.test(String(v))) set[k] = String(v) }
    }
    if (kind === 'bug' && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_ADMIN_ID) {
      const v = String(j.v || '').slice(0, 20), dev = String(j.dev || '').slice(0, 60)
      await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: env.TELEGRAM_ADMIN_ID, text: `🐞 گزارش باگ از آزمایشگاه تم\nنسخه: ${v}${dev ? ' · ' + dev : ''}\n\n${text}` }) }).catch(() => {})
    }
    return Response.json({ kind, say: String(a.say || '').slice(0, 300), set }, { headers: { ...CORS, 'Cache-Control': 'no-store' } })
  }
  return Response.json({ error: 'model' }, { status: 502, headers: CORS })
}
