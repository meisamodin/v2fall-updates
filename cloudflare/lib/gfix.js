// Owner-only code fixes (round 42): the owner asks «/fix <what is wrong>» (or taps «🔧 پیشنهاد اصلاح» under a
// self-healing note); the AI reads the bot's own code on GitHub and proposes a small patch. It is opened as a pull
// request on a new branch, tested by GitHub (syntax and loading of every bot file), and merged ONLY when the owner
// presses «ادغام». Only files under cloudflare/ can be touched; nothing is ever merged by itself.
import { FS } from './feed.js'
import { runChain } from './llm.js'
const REPO = 'meisamodin/v2fall-updates'
const call = async (env, method, body) => { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
async function gh(env, path, method = 'GET', body) {
  const r = await fetch('https://api.github.com/repos/' + REPO + path, { method, headers: { Authorization: 'Bearer ' + env.GH_FIX_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'v2fall-bot', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000) })
  const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch (e) {}
  if (!r.ok) throw new Error('GitHub ' + r.status + ' ' + String((j && j.message) || t).slice(0, 120)); return j
}
async function secretOf(token) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('v2fall-tg:' + token))); return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('') }
export const hopVia = (env, origin) => async p => { await fetch((origin || 'https://dl.v2fall.com') + '/tg/fix', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Job': await secretOf(env.TELEGRAM_BOT_TOKEN) }, body: JSON.stringify(p), signal: AbortSignal.timeout(8000) }) }
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/\n/g, '')), c => c.charCodeAt(0)))
const b64e = s => { const b = new TextEncoder().encode(s); let x = ''; for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(x) }
// the parts of a big file that matter: lines with the words of the problem, with context around them
function excerpt(src, words, max = 26000) {
  if (src.length <= max) return src
  const L = src.split('\n'), keep = new Set()
  L.forEach((l, i) => { if (words.some(w => w.length > 3 && l.includes(w))) for (let k = Math.max(0, i - 25); k < Math.min(L.length, i + 25); k++) keep.add(k) })
  let out = '', last = -2; for (const i of [...keep].sort((a, b) => a - b)) { if (i !== last + 1) out += `\n… (line ${i + 1}) …\n`; out += L[i] + '\n'; last = i; if (out.length > max) break }
  return out || src.slice(0, max)
}
export async function fixStart(env, chat, ask, hop) {
  if (!env.GH_FIX_TOKEN) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 برای این کار یک کلید گیت‌هاب لازم است (یک‌بار):\n\ngithub.com › Settings › Developer settings › Fine-grained tokens › Generate\n• Repository access: فقط v2fall-updates\n• Permissions: Contents = Read and write، Pull requests = Read and write\n\nبعد در مخزن v2fall-updates › Settings › Secrets › Actions با اسم GH_FIX_TOKEN بگذارش (مقدارش را در چت نفرست).' })
  ask = String(ask || '').trim(); if (ask.length < 6) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 بنویس چه چیزی خراب است، مثلاً:\n/fix پست روزانه‌ی هوا ساعت ۷ نیامد\n/fix دستور قیمت طلا جواب نمی‌دهد' })
  await call(env, 'sendMessage', { chat_id: chat, text: '🔧 دارم کد خودم را می‌خوانم و دنبال علت می‌گردم… (تا ۲ دقیقه)' })
  // recent errors as evidence
  let errs = ''; try { const d = env.STATS; if (d && d.prepare) errs = ((await d.prepare('SELECT w, m FROM botlog WHERE t > ? ORDER BY t DESC LIMIT 8').bind(Date.now() - 864e5).all()).results || []).map(x => x.w + ': ' + String(x.m).slice(0, 300)).join('\n') } catch (e) {}
  const tree = (await gh(env, '/git/trees/main?recursive=1')).tree.filter(x => x.type === 'blob' && /^cloudflare\/(lib|functions)\/.+\.js$/.test(x.path)).map(x => x.path)
  const pick = await runChain(env, 'Pick the source files most likely to contain the bug. Answer JSON only: {"files":["path",...]} with 1-3 paths from the list.', [{ role: 'user', content: 'PROBLEM: ' + ask + '\nRECENT ERRORS:\n' + errs.slice(0, 2500) + '\nFILES:\n' + tree.join('\n') }], { maxTokens: 200, tries: 10, budget: 14000 }).catch(() => null)
  let files = []; try { files = JSON.parse(String(pick.answer).match(/\{[\s\S]*\}/)[0]).files.filter(f => tree.includes(f)).slice(0, 3) } catch (e) {}
  if (!files.length) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 نتوانستم بفهمم کدام بخش کد مربوط است؛ دقیق‌تر بنویس (اسم دستور یا بخش).' })
  const words = (ask + ' ' + errs).match(/[A-Za-z_][A-Za-z0-9_]{3,}/g) || []
  await FS(env).put('fix:ctx:' + chat, JSON.stringify({ ask, errs: errs.slice(0, 3000), files, words: words.slice(0, 40) }), { expirationTtl: 3600 })
  if (hop) return hop({ stage: 2, chat })
  return fixPlan(env, chat)
}
export async function fixPlan(env, chat, hop) {
  const cx = JSON.parse(await FS(env).get('fix:ctx:' + chat) || 'null'); if (!cx) return
  const { ask, errs, files, words } = cx
  const srcs = {}; for (const f of files) { const j = await gh(env, '/contents/' + f + '?ref=main'); srcs[f] = { sha: j.sha, text: b64d(j.content) } }
  const sys = `You fix a bug in a Cloudflare Pages Functions Telegram bot (JavaScript, ES modules). Make the SMALLEST safe change.
Answer JSON only: {"summary":"<2-3 short Persian lines: the cause and the fix, for a non-programmer>","edits":[{"file":"<path>","find":"<exact text that appears ONCE in that file>","replace":"<new text>"}]}
Rules: at most 4 edits; "find" must be copied exactly from the file (a few whole lines); never remove safety checks, owner checks or filters; never add network calls to new hosts; no secrets in code. If you are not sure, return {"summary":"<why>","edits":[]}.`
  const user = 'PROBLEM: ' + ask + '\n\nRECENT ERRORS:\n' + errs.slice(0, 3000) + '\n\n' + files.map(f => `===== ${f} =====\n${excerpt(srcs[f].text, words)}`).join('\n\n')
  const r = await runChain(env, sys, [{ role: 'system', content: sys }, { role: 'user', content: user.slice(0, 60000) }], { maxTokens: 3000, tries: 8, budget: 22000, step: 20000 }).catch(() => null)
  let plan = null; try { plan = JSON.parse(String(r.answer).match(/\{[\s\S]*\}/)[0]) } catch (e) {}
  if (!plan) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 هوش مصنوعی پیشنهاد درستی نداد؛ کمی بعد دوباره امتحان کن یا دقیق‌تر بنویس.' })
  const edits = (plan.edits || []).filter(e => e && files.includes(e.file) && typeof e.find === 'string' && typeof e.replace === 'string' && e.find.length >= 10 && e.find !== e.replace).slice(0, 4)
  const out = {}; let bad = ''
  for (const e of edits) { const cur = out[e.file] ?? srcs[e.file].text, n = cur.split(e.find).length - 1; if (n !== 1) { bad = `«find» در ${e.file} ${n} بار پیدا شد`; break } out[e.file] = cur.replace(e.find, e.replace) }
  const size = edits.reduce((a, e) => a + e.find.length + e.replace.length, 0)
  if (!edits.length || bad || size > 12000) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 ' + String(plan.summary || '').slice(0, 600) + '\n\n' + (bad ? '⚠️ پیشنهاد قابل اعمال نبود (' + bad + ').' : !edits.length ? 'تغییری پیشنهاد نشد.' : '⚠️ تغییر خیلی بزرگ بود؛ امن نیست.') })
  // branch + commit + pull request
  const base = await gh(env, '/git/ref/heads/main'), br = 'botfix/' + Date.now().toString(36)
  await gh(env, '/git/refs', 'POST', { ref: 'refs/heads/' + br, sha: base.object.sha })
  for (const [f, text] of Object.entries(out)) await gh(env, '/contents/' + f, 'PUT', { message: 'bot fix: ' + ask.slice(0, 60), content: b64e(text), sha: srcs[f].sha, branch: br, committer: { name: 'odin', email: 'odin@users.noreply.github.com' } })
  const pr = await gh(env, '/pulls', 'POST', { title: '🔧 ' + ask.slice(0, 80), head: br, base: 'main', body: 'پیشنهاد اصلاح ربات (از /fix صاحب ربات)\n\n' + String(plan.summary || '') + '\n\nفقط با تأیید صاحب ربات ادغام می‌شود.' })
  const diff = edits.map(e => `📄 ${e.file.replace('cloudflare/', '')}\n− ${e.find.trim().split('\n').slice(0, 4).join('\n− ').slice(0, 300)}\n+ ${e.replace.trim().split('\n').slice(0, 4).join('\n+ ').slice(0, 300)}`).join('\n\n')
  await FS(env).put('fix:pr:' + pr.number, JSON.stringify({ sha: pr.head.sha, br }), { expirationTtl: 7 * 86400 })
  return call(env, 'sendMessage', { chat_id: chat, text: `🔧 پیشنهاد اصلاح #${pr.number}\n\n${String(plan.summary || '').slice(0, 700)}\n\n${diff.slice(0, 2200)}\n\nگیت‌هاب الان تستش می‌کند (۱–۲ دقیقه). بعد «ادغام» را بزن تا روی ربات برود؛ تا نزنی هیچ چیز عوض نمی‌شود.`, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: '✅ ادغام و اجرا', callback_data: 'fx:m:' + pr.number }, { text: '✖️ بستن', callback_data: 'fx:c:' + pr.number }], [{ text: '👀 دیدن در گیت‌هاب', url: pr.html_url }]] } })
}
export async function fixCb(env, c) {
  if (!/^fx:/.test(c.data || '')) return false
  const ans = (t, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t, show_alert: !!alert })
  if (String(c.from.id) !== String(env.TELEGRAM_ADMIN_ID || '')) { await ans('فقط صاحب ربات.', true); return true }
  const [, a, n] = c.data.split(':')
  try {
    if (a === 's') { const t = await FS(env).get('heal:last'); await ans('🔧 شروع شد؛ نتیجه را همین‌جا می‌فرستم.'); if (t) await fixStart(env, c.message.chat.id, 'خودترمیمی این مشکل را دید و نتوانست درستش کند: ' + t, hopVia(env)); return true }
    if (a === 'c') { await gh(env, '/pulls/' + n, 'PATCH', { state: 'closed' }); await ans('بسته شد'); await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true }
    if (a === 'm') {
      const pr = await gh(env, '/pulls/' + n); if (pr.state !== 'open') { await ans('این پیشنهاد دیگر باز نیست', true); return true }
      const runs = await gh(env, '/commits/' + pr.head.sha + '/check-runs'), l = (runs.check_runs || []).filter(x => /bot code check/i.test(x.name))
      if (!l.length || l.some(x => x.status !== 'completed')) { await ans('⏳ تست گیت‌هاب هنوز تمام نشده؛ یک دقیقه‌ی دیگر دوباره بزن.', true); return true }
      if (l.some(x => x.conclusion !== 'success')) { await ans('❌ تست گیت‌هاب رد شد؛ این پیشنهاد ادغام نمی‌شود. «بستن» را بزن و دوباره /fix بنویس.', true); return true }
      await gh(env, '/pulls/' + n + '/merge', 'PUT', { merge_method: 'squash', commit_title: '🔧 ' + pr.title.replace(/^🔧\s*/, '') + ' (bot fix #' + n + ', approved by owner)' })
      await gh(env, '/git/refs/heads/' + pr.head.ref, 'DELETE').catch(() => {})
      await ans('✅ ادغام شد؛ تا چند دقیقه روی ربات می‌رود.', true); await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true
    }
  } catch (e) { await ans('خطا: ' + String(e.message || e).slice(0, 150), true) }
  return true
}
