// /v2map — a V2Fall map picture in the chat: Arvan Weather's own model (ECMWF physics + AI, mixed the V2Fall way,
// corrected by Iran's stations), drawn twice a day out to 360 hours (arvan-weather v2fall/grid.py, branch v2fall-maps).
//   /v2map              total rain to the end of the run
//   /v2map برف 120      total snow to hour 120        (rain|snow|temp|wind or باران|برف|دما|باد, and an hour)
const BASE = 'https://raw.githubusercontent.com/meisamodin/arvan-weather/v2fall-maps/'
const KIND = [['radar', /رادار|ابر|رعد|radar|cloud|storm/i, 'رادار پیش‌بینی (ابر، باران، برف، رعد و برق)'], ['snow', /برف|snow/i, 'مجموع برف (۱۰ به ۱)'], ['temp', /دما|سرما|گرما|temp|فشار/i, 'دما و فشار'], ['wind', /باد|wind/i, 'باد'], ['rain', /باران|بارش|بارون|rain|/i, 'مجموع بارش']]
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const runFa = r => { const d = new Date(String(r).replace(/T(\d\d)Z$/, 'T$1:00:00Z')); return isNaN(d) ? r : d.toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) }
export async function v2mapCmd(call, chat, arg, replyTo) {
  arg = String(arg || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  let I = null
  try { const r = await fetch(BASE + 'index.json?t=' + Math.floor(Date.now() / 6e5), { signal: AbortSignal.timeout(8000) }); if (r.ok) I = await r.json() } catch (e) {}
  if (!I || !I.steps) return call('sendMessage', { chat_id: chat, text: '🛰️ نقشه‌های V2Fall هنوز آماده نیستند؛ هر روز دو بار ساخته می‌شوند. کمی بعد دوباره بزن.', reply_parameters: replyTo ? { message_id: replyTo, allow_sending_without_reply: true } : undefined })
  const k = KIND.find(x => x[1].test(arg)) || KIND[3]
  const steps = k[0] === 'radar' && I.radar_steps && I.radar_steps.length ? I.radar_steps : I.steps
  const want = /\d+/.test(arg) ? +arg.match(/\d+/)[0] : (k[0] === 'rain' || k[0] === 'snow' ? steps[steps.length - 1] : k[0] === 'radar' ? 6 : 24)
  const h = steps.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a, steps[0])
  const url = BASE + `${k[0]}_${String(h).padStart(3, '0')}.${I.ext || 'webp'}?r=${encodeURIComponent(I.made || I.run)}` // made changes on every new render: Telegram keeps old pictures per URL
  const caption = `🛰️ <b>V2Fall · ${k[2]}</b>\nساعت ${fa(h)} از اجرای ${runFa(I.run)} · تا ${fa(I.steps[I.steps.length - 1])} ساعت\n🧠 ترکیب یادگرفته‌شده‌ی ECMWF و هوش مصنوعی ECMWF با تصحیح ایستگاه‌های ایران\n\nمثال: <code>/v2map برف 120</code> · <code>/v2map دما 48</code> · <code>/v2map باد</code> · <code>/v2map رادار 12</code>`
  const rp = replyTo ? { message_id: replyTo, allow_sending_without_reply: true } : undefined
  const r = await call('sendPhoto', { chat_id: chat, photo: url, caption, parse_mode: 'HTML', reply_parameters: rp })
  if (!r || !r.ok) await call('sendDocument', { chat_id: chat, document: url, caption, parse_mode: 'HTML', reply_parameters: rp })
}
