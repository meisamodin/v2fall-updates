// «مشکل از منه یا از همه؟» and «اینستا بازه؟»: one answer from what the radar already knows. Crowd /down reports
// of the last half hour per operator, the services' own status pages (global.js), and the app's site checks per
// operator (radar_site). Nothing new is stored; works in groups and in private.
import { ISP, SITES, siteSummary, botOpText } from './radar.js';
import { globalIncidents } from './global.js';
import { downCount, downButtons, personGet } from './groupbot.js';

const OPS = [197207, 44244, 57218, 58224, 31549, 43754, 16322, 50810, 56402, 39501, 432008, 25184, 49100, 44208, 42337];
const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const opName = a => (ISP[a] || [])[0] || 'AS' + a;
const ALIAS = [[0, /اینستا|instagram|insta/i], [1, /یوتیوب|یوتوب|youtube/i], [2, /توییتر|تویتر|ایکس|twitter|\bx\b/i], [3, /تلگرام|telegram/i],
  [4, /واتس ?اپ|واتساپ|whatsapp/i], [5, /چت ?جی ?پی ?تی|chat ?gpt|openai/i], [6, /گیت ?هاب|github/i], [7, /دیسکورد|discord/i],
  [8, /گوگل ?پلی|play ?store|پلی ?استور/i], [9, /ویکی ?پدیا|wikipedia/i], [10, /لینکدین|linkedin/i], [11, /اسپاتیفای|spotify/i]];

// '' | 'me' | 'site:<i>'
export function whoWord(text) {
  const t = String(text || '').replace(/@\w+/g, ' ').replace(/[\u200c]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 60) return '';
  if (/(مشکل|ایراد|قطعی|اختلال) (از|با) (منه|من است|من|همه)|فقط من (قطع|وصل نمی|نمی ?تونم)|برای (همه|شما هم) (قطعه|کنده|خرابه)|(نت|اینترنت|نتم) (قطعه|کنده|خرابه|خیلی کنده)[؟?]?$|is it (just )?me|^اینترنت (من|م) امروز$|^وضعیت اینترنت(م| من)$/i.test(t)) return 'me';
  if (/(بازه|باز میشه|باز می شه|باز نمیشه|فیلتره|فیلتر شده|قطعه|بالا میاد|کار می ?کنه|وصله)[؟?!]*$/.test(t)) {
    const hit = ALIAS.find(([, r]) => r.test(t)); if (hit) return 'site:' + hit[0];
  }
  return '';
}

async function counts(env) {
  const r = await Promise.all(OPS.map(async a => [a, await downCount(env, a).catch(() => 0)]));
  return r.filter(x => x[1] > 0).sort((p, q) => q[1] - p[1]);
}

export async function whoMe(env, uid) {
  const [c, inc, me] = await Promise.all([counts(env), globalIncidents().catch(() => []), uid ? personGet(env, uid).catch(() => ({})) : {}]);
  const op = me && me.op, hot = c.filter(x => x[1] >= 3), mine = c.find(x => x[0] === op);
  const L = ['🔍 **مشکل از توست یا از همه؟**', ''];
  if (hot.length) L.push('⚠️ در نیم ساعت اخیر قطعی گزارش شده: ' + hot.slice(0, 5).map(([a, n]) => `${opName(a)} (${FA(n)} نفر)`).join('، '));
  else if (c.length) L.push('📶 چند گزارش پراکنده در نیم ساعت اخیر: ' + c.slice(0, 4).map(([a, n]) => `${opName(a)} ${FA(n)}`).join('، ') + ' (کمتر از حد هشدار)');
  else L.push('✅ در نیم ساعت اخیر هیچ اپراتوری قطعی گسترده نداشته.');
  if (inc.length) L.push('🌐 اختلال جهانی (از خود سرویس): ' + inc.slice(0, 4).map(i => i.fa).join('، '));
  L.push('');
  if (op) {
    if (mine && mine[1] >= 3) L.push(`👥 اپراتور تو (${opName(op)}) الان گزارش قطعی دارد؛ احتمالاً مشکل از تو نیست.`);
    else L.push(`🙋 برای اپراتور تو (${opName(op)}) گزارش زیادی نیست؛ احتمالاً مشکل از دستگاه یا مودم توست.`);
  } else L.push(hot.length ? '👥 اگر اپراتورت در فهرست بالاست، مشکل از تو نیست.' : '🙋 قطعی عمومی دیده نمی‌شود؛ احتمالاً مشکل از دستگاه یا مودم توست.');
  if (!hot.length || (op && !(mine && mine[1] >= 3))) L.push('', 'امتحان کن: حالت هواپیما ۱۰ ثانیه ← ری‌استارت مودم ← DNS خودکار ← اپ V2Fall «تعمیر خودکار» و «تست نشت».');
  if (op && env.STATS) { const b = await botOpText(env.STATS, op, false).catch(() => ''); if (b) L.push('', String(b).slice(0, 1200)); }
  L.push('', 'تو هم قطعی؟ اپراتورت را بزن تا به بقیه هشدار بدهیم 👇');
  return { text: L.join('\n').slice(0, 3900), rows: downButtons() };
}

