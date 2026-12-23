// GET /alert — early warning for the app: is a wide disruption or a shutdown starting right now?
// Built only from what the radar already keeps (no user data):
//   nat:ir / nat:op:<asn>  set by lib/national.js from outside measurement (IODA BGP + ping, Cloudflare Radar)
//   rad:al:<asn>           set by lib/radar.js when what works through filtering falls on an operator
//   alert:manual           set by the owner from the web panel (/adm)
// Answer: {lvl: 0 none | 1 wide disruption | 2 shutdown, id, fa, en, ops, since}. Cached 2 minutes at the edge.
import { ISP } from '../lib/radar.js'

const J = o => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=120', 'access-control-allow-origin': '*' } })
const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])

export async function currentAlert(env) {
  const kv = env.CODES; if (!kv) return { lvl: 0 }
  try { const m = JSON.parse(await kv.get('alert:manual') || 'null'); if (m && m.lvl) return { lvl: m.lvl, id: 'm' + m.t, fa: m.fa, en: m.en || m.fa, ops: [], since: m.t, src: 'manual' } } catch (e) {}
  const ir = await kv.get('nat:ir')
  const [opL, radL] = await Promise.all([kv.list({ prefix: 'nat:op:', limit: 50 }), kv.list({ prefix: 'rad:al:', limit: 50 })])
  const opA = opL.keys.map(k => +k.name.slice(7)).filter(a => ISP[a]), radA = radL.keys.map(k => +k.name.slice(7)).filter(a => ISP[a])
  const name = (a, en) => (ISP[a] || [])[en ? 1 : 0] || 'AS' + a
  if (ir) return { lvl: 2, id: 'ir' + ir, since: +ir, ops: opA, src: 'national',
    fa: 'قطعی اینترنت کل ایران شروع شده. اگر هنوز وصلی، همین الان «آماده‌سازی برای قطعی» را بزن: کانفیگ‌ها به‌روز و پشتیبان ذخیره می‌شود و روش‌های قطعی آماده می‌شوند.',
    en: 'A nationwide internet shutdown has started. If you are still online, tap «Prepare for a shutdown» now: configs are refreshed, a backup is saved and the shutdown methods get ready.' }
  const all = [...new Set([...opA, ...radA])]
  if (opA.length >= 2 || all.length >= 3) {
    const since = Math.min(...(await Promise.all([...opA.map(a => kv.get('nat:op:' + a)), ...radA.map(a => kv.get('rad:al:' + a).then(v => { try { return JSON.parse(v).t } catch (e) { return null } }))])).map(Number).filter(x => x > 0), Date.now())
    return { lvl: 1, id: 'w' + all.sort().join('-') + '-' + Math.floor(since / 3600e3), since, ops: all, src: opA.length ? 'national' : 'radar',
      fa: `اختلال گسترده روی ${FA(all.length)} اپراتور (${all.slice(0, 4).map(a => name(a)).join('، ')}). ممکن است قطعی بزرگ‌تری در راه باشد؛ تا وصلی «آماده‌سازی برای قطعی» را بزن.`,
      en: `Wide disruption on ${all.length} operators (${all.slice(0, 4).map(a => name(a, 1)).join(', ')}). A bigger shutdown may follow; while you are online, tap «Prepare for a shutdown».` }
  }
  return { lvl: 0, ops: all }
}
export async function onRequestGet({ env }) { try { return J(await currentAlert(env)) } catch (e) { return J({ lvl: 0 }) } }
