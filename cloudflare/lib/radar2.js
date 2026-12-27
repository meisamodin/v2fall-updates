import { memLock } from './health.js'
import { postWithChart } from './radarchart.js'
// Filter Radar, second layer: datacenters, cover sites (SNI), provinces, unusual-hour detection and the daily
// report. Same rule as the rest of the radar: only counters per hour/operator, never an address or an id.
//   datacenter  which hosting provider a server sits in, found ON THE PHONE from lib/dclist.js (the number only),
//               plus a direct TCP check to one well-known host per provider from the «internet passport»
//   sni         from the passport: a TCP connect and a TLS handshake to well-known sites (SNI_LIST numbers):
//               TCP fine but TLS cut = that name is filtered on this operator (what a REALITY cover must avoid)
//   province    the nearest province capital to the phone's own rough IP location, a number 1-31, optional
import { ISP, wilson, SNI_LIST, label, dayOf, tehHour } from './radar.js';
import DCL from './dclist.js';

export const PV = [null,
  ['آذربایجان غربی', 'West Azerbaijan', 0, 0], ['آذربایجان شرقی', 'East Azerbaijan', 1, 0], ['اردبیل', 'Ardabil', 2, 0], ['گیلان', 'Gilan', 3, 0], ['مازندران', 'Mazandaran', 4, 0], ['گلستان', 'Golestan', 5, 0], ['خراسان شمالی', 'North Khorasan', 6, 0],
  ['کردستان', 'Kurdistan', 0, 1], ['زنجان', 'Zanjan', 1, 1], ['قزوین', 'Qazvin', 2, 1], ['البرز', 'Alborz', 3, 1], ['تهران', 'Tehran', 4, 1], ['سمنان', 'Semnan', 5, 1], ['خراسان رضوی', 'Razavi Khorasan', 6, 1],
  ['کرمانشاه', 'Kermanshah', 0, 2], ['همدان', 'Hamadan', 1, 2], ['مرکزی', 'Markazi', 2, 2], ['قم', 'Qom', 3, 2], ['اصفهان', 'Isfahan', 4, 2], ['یزد', 'Yazd', 5, 2], ['خراسان جنوبی', 'South Khorasan', 6, 2],
  ['ایلام', 'Ilam', 0, 3], ['لرستان', 'Lorestan', 1, 3], ['چهارمحال و بختیاری', 'Chaharmahal', 2, 3], ['کهگیلویه و بویراحمد', 'Kohgiluyeh', 3, 3], ['فارس', 'Fars', 4, 3], ['کرمان', 'Kerman', 5, 3], ['سیستان و بلوچستان', 'Sistan & Baluchestan', 6, 3],
  ['خوزستان', 'Khuzestan', 1, 4], ['بوشهر', 'Bushehr', 2, 4], ['هرمزگان', 'Hormozgan', 4, 4]];
export const DC = Object.fromEntries(DCL.p.map(([i, en, fa]) => [i, [fa, en]]));
const DC_PROBE_IDS = Object.keys(DCL.t).map(Number).sort((a, b) => a - b); // the order of the passport's bits
export const SNI_PROBE = SNI_LIST.slice(1, 25).map((_, i) => i + 1);        // the first 24 cover sites

