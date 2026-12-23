// A NetBlocks-style picture for the radar's channel alerts: connection success of the big operators, hour by hour over
// the last 3 days (Tehran time), the operator of the alert drawn bold, a table of «lowest» and «now» beside it. Drawn
// by QuickChart (Chart.js) from our own numbers; when the picture cannot be made the alert goes as text, as before.
import { ISP } from './radar.js'

const COLORS = ['#4f8fe6', '#e0a080', '#a7a63a', '#3fb6e6', '#c06aa0', '#8fd18a', '#2aa0b8', '#9fb0e0', '#e88fd0', '#b09a60', '#5ccf9a', '#f0a860']
const TEH = h => new Date(h * 3600000 + 12600000)
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export async function opSeries(db, hours = 72) {
  const h = Math.floor(Date.now() / 3600000), from = h - hours + 1
  const r = (await db.prepare('SELECT h, a, SUM(n) AS n, SUM(ok) AS ok FROM radar WHERE h >= ? GROUP BY h, a').bind(from).all().catch(() => ({ results: [] }))).results || []
  const by = new Map()
  for (const x of r) { if (!ISP[x.a]) continue; const o = by.get(x.a) || { a: x.a, n: 0, pts: new Map() }; o.n += x.n; o.pts.set(x.h, [x.n, x.ok]); by.set(x.a, o) }
  const hs = []; for (let k = from; k <= h; k++) hs.push(k)
  // 3-hour rolling sums: a few reports in a quiet hour do not draw a cliff
  const series = [...by.values()].filter(o => o.n >= 60).sort((p, q) => q.n - p.n).slice(0, 8).map(o => {
    const v = hs.map((k, i) => { let n = 0, ok = 0; for (let j = Math.max(0, i - 2); j <= i; j++) { const p = o.pts.get(hs[j]); if (p) { n += p[0]; ok += p[1] } } return n >= 6 ? Math.round(1000 * ok / n) / 10 : null })
    const real = v.filter(x => x != null), now = [...v].reverse().find(x => x != null)
    return { a: o.a, name: ISP[o.a][1], v, min: real.length ? Math.round(Math.min(...real)) : null, now: now != null ? Math.round(now) : null }
  })
  return { hs, series }
}

export function chartConfig(data, focus, title, sub) {
  const labels = data.hs.map(k => { const d = TEH(k), hh = `${String(d.getUTCHours()).padStart(2, '0')}:00`; return [hh, `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`] })
  const ds = data.series.map((s, i) => {
    const f = s.a === focus, c = f ? '#ff5a5f' : COLORS[i % COLORS.length]
    return { label: `${s.name.padEnd(9)} low ${String(s.min ?? '—').padStart(3)}%  now ${String(s.now ?? '—').padStart(3)}%`, data: s.v, borderColor: c, backgroundColor: c, borderWidth: f ? 3.5 : 1.6, pointRadius: 0, tension: 0.25, spanGaps: true, fill: false, order: f ? 0 : 1 }
  })
  return {
    type: 'line',
    data: { labels, datasets: ds },
    options: {
      layout: { padding: { left: 10, right: 20, top: 6, bottom: 6 } },
      plugins: {
        title: { display: true, text: title, color: '#e8e8e8', font: { size: 24, weight: '600' }, padding: { top: 10, bottom: 4 } },
        subtitle: { display: !!sub, text: sub || '', color: '#ff8a8d', font: { size: 17 }, padding: { bottom: 12 } },
        legend: { position: 'right', labels: { color: '#d8d8d8', boxWidth: 26, boxHeight: 10, padding: 12, font: { size: 14, family: 'monospace' } } },
      },
      scales: {
        y: { min: 0, max: 100, ticks: { color: '#bdbdbd', font: { size: 16 }, stepSize: 20, callback: 'PCT' }, grid: { color: 'rgba(255,255,255,.10)' }, title: { display: true, text: 'Connection success (%)', color: '#bdbdbd', font: { size: 16 } } },
        x: { ticks: { color: '#bdbdbd', font: { size: 14 }, maxRotation: 0, autoSkip: false, callback: 'XT' }, grid: { color: 'rgba(255,255,255,.07)' } },
      },
    },
  }
}

// x ticks: every 6 hours, the date under midnight; the watermark like NetBlocks', in the bottom-left of the chart
const XT = '"callback":function(v,i){var l=this.getLabelForValue(v);if(!l||!l.length)return"";var hh=+l[0].slice(0,2);if(hh%6)return null;return hh===0?[l[0],l[1]]:l[0]}'
const WM = '{id:"wm",afterDraw:function(c){var a=c.chartArea,x=c.ctx;x.save();x.fillStyle="rgba(255,255,255,0.13)";x.font="800 50px sans-serif";x.textBaseline="bottom";x.fillText("V2FALL RADAR",a.left+24,a.bottom-46);x.font="500 22px sans-serif";x.fillText("v2fall.com/radar  \u00b7  anonymous app reports",a.left+26,a.bottom-18);x.restore()}}'
export const chartJs = cfg => JSON.stringify(cfg).replace('"callback":"PCT"', '"callback":function(v){return v+"%"}').replace('"callback":"XT"', XT).replace(/\}$/, ',"plugins":[' + WM + ']}')
// the picture (PNG bytes) or null
export async function chartPng(cfg) {
  // the y ticks need a «%»: QuickChart takes the chart as JavaScript text for that
  const js = chartJs(cfg)
  try {
    const r = await fetch('https://quickchart.io/chart', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chart: js, width: 1280, height: 720, devicePixelRatio: 1.5, backgroundColor: '#18191c', format: 'png', version: '4' }), signal: AbortSignal.timeout(15000) })
    if (!r.ok || !/image\/png/.test(r.headers.get('content-type') || '')) return null
    const b = await r.arrayBuffer(); return b.byteLength > 5000 ? b : null
  } catch (e) { return null }
}

// a channel post with the picture: the text as its caption when it fits (1024), else the picture then the text
export async function postWithChart(env, chat, text, focus, sub) {
  const send = (m, body) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${m}`, body).then(r => r.json()).catch(() => ({ ok: false }))
  let png = null
  try { const d = await opSeries(env.STATS); if (d.series.length) png = await chartPng(chartConfig(d, focus, 'Iran internet: connection success by operator - last 3 days (Tehran time)', sub)) } catch (e) {}
  if (png) {
    const f = new FormData(); f.append('chat_id', chat); f.append('photo', new Blob([png], { type: 'image/png' }), 'v2fall-radar.png')
    const cap = text.length <= 1024; if (cap) f.append('caption', text)
    const r = await send('sendPhoto', { method: 'POST', body: f })
    if (r.ok && cap) return r
  }
  return send('sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, link_preview_options: { is_disabled: true } }) })
}
