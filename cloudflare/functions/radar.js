import { cachedDB } from '../lib/health.js';
// Filter Radar: what kind of connection works on which Iranian operator, from anonymous reports of V2Fall apps.
//   report: GET /radar?d=<base64url of {"v":1,"r":[[asn, cc, proto, transport, security, frag, ok, bucket], …]}>
//   read:   GET /radar?q=<asn>  → {n, k: [{k: "PROTO|transport|security|frag", n, ok}, …]}  (last 24 h, cached 10 min)
//           ?all=1 every operator · ?h=<asn> 8 days hourly · ?cal=<asn> usual bad hours · ?ev=1 incident archive
//           ?trend=1 country hourly + operators daily · ?sites=1 · ?sh=1|<asn> sites daily · ?speed=1 · ?export=csv · ?export=daily
//           ?long=1 every day so far (kept for good) · ?kinds=1[&a=<asn>] kinds of connection, 30 days · ?inc=<asn>-<hour>
//           ?fc=<asn> forecast of the next 24 hours · /radar/feed incidents as an Atom feed
//           ?me=1 the asker's operator (asked outside the tunnel) · ?nr= network report · ?nq=<asn> what the network lets through
// The app sends reports only through its own VPN tunnel, so the address that reaches us is the VPN's exit,
// never the user's. Nothing per user is stored: no IP, no id, no server address, no SNI — only counters per
// (hour, operator, kind of connection). Hourly rows older than 15 days are deleted; daily totals stay.

import { ISP, wilson, judge, tagInit, tagRows, tagSummary, tagExtras, alertCheck, wideNote, calendar, siteReport, siteSummary, speedReport, speedSummary, incidents, trends, siteTrends, dayInit, dayRow, longTrend, kindTrend, incidentDetail, forecast, netReport, netSummary } from '../lib/radar.js';
import { globalCheck, globalIncidents } from '../lib/global.js';
import { national, nationalAlerts } from '../lib/national.js';
import { init2, extraRows, apReport, dcSummary, dcTimeline, sniSummary, pvSummary, anomaly, dailyText, dailyPost, minorAlerts, quickAlerts, tunReport, tunSummary, changeList, pvHours, freedomIndex } from '../lib/radar2.js';

