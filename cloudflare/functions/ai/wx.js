// POST /ai/wx — «از هوا بپرس» in Arvan Weather: a free question answered from the forecast the app already shows.
// The app sends a compact summary of its own data (blend of 7 models, each model's numbers, air quality); the AI only
// reads that — no browsing, no other sources — and answers briefly in the user's language. Text in, text out.
import { CORS } from '../../lib/backup-guard.js'
import { PROVIDERS, runChain, underCap } from '../../lib/llm.js'

const SYS = `You are the forecaster inside Arvan Weather, a weather app. Answer the user's question ONLY from the WEATHER DATA given (it is the app's blend of several global models plus each model's own numbers and air quality). Rules:
- Reply in the user's language (Persian by default), short: 2-5 lines, friendly, with a few weather emoji.
- Give concrete numbers and times from the data. When the models disagree (spread or "x/7 models"), say how sure the forecast is, and name which model says what if useful.
- If the user says what the weather really is, tell them which model in the data came closest.
- If the data cannot answer (a city that is not in it, a date past the data), say so in one line and suggest choosing that city in the app.
- Never invent data, never give medical or legal advice beyond common sense (umbrella, coat, mask on bad air days).
- Plain text, no markdown headers.`

export const onRequestOptions = () => new Response(null, { headers: CORS })

export async function onRequestPost({ request, env }) {
  if (!env.AI && !PROVIDERS.some(p => env[p.key])) return Response.json({ error: 'off' }, { status: 503, headers: CORS })
  let j; try { j = await request.json() } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  const q = String(j.q || '').replace(/\s+/g, ' ').slice(0, 300).trim(), ctx = String(j.ctx || '').slice(0, 6000)
  if (q.length < 2 || ctx.length < 20) return new Response('short', { status: 400, headers: CORS })
  if (!await underCap(env, request, 'aiwx', 30, 4000)) return Response.json({ error: 'limit' }, { status: 429, headers: CORS })
  const r = await runChain(env, SYS, [{ role: 'system', content: SYS }, { role: 'user', content: 'WEATHER DATA:\n' + ctx + '\n\nQUESTION: ' + q }], { maxTokens: 500, tries: 4 }).catch(() => null)
  const a = r && String(r.answer || '').trim()
  if (!a || /^(I'm sorry|I can'?t|As an AI)/i.test(a)) return Response.json({ error: 'model' }, { status: 502, headers: CORS })
  return Response.json({ answer: a.slice(0, 1200), by: r.by || '' }, { headers: { ...CORS, 'Cache-Control': 'no-store' } })
}
