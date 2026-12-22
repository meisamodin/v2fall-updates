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
  if (/(مشکل|ایراد|قطعی|اختلال) (از|با) (منه|من است|من|همه)|فقط من (قطع|وصل نمی|نمی ?تونم)|برای (همه|شما هم) (قطعه|کنده|خرابه)|(نت|اینترنت|نتم) (قطعه|کنده|خرابه|خیلی کنده)[؟?]?$|is it (just )?me/i.test(t)) return 'me';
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


