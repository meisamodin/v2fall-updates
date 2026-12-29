// 29 Dec, owner: «همون مدل رو به صورت گیف یا چیزی تو گروه بفرسته» — the V2Fall forecast radar of the next 48 h as a
// short video (radar_anim.mp4, made with the maps by arvan-weather/v2fall/radar_anim.py) sent as an animation.
// Asked with words that clearly mean the WEATHER radar («رادار هوا», «رادار بارش», «نقشه‌ی بارون»…) or /wxradar;
// a bare «رادار» stays the filtering radar.
const RAW = 'https://raw.githubusercontent.com/meisamodin/arvan-weather/v2fall-maps/'
const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])

export function wxRadarWord(t) {
  const q = String(t || '').replace(/[\u200c\u064b-\u065f]/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()
  if (q.length > 60) return false
  return /رادار (?:هوا|هواشناسی|بارش|باران|بارون|برف|ابر|طوفان|رعد)|(?:نقشه|نقشه ی|نقشه‌ی) (?:بارش|باران|بارون|برف|ابر|ابرها)|بارون کجا(?:ها)? ?میاد|کجا(?:ها)? بارون میاد|^\/?wxradar\b/i.test(q)
}

// how many hours were asked for: «/wxradar 10», «رادار بارش ۱۰ ساعت آینده», «رادار هوا امروز» → 12 … default 48
export function wxRadarHours(t) {
  const q = String(t || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  const m = q.match(/(\d{1,2}) ?(?:ساعت|h\b)/i) || q.match(/^\/wxradar(?:@\w+)? +(\d{1,2})\b/i)
  if (m) return Math.max(1, Math.min(48, +m[1]))
  if (/امروز|امشب/.test(q)) return 12
  if (/فردا/.test(q)) return 24
  return 48
}

export async function sendWxRadar(env, chat, reply, want = 48) {
  const kv = env.CODES, api = m => `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${m}`
  const meta = await fetch(RAW + 'radar_anim.json?t=' + Math.floor(Date.now() / 6e5), { signal: AbortSignal.timeout(12000) }).then(r => r.ok ? r.json() : null).catch(() => null)
  if (!meta || !meta.run) return false
  const run = String(meta.run), when = run.replace(/^(\d{4})-(\d\d)-(\d\d)T(\d\d)Z$/, (_, y, m, d, h) => `${h}Z ${d}/${m}`)
  // the shortest version that covers what was asked (12, 24 or 48 h); older maps have only the 48 h one
  const vs = (meta.v || [{ file: 'radar_anim.mp4', hours: 48 }]).slice().sort((a, b) => a.hours - b.hours)
  const pick = vs.find(x => x.hours >= want) || vs[vs.length - 1], file = pick.file, hrs = pick.hours
  // the radar's scorecard (arvan-weather/v2fall/verify.py): the last 7 days against Iran's airport reports
  let sc = ''; try { const S = await fetch('https://raw.githubusercontent.com/meisamodin/arvan-weather/v2fall-verify/summary.json?t=' + Math.floor(Date.now() / 36e5), { signal: AbortSignal.timeout(6000) }).then(r => r.ok ? r.json() : null); const m = S && S.models && S.models.mix; if (m && m.wet_obs >= 10 && m.pod != null) sc = `\n🎯 درستی ${FA(S.days)} روز گذشته (با گزارش فرودگاه‌ها): ${FA(Math.round(m.pod * 100))}٪ بارش‌های واقعی را از قبل نشان داد` + (m.far != null ? `، ${FA(Math.round((1 - m.far) * 100))}٪ بارش‌هایش واقعاً آمد` : '') } catch (e) {}
  const cap = `🌧️ <b>رادار پیش‌بینی V2Fall</b> · ${FA(hrs)} ساعت آینده${want < hrs ? ` (برای ${FA(want)} ساعتی که خواستی، از اول ویدیو)` : ''}\n` +
    `بارش هر قاب = میانگین ۳ ساعت قبل از ساعتی که بالای تصویر نوشته (به وقت تهران) · ❄️ برف جایی که هوا زیر صفر است · ⚡ فقط جایی که احتمال رعد و برق واقعاً بالاست\n` +
    `<i>از اجرای ${when} مدل‌های ECMWF، GFS، GEM و ICON</i>${sc}\n📲 نسخه‌ی کامل و زنده در اپ اروان ودر`
  const base = { chat_id: String(chat), caption: cap, parse_mode: 'HTML', disable_notification: true }
  if (reply) base.reply_parameters = { message_id: reply, allow_sending_without_reply: true }
  // the same video is uploaded once per model run, then sent by its Telegram id
  const fk = 'wxr:fid:' + run + ':' + file, fid = await kv.get(fk)
  if (fid) {
    const j = await fetch(api('sendAnimation'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...base, animation: fid }), signal: AbortSignal.timeout(20000) }).then(r => r.json()).catch(() => null)
    if (j && j.ok) return true
  }
  const r = await fetch(RAW + file + '?r=' + encodeURIComponent(meta.made || run), { signal: AbortSignal.timeout(40000) }).catch(() => null)
  if (!r || !r.ok) return false
  const buf = await r.arrayBuffer(), fd = new FormData()
  for (const [k, v] of Object.entries(base)) fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
  fd.append('width', '720'); fd.append('animation', new Blob([buf], { type: 'video/mp4' }), 'v2fall-radar.mp4')
  const j = await fetch(api('sendAnimation'), { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) }).then(x => x.json()).catch(() => null)
  if (!j || !j.ok) return false
  const m = j.result || {}, id = (m.animation || m.video || m.document || {}).file_id
  if (id) await kv.put(fk, id, { expirationTtl: 3 * 86400 })
  return true
}

// one video per group every 10 minutes; a second ask in that time gets a short note
export async function wxRadarAnswer(env, chat, reply, say, text = '') {
  const kv = env.CODES, k = 'wxr:at:' + chat
  if (await kv.get(k)) { await say('🌧️ رادار هوا را همین چند دقیقه پیش فرستادم؛ کمی بالاتر را ببین.'); return }
  await kv.put(k, '1', { expirationTtl: 600 })
  const ok = await sendWxRadar(env, chat, reply, wxRadarHours(text)).catch(() => false)
  if (!ok) { await kv.delete(k).catch(() => {}); await say('الان ویدیوی رادار هوا آماده نیست؛ کمی بعد دوباره بپرس.') }
}
