// Sales links with buyer status (seller's choice when making the code, and the buyer agrees in the app before
// anything is sent): which devices activated a code, how much data each used, and when it was last connected.
// Stored per short code in D1. Nothing about what the buyer opens: only the code, a device hash, a byte count
// and times. The seller reads it with the admin key the code was made with (only its hash is kept here).
export const SALE_DEV_MAX = 30;     // devices tracked per code
export const LIVE_SEC = 40 * 60;    // a buyer counts as online for this long after a report sent while connected
const KEEP_SEC = 7 * 86400;         // rows of a finished code are kept this long, then removed

let ready = null;
export async function salesDb(env) {
  const db = env && env.STATS; if (!db) return null;
  if (!ready) ready = (async () => {
    await db.prepare('CREATE TABLE IF NOT EXISTS sale_meta (id TEXT PRIMARY KEY, adm TEXT NOT NULL, exp INTEGER, created INTEGER, creator TEXT)').run();
    await db.prepare('CREATE TABLE IF NOT EXISTS sale_dev (id TEXT NOT NULL, dev TEXT NOT NULL, first INTEGER, last INTEGER, used INTEGER DEFAULT 0, live INTEGER DEFAULT 0, PRIMARY KEY (id, dev))').run();
    // renewals by the seller: the new end time and extra data on top of what the code itself carries
    for (const c of ['xexp INTEGER DEFAULT 0', 'xgb REAL DEFAULT 0']) { try { await db.prepare('ALTER TABLE sale_meta ADD COLUMN ' + c).run(); } catch (e) {} }
  })().catch(e => { ready = null; throw e; });
  await ready;
  return db;
}

export async function sha256hex(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s)));
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}
export const randHex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
export const now = () => Math.floor(Date.now() / 1000);

// a new code with status: the admin key goes back to the seller once; only its hash is stored
export async function saleCreate(env, id, exp, creator) {
  const db = await salesDb(env); if (!db) return '';
  const adm = randHex(16);
  await db.prepare('INSERT OR REPLACE INTO sale_meta (id, adm, exp, created, creator) VALUES (?, ?, ?, ?, ?)').bind(id, await sha256hex(adm), exp || 0, now(), creator || '').run();
  return adm;
}

// a buyer's report: { d: device hash, used: bytes so far, on: connected now }
export async function saleBeat(env, id, d, used, on) {
  const r = await saleBeatRun(env, id, d, used, on);
  if (r !== 204) return { status: r };
  return { status: 204, ext: await saleExt(env, id) };
}
// a renewal, if the seller made one: { exp (unix s), gb (extra GB) } — the buyer's app applies it
export async function saleExt(env, id) {
  const db = await salesDb(env); if (!db) return null;
  const m = await db.prepare('SELECT xexp, xgb FROM sale_meta WHERE id = ?').bind(id).first();
  return m && (m.xexp || m.xgb) ? { exp: m.xexp || 0, gb: m.xgb || 0 } : null;
}
// the seller renews a code: days are added to the end (from now if it already ended), GB on top of the total
export async function saleExtend(env, id, key, days, gb) {
  const db = await salesDb(env); if (!db) return { status: 503 };
  const m = await db.prepare('SELECT adm, exp, xexp, xgb FROM sale_meta WHERE id = ?').bind(id).first();
  if (!m) return { status: 404 };
  if (!key || (await sha256hex(key)) !== m.adm) return { status: 403 };
  days = Math.max(0, Math.min(365, Math.floor(+days || 0))); gb = Math.max(0, Math.min(10000, Math.round((+gb || 0) * 10) / 10));
  if (!days && !gb) return { status: 400 };
  const t = now(), exp = days ? Math.max(m.exp || t, t) + days * 86400 : (m.exp || 0), xgb = (m.xgb || 0) + gb;
  await db.prepare('UPDATE sale_meta SET exp = ?, xexp = ?, xgb = ? WHERE id = ?').bind(exp, days ? exp : (m.xexp || 0), xgb, id).run();
  // the code itself lives on until the new end too, so the buyer can enter it again
  try { const { value, metadata } = await env.CODES.getWithMetadata(id); if (value !== null && exp > t + 60) await env.CODES.put(id, value, { expiration: exp, metadata: { ...(metadata || {}), exp } }); } catch (e) {}
  const x = await db.prepare('SELECT xexp, xgb FROM sale_meta WHERE id = ?').bind(id).first();
  return { status: 200, body: { exp, xexp: x ? x.xexp : 0, gb: x ? x.xgb : xgb } };
}
async function saleBeatRun(env, id, d, used, on) {
  const db = await salesDb(env); if (!db) return 503;
  const m = await db.prepare('SELECT exp, creator FROM sale_meta WHERE id = ?').bind(id).first();
  if (!m) return 404;
  const t = now();
  if (m.exp && m.exp + 86400 < t) return 410;                 // a day of grace for clocks and late reports
  if (m.creator && m.creator === d) return 204;               // the seller testing their own code
  used = Math.max(0, Math.min(1e14, Math.floor(+used || 0)));
  const row = await db.prepare('SELECT used FROM sale_dev WHERE id = ? AND dev = ?').bind(id, d).first();
  if (!row) {
    const c = await db.prepare('SELECT COUNT(*) AS n FROM sale_dev WHERE id = ?').bind(id).first();
    if (c && c.n >= SALE_DEV_MAX) return 429;
    await db.prepare('INSERT OR IGNORE INTO sale_dev (id, dev, first, last, used, live) VALUES (?, ?, ?, ?, ?, ?)').bind(id, d, t, t, used, on ? 1 : 0).run();
  } else {
    // the byte count only grows (a reinstall restarts the buyer's counter: the highest value is kept)
    await db.prepare('UPDATE sale_dev SET last = ?, used = MAX(used, ?), live = ? WHERE id = ? AND dev = ?').bind(t, used, on ? 1 : 0, id, d).run();
  }
  if (Math.random() < 0.01) {
    const old = t - KEEP_SEC;
    await db.prepare('DELETE FROM sale_dev WHERE id IN (SELECT id FROM sale_meta WHERE exp > 0 AND exp < ?)').bind(old).run();
    await db.prepare('DELETE FROM sale_meta WHERE exp > 0 AND exp < ?').bind(old).run();
  }
  return 204;
}

