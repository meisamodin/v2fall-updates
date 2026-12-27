// Local names a group uses for places (owner, 27 Dec: in the Forka group «بارگاه» is Hamil, «کانی» is Marivan).
// Learned from what people write in the group («به حمیل میگن بارگاه»، «بارگاه یعنی حمیل»، «کانی همون مریوانه»), or set by
// hand: «/alias بارگاه = حمیل» (group admins), «/alias» to list, «/alias del بارگاه». Used for weather and given to the AI.
const K = c => 'galias:' + c
const nrm = t => String(t || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim()
export async function aliasList(env, chat) { try { return JSON.parse(await env.CODES.get(K(chat)) || '{}') } catch (e) { return {} } }
async function save(env, chat, L) { await env.CODES.put(K(chat), JSON.stringify(L)) }
const W = '([\\u0600-\\u06FFa-zA-Z][\\u0600-\\u06FF\\u200ca-zA-Z]{1,18}(?: [\\u0600-\\u06FF\\u200ca-zA-Z]{2,18})?)'
const RX = [
  [new RegExp('(?:^|\\s)به ' + W + ' (?:می ?گ(?:ن|ن[دی]|ویم|یم|ه)|می‌گ(?:ن|ند|ویم|یم|ه)) ' + W + '(?:$|[\\s.!؟?،])'), 1, 2], // به حمیل میگن بارگاه → بارگاه = حمیل
  [new RegExp('(?:^|\\s)' + W + ' (?:یعنی|همون|همان|منظور(?:م)? ?(?:از)?) ' + W + '(?:ه|ست|است)?(?:$|[\\s.!؟?،])'), 2, 1], // بارگاه یعنی حمیل
  [new RegExp('(?:^|\\s)' + W + ' (?:اسم (?:محلی|قدیمی|کردی|قدیم)|اسم دیگه|اسم دیگر)(?:ِ|ی)? ' + W + '(?:ه|ست|است)?(?:$|[\\s.!؟?،])'), 2, 1] // کانی اسم محلی مریوانه
]
const STOP = /^(این|اون|آن|اینجا|اونجا|چی|کی|کجا|من|تو|ما|شما|اونا|همه|هیچی|خودش|چیزی|آره|نه|یعنی)$/
// cheap, on every group message: learn «local name = real place» when someone says it plainly; only real Iranian places count
export async function aliasLearn(env, chat, text, irCity) {
  const t = nrm(text); if (t.length > 160 || !/میگن|می‌گن|میگیم|یعنی|همون|همان|اسم/.test(t)) return null
  for (const [re, ri, ai, strong] of RX.map((r, i) => [...r, i !== 1])) {
    const m = re.exec(t); if (!m) continue
    let real = m[ri].trim(), al = m[ai].trim()
    if (STOP.test(al) || STOP.test(real) || al === real) continue
    const c = irCity && (irCity(real) || irCity(real.replace(/(ه|ست)$/, '')))
    if (!c && !strong) continue // «X یعنی Y» counts only when Y is a place we know; «به Y میگن X» is plain enough by itself
    const name = c ? c.name : real
    const L = await aliasList(env, chat); if (L[al] === name) return null
    L[al] = name; await save(env, chat, L); return [al, name]
  }
  return null
}
export async function aliasCmd(env, chat, arg, irCity) {
  const L = await aliasList(env, chat), a = nrm(arg)
  if (!a) { const e = Object.entries(L); return e.length ? '📍 اسم‌های محلی این گروه:\n' + e.map(([k, v]) => `• ${k} = ${v}`).join('\n') + '\n\nحذف: /alias del اسم' : '📍 هنوز اسم محلی‌ای یاد نگرفته‌ام.\nمثال: /alias بارگاه = حمیل' }
  let m = /^(?:del|حذف)\s+(.+)$/.exec(a); if (m) { delete L[m[1].trim()]; await save(env, chat, L); return `🗑 «${m[1].trim()}» حذف شد.` }
  m = /^(.+?)\s*(?:=|یعنی|:)\s*(.+)$/.exec(a); if (!m) return 'این‌طوری بنویس: /alias بارگاه = حمیل'
  const al = m[1].trim(), c = irCity && irCity(m[2].trim()), real = c ? c.name : m[2].trim()
  L[al] = real; await save(env, chat, L); return `📍 از این به بعد در این گروه «${al}» یعنی ${real}${c ? ' (' + c.prov + ')' : ''}.`
}
// replace a group's local names in a question with the real ones (whole words only)
export async function aliasApply(env, chat, text) {
  if (!chat || +chat > 0) return text
  const L = await aliasList(env, chat), ks = Object.keys(L).sort((a, b) => b.length - a.length); if (!ks.length) return text
  let t = String(text); for (const k of ks) t = t.replace(new RegExp('(^|[\\s«(،:])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\s؟?!.،»):])', 'g'), '$1' + L[k]); return t
}
export async function aliasNote(env, chat) {
  if (!chat || +chat > 0) return ''; const e = Object.entries(await aliasList(env, chat)); if (!e.length) return ''
  return '\nLOCAL NAMES IN THIS GROUP (people here call places by these names; use them when you answer): ' + e.map(([k, v]) => `«${k}» = ${v}`).join('، ')
}
