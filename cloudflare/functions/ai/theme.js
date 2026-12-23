// POST /ai/theme — the app's «theme lab»: the user describes a look in their own words («purple neon, soft corners»,
// «like the sea at night») and the AI answers with a palette. Only colours and a few numbers come back, checked here
// one by one (hex colours, ranges), so the app never runs anything from the AI: it only sets its own CSS variables.
import { CORS } from '../../lib/backup-guard.js'
import { PROVIDERS, runChain, underCap } from '../../lib/llm.js'

const SYS = `You design colour themes for a VPN app (V2Fall). The user describes the look they want, in any language.
Answer with ONE JSON object only, no other text:
{"name":"<2-4 words in the user's language>","dark":true|false,"accent":"#rrggbb","accent2":"#rrggbb","bg":"#rrggbb","card":"#rrggbb","card2":"#rrggbb","text":"#rrggbb","muted":"#rrggbb","ok":"#rrggbb","warn":"#rrggbb","bad":"#rrggbb","radius":<8-28>,"glow":<0-1>,"note":"<one short sentence in the user's language about the idea>"}
Rules: text must be clearly readable on bg and card (contrast at least 7:1 for text, 4.5:1 for muted); card a little lighter than bg for dark themes and a little darker or white for light ones; card2 between card and the accent's tint; ok green-ish, warn amber-ish, bad red-ish, all readable on card; accent vivid and readable on card; glow = how much soft light around buttons and rings (0 none, 1 strong).`

const HEX = /^#[0-9a-f]{6}$/i
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

export const onRequestOptions = () => new Response(null, { headers: CORS })

export async function onRequestPost({ request, env }) {
  if (!env.AI && !PROVIDERS.some(p => env[p.key])) return Response.json({ error: 'off' }, { status: 503, headers: CORS })
  let j; try { j = await request.json() } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  const text = String(j.text || '').replace(/\s+/g, ' ').slice(0, 400).trim()
  if (text.length < 2) return new Response('short', { status: 400, headers: CORS })
  if (!await underCap(env, request, 'aith', 20, 3000)) return Response.json({ error: 'limit' }, { status: 429, headers: CORS })
  for (let tries = 0; tries < 2; tries++) {
    const r = await runChain(env, SYS, [{ role: 'system', content: SYS }, { role: 'user', content: text }]).catch(() => null)
    const m = r && String(r.answer || '').match(/\{[\s\S]*\}/); if (!m) continue
    let t; try { t = JSON.parse(m[0]) } catch (e) { continue }
    const keys = ['accent', 'accent2', 'bg', 'card', 'card2', 'text', 'muted', 'ok', 'warn', 'bad']
    if (!keys.every(k => HEX.test(String(t[k] || '')))) continue
    const out = { name: String(t.name || '').slice(0, 40), dark: lum(t.bg) < 0.25, radius: Math.max(8, Math.min(28, +t.radius || 18)), glow: Math.max(0, Math.min(1, +t.glow || 0)), note: String(t.note || '').slice(0, 160) }
    for (const k of keys) out[k] = t[k].toLowerCase()
    // readable or nothing: text fixed to black/white when the model's choice is too weak
    if (contrast(out.text, out.card) < 7) out.text = out.dark ? '#f4f7fb' : '#0b0f14'
    if (contrast(out.muted, out.card) < 4.5) out.muted = out.dark ? '#a9b6c6' : '#4a5563'
    return Response.json({ theme: out, by: r.by || '' }, { headers: { ...CORS, 'Cache-Control': 'no-store' } })
  }
  return Response.json({ error: 'model' }, { status: 502, headers: CORS })
}