// what the seller sees: one entry per device (a short, anonymous tag instead of the hash)
export async function saleStats(env, id, key) {
  const db = await salesDb(env); if (!db) return { status: 503 };
  const m = await db.prepare('SELECT adm, exp, created, xgb FROM sale_meta WHERE id = ?').bind(id).first();
  if (!m) return { status: 404 };
  if (!key || (await sha256hex(key)) !== m.adm) return { status: 403 };
  const { results } = await db.prepare('SELECT dev, first, last, used, live FROM sale_dev WHERE id = ? ORDER BY first LIMIT ?').bind(id, SALE_DEV_MAX).all();
  const t = now();
  return { status: 200, body: { now: t, exp: m.exp || 0, created: m.created || 0, xgb: m.xgb || 0,
    devices: (results || []).map(r => ({ d: String(r.dev).slice(0, 4), first: r.first, last: r.last, used: r.used, live: !!r.live && t - r.last < LIVE_SEC })) } };
}

// how many devices a "one device" code may be used on (1 unless the seller raised it)
export async function codeMax(db, id) {
  try { await db.prepare('CREATE TABLE IF NOT EXISTS code_lim (id TEXT PRIMARY KEY, max INTEGER NOT NULL)').run(); const r = await db.prepare('SELECT max FROM code_lim WHERE id = ?').bind(id).first(); return r ? r.max : 1; } catch (e) { return 1; }
}
// the seller changes the device limit of a code (1–20). A code made for any number of devices becomes limited
// from now on: devices that already have it keep it, new ones count against the limit.
export async function saleDevices(env, id, key, devs) {
  const db = await salesDb(env); if (!db) return { status: 503 };
  const m = await db.prepare('SELECT adm FROM sale_meta WHERE id = ?').bind(id).first();
  if (!m) return { status: 404 };
  if (!key || (await sha256hex(key)) !== m.adm) return { status: 403 };
  devs = Math.max(1, Math.min(20, Math.floor(+devs || 0)));
  await codeMax(db, id);
  await db.prepare('INSERT OR REPLACE INTO code_lim (id, max) VALUES (?, ?)').bind(id, devs).run();
  try { const { value, metadata } = await env.CODES.getWithMetadata(id); if (value !== null && !(metadata && metadata.one)) await env.CODES.put(id, value, { expiration: (metadata && metadata.exp) || undefined, metadata: { ...(metadata || {}), one: 1 } }); } catch (e) {}
  return { status: 200, body: { devs } };
}
