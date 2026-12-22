// The toolbox (from the owner's own app, lunar-cycle-src): /toolbox shows every tool as a button; each tool is also a
// command, in groups and in private.
//  📜 Hafez · 🌙 dreams · ♈ birth-month sign · 🔤 abjad · 🔢 number to words · ⚖️ BMI · 🏦 deposit interest · ⛽ trip fuel
//  ❤️ heart-rate zones · 😴 sleep cycles · 🎲 coin, dice, draw · 🔐 password · 🌍 world clock · 📝 word count · 🔳 QR
//  👟 size chart · 🧳 trip checklist · ⏳ countdown · 🔁 units · 🗓 days between dates · 🧭 qibla · 🧺 chores · 📿 counter
//  🤰 due date
import { HAF, DRM, ZOD, ABJ, TRPD, n2w } from './toolsdata.js'
import { g2j, j2g } from './gfun.js'
import { load, save } from './games.js'

const fa = n => Number(n).toLocaleString('fa-IR')
const faD = (n, d = 1) => Number(n).toLocaleString('fa-IR', { maximumFractionDigits: d })
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const en = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫]/g, '.').replace(/[٬,]/g, '')
const nums = s => (en(s).match(/\d+(?:\.\d+)?/g) || []).map(Number)
const pick = a => a[Math.floor(Math.random() * a.length)]
const B = (text, data) => ({ text, callback_data: data })
async function call(env, method, body) {
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json() } catch (e) { return {} }
}
const say = (env, chat, text, rows, extra) => call(env, 'sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, rows ? { reply_markup: { inline_keyboard: rows } } : {}, extra || {}))
const rp = m => Object.assign({ reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})
// money: «۱۰۰ میلیون»، «۲.۵ م»، «۵۰۰ هزار»
function money(t) { const m = en(t).match(/(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|ملیون|م\b|هزار|k|m|b)?/i); if (!m) return 0; return +m[1] * ({ میلیارد: 1e9, میلیون: 1e6, ملیون: 1e6, 'م': 1e6, هزار: 1e3, k: 1e3, m: 1e6, b: 1e9 }[m[2]] || 1) }
// a date: Jalali «۱۴۰۵/۱/۱» (year over 1300) or Gregorian «2026-03-21»; → ms at noon Tehran
function dateOf(s) {
  const m = en(s).match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/); if (!m) return 0
  let [y, mo, d] = [+m[1], +m[2], +m[3]]; if (y < 1700) [y, mo, d] = j2g(y, mo, d)
  return Date.UTC(y, mo - 1, d, 8, 30)
}
const jal = ms => { const d = new Date(ms + 3.5 * 3600e3), j = g2j(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); return fa(j[0]).replace(/٬/g, '') + '/' + fa(j[1]) + '/' + fa(j[2]) }
const today = () => { const d = new Date(Date.now() + 3.5 * 3600e3); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8, 30) }