let ready = false;
export async function init2(db) {
  if (ready) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS radar_dc (h INTEGER NOT NULL, a INTEGER NOT NULL, dc INTEGER NOT NULL, m INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (h, a, dc, m))'),
    db.prepare('CREATE TABLE IF NOT EXISTS radar_pv (h INTEGER NOT NULL, a INTEGER NOT NULL, pv INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (h, a, pv))'),
    db.prepare('CREATE TABLE IF NOT EXISTS radar_sni (h INTEGER NOT NULL, a INTEGER NOT NULL, i INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, tcp INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (h, a, i))'),
  ]);
  ready = true;
}
const UP_DC = 'INSERT INTO radar_dc (h, a, dc, m, n, ok) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(h, a, dc, m) DO UPDATE SET n = n + 1, ok = ok + excluded.ok';
const UP_PV = 'INSERT INTO radar_pv (h, a, pv, n, ok) VALUES (?, ?, ?, 1, ?) ON CONFLICT(h, a, pv) DO UPDATE SET n = n + 1, ok = ok + excluded.ok';
// the connection reports (functions/radar.js rows): x.dc and x.pv when the app sent them
export function extraRows(db, h, list) {
  const out = [];
  for (const x of list) {
    if (x.dc && DC[x.dc] && !(x.cdn)) out.push(db.prepare(UP_DC).bind(h - x.ago, x.a, x.dc, 0, x.ok));
    if (x.pv && PV[x.pv]) out.push(db.prepare(UP_PV).bind(h - x.ago, x.a, x.pv, x.ok));
  }
  return out;
}
// the passport's active checks: ?ap=<base64url {v:1, a, pv?, dc: bits answered, dct: bits tried, st: TCP bits, ss: TLS bits, sn: tried bits}>
export async function apReport(db, d) {
  let j; try { j = JSON.parse(atob(String(d).replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return 0; }
  const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  if (!j || j.v !== 1 || !int(j.a, 4294967295) || j.a < 1) return 0;
  await init2(db);
  const h = Math.floor(Date.now() / 3600000), q = [];
  const B = 2 ** DC_PROBE_IDS.length - 1, S = 2 ** SNI_PROBE.length - 1;
  if (int(j.dct, B) && int(j.dc, B)) DC_PROBE_IDS.forEach((id, i) => { if ((j.dct >> i) & 1) q.push(db.prepare(UP_DC).bind(h, j.a, id, 1, (j.dc >> i) & 1)); });
  if (int(j.sn, S) && int(j.st, S) && int(j.ss, S)) SNI_PROBE.forEach((id, i) => {
    if ((j.sn >> i) & 1) q.push(db.prepare('INSERT INTO radar_sni (h, a, i, n, tcp, ok) VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT(h, a, i) DO UPDATE SET n = n + 1, tcp = tcp + excluded.tcp, ok = ok + excluded.ok').bind(h, j.a, id, (j.st >> i) & 1, (j.ss >> i) & 1));
  });
  if (!q.length) return 0;
  await db.batch(q);
  if (Math.random() < 0.02) await db.batch(['radar_dc', 'radar_pv', 'radar_sni'].map(t => db.prepare(`DELETE FROM ${t} WHERE h < ?`).bind(h - 24 * 30)));
  return q.length;
}
const lo = (ok, n) => Math.round(wilson(ok, n) * 100);
// the datacenter radar: per operator and provider, from servers people really used (u) and from the direct checks (t),
// the last 3 days; a = 0 every named operator (the matrix), else one
// datacenter timeline: success of reaching each provider, hour by hour, last 24 h (every operator, or one)
// → {now: hour, p: [{i, fa, en, dom}], rows: [[hoursAgo, dc, n, ok], …]}; dom = Iranian datacenter (ids 40+)
export async function dcTimeline(db, a) {
  await init2(db);
  const h = Math.floor(Date.now() / 3600000);
  const r = await db.prepare(`SELECT h, dc, SUM(n) AS n, SUM(ok) AS ok FROM radar_dc WHERE h > ?${a ? ' AND a = ?' : ''} GROUP BY h, dc`).bind(...(a ? [h - 24, a] : [h - 24])).all();
  const rows = (r.results || []).map(x => [h - x.h, x.dc, x.n, x.ok]);
  const ids = [...new Set(rows.map(x => x[1]))];
  return { now: h, p: ids.map(i => ({ i, fa: (DC[i] || [])[0] || '#' + i, en: (DC[i] || [])[1] || '#' + i, dom: i >= 40 })), rows };
}
export async function dcSummary(db, a) {
  await init2(db);
  const h = Math.floor(Date.now() / 3600000);
  const r = await db.prepare(`SELECT a, dc, m, SUM(n) AS n, SUM(ok) AS ok FROM radar_dc WHERE h > ?${a ? ' AND a = ?' : ''} GROUP BY a, dc, m`).bind(...(a ? [h - 72, a] : [h - 72])).all();
  const ops = new Map();
  for (const x of r.results || []) {
    if (!a && !ISP[x.a]) continue;
    const o = ops.get(x.a) || new Map(); const p = o.get(x.dc) || { i: x.dc, u: [0, 0], t: [0, 0] };
    p[x.m ? 't' : 'u'] = [x.n, x.ok]; o.set(x.dc, p); ops.set(x.a, o);
  }
  const score = p => { const n = p.u[0] + p.t[0], ok = p.u[1] + p.t[1]; return n ? lo(ok, n) : 0; };
  const list = [...ops].map(([oa, m]) => ({ a: oa, rows: [...m.values()].filter(p => p.u[0] + p.t[0] >= 3).map(p => ({ ...p, lo: score(p), n: p.u[0] + p.t[0] })).sort((x, y) => y.lo - x.lo || y.n - x.n) }))
    .filter(o => o.rows.length).sort((x, y) => y.rows.reduce((t, p) => t + p.n, 0) - x.rows.reduce((t, p) => t + p.n, 0));
  return { p: DCL.p.map(([i, en, fa, asn]) => ({ i, en, fa, asn })), ops: list, at: Date.now() };
}
// cover sites (SNI) on one operator, 3 days: tcp = the site's address answered, ok = the TLS handshake with its name
// went through. tcp without ok = the name is filtered; neither = the address itself is unreachable
export async function sniSummary(db, a) {
  await init2(db);
  const h = Math.floor(Date.now() / 3600000);
  const r = await db.prepare('SELECT i, SUM(n) AS n, SUM(tcp) AS tcp, SUM(ok) AS ok FROM radar_sni WHERE a = ? AND h > ? GROUP BY i').bind(a, h - 72).all();
  const rows = (r.results || []).filter(x => x.n >= 3 && SNI_LIST[x.i]).map(x => ({ i: x.i, s: SNI_LIST[x.i], n: x.n, tcp: x.tcp, ok: x.ok, lo: lo(x.ok, x.n), cut: x.tcp >= 3 && x.ok / Math.max(1, x.tcp) < 0.4 ? 1 : 0 }))
    .sort((x, y) => y.lo - x.lo || y.n - x.n);
  return { a, rows, at: Date.now() };
}
// provinces, last 24 h (72 h when thin): success per province, and per operator inside it
export async function pvSummary(db) {
  await init2(db);
  const h = Math.floor(Date.now() / 3600000);
  const get = async w => (await db.prepare('SELECT pv, a, SUM(n) AS n, SUM(ok) AS ok FROM radar_pv WHERE h > ? GROUP BY pv, a').bind(h - w).all()).results || [];
  let rr = await get(24), w = 24;
  if (rr.reduce((t, x) => t + x.n, 0) < 200) { rr = await get(72); w = 72; }
  const m = new Map();
  for (const x of rr) { const p = m.get(x.pv) || { pv: x.pv, n: 0, ok: 0, ops: [] }; p.n += x.n; p.ok += x.ok; if (x.n >= 5 && ISP[x.a]) p.ops.push({ a: x.a, n: x.n, ok: x.ok }); m.set(x.pv, p); }
  const rows = [...m.values()].filter(p => PV[p.pv] && p.n >= 5).map(p => ({ ...p, lo: lo(p.ok, p.n), ops: p.ops.sort((x, y) => y.n - x.n).slice(0, 4) }));
  return { w, pv: PV.slice(1).map((p, i) => ({ i: i + 1, fa: p[0], en: p[1], x: p[2], y: p[3] })), rows, at: Date.now() };
}
// unusual now? The last 2 hours of this operator against the same 2 hours of each of the 7 days before:
// z = how many «usual spreads» it sits under its own usual (−2 or lower is a real anomaly, not just a bad evening)
export async function anomaly(db, a) {
  const h = Math.floor(Date.now() / 3600000);
  const r = await db.prepare('SELECT h, SUM(n) AS n, SUM(ok) AS ok FROM radar WHERE a = ? AND h > ? GROUP BY h').bind(a, h - 24 * 8).all();
  const by = new Map((r.results || []).map(x => [x.h, x]));
  const win = end => { let n = 0, ok = 0; for (let k = 0; k < 2; k++) { const x = by.get(end - k); if (x) { n += x.n; ok += x.ok; } } return { n, ok }; };
  const cur = win(h), past = [];
  for (let d = 1; d <= 7; d++) { const w = win(h - 24 * d); if (w.n >= 8) past.push(w.ok / w.n); }
  if (cur.n < 8 || past.length < 4) return null;
  const mean = past.reduce((t, v) => t + v, 0) / past.length, sd = Math.sqrt(past.reduce((t, v) => t + (v - mean) ** 2, 0) / past.length);
  const now = cur.ok / cur.n, z = (now - mean) / Math.max(sd, 0.04);
  return { now: Math.round(now * 100), usual: Math.round(mean * 100), z: Math.round(z * 10) / 10, days: past.length, n: cur.n };
}
// a daily text for the channel (or RADAR_DAILY_CHAT), once a day after 21:00 Tehran. The same text is at /radar?daily=1 for anyone.
const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
export async function dailyText(db) {
  const h = Math.floor(Date.now() / 3600000), today = dayOf(h);
  const r = await db.prepare('SELECT a, k, d, SUM(n) AS n, SUM(ok) AS ok FROM radar_day WHERE d >= ? GROUP BY a, k, d').bind(today - 1).all().catch(() => ({ results: [] }));
  const ops = new Map();
  for (const x of r.results || []) {
    if (!ISP[x.a]) continue;
    const o = ops.get(x.a) || { a: x.a, t: [0, 0], y: [0, 0], k: new Map() };
    if (x.d === today) { o.t[0] += x.n; o.t[1] += x.ok; const k = o.k.get(x.k) || [0, 0]; k[0] += x.n; k[1] += x.ok; o.k.set(x.k, k); } else { o.y[0] += x.n; o.y[1] += x.ok; }
    ops.set(x.a, o);
  }
  const L = [...ops.values()].filter(o => o.t[0] >= 30).sort((p, q) => q.t[0] - p.t[0]).slice(0, 8).map(o => {
    const p = Math.round(o.t[1] * 100 / o.t[0]), y = o.y[0] >= 30 ? Math.round(o.y[1] * 100 / o.y[0]) : null;
    const best = [...o.k].filter(([, v]) => v[0] >= 10).sort((x, z) => wilson(z[1][1], z[1][0]) - wilson(x[1][1], x[1][0]))[0];
    const dot = p >= 70 ? '🟢' : p >= 40 ? '🟡' : '🔴', ch = y == null ? '' : p - y >= 5 ? ` (▲ ${FA(p - y)})` : y - p >= 5 ? ` (▼ ${FA(y - p)})` : '';
    return `${dot} ${ISP[o.a][0]}: ${FA(p)}٪${ch}${best ? ` · بهترین: ${label(best[0])}` : ''}`;
  });
  if (!L.length) return null;
  const dc = await dcSummary(db, 0).catch(() => null), good = new Map();
  for (const o of (dc && dc.ops) || []) for (const p of o.rows) { const g = good.get(p.i) || [0, 0]; g[0] += p.n; g[1] += Math.round(p.lo * p.n / 100); good.set(p.i, g); }
  const dcL = [...good].filter(([, v]) => v[0] >= 20).sort((x, y) => y[1][1] / y[1][0] - x[1][1] / x[1][0]).slice(0, 3).map(([i]) => DC[i][0]);
  const date = new Date(Date.now() + 12600000).toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return `📡 گزارش روزانهٔ رادار فیلترینگ · ${date}\n\nموفقیت اتصال‌ها امروز (و تغییر نسبت به دیروز):\n${L.join('\n')}` +
    (dcL.length ? `\n\n🏢 دیتاسنترهایی که این روزها بهتر در دسترس‌اند: ${dcL.join('، ')}` : '') +
    `\n\n📊 جزئیات، نقشهٔ استان‌ها و رادار دیتاسنتر: v2fall.com/radar\n🔒 از گزارش ناشناس کاربران V2Fall؛ فقط شمارنده.\n\n#رادار_فیلترینگ #گزارش_روزانه`;
}
export async function dailyPost(env, sign) {
  const chat = env.RADAR_DAILY_CHAT || env.RADAR_CHANNEL || '@v2fall', kv = env.CODES; // the owner asked for it in the channel if (!chat || !kv || !env.TELEGRAM_BOT_TOKEN) return;
  if (new Date(Date.now() + 12600000).getUTCHours() < 21) return;
  const key = 'rad:daily:' + dayOf(Math.floor(Date.now() / 3600000)); if (await kv.get(key)) return;
  await kv.put(key, '1', { expirationTtl: 86400 * 2 });
  const t = await dailyText(env.STATS); if (!t) return;
  // kept for good: the site's dated report page (v2fall.com/report/<yyyy-mm-dd>) and its index
  const iso = new Date(Date.now() + 12600000).toISOString().slice(0, 10)
  await kv.put('rpt:' + iso, JSON.stringify({ t, at: Date.now() })).catch(() => {})
  try { const l = JSON.parse(await kv.get('rpt:list') || '[]'); if (!l.includes(iso)) { l.push(iso); await kv.put('rpt:list', JSON.stringify(l.slice(-800))) } } catch (e) {}
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: t + (sign ? '\n\n' + sign : ''), link_preview_options: { is_disabled: true } }) });
}
export { tehHour };

