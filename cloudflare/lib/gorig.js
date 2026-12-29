// 29 Dec (owner, «اره بزن»): the channel's own picture posts, so Telegram's News «For you» has original content to
// recommend (it prefers original posts over rewritten news). In the feed's channel (feed:cfg «to»), each one at most once:
//   ⚽ 10:30 Tehran — today's games of the big leagues as one picture (when there are three or more)
//   🔮 1–2 hours before a big club's game — the statistical prediction card (gpredict.js), at most 3 a day
//   🏁 after a big club's game — the final-whistle card (gcards.js endSvg), at most 4 a day
//   📊 23:30 Tehran — the table of each big league that played today
// The owner turns it off or on in the mini app's owner section (feed:cfg «orig», on unless set to false).
import { FS, cfgGet } from './feed.js'
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const L = ['irn.1', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'uefa.champions', 'uefa.europa', 'afc.champions']
const TAG = { 'irn.1': '#لیگ_برتر', 'eng.1': '#لیگ_برتر_انگلیس', 'esp.1': '#لالیگا', 'ita.1': '#سری_آ', 'ger.1': '#بوندسلیگا', 'fra.1': '#لوشامپیونه', 'uefa.champions': '#لیگ_قهرمانان_اروپا', 'uefa.europa': '#لیگ_اروپا', 'afc.champions': '#لیگ_نخبگان_آسیا' }

