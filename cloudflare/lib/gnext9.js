// Round 37 (bot): «وضعیت ایرانسل» with the radar picture · /predict: a score-guessing game for a match in a group ·
// a config sent in private gets a plain check (what is risky or wrong in it, never stored) · «تم بساز …»: a theme code
// for the app from a few words
import { ISP, botOpText } from './radar.js'
import { postWithChart } from './radarchart.js'
import { onRequestPost as aiTheme } from '../functions/ai/theme.js'

const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const EN = s => String(s).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const OPN = [[/همراه|mci/i, 197207], [/ایرانسل|irancell|mtn/i, 44244], [/مخابرات|adsl|tci/i, 58224], [/رایتل|rightel/i, 57218], [/شاتل|shatel/i, 31549], [/آسیاتک|asiatech/i, 43754], [/پارس ?آنلاین|parsonline/i, 16322], [/مبین ?نت|mobinnet/i, 50810]]
const tg = (env, method, body) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({ ok: false }))
const clean = t => String(t || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim()

// ---- «وضعیت ایرانسل» / «ایرانسل چطوره؟»: the operator's radar text under the 3-day picture
export function opWord(t) {
  t = clean(t); if (t.length > 40) return 0
  const m = t.match(/^(وضعیت|اوضاع)\s+(.+?)[؟?]*$/) || t.match(/^(.+?)\s+(چطوره|وصله|قطعه)[؟?]*$/); if (!m) return 0
  const o = OPN.find(([re]) => re.test(m[1] + ' ' + m[2])); return o ? o[1] : 0
}
export async function opStatus(env, chat, a, replyTo) {
  const body = env.STATS ? await botOpText(env.STATS, a, false).catch(() => '') : ''
  const text = (body || '📡 v2fall.com/radar').slice(0, 1000)
  return postWithChart(env, chat, text, a, `${(ISP[a] || [])[1] || a} · last 3 days`)
}

// ---- /predict <team> - <team>: everyone answers with a score (2-1); an admin closes it with /result 2-1
const pk = chat => 'pred:' + chat
export function predWord(t) { return /^\/(predict|پیش‌بینی)(@\w+)?(\s|$)/i.test(String(t || '')) ? 'new' : /^\/(result|نتیجه)(@\w+)?\s+/i.test(String(t || '')) ? 'end' : null }
export async function predNew(env, chat, text, replied) {
  let m = clean(text).replace(/^\/\S+\s*/, '').split(/\s*[-–—]\s*|\s+و\s+|\s+vs\.?\s+/i)
  // 28 Dec: «/predict» alone as a reply to «بازی استقلال و خیبر رو پیش بینی کن» takes the two teams from that message
  if ((m.length < 2 || !m[0] || !m[1]) && replied) { const { predWord: pw } = await import('./gpredict.js'), w = pw(replied) || pw('پیش بینی ' + replied); if (w && w[2]) m = [w[1], w[2]] }
  if (m.length < 2 || !m[0] || !m[1]) return '⚽️ اسم دو تیم را بعد از دستور بنویس، مثلاً: /predict استقلال - سپاهان\n(یا /predict را روی پیامی بزن که اسم دو تیم در آن هست)\n\nبرای پیش‌بینی خود ربات بنویس: «پیش‌بینی استقلال و خیبر»'
  const g = { a: m[0].slice(0, 30), b: m[1].slice(0, 30), at: Date.now(), g: {} }
  await env.CODES.put(pk(chat), JSON.stringify(g), { expirationTtl: 3 * 86400 })
  return `⚽️ پیش‌بینی بازی ${g.a} و ${g.b}\n\nنتیجه را به این پیام جواب بده، مثلاً «۲-۱» (اول ${g.a}).\nهر نفر یک پیش‌بینی؛ دوباره بفرستی عوض می‌شود.\nبعد از بازی ادمین می‌زند: /result ۲-۱`
}
const score = t => { const m = EN(clean(t)).match(/^(\d{1,2})\s*[-:–]\s*(\d{1,2})$/); return m ? [+m[1], +m[2]] : null }
export async function predGuess(env, chat, from, text) {
  const s = score(text); if (!s) return null
  const raw = await env.CODES.get(pk(chat)); if (!raw) return null
  const g = JSON.parse(raw); if (g.done) return null
  g.g[from.id] = { n: (from.first_name || 'کاربر').slice(0, 20), s }; await env.CODES.put(pk(chat), JSON.stringify(g), { expirationTtl: 3 * 86400 })
  return `✅ ثبت شد: ${g.a} ${FA(s[0])} – ${FA(s[1])} ${g.b}`
}
export async function predEnd(env, chat, text) {
  const s = score(clean(text).replace(/^\/\S+\s*/, '')); if (!s) return '⚽️ این‌طوری: /result ۲-۱'
  const raw = await env.CODES.get(pk(chat)); if (!raw) return 'پیش‌بینی بازی‌ای باز نیست. اول: /predict تیم۱ - تیم۲'
  const g = JSON.parse(raw), sign = (x, y) => Math.sign(x - y), rows = []
  for (const [uid, x] of Object.entries(g.g)) { const p = x.s[0] === s[0] && x.s[1] === s[1] ? 3 : sign(x.s[0], x.s[1]) === sign(s[0], s[1]) ? 1 : 0; rows.push([x.n, p, uid]) }
  rows.sort((a, b) => b[1] - a[1])
  // a weekly table per group
  const wk = 'predw:' + chat + ':' + Math.floor(Date.now() / (7 * 864e5)); let w = {}; try { w = JSON.parse(await env.CODES.get(wk) || '{}') } catch (e) {}
  for (const [n, p, uid] of rows) if (p) w[uid] = { n, p: ((w[uid] || {}).p || 0) + p }
  await env.CODES.put(wk, JSON.stringify(w), { expirationTtl: 9 * 86400 }); await env.CODES.delete(pk(chat))
  try { const { seasonAdd } = await import('./gnext10.js'); await seasonAdd(env, chat, rows) } catch (e) {} // the season table («جدول پیش‌بینی»)
  const top = Object.values(w).sort((a, b) => b.p - a.p).slice(0, 5)
  return `🏁 نتیجه: ${g.a} ${FA(s[0])} – ${FA(s[1])} ${g.b}\n\n` + (rows.some(r => r[1]) ? rows.filter(r => r[1]).slice(0, 15).map(([n, p]) => `${p === 3 ? '🎯' : '✅'} ${n}: ${FA(p)} امتیاز`).join('\n') : 'کسی درست حدس نزد 😅') + `\n\n(نتیجهٔ دقیق ۳ امتیاز، برنده یا مساوی درست ۱ امتیاز · جدول فصل: «جدول پیش‌بینی»)` + (top.length ? `\n\n🏆 جدول این هفته:\n` + top.map((x, i) => `${['🥇', '🥈', '🥉'][i] || FA(i + 1) + '.'} ${x.n} — ${FA(x.p)}`).join('\n') : '')
}

// ---- a config link in private: a plain check of what is in it (nothing is stored or tested)
export function cfgWord(t) { const m = String(t || '').match(/\b(vless|vmess|trojan|ss|hysteria2|hy2|tuic):\/\/\S+/i); return m ? m[0] : '' }
export function cfgCheck(link) {
  const out = [], warn = [], p = link.split('://')[0].toLowerCase()
  let host = '', port = '', q = {}, name = ''
  try {
    if (p === 'vmess') { const j = JSON.parse(atob(link.slice(8).split('#')[0])); host = j.add; port = j.port; q = { security: j.tls || 'none', type: j.net, sni: j.sni || j.host, allowInsecure: j.allowInsecure }; name = j.ps || '' }
    else { const u = new URL(link.replace(/^[a-z0-9]+:/i, 'http:')); host = u.hostname; port = u.port; u.searchParams.forEach((v, k) => { q[k] = v }); name = decodeURIComponent(u.hash.slice(1)) }
  } catch (e) { return '⚠️ این لینک درست خوانده نشد؛ شاید ناقص کپی شده.' }
  out.push(`🔎 بررسی کانفیگ${name ? ' «' + name.slice(0, 40) + '»' : ''}`, '', `• نوع: ${p.toUpperCase()}${q.type && q.type !== 'tcp' ? ' · ' + q.type : ''}`, `• پورت: ${FA(port || '؟')}`)
  const sec = String(q.security || (p === 'trojan' || p === 'hysteria2' || p === 'hy2' || p === 'tuic' ? 'tls' : 'none')).toLowerCase()
  out.push(`• امنیت: ${sec === 'reality' ? 'Reality ✅' : sec === 'tls' ? 'TLS ✅' : 'بدون رمزنگاری لایهٔ بیرونی'}`)
  if ((p === 'vless' || p === 'vmess') && sec === 'none' && !['ws', 'grpc', 'xhttp', 'httpupgrade'].includes(q.type)) warn.push('بدون TLS و Reality است؛ اپراتورها این نوع را راحت می‌بندند و ترافیکش قابل شناسایی است.')
  if (/^(1|true)$/i.test(String(q.allowInsecure || q.insecure || ''))) warn.push('«allowInsecure» روشن است؛ گواهی سرور چک نمی‌شود و ممکن است کسی وسط راه باشد.')
  if (sec === 'reality' && !q.pbk) warn.push('کلید عمومی Reality (pbk) ندارد؛ وصل نمی‌شود.')
  if (sec === 'tls' && !q.sni && !/[a-z]/i.test(host)) warn.push('روی IP خالی و بدون SNI است؛ معمولاً روی اپراتورهای ایران زود بسته می‌شود.')
  if (port && ![443, 8443, 2053, 2083, 2087, 2096, 80, 8080, 8880].includes(+port) && sec !== 'reality') warn.push(`پورت ${FA(port)} غیرمعمول است؛ اگر قطع و وصل می‌شود، با پورت ۴۴۳ امتحان کن.`)
  if (/(^|\.)(ir|ایران)$/i.test(host)) warn.push('آدرس سرور دامنهٔ ‎.ir است؛ این یعنی سرور داخل ایران (تونل) است، نه خارج.')
  return out.join('\n') + '\n\n' + (warn.length ? '⚠️ نکته‌ها:\n' + warn.map(x => '• ' + x).join('\n') : '✅ ایراد ساختاری دیده نشد.') + '\n\n🔒 این کانفیگ ذخیره نشد. برای تست واقعی سرعت و سایت‌های باز: اپ V2Fall ← ابزارها ← چکاپ کانفیگ\n⬇️ v2fall.com'
}

// ---- «تم بساز بنفش نئونی»: a theme code for the app (the app's «paste theme code» reads it)
export function themeWord(t) { const m = clean(t).match(/^(تم بساز|یه تم|تم)\s+(.{3,80})$/); return m ? m[2] : '' }
export async function themeMake(env, text, uid) {
  try {
    const r = await aiTheme({ env, request: new Request('https://bot.local/ai/theme', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': 'tg-' + (uid || 0) }, body: JSON.stringify({ text, lang: 'fa' }) }) })
    const j = await r.json(); const t = j.theme; if (!t) return '🎨 الان ساخته نشد؛ چند دقیقهٔ دیگر دوباره امتحان کن.'
    const code = 'V2FTHEME:' + btoa(unescape(encodeURIComponent(JSON.stringify({ palIdle: t.accent.toUpperCase(), palConn: (t.accent2 || t.ok).toUpperCase(), palBg: 'custom', palBgC: t.bg.toUpperCase(), theme: t.dark ? 'dark' : 'light', bgFx: ['glow', 'aurora', 'dots', 'grid', 'waves', 'stars', 'mesh', 'noise', 'none'].includes(t.bg_fx) ? t.bg_fx : 'glow', radius: t.radius || 'normal', font: t.font || 'vazir' })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    return `🎨 تم «${t.name || 'تم من'}»\n${t.note || ''}\n\nرنگ اصلی ${t.accent} · وصل ${t.accent2 || t.ok} · پس‌زمینه ${t.bg}\n\nکد تم (کپی کن، بعد در اپ: تنظیمات ← ظاهر و زبان ← ساخت تم دلخواه ← «وارد کردن کد تم»):\n<code>${code}</code>\n\nیا در خود اپ: آزمایشگاه تم 🧪`
  } catch (e) { return '🎨 الان ساخته نشد؛ دوباره امتحان کن.' }
}

// ---- «گزارش صبح ایرانسل»: every morning at 8 (Tehran) a short private note — the operator's state now and the usual
// bad hours today; «گزارش صبح خاموش» stops it. Kept as mrn:<chat> = operator.
export function mornWord(t) {
  t = clean(t); const m = t.match(/^(گزارش|خلاصه)[ ‌]?(ی|ٔ)?\s*صبح\s*(.*)$/); if (!m) return null
  if (/خاموش|off|لغو/.test(m[3])) return { off: true }
  const o = OPN.find(([re]) => re.test(m[3])); return { a: o ? o[1] : 0 }
}
export async function mornSet(env, chat, w) {
  if (w.off) { await env.CODES.delete('mrn:' + chat); return '🌅 گزارش صبح خاموش شد.' }
  if (!w.a) return '🌅 اپراتورت را هم بنویس؛ مثلاً «گزارش صبح ایرانسل» یا «گزارش صبح همراه اول».'
  await env.CODES.put('mrn:' + chat, String(w.a)); return `🌅 از فردا هر روز ساعت ۸ صبح وضعیت ${(ISP[w.a] || [])[0] || 'اپراتورت'} و ساعت‌های پراختلال همان روز را برایت می‌فرستم.\nخاموش کردن: «گزارش صبح خاموش»`
}
export async function mornCron(env) {
  const kv = env.CODES, t = new Date(Date.now() + 12600000), day = t.toISOString().slice(0, 10)
  if (!kv || t.getUTCHours() !== 8 || await kv.get('mrn:done:' + day)) return
  await kv.put('mrn:done:' + day, '1', { expirationTtl: 3 * 86400 })
  const { tonight } = await import('./gnext7.js'), l = await kv.list({ prefix: 'mrn:', limit: 1000 }), cache = {}
  for (const k of l.keys.filter(k => /^mrn:\d+$/.test(k.name)).slice(0, 600)) {
    const a = +(await kv.get(k.name) || 0); if (!a) continue
    if (!cache[a]) { const now = env.STATS ? await botOpText(env.STATS, a, false).catch(() => '') : ''; const fc = await tonight(env, a).catch(() => ''); cache[a] = `🌅 صبح بخیر! گزارش امروز ${(ISP[a] || [])[0] || ''}\n\n` + String(now).split('\n').slice(0, 6).join('\n') + '\n\n' + String(fc).replace(/<[^>]+>/g, '').split('\n').slice(1, 6).join('\n') + '\n\n🔕 خاموش: «گزارش صبح خاموش»' }
    const r = await tg(env, 'sendMessage', { chat_id: k.name.slice(4), text: cache[a].slice(0, 3900), link_preview_options: { is_disabled: true } })
    if (!r.ok && /blocked|not found|deactivated/i.test(r.description || '')) await kv.delete(k.name)
  }
}
