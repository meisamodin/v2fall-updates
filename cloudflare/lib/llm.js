import { rlPeek, rlAdd } from './rl.js'
// The model chain shared by the server assistant (/ai/server) and V2Fall AI (/ai/agent): the free tiers the owner
// gave a key for first (Gemini, Groq, Cerebras, OpenRouter, Mistral — all optional Cloudflare secrets), then
// Cloudflare's own Workers AI models, which need no key. The first that answers wins.
// Workers AI (no key needed), strongest first; the first that answers wins. Retired models (llama-3.1-*, May 2026)
// are gone from the list.
// the strongest conversational models first (better Persian, better judgement), then the rest
export const MODELS = [
  '@cf/moonshotai/kimi-k2.6',
  '@cf/deepseek-ai/deepseek-v4-flash-0731',
  '@cf/openai/gpt-oss-120b',
  '@cf/zai-org/glm-5.3',
  '@cf/qwen/qwen3.8-27b',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/qwen/qwen2.5-coder-32b-instruct',
  '@cf/openai/gpt-oss-20b',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/qwen/qwq-32b',
]
// free tiers that need the owner's own key (each optional; a model a provider no longer has is simply skipped)
export const PROVIDERS = [
  // paid keys first when the owner adds one (the strongest answers); then the free tiers
  // Claude (Anthropic API, paid per use): set the Cloudflare secret ANTHROPIC_KEY and every answer comes from Claude first
  { key: 'ANTHROPIC_KEY', kind: 'claude', models: ['claude-sonnet-5-5', 'claude-haiku-5-5'] },
  { key: 'OPENAI_KEY', kind: 'oai', url: 'https://api.openai.com/v1/chat/completions', models: ['gpt-4.1', 'gpt-4o'] },
  { key: 'DEEPSEEK_KEY', kind: 'oai', url: 'https://api.deepseek.com/chat/completions', models: ['deepseek-chat'] },
  { key: 'GEMINI_KEY', kind: 'gemini', models: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3-flash-preview'] }, // Gemma 3 27B: a much larger free daily quota on the same key
  // more Google accounts (GEMINI_KEY2 … GEMINI_KEY6): each has its own free daily quota, tried when the first is used up;
  // «#n» keeps each account's rests and errors apart (it is taken off before the request)
  { key: 'GEMINI_KEY2', kind: 'gemini', models: ['gemini-flash-latest#2', 'gemini-flash-lite-latest#2', 'gemini-3-flash-preview#2'] },
  { key: 'GEMINI_KEY3', kind: 'gemini', models: ['gemini-flash-latest#3', 'gemini-flash-lite-latest#3', 'gemini-3-flash-preview#3'] },
  { key: 'GEMINI_KEY4', kind: 'gemini', models: ['gemini-flash-latest#4', 'gemini-flash-lite-latest#4', 'gemini-3-flash-preview#4'] },
  { key: 'GEMINI_KEY5', kind: 'gemini', models: ['gemini-flash-latest#5', 'gemini-flash-lite-latest#5', 'gemini-3-flash-preview#5'] },
  { key: 'GEMINI_KEY6', kind: 'gemini', models: ['gemini-flash-latest#6', 'gemini-flash-lite-latest#6', 'gemini-3-flash-preview#6'] },
  { key: 'GEMINI_KEY7', kind: 'gemini', models: ['gemini-flash-latest#7', 'gemini-flash-lite-latest#7', 'gemini-3-flash-preview#7'] },
  { key: 'GEMINI_KEY8', kind: 'gemini', models: ['gemini-flash-latest#8', 'gemini-flash-lite-latest#8', 'gemini-3-flash-preview#8'] },
  { key: 'GEMINI_KEY9', kind: 'gemini', models: ['gemini-flash-latest#9', 'gemini-flash-lite-latest#9', 'gemini-3-flash-preview#9'] },
  { key: 'GEMINI_KEY10', kind: 'gemini', models: ['gemini-flash-latest#10', 'gemini-flash-lite-latest#10', 'gemini-3-flash-preview#10'] },
  { key: 'GEMINI_KEY11', kind: 'gemini', models: ['gemini-flash-latest#11', 'gemini-flash-lite-latest#11', 'gemini-3-flash-preview#11'] },
  { key: 'GEMINI_KEY12', kind: 'gemini', models: ['gemini-flash-latest#12', 'gemini-flash-lite-latest#12', 'gemini-3-flash-preview#12'] },
  { key: 'GEMINI_KEY13', kind: 'gemini', models: ['gemini-flash-latest#13', 'gemini-flash-lite-latest#13', 'gemini-3-flash-preview#13'] },
  { key: 'GEMINI_KEY14', kind: 'gemini', models: ['gemini-flash-latest#14', 'gemini-flash-lite-latest#14', 'gemini-3-flash-preview#14'] },
  { key: 'GEMINI_KEY15', kind: 'gemini', models: ['gemini-flash-latest#15', 'gemini-flash-lite-latest#15', 'gemini-3-flash-preview#15'] },
  { key: 'GEMINI_KEY16', kind: 'gemini', models: ['gemini-flash-latest#16', 'gemini-flash-lite-latest#16', 'gemini-3-flash-preview#16'] },
  { key: 'GEMINI_KEY17', kind: 'gemini', models: ['gemini-flash-latest#17', 'gemini-flash-lite-latest#17', 'gemini-3-flash-preview#17'] },
  { key: 'GEMINI_KEY18', kind: 'gemini', models: ['gemini-flash-latest#18', 'gemini-flash-lite-latest#18', 'gemini-3-flash-preview#18'] },
  // reliable free tiers before the ones that often time out or come back empty (27 Dec)
  { key: 'MISTRAL_KEY', kind: 'oai', url: 'https://api.mistral.ai/v1/chat/completions', models: ['mistral-medium-latest', 'mistral-small-latest'] },
  { key: 'GITHUB_MODELS_KEY', kind: 'oai', url: 'https://models.github.ai/inference/chat/completions', models: ['openai/gpt-4.1', 'openai/gpt-4o', 'deepseek/DeepSeek-V3-0324', 'meta/Llama-4-Maverick-17B-128E-Instruct-FP8'] },
  // Z.ai: GLM Flash models, free with an account (about 1,000 requests a day)
  { key: 'ZAI_KEY', kind: 'oai', url: 'https://api.z.ai/api/paas/v4/chat/completions', models: ['glm-4.7-flash', 'glm-4.5-flash'] },
  { key: 'GROQ_KEY', kind: 'oai', url: 'https://api.groq.com/openai/v1/chat/completions', models: ['openai/gpt-oss-120b', 'qwen/qwen3-32b', 'openai/gpt-oss-20b'] },
  { key: 'CEREBRAS_KEY', kind: 'oai', url: 'https://api.cerebras.ai/v1/chat/completions', models: ['gpt-oss-120b', 'qwen-3-235b-a22b-instruct-2507', 'llama-3.3-70b'] },
  // OpenRouter: one request tries a list of free models in turn on its side (its «models» fallback), three at a time
  { key: 'OPENROUTER_KEY', kind: 'openrouter', url: 'https://openrouter.ai/api/v1/chat/completions', models: [['deepseek/deepseek-chat-v3.1:free', 'qwen/qwen3-235b-a22b:free', 'openai/gpt-oss-120b:free'], ['moonshotai/kimi-k2:free', 'z-ai/glm-4.5-air:free', 'meta-llama/llama-3.3-70b-instruct:free'], ['google/gemma-3-27b-it:free', 'mistralai/mistral-small-3.2-24b-instruct:free', 'openrouter/free']] },
  // more free tiers, each optional: GitHub Models (a GitHub token with «models» access), SambaNova, NVIDIA, Hugging Face, Cohere
  { key: 'SAMBANOVA_KEY', kind: 'oai', url: 'https://api.sambanova.ai/v1/chat/completions', models: ['DeepSeek-V3.1', 'Llama-4-Maverick-17B-128E-Instruct', 'Meta-Llama-3.3-70B-Instruct'] },
  { key: 'NVIDIA_KEY', kind: 'oai', url: 'https://integrate.api.nvidia.com/v1/chat/completions', models: ['deepseek-ai/deepseek-v3.1', 'qwen/qwen3-235b-a22b', 'meta/llama-4-maverick-17b-128e-instruct'] },
  { key: 'HF_TOKEN', kind: 'oai', url: 'https://router.huggingface.co/v1/chat/completions', models: ['deepseek-ai/DeepSeek-V3.1', 'Qwen/Qwen3-235B-A22B-Instruct-2507', 'meta-llama/Llama-3.3-70B-Instruct'] },
  { key: 'BASETEN_KEY', kind: 'oai', url: 'https://inference.baseten.co/v1/chat/completions', models: ['moonshotai/Kimi-K2-Instruct-0905', 'deepseek-ai/DeepSeek-V3.1', 'openai/gpt-oss-120b', 'Qwen/Qwen3-235B-A22B-Instruct-2507'] },
  // Alibaba Model Studio (Qwen, free tokens for new accounts), Scaleway (1M free tokens), Vercel AI Gateway (monthly free credit)
  { key: 'DASHSCOPE_KEY', kind: 'oai', url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions', models: ['qwen-max', 'qwen-plus', 'qwen-turbo'] },
  { key: 'SCALEWAY_KEY', kind: 'oai', url: 'https://api.scaleway.ai/v1/chat/completions', models: ['qwen3-235b-a22b-instruct-2507', 'gpt-oss-120b', 'llama-3.3-70b-instruct'] },
  { key: 'VERCEL_AI_KEY', kind: 'oai', url: 'https://ai-gateway.vercel.sh/v1/chat/completions', models: ['openai/gpt-4.1', 'google/gemini-2.5-pro', 'deepseek/deepseek-v3.1'] },
  // SiliconFlow (China): free models with an account — Qwen, GLM and DeepSeek distills
  { key: 'SILICONFLOW_KEY', kind: 'oai', url: 'https://api.siliconflow.com/v1/chat/completions', models: ['deepseek-ai/DeepSeek-V4.1-Flash', 'Qwen/Qwen3.8-27B', 'zai-org/GLM-5.4', 'Qwen/Qwen3-8B', 'THUDM/GLM-4-9B-0414'] }, // the strong ones need credit; the small ones at the end are free
  // Moonshot (Kimi, China): pay-as-you-go with a small starting credit
  { key: 'MOONSHOT_KEY', kind: 'oai', url: 'https://api.moonshot.ai/v1/chat/completions', models: ['kimi-k2-0905-preview', 'moonshot-v1-32k'] },
  { key: 'COHERE_KEY', kind: 'oai', url: 'https://api.cohere.ai/compatibility/v1/chat/completions', models: ['command-a-03-2025'] },
]
// free models that need no key at all (shared, rate-limited): the last resort, and one voice in the ensemble
export const KEYLESS = [
  { url: 'https://text.pollinations.ai/openai', key: 'POLLINATIONS_KEY', models: ['openai-large', 'openai', 'deepseek', 'mistral'] },
  { url: 'https://api.llm7.io/v1/chat/completions', key: 'LLM7_KEY', models: ['deepseek-v4.1-flash', 'gpt-oss:120b', 'kimi-k2.6'] } // 28 Dec: the old names answered http 400 (LLM7's list on the day),
]
export const MAX_TOKENS = 2400


// the text of an answer, whatever shape the model returned it in (chat, completion or responses style)
export function answerText(r) {
  if (!r) return ''
  if (typeof r === 'string') return r.trim()
  const c = r.choices && r.choices[0]
  const t = r.response ?? r.result?.response ?? c?.message?.content ?? c?.text ?? r.output_text ??
    (Array.isArray(r.output) ? r.output.flatMap(o => (o && o.content) || []).map(x => x && (x.text || '')).join('') : '')
  // some reasoning models wrap their thinking in <think>…</think>; only the answer goes back
  return String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()
}

export async function callGemini(key, model, sys, msgs, signal, o = {}) {
  const gemma = /^gemma/.test(model) // Gemma takes no system instruction and no JSON mode: the instructions go first in the talk
  const contents = msgs.filter(m => m.role !== 'system').map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }],
  }))
  if (gemma && contents.length) contents[0].parts[0].text = sys + '\n\n---\n\n' + contents[0].parts[0].text
  const body = Object.assign(gemma ? {} : { systemInstruction: { parts: [{ text: sys }] } }, { contents, generationConfig: Object.assign({ temperature: 0.3, maxOutputTokens: Math.min(Math.max(o.maxTokens || MAX_TOKENS, (o.maxTokens || MAX_TOKENS) < 2000 && !gemma ? 1024 : 0), gemma ? 8192 : 65536) }, !gemma && (o.maxTokens || MAX_TOKENS) < 2000 ? (/-latest/.test(model) ? {} : { thinkingConfig: /gemini-3/.test(model) ? { thinkingLevel: 'low' } : { thinkingBudget: 0 } }) : {}, o.json && !gemma ? { responseMimeType: 'application/json' } : {}) })
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + String(model).replace(/#\d+$/, '') + ':generateContent?key=' + encodeURIComponent(key), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
  if (!r.ok) {
    LASTERR[String(model)] = 'http ' + r.status
    if (r.status === 404) COOL.set(model, Date.now() + 86400e3)
    else if (r.status === 429) {
      // 29 Dec: Google says which limit was hit — the day's quota rests the key until Google's day ends (midnight
      // Pacific), so no question waits on a spent key again; a per-minute limit only for a minute (it was 15 for both)
      const b = await r.text().catch(() => '')
      if (/PerDay|per day|daily/i.test(b)) { const pt = new Date(Date.now() - 8 * 36e5), next = Date.UTC(pt.getUTCFullYear(), pt.getUTCMonth(), pt.getUTCDate() + 1) + 8 * 36e5 + 60e3; COOL.set(model, next); LASTERR[String(model)] = 'day quota' }
      else { const m = b.match(/retryDelay"?\s*:\s*"?(\d+)/); COOL.set(model, Date.now() + Math.min(5 * 60e3, Math.max(30e3, m ? +m[1] * 1000 : 60e3))); LASTERR[String(model)] = 'minute limit' }
    }
    return ''
  }
  const j = await r.json().catch(() => ({}))
  if (j?.candidates?.[0]?.finishReason === 'MAX_TOKENS' && (o.whole || JSON.stringify(j.candidates[0].content || '').length < 3000)) { LASTERR[String(model)] = 'cut short'; return '' } // a cut answer would go out half
  return String((j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('')).trim()
}

// the OpenAI-style chat API that Groq, Cerebras, OpenRouter and Mistral all speak
export async function callOpenRouter(key, models, msgs, signal, o = {}) {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, 'HTTP-Referer': 'https://v2fall.com', 'X-OpenRouter-Title': 'V2Fall', 'X-OpenRouter-App-Visibility': 'hidden' },
    body: JSON.stringify({ models, messages: msgs, max_tokens: o.maxTokens || MAX_TOKENS, temperature: 0.3 }),
  })
  if (!r.ok) { if (r.status === 429) COOL.set(String(models), Date.now() + 15 * 60000); return '' }
  const j = await r.json().catch(() => ({}))
  if (j?.choices?.[0]?.finish_reason === 'length' && (o.whole || JSON.stringify(j.choices[0].message || '').length < 3000)) return ''
  const t = String(j?.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  return t ? { text: t, by: j.model || models[0] } : ''
}
export async function callOAI(url, key, model, msgs, signal, o = {}) {
  const r = await fetch(url, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, 'HTTP-Referer': 'https://v2fall.com', 'X-Title': 'V2Fall' },
    // Z.ai's GLM «flash» models think first by default (that took them past every time limit): answer straight away
    body: JSON.stringify(Object.assign({ model, messages: msgs, max_tokens: o.maxTokens || MAX_TOKENS, temperature: 0.3 }, /api\.z\.ai|bigmodel\.cn/.test(url) ? { thinking: { type: 'disabled' } } : /gpt-oss/.test(model) ? { reasoning_effort: 'low' } : /siliconflow/.test(url) && /Qwen3/.test(model) ? { enable_thinking: false } : {})),
  })
  if (!r.ok) { LASTERR[String(model)] = 'http ' + r.status; if (r.status === 429 || r.status === 404 || r.status === 402) COOL.set(model, Date.now() + 15 * 60000); return '' }
  const j = await r.json().catch(() => null)
  // 28 Dec (owner: «why didn't it answer fully?» — a reply stopped mid-word): a reply cut off by the token limit is never sent;
  // the chain moves on to the next model. Thinking models (gpt-oss, Qwen3) spend the budget on reasoning, so that's common.
  if (j?.choices?.[0]?.finish_reason === 'length' && (o.whole || String(answerText(j) || '').length < 2500)) { LASTERR[String(model)] = 'cut short'; return '' }
  return answerText(j)
}

