// 🏫 «فردا مدارس تهران تعطیله؟» (owner, 29 Dec): what the official news says about schools closing (the news agencies'
// feeds the channel feed already reads, last 36 hours, about that city or province), and when nothing is announced yet,
// what tomorrow's air and snow look like there — never a guess that schools WILL close. The bot names no news source.
import { IR_CITIES } from './iracities.js'
import { readChannel } from './feed.js'

const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const norm = s => String(s || '').replace(/\u200c/g, ' ').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()
let CIT = null
const cities = () => CIT || (CIT = IR_CITIES.split(';').map(x => x.split('|')).filter(x => x.length >= 5).map(([n, e, p, la, lo]) => ({ n, p, la: +la, lo: +lo })))

export function schoolWord(t) {
  t = norm(t).replace(/@\w+/g, ''); if (t.length > 90) return null
  if (!/(مدارس|مدرسه|مدرسه ها|دانشگاه ها|ادارات).{0,30}تعطیل|تعطیل(?:ی|ه|ن|است)?.{0,25}(مدارس|مدرسه|دانشگاه|ادارات)/.test(t)) return null
  if (!/[؟?]|آیا|هست|است|میشه|می شه|میشن|شد|شده|اعلام|تعطیله|تعطیلن|خبر/.test(t)) return null
  const c = cities().filter(c => c.n.length >= 3 && t.includes(c.n)).sort((a, b) => b.n.length - a.n.length)[0]
  const pv = !c && cities().find(c => c.p && t.includes(c.p))
  return { city: c || (pv ? cities().find(x => x.p === pv.p && x.n === pv.p) || pv : null), day: /امروز/.test(t) ? 0 : 1 }
}

export async function schoolText(env, w, fallbackCity) {
  const C = w.city || fallbackCity || cities().find(c => c.n === 'تهران')
  const keys = ['irna', 'isna', 'mehr', 'khabaronline', 'donya']
  const items = (await Promise.all(keys.map(k => readChannel('rss:' + k).catch(() => [])))).flat()
  const since = Date.now() - 36 * 36e5, place = [C.n, C.p].filter(Boolean)
  const hit = items.filter(x => (!x.at || x.at > since) && /تعطیل|غیر ?حضوری|مجازی (?:شد|شدند|است)|آموزش مجازی/.test(x.text.replace(/\u200c/g, ' ')) && /مدارس|مدرسه|ادارات|دانشگاه|کلاس/.test(x.text))
  const mine = hit.filter(x => place.some(p => norm(x.text).includes(norm(p))))
  const seen = new Set(), pick = (mine.length ? mine : []).filter(x => { const k = x.text.split('\n')[0].slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true }).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 4)
  const ago = at => { if (!at) return ''; const m = Math.round((Date.now() - at) / 6e4); return m < 60 ? ` (${fa(m)} دقیقه پیش)` : ` (${fa(Math.round(m / 60))} ساعت پیش)` }
  const L = [`🏫 <b>تعطیلی مدارس ${esc(C.n)}</b>`]
  if (pick.length) L.push('', '📢 <b>آخرین خبرهای رسمی:</b>', ...pick.map(x => '• ' + esc(x.text.split('\n')[0].slice(0, 200)) + ago(x.at)))
  else L.push('', `هنوز خبر رسمی‌ای درباره‌ی تعطیلی مدارس ${esc(C.n)} در ۳۶ ساعت گذشته ندیدم. معمولاً استانداری عصر یا شب قبل اعلام می‌کند.`)
  // tomorrow's air and snow there: the reasons a closure is usually announced for
  try {
    const [q, f] = await Promise.all([
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${C.la}&longitude=${C.lo}&hourly=us_aqi&timezone=Asia%2FTehran&forecast_days=3`, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).catch(() => null),
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${C.la}&longitude=${C.lo}&daily=snowfall_sum,temperature_2m_min&timezone=Asia%2FTehran&forecast_days=3`, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).catch(() => null)])
    const day = new Date(Date.now() + 3.5 * 36e5 + w.day * 864e5).toISOString().slice(0, 10), dn = w.day ? 'فردا' : 'امروز'
    const aq = q && q.hourly ? q.hourly.time.map((t, i) => [t, q.hourly.us_aqi[i]]).filter(([t, v]) => t.startsWith(day) && +t.slice(11, 13) >= 6 && +t.slice(11, 13) <= 14 && v != null).map(x => x[1]) : []
    const mx = aq.length ? Math.max(...aq) : null, di = f && f.daily ? f.daily.time.indexOf(day) : -1
    const sn = di >= 0 ? f.daily.snowfall_sum[di] : null, tmin = di >= 0 ? f.daily.temperature_2m_min[di] : null
    const lv = mx == null ? '' : mx > 200 ? '🟣 بسیار ناسالم' : mx > 150 ? '🔴 ناسالم برای همه' : mx > 100 ? '🟠 ناسالم برای گروه‌های حساس' : mx > 50 ? '🟡 قابل قبول' : '🟢 پاک'
    L.push('', `🔮 <b>هوای ${dn} ${esc(C.n)}</b> (ساعت‌های مدرسه):`)
    if (mx != null) L.push(`🌫 شاخص آلودگی تا حدود ${fa(Math.round(mx))} — ${lv}`)
    if (sn != null) L.push(sn >= 1 ? `❄️ برف حدود ${fa(Math.round(sn))} سانتی‌متر` : '❄️ برف پیش‌بینی نمی‌شود')
    if (tmin != null && tmin <= -5) L.push(`🥶 کمینه‌ی دما ${fa(Math.round(tmin))} درجه`)
    if (!pick.length && ((mx != null && mx > 150) || (sn != null && sn >= 5))) L.push('', '⚠️ با این آلودگی یا برف، احتمال اعلام تعطیلی یا غیرحضوری شدن هست — ولی تا اطلاعیه‌ی رسمی نیامده، قطعی نیست.')
  } catch (e) {}
  if (!w.city) L.push('', 'برای شهر دیگر بنویس مثلاً «فردا مدارس شیراز تعطیله؟»')
  L.push('', '<i>تصمیم نهایی با استانداری است؛ این فقط خبرهای رسمی و پیش‌بینی هواست.</i>')
  return L.join('\n')
}
