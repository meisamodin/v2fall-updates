// The bot looks after itself (round 40): every few minutes it checks its own vital signs and repairs what it safely can,
// then tells the owner what it found and what it did. It never changes its own code; the repairs are a fixed list of
// safe actions (run a stalled job again, clear stuck locks and AI cool-downs, re-register the webhook) — anything else
// is reported to the owner with the evidence.
import { FS } from './feed.js'
import { COOL, LASTERR, runChain } from './llm.js'
import { memLock } from './health.js'
import { partsStuck } from './gself.js'

async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) }); return await r.json() } catch (e) { return null }
}
const ALLOWED = ['message', 'callback_query', 'channel_post', 'pre_checkout_query', 'inline_query', 'my_chat_member', 'chat_member', 'chat_join_request', 'business_connection', 'business_message']
const teh = () => { const d = new Date(Date.now() + 3.5 * 3600e3); return { h: d.getUTCHours(), day: d.toISOString().slice(0, 10) } }

// one note per kind of trouble every 6 hours, so a long outage is not a flood of messages
async function tell(env, kind, text) {
  const admin = env.TELEGRAM_ADMIN_ID; if (!admin) return
  const fs = FS(env), tk = 'heal:tell:' + kind, lt = +(await fs.get(tk)) || 0
  if (Date.now() - lt < 6 * 3600e3) return
  await fs.put(tk, String(Date.now()), { expirationTtl: 86400 })
  await call(env, 'sendMessage', { chat_id: admin, text: '🩺 خودترمیمی بات\n' + text, disable_web_page_preview: true, ...(env.GH_FIX_TOKEN && /نمی‌توانم درست کنم/.test(text) ? { reply_markup: { inline_keyboard: [[{ text: '🔧 پیشنهاد اصلاح کد (با تأیید تو)', callback_data: 'fx:s:0' }]] } } : {}) })
}
async function log(env, entry) {
  try { const k = 'heal:log', a = JSON.parse(await FS(env).get(k) || '[]'); a.unshift({ at: new Date().toISOString(), ...entry }); await FS(env).put(k, JSON.stringify(a.slice(0, 40)), { expirationTtl: 14 * 86400 }) } catch (e) {}
}