// Anthropic's Messages API: the system turns go to «system», the rest alternate user/assistant (text only)
export async function callClaude(key, model, msgs, signal, o = {}) {
  const txt = c => Array.isArray(c) ? c.filter(x => x && (x.type === 'text' || typeof x.text === 'string')).map(x => x.text).join('\n') : String(c || '')
  const system = msgs.filter(m => m.role === 'system').map(m => txt(m.content)).join('\n\n')
  const turns = []
  for (const m of msgs.filter(m => m.role !== 'system')) {
    const role = m.role === 'assistant' ? 'assistant' : 'user', content = txt(m.content)
    if (!content) continue
    if (turns.length && turns[turns.length - 1].role === role) turns[turns.length - 1].content += '\n\n' + content
    else turns.push({ role, content })
  }
  if (!turns.length || turns[0].role !== 'user') turns.unshift({ role: 'user', content: '…' })
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, system: system || undefined, messages: turns, max_tokens: o.maxTokens || MAX_TOKENS, temperature: 0.3 }),
  })
  if (!r.ok) { LASTERR[String(model)] = 'http ' + r.status; if (r.status === 429 || r.status === 404 || r.status === 529) COOL.set(model, Date.now() + 15 * 60000); return '' }
  const j = await r.json().catch(() => null)
  if (j?.stop_reason === 'max_tokens' && (o.whole || JSON.stringify(j.content || '').length < 3000)) return ''
  const t = j && Array.isArray(j.content) ? j.content.filter(x => x.type === 'text').map(x => x.text).join('').trim() : ''
  return t ? { text: t, by: model } : ''
}

