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
  const fi = Math.max(0, data.series.findIndex(s => s.a === focus)), F = data.series[fi]
  // where the trouble started: the first of the last 12 hours more than 10 points under the 24 hours before it
  let since = -1
  if (F) { const v = F.v, n = v.length, base = v.slice(Math.max(0, n - 36), n - 12).filter(x => x != null); const b = base.length ? base.reduce((t, x) => t + x, 0) / base.length : null
    if (b != null) for (let k = n - 12; k < n; k++) if (v[k] != null && v[k] < b - 10) { since = k; break } }
  const ds = data.series.map((s, i) => {
    const f = i === fi
    return { label: s.name, data: s.v, borderColor: f ? '#ff6b4a' : 'rgba(150,170,200,.38)', borderWidth: f ? 3.6 : 1.3, pointRadius: 0, tension: 0.3, spanGaps: true, order: f ? 0 : 1,
      fill: f ? 'start' : false, backgroundColor: f ? 'GRAD' : 'transparent' }
  })
  return {
    type: 'line',
    data: { labels, datasets: ds },
    options: {
      layout: { padding: { left: 18, right: 250, top: 128, bottom: 18 } },
      plugins: {
        title: { display: false }, legend: { display: false },
        v2f: { fi, since, title: (F ? F.name : '') + ' - connection success', sub: sub || '', all: data.series.map(s => [s.name, s.now, s.min]), head: title },
      },
      scales: {
        y: { min: 0, max: 100, position: 'left', ticks: { color: 'rgba(200,215,235,.55)', font: { size: 15 }, stepSize: 25, callback: 'PCT' }, grid: { color: 'rgba(80,200,255,.07)' }, border: { display: false } },
        x: { ticks: { color: 'rgba(200,215,235,.6)', font: { size: 13 }, maxRotation: 0, autoSkip: false, callback: 'XT' }, grid: { display: false }, border: { color: 'rgba(80,200,255,.25)' } },
      },
    },
  }
}

