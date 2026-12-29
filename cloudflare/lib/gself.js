// The bot knows itself (round 41): every timed job reports when it last finished well and its last error (one D1
// write per tick for all of them); /parts shows the board, the healer reads it, and a self-test runs every morning.
import { FS, feedCron } from './feed.js'
import { runChain, modelBoard } from './llm.js'
import { weatherFor, pricesFor } from './groupbot.js'
import { wxText } from './gwx.js'

// how often each job should finish (minutes); a job silent for 4× that is «stuck»
const EVERY = { feedCron: 5, proCron: 5, alertCron: 5, clubCron: 5, modCron: 5, vocabCron: 5, leagueCron: 5, healCron: 10, wxPostCron: 5, watchCron: 5, smartCron: 5, plusCron: 5, workCron: 5, alert2Cron: 5, bizCron: 5, n3Cron: 5, radarSubCron: 5, fixCron: 5, mornCron: 5, nightCron: 5, radarAlertCron: 5, n4Cron: 5 }
const NAME = { feedCron: 'فید کانال', proCron: 'پیام‌های زمان‌دار و قرعه‌کشی', alertCron: 'هشدارهای گروه', clubCron: 'باشگاه', modCron: 'مدیریت گروه', vocabCron: 'لغت روز', leagueCron: 'لیگ', healCron: 'خودترمیمی', wxPostCron: 'پست هوا', radarAlertCron: 'هشدار رادار', mornCron: 'پیام صبح', nightCron: 'پیام شب', radarSubCron: 'اشتراک رادار', watchCron: 'پایش', smartCron: 'هوشمند', plusCron: 'پلاس', workCron: 'کارها', alert2Cron: 'هشدار ۲', bizCron: 'کسب‌وکار', n3Cron: 'زمان‌دار ۳', n4Cron: 'زمان‌دار ۴', fixCron: 'اصلاح رادار' }
let PEND = 0, ACC = {}
export function track(env, name, fn) {
  PEND++; const t0 = Date.now()
  return Promise.resolve().then(fn).then(() => { ACC[name] = { ok: Date.now(), ms: Date.now() - t0 } }, e => { ACC[name] = { err: String(e && (e.message || e)).slice(0, 160), at: Date.now() }; throw e })
    .finally(async () => { if (--PEND > 0) return; const got = ACC; ACC = {}; try { const fs = FS(env), cur = JSON.parse(await fs.get('self:parts') || '{}'); for (const [k, v] of Object.entries(got)) { const o = cur[k] || {}; if (v.ok) { o.ok = v.ok; o.ms = v.ms; o.fails = 0 } else { o.err = v.err; o.errAt = v.at; o.fails = (o.fails || 0) + 1 } cur[k] = o } await fs.put('self:parts', JSON.stringify(cur), { expirationTtl: 14 * 86400 }) } catch (e) {} })
}
export async function partsStuck(env) {
  const cur = JSON.parse(await FS(env).get('self:parts') || '{}'), out = []
  for (const [k, o] of Object.entries(cur)) { const ev = EVERY[k] || 10, age = o.ok ? (Date.now() - o.ok) / 60e3 : 1e9; if (age > ev * 4 && (o.fails || 0) >= 3) out.push({ k, name: NAME[k] || k, age: Math.round(age), err: o.err || '' }) }
  return out
}
const ago = t => { if (!t) return 'هرگز'; const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'همین الان' : m < 60 ? m + ' دقیقه پیش' : Math.round(m / 60) + ' ساعت پیش' }
export async function partsBoard(env) {
  const cur = JSON.parse(await FS(env).get('self:parts') || '{}')
  const rows = Object.entries(cur).sort((a, b) => (b[1].fails || 0) - (a[1].fails || 0)).map(([k, o]) => `${(o.fails || 0) >= 3 ? '🔴' : (o.fails || 0) ? '🟡' : '🟢'} ${NAME[k] || k}: ${ago(o.ok)}${o.ms ? ' · ' + (o.ms / 1000).toFixed(1) + 'ث' : ''}${o.fails ? ' · ' + o.fails + ' خطا: ' + String(o.err || '').slice(0, 70) : ''}`)
  const mb = modelBoard().slice(0, 8).map(x => `${x.cold ? '💤' : x.score >= 70 ? '🟢' : x.score >= 45 ? '🟡' : '🔴'} ${x.m.split('/').pop()}: ${x.score}٪ · ${x.ok}✓ ${x.bad}✗ · ${(x.ms / 1000).toFixed(1)}ث${x.up || x.dn ? ` · 👍${x.up} 👎${x.dn}` : ''}`)
  return '🧭 وضعیت بخش‌های ربات\n\n' + (rows.join('\n') || 'هنوز گزارشی نیست (چند دقیقه بعد).') + '\n\n🧠 مدل‌های هوش مصنوعی (روی این سرور)\n' + (mb.join('\n') || 'هنوز آماری نیست.')
}

