// National internet layer of the radar: is Iran's (or one operator's) internet itself up, beside our «what works
// through filtering». Public measurement, no user data:
//   IODA (Georgia Tech, open API): BGP — how many of the country's/operator's address blocks are announced;
//     active probing — how many of its /24 blocks answer pings from outside; telescope — background traffic
//   Cloudflare Radar (needs a token with «Radar Read» in CF_API_TOKEN; skipped quietly without it): HTTP traffic
//     from Iran and Cloudflare's confirmed outage notes
// Every series is shown as % of its own usual (the median of the 7 days before), so a 30% fall is obvious at a glance.
import { ISP } from './radar.js';

const IODA = 'https://api.ioda.inetintel.cc.gatech.edu/v2';
const MAIN = [197207, 44244, 58224, 57218, 31549, 43754, 16322, 50810]; // the operators watched one by one
const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const median = a => { const s = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
async function getJ(u, h) { const r = await fetch(u, { headers: { 'User-Agent': 'V2Fall-radar/1 (+https://v2fall.com/radar)', Accept: 'application/json', ...(h || {}) } }); if (!r.ok) throw new Error(String(r.status)); return r.json(); }

// IODA raw signals of one entity over [from, until] → {bgp:[...], probe:[...], tele:[...]} each [[unix, value], …] hourly
async function iodaSignals(type, code, from, until) {
  const j = await getJ(`${IODA}/signals/raw/${type}/${code}?from=${from}&until=${until}`);
  const out = {};
  for (const s of (j.data || []).flat()) {
    const k = { bgp: 'bgp', 'ping-slash24': 'probe', 'merit-nt': 'tele' }[s.datasource]; if (!k || !Array.isArray(s.values)) continue;
    const step = s.step || 300, pts = [];
    // to hours: the mean of each hour's points
    const by = new Map();
    s.values.forEach((v, i) => { if (v == null) return; const t = Math.floor((s.from + i * step) / 3600) * 3600; const b = by.get(t) || [0, 0]; b[0] += v; b[1]++; by.set(t, b); });
    for (const [t, b] of [...by].sort((x, y) => x[0] - y[0])) pts.push([t, b[0] / b[1]]);
    out[k] = pts;
  }
  return out;
}
// as % of usual: the last 48 h against the median of the 7 days before
function norm(pts, cut) {
  const base = median(pts.filter(p => p[0] < cut).map(p => p[1])); if (!base) return null;
  return pts.filter(p => p[0] >= cut).map(p => [p[0], Math.round(1000 * p[1] / base) / 10]);
}
async function cfRadar(env, path) {
  if (!env.CF_API_TOKEN) return null;
  const j = await getJ('https://api.cloudflare.com/client/v4/radar/' + path, { Authorization: 'Bearer ' + env.CF_API_TOKEN });
  return j && j.success ? j.result : null;
}
// the whole picture for the page and the app (cached 10 min in KV)
export async function national(env) {
  const kv = env.CODES; try { const c = kv && await kv.get('nat:sum'); if (c) return JSON.parse(c); } catch (e) {}
  const until = Math.floor(Date.now() / 1000 / 3600) * 3600, from = until - 9 * 86400, cut = until - 48 * 3600;
  const out = { at: Date.now(), ir: null, ops: [], traffic: null, cfOut: [] };
  try { const s = await iodaSignals('country', 'IR', from, until); out.ir = { bgp: norm(s.bgp || [], cut), probe: norm(s.probe || [], cut), tele: norm(s.tele || [], cut) }; } catch (e) {}
  await Promise.all(MAIN.map(async a => {
    try { const s = await iodaSignals('asn', a, until - 4 * 86400, until), c2 = until - 12 * 3600;
      const p = norm(s.probe || [], c2), b = norm(s.bgp || [], c2);
      out.ops.push({ a, probe: p ? p.slice(-12) : null, bgp: b ? b.slice(-12) : null }); } catch (e) {}
  }));
  out.ops.sort((x, y) => MAIN.indexOf(x.a) - MAIN.indexOf(y.a));
  try {
    const r = await cfRadar(env, 'http/timeseries?location=IR&dateRange=9d&aggInterval=1h&format=json');
    const s = r && (r.serie_0 || r.main); if (s && s.timestamps) out.traffic = norm(s.timestamps.map((t, i) => [Math.floor(Date.parse(t) / 1000), +s.values[i]]), cut);
  } catch (e) {}
  try {
    const r = await cfRadar(env, 'annotations/outages?location=IR&dateRange=30d&limit=10&format=json');
    out.cfOut = ((r && r.annotations) || []).map(x => ({ id: x.id, start: x.startDate, end: x.endDate || null, d: String(x.description || '').slice(0, 300), asns: (x.asns || []).slice(0, 6), cause: x.outage && x.outage.outageCause, type: x.outage && x.outage.outageType }));
  } catch (e) {}
  try { await kv.put('nat:sum', JSON.stringify(out), { expirationTtl: 600 }); } catch (e) {}
  return out;
}
const last = (pts, n) => { const v = (pts || []).slice(-n).map(p => p[1]); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
// channel posts: the country or one operator falls off the internet (from outside, so it shows even when the
// people inside cannot report), and Cloudflare's confirmed outage notes for Iran. Once per thing per 6 hours.
export async function nationalAlerts(env, sign) {
  const kv = env.CODES; if (!kv || !env.TELEGRAM_BOT_TOKEN) return 0;
  if (await kv.get('nat:chk')) return 0;
  await kv.put('nat:chk', '1', { expirationTtl: 600 });
  const n = await national(env), chat = env.RADAR_CHANNEL || '@v2fall', posts = [];
  const tail = '\n\n📡 رادار زنده: v2fall.com/radar\n🔎 اندازه‌گیری از بیرون ایران (BGP و پینگ شبکه‌ها)؛ وقتی اینترنت قطع است هم کار می‌کند.';
  const state = async (key, down, upText, downText) => {
    const was = await kv.get(key);
    if (down && !was) { await kv.put(key, String(Date.now()), { expirationTtl: 3 * 86400 }); posts.push(downText); }
    else if (!down && was && Date.now() - +was > 30 * 60e3) { await kv.delete(key); posts.push(upText(Math.max(1, Math.round((Date.now() - +was) / 3600e3)))); }
  };
  if (n.ir && n.ir.probe) {
    const p = last(n.ir.probe, 2), b = last(n.ir.bgp, 2);
    if (p != null) {
      const down = p <= 85 || (b != null && b <= 92);
      await state('nat:ir', down, h => `🟢 اینترنت ایران به حالت عادی برگشت\n\nدسترس‌پذیری شبکه‌های ایران از بیرون دوباره به حدود ${FA(Math.round(p))}٪ معمول رسید. قطعی حدود ${FA(h)} ساعت بود.${tail}\n\n#قطعی_اینترنت #رادار_فیلترینگ`,
        `🔴 افت اینترنت کل ایران\n\nاز بیرون فقط حدود ${FA(Math.round(p))}٪ از شبکه‌های ایران مثل همیشه جواب می‌دهند${b != null ? ` و ${FA(Math.round(b))}٪ مسیرهای اینترنتی (BGP) اعلام شده‌اند` : ''}. یعنی بخشی از اینترنت کشور قطع شده، نه فقط فیلترینگ.\n\n💡 اگر هنوز وصلی: در V2Fall «آماده شو برای قطعی» را بزن و اشتراک‌ها را به‌روز کن.${tail}\n\n#قطعی_اینترنت #ایران`);
    }
  }
  for (const o of n.ops) {
    const p = last(o.probe, 2), b = last(o.bgp, 2); if (p == null || !ISP[o.a]) continue;
    const name = ISP[o.a][0];
    await state('nat:op:' + o.a, p <= 75 || (b != null && b <= 85), h => `🟢 شبکهٔ ${name} برگشت\n\nشبکه‌های ${name} دوباره از بیرون جواب می‌دهند (حدود ${FA(Math.round(p))}٪ معمول). قطعی حدود ${FA(h)} ساعت بود.${tail}\n\n#قطعی_اینترنت #${name.replace(/[\s‌]+/g, '_')}`,
      `🔴 قطعی شبکهٔ ${name}\n\nاز بیرون فقط حدود ${FA(Math.round(p))}٪ از شبکه‌های ${name} مثل همیشه جواب می‌دهند. این قطعی خود شبکه است، نه فیلترینگ یا سرور شما.${tail}\n\n#قطعی_اینترنت #${name.replace(/[\s‌]+/g, '_')}`);
  }
  for (const x of n.cfOut || []) {
    if (!x.id || Date.now() - Date.parse(x.start) > 2 * 86400e3 || await kv.get('nat:cf:' + x.id)) continue;
    await kv.put('nat:cf:' + x.id, '1', { expirationTtl: 40 * 86400 });
    posts.push(`📢 قطعی تأییدشده در ایران\n\n${x.d || 'یک قطعی اینترنت در ایران ثبت شد.'}${x.asns.length ? `\nشبکه‌ها: ${x.asns.map(a => (ISP[a] || [])[0] || 'AS' + a).join('، ')}` : ''}${tail}\n\n#قطعی_اینترنت #ایران`);
  }
  for (const t of posts.slice(0, 4)) await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: t + (sign ? '\n\n' + sign : ''), link_preview_options: { is_disabled: true } }) }).catch(() => {});
  return posts.length;
}