// ---- the tools: [command, icon, name, how to use (shown on the button), run(ctx, m, arg) → text or null] ----
const TOOLS = [
  ['fal', '📜', 'فال حافظ', '/fal', async () => { const f = pick(HAF); return `📜 <b>فال حافظ</b>\n\n<i>${esc(f[0])}\n${esc(f[1])}</i>\n\n💭 ${esc(f[2])}\n\n<span class="tg-spoiler">برداشت سرگرمی است، نه پیشگویی.</span>` }],
  ['dream', '🌙', 'تعبیر خواب', '/dream آب', async (c, m, a) => { const q = a.trim(); if (!q) return `🌙 بنویس: /dream مار\nنمادها: ${DRM.slice(0, 25).map(x => x[0]).join('، ')}…`; const L = DRM.filter(x => (x[0] + ' ' + x[1]).includes(q)).slice(0, 4); return L.length ? '🌙 <b>تعبیر خواب</b>\n\n' + L.map(x => `<b>${esc(x[0])}</b>: ${esc(x[1])}`).join('\n\n') + '\n\n<i>تعبیرها سرگرمی و برداشت عمومی‌اند.</i>' : `🌙 برای «${esc(q)}» چیزی ندارم. نمادها: ${DRM.slice(0, 20).map(x => x[0]).join('، ')}…` }],
  ['zodiac', '♈', 'طالع ماه تولد', '/zodiac مهر', async (c, m, a) => { const i = ZOD.findIndex(z => a.includes(z[3]) || a.includes(z[0])); if (i < 0) return { text: '♈ ماه تولدت؟', rows: [0, 3, 6, 9].map(k => ZOD.slice(k, k + 3).map((z, j) => B(z[1] + ' ' + z[3], 'gt:zod:' + (k + j)))) }; const z = ZOD[i]; return `${z[1]} <b>برج ${esc(z[0])}</b> (${esc(z[3])})\n\n${esc(z[4])}\n\n<i>کلی و سرگرم‌کننده.</i>` }],
  ['abjad', '🔤', 'حساب ابجد', '/abjad علی', async (c, m, a) => { const L = [...a].filter(ch => ABJ[ch]); if (!L.length) return '🔤 بنویس: /abjad اسم'; return `🔤 ابجد «${esc(a.trim())}»: <b>${fa(L.reduce((s, ch) => s + ABJ[ch], 0))}</b>\n${L.map(ch => ch + '=' + fa(ABJ[ch])).join(' · ')}` }],
  ['words', '🔢', 'عدد به حروف', '/words 1250000', async (c, m, a) => { const v = en(a).replace(/\D/g, ''); if (!v) return '🔢 بنویس: /words 1250000'; const w = n2w(v); return w ? `🔢 ${fa(+v)}\n<b>${esc(w)}</b>${/ریال/.test(a) ? ' ریال' : ' تومان'}` : 'عدد خیلی بزرگ است.' }],
  ['bmi', '⚖️', 'شاخص توده‌ی بدن', '/bmi 70 175', async (c, m, a) => { let [w, h] = nums(a); if (!w || !h) return '⚖️ بنویس: /bmi وزن قد — مثلا /bmi 70 175'; if (w > h) [w, h] = [h, w]; const b = w / Math.pow(h / 100, 2), lo = 18.5 * Math.pow(h / 100, 2), hi = 24.9 * Math.pow(h / 100, 2); return `⚖️ BMI: <b>${faD(b)}</b> — ${b < 18.5 ? 'کمبود وزن' : b < 25 ? 'نرمال' : b < 30 ? 'اضافه‌وزن' : 'چاقی'}\nوزن سالم برای قد ${fa(h)}: ${fa(Math.round(lo))} تا ${fa(Math.round(hi))} کیلو\n<i>برای بزرگسالان؛ تشخیص پزشکی نیست.</i>` }],
  ['deposit', '🏦', 'سود سپرده', '/deposit 100 میلیون 23 درصد', async (c, m, a) => { const P = money(a), r = (nums(a.replace(/\d+(?:\.\d+)?\s*(میلیارد|میلیون|ملیون|هزار)/, ''))[0]) || 0; if (!P || !r) return '🏦 بنویس: /deposit 100 میلیون 23 درصد'; const mo = P * r / 100 / 12; return `🏦 سپرده‌ی ${fa(P)} تومان با سود ${faD(r)}٪\nماهانه: <b>${fa(Math.round(mo))}</b> تومان\nسالانه: <b>${fa(Math.round(mo * 12))}</b> تومان\nروزانه: ${fa(Math.round(mo * 12 / 365))} تومان` }],
  ['fuel', '⛽', 'هزینه‌ی سوخت سفر', '/fuel 450 8 3000 4', async (c, m, a) => { const [d, l, p, n] = nums(a); if (!d || !l) return '⛽ بنویس: /fuel مسافت مصرف‌در۱۰۰ قیمت‌لیتر تعدادنفر\nمثلا /fuel 450 8 3000 4 (برای رفت‌وبرگشت «رفت و برگشت» هم بنویس)'; const km = d * (/برگشت/.test(a) ? 2 : 1), L = km * l / 100, cost = L * (p || 0), k = n || 1; return `⛽ ${fa(km)} کیلومتر · سوخت لازم <b>${faD(L)}</b> لیتر${p ? `\nهزینه: <b>${fa(Math.round(cost))}</b> تومان${k > 1 ? ` · سهم هر نفر: <b>${fa(Math.round(cost / k))}</b>` : ''}` : ''}` }],
  ['hr', '❤️', 'ضربان هدف ورزش', '/hr 30', async (c, m, a) => { const [age] = nums(a); if (!age || age > 110) return '❤️ بنویس: /hr سن'; const mx = 220 - age, z = (p, q) => `${fa(Math.round(mx * p))}–${fa(Math.round(mx * q))}`; return `❤️ حداکثر ضربان: <b>${fa(mx)}</b>\n🚶 سبک (۵۰–۶۰٪): ${z(.5, .6)}\n🔥 چربی‌سوزی (۶۰–۷۰٪): ${z(.6, .7)}\n🏃 هوازی (۷۰–۸۰٪): ${z(.7, .8)}\n⚡ سخت (۸۰–۹۰٪): ${z(.8, .9)}\n<i>تقریبی؛ با بیماری قلبی اول با پزشک.</i>` }],
  ['sleep', '😴', 'ساعت خواب', '/sleep 7:00', async (c, m, a) => { const t = en(a).match(/(\d{1,2})(?::(\d{2}))?/); const f = ms => { const d = new Date(ms); return fa(String(d.getUTCHours()).padStart(2, '0')) + ':' + fa(String(d.getUTCMinutes()).padStart(2, '0')) }; const now = Date.now() + 3.5 * 3600e3; if (!t) return `😴 اگر الان بخوابی (۱۵ دقیقه تا خواب)، بهتر است این ساعت‌ها بیدار شوی:\n${[6, 5, 4].map(k => f(now + 15 * 60e3 + k * 90 * 60e3) + ` (${fa(k)} چرخه)`).join('\n')}\n\nبرای ساعت بیدار شدن: /sleep 7:00`; const w = Date.UTC(2000, 0, 2, +t[1], +(t[2] || 0)); return `😴 برای بیدار شدن ساعت ${f(w)}، بهتر است این ساعت‌ها بخوابی:\n${[6, 5, 4].map(k => f(w - k * 90 * 60e3 - 15 * 60e3) + ` (${fa(k)} چرخه)`).join('\n')}` }],
  ['coin', '🪙', 'شیر یا خط', '/coin', async () => `🪙 ${Math.random() < .5 ? '<b>شیر</b>' : '<b>خط</b>'}` ],
  ['dice', '🎲', 'تاس', '/dice', async (c, m) => { await call(c.env, 'sendDice', Object.assign({ chat_id: m.chat.id, emoji: '🎲' }, m.is_topic_message ? { message_thread_id: m.message_thread_id } : {})); return null }],
  ['pick', '🎯', 'قرعه بین چند گزینه', '/pick علی، رضا، سارا', async (c, m, a) => { const L = a.split(/[،,\n]| یا /).map(x => x.trim()).filter(Boolean); if (L.length < 2) return '🎯 بنویس: /pick گزینه۱، گزینه۲، گزینه۳'; return `🎯 از ${fa(L.length)} گزینه، قرعه به نام: <b>${esc(pick(L))}</b>` }],
  ['pass', '🔐', 'رمزساز', '/pass 16', async (c, m, a) => { const n = Math.max(8, Math.min(64, nums(a)[0] || 16)), ch = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?', r = new Uint32Array(n); crypto.getRandomValues(r); return `🔐 <code>${[...r].map(x => ch[x % ch.length]).join('')}</code>${m.chat.type !== 'private' ? '\n<i>در گروه همه می‌بینند؛ رمز واقعی را در پی‌وی ربات بساز.</i>' : ''}` }],
  ['worldclock', '🌍', 'ساعت جهانی', '/worldclock', async () => { const Z = [['تهران', 'Asia/Tehran'], ['دبی', 'Asia/Dubai'], ['استانبول', 'Europe/Istanbul'], ['لندن', 'Europe/London'], ['برلین', 'Europe/Berlin'], ['نیویورک', 'America/New_York'], ['لس‌آنجلس', 'America/Los_Angeles'], ['تورنتو', 'America/Toronto'], ['سیدنی', 'Australia/Sydney'], ['توکیو', 'Asia/Tokyo'], ['پکن', 'Asia/Shanghai'], ['کابل', 'Asia/Kabul']]; return '🌍 <b>ساعت جهانی</b>\n' + Z.map(([n, z]) => `${n}: <b>${new Intl.DateTimeFormat('fa-IR', { timeZone: z, hour: '2-digit', minute: '2-digit', weekday: 'short' }).format(new Date())}</b>`).join('\n') }],
  ['count', '📝', 'شمارنده‌ی کلمه', '/count (روی پیام ریپلای)', async (c, m, a) => { const t = (m.reply_to_message && (m.reply_to_message.text || m.reply_to_message.caption)) || a; if (!t) return '📝 روی یک پیام ریپلای کن و بنویس /count'; const w = (t.match(/\S+/g) || []).length; return `📝 حرف: <b>${fa(t.length)}</b> · بدون فاصله: ${fa(t.replace(/\s/g, '').length)}\nکلمه: <b>${fa(w)}</b> · خط: ${fa(t.split('\n').length)}\nزمان خواندن: حدود ${fa(Math.max(1, Math.round(w / 200)))} دقیقه` }],
  ['qr', '🔳', 'ساخت QR', '/qr متن یا لینک', async (c, m, a) => { const t = a.trim() || (m.reply_to_message && (m.reply_to_message.text || '')); if (!t) return '🔳 بنویس: /qr متن یا لینک'; await call(c.env, 'sendPhoto', Object.assign({ chat_id: m.chat.id, photo: 'https://quickchart.io/qr?size=600&margin=2&text=' + encodeURIComponent(t.slice(0, 900)), caption: '🔳 ' + t.slice(0, 200) }, rp(m))); return null }],
  ['size', '👟', 'جدول سایز', '/size کفش 38', async (c, m, a) => { const [v] = nums(a); if (/کفش|shoe/.test(a) && v) { const eu = v > 33 ? v : null, cm = eu ? eu / 1.5 - 1.5 : v; const E = eu || Math.round((v + 1.5) * 1.5); return `👟 سایز اروپایی ${fa(E)} ≈ طول پا <b>${faD(cm)}</b> سانتی‌متر · آمریکایی زنانه ${fa(E - 30)} · انگلیسی ${fa(E - 33)}\n<i>تقریبی؛ جدول خود برند را ببین.</i>` } return '👟 <b>جدول سایز کفش (تقریبی)</b>\n' + [36, 37, 38, 39, 40, 41, 42, 43, 44].map(e => `EU ${fa(e)} ≈ ${faD(e / 1.5 - 1.5)} سانت`).join('\n') + '\n\nبرای یک سایز: /size کفش 38' }],
  ['trip', '🧳', 'چک‌لیست سفر', '/trip', async (c, m) => { const id = 'tp' + m.chat.id + '_' + Date.now().toString(36); const s = { L: TRPD.concat(['آب و خوراکی راه', 'هدفون', 'کپی مدارک در گوشی']).slice(0, 16), d: [] }; await save(c.env, id, s); return { text: '🧳 <b>چک‌لیست سفر</b>\nهر چیزی برداشتی، بزن:', rows: tripRows(id, s) } }],
  ['countdown', '⏳', 'شمارش معکوس', '/countdown 1405/1/1', async (c, m, a) => { let t = dateOf(a); const nowr = Date.UTC(new Date(Date.now() + 3.5 * 3600e3).getUTCFullYear(), new Date(Date.now() + 3.5 * 3600e3).getUTCMonth(), new Date(Date.now() + 3.5 * 3600e3).getUTCDate(), 8, 30); if (!t) { const y = g2j(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, new Date().getUTCDate())[0]; t = Date.UTC(...(([g, mo, d]) => [g, mo - 1, d, 8, 30])(j2g(y + 1, 1, 1))) } const d = Math.round((t - nowr) / 864e5); return d >= 0 ? `⏳ تا ${jal(t)}: <b>${fa(d)}</b> روز (${fa(Math.floor(d / 7))} هفته و ${fa(d % 7)} روز)` : `⏳ ${jal(t)}: ${fa(-d)} روز گذشته` }],
  ['convert', '🔁', 'تبدیل واحد', '/convert 10 km mi', async (c, m, a) => convert(a)],
  ['datecalc', '🗓', 'فاصله‌ی دو تاریخ', '/datecalc 1404/10/1 1405/1/1', async (c, m, a) => { const ds = (en(a).match(/\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}/g) || []).map(dateOf); const add = en(a).match(/([+-]\s*\d+)\s*(روز|day)/); if (ds.length >= 2) { const d = Math.round((ds[1] - ds[0]) / 864e5); return `🗓 فاصله: <b>${fa(Math.abs(d))}</b> روز (${fa(Math.floor(Math.abs(d) / 7))} هفته و ${fa(Math.abs(d) % 7)} روز)` } if (add) { const b = ds[0] || today(), r = b + +add[1].replace(/\s/g, '') * 864e5; return `🗓 ${jal(b)} ${add[1].trim().startsWith('-') ? '−' : '+'} ${fa(Math.abs(+add[1].replace(/\s/g, '')))} روز = <b>${jal(r)}</b> (${new Date(r).toISOString().slice(0, 10)})` } return '🗓 بنویس: /datecalc 1404/10/1 1405/1/1 یا /datecalc +40 روز' }],
  ['qibla', '🧭', 'جهت قبله', '/qibla تهران', async (c, m, a) => { const k = Object.keys(CITY).find(x => a.includes(x)) || 'تهران', [la, lo] = CITY[k], b = bearing(la, lo, 21.4225, 39.8262); return `🧭 قبله از <b>${k}</b>: <b>${fa(Math.round(b))}°</b> از شمال، در جهت عقربه‌ی ساعت (${dirFa(b)})\n<i>با قطب‌نمای گوشی بچرخ تا این زاویه.</i>` }],
  ['chores', '🧺', 'تقسیم کارها', '/chores ظرف، جارو، خرید | علی، سارا', async (c, m, a) => { const [w, p] = a.split('|').map(x => (x || '').split(/[،,\n]/).map(y => y.trim()).filter(Boolean)); if (!w || !w.length || !p || !p.length) return '🧺 بنویس: /chores کار۱، کار۲، کار۳ | نفر۱، نفر۲'; const ws = [...w].sort(() => Math.random() - .5), out = {}; p.forEach(x => out[x] = []); ws.forEach((x, i) => out[p[i % p.length]].push(x)); return '🧺 <b>تقسیم کارها</b>\n' + p.map(x => `• ${esc(x)}: ${out[x].map(esc).join('، ') || '—'}`).join('\n') }],
  ['tasbih', '📿', 'ذکرشمار', '/tasbih', async () => ({ text: '📿 <b>ذکرشمار</b>\nهر بار بزن:', rows: [[B('📿 ۰', 'gt:tsb:0')], [B('↺ صفر', 'gt:tsb:z')]] })],
  ['due', '🤰', 'تاریخ زایمان', '/due 1404/8/1 (اولین روز آخرین قاعدگی)', async (c, m, a) => { const l = dateOf(a); if (!l) return '🤰 بنویس: /due تاریخ اولین روز آخرین قاعدگی — مثلا /due 1404/8/1'; const d = l + 280 * 864e5, w = Math.floor((today() - l) / 864e5); return `🤰 تاریخ تقریبی زایمان: <b>${jal(d)}</b>\nالان: ${w >= 0 && w < 300 ? `هفته‌ی ${fa(Math.floor(w / 7))} و ${fa(w % 7)} روز` : '—'}\n<i>تقریبی؛ تاریخ دقیق را پزشک با سونوگرافی می‌گوید.</i>` }],
]
export const TOOL_CMDS = TOOLS.map(t => t[0]).concat(['toolbox'])

// trip list buttons (state in D1 games, so ticks from several people stay right)
function tripRows(id, s) { const r = []; for (let i = 0; i < s.L.length; i += 2) r.push(s.L.slice(i, i + 2).map((t, j) => B((s.d.includes(i + j) ? '✅ ' : '⬜️ ') + t, `gt:tr:${id}:${i + j}`))); return r }
// units
const U = { km: ['l', 1000], m: ['l', 1], cm: ['l', .01], mm: ['l', .001], mi: ['l', 1609.344], ft: ['l', .3048], in: ['l', .0254], yd: ['l', .9144], کیلومتر: ['l', 1000], متر: ['l', 1], سانت: ['l', .01], مایل: ['l', 1609.344], فوت: ['l', .3048], اینچ: ['l', .0254],
  kg: ['w', 1], g: ['w', .001], lb: ['w', .45359237], oz: ['w', .028349523], کیلو: ['w', 1], گرم: ['w', .001], پوند: ['w', .45359237], مثقال: ['w', .004608], سیر: ['w', .075],
  l: ['v', 1], ml: ['v', .001], gal: ['v', 3.785411784], لیتر: ['v', 1], گالن: ['v', 3.785411784],
  'km/h': ['s', 1 / 3.6], mph: ['s', .44704], 'm/s': ['s', 1],
  mb: ['d', 1e6], gb: ['d', 1e9], tb: ['d', 1e12], kb: ['d', 1e3], مگ: ['d', 1e6], گیگ: ['d', 1e9],
  m2: ['a', 1], hectare: ['a', 1e4], هکتار: ['a', 1e4], متر‌مربع: ['a', 1], acre: ['a', 4046.8564224] }
function convert(a) {
  const t = en(a).toLowerCase(), v = parseFloat(t); const w = t.replace(/^[\d.\s]+/, '').split(/\s+(?:to|به|->)?\s*/).filter(Boolean)
  if (isNaN(v) || w.length < 2) return '🔁 بنویس: /convert 10 km mi — یا /convert 100 c f · /convert 2 gb mb · /convert 5 مثقال گرم'
  const [f, to] = [w[0], w[w.length - 1]]
  const T = { c: x => x, f: x => (x - 32) * 5 / 9, k: x => x - 273.15 }, TI = { c: x => x, f: x => x * 9 / 5 + 32, k: x => x + 273.15 }
  if (T[f] && TI[to]) return `🌡 ${faD(v, 2)}°${f.toUpperCase()} = <b>${faD(TI[to](T[f](v)), 2)}°${to.toUpperCase()}</b>`
  const A = U[f], Z = U[to]; if (!A || !Z || A[0] !== Z[0]) return '🔁 این دو واحد را نمی‌شناسم یا هم‌جنس نیستند (طول، وزن، حجم، سرعت، حجم داده، مساحت، دما).'
  return `🔁 ${faD(v, 4)} ${f} = <b>${faD(v * A[1] / Z[1], 4)}</b> ${to}`
}
// qibla
const CITY = { تهران: [35.69, 51.39], مشهد: [36.3, 59.6], اصفهان: [32.65, 51.67], شیراز: [29.59, 52.58], تبریز: [38.08, 46.29], اهواز: [31.32, 48.67], کرج: [35.84, 50.94], قم: [34.64, 50.88], کرمانشاه: [34.31, 47.07], رشت: [37.28, 49.58], ارومیه: [37.55, 45.07], زاهدان: [29.5, 60.86], کرمان: [30.28, 57.08], همدان: [34.8, 48.52], یزد: [31.9, 54.37], اردبیل: [38.25, 48.29], بندرعباس: [27.18, 56.27], اراک: [34.09, 49.69], زنجان: [36.68, 48.48], سنندج: [35.31, 47], قزوین: [36.27, 50], خرم‌آباد: [33.49, 48.36], گرگان: [36.84, 54.44], ساری: [36.56, 53.06], بوشهر: [28.97, 50.84], بیرجند: [32.87, 59.22], ایلام: [33.64, 46.42], شهرکرد: [32.33, 50.86], یاسوج: [30.67, 51.59], سمنان: [35.58, 53.39], بجنورد: [37.47, 57.33], کیش: [26.53, 53.98] }
function bearing(a1, o1, a2, o2) { const r = Math.PI / 180, y = Math.sin((o2 - o1) * r) * Math.cos(a2 * r), x = Math.cos(a1 * r) * Math.sin(a2 * r) - Math.sin(a1 * r) * Math.cos(a2 * r) * Math.cos((o2 - o1) * r); return (Math.atan2(y, x) / r + 360) % 360 }
const dirFa = b => ['شمال', 'شمال‌شرق', 'شرق', 'جنوب‌شرق', 'جنوب', 'جنوب‌غرب', 'غرب', 'شمال‌غرب'][Math.round(b / 45) % 8]

function menu() {
  const rows = []
  for (let i = 0; i < TOOLS.length; i += 3) rows.push(TOOLS.slice(i, i + 3).map(t => B(t[1] + ' ' + t[2], 'gt:o:' + t[0])))
  return { text: `🧰 <b>جعبه‌ابزار</b> — ${fa(TOOLS.length)} ابزار\nروی هر کدام بزن تا طرز استفاده‌اش را ببینی؛ همه در گروه و پی‌وی کار می‌کنند.\nوام: /loan · تاریخ: /date · قیمت‌ها: بپرس «قیمت دلار»`, rows }
}
export async function toolCmd(ctx, m, cmd, arg) {
  const { env } = ctx
  if (cmd === 'toolbox') { const v = menu(); await say(env, m.chat.id, v.text, v.rows, rp(m)); return true }
  const t = TOOLS.find(x => x[0] === cmd); if (!t) return false
  const r = await t[4](ctx, m, String(arg || ''))
  if (r == null) return true
  if (typeof r === 'string') await say(env, m.chat.id, r, null, rp(m)); else await say(env, m.chat.id, r.text, r.rows, rp(m))
  return true
}
export const TOOL_WORD = /^(جعبه ?ابزار|ابزارها)$/
export async function toolCb(ctx, c) {
  const d = c.data || ''; if (!d.startsWith('gt:')) return false
  const { env } = ctx, p = d.split(':'), msg = c.message, ans = (t, al) => call(env, 'answerCallbackQuery', { callback_query_id: c.id, text: t || '', show_alert: !!al })
  if (p[1] === 'o') { const t = TOOLS.find(x => x[0] === p[2]); if (!t) return ans(), true
    if (['fal', 'coin', 'dice', 'worldclock', 'zodiac', 'trip', 'tasbih', 'sleep', 'countdown'].includes(t[0])) { await ans(); await toolCmd(ctx, { message_id: msg.message_id, chat: msg.chat, from: c.from, is_topic_message: msg.is_topic_message, message_thread_id: msg.message_thread_id }, t[0], ''); return true }
    await ans(`${t[1]} ${t[2]}\nبنویس: ${t[3]}`, true); return true }
  if (p[1] === 'zod') { const z = ZOD[+p[2]]; if (!z) return ans(), true; await ans(); await call(env, 'editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, parse_mode: 'HTML', text: `${z[1]} <b>برج ${esc(z[0])}</b> (${esc(z[3])})\n\n${esc(z[4])}\n\n<i>کلی و سرگرم‌کننده.</i>` }); return true }
  if (p[1] === 'tsb') { const n = p[2] === 'z' ? 0 : +p[2] + 1; await ans(n && n % 33 === 0 ? '✨ ' + fa(n) : ''); await call(env, 'editMessageReplyMarkup', { chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: [[B('📿 ' + fa(n), 'gt:tsb:' + n)], [B('↺ صفر', 'gt:tsb:z')]] } }); return true }
  if (p[1] === 'tr') { const id = p[2], i = +p[3], s = await load(env, id); if (!s) return ans('این فهرست قدیمی شده؛ دوباره /trip بزن.', true), true
    s.d = s.d.includes(i) ? s.d.filter(x => x !== i) : s.d.concat(i); await save(env, id, s); await ans(); await call(env, 'editMessageReplyMarkup', { chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: tripRows(id, s) } }); return true }
  await ans(); return true
}