// the morning self-test: each check with its own time limit; the owner gets a report card
async function chk(name, fn, ms = 15000) { const t0 = Date.now(); try { const r = await Promise.race([fn(), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), ms))]); return { name, ok: !!r, ms: Date.now() - t0, note: r === true ? '' : typeof r === 'string' ? r.slice(0, 60) : '' } } catch (e) { return { name, ok: false, ms: Date.now() - t0, note: String(e && e.message || e).slice(0, 80) } } }
export async function selfTest(env) {
  const fs = FS(env)
  const res = await Promise.all([
    chk('تلگرام (getMe)', async () => { const r = await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getMe`)).json(); return r.ok }),
    chk('پایگاه داده (D1)', async () => { const r = await env.STATS.prepare('SELECT 1 AS x').first(); return r && r.x === 1 }),
    chk('حافظه (KV)', async () => { await env.CODES.get('selftest'); return true }),
    chk('هوش مصنوعی', async () => { const r = await runChain(env, 'Reply with the number only.', [{ role: 'user', content: '17+25=?' }], { role: 'bg', maxTokens: 20, tries: 30, budget: 40000, step: 9000 }); const a = String(r && r.answer || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); return /(^|\D)42(\D|$)/.test(a) ? (r.by || true) : false }, 45000),
    chk('هوا (۷ مدل)', async () => { const t = await weatherFor('هوای تهران چطوره'); return t.length > 100 }),
    chk('قیمت دلار و طلا', async () => { const t = await pricesFor('قیمت دلار و طلا امروز'); return String(t && (t.text || t) || '').length > 30 }),
    chk('پست روزانه‌ی هوا', async () => (await wxText()).length > 80),
    chk('فید کانال', async () => { const c = JSON.parse(await fs.get('feed:cfg') || '{}'); if (!c.on) return 'خاموش'; const last = +(await fs.get('cron:last')) || 0; return Date.now() - last < 30 * 60e3 }),
    chk('بخش‌های زمان‌دار', async () => { const s = await partsStuck(env); return s.length ? false : true }),
    // 29 Dec: each Gemini key (the free model list: no quota spent), the Iran table, the picture maker and the radar video
    chk('کلیدهای جمینای', async () => { const ks = Object.keys(env).filter(k => /^GEMINI_KEY\d*$/.test(k) && env[k]); const bad = []; await Promise.all(ks.map(async k => { try { const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=' + encodeURIComponent(env[k]), { signal: AbortSignal.timeout(10000) }); if (!r.ok) bad.push((k.slice(10) || '1') + ':' + r.status) } catch (e) { bad.push((k.slice(10) || '1') + ':?') } })); return bad.length ? false : ks.length + ' کلید سالم' }),
    chk('جدول لیگ ایران', async () => { const { iranRows } = await import('./gfoot.js'); const r = await iranRows(); return r.length >= 10 ? r.length + ' تیم' : false }, 30000),
    chk('ساخت عکس جدول', async () => { if (typeof globalThis.__svgPng !== 'function') return !env.BOT_HOST; const { tableSvg } = await import('./gtable.js'); const png = globalThis.__svgPng(tableSvg('آزمون', 'آزمون', [{ rank: 1, name: 'تیم', gp: 1, w: 1, d: 0, l: 0, gf: 1, ga: 0, gd: 1, pts: 3 }])); return png && png.length > 2000 }),
    chk('ویدیوی رادار هوا', async () => { const j = await (await fetch('https://raw.githubusercontent.com/meisamodin/arvan-weather/v2fall-maps/radar_anim.json?t=' + Math.floor(Date.now() / 6e5), { signal: AbortSignal.timeout(12000) })).json(); const age = (Date.now() - Date.parse(j.made || 0)) / 36e5; return age < 20 ? Math.round(age) + ' ساعت پیش' : false }),
  ])
  const okN = res.filter(r => r.ok).length
  const stuck = await partsStuck(env).catch(() => [])
  const text = `🩺 کارنامه‌ی صبح ربات: ${okN} از ${res.length} سالم\n\n` + res.map(r => `${r.ok ? '✅' : '❌'} ${r.name}${r.note ? ' — ' + r.note : ''} (${(r.ms / 1000).toFixed(1)}ث)`).join('\n') + (stuck.length ? '\n\nگیر کرده:\n' + stuck.map(s => `• ${s.name}: ${s.age} دقیقه بی‌خبر — ${s.err}`).join('\n') : '')
  await fs.put('self:test', JSON.stringify({ at: Date.now(), okN, n: res.length, res }), { expirationTtl: 7 * 86400 })
  return text
}
export async function selfTestCron(env) {
  const fs = FS(env), t = new Date(Date.now() + 3.5 * 3600e3), day = t.toISOString().slice(0, 10)
  if (t.getUTCHours() !== 7 || t.getUTCMinutes() < 40 || (await fs.get('self:test:day')) === day) return
  await fs.put('self:test:day', day, { expirationTtl: 3 * 86400 })
  let text = await selfTest(env); const admin = env.TELEGRAM_ADMIN_ID
  try { const { aiDayText } = await import('./llm.js'); const a = aiDayText(); if (a.split('\n').length > 1) text += '\n\n' + a } catch (e) {} // the AI's day (round 38)
  if (admin) await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: admin, text, disable_web_page_preview: true }) }).catch(() => {})
}
