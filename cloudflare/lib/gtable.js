// A league table as a picture (27 Dec, owner: «send the table as an image, complete»). Drawn as SVG here; turned into
// PNG only on the bot's own server, where globalThis.__svgPng exists (bothost/server.mjs, resvg + Vazirmatn).
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// owner (28 Dec): «put a tag on it so nobody copies it» — a faint tiled, slanted V2Fall mark behind the whole table
// (hard to crop out) plus a signature line at the bottom
function wmark(W, H) {
  let t = ''
  for (let y = 60, r = 0; y < H + 200; y += 190, r++) for (let x = -200 + (r % 2) * 170; x < W + 200; x += 340)
    t += `<text x="${x}" y="${y}" transform="rotate(-24 ${x} ${y})" font-size="42" font-weight="800">V2Fall</text>`
  return `<g fill="#ffffff" fill-opacity=".045" text-anchor="middle">${t}</g>`
}
// ESPN's zone notes in Persian (the coloured bar beside the rank)
function zoneFa(n) {
  const t = String(n).toLowerCase()
  if (/champions league/.test(t)) return /qualif/.test(t) ? 'مقدماتی لیگ قهرمانان' : 'لیگ قهرمانان'
  if (/europa league/.test(t)) return /qualif/.test(t) ? 'مقدماتی لیگ اروپا' : 'لیگ اروپا'
  if (/conference/.test(t)) return 'لیگ کنفرانس'
  if (/relegation/.test(t)) return /playoff|play-off/.test(t) ? 'پلی‌آف سقوط' : 'سقوط'
  if (/promotion/.test(t)) return /playoff|play-off/.test(t) ? 'پلی‌آف صعود' : 'صعود'
  if (/playoff|play-off/.test(t)) return 'پلی‌آف'
  if (/champion|title/.test(t)) return 'قهرمانی'
  return String(n).slice(0, 30)
}
export function tableSvg(title, sub, rows) {
  const W = 1080, top = 230, rh = 70
  const zones = []; rows.forEach(r => { if (r.zc && r.zn && !zones.some(z => z[0] === r.zc)) zones.push([r.zc, zoneFa(r.zn)]) })
  const H = top + rows.length * rh + 40 + Math.ceil(zones.length / 2) * 44 + 70
  const X = { rank: W - 72, team: W - 125, gp: 545, w: 478, d: 406, l: 334, gl: 255, gd: 165, pts: 72 }
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Vazirmatn">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10203a"/><stop offset="1" stop-color="#0a111d"/></linearGradient>
<linearGradient id="hl" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#f59e0b" stop-opacity=".34"/><stop offset="1" stop-color="#f59e0b" stop-opacity=".07"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
${wmark(W, H)}
<text x="${W - 60}" y="96" text-anchor="end" direction="rtl" font-size="52" font-weight="800" fill="#fff">${esc(title)}</text>
<text x="${W - 60}" y="148" text-anchor="end" direction="rtl" font-size="27" fill="#94a3b8">${esc(sub)}</text>
<g font-size="21" fill="#64748b" font-weight="600" text-anchor="middle"><text x="${X.team}" y="${top - 18}" text-anchor="end" direction="rtl">تیم</text><text x="${X.gp}" y="${top - 18}">بازی</text><text x="${X.w}" y="${top - 18}">برد</text><text x="${X.d}" y="${top - 18}">مساوی</text><text x="${X.l}" y="${top - 18}">باخت</text><text x="${X.gl}" y="${top - 18}">گل</text><text x="${X.gd}" y="${top - 18}">تفاضل</text><text x="${X.pts}" y="${top - 18}">امتیاز</text></g>`
  rows.forEach((r, i) => {
    const y = top + i * rh, cy = y + rh / 2 + 11, gd = +r.gd || 0
    if (r.hl) o += `<rect x="30" y="${y + 4}" width="${W - 60}" height="${rh - 8}" rx="18" fill="url(#hl)" stroke="#f59e0b" stroke-opacity=".6"/>`
    else if (i % 2 === 0) o += `<rect x="30" y="${y + 4}" width="${W - 60}" height="${rh - 8}" rx="18" fill="#ffffff" fill-opacity=".035"/>`
    if (r.zc) o += `<rect x="${W - 40}" y="${y + 14}" width="6" height="${rh - 28}" rx="3" fill="${esc(r.zc)}"/>`
    o += `<text x="${X.rank}" y="${cy}" text-anchor="middle" font-size="29" font-weight="700" fill="${r.hl ? '#fbbf24' : '#cbd5e1'}">${fa(r.rank)}</text>
<text x="${X.team}" y="${cy}" text-anchor="end" direction="rtl" font-size="29" font-weight="${r.hl ? 800 : 600}" fill="#f1f5f9">${esc(String(r.name).slice(0, 17))}</text>
<g text-anchor="middle" font-size="28" fill="#cbd5e1"><text x="${X.gp}" y="${cy}">${fa(r.gp)}</text><text x="${X.w}" y="${cy}">${fa(r.w ?? '')}</text><text x="${X.d}" y="${cy}">${fa(r.d ?? '')}</text><text x="${X.l}" y="${cy}">${fa(r.l ?? '')}</text>
<text x="${X.gl}" y="${cy}" direction="ltr" font-size="25" fill="#94a3b8">${r.gf !== '' && r.gf != null ? fa(r.gf) + ':' + fa(r.ga) : ''}</text></g>
<text x="${X.gd}" y="${cy}" text-anchor="middle" direction="ltr" font-size="29" fill="${gd > 0 ? '#4ade80' : gd < 0 ? '#f87171' : '#cbd5e1'}">${gd > 0 ? '+' : gd < 0 ? '-' : ''}${fa(Math.abs(gd))}</text>
<text x="${X.pts}" y="${cy}" text-anchor="middle" font-size="33" font-weight="800" fill="#fff">${fa(r.pts)}</text>`
  })
  const ly = top + rows.length * rh + 40
  zones.forEach(([c, n], i) => { const x = i % 2 ? W / 2 - 40 : W - 60, y = ly + Math.floor(i / 2) * 44
    o += `<rect x="${x - 14}" y="${y - 20}" width="14" height="24" rx="4" fill="${esc(c)}"/><text x="${x - 26}" y="${y}" text-anchor="end" direction="rtl" font-size="23" fill="#94a3b8">${esc(n)}</text>` })
  return o + `<g font-size="26" font-weight="700" fill="#94a3b8"><text x="${W / 2 + 150}" y="${H - 30}" text-anchor="end" direction="rtl">ساخته شده توسط</text><text x="${W / 2 - 60}" y="${H - 30}" text-anchor="end" fill="#e2e8f0">V2Fall</text></g></svg>`
}
// send the picture; false when this host can't draw (then the caller sends text)
export async function sendTablePhoto(env, chat, caption, svg, reply) {
  if (typeof globalThis.__svgPng !== 'function') { globalThis.__renderLast = { at: new Date().toISOString(), err: 'no renderer' }; return false }
  try {
    const t0 = Date.now(), png = globalThis.__svgPng(svg), fd = new FormData(); globalThis.__renderMs = Date.now() - t0
    fd.append('chat_id', String(chat)); fd.append('caption', caption); fd.append('parse_mode', 'HTML'); fd.append('disable_notification', 'true'); if (reply) { fd.append('reply_to_message_id', String(reply)); fd.append('allow_sending_without_reply', 'true') }
    fd.append('photo', new Blob([png], { type: 'image/png' }), 'table.png')
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendPhoto`, { method: 'POST', body: fd, signal: AbortSignal.timeout(25000) }); const j = await r.json()
    if (!j.ok) globalThis.__renderLast = { at: new Date().toISOString(), tg: String(j.description || r.status).slice(0, 160) }
    return !!j.ok
  } catch (e) { globalThis.__renderLast = { at: new Date().toISOString(), err: String(e && e.message || e).slice(0, 160) }; return false }
}