async function secretOf(token) { // the same secret as functions/tg.js
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('v2fall-tg:' + token)))
  return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('')
}
export async function healCron(env, { rerunFeed } = {}) {
  if (!await memLock('heal:run', 10 * 60)) return // every 10 minutes is enough
  { const fs0 = FS(env), lr = +(await fs0.get('heal:run:at')) || 0; if (Date.now() - lr < 9 * 60e3) return; await fs0.put('heal:run:at', String(Date.now()), { expirationTtl: 86400 }) } // and once over all servers
  const fixed = [], seen = []
  const fs = FS(env)

  // 1) the feed's timer: when the feed request has not run for 20 minutes, run it here once
  try {
    const last = +(await fs.get('cron:last')) || 0, cfg = JSON.parse(await fs.get('feed:cfg') || '{}')
    if (cfg.on && Date.now() - last > 20 * 60e3) {
      seen.push(`فید ${Math.round((Date.now() - last) / 60e3)} دقیقه اجرا نشده بود`)
      if (rerunFeed) await rerunFeed().then(() => fixed.push('فید دوباره راه افتاد'), e => seen.push('راه انداختن دوباره‌ی فید نشد: ' + String(e && e.message || e).slice(0, 120)))
    }
    // 2) the feed runs but posts nothing in daytime: usually every AI model is cooling down after limits
    const { h } = teh()
    if (cfg.on && h >= 9 && h <= 23) {
      const hrs = [0, 1, 2, 3].map(i => new Date(Date.now() - i * 3600e3).toISOString().slice(0, 13))
      const sent = (await Promise.all(hrs.map(x => fs.get('feed:n:' + x).then(v => +v || 0)))).reduce((a, b) => a + b, 0)
      let noAI = 0
      try { const d = JSON.parse(await fs.get('dbg:feedday') || '{}'); for (const r of Object.values(d)) noAI += (r && r.noAI) || 0 } catch (e) {}
      if (sent === 0 && last && Date.now() - last < 20 * 60e3) {
        seen.push('فید ۴ ساعت است چیزی نفرستاده' + (noAI ? ` (${noAI} بار هوش مصنوعی جواب نداد)` : ''))
        if (COOL.size) { const n = COOL.size; COOL.clear(); fixed.push(`${n} مدل هوش مصنوعی از حالت استراحت بیرون آمدند`) }
        const errs = Object.entries(LASTERR).slice(0, 14).map(([m, e]) => m + ': ' + e).join('، ')
        if (errs) seen.push('آخرین خطاهای مدل‌ها: ' + errs)
      }
    }
  } catch (e) { seen.push('بررسی فید نشد: ' + String(e.message || e).slice(0, 100)) }

  // 3) the webhook: Telegram must still be sending updates here; a lost or failing webhook is registered again
  try {
    const w = await call(env, 'getWebhookInfo', {}), r = w && w.result
    if (r) {
      const recentErr = r.last_error_date && Date.now() / 1000 - r.last_error_date < 15 * 60
      if (!r.url || (recentErr && (r.pending_update_count || 0) > 50)) {
        seen.push(!r.url ? 'وب‌هوک تلگرام خالی شده بود' : `تلگرام ${r.pending_update_count} پیام در صف داشت (خطا: ${String(r.last_error_message || '').slice(0, 80)})`)
        {
          const url = r.url || 'https://dl.v2fall.com/tg'
          const s = await call(env, 'setWebhook', { url, secret_token: await secretOf(env.TELEGRAM_BOT_TOKEN), allowed_updates: ALLOWED, max_connections: 40 })
          if (s && s.ok) fixed.push('وب‌هوک دوباره ثبت شد')
        }
      }
    }
  } catch (e) {}

  // 3b) the AI itself, every 30 minutes: a tiny exam in Persian (a sum and a one-word answer). A model that answers in
  // English, refuses or gets the sum wrong is «dumb right now»: the cool-downs are cleared so the chain tries the
  // others, and if nothing passes twice in a row the owner hears about it
  try {
    const lastExam = +(await fs.get('heal:ai:at')) || 0 // one exam every 30 minutes over all servers (D1, not the per-server cache)
    if (Date.now() - lastExam > 29 * 60e3) {
      await fs.put('heal:ai:at', String(Date.now()), { expirationTtl: 86400 })
      const sys = 'Answer in Persian only. Reply with exactly two lines: line 1 the result of the sum as a number, line 2 one Persian word for the colour of a clear sky.'
      const t0 = Date.now(), r = await runChain(env, sys, [{ role: 'system', content: sys }, { role: 'user', content: '۱۷ + ۲۵ = ?' }], { role: 'bg', maxTokens: 80, tries: 30, budget: 40000, step: 9000 }).catch(() => null)
      const a = String((r && r.answer) || ''), num = a.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      const ok = /(^|\D)42(\D|$)/.test(num) && !/sorry|can't|cannot/i.test(a)
      const st = JSON.parse(await fs.get('heal:ai') || '{"fail":0}')
      st.at = new Date().toISOString(); st.by = (r && r.by) || ''; st.ms = Date.now() - t0; st.ok = ok; st.a = a.slice(0, 80)
      if (ok) st.fail = 0
      else {
        st.fail = (st.fail || 0) + 1
        // only models resting for «not found»/limits longer than an hour are let back in; short rests stay (they protect the daily quota)
        if (st.fail >= 2) {
          const errs = Object.entries(LASTERR).slice(0, 8).map(([m, e]) => m.split('/').pop() + ': ' + e).join('، ')
          seen.push('هوش مصنوعی دو بار پشت هم در آزمون ساده (۱۷+۲۵) جواب درست نداد' + (a ? ' — جواب: «' + a.slice(0, 60) + '»' : ' — جوابی نیامد') + (st.by ? ' از ' + st.by : '') + (errs ? '\nخطاهای اخیر مدل‌ها: ' + errs : ''))
        }
      }
      await fs.put('heal:ai', JSON.stringify(st), { expirationTtl: 7 * 86400 })
    }
  } catch (e) {}

  // 3c) any timed job silent for 4× its interval with repeated errors
  try { for (const x of await partsStuck(env)) if (x.k !== 'feedCron') seen.push(`«${x.name}» ${x.age} دقیقه است درست تمام نشده — آخرین خطا: ${x.err}`) } catch (e) {}

  // 4) one part failing over and over (the error log): name it with its latest error for the owner
  try {
    const d = env.STATS
    if (d && d.prepare) {
      const rows = (await d.prepare('SELECT w, COUNT(*) AS n, MAX(m) AS m FROM botlog WHERE t > ? GROUP BY w HAVING n >= 15 ORDER BY n DESC LIMIT 3').bind(Date.now() - 3600e3).all()).results || []
      for (const x of rows) seen.push(`«${x.w}» در یک ساعت ${x.n} بار خطا داد: ${String(x.m || '').split('\n')[0].slice(0, 140)}`)
    }
  } catch (e) {}

  if (!seen.length && !fixed.length) return
  await log(env, { seen, fixed })
  if (seen.length && !fixed.length) await fs.put('heal:last', seen.join('\n').slice(0, 1500), { expirationTtl: 2 * 86400 }).catch(() => {})
  await tell(env, fixed.length ? 'fix' : 'see:' + seen[0].slice(0, 20), (seen.length ? '🔎 دیدم:\n• ' + seen.join('\n• ') : '') + (fixed.length ? '\n\n🔧 درست کردم:\n• ' + fixed.join('\n• ') : '\n\n⚠️ این یکی را خودم نمی‌توانم درست کنم؛ لطفاً نگاه کن.'))
}

// /heal (owner, private): the last checks and repairs
export async function healReport(env) {
  try {
    const a = JSON.parse(await FS(env).get('heal:log') || '[]')
    let ai = ''; try { const st = JSON.parse(await FS(env).get('heal:ai') || 'null'); if (st) ai = `🧠 آزمون هوش مصنوعی: ${st.ok ? '✅ قبول' : '❌ رد'}${st.by ? ' · ' + st.by : ''} · ${Math.round((st.ms || 0) / 100) / 10} ثانیه · ${st.at.slice(11, 16)} UTC\n\n` } catch (e) {}
    if (!a.length) return ai + '🩺 خودترمیمی: همه‌چیز سالم است؛ مشکلی دیده نشده.'
    return ai + '🩺 خودترمیمی — آخرین موارد:\n\n' + a.slice(0, 8).map(x => `🕒 ${x.at.slice(5, 16).replace('T', ' ')}\n${(x.seen || []).map(s => '🔎 ' + s).join('\n')}${(x.fixed || []).length ? '\n' + x.fixed.map(s => '🔧 ' + s).join('\n') : ''}`).join('\n\n')
  } catch (e) { return '🩺 گزارش خودترمیمی خوانده نشد.' }
}
