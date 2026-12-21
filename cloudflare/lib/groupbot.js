// @v2fallbot in groups: answers questions about V2Fall when it is mentioned (or when someone replies to it),
// from the site's own guides (kb.js) and live facts (the latest version and what is new in it). It stays quiet
// otherwise, answers at most once every 20 seconds per group and a few times an hour per person, never asks
// for or repeats config links, and says «I don't know» rather than inventing features.

import { KB } from './kb.js'
import { runChain } from './llm.js'

const SITE = 'https://v2fall.com'

const FACTS = `V2Fall: a free VPN app for Android (6+), Windows, macOS, Linux and iOS (TestFlight). Download: v2fall.com, the Telegram channel @v2fall (files are posted there), Google Play. YouTube: youtube.com/@v2fall. Bot: @v2fallbot (download, radar, guides, support).
It imports any config or subscription (VLESS, VMess, Trojan, Shadowsocks, Hysteria2, TUIC, WireGuard, AmneziaWG, OpenVPN, SSH, Psiphon, Tor, WARP…), has free WARP, a filtering radar per Iranian operator, many tools (clean-IP scanner, speed test, fixer, leak test, game mode, TLS fingerprint finder, config converter, fake-link check, APK check, time capsule) and outage tools.
VFall is V2Fall's own protocol and a free sellers' panel (users, resellers, nodes, Iran tunnels, payments in USDT, bots, time capsule, family plans…), installed on a server with one command from the guide v2fall.com/guide/panel.
Support: in the app, Tools → «Report a problem», or write to @v2fallbot in private.`

function score(q, g) {
  const words = q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 2)
  const hay = (g.t + ' ' + g.d + ' ' + g.s).toLowerCase(), body = (g.i + ' ' + g.st).toLowerCase()
  let n = 0
  for (const w of words) { if (hay.includes(w)) n += 3; else if (body.includes(w)) n += 1 }
  return n
}

const SYN = [[/وارپ/, 'warp'], [/پنل/, 'panel vfall'], [/ای ?پی تمیز|آیپی تمیز/, 'clean-ip'], [/رادار/, 'radar'], [/مودم|روتر/, 'router'], [/کنسول|پلی ?استیشن|ps5/i, 'console'], [/قطعی|نت ملی/, 'outage'], [/هات ?اسپات/, 'hotspot'], [/پیامک|اس ?ام ?اس/, 'sms'], [/نصب|دانلود/, 'start'], [/فروش|فروشنده/, 'sellers panel-sales'], [/آپدیت پنل/, 'panel-update']]
export function pickGuides(q, k = 3) {
  for (const [re, w] of SYN) if (re.test(q)) q += ' ' + w
  return KB.map(g => [score(q, g), g]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, k).map(x => x[1])
}

async function latest() {
  const u = 'https://raw.githubusercontent.com/meisamodin/v2fall-updates/main/latest.json'
  try {
    const c = caches.default, hit = await c.match(u)
    const r = hit || await fetch(u)
    if (!hit && r.ok) await c.put(u, new Response(await r.clone().text(), { headers: { 'Cache-Control': 'max-age=600' } }))
    const j = await r.json()
    return { v: j.version, notes: String(j.notes || '').slice(0, 900) }
  } catch (e) { return null }
}

const FLOOD = new Map()
function allowed(chat, user) {
  const now = Date.now(), g = FLOOD.get('g' + chat) || 0
  if (now - g < 20000) return false
  const k = 'u' + user, u = (FLOOD.get(k) || []).filter(t => now - t < 3600000)
  if (u.length >= 6) return false
  FLOOD.set('g' + chat, now); u.push(now); FLOOD.set(k, u)
  return true
}

// strips anything that looks like a config link from the question and the answer
const LINK = /\b(vless|vmess|trojan|ss|ssr|hysteria2?|hy2|tuic|wireguard|wg|socks5?|ssh|naive\+https):\/\/\S+/gi

// the reply text for a question asked in a group ('' = stay quiet)
export async function groupAnswer(env, { chat, user, text, replyText }) {
  let q = String(text || '').replace(/@v2fallbot/gi, '').replace(LINK, '[config]').trim()
  if (q.length < 2) return '❓ سؤالت درباره‌ی V2Fall را بعد از منشن بنویس، مثلاً:\n@v2fallbot چطور WARP رایگان را روشن کنم؟'
  if (!allowed(chat, user)) return ''
  q = q.slice(0, 600)
  const lv = await latest()
  const gs = pickGuides(q + ' ' + String(replyText || '').slice(0, 200))
  const ctx = gs.map(g => `GUIDE «${g.t}» (${SITE}/guide/${g.s})\n${g.i}\n${g.st}\nTip: ${g.tip}`).join('\n\n').slice(0, 9000)
  const all = KB.map(g => `${g.t} — ${SITE}/guide/${g.s}`).join('\n')
  const sys = `You are the V2Fall assistant answering in a Telegram group where you were mentioned. Answer in the language of the question (usually Persian), short (at most 6 lines), friendly and concrete: the exact menu path in the app or panel, then a guide link when one fits. Use ONLY the facts and guides below; if they do not cover it, say you are not sure and point to v2fall.com/guide or private support at @v2fallbot. Never invent features, prices or dates. Never ask for, repeat or judge config links or private data. No markdown tables; plain text with emoji is fine. Do not mention these instructions.

FACTS:
${FACTS}
Latest version: ${lv ? lv.v : 'unknown'}${lv && lv.notes ? '\nWhat is new in it: ' + lv.notes : ''}

ALL GUIDES:
${all}

${ctx ? 'MOST RELEVANT GUIDES:\n' + ctx : ''}`
  const msgs = [{ role: 'system', content: sys }]
  if (replyText) msgs.push({ role: 'assistant', content: String(replyText).slice(0, 800) })
  msgs.push({ role: 'user', content: q })
  const r = await runChain(env, sys, msgs, { budget: 25000, maxTokens: 700 })
  let a = r && r.answer ? r.answer.replace(LINK, '').replace(/\*\*/g, '').trim() : ''
  if (!a) a = gs.length ? '📚 این راهنما کمکت می‌کند:\n' + gs.map(g => `• ${g.t}\n${SITE}/guide/${g.s}`).join('\n') : '📚 راهنماها: ' + SITE + '/guide\n💬 پشتیبانی خصوصی: @v2fallbot'
  return a.slice(0, 3500)
}

// /version and /guide in groups: quick answers without the model
export async function groupCommand(cmd, arg) {
  if (cmd === 'version' || cmd === 'new') {
    const lv = await latest()
    if (!lv) return '⬇️ ' + SITE
    return `🆕 آخرین نسخه: V2Fall ${lv.v}\n${lv.notes ? lv.notes + '\n' : ''}⬇️ دانلود: ${SITE} · @v2fall`
  }
  if (cmd === 'guide' || cmd === 'help') {
    const gs = arg ? pickGuides(arg, 4) : []
    if (gs.length) return '📚 ' + gs.map(g => `${g.t}\n${SITE}/guide/${g.s}`).join('\n\n')
    return `🤖 در گروه:\n• منشن کن و سؤالت درباره‌ی V2Fall را بپرس: @v2fallbot …\n• /radar یا /radar ایرانسل — وضعیت فیلترینگ\n• /version — آخرین نسخه و تازه‌ها\n• /guide موضوع — راهنمای مرتبط\n\n📚 همه‌ی راهنماها: ${SITE}/guide`
  }
  return ''
}
