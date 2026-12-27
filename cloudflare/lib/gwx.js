// The daily weather post (owner's choice, off until /wxpost @channel): at 07:00 Tehran one post with today's
// weather in the big cities, from the same model blend as Arvan Weather, and a button to the app.
import { FS } from './feed.js'
const CITIES = [['تهران', 35.69, 51.39], ['مشهد', 36.30, 59.61], ['اصفهان', 32.65, 51.67], ['شیراز', 29.59, 52.58], ['تبریز', 38.08, 46.29], ['کرج', 35.84, 50.94], ['اهواز', 31.32, 48.67], ['قم', 34.64, 50.88], ['رشت', 37.28, 49.58], ['کرمان', 30.28, 57.08], ['یزد', 31.90, 54.37], ['بندرعباس', 27.19, 56.27]]
const EMO = c => c === 0 ? '☀️' : c <= 2 ? '🌤' : c === 3 ? '☁️' : c <= 48 ? '🌫' : c <= 57 ? '🌦' : c <= 67 ? '🌧' : c <= 77 ? '❄️' : c <= 82 ? '🌧' : c <= 86 ? '🌨' : '⛈'
const fa = n => String(Math.round(n)).replace(/-/g, '−').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const AWU = 'https://meisamodin.github.io/arvan-weather/'
async function call(env, method, body) { try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return null } }
export async function wxText() {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${CITIES.map(c => c[1]).join(',')}&longitude=${CITIES.map(c => c[2]).join(',')}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTehran&forecast_days=1&models=best_match`
  const r = await fetch(u, { signal: AbortSignal.timeout(10000) }).then(x => x.json()).catch(() => null)
  const L = Array.isArray(r) ? r : r ? [r] : []; if (L.length < CITIES.length) return ''
  const rows = CITIES.map(([n], i) => { const d = L[i].daily; const pp = d.precipitation_probability_max[0] || 0; return `${EMO(d.weather_code[0])} ${n}: ${fa(d.temperature_2m_min[0])}° تا ${fa(d.temperature_2m_max[0])}°${pp >= 40 ? ` · ☔ ${fa(pp)}٪` : ''}` })
  const day = new Date(Date.now() + 3.5 * 3600e3).toLocaleDateString('fa-IR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  return `🌤 هوای امروز — ${day}\n\n${rows.join('\n')}\n\nپیش‌بینی ساعتی، هشدار و رادار: Arvan Weather\n#هواشناسی #هوای_امروز`
}
export async function wxPostCron(env) {
  const fs = FS(env), cfg = JSON.parse(await fs.get('wx:post') || '{}'); if (!cfg.to) return
  const t = new Date(Date.now() + 3.5 * 3600e3), day = t.toISOString().slice(0, 10)
  if (t.getUTCHours() !== 7 || cfg.last === day) return
  cfg.last = day; await fs.put('wx:post', JSON.stringify(cfg))
  const text = await wxText(); if (!text) return
  await call(env, 'sendMessage', { chat_id: cfg.to, text, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: '🌤 باز کردن Arvan Weather', url: AWU }]] } })
}
export async function wxPostCmd(env, chat, arg) {
  const fs = FS(env), cfg = JSON.parse(await fs.get('wx:post') || '{}'), a = String(arg || '').trim()
  if (/^off$|^خاموش$/i.test(a)) { delete cfg.to; await fs.put('wx:post', JSON.stringify(cfg)); return '🌤 پست روزانه‌ی هوا خاموش شد.' }
  if (/^test$|^نمونه$/i.test(a)) return (await wxText()) || 'داده‌ی هوا نرسید؛ کمی بعد دوباره امتحان کن.'
  if (/^@?[A-Za-z0-9_]{5,}$|^-100\d+$/.test(a)) { cfg.to = /^-100/.test(a) ? a : '@' + a.replace(/^@/, ''); await fs.put('wx:post', JSON.stringify(cfg)); return `🌤 هر روز ساعت ۷ صبح هوای ۱۲ شهر بزرگ در ${cfg.to} پست می‌شود (ربات باید ادمین آن کانال باشد).\n«/wxpost test» نمونه، «/wxpost off» خاموش.` }
  return `🌤 پست روزانه‌ی هوا: ${cfg.to ? 'روشن در ' + cfg.to : 'خاموش'}\n«/wxpost @کانال» روشن، «/wxpost test» نمونه، «/wxpost off» خاموش.`
}