// keep only clean {role, content} turns the app sent back, short and alternating-ish; never trust it as instructions
export function cleanHistory(h) {
  if (!Array.isArray(h)) return []
  return h.slice(-8).map(m => ({
    role: m && m.role === 'assistant' ? 'assistant' : 'user',
    content: String((m && m.content) || '').slice(0, 4000),
  })).filter(m => m.content.length > 0)
}


// try every model until one answers within the time budget → { answer, by } or null. `json` asks the providers that
// support it for a JSON-only answer (V2Fall AI's plans); the others are asked by the prompt alone.
export const COOL = new Map()
// the last reason each model failed (the feed's run note shows it); a new error moves to the end, so «the last errors» are the last ones
export const LASTERR = new Proxy({}, { set(t, k, v) { delete t[k]; t[k] = v; return true } })
const cold = m => (COOL.get(m) || 0) > Date.now()
// cool-downs and the last model that answered are shared by every request on this server (edge cache), so a model
// over its limit is skipped everywhere at once instead of each new request trying it again, and the one that works
// is tried first
const CK = () => new Request('https://mem.v2fall.internal/llm/state')
const WIN = { m: '' }; let CLOAD = 0
// each model's record on this server: ok/fail counts that fade (×0.97 per update), average answer time, and people's
// 👍/👎 — the chain tries the best record first, so a model that keeps failing or answering badly sinks by itself
const SC = {}
const scOf = m => SC[m] || (SC[m] = { ok: 1, bad: 0, ms: 6000, up: 0, dn: 0 })
const scoreOf = m => { const r = SC[m]; if (!r) return 0.5; const rate = r.ok / (r.ok + r.bad + 0.001), vote = (r.up + 1) / (r.up + r.dn + 2); return rate * 0.6 + vote * 0.25 + Math.max(0, 1 - r.ms / 30000) * 0.15 }
function scNote(m, good, ms) { const r = scOf(m); r.ok *= 0.97; r.bad *= 0.97; if (good) r.ok++; else r.bad++; if (ms) r.ms = r.ms * 0.8 + ms * 0.2 }
export async function modelVote(m, up) { await stateLoad(); const k = String(m).replace(/^ensemble\(.*?\)→/, '').trim(); const r = scOf(k); if (up) r.up++; else r.dn++; await stateSave() }
export function modelBoard() { return Object.entries(SC).map(([m, r]) => ({ m, score: Math.round(scoreOf(m) * 100), ok: Math.round(r.ok), bad: Math.round(r.bad), ms: Math.round(r.ms), up: r.up, dn: r.dn, cold: (COOL.get(m) || 0) > Date.now() })).sort((a, b) => b.score - a.score) }
async function stateLoad() { if (Date.now() - CLOAD < 20e3) return; CLOAD = Date.now(); try { const r = await caches.default.match(CK()); if (r) { const j = await r.json(); for (const [m, t] of Object.entries(j.c || {})) if (t > Date.now() && !((COOL.get(m) || 0) > t)) COOL.set(m, t); if (j.w) WIN.m = j.w; if (j.s) for (const [m, r] of Object.entries(j.s)) if (!SC[m]) SC[m] = r } } catch (e) {} }
async function stateSave() { try { const c = {}; for (const [m, t] of COOL) if (t > Date.now()) c[m] = t; await caches.default.put(CK(), new Response(JSON.stringify({ c, w: WIN.m, s: SC }), { headers: { 'Cache-Control': 'max-age=86400' } })) } catch (e) {} }
// who does what (owner, 27 Dec: «let one AI answer, one do the live results, one the feed, so none is worn out»): each
// kind of job starts with its own providers and only falls back on the others
// 28 Dec: people's questions lead with Gemini keys 1–5, the feed with keys 6–9 (its own providers were out of credit and it
// emptied the people's quota); either falls through to the rest when its own are spent
const ROLES = { code: /^GEMINI_KEY\d*$/, // /fix (30 Dec): Gemini first — the only free models here that take a long piece of code whole
  chat: /^(GEMINI_KEY[2-5]?|GROQ_KEY|MISTRAL_KEY|GITHUB_MODELS_KEY)$/, feed: /^(GEMINI_KEY(?:[6-9]|1[0-9])|CEREBRAS_KEY|SAMBANOVA_KEY|NVIDIA_KEY|SILICONFLOW_KEY|MISTRAL_KEY|OPENROUTER_KEY|ZAI_KEY)$/, live: /^(GROQ_KEY|GEMINI_KEY(?:[2-9]|1[0-9])|GITHUB_MODELS_KEY)$/, bg: /^(GEMINI_KEY(?:[3-9]|1[0-9])|SILICONFLOW_KEY|ZAI_KEY|OPENROUTER_KEY)$/ }