// ---- small disruptions to the channel (the owner asked for every real one, however small). Each kind of alert needs
// a statistically clear drop (two-proportion test, z ≤ −2.3, about 1% chance of a false alarm) AND a size floor, so a
// thin hour of reports never posts; each says how sure it is. Once per thing per window (KV), checked every 10 min.
const zDrop = (ok1, n1, ok0, n0) => { if (!n1 || !n0) return 0; const p1 = ok1 / n1, p0 = ok0 / n0, p = (ok1 + ok0) / (n1 + n0), se = Math.sqrt(Math.max(1e-9, p * (1 - p) * (1 / n1 + 1 / n0))); return (p1 - p0) / se; };
const FAp = v => FA(Math.round(v * 100)) + '٪';
const tg = s => '#' + String(s).replace(/[\s‌]+/g, '_');
// fast: the owner asked for every disruption, even a small one, to reach the channel within minutes. The last ~1-2
// hours (this hour so far and the one before) against the 6 hours before them, per operator; a clear drop (z ≤ −2,
// at least 12 points, 12+ connections) posts at once, its end posts again. Checked every minute from the ticker.
export async function quickAlerts(env, sign) {
  const kv = env.CODES, db = env.STATS; if (!kv || !db || !env.TELEGRAM_BOT_TOKEN) return;
  if (!(await memLock('rad:chk3', 240))) return; // every 4 minutes (each check reads a few thousand D1 rows)
  const h = Math.floor(Date.now() / 3600000), chat = env.RADAR_CHANNEL || '@v2fall', posts = [];
  const r = (await db.prepare('SELECT a, SUM(CASE WHEN h >= ? THEN n ELSE 0 END) AS n1, SUM(CASE WHEN h >= ? THEN ok ELSE 0 END) AS ok1, SUM(CASE WHEN h < ? THEN n ELSE 0 END) AS n0, SUM(CASE WHEN h < ? THEN ok ELSE 0 END) AS ok0 FROM radar WHERE h >= ? GROUP BY a')
    .bind(h - 1, h - 1, h - 1, h - 1, h - 7).all().catch(() => ({ results: [] }))).results || [];
  const tail = `\n\n📡 رادار زنده: v2fall.com/radar\n🔒 از گزارش ناشناس کاربران V2Fall؛ فقط شمارنده.`;
  for (const x of r) {
    if (!ISP[x.a] || x.n0 < 30) continue;
    const name = ISP[x.a][0], st = 'rad:qk:' + x.a, was = await kv.get(st), p1 = x.n1 ? x.ok1 / x.n1 : 1, p0 = x.ok0 / x.n0, z = zDrop(x.ok1, x.n1, x.ok0, x.n0);
    if (!was && x.n1 >= 12 && p0 - p1 >= 0.12 && z <= -2) {
      if (await kv.get('rad:al:' + x.a) || await kv.get('rad:mn:' + x.a)) continue; // a bigger post about it is already out
      await kv.put(st, JSON.stringify({ t: Date.now(), p0 }), { expirationTtl: 6 * 3600 });
      const sure = z <= -3.3 ? 'خیلی مطمئن' : z <= -2.6 ? 'مطمئن' : 'نسبتاً مطمئن';
      posts.push([x.a, `${ISP[x.a][1]}: ${Math.round(p0 * 100)}% -> ${Math.round(p1 * 100)}% in about the last hour`, `🟠 اختلال روی ${name}\n\nهمین حالا: در حدود یک ساعت گذشته ${FAp(p1)} اتصال‌ها روی ${name} وصل شده؛ در ۶ ساعت قبلش ${FAp(p0)} (${FA(x.n1)} اتصال، ${sure}).\n\n💡 اگر وصل نمی‌شوی: در برنامه «تست همه» بزن تا سرورِ سالم پیدا شود، یا کارت رادار را ببین که چه نوعی الان جواب می‌دهد.${tail}\n\n#رادار_فیلترینگ #اختلال ${tg(name)}`]);
    } else if (was && x.n1 >= 12 && p1 >= JSON.parse(was).p0 - 0.05) {
      await kv.delete(st); const w = JSON.parse(was), mins = Math.max(10, Math.round((Date.now() - w.t) / 60000));
      posts.push([x.a, `${ISP[x.a][1]}: back to ${Math.round(p1 * 100)}%`, `🟢 ${name} دوباره عادی شد\n\nاتصال‌ها روی ${name} دوباره ${FAp(p1)} وصل می‌شوند. اختلال حدود ${FA(mins >= 90 ? Math.round(mins / 60) + ' ساعت' : mins + ' دقیقه')} طول کشید.${tail}\n\n#رادار_فیلترینگ ${tg(name)}`]);
    }
  }
  // two or more operators at once: one «wide» post instead of several (the country-wide picture is what people need)
  const drops = posts.filter(x => x[2].startsWith('🟠'))
  if (drops.length >= 2) {
    const names = drops.map(x => ISP[x[0]][0]), lines = drops.map(x => '• ' + x[2].split('\n')[2].replace(/^همین حالا: /, ''))
    const wide = [drops[0][0], 'Several operators down at once: ' + drops.map(x => ISP[x[0]][1]).join(', '), `⚠️ اختلال هم‌زمان روی ${FA(drops.length)} اپراتور\n\n${names.join('، ')} در یک ساعت گذشته با هم افت کرده‌اند؛ این معمولاً اختلال گسترده است، نه مشکل یک اپراتور:\n${lines.join('\n')}\n\n💡 در برنامه «تست همه» بزن؛ اگر چیزی وصل نشد، حالت قطعی (تونل DNS، Ashflake) را امتحان کن.${tail}\n\n#رادار_فیلترینگ #اختلال_گسترده`]
    for (const x of drops) posts.splice(posts.indexOf(x), 1)
    posts.unshift(wide)
  }
  if (posts.length) await changeLog(kv, posts.map(t => String(t[2]).split('\n')[0])).catch(() => {});
  // with a NetBlocks-style picture of every operator over 3 days, this one drawn bold (lib/radarchart.js)
  // groups that turned the radar on (/radar on) get the same alert with the picture, right away
  let groups = []; if (posts.length) try { groups = (await kv.list({ prefix: 'rdsub:', limit: 200 })).keys.map(k => k.name.slice(6)).filter(x => /^-?\d+$/.test(x)) } catch (e) {}
  for (const [a, sub, t] of posts.slice(0, 4)) await postWithChart(env, chat, t + (sign ? '\n\n' + sign : ''), a, sub, groups).catch(() => {});
}
export async function minorAlerts(env, sign) {
  const kv = env.CODES, db = env.STATS; if (!kv || !db || !env.TELEGRAM_BOT_TOKEN) return;
  if (!(await memLock('rad:chk2', 300))) return;
  await init2(db);
  const chat = env.RADAR_CHANNEL || '@v2fall', h = Math.floor(Date.now() / 3600000), posts = [], direct = [];
  const once = async (key, ttl) => { if (await kv.get(key)) return false; await kv.put(key, '1', { expirationTtl: ttl }); return true; };
  const tail = `\n\n📡 رادار زنده: v2fall.com/radar\n🔒 از گزارش ناشناس کاربران V2Fall؛ فقط شمارنده.`;
  // 1) an operator under its own usual for this hour (anomaly), smaller than the big «drop» post of lib/radar.js
  for (const a of Object.keys(ISP).map(Number)) {
    const an = await anomaly(db, a).catch(() => null), name = ISP[a][0], st = 'rad:mn:' + a, was = await kv.get(st);
    if (await kv.get('rad:al:' + a)) continue; // the big alert is already out for it
    if (an && an.z <= -2.3 && an.usual - an.now >= 8 && an.n >= 15 && !was) {
      await kv.put(st, JSON.stringify({ t: Date.now(), u: an.usual }), { expirationTtl: 12 * 3600 });
      posts.push(`🟠 اختلال جزئی روی ${name}\n\nدر دو ساعت گذشته ${FA(an.now)}٪ اتصال‌ها روی ${name} وصل شده؛ همین ساعت در ${FA(an.days)} روز گذشته معمولاً ${FA(an.usual)}٪ بوده (${FA(an.n)} اتصال، اطمینان بالای ۹۹٪ که تصادفی نیست).\n\n💡 اگر قطعی داری: در V2Fall «تست پینگ» بزن یا «جابه‌جایی هوشمند با رادار» را روشن کن.${tail}\n\n#رادار_فیلترینگ #اختلال_جزئی ${tg(name)}`);
    } else if (was && an && an.z > -1 && an.n >= 15) {
      const w = JSON.parse(was); await kv.delete(st);
      const hrs = Math.max(1, Math.round((Date.now() - w.t) / 3600000));
      posts.push(`🟢 ${name} به حالت عادی برگشت\n\nاتصال‌ها روی ${name} دوباره ${FA(an.now)}٪ وصل می‌شوند (معمول همین ساعت: ${FA(an.usual)}٪). اختلال حدود ${FA(hrs)} ساعت بود.${tail}\n\n#رادار_فیلترینگ ${tg(name)}`);
    }
  }
  // 2) a hosting provider cut on an operator: the last 6 hours against the 3 days before
  const dc = (await db.prepare('SELECT a, dc, SUM(CASE WHEN h > ? THEN n ELSE 0 END) AS n1, SUM(CASE WHEN h > ? THEN ok ELSE 0 END) AS ok1, SUM(CASE WHEN h <= ? THEN n ELSE 0 END) AS n0, SUM(CASE WHEN h <= ? THEN ok ELSE 0 END) AS ok0 FROM radar_dc WHERE h > ? GROUP BY a, dc').bind(h - 6, h - 6, h - 6, h - 6, h - 78).all()).results || [];
  for (const x of dc) {
    if (!ISP[x.a] || !DC[x.dc] || x.n1 < 8 || x.n0 < 12) continue;
    const p1 = x.ok1 / x.n1, p0 = x.ok0 / x.n0;
    if (p0 - p1 >= 0.3 && zDrop(x.ok1, x.n1, x.ok0, x.n0) <= -2.3 && await once('rad:dca:' + x.a + ':' + x.dc, 12 * 3600)) {
      const name = ISP[x.a][0], d = DC[x.dc][0];
      direct.push(['tgdc:' + x.dc + ':', posts.length]);
      posts.push(`🏢 دسترسی به سرورهای ${d} روی ${name} مختل شد\n\nدر ۶ ساعت گذشته فقط ${FAp(p1)} اتصال‌ها به سرورهای ${d} از ${name} برقرار شده؛ در سه روز قبل ${FAp(p0)} (${FA(x.n1)} در برابر ${FA(x.n0)} گزارش).\n\n💡 فروشنده‌ها: سرورهای ${d} را پشت CDN ببرید یا از دیتاسنتر دیگری کمک بگیرید؛ جدول کامل در «رادار دیتاسنتر».${tail}\n\n#رادار_دیتاسنتر ${tg(d)} ${tg(name)}`);
    }
  }
  // 3) a well-known cover name newly cut on an operator (TCP fine, TLS with the name cut): today against 3 days before
  const sn = (await db.prepare('SELECT a, i, SUM(CASE WHEN h > ? THEN tcp ELSE 0 END) AS t1, SUM(CASE WHEN h > ? THEN ok ELSE 0 END) AS ok1, SUM(CASE WHEN h <= ? THEN tcp ELSE 0 END) AS t0, SUM(CASE WHEN h <= ? THEN ok ELSE 0 END) AS ok0 FROM radar_sni WHERE h > ? GROUP BY a, i').bind(h - 12, h - 12, h - 12, h - 12, h - 84).all()).results || [];
  for (const x of sn) {
    if (!ISP[x.a] || !SNI_LIST[x.i] || x.t1 < 5 || x.t0 < 5) continue;
    const p1 = x.ok1 / x.t1, p0 = x.ok0 / x.t0;
    if (p1 <= 0.3 && p0 >= 0.7 && zDrop(x.ok1, x.t1, x.ok0, x.t0) <= -2.3 && await once('rad:sna:' + x.a + ':' + x.i, 24 * 3600)) {
      const name = ISP[x.a][0], s = SNI_LIST[x.i];
      posts.push(`🎭 اسم ${s} روی ${name} فیلتر شد\n\nسایت در دسترس است ولی دست‌دادن TLS با اسم ${s} روی ${name} قطع می‌شود (${FAp(p1)} در ۱۲ ساعت گذشته، قبلاً ${FAp(p0)}).\n\n💡 فروشنده‌ها: کانفیگ‌های REALITY که این SNI را دارند روی ${name} وصل نمی‌شوند؛ SNI دیگری بگذارید (لیست سالم‌ها در رادار).${tail}\n\n#رادار_فیلترینگ #REALITY ${tg(name)}`);
    }
  }
  // 4) a province worse than its own last 3 days (all operators together): the last 3 hours
  const pv = (await db.prepare('SELECT pv, SUM(CASE WHEN h > ? THEN n ELSE 0 END) AS n1, SUM(CASE WHEN h > ? THEN ok ELSE 0 END) AS ok1, SUM(CASE WHEN h <= ? THEN n ELSE 0 END) AS n0, SUM(CASE WHEN h <= ? THEN ok ELSE 0 END) AS ok0 FROM radar_pv WHERE h > ? GROUP BY pv').bind(h - 3, h - 3, h - 3, h - 3, h - 75).all()).results || [];
  for (const x of pv) {
    if (!PV[x.pv] || x.n1 < 15 || x.n0 < 40) continue;
    const p1 = x.ok1 / x.n1, p0 = x.ok0 / x.n0;
    if (p0 - p1 >= 0.15 && zDrop(x.ok1, x.n1, x.ok0, x.n0) <= -2.3 && await once('rad:pva:' + x.pv, 6 * 3600)) {
      const pn = PV[x.pv][0];
      direct.push(['tgpv:' + x.pv + ':', posts.length]);
      posts.push(`📍 اختلال در استان ${pn}\n\nدر ۳ ساعت گذشته ${FAp(p1)} اتصال‌ها در ${pn} وصل شده؛ در سه روز قبل ${FAp(p0)} (${FA(x.n1)} اتصال).\n\nاستان از روی موقعیت تقریبی IP است.${tail}\n\n#رادار_فیلترینگ #اختلال_استانی ${tg(pn)}`);
    }
  }
  // 5) tunnels between an Iranian datacenter and a foreign provider (VFall panels' tunnel radar)
  await tunAlerts(db, kv, async t => { posts.push(t); }).catch(() => {});
  // the filtering change log (?chg=1): every event found, its first line, kept for good (the last 300)
  if (posts.length) await changeLog(kv, posts.map(t => String(t).split('\n')[0])).catch(() => {});
  // at most 4 posts in one round, so a wide event does not flood the channel (the rest wait for the next round)
  for (const t of posts.slice(0, 4)) {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: t + (sign ? '\n\n' + sign : ''), link_preview_options: { is_disabled: true } }) }).catch(() => {});
  }
  // people who asked the bot for this province or datacenter get the post directly too (at most 300 per event)
  for (const [pre, i] of (kv.list ? direct : [])) {
    let cur, sent = 0;
    do {
      const l = await kv.list({ prefix: pre, cursor: cur }).catch(() => ({ keys: [], list_complete: true }));
      for (const k of l.keys) {
        if (sent++ >= 300) break;
        await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: k.name.slice(pre.length), text: posts[i], link_preview_options: { is_disabled: true } }) }).catch(() => {});
      }
      cur = l.list_complete ? null : l.cursor;
    } while (cur && sent < 300);
  }
  return posts.length;
}

