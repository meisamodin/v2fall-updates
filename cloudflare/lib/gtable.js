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
export function tableSvg(title, sub, rows) {
  const W = 1080, top = 230, rh = 70, H = top + rows.length * rh + 80
  const X = { rank: W - 72, team: W - 130, gp: 410, gd: 270, pts: 112 }
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Vazirmatn">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10203a"/><stop offset="1" stop-color="#0a111d"/></linearGradient>
<linearGradient id="hl" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#f59e0b" stop-opacity=".34"/><stop offset="1" stop-color="#f59e0b" stop-opacity=".07"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
${wmark(W, H)}
<text x="${W - 60}" y="96" text-anchor="end" direction="rtl" font-size="52" font-weight="800" fill="#fff">${esc(title)}</text>
<text x="${W - 60}" y="148" text-anchor="end" direction="rtl" font-size="27" fill="#94a3b8">${esc(sub)}</text>
<g font-size="24" fill="#64748b" font-weight="600"><text x="${X.team}" y="${top - 18}" text-anchor="end" direction="rtl">تیم</text><text x="${X.gp}" y="${top - 18}" text-anchor="middle">بازی</text><text x="${X.gd}" y="${top - 18}" text-anchor="middle">تفاضل</text><text x="${X.pts}" y="${top - 18}" text-anchor="middle">امتیاز</text></g>`
  rows.forEach((r, i) => {
    const y = top + i * rh, cy = y + rh / 2 + 11, gd = +r.gd || 0
    if (r.hl) o += `<rect x="30" y="${y + 4}" width="${W - 60}" height="${rh - 8}" rx="18" fill="url(#hl)" stroke="#f59e0b" stroke-opacity=".6"/>`
    else if (i % 2 === 0) o += `<rect x="30" y="${y + 4}" width="${W - 60}" height="${rh - 8}" rx="18" fill="#ffffff" fill-opacity=".035"/>`
    if (r.zc) o += `<rect x="${W - 40}" y="${y + 14}" width="6" height="${rh - 28}" rx="3" fill="${esc(r.zc)}"/>`
    o += `<text x="${X.rank}" y="${cy}" text-anchor="middle" font-size="29" font-weight="700" fill="${r.hl ? '#fbbf24' : '#cbd5e1'}">${fa(r.rank)}</text>
<text x="${X.team}" y="${cy}" text-anchor="end" direction="rtl" font-size="31" font-weight="${r.hl ? 800 : 600}" fill="#f1f5f9">${esc(String(r.name).slice(0, 26))}</text>
<text x="${X.gp}" y="${cy}" text-anchor="middle" font-size="29" fill="#cbd5e1">${fa(r.gp)}</text>
<text x="${X.gd}" y="${cy}" text-anchor="middle" direction="ltr" font-size="29" fill="${gd > 0 ? '#4ade80' : gd < 0 ? '#f87171' : '#cbd5e1'}">${gd > 0 ? '+' : gd < 0 ? '-' : ''}${fa(Math.abs(gd))}</text>
<text x="${X.pts}" y="${cy}" text-anchor="middle" font-size="33" font-weight="800" fill="#fff">${fa(r.pts)}</text>`
  })
  return o + `<text x="${W / 2}" y="${H - 30}" text-anchor="middle" direction="rtl" font-size="26" font-weight="700" fill="#94a3b8">ساخته شده توسط V2Fall</text></svg>`
}
// send the picture; false when this host can't draw (then the caller sends text)
export async function sendTablePhoto(env, chat, caption, svg) {
  if (typeof globalThis.__svgPng !== 'function') return false
  try {
    const png = globalThis.__svgPng(svg), fd = new FormData()
    fd.append('chat_id', String(chat)); fd.append('caption', caption); fd.append('parse_mode', 'HTML'); fd.append('disable_notification', 'true')
    fd.append('photo', new Blob([png], { type: 'image/png' }), 'table.png')
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendPhoto`, { method: 'POST', body: fd }); const j = await r.json()
    return !!j.ok
  } catch (e) { return false }
}