// x ticks: every 6 hours, the date under midnight
const XT = '"callback":function(v,i){var l=this.getLabelForValue(v);if(!l||!l.length)return"";var hh=+l[0].slice(0,2);if(hh%6)return null;return hh===0?[l[0],l[1]]:l[0]}'
// V2Fall's own look: a deep navy card with the radar's rings sweeping from the corner, the brand and the operator at
// the top, the hours of the trouble shaded, a glowing dot with the number now at the end of the line, and every other
// operator's «now» in a column on the right
const WM = `{id:"v2f",
beforeDraw:function(c){var x=c.ctx,W=c.width,H=c.height,o=c.options.plugins.v2f;x.save();
var g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,"#0a1324");g.addColorStop(1,"#0e1c33");x.fillStyle=g;x.fillRect(0,0,W,H);
for(var r=1;r<9;r++){x.beginPath();x.arc(W*0.98,H*1.02,r*110,0,7);x.strokeStyle="rgba(64,200,255,"+(0.07-r*0.006)+")";x.lineWidth=1.2;x.stroke();}
var sw=x.createRadialGradient(W*0.98,H*1.02,0,W*0.98,H*1.02,900);sw.addColorStop(0,"rgba(64,200,255,.05)");sw.addColorStop(1,"rgba(64,200,255,0)");x.beginPath();x.moveTo(W*0.98,H*1.02);x.arc(W*0.98,H*1.02,900,Math.PI*1.12,Math.PI*1.2);x.closePath();x.fillStyle=sw;x.fill();
for(var i=0;i<W;i+=28)for(var j=0;j<H;j+=28){x.fillStyle="rgba(255,255,255,.025)";x.fillRect(i,j,1.5,1.5);}
x.fillStyle="#40c8ff";x.beginPath();x.arc(46,46,9,0,7);x.fill();x.strokeStyle="rgba(64,200,255,.5)";x.lineWidth=2;x.beginPath();x.arc(46,46,16,0,7);x.stroke();x.beginPath();x.arc(46,46,23,-0.9,0.9);x.stroke();
x.fillStyle="#e9f3ff";x.font="800 22px sans-serif";x.textBaseline="middle";x.fillText("V2FALL RADAR",80,40);x.fillStyle="rgba(200,215,235,.6)";x.font="500 14px sans-serif";x.fillText(o.head,80,62);
x.fillStyle="#ffffff";x.font="800 34px sans-serif";x.fillText(o.title,30,100);var tw=x.measureText(o.title).width;x.fillStyle="#ff8a6d";x.font="600 20px sans-serif";x.fillText(o.sub,40+tw,103);
var a=c.chartArea,sx=c.scales.x;if(o.since>=0){var x0=sx.getPixelForValue(o.since);var bg=x.createLinearGradient(x0,0,a.right,0);bg.addColorStop(0,"rgba(255,107,74,.20)");bg.addColorStop(1,"rgba(255,107,74,.06)");x.fillStyle=bg;x.fillRect(x0,a.top,a.right-x0,a.bottom-a.top);x.fillStyle="rgba(255,150,120,.95)";x.font="700 13px sans-serif";x.fillText("DISRUPTION",x0+8,a.top+14);}
x.restore();},
afterDatasetsDraw:function(c){var x=c.ctx,o=c.options.plugins.v2f,a=c.chartArea,ds=c.data.datasets,m=c.getDatasetMeta(o.fi);if(!m||!m.data.length)return;x.save();
var p=null;for(var k=m.data.length-1;k>=0;k--){if(ds[o.fi].data[k]!=null){p=m.data[k];var v=ds[o.fi].data[k];break;}}
if(p){x.shadowColor="#ff6b4a";x.shadowBlur=22;x.fillStyle="#ff6b4a";x.beginPath();x.arc(p.x,p.y,8,0,7);x.fill();x.shadowBlur=0;x.fillStyle="#fff";x.beginPath();x.arc(p.x,p.y,3.2,0,7);x.fill();
x.font="800 26px sans-serif";x.fillStyle="#ffb09c";x.textBaseline="middle";x.fillText(Math.round(v)+"%",p.x+16,p.y);}
var L=o.all,ty=a.top+6,lx=a.right+80;x.textBaseline="middle";x.font="600 13px sans-serif";x.fillStyle="rgba(200,215,235,.55)";x.fillText("NOW  (LOWEST)",lx,ty);
for(var i=0;i<L.length;i++){var y=ty+34+i*44,f=i===o.fi;x.fillStyle=f?"rgba(255,107,74,.16)":"rgba(255,255,255,.04)";x.fillRect(lx-12,y-17,164,36);x.fillStyle=f?"#ff6b4a":"rgba(150,170,200,.6)";x.fillRect(lx-12,y-17,3,36);
x.fillStyle=f?"#ffffff":"#cfdbe9";x.font=(f?"800 ":"600 ")+"15px sans-serif";x.fillText(L[i][0],lx,y);x.textAlign="right";x.font="800 16px sans-serif";x.fillStyle=f?"#ffb09c":(L[i][1]>=80?"#5be3a1":L[i][1]>=60?"#ffd166":"#ff8a6d");x.fillText((L[i][1]==null?"-":L[i][1])+"%",lx+118,y);x.font="500 11px sans-serif";x.fillStyle="rgba(200,215,235,.5)";x.fillText("("+(L[i][2]==null?"-":L[i][2])+")",lx+148,y+1);x.textAlign="left";}
x.fillStyle="rgba(200,215,235,.45)";x.font="500 12px sans-serif";x.fillText("v2fall.com/radar",lx-12,a.bottom-22);x.fillText("anonymous app reports",lx-12,a.bottom-4);x.restore();}}`
const GRAD = '"backgroundColor":function(ctx){var c=ctx.chart,a=c.chartArea;if(!a)return"rgba(255,107,74,.15)";var g=c.ctx.createLinearGradient(0,a.top,0,a.bottom);g.addColorStop(0,"rgba(255,107,74,.30)");g.addColorStop(1,"rgba(255,107,74,0)");return g}'
export const chartJs = cfg => JSON.stringify(cfg).replace('"callback":"PCT"', '"callback":function(v){return v+"%"}').replace('"callback":"XT"', XT).replace('"backgroundColor":"GRAD"', GRAD).replace(/\}$/, ',"plugins":[' + WM + ']}')
// the picture (PNG bytes) or null
export async function chartPng(cfg) {
  // the y ticks need a «%»: QuickChart takes the chart as JavaScript text for that
  const js = chartJs(cfg)
  try {
    const r = await fetch('https://quickchart.io/chart', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chart: js, width: 1280, height: 720, devicePixelRatio: 1.5, backgroundColor: '#0a1324', format: 'png', version: '4' }), signal: AbortSignal.timeout(15000) })
    if (!r.ok || !/image\/png/.test(r.headers.get('content-type') || '')) return null
    const b = await r.arrayBuffer(); return b.byteLength > 5000 ? b : null
  } catch (e) { return null }
}

// a channel post with the picture: the text as its caption when it fits (1024), else the picture then the text
export async function postWithChart(env, chat, text, focus, sub, more = []) {
  const send = (m, body) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${m}`, body).then(r => r.json()).catch(() => ({ ok: false }))
  let png = null
  try { const d = await opSeries(env.STATS); if (d.series.length) png = await chartPng(chartConfig(d, focus, 'Iran internet by operator - last 3 days, Tehran time', sub)) } catch (e) {}
  if (png) {
    const f = new FormData(); f.append('chat_id', chat); f.append('photo', new Blob([png], { type: 'image/png' }), 'v2fall-radar.png')
    const cap = text.length <= 1024; if (cap) f.append('caption', text)
    const r = await send('sendPhoto', { method: 'POST', body: f })
    // the same picture to more chats (groups that asked for the radar's alerts): Telegram's own file id, no new upload
    const fid = r.ok && r.result && r.result.photo ? r.result.photo[r.result.photo.length - 1].file_id : ''
    for (const c of (more || []).slice(0, 80)) { const x = fid && cap ? await send('sendPhoto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: c, photo: fid, caption: text }) }) : await send('sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: c, text, link_preview_options: { is_disabled: true } }) }); if (!x.ok && /chat not found|kicked|not enough rights|blocked/i.test(x.description || '')) await env.CODES.delete('rdsub:' + c).catch(() => {}) }
    if (r.ok && cap) return r
  }
  return send('sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, link_preview_options: { is_disabled: true } }) })
}