// ---- tunnel radar: «Iranian datacenter → foreign provider» tunnels from VFall panels (provider numbers and minutes)
let tunReady = false;
async function tunInit(db) {
  if (tunReady) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS radar_tun (h INTEGER NOT NULL, ir INTEGER NOT NULL, fo INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (h, ir, fo))').run();
  tunReady = true;
}
// ?tr=<base64url {v:1, r:[[iran id, foreign id, minutes up, minutes]]}>
export async function tunReport(db, d) {
  let j; try { j = JSON.parse(atob(String(d).replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return 0; }
  if (!j || j.v !== 1 || !Array.isArray(j.r)) return 0;
  const h = Math.floor(Date.now() / 3600000), q = [];
  await tunInit(db);
  for (const r of j.r.slice(0, 30)) {
    if (!Array.isArray(r) || r.length !== 4) continue;
    const [ir, fo, up, n] = r;
    if (![ir, fo, up, n].every(Number.isInteger) || ir < 40 || ir > 63 || fo < 1 || fo > 39 || !DC[ir] || !DC[fo] || n < 1 || n > 70 || up < 0 || up > n) continue;
    q.push(db.prepare('INSERT INTO radar_tun (h, ir, fo, n, ok) VALUES (?, ?, ?, ?, ?) ON CONFLICT(h, ir, fo) DO UPDATE SET n = n + excluded.n, ok = ok + excluded.ok').bind(h - 1, ir, fo, n, up));
  }
  if (!q.length) return 0;
  await db.batch(q);
  if (Math.random() < 0.02) await db.prepare('DELETE FROM radar_tun WHERE h < ?').bind(h - 24 * 30).run();
  return q.length;
}
// the last 24 h (and the 3 days before) of every pair: share of minutes up
export async function tunSummary(db) {
  await tunInit(db);
  const h = Math.floor(Date.now() / 3600000);
  const r = await db.prepare('SELECT ir, fo, SUM(CASE WHEN h > ? THEN n ELSE 0 END) AS n1, SUM(CASE WHEN h > ? THEN ok ELSE 0 END) AS ok1, SUM(CASE WHEN h <= ? THEN n ELSE 0 END) AS n0, SUM(CASE WHEN h <= ? THEN ok ELSE 0 END) AS ok0 FROM radar_tun WHERE h > ? GROUP BY ir, fo').bind(h - 24, h - 24, h - 24, h - 24, h - 96).all();
  const rows = (r.results || []).filter(x => x.n1 >= 60).map(x => ({ ir: x.ir, fo: x.fo, p: Math.round(100 * x.ok1 / x.n1), p0: x.n0 >= 60 ? Math.round(100 * x.ok0 / x.n0) : null, n: x.n1 }))
    .sort((a, b) => b.n - a.n);
  return { p: DCL.p.map(([i, en, fa]) => ({ i, en, fa })), rows, at: Date.now() };
}
// a tunnel pair cut in the last 2 hours against the 3 days before (minutes up), for the channel
export async function tunAlerts(db, kv, post) {
  await tunInit(db);
  const h = Math.floor(Date.now() / 3600000);
  const r = await db.prepare('SELECT ir, fo, SUM(CASE WHEN h >= ? THEN n ELSE 0 END) AS n1, SUM(CASE WHEN h >= ? THEN ok ELSE 0 END) AS ok1, SUM(CASE WHEN h < ? THEN n ELSE 0 END) AS n0, SUM(CASE WHEN h < ? THEN ok ELSE 0 END) AS ok0 FROM radar_tun WHERE h > ? GROUP BY ir, fo').bind(h - 2, h - 2, h - 2, h - 2, h - 74).all();
  const tail = '\n\n📡 رادار تانل: v2fall.com/radar\n🔒 از پنل‌های VFall، فقط شمارهٔ دیتاسنترها؛ بدون آدرس یا اسم سرور.';
  for (const x of r.results || []) {
    if (!DC[x.ir] || !DC[x.fo] || x.n1 < 60 || x.n0 < 300) continue;
    const p1 = x.ok1 / x.n1, p0 = x.ok0 / x.n0, key = 'rad:tun:' + x.ir + ':' + x.fo, was = await kv.get(key);
    const name = `${DC[x.ir][0]} ← ${DC[x.fo][0]}`;
    if (!was && p0 >= 0.85 && p1 <= p0 - 0.3) {
      await kv.put(key, String(Date.now()), { expirationTtl: 3 * 86400 });
      await post(`🔴 اختلال در تانل ${name}\n\nتانل‌های بین دیتاسنتر ${DC[x.ir][0]} و ${DC[x.fo][0]} در دو ساعت گذشته فقط ${FA(Math.round(p1 * 100))}٪ وقت برقرار بوده‌اند؛ در سه روز قبل ${FA(Math.round(p0 * 100))}٪.\n\n💡 فروشنده‌ها: از دیتاسنتر ایرانی دیگری تانل بزنید یا مسیر را عوض کنید؛ جدول کامل در «رادار تانل».${tail}\n\n#رادار_تانل #${DC[x.ir][0].replace(/[\s‌/]+/g, '_')}`);
    } else if (was && p1 >= 0.85 && Date.now() - +was > 30 * 60e3) {
      await kv.delete(key);
      await post(`🟢 تانل ${name} برگشت\n\nتانل‌های بین ${DC[x.ir][0]} و ${DC[x.fo][0]} دوباره ${FA(Math.round(p1 * 100))}٪ وقت برقرارند.${tail}\n\n#رادار_تانل`);
    }
  }
}

// ---- the filtering change log: every change the radar found, dated (first lines of the posts), the last 300
export async function changeLog(kv, lines) {
  const cur = JSON.parse((await kv.get('rad:chg')) || '[]'), t = Date.now();
  for (const l of lines) cur.unshift({ t, e: String(l).slice(0, 200) });
  await kv.put('rad:chg', JSON.stringify(cur.slice(0, 300)));
}
export async function changeList(kv) { try { return JSON.parse((await kv.get('rad:chg')) || '[]'); } catch (e) { return []; } }


// ---- replay: every province hour by hour, the last 48 hours (the globe's time slider): [hour, province, n, ok]
export async function pvHours(db) {
  await init2(db);
  const h = Math.floor(Date.now() / 3600000);
  const r = (await db.prepare('SELECT h, pv, SUM(n) AS n, SUM(ok) AS ok FROM radar_pv WHERE h > ? GROUP BY h, pv').bind(h - 48).all()).results || [];
  return { now: h, rows: r.filter(x => PV[x.pv]).map(x => [x.h, x.pv, x.n, x.ok]), at: Date.now() };
}

// ---- the internet-freedom index, 0–100 (like an air-quality index): for Iran, each operator and each province,
// from the last 24 hours. Inside: the share of V2Fall connections that work (Wilson lower bound, so thin numbers
// do not shine); for the country also how much of Iran's address space is announced and answers from outside
// (IODA, when the national view has it): a shutdown pulls the number down even when no one can report.
export async function freedomIndex(db, nat) {
  await init2(db);
  const h = Math.floor(Date.now() / 3600000);
  const ops = (await db.prepare('SELECT a, SUM(n) AS n, SUM(ok) AS ok FROM radar WHERE h > ? GROUP BY a').bind(h - 24).all()).results || [];
  const pvs = (await db.prepare('SELECT pv, SUM(n) AS n, SUM(ok) AS ok FROM radar_pv WHERE h > ? GROUP BY pv').bind(h - 24).all()).results || [];
  const tot = ops.reduce((t, x) => ({ n: t.n + x.n, ok: t.ok + x.ok }), { n: 0, ok: 0 });
  let inside = tot.n >= 30 ? lo(tot.ok, tot.n) : null, outside = null;
  try { // IODA: the latest probe and BGP levels against their own normal (100 = as usual)
    const last = s => Array.isArray(s) && s.length ? s[s.length - 1] : null;
    const pr = nat && nat.ir && last(nat.ir.probe), bg = nat && nat.ir && last(nat.ir.bgp);
    const v = [pr, bg].map(x => Array.isArray(x) ? x[1] : x).filter(x => typeof x === 'number' && x >= 0);
    if (v.length) outside = Math.round(Math.min(100, v.reduce((t, x) => t + x, 0) / v.length)); // IODA levels are % of their usual
  } catch (e) {}
  const ir = inside == null ? outside : outside == null ? inside : Math.round(inside * 0.7 + outside * 0.3);
  const band = x => x == null ? null : x >= 75 ? 'good' : x >= 50 ? 'fair' : x >= 25 ? 'poor' : 'bad';
  return {
    ir, band: band(ir), inside, outside, n: tot.n,
    ops: ops.filter(x => x.n >= 30 && ISP[x.a]).map(x => ({ a: x.a, v: lo(x.ok, x.n), n: x.n })).sort((x, y) => y.n - x.n).slice(0, 12),
    pv: pvs.filter(x => x.n >= 10 && PV[x.pv]).map(x => ({ pv: x.pv, v: lo(x.ok, x.n), n: x.n })),
    at: Date.now(),
  };
}
