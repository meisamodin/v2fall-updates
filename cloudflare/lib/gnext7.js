// Round 35 (bot): «امشب چطوره؟ <اپراتور>» from the radar's usual bad hours · /radar on|off in a group: the radar's
// morning report there every day at 9 · /invitetop (owner): the top inviters of /invite
import { ISP, forecast } from './radar.js'
import { dailyText } from './radar2.js'

const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const OPN = [[/همراه|mci/i, 197207], [/ایرانسل|irancell|mtn/i, 44244], [/مخابرات|adsl|tci/i, 58224], [/رایتل|rightel/i, 57218], [/شاتل|shatel/i, 31549], [/آسیاتک|asiatech/i, 43754], [/پارس ?آنلاین|parsonline/i, 16322], [/مبین ?نت|mobinnet/i, 50810]]
const tg = (env, method, body) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({ ok: false }))

export function n7Word(t) {
  t = String(t || '').replace(/@v2fallbot/ig, '').replace(/\u200c/g, ' ').trim()
  const m = t.match(/^(امشب|امروز|الان) (چطوره|چطوره؟|اختلال داره|قطعه|فیلترینگ چطوره)[؟?]*\s*(.*)$/)
  if (!m) return null
  const o = OPN.find(([re]) => re.test(m[3] || '')); return ['tonight', o ? o[1] : 0]
}
export async function tonight(env, asn) {
  if (!asn) return '📶 اپراتورت را هم بنویس؛ مثلاً «امشب چطوره؟ ایرانسل» یا «امشب چطوره؟ همراه اول»'
  let f = null; try { f = await forecast(env.STATS, asn) } catch (e) {}
  const name = (ISP[asn] || [])[0] || 'اپراتور تو'
  if (!f || !f.enough) return `📡 برای ${name} هنوز دادهٔ کافی برای پیش‌بینی نیست.`
  const night = f.hours.filter(([H]) => H >= 18 || H <= 2).filter(x => x[3] != null)
  const risky = (f.wins || []).filter(w => [...Array(24)].some((_, i) => i < 10))
  let t = `🌙 <b>پیش‌بینی ${name} برای ساعت‌های آینده</b>\n(از الگوی ۸ روز گذشتهٔ رادار)\n\n`
  if (f.wins && f.wins.length) t += f.wins.map(w => `⚠️ از ساعت ${FA(w.from)} تا ${FA(w.to)}: در ${FA(w.bad)} روز از ${FA(w.of)} روز اخیر اختلال بوده (${FA(w.risk)}٪)`).join('\n')
  else t += '✅ در ۲۴ ساعت آینده ساعت پرخطری در الگوی این اپراتور دیده نمی‌شود.'
  const worst = night.sort((a, b) => b[3] - a[3])[0]
  if (worst && worst[3] >= 30) t += `\n\n🌃 بدترین ساعت شب معمولاً حدود ${FA(worst[0])} است. اگر دانلود یا تماس مهم داری، قبلش انجامش بده.`
  t += '\n\n🔁 الگو است، نه قطعیت. وضعیت زنده: v2fall.com/radar'
  void risky; return t
}
export async function radarSubCmd(env, chatId, on) {
  if (on) await env.CODES.put('rdsub:' + chatId, '1'); else await env.CODES.delete('rdsub:' + chatId)
  return on ? '📡 رادار فیلترینگ در این گروه روشن شد:\n• هر اختلال روی هر اپراتور همان لحظه با نمودار\n• گزارش روزانه ساعت ۹ صبح\nخاموش کردن: /radar off' : '📡 گزارش روزانهٔ رادار در این گروه خاموش شد.'
}
// every day at 9 Tehran time, once: the radar's daily text to every subscribed group (at most 150 a day)
export async function radarSubCron(env) {
  const kv = env.CODES, now = new Date(Date.now() + 12600000), day = now.toISOString().slice(0, 10)
  if (now.getUTCHours() < 9 || await kv.get('rdsub:done:' + day)) return
  await kv.put('rdsub:done:' + day, '1', { expirationTtl: 3 * 86400 })
  let text = ''; try { text = await dailyText(env.STATS) } catch (e) {}
  if (!text) return
  text = (typeof text === 'object' ? text.fa || text.text || '' : text) + '\n\n📡 v2fall.com/radar · 🤖 @v2fallbot'
  const l = await kv.list({ prefix: 'rdsub:', limit: 200 })
  for (const k of l.keys.filter(k => /^rdsub:-?\d+$/.test(k.name)).slice(0, 150)) {
    const r = await tg(env, 'sendMessage', { chat_id: k.name.slice(6), text, link_preview_options: { is_disabled: true } })
    if (!r.ok && /chat not found|kicked|not enough rights|bot was blocked/i.test(r.description || '')) await kv.delete(k.name)
  }
}
export async function inviteTop(env) {
  const l = await env.CODES.list({ prefix: 'ref:n:', limit: 1000 }), rows = []
  for (const k of l.keys.slice(0, 400)) { const n = +(await env.CODES.get(k.name) || 0); if (n > 0) rows.push([k.name.slice(6), n]) }
  rows.sort((a, b) => b[1] - a[1])
  if (!rows.length) return '🤝 هنوز کسی با /invite کسی را دعوت نکرده.'
  const names = await Promise.all(rows.slice(0, 10).map(([u]) => tg(env, 'getChat', { chat_id: u }).then(r => r.ok ? (r.result.first_name || '') + (r.result.username ? ' @' + r.result.username : '') : u)))
  return '🏆 <b>برترین دعوت‌کننده‌های V2Fall</b>\n\n' + rows.slice(0, 10).map(([, n], i) => `${['🥇', '🥈', '🥉'][i] || FA(i + 1) + '.'} ${names[i]} — ${FA(n)} نفر`).join('\n') + '\n\n🤝 لینک دعوت خودت: در ربات @v2fallbot بنویس «دعوت»'
}
