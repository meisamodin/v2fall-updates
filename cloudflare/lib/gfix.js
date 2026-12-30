// Owner-only code fixes (round 42): the owner asks «/fix <what is wrong>» (or taps «🔧 پیشنهاد اصلاح» under a
// self-healing note); the AI reads the bot's own code on GitHub and proposes a small patch. It is opened as a pull
// request on a new branch, tested by GitHub (syntax and loading of every bot file), and merged ONLY when the owner
// presses «ادغام». Only files under cloudflare/ can be touched; nothing is ever merged by itself.
import { FS } from './feed.js'
import { runChain } from './llm.js'
const REPO = 'meisamodin/v2fall-updates'
// 29 Dec (owner: «ممکنه تا یه هفته محدود شی؛ کل گیت‌هاب رو بهش بده، فقط با مجوز خودم»): /fix reaches every project, not
// only the bot. Which one comes from the first words (or the bot by default); each has the files the AI may touch,
// its base branch and the GitHub test that must pass before «ادغام». Still: owner only, a proposal first, merged by him.
export const TARGETS = {
  b: { name: 'ربات V2Fall', repo: REPO, base: 'main', files: /^(cloudflare\/(lib|functions)\/.+\.js|cloudflare\/static\/.+\.html|bothost\/.+\.(mjs|py))$/, check: /bot code check/i, what: 'a Telegram bot on Node (JavaScript ES modules, Cloudflare Pages Functions style)' },
  a: { name: 'اپ اروان ودر', repo: 'meisamodin/arvan-weather', base: 'main', files: /^(index\.html|tools\.html|sw\.js|en\.json|manifest\.webmanifest|v2fall\/.+\.py|android\/app\/src\/main\/(java\/.+\.java|res\/(layout|xml|values)\/.+\.xml))$/, check: /app code check/i, what: 'a weather web app (one big index.html with many <script id=xN> blocks; Persian UI through T(fa,en)), its Android shell (Java) and its map maker (Python)', warn: '⚠️ اروان ودر بعد از ادغام خودکار منتشر می‌شود (آپدیت برای کاربرها).' },
  v: { name: 'اپ V2Fall', repo: 'meisamodin/v2fall', base: 'next-app-28', files: /^(?!.*(\.(png|jpg|jpeg|webp|gif|ico|ttf|otf|woff2?|jar|keystore|so|aar|zip)|\/build\/|node_modules)).+\.(kt|java|xml|dart|ts|tsx|js|json|md|gradle|kts|yml|yaml|html|css)$/, check: /./, noCheckOk: true, what: 'the V2Fall VPN app (branch next-app-28)', warn: 'ℹ️ اپ V2Fall با ادغام منتشر نمی‌شود؛ فقط روی شاخه‌ی next-app-28 می‌رود.' },
}
export function targetOf(ask) {
  const t = String(ask || '').trim()
  if (/^(?:اپ |برنامه‌ی |برنامه )?(?:اروان|آروان)(?: ?ودر)?|^arvan|^هواشناسی|^اپ هوا/i.test(t)) return 'a'
  if (/^(?:اپ|برنامه|اپلیکیشن)(?:‌ی| ی)? ?(?:وی ?تو ?فال|v2fall)|^v2fall app|^وی ?تو ?فال (?:اپ|اپلیکیشن|برنامه)/i.test(t)) return 'v'
  return 'b'
}
let CUR = TARGETS.b
const use = t => { CUR = TARGETS[t] || TARGETS.b; return CUR }
const call = async (env, method, body) => { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
async function gh(env, path, method = 'GET', body) {
  const r = await fetch('https://api.github.com/repos/' + CUR.repo + path, { method, headers: { Authorization: 'Bearer ' + env.GH_FIX_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'v2fall-bot', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000) })
  const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch (e) {}
  if (!r.ok) throw new Error('GitHub ' + r.status + ' ' + String((j && j.message) || t).slice(0, 120)); return j
}
async function secretOf(token) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('v2fall-tg:' + token))); return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('') }
export const hopVia = (env, origin) => async p => { await fetch((origin || 'https://dl.v2fall.com') + '/tg/fix', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Job': await secretOf(env.TELEGRAM_BOT_TOKEN) }, body: JSON.stringify(p), signal: AbortSignal.timeout(8000) }) }
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/\n/g, '')), c => c.charCodeAt(0)))
const b64e = s => { const b = new TextEncoder().encode(s); let x = ''; for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(x) }
// the parts of a big file that matter (30 Dec: Arvan's index.html is minified — a single line can hold a whole
// screen — so a line-based cut showed the AI nothing useful): windows of text around the words of the request,
// the windows holding the most different words first, merged, up to max characters
function excerpt(src, words, max = 30000) {
  if (src.length <= max) return src
  const W = [...new Set(words.filter(w => w.length > 2))].slice(0, 40), R = 1800, hits = []
  for (const w of W) { let i = -1, n = 0; while ((i = src.indexOf(w, i + 1)) >= 0 && n++ < 60) hits.push(i) }
  if (!hits.length) return src.slice(0, max)
  const win = [...new Set(hits.map(h => Math.floor(h / 600)))].map(b => { const a = Math.max(0, b * 600 - R), e = Math.min(src.length, b * 600 + 600 + R), t = src.slice(a, e); return { a, e, sc: W.filter(w => t.includes(w)).length + (W.some(w => w.length > 8 && t.includes(w)) ? 2 : 0) } }).sort((x, y) => y.sc - x.sc)
  const pick = []; let len = 0
  for (const w of win) { if (pick.some(p => w.a < p.e && w.e > p.a)) continue; pick.push(w); len += w.e - w.a; if (len > max) break }
  return pick.sort((x, y) => x.a - y.a).map(w => `\n… (char ${w.a}) …\n` + src.slice(w.a, w.e)).join('')
}
// what every change must respect, per project (owner's standing rules) and where things live — so the AI needs no
// one to explain the project each time
const GUIDE = {
  b: `PROJECT MAP (bot): functions/tg.js routes every Telegram update (private chat, groups, callbacks) to lib/*.js modules. Data: FS(env) from lib/feed.js is the key-value store (get/put with expirationTtl); env.STATS is SQLite (prepare/bind/all). Telegram calls: each module has call(env, method, body). Group switches live in lib/ghelp.js (new switches OFF by default) and their labels in lib/gi18n.js (English); help texts in lib/helpcenter.js and lib/gguide.js — a new command must be added there. Timed work: lib/gtick.js (every minute). AI: runChain(env, system, messages, opts) from lib/llm.js. Football: lib/gfoot.js, predictions lib/gpredict.js, pictures lib/gcards.js (SVG). Channel feed: lib/feed.js. Weather: lib/groupbot.js, lib/gwxradar.js.
RULES: all user-facing text Persian (Persian digits via fa()); reports go to admins and the owner; never identify faces; the creator is @meisam_odin; never name news sources in answers; the bot supports no club (use Esteghlal in examples); no goal clips; no insults or mockery of the Leader; no drug doses or how-to; owner (TELEGRAM_ADMIN_ID) and @The_ato (393387900) have no limits; never weaken spam, porn or owner checks.`,
  a: `PROJECT MAP (Arvan Weather): index.html is the whole app — many <script id=xN> blocks, minified lines; UI text through T('فارسی','English'); settings object S saved by saveS(); data D (D.current, D.hourly, D.daily); storage LS.get/LS.set ('aw.' keys); charts through chart({n,step,h,series,xl}); the forecast tab renderFc(), the daily chart dChartCard(). Do NOT touch const VERSION or const NEWS — the bot raises the version and writes the update note itself after your edits. tools.html = tools (prayer times, calendar, qibla). android/ = the Java shell (widgets WxWidget*.java, background WxJob.java). v2fall/*.py = the map maker (runs on GitHub Actions).
RULES: Persian first, English through T(); two-part or three-part versions; no AGPL code; keep everything working offline-first; never mention other weather sites in the UI.`,
  v: `PROJECT (V2Fall VPN app, branch next-app-28). RULES: never mention ArvanCloud; no Luri/Kurdish; two-part version numbers; no AGPL code; no Starlink, phone relays, PPTP or free public configs; each user-visible feature also on the site in 4 languages, guides in fa/en; check existing code before building — many features already exist.`
}
export async function fixStart(env, chat, ask, hop) {
  if (!env.GH_FIX_TOKEN) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 برای این کار یک کلید گیت‌هاب لازم است (یک‌بار):\n\ngithub.com › Settings › Developer settings › Fine-grained tokens › Generate\n• Repository access: فقط v2fall-updates\n• Permissions: Contents = Read and write، Pull requests = Read and write\n\nبعد در مخزن v2fall-updates › Settings › Secrets › Actions با اسم GH_FIX_TOKEN بگذارش (مقدارش را در چت نفرست).' })
  ask = String(ask || '').trim(); if (ask.length < 6) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 بنویس چه چیزی خراب است یا چه قابلیتی بیاید، مثلاً:\n/fix پست روزانه‌ی هوا ساعت ۷ نیامد\n/fix قابلیت فلان را به ربات بیار\n/fix اروان: در «نمودار روزانه» …\n/fix اپ وی تو فال: …\n\nاسم بخش یا متنی که روی صفحه می‌بینی را داخل «» بنویس تا زودتر پیدا شود.' })
  const tk = targetOf(ask); use(tk)
  await call(env, 'sendMessage', { chat_id: chat, text: `🔧 دارم کد ${CUR.name} را می‌خوانم و دنبال علت می‌گردم… (تا ۲ دقیقه)` })
  // recent errors as evidence
  let errs = ''; try { const d = env.STATS; if (d && d.prepare) errs = ((await d.prepare('SELECT w, m FROM botlog WHERE t > ? ORDER BY t DESC LIMIT 8').bind(Date.now() - 864e5).all()).results || []).map(x => x.w + ': ' + String(x.m).slice(0, 300)).join('\n') } catch (e) {}
  const tree = (await gh(env, '/git/trees/' + CUR.base + '?recursive=1')).tree.filter(x => x.type === 'blob' && CUR.files.test(x.path) && (x.size || 0) < 2.5e6).map(x => x.path).slice(0, 900)
  const pick = await runChain(env, 'Pick the source files most likely to contain the bug or to need the change, and the exact strings to search for in them (function names, ids, Persian UI words as they would appear in code). Answer JSON only: {"files":["path",...],"terms":["..."]} with 1-3 paths from the list and up to 12 terms.\n' + (GUIDE[tk] || ''), [{ role: 'user', content: 'PROBLEM: ' + ask + '\nRECENT ERRORS:\n' + errs.slice(0, 2500) + '\nFILES:\n' + tree.join('\n') }], { maxTokens: 300, tries: 10, budget: 20000, role: 'code' }).catch(() => null)
  let files = [], terms = []; try { const pj = JSON.parse(String(pick.answer).match(/\{[\s\S]*\}/)[0]); files = pj.files.filter(f => tree.includes(f)).slice(0, 3); terms = (pj.terms || []).filter(x => typeof x === 'string' && x.length > 2).slice(0, 12) } catch (e) {}
  if (!files.length) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 نتوانستم بفهمم کدام بخش کد مربوط است؛ دقیق‌تر بنویس (اسم دستور یا بخش).' })
  // the words to look for in big files: code names, and Persian words too (the apps' texts are Persian)
  const words = [...terms, ...(ask.match(/«([^»]{3,40})»/g) || []).map(x => x.slice(1, -1)), ...((ask + ' ' + errs).match(/[A-Za-z_][A-Za-z0-9_]{3,}|[\u0600-\u06FF\u200c]{3,}/g) || [])]
  await FS(env).put('fix:ctx:' + chat, JSON.stringify({ ask, errs: errs.slice(0, 3000), files, words: words.slice(0, 50), tk, feat: /بیار|اضافه کن|بساز|قابلیت|امکان|ویژگی|اضافه شود|feature|\badd\b/i.test(ask) ? 1 : 0 }), { expirationTtl: 3600 })
  if (hop) return hop({ stage: 2, chat })
  return fixPlan(env, chat)
}
export async function fixPlan(env, chat, hop) {
  const cx = JSON.parse(await FS(env).get('fix:ctx:' + chat) || 'null'); if (!cx) return
  const { ask, errs, files, words, feat } = cx; use(cx.tk || 'b')
  const MAXE = feat ? 10 : 4, MAXS = feat ? 40000 : 12000
  const srcs = {}; for (const f of files) { const j = await gh(env, '/contents/' + f + '?ref=' + CUR.base); srcs[f] = { sha: j.sha, text: b64d(j.content) } }
  const sys = `${feat ? `You add the feature the owner asked for to ${CUR.what} — complete and working, wired into the places it must appear (commands, help texts, switches, version notes), in the project's style.` : `You fix a bug or make a small change the owner asked for in ${CUR.what}. Make the SMALLEST safe change.`}
${GUIDE[cx.tk || 'b'] || ''}
Answer JSON only: {"summary":"<2-3 short Persian lines: the cause and the fix, for a non-programmer>","edits":[{"file":"<path>","find":"<exact text that appears ONCE in that file>","replace":"<new text>"}]}
Rules: at most ${MAXE} edits; "find" must be copied character for character from the code shown (it may be part of a long line — 40 to 400 characters is best, unique in the file); a NEW file: {"file":"<new path>","find":"","replace":"<whole file>"}; never remove safety checks, owner checks or filters; never add network calls to new hosts; no secrets in code. If you are not sure, return {"summary":"<why>","edits":[]}.`
  const user = 'PROBLEM: ' + ask + '\n\nRECENT ERRORS:\n' + errs.slice(0, 3000) + '\n\n' + files.map(f => `===== ${f} =====\n${excerpt(srcs[f].text, words)}`).join('\n\n')
  const msgs = [{ role: 'system', content: sys }, { role: 'user', content: user.slice(0, 70000) }]
  let plan = null, edits = [], out = {}, bad = '', size = 0, why = ''
  for (let attempt = 0; attempt < 2; attempt++) { // a second try told why the first did not apply
    const r = await runChain(env, sys, msgs, { maxTokens: feat ? 8000 : 4000, tries: 8, budget: feat ? 60000 : 40000, step: 30000, role: 'code' }).catch(() => null)
    plan = null; try { plan = JSON.parse(String(r.answer).match(/\{[\s\S]*\}/)[0]) } catch (e) {}
    if (!plan) continue
    const isNew = e => e.find === '' && !srcs[e.file] && CUR.files.test(e.file) && !/\.\./.test(e.file)
    // 30 Dec: the AI's edits came back unusable twice with no word why — paths written another way, «search»/«old»
    // instead of «find», an empty list. Normalise what can be, and remember why the rest were dropped
    const raw = Array.isArray(plan.edits) ? plan.edits : Array.isArray(plan.changes) ? plan.changes : []
    for (const e of raw) if (e) { if (typeof e.find !== 'string') e.find = e.search ?? e.old ?? e.from ?? e.original; if (typeof e.replace !== 'string') e.replace = e.new ?? e.to ?? e.replacement ?? e.with; e.file = String(e.file || e.path || (files.length === 1 ? files[0] : '')).replace(/^\.?\/+/, '').replace(/^[\w-]+\/[\w-]+\/(?:blob\/[\w-]+\/)?/, m => files.includes(String(e.file).slice(m.length)) ? '' : m) }
    why = `${raw.length} تغییر برگشت` + (raw.length ? '؛ ' + raw.slice(0, 3).map(e => !e ? 'خالی' : !files.includes(e.file) && !(e.find === '' && CUR.files.test(e.file)) ? `فایل «${String(e.file).slice(0, 40)}» جزو فایل‌های خوانده‌شده نبود` : typeof e.find !== 'string' || typeof e.replace !== 'string' ? 'find/replace نداشت' : e.find.length < 10 && e.find !== '' ? 'find خیلی کوتاه بود' : e.find === e.replace ? 'find و replace یکی بود' : 'سالم').join('، ') : '')
    await FS(env).put('fix:last', JSON.stringify({ at: Date.now(), files, answer: String(r && r.answer || '').slice(0, 20000) }), { expirationTtl: 3 * 86400 })
    edits = raw.filter(e => e && typeof e.find === 'string' && typeof e.replace === 'string' && e.find !== e.replace && ((files.includes(e.file) && e.find.length >= 10) || isNew(e))).slice(0, MAXE)
    out = {}; bad = ''
    for (const e of edits) { if (isNew(e)) { out[e.file] = e.replace; continue } const cur = out[e.file] ?? srcs[e.file].text, n = cur.split(e.find).length - 1; if (n !== 1) { bad = `«find» در ${e.file} ${n} بار پیدا شد`; break } out[e.file] = cur.replace(e.find, e.replace) }
    size = edits.reduce((a, e) => a + e.find.length + e.replace.length, 0)
    if (edits.length && !bad && size <= MAXS) break
    msgs.push({ role: 'assistant', content: String(r && r.answer || '').slice(0, 6000) }, { role: 'user', content: bad ? `That edit did not apply: the "find" text of one edit was found ${bad.match(/(\d+) بار/) ? bad.match(/(\d+) بار/)[1] : 'not exactly'} times. Copy "find" character for character from the code shown, long enough to be unique. Answer the full JSON again.` : !edits.length ? 'No usable edit came back. Look at the code shown again and give the edits (JSON only).' : `Too big (${size} characters, the limit is ${MAXS}). Make it smaller.` })
  }
  if (!plan) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 هوش مصنوعی پیشنهاد درستی نداد؛ کمی بعد دوباره امتحان کن یا دقیق‌تر بنویس.' })
  if (!edits.length || bad || size > MAXS) return call(env, 'sendMessage', { chat_id: chat, text: '🔧 ' + String(plan.summary || '').slice(0, 600) + '\n\n' + (bad ? '⚠️ پیشنهاد قابل اعمال نبود (' + bad + ').' : !edits.length ? 'تغییری پیشنهاد نشد (' + why + '؛ فایل‌ها: ' + files.join('، ') + ').' : '⚠️ تغییر خیلی بزرگ بود؛ امن نیست.') })
  // Arvan Weather: the version goes up one step and the update note is the summary (the AI is told not to)
  if (CUR === TARGETS.a && out['index.html']) {
    const vm = /const VERSION='(\d+)\.(\d+)\.(\d+)';/.exec(out['index.html'])
    if (vm) { const nv = `${vm[1]}.${vm[2]}.${+vm[3] + 1}`, note = String(plan.summary || ask).replace(/\s+/g, ' ').slice(0, 220).replace(/\\/g, '').replace(/'/g, '’')
      out['index.html'] = out['index.html'].replace(vm[0], `const VERSION='${nv}';`).replace(/const NEWS=\{/, `const NEWS={'${nv}':[T('🔧 ${note}','🔧 Fix: ${note.replace(/[^\x20-\x7e]/g, '').trim() || 'improvements'}')],`) }
  }
  // branch + commit + pull request
  const base = await gh(env, '/git/ref/heads/' + CUR.base), br = 'botfix/' + Date.now().toString(36)
  await gh(env, '/git/refs', 'POST', { ref: 'refs/heads/' + br, sha: base.object.sha })
  for (const [f, text] of Object.entries(out)) await gh(env, '/contents/' + f, 'PUT', { message: (feat ? 'bot feature: ' : 'bot fix: ') + ask.slice(0, 60), content: b64e(text), ...(srcs[f] ? { sha: srcs[f].sha } : {}), branch: br, committer: { name: 'odin', email: 'odin@users.noreply.github.com' } })
  const pr = await gh(env, '/pulls', 'POST', { title: '🔧 ' + ask.slice(0, 80), head: br, base: CUR.base, body: 'پیشنهاد اصلاح ربات (از /fix صاحب ربات)\n\n' + String(plan.summary || '') + '\n\nفقط با تأیید صاحب ربات ادغام می‌شود.' })
  const diff = edits.map(e => `📄 ${e.file.replace('cloudflare/', '')}\n− ${e.find.trim().split('\n').slice(0, 4).join('\n− ').slice(0, 300)}\n+ ${e.replace.trim().split('\n').slice(0, 4).join('\n+ ').slice(0, 300)}`).join('\n\n')
  await FS(env).put('fix:pr:' + (cx.tk || 'b') + pr.number, JSON.stringify({ sha: pr.head.sha, br }), { expirationTtl: 7 * 86400 })
  return call(env, 'sendMessage', { chat_id: chat, text: `🔧 پیشنهاد اصلاح #${pr.number}\n\n${String(plan.summary || '').slice(0, 700)}\n\n${diff.slice(0, 2200)}\n\nگیت‌هاب الان تستش می‌کند (۱–۲ دقیقه). بعد «ادغام» را بزن تا روی ${CUR.name} برود؛ تا نزنی هیچ چیز عوض نمی‌شود.${CUR.warn ? '\n' + CUR.warn : ''}`, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: '✅ ادغام و اجرا', callback_data: 'fx:m:' + pr.number + ':' + (cx.tk || 'b') }, { text: '✖️ بستن', callback_data: 'fx:c:' + pr.number + ':' + (cx.tk || 'b') }], [{ text: '👀 دیدن در گیت‌هاب', url: pr.html_url }]] } })
}
export async function fixCb(env, c) {
  if (!/^fx:/.test(c.data || '')) return false
  const ans = (t, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t, show_alert: !!alert })
  if (String(c.from.id) !== String(env.TELEGRAM_ADMIN_ID || '')) { await ans('فقط صاحب ربات.', true); return true }
  const [, a, n, tk] = c.data.split(':'); use(tk || 'b')
  try {
    if (a === 's') { const t = await FS(env).get('heal:last'); await ans('🔧 شروع شد؛ نتیجه را همین‌جا می‌فرستم.'); if (t) await fixStart(env, c.message.chat.id, 'خودترمیمی این مشکل را دید و نتوانست درستش کند: ' + t, hopVia(env)); return true }
    if (a === 'c') { await gh(env, '/pulls/' + n, 'PATCH', { state: 'closed' }); await ans('بسته شد'); await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true }
    if (a === 'm') {
      const pr = await gh(env, '/pulls/' + n); if (pr.state !== 'open') { await ans('این پیشنهاد دیگر باز نیست', true); return true }
      const runs = await gh(env, '/commits/' + pr.head.sha + '/check-runs'), l = (runs.check_runs || []).filter(x => CUR.check.test(x.name))
      if ((!l.length && !CUR.noCheckOk) || l.some(x => x.status !== 'completed')) { await ans('⏳ تست گیت‌هاب هنوز تمام نشده؛ یک دقیقه‌ی دیگر دوباره بزن.', true); return true }
      if (l.some(x => x.conclusion !== 'success')) { await ans('❌ تست گیت‌هاب رد شد؛ این پیشنهاد ادغام نمی‌شود. «بستن» را بزن و دوباره /fix بنویس.', true); return true }
      await gh(env, '/pulls/' + n + '/merge', 'PUT', { merge_method: 'squash', commit_title: '🔧 ' + pr.title.replace(/^🔧\s*/, '') + ' (bot fix #' + n + ', approved by owner)' })
      await gh(env, '/git/refs/heads/' + pr.head.ref, 'DELETE').catch(() => {})
      await ans('✅ ادغام شد؛ تا چند دقیقه روی ' + CUR.name + ' می‌رود.', true); await call(env, 'editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } }); return true
    }
  } catch (e) { await ans('خطا: ' + String(e.message || e).slice(0, 150), true) }
  return true
}

// ===== the full repair desk (owner asked «کامل کامل کن», 27 Dec) =====
// /fix alone opens it: the problems the bot noticed by itself (stuck parts, repeated errors, the self-heal note,
// complaints about the bot in groups) as one-tap «🔧 درست کن» buttons, «✍️ خودم می‌نویسم» (just reply, no /fix),
// the open proposals with their GitHub test state and merge/close, the history of merged fixes, and «↩️ برگرداندن»
// that undoes a merged fix the same safe way (a new proposal, tested, merged only when the owner presses ادغام).
const ASK = '🔧 بنویس چه چیزی خراب است (فقط جواب همین پیام را بده):'
async function noticed(env) {
  const out = [], d = env.STATS
  try { const { partsStuck } = await import('./gself.js'); for (const p of (await partsStuck(env)).slice(0, 2)) out.push(`بخش «${p.name}» مدتی است درست اجرا نمی‌شود${p.err ? ' (' + String(p.err).slice(0, 120) + ')' : ''}`) } catch (e) {}
  try { if (d && d.prepare) { const rows = (await d.prepare('SELECT w, COUNT(*) AS n, MAX(m) AS m FROM botlog WHERE t > ?1 GROUP BY w ORDER BY n DESC LIMIT 3').bind(Date.now() - 864e5).all()).results || []; for (const r of rows) if (r.n >= 3) out.push(`خطای تکراری در «${r.w}» (${r.n} بار در ۲۴ ساعت): ${String(r.m).slice(0, 160)}`) } } catch (e) {}
  try { const h = await FS(env).get('heal:last'); if (h && /نمی‌توانم درست کنم|نشد/.test(h)) out.push('خودترمیمی: ' + String(h).replace(/\s+/g, ' ').slice(0, 180)) } catch (e) {}
  try { if (d && d.prepare) { const rows = (await d.prepare("SELECT q FROM ears WHERE app = 'bot' AND kind = 'bug' AND t > ?1 ORDER BY t DESC LIMIT 2").bind(Date.now() - 864e5).all()).results || []; for (const r of rows) out.push('کاربران در گروه‌ها: ' + r.q.slice(0, 160)) } } catch (e) {}
  return out.slice(0, 6)
}
async function openFixes(env) { const out = []; for (const k of Object.keys(TARGETS)) { use(k); try { for (const p of (await gh(env, '/pulls?state=open&per_page=20')).filter(p => /^botfix\/|^botrevert\//.test(p.head.ref))) out.push(Object.assign(p, { _t: k })) } catch (e) {} } use('b'); return out }
async function testState(env, sha) { try { const l = ((await gh(env, '/commits/' + sha + '/check-runs')).check_runs || []).filter(x => CUR.check.test(x.name)); if (!l.length || l.some(x => x.status !== 'completed')) return '⏳ در حال تست'; return l.some(x => x.conclusion !== 'success') ? '❌ تست رد شد' : '✅ تست قبول' } catch (e) { return '—' } }
export async function fixMenu(env, chat) {
  if (!env.GH_FIX_TOKEN) return fixStart(env, chat, '')
  const fs = FS(env), list = await noticed(env), kb = []
  for (const [i, t] of list.entries()) { const k = Math.random().toString(36).slice(2, 9); await fs.put('fix:p:' + k, t, { expirationTtl: 86400 }); kb.push([{ text: `🔧 ${'۰۱۲۳۴۵۶۷۸۹'[i + 1]}. درست کن`, callback_data: 'fx:p:' + k }]) }
  let open = []; try { open = await openFixes(env) } catch (e) {}
  kb.push([{ text: '✍️ خودم می‌نویسم', callback_data: 'fx:w' }], [{ text: `📋 پیشنهادهای باز (${open.length})`, callback_data: 'fx:l' }, { text: '📜 تاریخچه', callback_data: 'fx:h' }])
  const text = `🔧 <b>مرکز تعمیر ربات</b>\n\n${list.length ? '🩺 <b>چیزهایی که خودم دیده‌ام:</b>\n' + list.map((t, i) => `${i + 1}. ${t.replace(/[<>&]/g, '')}`).join('\n') : '🩺 الان مشکلی نمی‌بینم ✅'}\n\nهر اصلاح اول یک «پیشنهاد» می‌شود، گیت‌هاب تستش می‌کند، و فقط وقتی «ادغام» را بزنی روی ربات می‌رود. هر اصلاحی را بعداً با «↩️ برگرداندن» می‌شود پس گرفت.`
  return call(env, 'sendMessage', { chat_id: chat, text: text.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]), parse_mode: 'HTML', reply_markup: { inline_keyboard: kb } })
}
// the owner's reply to «✍️ خودم می‌نویسم»
export function isFixReply(m) { return !!(m && m.reply_to_message && m.reply_to_message.from && m.reply_to_message.from.is_bot && String(m.reply_to_message.text || '').startsWith(ASK)) }
async function listOpen(env, chat) {
  const open = await openFixes(env)
  if (!open.length) return call(env, 'sendMessage', { chat_id: chat, text: '📋 پیشنهاد بازی نیست.' })
  for (const p of open.slice(0, 6)) { use(p._t); await call(env, 'sendMessage', { chat_id: chat, text: `${TARGETS[p._t].name} · #${p.number} ${p.title}\n${await testState(env, p.head.sha)} · ${new Date(p.created_at).toISOString().slice(0, 16).replace('T', ' ')} UTC`, reply_markup: { inline_keyboard: [[{ text: '✅ ادغام', callback_data: 'fx:m:' + p.number + ':' + p._t }, { text: '✖️ بستن', callback_data: 'fx:c:' + p.number + ':' + p._t }, { text: '🔗 دیدن', url: p.html_url }]] } }) }
}
async function history(env, chat) {
  use('b')
  const l = (await gh(env, '/pulls?state=closed&per_page=30&sort=updated&direction=desc')).filter(p => p.merged_at && /^botfix\/|^botrevert\//.test(p.head.ref)).slice(0, 6)
  if (!l.length) return call(env, 'sendMessage', { chat_id: chat, text: '📜 هنوز اصلاحی ادغام نشده.' })
  return call(env, 'sendMessage', { chat_id: chat, text: '📜 <b>آخرین اصلاح‌های ادغام‌شده</b>\n' + l.map(p => `#${p.number} ${p.title.replace(/[<>&]/g, '')} — ${p.merged_at.slice(0, 10)}`).join('\n'), parse_mode: 'HTML', reply_markup: { inline_keyboard: l.filter(p => /^botfix\//.test(p.head.ref)).slice(0, 5).map(p => [{ text: `↩️ برگرداندن #${p.number}`, callback_data: 'fx:r:' + p.number }]) } })
}
// undo a merged fix: the files it touched go back to how they were just before it, as a new tested proposal
async function revert(env, chat, n) {
  use('b')
  const pr = await gh(env, '/pulls/' + n); if (!pr.merged_at || !pr.merge_commit_sha) return call(env, 'sendMessage', { chat_id: chat, text: 'این پیشنهاد ادغام نشده بود.' })
  const cm = await gh(env, '/commits/' + pr.merge_commit_sha), parent = cm.parents[0].sha, files = (cm.files || []).map(f => f.filename).filter(f => /^cloudflare\//.test(f)).slice(0, 6)
  if (!files.length) return call(env, 'sendMessage', { chat_id: chat, text: 'فایلی برای برگرداندن پیدا نشد.' })
  const base = await gh(env, '/git/ref/heads/main'), br = 'botrevert/' + Date.now().toString(36)
  await gh(env, '/git/refs', 'POST', { ref: 'refs/heads/' + br, sha: base.object.sha })
  for (const f of files) {
    const old = await gh(env, '/contents/' + f + '?ref=' + parent).catch(() => null), cur = await gh(env, '/contents/' + f + '?ref=' + br).catch(() => null)
    if (old && cur) await gh(env, '/contents/' + f, 'PUT', { message: 'revert bot fix #' + n, content: String(old.content).replace(/\n/g, ''), sha: cur.sha, branch: br, committer: { name: 'odin', email: 'odin@users.noreply.github.com' } })
  }
  const rp = await gh(env, '/pulls', 'POST', { title: '↩️ برگرداندن اصلاح #' + n, head: br, base: 'main', body: 'برگرداندن اصلاح #' + n + ' (از مرکز تعمیر، به درخواست صاحب ربات). فقط با تأیید او ادغام می‌شود.\n\nاگر بعد از آن اصلاح، تغییر دیگری در همین فایل‌ها آمده باشد، آن هم برمی‌گردد؛ قبل از ادغام نگاهش کن.' })
  return call(env, 'sendMessage', { chat_id: chat, text: `↩️ پیشنهاد برگرداندن #${rp.number} ساخته شد (${files.map(f => f.replace('cloudflare/', '')).join('، ')}).\nگیت‌هاب تستش می‌کند؛ بعد «ادغام» را بزن.`, reply_markup: { inline_keyboard: [[{ text: '✅ ادغام', callback_data: 'fx:m:' + rp.number }, { text: '✖️ بستن', callback_data: 'fx:c:' + rp.number }, { text: '🔗 دیدن', url: rp.html_url }]] } })
}
export async function fixDeskCb(env, c) {
  if (!/^fx:[pwlhr]/.test(c.data || '')) return false
  const ans = (t, alert) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t, show_alert: !!alert })
  if (String(c.from.id) !== String(env.TELEGRAM_ADMIN_ID || '')) { await ans('فقط صاحب ربات.', true); return true }
  const [, a, k] = c.data.split(':'), chat = c.message.chat.id
  try {
    if (a === 'w') { await ans(''); await call(env, 'sendMessage', { chat_id: chat, text: ASK + '\nمثلاً: «پست روزانه‌ی هوا ساعت ۷ نیامد» یا «دستور قیمت طلا جواب نمی‌دهد»', reply_markup: { force_reply: true, input_field_placeholder: 'چه چیزی خراب است؟' } }); return true }
    if (a === 'p') { const t = await FS(env).get('fix:p:' + k); if (!t) { await ans('منقضی شده؛ دوباره /fix بزن', true); return true } await ans('🔧 شروع شد'); await fixStart(env, chat, t, hopVia(env)); return true }
    if (a === 'l') { await ans(''); await listOpen(env, chat); return true }
    if (a === 'h') { await ans(''); await history(env, chat); return true }
    if (a === 'r') { await ans('↩️ دارم پیشنهاد برگرداندن را می‌سازم…'); await revert(env, chat, k); return true }
  } catch (e) { await ans('خطا: ' + String(e.message || e).slice(0, 150), true) }
  return true
}

// 30 Dec (owner: «ارورها یا چیزهایی که می‌گم رو از روی اسکرینم دقیق بخونه، مثل وقتی برای تو می‌فرستم»): a screenshot
// sent with «/fix …» as its caption (or «/fix …» as a reply to a screenshot) is read by the vision models first — every
// error and text on it word for word, and what looks wrong — and that goes into the request
export async function shotText(env, photos) {
  try {
    const ph = photos[photos.length - 1]
    const f = await call(env, 'getFile', { file_id: ph.file_id }); if (!f || !f.ok) return ''
    const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`, { signal: AbortSignal.timeout(15000) }); if (!r.ok) return ''
    const { seeImage } = await import('./groupbot.js')
    const a = await seeImage(env, new Uint8Array(await r.arrayBuffer()), 'This is a screenshot from a phone, sent by the developer to explain a bug or a change. 1) Copy word for word every error message, warning, number and text that matters on it (keep Persian as Persian). 2) Say which app or screen it is (Telegram bot chat, a weather app screen, a chart…) and which part looks wrong or is pointed at, in 2-3 short lines. Plain text, no guessing about people.', true)
    return String(a || '').trim().slice(0, 2500)
  } catch (e) { return '' }
}