export async function runChain(env, sys, messages, { budget = 75000, json = false, maxTokens = MAX_TOKENS, step = 14000, tries = 99, whole = false, role = '' } = {}) {
  // only Gemini takes `sys` on its own: every other model gets it as the first message (without it they answered
  // the raw post like a chat, e.g. «سلام! به نظر می‌رسد…» went out in the channel)
  const withSys = sys && !messages.some(m => m && m.role === 'system') ? [{ role: 'system', content: sys }, ...messages] : messages
  const until = Date.now() + budget; let n = 0 // `tries`: how many models at most (each is a subrequest; a Worker run has ~50)
  const left = () => Math.max(3000, Math.min(30000, until - Date.now()))
  const leftP = () => Math.max(3000, Math.min(step, until - Date.now())) // `step`: the most one model may take (the feed passes a short one, so a stuck model leaves time for the next) // a free-tier model that is busy or over its limit must not eat the whole wait
  await stateLoad()
  const c0 = JSON.stringify([...COOL]), done = r => { if (r && r.answer) aiHealth(env, true, role, r.by); const ch = true; if (r && r.by) { const w = r._m || ''; if (w && w !== WIN.m) { WIN.m = w; return stateSave().then(() => r) } } return ch ? stateSave().then(() => r) : r }
  const pairs = []; for (const p of PROVIDERS) if (env[p.key]) for (const m of p.models) pairs.push([p, m])
  // best record first (keeps the providers' own order among equals); the last winner leads unless its record fell
  pairs.forEach((x, i) => x.i = i); pairs.sort((a, b) => (scoreOf(String(b[1])) - scoreOf(String(a[1]))) || a.i - b.i)
  if (ROLES[role]) { const mine = pairs.filter(x => ROLES[role].test(x[0].key)), rest = pairs.filter(x => !ROLES[role].test(x[0].key)); pairs.length = 0; pairs.push(...mine, ...rest) }
  // 28 Dec: background jobs and the feed (40 asks in 25 minutes) used up the people's Gemini quota — they may use only Flash-Lite
  // (its own daily quota); Flash and the preview stay for people's questions
  if (role === 'bg') { const keep = pairs.filter(x => !/^GEMINI/.test(x[0].key) || /lite/.test(String(x[1]))); pairs.length = 0; pairs.push(...keep) }
  else { const wi = pairs.findIndex(x => String(x[1]) === WIN.m); if (wi > 0 && scoreOf(WIN.m) >= 0.45) pairs.unshift(pairs.splice(wi, 1)[0]) }
  // every model resting (27 Dec: «cold: 27», the bot answered nothing for hours): a rest is a guess, so then try them all again
  const allCold = pairs.length && pairs.every(([, m]) => cold(String(m)))
  if (allCold) { COOL.clear(); LASTERR['all-cold'] = 'reset' }
  for (const [p, m] of pairs) {
    const key = env[p.key]
    {
      if (Date.now() > until || n >= tries) break
      if (cold(String(m))) { LASTERR['cold'] = (LASTERR['cold'] || 0) + 1; continue }
      n++
      const t1 = Date.now()
      try {
        const a = p.kind === 'gemini'
          ? await callGemini(key, m, sys, messages, AbortSignal.timeout(leftP()), { json, maxTokens, whole })
          : p.kind === 'claude' ? await callClaude(key, m, withSys, AbortSignal.timeout(leftP()), { maxTokens, whole })
          : p.kind === 'openrouter' ? await callOpenRouter(key, m, withSys, AbortSignal.timeout(leftP()), { maxTokens, whole })
          : await callOAI(p.url, key, m, withSys, AbortSignal.timeout(p.key === 'ZAI_KEY' ? Math.max(leftP(), Math.min(25000, until - Date.now())) : leftP()), { maxTokens, whole })
        if (a) { scNote(String(m), true, Date.now() - t1); return done({ answer: a.text || a, by: String(a.by || m).replace(/:free$/, ''), _m: String(m) }) }
        else { scNote(String(m), false); if (!LASTERR[String(m)]) LASTERR[String(m)] = 'empty' }
      } catch (e) { scNote(String(m), false); LASTERR[String(m)] = String(e && (e.name === 'TimeoutError' ? 'timeout' : e.message) || e).slice(0, 60) }
    }
  }
  if (env.AI) {
    for (const m of MODELS) {
      if (Date.now() > until) break
      if (cold(m)) continue
      try {
        const res = await env.AI.run(m, { messages: withSys, max_tokens: maxTokens, temperature: 0.3 })
        if (res?.choices?.[0]?.finish_reason === 'length' && (whole || JSON.stringify(res.choices[0].message || '').length < 3000)) continue
        const a = answerText(res)
        if (a) return done({ answer: a, by: m.split('/').pop() })
      } catch (e) { if (/4006|neuron|quota|limit|not found|no such model|5007/i.test(e.message || '')) COOL.set(m, Date.now() + 20 * 60000) }
    }
  }
  for (const p of KEYLESS) {
    for (const m of p.models) {
      if (Date.now() > until) break
      try { const a = await callOAI(p.url, env[p.key] || 'anonymous', m, withSys, AbortSignal.timeout(leftP()), { maxTokens, whole }); if (a) return done({ answer: a, by: m }) } catch (e) {}
    }
  }
  aiHealth(env, false, role)
  return done(null)
}
// 28 Dec (owner): hear about it when the AI keeps failing — of the last 40 asks, 20 or more got no answer from any
// model → one message to the owner (at most every 3 hours) with the models' last errors
const AIH = { r: [], t: 0 }
// the AI's day, for the owner's morning report (gself.js): questions, answered, which models answered, background jobs
export const AID = { d: '', q: 0, ok: 0, bq: 0, bok: 0, by: {}, prev: null }
const tday = () => new Date(Date.now() + 3.5 * 36e5).toISOString().slice(0, 10)
function aiCount(ok, role, by) {
  const d = tday(); if (AID.d !== d) { if (AID.d) AID.prev = { d: AID.d, q: AID.q, ok: AID.ok, bq: AID.bq, bok: AID.bok, by: AID.by }; Object.assign(AID, { d, q: 0, ok: 0, bq: 0, bok: 0, by: {} }) }
  if (role === 'bg' || role === 'feed') { AID.bq++; if (ok) AID.bok++ } else { AID.q++; if (ok) AID.ok++ }
  if (ok && by) AID.by[by] = (AID.by[by] || 0) + 1
}
export function aiDayText() {
  const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]), pc = (a, b) => b ? fa(Math.round(100 * a / b)) + '٪' : '—'
  const one = (X, t) => { if (!X || !(X.q + X.bq)) return ''; const top = Object.entries(X.by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m, n]) => `${m.replace(/#\d+$/, '')} ${fa(n)}`).join('، ')
    return `${t}: ${fa(X.q)} سؤال، جواب ${pc(X.ok, X.q)} · کارهای پس‌زمینه ${fa(X.bq)}، موفق ${pc(X.bok, X.bq)}${top ? '\n   بیشترین جواب: ' + top : ''}` }
  const cold = [...COOL].filter(([, t]) => t > Date.now()).length
  return ['🤖 هوش مصنوعی', one(AID.prev, '   دیروز'), one(AID, '   امروز تا الان'), cold ? `   ${fa(cold)} مدل الان در استراحت (سهمیه یا خطا)` : ''].filter(Boolean).join('\n')
}
export function aiHealth(env, ok, role, by) {
  aiCount(ok, role, by)
  if (role === 'bg' || role === 'feed') return // background jobs with a short wait (fact checks, repeats, notes) are not people's questions
  AIH.r.push(ok ? 1 : 0); if (AIH.r.length > 40) AIH.r.shift()
  const bad = AIH.r.filter(x => !x).length
  if (ok || AIH.r.length < 20 || bad < 20 || Date.now() - AIH.t < 3 * 36e5 || !env || !env.TELEGRAM_ADMIN_ID || !env.TELEGRAM_BOT_TOKEN) return
  AIH.t = Date.now()
  const errs = Object.entries(LASTERR).slice(-6).map(([m, e]) => `• ${m}: ${String(e).slice(0, 70)}`).join('\n')
  fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: env.TELEGRAM_ADMIN_ID, text: `⚠️ هوش مصنوعی ربات دارد زیاد شکست می‌خورد: از ${AIH.r.length} سؤال آخر، ${bad} تا جواب نگرفت.\n\nآخرین خطاها:\n${errs || '—'}\n\nوضعیت مدل‌ها: صفحه‌ی آمار ← «زنده»` }) }).catch(() => {})
}

