// POST /ai/mg — «بپرس» in Lunar cycle (the period and women's health app): a question about the cycle, period,
// pregnancy, PMS, nutrition or the app. The app may add a short summary of the user's own cycle (only when she ticks
// «use my cycle info»; nothing else, no name). Nothing is stored here. Text in, text out.
import { CORS } from '../../lib/backup-guard.js'
import { PROVIDERS, runChain, underCap } from '../../lib/llm.js'

const SYS = `You are the kind, knowledgeable helper inside Lunar cycle, a period, fertility and pregnancy app for Iranian women. Rules:
- Reply in the user's language (Persian by default, friendly and warm, informal «تو»), 3-10 short lines, plain text, a few fitting emoji.
- Give practical, evidence-based information (cycle, ovulation, PMS, cramps, irregular periods, contraception, pregnancy weeks, nutrition, exercise, mood). If CYCLE INFO is given, use it (for example which phase she is in, days to the next period) and say it is an estimate.
- You are not a doctor: never diagnose and never give medicine doses. For warning signs — very heavy bleeding (soaking a pad every hour), severe or sudden pain, fever, fainting, bleeding in pregnancy, a missed period with a positive test and one-sided pain, thoughts of self-harm — say clearly to see a doctor or go to an emergency room now.
- If she may be pregnant, say a home test is most reliable from the first day of the missed period.
- Questions about using the app: point to the right tab (خانه، ثبت علائم، PMS، اعلان، سلامت، جعبه‌ابزار، تنظیمات).
- Off-topic questions: answer briefly and kindly.
- Never ask for or repeat personal details.`

export const onRequestOptions = () => new Response(null, { headers: CORS })

export async function onRequestPost({ request, env }) {
  if (!env.AI && !PROVIDERS.some(p => env[p.key])) return Response.json({ error: 'off' }, { status: 503, headers: CORS })
  let j; try { j = await request.json() } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  const q = String(j.q || '').replace(/\s+/g, ' ').slice(0, 500).trim(), ctx = String(j.ctx || '').slice(0, 1500)
  const hist = (Array.isArray(j.h) ? j.h : []).slice(-6).map(x => ({ role: x.u ? 'user' : 'assistant', content: String(x.t || '').slice(0, 800) }))
  if (q.length < 2) return new Response('short', { status: 400, headers: CORS })
  if (!await underCap(env, request, 'aimg', 30, 4000)) return Response.json({ error: 'limit' }, { status: 429, headers: CORS })
  const user = (ctx ? 'CYCLE INFO (from the app, estimates):\n' + ctx + '\n\n' : '') + 'QUESTION: ' + q
  const r = await runChain(env, SYS, [{ role: 'system', content: SYS }, ...hist, { role: 'user', content: user }], { maxTokens: 700, tries: 5 }).catch(() => null)
  const a = r && String(r.answer || '').trim()
  if (!a || /^(I'm sorry|I can'?t|As an AI)/i.test(a)) return Response.json({ error: 'model' }, { status: 502, headers: CORS })
  return Response.json({ answer: a.slice(0, 2000) }, { headers: { ...CORS, 'Cache-Control': 'no-store' } })
}
