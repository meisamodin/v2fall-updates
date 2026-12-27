// Stronger, more self-aware, fewer single points of failure (round 44, the owner asked 27 Dec):
// • a nightly backup of everything the bot has learned and set (feed settings, sources, learned answers, schedules) sent
//   to the owner as a file; /restore on that file brings it all back (on a new Cloudflare account too)
// • it watches its own Cloudflare free allowance (requests, D1 reads/writes, from the analytics API) and goes «lean»
//   by itself near the limit — fewer channel reads, no extras — and tells the owner once
// • /me: what it is right now — the deployed version, the AI keys it has, parts that failed, usage, last backup
import { FS } from './feed.js'
import { PROVIDERS } from './llm.js'
import { partsStuck } from './gself.js'
const API = env => `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/`
const call = async (env, method, body) => { try { const r = await fetch(API(env) + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
const teh = () => { const d = new Date(Date.now() + 3.5 * 3600e3); return { h: d.getUTCHours(), m: d.getUTCMinutes(), day: d.toISOString().slice(0, 10) } }
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const big = n => n >= 1e6 ? fa((n / 1e6).toFixed(1)) + 'M' : n >= 1e3 ? fa(Math.round(n / 1e3)) + 'K' : fa(n)
// working state that is rebuilt by itself: not worth backing up
const SKIP = /^(dbg:|pub:|cron:last|feed:runlock|feed:lock|heal:|lock:|ears:i:|wk:a:|rule:p:|fx:|feed:n:|feed:recent|feed:seen|tmp:|mem:|run:)/
const KVKEYS = ['gfaq', 'feed:cfg']

export async function backupMake(env) {
  const d = env.STATS, out = { v: 1, at: new Date().toISOString(), d1: {}, kv: {} }
  if (d && d.prepare) { await FS(env).get('feed:cfg'); const rows = (await d.prepare('SELECT k, v, exp FROM feedkv').all()).results || []; for (const r of rows) if (!SKIP.test(r.k) && !(r.exp && r.exp < Date.now())) out.d1[r.k] = [r.v, r.exp || 0] }
  for (const k of KVKEYS) { const v = await env.CODES.get(k).catch(() => null); if (v != null) out.kv[k] = v }
  return out
}
export async function backupSend(env, chat) {
  const b = await backupMake(env), body = JSON.stringify(b), f = new FormData()
  f.append('chat_id', String(chat)); f.append('caption', `💾 پشتیبان ربات — ${fa(Object.keys(b.d1).length + Object.keys(b.kv).length)} مورد، ${fa(Math.round(body.length / 1024))} KB\nبرای برگرداندن: روی همین فایل ریپلای کن و بنویس /restore`)
  f.append('document', new Blob([body], { type: 'application/json' }), `v2fallbot-backup-${teh().day}.json`)
  const r = await fetch(API(env) + 'sendDocument', { method: 'POST', body: f }).then(x => x.json()).catch(() => null)
  if (r && r.ok) await FS(env).put('bk:last', String(Date.now()))
  return r
}
export async function backupCron(env) {
  const t = teh(); if (t.h !== 3 || t.m < 30 || !env.TELEGRAM_ADMIN_ID) return
  const fs = FS(env); if ((await fs.get('bk:day')) === t.day) return
  await fs.put('bk:day', t.day, { expirationTtl: 3 * 86400 }); await backupSend(env, env.TELEGRAM_ADMIN_ID)
}
// /restore as a reply to a backup file (owner only)
export async function restoreFrom(env, chat, doc) {
  const say = text => call(env, 'sendMessage', { chat_id: chat, text })
  if (!doc || !/backup.*\.json$/i.test(doc.file_name || '')) return say('روی فایل پشتیبان (v2fallbot-backup-….json) ریپلای کن و بنویس /restore')
  const g = await call(env, 'getFile', { file_id: doc.file_id }); if (!g || !g.ok) return say('فایل دریافت نشد.')
  let b; try { b = await (await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${g.result.file_path}`)).json() } catch (e) { return say('فایل خراب است.') }
  if (!b || b.v !== 1 || !b.d1) return say('این فایل پشتیبان ربات نیست.')
  const d = env.STATS; let n = 0
  if (d && d.prepare) { await FS(env).get('feed:cfg'); const st = d.prepare('INSERT INTO feedkv (k, v, exp) VALUES (?1, ?2, ?3) ON CONFLICT (k) DO UPDATE SET v = excluded.v, exp = excluded.exp'), L = Object.entries(b.d1).map(([k, [v, e]]) => st.bind(k, v, e || null)); for (let i = 0; i < L.length; i += 50) { await d.batch(L.slice(i, i + 50)); n += Math.min(50, L.length - i) } }
  for (const [k, v] of Object.entries(b.kv || {})) { await env.CODES.put(k, v); n++ }
  return say(`♻️ برگشت: ${fa(n)} مورد از پشتیبان ${b.at.slice(0, 16).replace('T', ' ')} (UTC).`)
}

// the free allowance, read from Cloudflare's analytics (limits reset at 00:00 UTC)
const LIM = { req: 100000, rr: 5e6, rw: 100000 }
async function usage(env) {
  if (!env.CF_API_TOKEN || !(env.CF_ACCOUNT_ID || env.CLOUDFLARE_ACCOUNT_ID)) return null
  const s = new Date().toISOString().slice(0, 10) + 'T00:00:00Z', e = new Date().toISOString().slice(0, 19) + 'Z', a = env.CF_ACCOUNT_ID || env.CLOUDFLARE_ACCOUNT_ID
  const q = `query($a:String!,$s:Time!,$e:Time!){viewer{accounts(filter:{accountTag:$a}){p:pagesFunctionsInvocationsAdaptiveGroups(limit:100,filter:{datetime_geq:$s,datetime_leq:$e}){sum{requests}} w:workersInvocationsAdaptive(limit:100,filter:{datetime_geq:$s,datetime_leq:$e}){sum{requests}} d:d1AnalyticsAdaptiveGroups(limit:20,filter:{datetime_geq:$s,datetime_leq:$e}){sum{rowsRead rowsWritten}}}}}`
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: 'Bearer ' + env.CF_API_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q, variables: { a, s, e } }), signal: AbortSignal.timeout(9000) }).then(x => x.json()).catch(() => null)
  const acc = r && r.data && r.data.viewer && r.data.viewer.accounts && r.data.viewer.accounts[0]; if (!acc) return null
  const sum = (l, k) => (l || []).reduce((x, y) => x + ((y.sum && y.sum[k]) || 0), 0)
  return { req: sum(acc.p, 'requests') + sum(acc.w, 'requests'), rr: sum(acc.d, 'rowsRead'), rw: sum(acc.d, 'rowsWritten'), at: Date.now() }
}
export async function isLean(env) { try { const v = await FS(env).get('lean'); return v === new Date().toISOString().slice(0, 10) } catch (e) { return false } }
let USE_HR = '', LEAN_SAID = ''
export async function usageCron(env) {
  const t = teh(); if (t.m < 20 || t.m > 30) return // once an hour
  // the same hour is not checked twice even when D1 can't write (over its own limit): memory and the edge cache remember too
  const hr = new Date().toISOString().slice(0, 13); if (USE_HR === hr) return; USE_HR = hr
  try { const ck = new Request('https://cache.local/use/' + hr); if (await caches.default.match(ck)) return; await caches.default.put(ck, new Response('1', { headers: { 'cache-control': 'max-age=7200' } })) } catch (e) {}
  const fs = FS(env); if (Date.now() - (+(await fs.get('use:at')) || 0) < 50 * 60e3) return
  await fs.put('use:at', String(Date.now()))
  const u = await usage(env); if (!u) return
  await fs.put('use:last', JSON.stringify(u), { expirationTtl: 2 * 86400 })
  const p = Math.max(u.req / LIM.req, u.rr / LIM.rr, u.rw / LIM.rw), day = new Date().toISOString().slice(0, 10)
  if (p >= 0.8 && (await fs.get('lean')) !== day && LEAN_SAID !== day) {
    LEAN_SAID = day
    await fs.put('lean', day, { expirationTtl: 2 * 86400 })
    if (env.TELEGRAM_ADMIN_ID) await call(env, 'sendMessage', { chat_id: env.TELEGRAM_ADMIN_ID, text: `🪫 به ${fa(Math.round(p * 100))}٪ سقف رایگان امروز Cloudflare رسیدم (درخواست ${big(u.req)}/۱۰۰K، خواندن ${big(u.rr)}/۵M، نوشتن ${big(u.rw)}/۱۰۰K).\nتا ساعت ۳:۳۰ بامداد تهران (شروع روز Cloudflare) کم‌مصرف کار می‌کنم: فید کانال‌های کمتری می‌خواند و کارهای جانبی خاموش است. جواب دادن به آدم‌ها عوض نمی‌شود.` })
  }
}
export async function meText(env) {
  const fs = FS(env), keys = PROVIDERS.filter(p => !p.key || env[p.key]).length, u = JSON.parse(await fs.get('use:last') || 'null'), bk = +(await fs.get('bk:last')) || 0
  const stuck = await partsStuck(env).catch(() => []), lean = await isLean(env)
  const ago = t => { const m = Math.round((Date.now() - t) / 60e3); return m < 60 ? fa(m) + ' دقیقه پیش' : m < 2880 ? fa(Math.round(m / 60)) + ' ساعت پیش' : fa(Math.round(m / 1440)) + ' روز پیش' }
  return ['🤖 <b>خودم، همین الان</b>',
    `• نسخه: <code>${String(env.CF_PAGES_COMMIT_SHA || '?').slice(0, 7)}</code> (${String(env.CF_PAGES_BRANCH || 'main')})`,
    `• هوش مصنوعی: ${fa(keys)} از ${fa(PROVIDERS.length)} سرویس کلید دارند؛ اگر همه قطع شوند از جواب‌هایی که یاد گرفته‌ام و راهنماها جواب می‌دهم`,
    `• بخش‌های گیرکرده: ${stuck.length ? stuck.map(x => x.name || x).join('، ') : 'هیچ ✅'}`,
    u ? `• مصرف امروز Cloudflare: درخواست ${big(u.req)}/۱۰۰K · خواندن ${big(u.rr)}/۵M · نوشتن ${big(u.rw)}/۱۰۰K${lean ? ' — 🪫 حالت کم‌مصرف' : ''}` : '• مصرف Cloudflare: هنوز خوانده نشده (کلید آمار لازم است)',
    `• آخرین پشتیبان: ${bk ? ago(bk) : 'هنوز نه'} (هر شب ۳:۳۰ خودکار؛ /backup همین الان)`,
    `• اصلاح کد با تأیید تو (/fix): ${env.GH_FIX_TOKEN ? 'فعال ✅' : 'کلید GH_FIX_TOKEN نیست'}`].join('\n')
}