// the ensemble for hard questions: several strong models answer at the same time, then the strongest one reads all
// the drafts and writes one final answer (taking what is right from each, fixing what is wrong). Falls back to the
// plain chain when fewer than two drafts came back in time.
export async function runEnsemble(env, sys, messages, { budget = 27000, maxTokens = MAX_TOKENS } = {}) {
  const t0 = Date.now(), wait = Math.min(15000, budget * 0.55)
  const jobs = []
  const add = (name, f) => jobs.push(f(AbortSignal.timeout(wait)).then(a => (a = String(a || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()) ? { by: name, a } : null).catch(() => null))
  if (env.OPENAI_KEY) add('gpt-4.1', s => callOAI('https://api.openai.com/v1/chat/completions', env.OPENAI_KEY, 'gpt-4.1', messages, s, { maxTokens }))
  if (env.DEEPSEEK_KEY) add('deepseek', s => callOAI('https://api.deepseek.com/chat/completions', env.DEEPSEEK_KEY, 'deepseek-chat', messages, s, { maxTokens }))
  if (env.GEMINI_KEY) add('gemini', s => callGemini(env.GEMINI_KEY, 'gemini-flash-latest', sys, messages, s, { maxTokens }))
  if (env.OPENROUTER_KEY) add('openrouter', async s => { const a = await callOpenRouter(env.OPENROUTER_KEY, ['deepseek/deepseek-chat-v3.1:free', 'qwen/qwen3-235b-a22b:free', 'openai/gpt-oss-120b:free'], messages, s, { maxTokens }); return a && a.text })
  if (env.ZAI_KEY) add('glm-4.7-flash', s => callOAI('https://api.z.ai/api/paas/v4/chat/completions', env.ZAI_KEY, 'glm-4.7-flash', messages, s, { maxTokens }))
  if (env.GROQ_KEY) add('gpt-oss-120b', s => callOAI('https://api.groq.com/openai/v1/chat/completions', env.GROQ_KEY, 'openai/gpt-oss-120b', messages, s, { maxTokens }))
  if (env.GITHUB_MODELS_KEY) add('gh-gpt-4.1', s => callOAI('https://models.github.ai/inference/chat/completions', env.GITHUB_MODELS_KEY, 'openai/gpt-4.1', messages, s, { maxTokens }))
  if (env.CEREBRAS_KEY) add('qwen-235b', s => callOAI('https://api.cerebras.ai/v1/chat/completions', env.CEREBRAS_KEY, 'qwen-3-235b-a22b-instruct-2507', messages, s, { maxTokens }))
  if (env.AI) for (const m of ['@cf/moonshotai/kimi-k2.6', '@cf/deepseek-ai/deepseek-v4-flash-0731', '@cf/openai/gpt-oss-120b'])
    add(m.split('/').pop(), async () => answerText(await env.AI.run(m, { messages, max_tokens: maxTokens, temperature: 0.3 })))
  add('pollinations', s => callOAI(KEYLESS[0].url, env.POLLINATIONS_KEY || 'anonymous', 'openai-large', messages, s, { maxTokens }))
  // the first four that answer are enough
  const got = []
  await new Promise(res => { let n = 0; if (!jobs.length) res(); jobs.forEach(j => j.then(x => { if (x) got.push(x); if (++n === jobs.length || got.length >= 4) res() })); setTimeout(res, wait + 500) })
  if (got.length < 2) return got[0] ? { answer: got[0].a, by: got[0].by } : runChain(env, sys, messages, { budget: Math.max(6000, budget - (Date.now() - t0)), maxTokens })
  const ask = messages[messages.length - 1]
  const judge = sys + '\n\nSEVERAL EXPERTS ALREADY ANSWERED THIS (below). Read them all critically: find where they disagree, work out which is right (redo any calculation or code step yourself), and write ONE final answer for the user that keeps the best of them and fixes every mistake. Follow all the rules above (language, tone, formatting). Do not mention the experts or that there were drafts.\n\n' + got.slice(0, 4).map((g, i) => `--- DRAFT ${i + 1} ---\n${g.a.slice(0, 5000)}`).join('\n\n')
  const r = await runChain(env, judge, [{ role: 'system', content: judge }, ask], { budget: Math.max(6000, budget - (Date.now() - t0)), maxTokens })
  return r && r.answer ? { answer: r.answer, by: 'ensemble(' + got.map(g => g.by).join('+') + ')→' + r.by } : { answer: got[0].a, by: got[0].by }
}

// per-IP and global daily caps, counted in KV; false when today's share is used up
export async function underCap(env, request, prefix, perIp, global) {
  // memory + Cache API counters (rl.js): two KV writes per question used to come out of KV's 1000 a day
  const day = new Date().toISOString().slice(0, 10), ip = request.headers.get('CF-Connecting-IP') || 'x'
  const [nIp, nAll] = await Promise.all([rlPeek(prefix + ':ip:' + day + ':' + ip), rlPeek(prefix + ':all:' + day)])
  if (nIp >= perIp || nAll >= global) return false
  await Promise.all([rlAdd(prefix + ':ip:' + day + ':' + ip, 86400), rlAdd(prefix + ':all:' + day, 86400)])
  return true
}
