// GET /report — every daily filtering report, newest first
import { page, faDate } from '../../lib/reportpage.js'
export async function onRequestGet({ env }) {
  let l = []; try { l = JSON.parse(await env.CODES.get('rpt:list', { cacheTtl: 600 }) || '[]') } catch (e) {}
  l = l.slice().reverse()
  const body = `<h1>گزارش روزانه‌ی فیلترینگ ایران</h1><p class="sub">هر شب ساعت ۹: کدام اپراتور چقدر وصل می‌شد، چه نوع اتصالی بهتر جواب داد و کدام دیتاسنترها در دسترس بودند.</p>
${l.length ? `<ul class="days">${l.map(d => `<li><a href="/report/${d}">${faDate(d)}</a></li>`).join('')}</ul>` : '<div class="card">اولین گزارش امشب ساعت ۹ منتشر می‌شود.</div>'}`
  return page({ title: 'گزارش روزانه‌ی فیلترینگ ایران — V2Fall', desc: 'وضعیت روزانه‌ی فیلترینگ و اینترنت ایران به تفکیک اپراتور: همراه اول، ایرانسل، رایتل، مخابرات و…', body, canon: 'https://v2fall.com/report' })
}