export async function origCron(env) {
  const c = await cfgGet(env); if (!c.on || !c.to || c.orig === false) return
  const fs = FS(env), t = new Date(Date.now() + 3.5 * 36e5), day = t.toISOString().slice(0, 10), hm = t.getUTCHours() * 60 + t.getUTCMinutes()
  const sign = c.sign ? '\n\n' + esc(c.sign) : ''
  const once = async k => { const key = 'orig:' + day + ':' + k; if (await fs.get(key)) return false; await fs.put(key, '1', { expirationTtl: 3 * 86400 }); return true }
  const count = async k => +(await fs.get('orig:' + day + ':n:' + k) || 0)
  const bump = async k => fs.put('orig:' + day + ':n:' + k, String((await count(k)) + 1), { expirationTtl: 3 * 86400 })
  const F = await import('./gfoot.js'), { sendTablePhoto, tableSvg } = await import('./gtable.js')
  const big = m => F.TEAMS.some(x => F.same(m.h, x[1]) || F.same(m.a, x[1]))
  const now = new Date(), all = [...(await Promise.all(L.filter(l => l !== 'irn.1').map(l => F.board(l, now).then(r => r.map(m => ({ ...m, lg: m.lg || l }))).catch(() => [])))).flat(), ...await F.iranToday(env).catch(() => [])]

  // ⚽ today's games, one picture — 29 Dec (owner: «کل لیگ‌ها»): every league and cup the bot knows, the big ones first,
  // at most 8 competitions and 6 games each so the picture stays readable
  if (hm >= 630 && hm < 720 && !(await fs.get('orig:' + day + ':games'))) {
    const CUPS = { 'eng.fa': 'جام حذفی انگلیس', 'eng.league_cup': 'جام اتحادیه انگلیس', 'esp.copa_del_rey': 'کوپا دل‌ری', 'ita.coppa_italia': 'جام حذفی ایتالیا', 'ger.dfb_pokal': 'جام حذفی آلمان', 'fra.coupe_de_france': 'جام حذفی فرانسه', 'afc.asian.cup': 'جام ملت‌های آسیا', 'fifa.world': 'جام جهانی', 'fifa.friendly': 'بازی دوستانه ملی' }
    const LX = [...L, ...Object.keys(CUPS), ...F.LEAGUES.map(x => x[0]).filter(l => !L.includes(l))]
    const allX = [...all, ...(await Promise.all(LX.filter(l => !L.includes(l)).map(l => F.board(l, now).then(r => r.map(m => ({ ...m, lg: m.lg || l }))).catch(() => [])))).flat()]
    if (allX.filter(m => m.state === 'pre').length >= 3 && await once('games')) {
    const { gamesSvg, crestData } = await import('./gcards.js'), CR = await crestData(allX.flatMap(m => [m.hl, m.al])).catch(() => ({}))
    const groups = LX.map(l => ({ name: F.LN[l] || CUPS[l] || l, games: allX.filter(m => m.lg === l).map(m => ({ h: F.nm(m.h), a: F.nm(m.a), hl: CR[m.hl] || '', al: CR[m.al] || '', hs: m.hs, as: m.as, state: m.state === 'pre' ? 'pre' : m.state === 'in' ? 'in' : 'post', at: F.when(m.t).replace(/^.*?(\d{1,2}:\d{2}|[۰-۹]{1,2}:[۰-۹]{2}).*$/, '$1'), clock: m.clock })).slice(0, 6) })).filter(g => g.games.length).slice(0, 8)
    const tags = [...new Set(groups.map(g => TAG[LX.find(l => (F.LN[l] || CUPS[l] || l) === g.name)]).filter(Boolean))].slice(0, 4).join(' ')
    await sendTablePhoto(env, c.to, `⚽ <b>بازی‌های امروز</b> (ساعت‌ها به وقت تهران)\n\n${tags} #فوتبال${sign}`, gamesSvg('بازی‌های امروز', new Date().toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long' }), groups)).catch(() => false)
    }
  }
  // 🔮 predictions, 60–120 minutes before kick-off — 29 Dec (owner: «کل بازی‌ها رو بفرسته، شاید ۲۰ تا»): every game of the
  // leagues the channel follows (were only the big clubs', 3 a day), the big ones first, at most 3 a minute and 30 a day
  let predN = 0
  for (const m of all.filter(m => m.state === 'pre' && Date.parse(m.t) - Date.now() < 120 * 6e4 && Date.parse(m.t) - Date.now() > 60 * 6e4).sort((a, b) => big(b) - big(a))) {
    if (predN >= 3 || (await count('pred')) >= 30) break
    if (!(await once('pred:' + m.id))) continue
    try {
      const { build, predAnswer } = await import('./gpredict.js'), P = await build(m.h, m.a, m.lg, m)
      if (P && P.m) { await predAnswer(env, c.to, 0, ['pred', m.h, m.a], null, P, `\n\n${TAG[m.lg] || ''} #پیش_بینی #فوتبال${sign}`); await bump('pred'); predN++ }
    } catch (e) {}
  }

  // 🏁 the final whistle of the big clubs' games
  for (const m of all.filter(m => m.done && big(m) && Date.now() - Date.parse(m.t) < 4 * 36e5)) {
    if ((await count('end')) >= 4) break
    if (!(await once('end:' + m.id))) continue
    try {
      const { endSvg } = await import('./gcards.js'), ev = m.evs || []
      const svg = endSvg({ lg: F.LN[m.lg] || '', h: F.nm(m.h), a: F.nm(m.a), hs: m.hs, as: m.as, goals: ev.filter(e => e.goal && e.by).map(e => ({ side: e.home ? 'h' : 'a', by: e.by + (e.pen ? ' (پ)' : e.own ? ' (گل به خودی)' : ''), min: e.min })), reds: ev.filter(e => e.red && e.by).map(e => ({ side: e.home ? 'h' : 'a', by: e.by, min: e.min })) })
      if (await sendTablePhoto(env, c.to, `🏁 <b>${esc(F.nm(m.h))} ${fa(m.hs ?? 0)}\u200f - \u200f${fa(m.as ?? 0)} ${esc(F.nm(m.a))}</b>\n\n${TAG[m.lg] || ''} #نتیجه${sign}`, svg).catch(() => false)) await bump('end')
    } catch (e) {}
  }

  // 📡 the radar's week, Friday evening (owner, 29 Dec): each model's score at Iran's airports over 7 days, the blend first
  if (t.getUTCDay() === 5 && hm >= 1200 && hm < 1230 && await once('radarweek')) try {
    const S = await fetch('https://raw.githubusercontent.com/meisamodin/arvan-weather/v2fall-verify/summary.json?t=' + Date.now(), { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.json() : null)
    const NM = { mix: 'V2Fall (ترکیب)', ifs: 'ECMWF', aifs: 'ECMWF AI', gfs: 'GFS', gem: 'GEM کانادا', icon: 'ICON آلمان' }
    const rows = S && S.models ? Object.keys(NM).filter(k => S.models[k] && S.models[k].csi != null).map(k => ({ name: NM[k], ...S.models[k] })) : []
    if (rows.length >= 2 && rows[0].wet_obs >= 5) {
      const { scoreSvg } = await import('./gcards.js'), best = rows.slice().sort((a, b) => b.csi - a.csi)[0]
      await sendTablePhoto(env, c.to, `📡 <b>کارنامه‌ی هفتگی رادار V2Fall</b>\n${fa(S.days || 7)} روز گذشته، ${fa(rows[0].wet_obs)} بارش در ${fa(rows[0].n)} گزارش فرودگاهی\nبهترین این هفته: <b>${esc(best.name)}</b> (${fa(Math.round(best.csi * 100))}٪)\n\n📲 رادار زنده در اپ اروان ودر\n\n#هواشناسی #رادار${sign}`, scoreSvg(rows, 'هفت روز گذشته · ' + fa(rows[0].n) + ' گزارش'))
    }
  } catch (e) {}
  // 📊 the tables of the leagues that played today
  if (hm >= 1410 && hm < 1440) for (const lg of ['irn.1', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1']) {
    if (!all.some(m => m.lg === lg && m.done)) continue
    if (!(await once('table:' + lg))) continue
    try {
      const teams = all.filter(m => m.lg === lg && m.done).flatMap(m => [m.h, m.a])
      const rows = await F.tableRows(lg, teams).catch(() => null)
      if (rows && rows.length) await sendTablePhoto(env, c.to, `📊 <b>جدول ${esc(F.LN[lg] || '')}</b> بعد از بازی‌های امروز\n\n${TAG[lg] || ''} #جدول${sign}`, tableSvg('جدول ' + (F.LN[lg] || ''), 'بعد از بازی‌های امروز', rows.slice(0, 24))).catch(() => false)
    } catch (e) {}
  }
}

// 29 Dec (owner: «وسط دو نیمه یا پایان بازی هم پست اختصاصی بزنه نتیجه و آمار بگه و بزنه چنل»): the big clubs' half-time
// and final whistle go to the channel as a picture (score, scorers, red cards) with the numbers under it — once each
// (the same «end:» key as the evening's end cards, so a game is never posted twice). Called by the live scores (gfoot.js).
export async function origLive(env, m, kind, statsText, F) {
  const c = await cfgGet(env); if (!c.on || !c.to || c.orig === false) return false
  if (!F.TEAMS.some(x => F.same(m.h, x[1]) || F.same(m.a, x[1]))) return false
  const fs = FS(env), day = new Date(Date.now() + 3.5 * 36e5).toISOString().slice(0, 10), key = 'orig:' + day + ':' + kind + ':' + m.id
  if (await fs.get(key)) return false
  await fs.put(key, '1', { expirationTtl: 3 * 86400 })
  const ev = m.evs || [], sign = c.sign ? '\n\n' + esc(c.sign) : ''
  const { endSvg } = await import('./gcards.js'), { sendTablePhoto } = await import('./gtable.js')
  const svg = endSvg({ title: kind === 'half' ? 'پایان نیمه‌ی اول' : 'پایان بازی', lg: F.LN[m.lg] || '', h: F.nm(m.h), a: F.nm(m.a), hs: m.hs, as: m.as, goals: ev.filter(e => e.goal && e.by).map(e => ({ side: e.home ? 'h' : 'a', by: e.by + (e.pen ? ' (پ)' : e.own ? ' (گل به خودی)' : ''), min: e.min })), reds: ev.filter(e => e.red && e.by).map(e => ({ side: e.home ? 'h' : 'a', by: e.by, min: e.min })) })
  const gl = ev.filter(e => e.goal && e.by).map(e => `⚽ ${fa(String(e.min || '').replace(/'/g, ''))}' ${esc(e.by)}${e.pen ? ' (پنالتی)' : e.own ? ' (به خودی)' : ''}${e.as ? ' — پاس: ' + esc(e.as) : ''}`).join('\n')
  const cards = ev.filter(e => (e.yellow || e.red) && e.by).map(e => `${e.red ? '🟥' : '🟨'} ${fa(String(e.min || '').replace(/'/g, ''))}' ${esc(e.by)}`).join('\n')
  const cap = `${kind === 'half' ? '⏸ <b>پایان نیمه‌ی اول</b>' : '🏁 <b>پایان بازی</b>'}\n${esc(F.nm(m.h))} <b>${fa(m.hs ?? 0)}\u200f - \u200f${fa(m.as ?? 0)}</b> ${esc(F.nm(m.a))}${F.LN[m.lg] ? '\n🏆 ' + F.LN[m.lg] : ''}${gl ? '\n\n' + gl : ''}${cards ? '\n' + cards : ''}${statsText || ''}\n\n${TAG[m.lg] || ''} ${kind === 'half' ? '#نیمه_اول' : '#نتیجه'} #فوتبال${sign}`
  return await sendTablePhoto(env, c.to, cap.slice(0, 1024), svg).catch(() => false)
}

// the line-ups of a big club's game, once, as a picture of the pitch (gcards.js lineupSvg); the prediction text under it
export async function origLineup(env, m, T, predText, F) {
  const c = await cfgGet(env); if (!c.on || !c.to || c.orig === false) return false
  if (!F.TEAMS.some(x => F.same(m.h, x[1]) || F.same(m.a, x[1]))) return false
  const fs = FS(env), day = new Date(Date.now() + 3.5 * 36e5).toISOString().slice(0, 10), key = 'orig:' + day + ':lu:' + m.id
  if (await fs.get(key)) return false
  await fs.put(key, '1', { expirationTtl: 3 * 86400 })
  const { lineupSvg } = await import('./gcards.js'), { sendTablePhoto } = await import('./gtable.js'), sign = c.sign ? '\n\n' + esc(c.sign) : ''
  const svg = lineupSvg(T.map(t => Object.assign({}, t, { team: F.nm(t.team) })), { lgN: F.LN[m.lg] || '', when: F.when(m.t) })
  const cap = `📋 <b>ترکیب ${esc(F.nm(m.h))} و ${esc(F.nm(m.a))}</b>\n🕒 ${esc(F.when(m.t))}${predText || ''}\n\n${TAG[m.lg] || ''} #ترکیب #فوتبال${sign}`
  return await sendTablePhoto(env, c.to, cap.slice(0, 1024), svg).catch(() => false)
}
