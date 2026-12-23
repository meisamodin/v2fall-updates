// POST /ai/theme — the app's «theme lab»: the user describes a look in their own words («purple neon, soft corners»,
// «like the sea at night») and the AI answers with a palette. Only colours and a few numbers come back, checked here
// one by one (hex colours, ranges), so the app never runs anything from the AI: it only sets its own CSS variables.
import { CORS } from '../../lib/backup-guard.js'
import { PROVIDERS, runChain, underCap } from '../../lib/llm.js'

const FONTS = ['vazir', 'estedad', 'sahel', 'shabnam', 'samim', 'parastoo', 'gandom', 'tanha', 'nahid', 'dastkhat', 'lalezar', 'system']
const OPT = { radius: ['sharp', 'normal', 'round', 'xl'], density: ['compact', 'normal', 'cozy'], bg: ['glow', 'aurora', 'dots', 'grid', 'waves', 'stars', 'mesh', 'noise', 'none'], nav: ['nav', 'bar', 'glass', 'liquid'], cards: ['solid', 'soft', 'glass', 'neon', 'liquid'], motion: ['calm', 'normal', 'lively'] }
const HOME = ['pick', 'map', 'speed', 'sub', 'fast', 'day']
const SYS = `You design the whole look of a VPN app (V2Fall) from the user's words, in any language. The app has: colours, a font, corner roundness, spacing, a background effect, the bottom bar's style, the cards' style, motion, text size and the order of the home screen cards.
Answer with ONE JSON object only, no other text:
{"name":"<2-4 words in the user's language>","accent":"#rrggbb","accent2":"#rrggbb","bg":"#rrggbb","card":"#rrggbb","card2":"#rrggbb","text":"#rrggbb","muted":"#rrggbb","ok":"#rrggbb","warn":"#rrggbb","bad":"#rrggbb","glow":<0-1>,
"font":"${FONTS.join('|')}","radius":"${OPT.radius.join('|')}","density":"${OPT.density.join('|')}","scale":<1.0-1.3 text and button size>,"bg_fx":"${OPT.bg.join('|')}","nav":"${OPT.nav.join('|')}","cards":"${OPT.cards.join('|')}","motion":"${OPT.motion.join('|')}",
"home":[<the home cards in order, any of ${HOME.join(', ')}; leave out the ones to hide; omit the key to keep the user's order>],"note":"<one short sentence in the user's language about the idea>"}
Fonts: vazir clean default, estedad modern geometric, sahel/shabnam/samim soft classic, parastoo and nahid elegant, gandom and tanha friendly, dastkhat handwritten, lalezar bold display (headlines feel), system the phone's own.
Rules: text clearly readable on bg and card (contrast 7:1 for text, 4.5:1 for muted); card a little lighter than bg for dark themes, white or a little darker for light ones; ok green-ish, warn amber-ish, bad red-ish; accent vivid and readable on card; accent2 is the colour when connected. Big buttons and text (scale 1.15-1.3) when the user asks for easy, big or for older people; compact when they ask for small or dense.
When a CURRENT theme is given, change only what the user asks for and keep every other value exactly as it is.`

const HEX = /^#[0-9a-f]{6}$/i
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

export const onRequestOptions = () => new Response(null, { headers: CORS })

export async function onRequestPost({ request, env }) {
  if (!env.AI && !PROVIDERS.some(p => env[p.key])) return Response.json({ error: 'off' }, { status: 503, headers: CORS })
  let j; try { j = await request.json() } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  const text = String(j.text || '').replace(/\s+/g, ' ').slice(0, 400).trim()
  let base = null; try { if (j.base && typeof j.base === 'object') base = JSON.stringify(j.base).slice(0, 1500) } catch (e) {}
  if (text.length < 2) return new Response('short', { status: 400, headers: CORS })
  if (!await underCap(env, request, 'aith', 20, 3000)) return Response.json({ error: 'limit' }, { status: 429, headers: CORS })
  for (let tries = 0; tries < 2; tries++) {
    const r = await runChain(env, SYS, [{ role: 'system', content: SYS }, { role: 'user', content: base ? 'CURRENT theme: ' + base + '\nChange: ' + text : text }]).catch(() => null)
    const m = r && String(r.answer || '').match(/\{[\s\S]*\}/); if (!m) continue
    let t; try { t = JSON.parse(m[0]) } catch (e) { continue }
    const keys = ['accent', 'accent2', 'bg', 'card', 'card2', 'text', 'muted', 'ok', 'warn', 'bad']
    if (!keys.every(k => HEX.test(String(t[k] || '')))) continue
    const out = { name: String(t.name || '').slice(0, 40), dark: lum(t.bg) < 0.25, glow: Math.max(0, Math.min(1, +t.glow || 0)), note: String(t.note || '').slice(0, 160) }
    for (const k of keys) out[k] = t[k].toLowerCase()
    // the look beyond colours: only the app's own choices, anything else dropped
    const pick = (v, list) => (list.includes(String(v)) ? String(v) : undefined)
    out.font = pick(t.font, FONTS); out.radius = pick(t.radius, OPT.radius); out.density = pick(t.density, OPT.density); out.bg_fx = pick(t.bg_fx, OPT.bg); out.nav = pick(t.nav, OPT.nav); out.cards = pick(t.cards, OPT.cards); out.motion = pick(t.motion, OPT.motion)
    if (+t.scale >= 1 && +t.scale <= 1.3) out.scale = Math.round(+t.scale * 100) / 100
    if (Array.isArray(t.home)) { const h = [...new Set(t.home.map(String).filter(x => HOME.includes(x)))]; if (h.length) out.home = h }
    for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k]
    // readable or nothing: text fixed to black/white when the model's choice is too weak
    if (contrast(out.text, out.card) < 7) out.text = out.dark ? '#f4f7fb' : '#0b0f14'
    if (contrast(out.muted, out.card) < 4.5) out.muted = out.dark ? '#a9b6c6' : '#4a5563'
    return Response.json({ theme: out, by: r.by || '' }, { headers: { ...CORS, 'Cache-Control': 'no-store' } })
  }
  return Response.json({ error: 'model' }, { status: 502, headers: CORS })
}
