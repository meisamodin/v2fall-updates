// GET /report/2026-12-22 — one day's filtering report (the text posted to the channel that night)
import { page, faDate } from '../../lib/reportpage.js'
export async function onRequestGet({ env, params }) {
  const d = String(params.day || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return Response.redirect('https://v2fall.com/report', 302)
  let r = null; try { r = JSON.parse(await env.CODES.get('rpt:' + d, { cacheTtl: 3600 }) || 'null') } catch (e) {}
  const fd = faDate(d)
  if (!r) return page({ title: 'گزارش فیلترینگ ' + fd + ' — V2Fall', desc: 'گزارشی برای این روز ثبت نشده است.', body: `<h1>گزارش فیلترینگ ${fd}</h1><div class="card">برای این روز گزارشی ثبت نشده است.</div>`, canon: 'https://v2fall.com/report/' + d })
  const first = String(r.t).split('\n').filter(Boolean).slice(1, 3).join(' · ').replace(/[🟢🟡🔴]/gu, '').slice(0, 150)
  const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Report', name: 'گزارش فیلترینگ ' + fd, datePublished: new Date(r.at).toISOString(), inLanguage: 'fa', publisher: { '@type': 'Organization', name: 'V2Fall', url: 'https://v2fall.com' } })
  return page({ title: `وضعیت فیلترینگ و اینترنت ایران — ${fd}`, desc: `گزارش ${fd}: ${first}`, canon: 'https://v2fall.com/report/' + d,
    body: `<h1>وضعیت فیلترینگ ایران در ${fd}</h1><p class="sub">از آمار ناشناس کاربران V2Fall در همه‌ی استان‌ها</p><div class="card">${esc(r.t)}</div><script type="application/ld+json">${ld.replace(/</g, '\\u003c')}</script>` })
}
