// 29 Dec (owner): members' own weather reports («اینجا داره بارون میاد», «برف گرفت») go onto Arvan Weather's
// «👥 گزارش مردم» map layer (functions/aw/rep.js) — only in groups that turned on «👥 گزارش هوای اعضا روی نقشه» (off by
// default). Nothing personal is kept: the place is the city named in the message, the member's /city or the group's
// /wxcity, rounded to ~5 km; the reporter is a one-way hash (only to stop one person flooding); a day later it is gone.
const nrm = t => String(t || '').replace(/\u200c/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()
const NOW = /(?:^|\s)(?:الان|همین الان|الآن|اینجا|این ?جا|اینورا|اینطرفا|پیش ما|شهر ما|ما اینجا|بیرون|اینجام|دارم میبینم)(?:\s|$)|داره|داره میاد|گرفت|شروع شد|شروع کرد/
const CATS = [
  ['storm', /رعد و ?برق (?:میزنه|می زنه|زد|داره)|تگرگ (?:اومد|میاد|میباره|می باره|زد)|طوفان (?:شد|شده|اومد|داره)|صاعقه (?:زد|میزنه)/],
  ['snow', /برف (?:میاد|می ?آد|میباره|می ?باره|گرفت|اومد|نشسته|سنگینه|شروع)|داره برف/],
  ['rain', /(?:بارون|باران) (?:میاد|می ?آد|میباره|می ?باره|گرفت|اومد|شدیده|تنده|شروع|ریزه|نم ?نم)|داره (?:بارون|باران|نم ?نم)|نم ?نم (?:میاد|میباره|می ?باره)|رگبار (?:گرفت|اومد|زد)/],
  ['dust', /(?:گرد و ?خاک|خاک|ریزگرد) (?:اومده|میاد|شده|گرفته|زیاده)|هوا خاکیه|همه جا خاکه/],
  ['fog', /مه (?:گرفته|اومده|غلیظه|زیاده)|هوا مه ?آلوده/],
  ['clear', /(?:هوا )?(?:آفتابیه|افتابیه|صافه|آفتاب دراومده|افتاب دراومده|آسمون صافه)/],
]
export function crowdWord(text) {
  const t = nrm(text); if (t.length < 6 || t.length > 160) return null
  if (/[؟?]|آیا|کی |کجا |چطور|فردا|پس ?فردا|هفته|پیش ?بینی|احتمال|میگن|گفتن|خبر/.test(t)) return null // questions, forecasts and news are not reports
  for (const [c, re] of CATS) if (re.test(t) && (NOW.test(t) || c !== 'clear')) return c
  return null
}
export async function crowdHook(env, chat, m, irCity) {
  const t = String(m.text || m.caption || ''), cat = crowdWord(t); if (!cat) return false
  const { n10On } = await import('./gnext10.js'); if (!(await n10On(env, chat, 'crowd'))) return false
  const d = env.STATS; if (!d || !d.prepare) return false
  // where: a city in the message, else the member's /city, else the group's /wxcity
  let la = null, lo = null
  const c = irCity(t); if (c) { la = c.lat; lo = c.lon }
  if (la == null) {
    const r = await d.prepare('SELECT city FROM ucity WHERE chat = ? AND uid = ?').bind(+chat, +m.from.id).first().catch(() => null)
    const c2 = r && r.city && irCity(r.city); if (c2) { la = c2.lat; lo = c2.lon }
  }
  if (la == null) { try { const M = JSON.parse(await env.CODES.get('n10:wx') || '{}'); if (M[chat]) { la = M[chat].la; lo = M[chat].lo } } catch (e) {} }
  if (la == null) return false
  await d.prepare('CREATE TABLE IF NOT EXISTS awrep (t INTEGER, la REAL, lo REAL, cat TEXT, temp REAL, h TEXT)').run()
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('awrep:tg' + m.from.id)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('')
  const now = Date.now(), last = await d.prepare('SELECT MAX(t) AS t FROM awrep WHERE h = ?1').bind(h).first()
  if (last && last.t && now - last.t < 15 * 60e3) return false
  await d.prepare('INSERT INTO awrep (t, la, lo, cat, temp, h) VALUES (?1, ?2, ?3, ?4, NULL, ?5)').bind(now, Math.round(la * 20) / 20, Math.round(lo * 20) / 20, cat, h).run()
  // a quiet thank-you: a reaction, no message
  try { await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setMessageReaction`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '🙏' }] }), signal: AbortSignal.timeout(6000) }) } catch (e) {}
  return true
}