export async function whoSite(env, i) {
  const [fa, ] = [SITES[i][1]], host = SITES[i][0];
  const L = [`🌍 **${fa}** الان روی اپراتورها:`, ''];
  let any = 0;
  if (env.STATS) {
    const s = await siteSummary(env.STATS).catch(() => null);
    for (const o of (s && s.ops) || []) {
      const x = o.s.find(v => v.s === i); if (!x || x.n < 3) continue;
      const pct = x.now != null ? x.now : Math.round(x.ok / x.n * 100);
      const ic = pct >= 70 ? '🟢' : pct >= 30 ? '🟡' : '🔴';
      L.push(`${ic} ${opName(o.a)}: ${FA(pct)}٪ باز${x.change === 'blocked' ? ' (تازه بسته شده)' : x.change === 'opened' ? ' (تازه باز شده)' : ''}`);
      if (++any >= 10) break;
    }
  }
  if (!any) L.push('هنوز در ۲۴ ساعت اخیر داده‌ی کافی نیامده.');
  const inc = (await globalIncidents().catch(() => [])).filter(x => (host.includes('chatgpt') && x.en === 'OpenAI') || (host.includes('github') && x.en === 'GitHub') || (host.includes('discord') && x.en === 'Discord'));
  if (inc.length) L.push('', `🌐 خود ${fa} الان اختلال جهانی دارد: ${inc[0].name}`);
  L.push('', '«باز» یعنی بدون فیلترشکن از آن اپراتور باز شده؛ از گزارش ناشناس اپ V2Fall. نقشه: v2fall.com/radar');
  return { text: L.join('\n').slice(0, 3900) };
}



// 🔔 «وقتی اینستا روی همراه اول باز شد خبرم کن»: one private note when the radar sees the change, then the watch ends.
// D1 site_watch (kept 30 days at most); checked from the cron at most every 10 minutes.
let WREADY = false;
async function wdb(env) {
  const d = env.STATS; if (!d || !d.prepare) return null;
  if (!WREADY) { await d.prepare('CREATE TABLE IF NOT EXISTS site_watch (uid INTEGER, s INTEGER, a INTEGER, want TEXT, at INTEGER, PRIMARY KEY (uid, s, a))').run(); WREADY = true; }
  return d;
}
const opFind = t => { for (const [a, v] of Object.entries(ISP)) if (t.includes(v[0]) || t.toLowerCase().includes(String(v[1]).toLowerCase())) return +a; if (/همراه ?اول|mci/i.test(t)) return 197207; if (/مخابرات|ADSL/i.test(t)) return 58224; return 0; };
export function watchWord(text) {
  const t = String(text || '').replace(/@\w+/g, ' ').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/خبرم کن|بهم بگو|خبر بده/.test(t) || t.length > 90) return null;
  const hit = ALIAS.find(([, r]) => r.test(t)); if (!hit) return null;
  const want = /(بسته|فیلتر) (شد|بشه)/.test(t) ? 'block' : /باز (شد|بشه|میشه)/.test(t) ? 'open' : null; if (!want) return null;
  return { s: hit[0], a: opFind(t), want };
}
export async function watchAdd(env, uid, w) {
  const d = await wdb(env); if (!d) return 'الان نشد.';
  const c = await d.prepare('SELECT COUNT(*) AS n FROM site_watch WHERE uid = ?').bind(uid).first();
  if (c && c.n >= 10) return '🔔 ده تا هشدار فعال داری؛ صبر کن یکی برسد.';
  await d.prepare('INSERT OR REPLACE INTO site_watch (uid, s, a, want, at) VALUES (?, ?, ?, ?, ?)').bind(uid, w.s, w.a, w.want, Math.floor(Date.now() / 1000)).run();
  return `🔔 باشه! وقتی ${SITES[w.s][1]} ${w.a ? 'روی ' + opName(w.a) : 'روی یکی از اپراتورها'} ${w.want === 'open' ? 'باز شد' : 'فیلتر شد'} در پیوی خبرت می‌کنم (تا ۳۰ روز).\nداده از گزارش ناشناس کاربران اپ V2Fall است.`;
}
export async function watchCron(env) {
  const d = await wdb(env); if (!d) return;
  const lk = new Request('https://mem.v2fall.internal/sitewatch/' + Math.floor(Date.now() / 600e3));
  if (await caches.default.match(lk)) return;
  await caches.default.put(lk, new Response('1', { headers: { 'Cache-Control': 'max-age=700' } }));
  await d.prepare('DELETE FROM site_watch WHERE at < ?').bind(Math.floor(Date.now() / 1000) - 30 * 86400).run();
  const ws = (await d.prepare('SELECT * FROM site_watch LIMIT 500').all()).results || []; if (!ws.length) return;
  const sum = await siteSummary(env.STATS).catch(() => null); if (!sum) return;
  const state = (a, s) => { const o = sum.ops.find(x => x.a === a), x = o && o.s.find(v => v.s === s); return x && x.now != null ? x.now : null; };
  for (const w of ws) {
    const ops = w.a ? [w.a] : sum.ops.map(o => o.a);
    const hit = ops.find(a => { const p = state(a, w.s); return p != null && (w.want === 'open' ? p >= 70 : p <= 20); });
    if (!hit) continue;
    await d.prepare('DELETE FROM site_watch WHERE uid = ? AND s = ? AND a = ?').bind(w.uid, w.s, w.a).run();
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: w.uid, text: `🔔 ${w.want === 'open' ? '✅ ' + SITES[w.s][1] + ' روی ' + opName(hit) + ' باز شد' : '🚫 ' + SITES[w.s][1] + ' روی ' + opName(hit) + ' فیلتر شد'} (${FA(state(hit, w.s))}٪ گزارش‌های ساعت اخیر).\nهشدار دوباره: «وقتی ${SITES[w.s][1]} باز شد خبرم کن»` }) }).catch(() => {});
  }
}
