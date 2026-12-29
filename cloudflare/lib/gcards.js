// Picture cards (owner, 28 Dec: «همه رو بساز»), drawn like the league tables (gtable.js) and sent with sendTablePhoto —
// a host that cannot draw sends the old text instead:
//   · «فوتبال امروز» / «بازی‌های امشب»: the day's games of the big leagues as one picture
//   · the end of a match: score, scorers and red cards (groups that turn «🏁 کارت پایان بازی» on in /panel; no clips)
//   · the group's day at 22:00 Tehran: messages, people, the most active members, the busiest hour and what was talked
//     about (groups that turn «🖼 خلاصه‌ی روز گروه» on in /panel). Both off by default.
import { FS } from './feed.js'
import { runChain } from './llm.js'
import { sendTablePhoto } from './gtable.js'
import { n10On } from './gnext10.js'

const fa = n => String(n ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cut = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const W = 1080
const head = (H, title, sub) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Vazirmatn">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10203a"/><stop offset="1" stop-color="#0a111d"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<text x="${W - 60}" y="96" text-anchor="end" direction="rtl" font-size="52" font-weight="800" fill="#fff">${esc(title)}</text>
${sub ? `<text x="${W - 60}" y="148" text-anchor="end" direction="rtl" font-size="27" fill="#94a3b8">${esc(sub)}</text>` : ''}`
const foot = H => `<g font-size="26" font-weight="700" fill="#94a3b8"><text x="${W / 2 + 150}" y="${H - 30}" text-anchor="end" direction="rtl">ساخته شده توسط</text><text x="${W / 2 - 60}" y="${H - 30}" text-anchor="end" fill="#e2e8f0">V2Fall</text></g></svg>`

// ---- the day's games: [{ name, games: [{ h, a, hs, as, state, at (Tehran «۲۱:۳۰»), clock }] }] ----
export function gamesSvg(title, sub, groups) {
  const rows = groups.reduce((n, g) => n + 1 + g.games.length, 0), H = 200 + rows * 66 + groups.length * 18 + 90
  let o = head(H, title, sub), y = 200
  for (const g of groups) {
    o += `<rect x="40" y="${y}" width="${W - 80}" height="52" rx="14" fill="#1e3a5f" opacity=".75"/><text x="${W - 64}" y="${y + 36}" text-anchor="end" direction="rtl" font-size="28" font-weight="800" fill="#bfdbfe">${esc(g.name)}</text>`
    y += 66
    for (const m of g.games) {
      const live = m.state === 'in', done = m.state === 'post', mid = W / 2
      const score = m.state === 'pre' ? fa(m.at) : `${fa(m.hs ?? 0)} - ${fa(m.as ?? 0)}`
      o += `<text x="${mid + 110}" y="${y + 30}" text-anchor="start" direction="rtl" font-size="30" font-weight="700" fill="#f1f5f9">${esc(cut(m.h, 16))}</text>`
      o += `<text x="${mid - 110}" y="${y + 30}" text-anchor="end" direction="rtl" font-size="30" font-weight="700" fill="#f1f5f9">${esc(cut(m.a, 16))}</text>`
      o += `<rect x="${mid - 90}" y="${y - 6}" width="180" height="50" rx="12" fill="${live ? '#7f1d1d' : done ? '#14532d' : '#1f2937'}"/>`
      o += `<text x="${mid}" y="${y + 29}" text-anchor="middle" direction="ltr" font-size="30" font-weight="800" fill="#fff">${esc(score)}</text>`
      if (live) o += `<text x="${mid}" y="${y + 62}" text-anchor="middle" font-size="20" fill="#fca5a5">زنده${m.clock ? ' ' + esc(fa(String(m.clock).replace(/\D+$/, ''))) : ''}</text>`
      y += 66
    }
    y += 18
  }
  return o + `<text x="${W - 60}" y="${H - 80}" text-anchor="end" direction="rtl" font-size="22" fill="#64748b">ساعت‌ها به وقت تهران</text>` + foot(H)
}

// ---- the end of a match: { lg, h, a, hs, as, goals: [{ side: 'h'|'a', by, min }], reds: [{ side, by, min }] } ----
export function endSvg(m) {
  const G = (m.goals || []).slice(0, 10), R = (m.reds || []).slice(0, 4), lines = Math.max(G.filter(g => g.side === 'h').length, G.filter(g => g.side === 'a').length) + R.length
  const H = 560 + lines * 48 + 80
  let o = head(H, m.title || 'پایان بازی', m.lg || '')
  o += `<rect x="60" y="200" width="${W - 120}" height="230" rx="28" fill="#0f2747" stroke="#1e3a5f" stroke-width="2"/>`
  o += `<text x="${W - 120}" y="300" text-anchor="end" direction="rtl" font-size="44" font-weight="800" fill="#fff">${esc(cut(m.h, 14))}</text>`
  o += `<text x="120" y="300" text-anchor="start" direction="rtl" font-size="44" font-weight="800" fill="#fff">${esc(cut(m.a, 14))}</text>`
  o += `<text x="${W / 2}" y="395" text-anchor="middle" direction="ltr" font-size="92" font-weight="800" fill="#fbbf24">${fa(m.hs ?? 0)}  -  ${fa(m.as ?? 0)}</text>`
  let yh = 490, ya = 490
  for (const g of G) {
    const t = `${cut(g.by, 18)}${g.min ? ' – ' + fa(String(g.min).replace(/\D+$/, '')) : ''}`
    if (g.side === 'h') { o += `<text x="${W - 100}" y="${yh}" text-anchor="end" direction="rtl" font-size="28" fill="#e2e8f0">${esc(t)}</text>`; yh += 48 }
    else { o += `<text x="100" y="${ya}" text-anchor="start" direction="rtl" font-size="28" fill="#e2e8f0">${esc(t)}</text>`; ya += 48 }
  }
  let y = Math.max(yh, ya)
  for (const r of R) { o += `<text x="${r.side === 'h' ? W - 100 : 100}" y="${y}" text-anchor="${r.side === 'h' ? 'end' : 'start'}" direction="rtl" font-size="26" fill="#fca5a5">کارت قرمز: ${esc(cut(r.by, 18))}${r.min ? ' – ' + fa(String(r.min).replace(/\D+$/, '')) : ''}</text>`; y += 48 }
  return o + foot(H)
}

// ---- the group's day: { title, n, p, top: [{ n, k }], hour, topics: [..] } ----
export function daySvg(d) {
  const T = (d.topics || []).slice(0, 4), top = (d.top || []).slice(0, 5)
  const H = 330 + top.length * 60 + (T.length ? 90 + T.length * 52 : 0) + 140
  let o = head(H, 'روز گروه', cut(d.title, 40))
  const box = (x, label, val) => `<rect x="${x}" y="190" width="300" height="110" rx="20" fill="#0f2747"/><text x="${x + 150}" y="245" text-anchor="middle" font-size="40" font-weight="800" fill="#fbbf24">${esc(val)}</text><text x="${x + 150}" y="283" text-anchor="middle" direction="rtl" font-size="22" fill="#94a3b8">${esc(label)}</text>`
  o += box(W - 360, 'پیام', fa(d.n)) + box(W / 2 - 150, 'نفر', fa(d.p)) + box(60, 'شلوغ‌ترین ساعت', d.hour != null ? fa(d.hour) + ':۰۰' : '—')
  let y = 370
  o += `<text x="${W - 60}" y="${y}" text-anchor="end" direction="rtl" font-size="30" font-weight="800" fill="#e2e8f0">فعال‌ترین‌ها</text>`; y += 56
  const max = Math.max(1, ...top.map(t => t.k))
  top.forEach((t, i) => {
    const w = Math.max(8, Math.round(400 * t.k / max))
    o += `<text x="${W - 70}" y="${y}" text-anchor="end" font-size="27" fill="#94a3b8">${fa(i + 1)}</text><text x="${W - 110}" y="${y}" text-anchor="end" direction="rtl" font-size="27" fill="#f1f5f9">${esc(cut(t.n, 18))}</text>`
    o += `<rect x="${560 - w}" y="${y - 24}" width="${w}" height="28" rx="8" fill="#3b82f6" opacity=".8"/><text x="${560 - w - 12}" y="${y}" text-anchor="end" font-size="23" fill="#93c5fd">${fa(t.k)}</text>`
    y += 60
  })
  if (T.length) {
    y += 30; o += `<text x="${W - 60}" y="${y}" text-anchor="end" direction="rtl" font-size="30" font-weight="800" fill="#e2e8f0">حرف‌های امروز</text>`; y += 52
    for (const t of T) { o += `<text x="${W - 70}" y="${y}" text-anchor="end" direction="rtl" font-size="26" fill="#cbd5e1">• ${esc(cut(t, 52))}</text>`; y += 52 }
  }
  return o + foot(H)
}

// 29 Dec: the group's week (Friday 21:00, gwrap.js) — the day card's look with the week's numbers and best predictor
export function weekSvg(d) {
  const b = d.best ? cut(String(d.best.n), 12) : '—'
  return daySvg({ title: d.title, n: d.n, p: d.p, hour: null, top: d.top, topics: d.topics })
    .replace('>روز گروه<', '>هفته‌ی گروه<').replace('>حرف‌های امروز<', '>حرف‌های این هفته<')
    .replace(/>—<\/text>(<text[^>]*>)شلوغ‌ترین ساعت</, `>${esc(b)}</text>$1🏆 بهترین پیش‌بینی<`)
}

// ---- the group's day at 22:00 Tehran ----
export async function dayPicCron(env) {
  const t = new Date(Date.now() + 3.5 * 36e5); if (t.getUTCHours() !== 22 || t.getUTCMinutes() > 20) return
  const fs = FS(env), day = t.toISOString().slice(0, 10)
  let L = []; try { L = JSON.parse(await fs.get('n10:daypic') || '[]') } catch (e) {}
  const d = env.STATS; if (!L.length || !d || !d.prepare) return
  for (const chat of L) {
    const k = 'n10:dp:' + chat + ':' + day; if (await fs.get(k)) continue
    await fs.put(k, '1', { expirationTtl: 2 * 86400 })
    try {
      const since = Math.floor(Date.now() / 1000) - 86400
      const tot = await d.prepare('SELECT COUNT(*) AS n, COUNT(DISTINCT uid) AS p FROM gmsg WHERE chat = ? AND at > ? AND bot = 0').bind(+chat, since).first()
      if (!tot || (+tot.n || 0) < 20) continue
      const top = ((await d.prepare('SELECT MAX(n) AS n, COUNT(*) AS k FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY uid ORDER BY k DESC LIMIT 5').bind(+chat, since).all()).results || []).map(r => ({ n: String(r.n || '—'), k: +r.k }))
      const hrs = ((await d.prepare("SELECT ((at + 12600) / 3600) % 24 AS h, COUNT(*) AS k FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 GROUP BY h ORDER BY k DESC LIMIT 1").bind(+chat, since).all()).results || [])[0]
      const rows = ((await d.prepare('SELECT t FROM gmsg WHERE chat = ? AND at > ? AND bot = 0 AND LENGTH(t) > 12 ORDER BY RANDOM() LIMIT 200').bind(+chat, since).all()).results) || []
      let topics = []
      if (rows.length >= 15) {
        const r = await Promise.race([runChain(env, 'You sum up a Persian Telegram group\'s day. From the messages below, write 2 to 4 very short Persian lines (each under 50 characters, no bullets, no names of people, no news sources) about what the group talked about today. Plain lines only.', [{ role: 'user', content: rows.map(x => String(x.t).slice(0, 200)).join('\n').slice(0, 9000) }], { budget: 20000, maxTokens: 300, role: 'bg' }), new Promise(r => setTimeout(() => r(null), 22000))]).catch(() => null)
        topics = String(r && r.answer || '').split('\n').map(x => x.replace(/^[\s•\-*\d.]+/, '').trim()).filter(x => x.length > 3).slice(0, 4)
      }
      const g = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getChat?chat_id=${chat}`).then(r => r.json()).catch(() => null)
      const svg = daySvg({ title: g && g.ok ? g.result.title : '', n: +tot.n, p: +tot.p, top, hour: hrs ? +hrs.h : null, topics })
      await sendTablePhoto(env, chat, '🖼 <b>روز گروه</b> — تا فردا شب 🌙', svg)
    } catch (e) {}
  }
}
export const cardOn = (env, chat, k) => n10On(env, chat, k)
