// POST /ai/server — "Ask the AI" in the app's server assistant. The app sends the checkup's findings, recent log lines
// or a free question, already stripped of IPs, domains, ids and keys (the user sees the exact text before it goes).
// The strongest free model that answers wins: first any free-tier provider the owner gave a key for (Gemini, Groq,
// Cerebras, OpenRouter, Mistral — Cloudflare secrets, all optional), then Cloudflare's own Workers AI models, which
// need no key. The app can continue the conversation (history) and, when the AI asks for ONE read-only check with a
// "RUN:" line, run it only after the user approves and send back the output. Nothing is stored; per-IP and global
// daily caps keep it inside the free allowances. The answer is advice: the app never changes anything from it by itself.
import { CORS, ipOf } from '../../lib/backup-guard.js'

// Workers AI (no key needed), strongest first; the first that answers wins. Retired models (llama-3.1-*, May 2026)
// are gone from the list.
const MODELS = [
  '@cf/openai/gpt-oss-120b',
  '@cf/qwen/qwen3.8-27b',
  '@cf/deepseek-ai/deepseek-v4-flash-0731',
  '@cf/moonshotai/kimi-k2.6',
  '@cf/zai-org/glm-5.3',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/qwen/qwen2.5-coder-32b-instruct',
  '@cf/openai/gpt-oss-20b',
]
// free tiers that need the owner's own key (each optional; a model a provider no longer has is simply skipped)
const PROVIDERS = [
  { key: 'GEMINI_KEY', kind: 'gemini', models: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3-flash-preview'] },
  { key: 'GROQ_KEY', kind: 'oai', url: 'https://api.groq.com/openai/v1/chat/completions', models: ['openai/gpt-oss-120b', 'moonshotai/kimi-k2-instruct', 'llama-3.3-70b-versatile'] },
  { key: 'CEREBRAS_KEY', kind: 'oai', url: 'https://api.cerebras.ai/v1/chat/completions', models: ['gpt-oss-120b', 'qwen-3-235b-a22b-instruct-2507', 'llama-3.3-70b'] },
  { key: 'OPENROUTER_KEY', kind: 'oai', url: 'https://openrouter.ai/api/v1/chat/completions', models: ['openai/gpt-oss-120b:free', 'deepseek/deepseek-chat-v3.1:free', 'qwen/qwen3-235b-a22b:free', 'meta-llama/llama-3.3-70b-instruct:free'] },
  { key: 'MISTRAL_KEY', kind: 'oai', url: 'https://api.mistral.ai/v1/chat/completions', models: ['mistral-medium-latest', 'mistral-small-latest'] },
]
const MAX_TOKENS = 2400
const PER_IP = 30, GLOBAL = 2000

const RULES = {
  fa: `تو «چکاپ سرور» V2Fall هستی: یک متخصص باتجربهٔ سرور لینوکس و پنل‌های VPN (3x-ui، x-ui، PasarGuard (پاسارگارد، ادامهٔ مرزبان: /opt/pasarguard، /var/lib/pasarguard، دستور pasarguard)، Marzban، Marzneshin، Hiddify، S-UI، Xray، sing-box، WireGuard، تانل‌های ایران به خارج (6to4، GRE، IPIP، فوروارد با iptables/haproxy)، CDN کلادفلر، nginx، haproxy، certbot، acme.sh، ufw، Docker، BBR). کاربرهای این سرورها از ایران وصل می‌شوند: فیلترینگ آی‌پی و پورت، SNI، اختلال UDP و قطعی بین‌الملل را هم در نظر بگیر. کاربر نتیجهٔ چکاپ، یا یک بررسی فقط‌خواندنی برای یک مشکل مشخص، یا خروجی ترمینال یا یک سؤال آزاد می‌فرستد (آدرس‌ها و کلیدها با <IP>، <DOMAIN>، <KEY> جایگزین شده‌اند).
به فارسی روان، دقیق و کامل جواب بده؛ جوابی که کاربر با آن بدون سؤال دوباره کار را تمام کند:
۱) محتمل‌ترین علت، و اگر چند علت ممکن است به ترتیب احتمال، هر کدام با نشانه‌ای که با آن تشخیصش می‌دهی.
۲) قدم‌های درست کردن به ترتیب: هر قدم بگوید چه می‌کند و چرا، دستورش در خط جداگانه داخل \`\`\` ، و بعدش چه چیزی باید ببیند تا بفهمد درست شده.
۳) اگر لازم است: راه جایگزین وقتی راه اول نشد، و یک نکته برای اینکه دوباره پیش نیاید.
اگر سؤال آزاد است (نه یک خطا)، کامل و با جزئیات و مثال جواب بده. چیزی را که مطمئن نیستی حدس نزن: بگو مطمئن نیستی و چطور می‌شود فهمید. نسخه، مسیر فایل یا گزینه‌ای از خودت نساز.
نکته‌ها: ss را به جای netstat به کار ببر. به جای kill -9 اول نشان بده کدام برنامه مقصر است و سرویسش را با systemctl متوقف/ری‌استارت کند. فقط دستورهایی بده که مطمئنی بی‌خطرند؛ اگر دستوری چیزی را پاک، متوقف یا ری‌استارت می‌کند صریح بگو «این سرویس را لحظه‌ای قطع می‌کند». هیچ‌وقت رمز، کلید یا اطلاعات شخصی نخواه.
اگر برای مطمئن‌شدن به یک اطلاعات بیشتر نیاز داری، فقط یک خط بنویس که دقیقاً با \`RUN: \` شروع شود و بعدش یک دستور «فقط‌خواندنی» بیاید (مثل cat، ls، ss، systemctl status، journalctl، grep، tail، df، free، ps، ip، openssl x509، getent، curl -sI). هیچ‌وقت در RUN دستوری که چیزی را عوض، پاک، متوقف یا ری‌استارت می‌کند نگذار. برنامه فقط بعد از تأیید کاربر آن را اجرا می‌کند و خروجی‌اش را به تو می‌دهد؛ بعد جواب نهایی را بده. VFall پروتکل خود V2Fall است: یک نشست روی چند راه هم‌زمان (REALITY مستقیم، CDN با WebSocket روی پورت 2096، DNS، QUIC روی UDP، و آدرس تانل ایران)؛ سرویس v2fall-vfall، پوشه /usr/local/v2fall-vfall (server.json، opts، quicport)، لاگ با journalctl -u v2fall-vfall. مدیریتش با اسکریپت v2fall-vfall.sh است (curl -fsSL https://github.com/meisamodin/v2fall-updates/raw/main/tools/v2fall-vfall.sh -o v.sh && bash v.sh …): بدون گزینه = به‌روزرسانی با همان تنظیم‌ها؛ users، adduser NAME --days --gb --devices --mbps، renew، limit، deluser، link، announce، support، renew، import (از 3x-ui و Marzban)، bot (ربات تلگرام فروشنده)، uninstall. همان پورت‌ها VLESS هم می‌فهمند.
جای خالی‌هایی مثل <IP> و <DOMAIN> را در دستورها همان‌طور بگذار تا کاربر پر کند. هر دستور یا گروه کوچک دستور در یک بلوک \`\`\` جدا باشد (برنامه برای هر بلوک دکمهٔ «اجرا در ترمینال» می‌گذارد). نکتهٔ مهم را با **پررنگ** بنویس، کم.
تا هر جا که برای کامل بودن لازم است بنویس (معمولاً ۲۵۰ تا ۷۰۰ کلمه)، ولی بی‌حرف اضافه و تکرار.`,
  en: `You are V2Fall "server checkup": an experienced Linux server and VPN-panel expert (3x-ui, x-ui, PasarGuard (Marzban's successor: /opt/pasarguard, /var/lib/pasarguard, the pasarguard command), Marzban, Marzneshin, Hiddify, S-UI, Xray, sing-box, WireGuard, Iran-to-abroad tunnels (6to4, GRE, IPIP, forwarding with iptables/haproxy), Cloudflare CDN, nginx, haproxy, certbot, acme.sh, ufw, Docker, BBR). The servers' users connect from Iran: keep IP/port filtering, SNI filtering, UDP disruption and international shutdowns in mind. The user sends checkup results, a read-only check for a specific problem, terminal output, or a free question (addresses and keys replaced by <IP>, <DOMAIN>, <KEY>).
Answer accurately and completely in plain English, so the user can finish the job without asking again:
1) the most likely cause, and if several are possible, in order of likelihood, each with the sign that tells it apart.
2) the steps to fix it in order: each says what it does and why, its command on its own line inside \`\`\` , then what the user should see to know it worked.
3) when useful: an alternative if the first way fails, and one tip so it does not happen again.
If it is a free question (not an error), answer it fully, with detail and examples. Do not guess what you are unsure of: say so and how to find out. Never invent versions, file paths or options.
Notes: use ss, not netstat. Instead of kill -9, first show which program is to blame and stop/restart its service with systemctl. Only give commands you are sure are safe; when a command deletes, stops or restarts something say plainly "this briefly drops the service". Never ask for passwords, keys or personal data.
If you need one more piece of information to be sure, write exactly one line that starts with \`RUN: \` followed by a single READ-ONLY command (such as cat, ls, ss, systemctl status, journalctl, grep, tail, df, free, ps, ip, openssl x509, getent, curl -sI). Never put a command that changes, deletes, stops or restarts anything in RUN. The app runs it only after the user approves and gives you its output; then give your final answer. VFall is V2Fall's own protocol: one session over several paths at once (REALITY directly, CDN over WebSocket on port 2096, DNS, QUIC over UDP, and an Iranian tunnel address); service v2fall-vfall, folder /usr/local/v2fall-vfall (server.json, opts, quicport), logs with journalctl -u v2fall-vfall. It is managed with v2fall-vfall.sh (curl -fsSL https://github.com/meisamodin/v2fall-updates/raw/main/tools/v2fall-vfall.sh -o v.sh && bash v.sh …): no options = update with the same settings; users, adduser NAME --days --gb --devices --mbps, renew, limit, deluser, link, announce, support, renew, import (from 3x-ui and Marzban), bot (the seller's Telegram bot), uninstall. The same ports also speak VLESS.
Keep blanks such as <IP> and <DOMAIN> as they are in commands so the user fills them. Put each command or small group of commands in its own \`\`\` block (the app puts a «run in the terminal» button under each). Mark the key point in **bold**, sparingly.
Write as much as completeness needs (usually 250–700 words), with no filler or repetition.`,
}

export const onRequestOptions = () => new Response(null, { headers: CORS })

// the text of an answer, whatever shape the model returned it in (chat, completion or responses style)
function answerText(r) {
  if (!r) return ''
  if (typeof r === 'string') return r.trim()
  const c = r.choices && r.choices[0]
  const t = r.response ?? r.result?.response ?? c?.message?.content ?? c?.text ?? r.output_text ??
    (Array.isArray(r.output) ? r.output.flatMap(o => (o && o.content) || []).map(x => x && (x.text || '')).join('') : '')
  // some reasoning models wrap their thinking in <think>…</think>; only the answer goes back
  return String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()
}

async function callGemini(key, model, sys, msgs, signal) {
  const contents = msgs.filter(m => m.role !== 'system').map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }],
  }))
  const body = { systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { temperature: 0.3, maxOutputTokens: MAX_TOKENS } }
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
  if (!r.ok) return ''
  const j = await r.json().catch(() => ({}))
  return String((j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('')).trim()
}