// 28 Dec: the radar of one operator as a picture — 24 hourly bars of connection success (colour by how good), with
// the number of tests under them, the same dark style and watermark as the tables
export function radarSvg(title, sub, bars) {
  const W = 1080, H = 760, x0 = 60, x1 = W - 60, y0 = 190, y1 = 600, bw = (x1 - x0) / Math.max(1, bars.length)
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Vazirmatn">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1222"/><stop offset="1" stop-color="#111a30"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>${wmark(W, H)}
<text x="${W - 60}" y="92" text-anchor="end" direction="rtl" font-size="46" font-weight="800" fill="#f8fafc">${esc(title)}</text>
<text x="${W - 60}" y="140" text-anchor="end" direction="rtl" font-size="26" fill="#94a3b8">${esc(sub)}</text>`
  for (const p of [0, 25, 50, 75, 100]) { const y = y1 - (y1 - y0) * p / 100; o += `<line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" stroke="#ffffff" stroke-opacity=".08"/><text x="${x0 - 8}" y="${y + 8}" text-anchor="end" font-size="20" fill="#64748b">${fa(p)}</text>` }
  bars.forEach((b, i) => {
    const x = x0 + i * bw + bw * .14, w = bw * .72
    if (!b.n) { o += `<rect x="${x}" y="${y1 - 4}" width="${w}" height="4" rx="2" fill="#334155"/>`; return }
    const p = Math.round(100 * b.ok / b.n), h = Math.max(4, (y1 - y0) * p / 100), c = p >= 70 ? '#22c55e' : p >= 40 ? '#f59e0b' : '#ef4444'
    o += `<rect x="${x}" y="${y1 - h}" width="${w}" height="${h}" rx="6" fill="${c}" fill-opacity=".9"/>`
    if (i % 3 === 0) o += `<text x="${x + w / 2}" y="${y1 + 36}" text-anchor="middle" font-size="22" fill="#94a3b8">${fa(b.hr)}</text>`
  })
  const all = bars.reduce((s, b) => s + b.n, 0), ok = bars.reduce((s, b) => s + b.ok, 0)
  o += `<text x="${W - 60}" y="${y1 + 92}" text-anchor="end" direction="rtl" font-size="28" font-weight="700" fill="#e2e8f0">موفقیت اتصال در ۲۴ ساعت: ${fa(all ? Math.round(100 * ok / all) : 0)}٪ از ${fa(all)} اتصال</text>
<g font-size="22" fill="#94a3b8"><rect x="60" y="${y1 + 70}" width="18" height="18" rx="4" fill="#22c55e"/><text x="86" y="${y1 + 86}">خوب</text><rect x="170" y="${y1 + 70}" width="18" height="18" rx="4" fill="#f59e0b"/><text x="196" y="${y1 + 86}">متوسط</text><rect x="320" y="${y1 + 70}" width="18" height="18" rx="4" fill="#ef4444"/><text x="346" y="${y1 + 86}">بد</text></g>
<g font-size="26" font-weight="700" fill="#94a3b8"><text x="${W / 2 + 150}" y="${H - 30}" text-anchor="end" direction="rtl">ساخته شده توسط</text><text x="${W / 2 - 60}" y="${H - 30}" text-anchor="end" fill="#e2e8f0">V2Fall</text></g></svg>`
  return o
}