const SIGN2 = '🆔 @v2fall\n⬇️ دانلود رایگان: v2fall.com\n📺 یوتیوب: youtube.com/@v2fall\n🤖 ربات: @v2fallbot';
const J = (o, s = 200, cache = 'no-store') => Response.json(o, { status: s, headers: { 'Cache-Control': cache, 'Access-Control-Allow-Origin': '*' } });
const RL = new Map();
function limited(key, n, sec) {
  const now = Date.now(), e = RL.get(key) || { t: now, n: 0 };
  if (now - e.t > sec * 1000) { e.t = now; e.n = 0; }
  e.n++; RL.set(key, e);
  if (RL.size > 20000) for (const [k, v] of RL) if (now - v.t > 3600000) RL.delete(k);
  return e.n > n;
}
let ready = false;
async function init(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS radar (h INTEGER NOT NULL, a INTEGER NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, ms INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (h, a, k))').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS radar_a ON radar(a, h)').run();
  ready = true;
}
const PROTO = /^[A-Z0-9]{1,10}$/, LOW = /^[a-z0-9]{0,10}$/;
function rows(d) {
  let j; try { j = JSON.parse(atob(String(d).replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return []; }
  if (!j || j.v !== 1 || !Array.isArray(j.r)) return [];
  const out = [];
  for (const r of j.r.slice(0, 40)) {
    if (!Array.isArray(r) || r.length < 8 || r.length > 14) continue;
    const [a, cc, p, t, s, f, ok, m] = r, ago = r.length >= 9 ? r[8] : 0; // ago: hours since it happened (newer apps), so a failure sent later lands in its own hour
    const x = r.length >= 10 ? r[9] : null; // coarse tags (lib/radar.js tagRows): never an address
    const y = r.length >= 11 ? r[10] : null, sni = r.length >= 12 ? r[11] : 0;
    const dc = r.length >= 13 ? r[12] : 0, pv = r.length >= 14 ? r[13] : 0; // hosting provider number (found on the phone), province 1-31
    if (!Number.isInteger(dc) || dc < 0 || dc > 63 || !Number.isInteger(pv) || pv < 0 || pv > 31) continue; // port group + VFall options; a well-known cover site by its number (SNI_LIST)
    if ((y !== null && (!Number.isInteger(y) || y < 0 || y > 63)) || !Number.isInteger(sni) || sni < 0 || sni > 255) continue;
    if (!Number.isInteger(ago) || ago < 0 || ago > 23 || (x !== null && (!Number.isInteger(x) || x < 0 || x > 63))) continue;
    if (!Number.isInteger(a) || a < 1 || a > 4294967295 || !PROTO.test(p) || !LOW.test(t) || !LOW.test(s) || (f !== 0 && f !== 1) || (ok !== 0 && ok !== 1) || !Number.isInteger(m) || m < 0 || m > 9) continue;
    if (typeof cc !== 'string' || !/^[A-Z]{0,2}$/.test(cc)) continue;
    out.push({ a, k: [p, t, s, f].join('|'), ok, m: ok ? Math.min(m, 4) : 0, ago, x, y, sni, dc, pv, cdn: x !== null && (x & 16) ? 1 : 0 });
  }
  return out;
}
export async function onRequestGet({ request, env, waitUntil }) {
  const db = cachedDB(env.STATS); if (!db) return J({ error: 'off' }, 503); // heavy radar sums come from the edge cache for 2½ minutes
  const u = new URL(request.url), ip = request.headers.get('CF-Connecting-IP') || 'x';
  await init(db);
  // the posts that must not wait for reports from inside (an outage stops those): every request to the radar may run
  // them; each has its own 10-minute lock in KV, so this costs one KV read
  if (waitUntil) { waitUntil(nationalAlerts(env, SIGN2).catch(() => {})); waitUntil(globalCheck(env, SIGN2).catch(() => {})); waitUntil(dailyPost(env, SIGN2).catch(() => {})); }
  if (u.searchParams.get('nat')) return J(await national(env), 200, 'public, max-age=300');
  const d = u.searchParams.get('d');
  if (d) {
    // the address is only held in memory for the rate limit (a VPN exit is shared by many people: generous)
    if (d.length > 6000 || limited('r:' + ip, 30, 3600)) return J({ error: 'too many' }, 429);
    let list = rows(d); if (!list.length) return J({ ok: 1, n: 0 });
    // one exit can not steer the radar: at most 400 rows an hour from one address, and at most 60 failures an hour on
    // one operator (a seller's server with hundreds of users stays well under; a flood of fake failures does not)
    list = list.filter(x => !limited('rw:' + ip, 400, 3600) && (x.ok || !limited('rf:' + ip + ':' + x.a, 60, 3600)));
    if (!list.length) return J({ ok: 1, n: 0 });
    const h = Math.floor(Date.now() / 3600000);
    await dayInit(db, env.CODES); // the daily tables kept for good (long-term history)
    await db.batch(list.flatMap(x => [db.prepare('INSERT INTO radar (h, a, k, n, ok, ms) VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT(h, a, k) DO UPDATE SET n = n + 1, ok = ok + excluded.ok, ms = ms + excluded.ms').bind(h - x.ago, x.a, x.k, x.ok, x.m), dayRow(db, h - x.ago, x.a, x.k, x.ok)]));
    if (Math.random() < 0.02) await db.prepare('DELETE FROM radar WHERE h < ?').bind(h - 24 * 15).run(); // two weeks for the history page
    const tg = tagRows(db, h, list); if (tg.length) { await tagInit(db); await db.batch(tg); }
    const ex = extraRows(db, h, list); if (ex.length) { await init2(db); await db.batch(ex); }
    // a sudden drop on one operator → a post in the channel (checked at most every 20 minutes, see lib/radar.js)
    if (waitUntil) { waitUntil(alertCheck(env).catch(() => {})); waitUntil(minorAlerts(env, SIGN2).catch(() => {})); waitUntil(quickAlerts(env, SIGN2).catch(() => {})); }
    return J({ ok: 1, n: list.length });
  }
  // which operator the asker is on: the app asks this OUTSIDE its tunnel, with nothing else in the request, so the
  // radar knows the operator even when the app started already connected. Only the network number and country go
  // back; nothing is stored (the address is held in memory for the rate limit only)
  if (u.searchParams.get('me')) {
    if (limited('m:' + ip, 20, 3600)) return J({ error: 'too many' }, 429);
    const cf = request.cf || {};
    return J({ a: ({ 209596: 39501 })[+cf.asn] || +cf.asn || 0, cc: String(cf.country || '').slice(0, 2), o: String(cf.asOrganization || '').slice(0, 60) });
  }
  // what the network itself lets through, from the «internet passport» check (international, UDP, QUIC, IPv6,
  // Cloudflare reach, open ports…): one yes/no per feature, sent later through the tunnel like the other reports
  const nd = u.searchParams.get('nr');
  if (nd) {
    if (nd.length > 1500 || limited('nr:' + ip, 20, 3600)) return J({ error: 'too many' }, 429);
    return J({ ok: 1, n: await netReport(db, nd) });
  }
  const nA = parseInt(u.searchParams.get('nq') || '', 10);
  if (nA > 0) {
    const ck = new Request(u.origin + '/radar?nq=' + nA), hitN = await caches.default.match(ck); if (hitN) return hitN;
    if (limited('nq:' + ip, 60, 600)) return J({ error: 'too many' }, 429);
    const res = J(await netSummary(db, nA), 200, 'public, max-age=900');
    await caches.default.put(ck, res.clone()); return res;
  }
  // tunnel radar: VFall panels' «Iranian datacenter → foreign provider» tunnel minutes (?tr=) and the summary (?tun=1)
  const trq = u.searchParams.get('tr');
  if (trq) {
    if (trq.length > 2000 || limited('tr:' + ip, 6, 3600)) return J({ error: 'too many' }, 429);
    const nTr = await tunReport(db, trq); if (nTr && waitUntil) waitUntil(minorAlerts(env, SIGN2).catch(() => {}));
    return J({ ok: 1, n: nTr });
  }
  // the passport's active checks: datacenters answered directly, cover sites (TCP / TLS with their name)
  const ap = u.searchParams.get('ap');
  if (ap) {
    if (ap.length > 600 || limited('ap:' + ip, 20, 3600)) return J({ error: 'too many' }, 429);
    const nAp = await apReport(db, ap); if (nAp && waitUntil) waitUntil(minorAlerts(env, SIGN2).catch(() => {}));
    return J({ ok: 1, n: nAp });
  }
  // datacenter radar (?dc=0 every operator, ?dc=<asn> one), cover sites (?sni=<asn>), provinces (?pv=1), daily text
  const cached = async (name, ttl, lim, fn) => {
    const ck = new Request(u.origin + '/radar?' + name), hit = await caches.default.match(ck); if (hit) return hit;
    if (limited(lim + ip, 60, 600)) return J({ error: 'too many' }, 429);
    const res = J(await fn(), 200, 'public, max-age=' + ttl);
    await caches.default.put(ck, res.clone()); return res;
  };
  const dcq = u.searchParams.get('dc');
  if (dcq !== null && /^\d{1,10}$/.test(dcq)) return cached('dc=' + +dcq, 1200, 'dc:', () => dcSummary(db, +dcq));
  const dtq = u.searchParams.get('dct');
  if (dtq !== null && /^\d{1,10}$/.test(dtq)) return cached('dct=' + +dtq, 600, 'dt:', () => dcTimeline(db, +dtq));
  const snq = parseInt(u.searchParams.get('sni') || '', 10);
  if (snq > 0) return cached('sni=' + snq, 1200, 'sn:', () => sniSummary(db, snq));
  if (u.searchParams.get('pv')) return cached('pv=1', 1200, 'pv:', () => pvSummary(db));
  if (u.searchParams.get('pvh')) return cached('pvh=1', 900, 'ph:', () => pvHours(db)); // the globe's replay
  if (u.searchParams.get('idx')) return cached('idx=1', 900, 'ix:', async () => freedomIndex(db, await national(env).catch(() => null))); // the freedom index
  if (u.searchParams.get('tun')) return cached('tun=1', 900, 'tn:', () => tunSummary(db));
  if (u.searchParams.get('chg')) return cached('chg=1', 300, 'cg:', async () => ({ log: await changeList(env.CODES) }));
  if (u.searchParams.get('gl')) return cached('gl=1', 300, 'gl:', async () => ({ inc: await globalIncidents().catch(() => []), at: Date.now() }));
  const anA = parseInt(u.searchParams.get('an') || '', 10);
  if (anA > 0) return cached('an=' + anA, 600, 'an:', async () => ({ a: anA, an: await anomaly(db, anA) }));
  if (u.searchParams.get('daily')) return cached('daily=1', 1800, 'dy:', async () => ({ text: await dailyText(db) }));
  // site radar: report (?s=) and the public summary (?sites=1)
  const sd = u.searchParams.get('s');
  if (sd) {
    if (sd.length > 2000 || limited('s:' + ip, 20, 3600)) return J({ error: 'too many' }, 429);
    const n = await siteReport(db, sd);
    if (n && waitUntil) waitUntil(alertCheck(env).catch(() => {}));
    return J({ ok: 1, n });
  }
  // international speed index: report (?p=, a band only) and the public summary (?speed=1)
  const pd = u.searchParams.get('p');
  if (pd) {
    if (pd.length > 400 || limited('p:' + ip, 20, 3600)) return J({ error: 'too many' }, 429);
    return J({ ok: 1, n: await speedReport(db, pd) });
  }
  // early warning (lib/radar.js alertCheck): several operators worse together in the last hours, or null
  // open data, the long view: the daily counters of the last 90 days (kept for good in radar_day) as CSV, the same
  // columns as ?export=csv (the hourly one, 7 days)
  if (u.searchParams.get('export') === 'daily') {
    const ck = new Request(u.origin + '/radar?export=daily'), hc = await caches.default.match(ck); if (hc) return hc;
    if (limited('e:' + ip, 10, 3600)) return J({ error: 'too many' }, 429);
    const d0 = Math.floor((Date.now() + 12600000) / 86400000) - 90;
    const rr = await db.prepare('SELECT d, a, k, n, ok FROM radar_day WHERE d > ? ORDER BY d, a, k').bind(d0).all().catch(() => ({ results: [] }));
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const L = ['date_tehran,operator_id,operator,kind,reports,worked'].concat((rr.results || []).map(x => [new Date(x.d * 86400000).toISOString().slice(0, 10), x.a, q((ISP[x.a] || [])[1] || 'AS' + x.a), q(x.k), x.n, x.ok].join(',')));
    const res = new Response(L.join('\n') + '\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="v2fall-radar-90d-daily.csv"', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' } });
    await caches.default.put(ck, res.clone()); return res;
  }
  if (u.searchParams.get('w')) {
    if (limited('w:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    return J({ wide: await wideNote(env.CODES) }, 200, 'public, max-age=300');
  }
  if (u.searchParams.get('speed')) {
    const ck = new Request(u.origin + '/radar?speed=1'), hit6 = await caches.default.match(ck); if (hit6) return hit6;
    if (limited('v:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const res = J(await speedSummary(db), 200, 'public, max-age=900');
    await caches.default.put(ck, res.clone()); return res;
  }
  if (u.searchParams.get('sites')) {
    const ck = new Request(u.origin + '/radar?sites=1'), hit5 = await caches.default.match(ck); if (hit5) return hit5;
    if (limited('t:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const res = J(await siteSummary(db), 200, 'public, max-age=600');
    await caches.default.put(ck, res.clone()); return res;
  }
  // forecast: the next 24 hours of one operator (?fc=<asn>), from each hour of the last 14 days
  const fA = parseInt(u.searchParams.get('fc') || '', 10);
  if (fA > 0) {
    const ck = new Request(u.origin + '/radar?fc=' + fA), hitF = await caches.default.match(ck); if (hitF) return hitF;
    if (limited('f:' + ip, 60, 600)) return J({ error: 'too many' }, 429);
    const res = J(await forecast(db, fA), 200, 'public, max-age=1200');
    await caches.default.put(ck, res.clone()); return res;
  }
  // long-term history (daily, kept for good) and the kinds of connection over 30 days
  if (u.searchParams.get('long')) {
    const ck = new Request(u.origin + '/radar?long=1'), hitL = await caches.default.match(ck); if (hitL) return hitL;
    if (limited('l:' + ip, 20, 600)) return J({ error: 'too many' }, 429);
    const res = J(await longTrend(db, env.CODES), 200, 'public, max-age=3600');
    await caches.default.put(ck, res.clone()); return res;
  }
  if (u.searchParams.get('kinds')) {
    const ka = parseInt(u.searchParams.get('a') || '0', 10) || 0, ck = new Request(u.origin + '/radar?kinds=1&a=' + ka), hitK = await caches.default.match(ck); if (hitK) return hitK;
    if (limited('k:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const res = J(await kindTrend(db, env.CODES, ka), 200, 'public, max-age=1800');
    await caches.default.put(ck, res.clone()); return res;
  }
  // one incident with the hours around it (its own page on the site: v2fall.com/radar/event?id=<asn>-<hour>)
  const inc = u.searchParams.get('inc');
  if (inc && /^\d{1,10}-\d{5,7}$/.test(inc)) {
    const ck = new Request(u.origin + '/radar?inc=' + inc), hitI = await caches.default.match(ck); if (hitI) return hitI;
    if (limited('e:' + ip, 60, 600)) return J({ error: 'too many' }, 429);
    const r = await incidentDetail(db, env.CODES, inc); if (!r) return J({ error: 'not found' }, 404);
    const res = J(r, 200, r.inc.to == null ? 'public, max-age=300' : 'public, max-age=86400');
    await caches.default.put(ck, res.clone()); return res;
  }
  // incident archive (14 days of drops on each operator, site blocks / openings for 30 days)
  if (u.searchParams.get('ev')) {
    const ck = new Request(u.origin + '/radar?ev=1'), hitV = await caches.default.match(ck); if (hitV) return hitV;
    if (limited('i:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const res = J(await incidents(db, env.CODES), 200, 'public, max-age=900');
    await caches.default.put(ck, res.clone()); return res;
  }
  // trends: the whole country per hour (8 days) and every operator per day (14 days)
  if (u.searchParams.get('trend')) {
    const ck = new Request(u.origin + '/radar?trend=1'), hitT = await caches.default.match(ck); if (hitT) return hitT;
    if (limited('n:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const res = J(await trends(db), 200, 'public, max-age=1800');
    await caches.default.put(ck, res.clone()); return res;
  }
  // each popular site per day (14 days): ?sh=1 every operator, ?sh=<asn> one operator
  const sA = parseInt(u.searchParams.get('sh') || '', 10);
  if (sA > 0) {
    const one = sA > 1 ? sA : 0, ck = new Request(u.origin + '/radar?sh=' + (one || 1)), hitS = await caches.default.match(ck); if (hitS) return hitS;
    if (limited('y:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const res = J(await siteTrends(db, one), 200, 'public, max-age=1800');
    await caches.default.put(ck, res.clone()); return res;
  }
  // open data: hourly counters of the last 7 days as CSV (hour UTC, operator id and name, kind, reports, worked)
  if (u.searchParams.get('export') === 'csv') {
    const ck = new Request(u.origin + '/radar?export=csv'), hitE = await caches.default.match(ck); if (hitE) return hitE;
    if (limited('e:' + ip, 10, 3600)) return J({ error: 'too many' }, 429);
    const now = Math.floor(Date.now() / 3600000);
    const r = await db.prepare('SELECT h, a, k, SUM(n) AS n, SUM(ok) AS ok FROM radar WHERE h > ? GROUP BY h, a, k ORDER BY h, a, k').bind(now - 24 * 7).all();
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const lines = ['hour_utc,operator_id,operator,kind,reports,worked'].concat((r.results || []).map(x => [new Date(x.h * 3600000).toISOString().slice(0, 13) + ':00Z', x.a, q((ISP[x.a] || [])[1] || 'AS' + x.a), q(x.k), x.n, x.ok].join(',')));
    const res = new Response(lines.join('\n') + '\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="v2fall-radar-7d.csv"', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' } });
    await caches.default.put(ck, res.clone()); return res;
  }
  // public page (v2fall.com/radar): every operator with enough reports in the last 24 h, best kinds first
  if (u.searchParams.get('all')) {
    const ck = new Request(u.origin + '/radar?all=1'), hit3 = await caches.default.match(ck); if (hit3) return hit3;
    if (limited('a:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const now = Math.floor(Date.now() / 3600000);
    const r = await db.prepare('SELECT a, k, SUM(n) AS n, SUM(ok) AS ok, SUM(CASE WHEN h > ? THEN n ELSE 0 END) AS rn, SUM(CASE WHEN h > ? THEN ok ELSE 0 END) AS rok FROM radar WHERE h > ? GROUP BY a, k').bind(now - 2, now - 2, now - 24).all();
    const ops = new Map();
    for (const x of r.results || []) { const o = ops.get(x.a) || { a: x.a, n: 0, ok: 0, rn: 0, rok: 0, k: [] }; o.n += x.n; o.ok += x.ok; o.rn += x.rn; o.rok += x.rok; if (x.n >= 3) o.k.push({ k: x.k, n: x.n, ok: x.ok }); ops.set(x.a, o); }
    const list = [...ops.values()].filter(o => o.n >= 10).map(o => (o.k.sort((p, q) => wilson(q.ok, q.n) - wilson(p.ok, p.n) || q.n - p.n), o.k = o.k.slice(0, 6), o)).sort((p, q) => q.n - p.n).slice(0, 20);
    const res = J({ now, ops: list }, 200, 'public, max-age=600');
    await caches.default.put(ck, res.clone()); return res;
  }
  // disruption calendar: the hours of the day (Tehran time) this operator is usually worse, from 14 days
  const cA = parseInt(u.searchParams.get('cal') || '', 10);
  if (cA > 0) {
    const ck = new Request(u.origin + '/radar?cal=' + cA), hit4 = await caches.default.match(ck); if (hit4) return hit4;
    if (limited('c:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const res = J(await calendar(db, cA), 200, 'public, max-age=3600');
    await caches.default.put(ck, res.clone()); return res;
  }
  // history: success per hour for the last 7 days (all kinds together) and per day for the kinds seen most
  const hA = parseInt(u.searchParams.get('h') || '', 10);
  if (hA > 0) {
    const ck = new Request(u.origin + '/radar?h=' + hA), hit2 = await caches.default.match(ck); if (hit2) return hit2;
    if (limited('h:' + ip, 30, 600)) return J({ error: 'too many' }, 429);
    const now = Math.floor(Date.now() / 3600000);
    const r = await db.prepare('SELECT h, SUM(n) AS n, SUM(ok) AS ok, SUM(ms) AS ms FROM radar WHERE a = ? AND h > ? GROUP BY h ORDER BY h').bind(hA, now - 24 * 8).all();
    // [hour, reports, worked, delay-bucket sum of the ones that worked]
    const res = J({ a: hA, now, hours: (r.results || []).map(x => [x.h, x.n, x.ok, x.ms || 0]) }, 200, 'public, max-age=1800');
    await caches.default.put(ck, res.clone()); return res;
  }
  const a = parseInt(u.searchParams.get('q') || '', 10);
  if (!(a > 0)) return J({ error: 'bad request' }, 400);
  const cache = caches.default, key = new Request(u.origin + '/radar?q=' + a);
  const hit = await cache.match(key); if (hit) return hit;
  if (limited('q:' + ip, 60, 600)) return J({ error: 'too many' }, 429);
  const h = Math.floor(Date.now() / 3600000);
  // per kind: the last 2 hours apart (rn/rok) and the newest hour it was seen in (t), so the app can say how fresh it is
  const r = await db.prepare('SELECT k, SUM(n) AS n, SUM(ok) AS ok, SUM(CASE WHEN h > ? THEN n ELSE 0 END) AS rn, SUM(CASE WHEN h > ? THEN ok ELSE 0 END) AS rok, MAX(h) AS t, SUM(ms) AS ms, SUM(CASE WHEN h > ? THEN ms ELSE 0 END) AS rms FROM radar WHERE a = ? AND h > ? GROUP BY k').bind(h - 2, h - 2, h - 2, a, h - 24).all();
  // d: the usual delay of the ones that worked, as the mean of the app's buckets ×10 (0 = under 150 ms … 40 = over 1.2 s)
  const all = (r.results || []).map(x => ({ k: x.k, n: x.n, ok: x.ok, rn: x.rn || 0, rok: x.rok || 0, t: x.t, ms: x.ms || 0, rms: x.rms || 0, d: x.ok >= 5 ? Math.round((x.ms || 0) * 10 / x.ok) : null }));
  const n = all.reduce((t, x) => t + x.n, 0);
  // at least 3 reports for a kind before it is shown; best first, then the most used
  // ranked by how sure we are it works (Wilson lower bound), not by the raw ratio: 3 of 3 is not better than 270 of 300
  const k = all.filter(x => x.n >= 3).sort((p, q) => wilson(q.ok, q.n) - wilson(p.ok, p.n) || q.n - p.n).slice(0, 12).map(x => ({ ...x, lo: Math.round(wilson(x.ok, x.n) * 100) }));
  // the last 2 hours against the 22 before them: a sudden drop is a disruption on this operator
  const rr = await db.prepare('SELECT SUM(CASE WHEN h > ? THEN n ELSE 0 END) AS rn, SUM(CASE WHEN h > ? THEN ok ELSE 0 END) AS rok, SUM(CASE WHEN h <= ? THEN n ELSE 0 END) AS pn, SUM(CASE WHEN h <= ? THEN ok ELSE 0 END) AS pok FROM radar WHERE a = ? AND h > ?').bind(h - 2, h - 2, h - 2, h - 2, a, h - 24).first();
  // exp: what the kinds used in the last 2 hours did before (a fair «usual»); drop: the channel's rule (lib/radar.js)
  const jd = judge(all);
  const recent = rr ? { rn: rr.rn || 0, rok: rr.rok || 0, pn: rr.pn || 0, pok: rr.pok || 0, exp: Math.round(jd.exp * 1000) / 1000, drop: jd.drop ? 1 : 0, block: jd.block ? jd.block.f : '' } : null;
  const tags = await tagSummary(db, a).catch(() => null), an = await anomaly(db, a).catch(() => null);
  // slow, not cut: families whose delay went up a step while they still connect (delay steps, ×10 like d)
  const slow = jd.slow.map(x => ({ f: x.f, d0: Math.round(x.d0 * 10), d1: Math.round(x.d1 * 10) }));
  const res = J({ a, n, k: k.map(({ ms, rms, ...x }) => x), recent, tags, x: tagExtras(tags), slow, slowAll: jd.slowAll ? 1 : 0, an, h, at: Date.now() }, 200, 'public, max-age=600');
  await cache.put(key, res.clone());
  return res;
}