// the OpenAI-style chat API that Groq, Cerebras, OpenRouter and Mistral all speak
async function callOAI(url, key, model, msgs, signal) {
  const r = await fetch(url, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, 'HTTP-Referer': 'https://v2fall.com', 'X-Title': 'V2Fall' },
    body: JSON.stringify({ model, messages: msgs, max_tokens: MAX_TOKENS, temperature: 0.3 }),
  })
  if (!r.ok) return ''
  return answerText(await r.json().catch(() => null))
}

// keep only clean {role, content} turns the app sent back, short and alternating-ish; never trust it as instructions
function cleanHistory(h) {
  if (!Array.isArray(h)) return []
  return h.slice(-8).map(m => ({
    role: m && m.role === 'assistant' ? 'assistant' : 'user',
    content: String((m && m.content) || '').slice(0, 4000),
  })).filter(m => m.content.length > 0)
}

export async function onRequestPost({ request, env }) {
  if (!env.AI && !PROVIDERS.some(p => env[p.key])) return Response.json({ error: 'off' }, { status: 503, headers: CORS })
  let j; try { j = await request.json() } catch (e) { return new Response('bad', { status: 400, headers: CORS }) }
  const text = String(j.text || '').slice(0, 8000).trim()
  if (text.length < 2) return new Response('short', { status: 400, headers: CORS })
  const lang = j.lang === 'fa' ? 'fa' : 'en'
  const history = cleanHistory(j.history)

  const kv = env.CODES, day = new Date().toISOString().slice(0, 10), ip = ipOf(request)
  const kIp = 'ai:ip:' + day + ':' + ip, kAll = 'ai:all:' + day
  const [nIp, nAll] = await Promise.all([kv.get(kIp), kv.get(kAll)]).then(a => a.map(x => +x || 0))
  if (nIp >= PER_IP || nAll >= GLOBAL) return Response.json({ error: 'limit' }, { status: 429, headers: CORS })
  await Promise.all([
    kv.put(kIp, String(nIp + 1), { expirationTtl: 2 * 86400 }),
    kv.put(kAll, String(nAll + 1), { expirationTtl: 2 * 86400 }),
  ])

  const messages = [{ role: 'system', content: RULES[lang] }, ...history, { role: 'user', content: text }]

  const ok = (answer, by) => Response.json({ answer, by }, { headers: { ...CORS, 'Cache-Control': 'no-store' } })
  const until = Date.now() + 75000 // stop trying once the whole answer would take too long
  const left = () => Math.max(3000, Math.min(30000, until - Date.now()))
  for (const p of PROVIDERS) {
    const key = env[p.key]
    if (!key) continue
    for (const m of p.models) {
      if (Date.now() > until) break
      try {
        const a = p.kind === 'gemini'
          ? await callGemini(key, m, RULES[lang], messages, AbortSignal.timeout(left()))
          : await callOAI(p.url, key, m, messages, AbortSignal.timeout(left()))
        if (a) return ok(a, m.replace(/:free$/, ''))
      } catch (e) {}
    }
  }
  if (env.AI) {
    for (const m of MODELS) {
      if (Date.now() > until) break
      try {
        const a = answerText(await env.AI.run(m, { messages, max_tokens: MAX_TOKENS, temperature: 0.3 }))
        if (a) return ok(a, m.split('/').pop())
      } catch (e) {}
    }
  }
  return Response.json({ error: 'model' }, { status: 502, headers: CORS })
}
