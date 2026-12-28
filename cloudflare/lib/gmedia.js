// Movies, series, anime and games (owner, 28 Dec: «به بخش‌های سینمایی، گیم، انیمه و همه چیز دسترسی داشته باشه»): when a
// question is about one of them, the AI gets real facts first — never invented scores, casts or dates.
//   · anime / manga: AniList (free, no key)
//   · movies / series: TMDB when TMDB_KEY is set (the title, year, score, genres, cast, seasons; also «what is new»)
//   · games: RAWG when RAWG_KEY is set (release date, platforms, score, genres)
//   · anything else, and the Persian name of a title: Wikipedia (fa → en)
const KIND = [
  ['anime', /انیمه|انیمیشن ژاپنی|مانگا|anime|manga|ون ?پیس|ناروتو|اتک آن تایتان|دث ?نوت|دیمن ?اسلیر|جوجوتسو|بلیچ|دراگون ?بال/i],
  ['game', /\bگیم\b|بازی (?:کامپیوتری|ویدیویی|ویدئویی|موبایلی|آنلاین|پلی ?استیشن|ایکس ?باکس)|پلی ?استیشن|ps ?[45]|xbox|nintendo|نینتندو|steam|استیم|gta|جی ?تی ?ای|کالاف|call of duty|فیفا|fc ?2\d|ماینکرفت|minecraft|فورتنایت|pubg|پابجی|گیمر/i],
  ['music', /آهنگ|ترانه|خواننده|آلبوم|موزیک|موسیقی|کنسرت|ترک (?:جدید|تازه)|تکخوانی|پادکست|spotify|اسپاتیفای|\bbts\b|بی ?تی ?اس|بلک ?پینک|blackpink|کی ?پاپ|k-?pop|رپر|رپ(?:\s|$)|رپ (?:فارسی|جدید)|هیپ ?هاپ|hip ?hop|\brap\b/i],
  ['movie', /فیلم|سریال|کی ?دراما|k-?drama|دراما (?:کره|ترک)|سریال (?:کره ?ای|ترکی|ترک)|سینما|اکران|کارگردان|بازیگر|imdb|آی ?ام ?دی ?بی|نتفلیکس|netflix|اسکار|فصل (?:\d|[۰-۹]|اول|دوم|سوم|جدید)|قسمت (?:\d|[۰-۹]|آخر|جدید)|marvel|مارول|دی ?سی|انیمیشن/i]
]
const STOP = new Set('آهنگ آهنگی ترانه خواننده آلبوم موزیک موسیقی کره ای کره‌ای ترکی ترک جدید تازه درباره راجع به در مورد اطلاعات معرفی بگو بگید چیه چیست چطوره خوبه ببینم ارزش دیدن نقد خلاصه داستان امتیاز کی کیه ساخته ساخت منتشر میاد اومده میشه جدید بهترین فیلم فیلمی سریال سریالی انیمه انیمیشن بازی گیم فصل قسمت رو را از که یه یک این اون برام بهم لطفا لطفاً وی تو فال v2fall ربات هست است کدوم چند چندم و با'.split(' '))
async function jget(url, init, ms = 6000) { try { const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(ms), headers: { 'User-Agent': 'V2FallBot/1.0 (+https://v2fall.com)', Accept: 'application/json' } }, init || {})); return r.ok ? await r.json() : null } catch (e) { return null } }
const clean = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()

// the title in the question → an English title through Persian Wikipedia (Persian names of films and anime)
export async function titleOf(q) {
  const t = q.replace(/[؟?!.،,«»"']/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w.toLowerCase())).join(' ').trim()
  if (!t || t.length < 2) return { q: '', en: '', wiki: '' }
  if (/^[\x00-\x7f]+$/.test(t)) return { q: t, en: t, wiki: '' }
  const s = await jget('https://fa.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=' + encodeURIComponent(t))
  const h = s && s.query && s.query.search && s.query.search[0]; if (!h) return { q: t, en: '', wiki: '' }
  const p = await jget('https://fa.wikipedia.org/w/api.php?action=query&prop=extracts|langlinks&exintro=1&explaintext=1&lllang=en&format=json&formatversion=2&titles=' + encodeURIComponent(h.title))
  const pg = p && p.query && p.query.pages && p.query.pages[0]
  return { q: t, en: pg && pg.langlinks && pg.langlinks[0] ? pg.langlinks[0].title.replace(/\s*\(.*?\)\s*$/, '') : '', wiki: pg ? h.title + ': ' + clean(pg.extract).slice(0, 700) : '' }
}

async function anime(title) {
  const Q = `query($s:String){Page(perPage:2){media(search:$s){title{romaji english native} format status episodes chapters season seasonYear averageScore genres studios(isMain:true){nodes{name}} nextAiringEpisode{episode timeUntilAiring} description(asHtml:false) type}}}`
  const j = await jget('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: Q, variables: { s: title } }) })
  const L = j && j.data && j.data.Page && j.data.Page.media || []
  return L.map(m => `${m.title.english || m.title.romaji} (${m.title.native || ''}) — ${m.type} ${m.format || ''}, ${m.seasonYear || ''} ${m.season || ''}, status ${m.status}, ${m.episodes ? m.episodes + ' episodes' : m.chapters ? m.chapters + ' chapters' : ''}, AniList score ${m.averageScore || '?'}/100, genres ${(m.genres || []).join(', ')}, studio ${(m.studios && m.studios.nodes || []).map(x => x.name).join(', ')}${m.nextAiringEpisode ? `, next episode ${m.nextAiringEpisode.episode} in ${Math.round(m.nextAiringEpisode.timeUntilAiring / 86400)} days` : ''}. ${clean(m.description).slice(0, 350)}`).join('\n')
}

async function movie(env, title, q) {
  const k = env.TMDB_KEY; if (!k) return ''
  const A = (p, x = '') => `https://api.themoviedb.org/3${p}?${/^ey/.test(k) ? '' : 'api_key=' + k + '&'}language=en-US${x}`, H = /^ey/.test(k) ? { headers: { Authorization: 'Bearer ' + k, Accept: 'application/json' } } : undefined
  if (!title || /جدید|تازه|اکران|ترند|پرطرفدار|محبوب/.test(q) && !title) {
    const t = await jget(A('/trending/all/week'), H); return t && t.results ? 'TRENDING THIS WEEK (TMDB): ' + t.results.slice(0, 10).map(x => `${x.title || x.name} (${(x.release_date || x.first_air_date || '').slice(0, 4)}, ${x.media_type}, ${x.vote_average ? x.vote_average.toFixed(1) : '?'}/10)`).join('; ') : ''
  }
  const s = await jget(A('/search/multi', '&query=' + encodeURIComponent(title)), H)
  const r = s && s.results && s.results.find(x => x.media_type === 'movie' || x.media_type === 'tv'); if (!r) return ''
  const d = await jget(A(`/${r.media_type}/${r.id}`, '&append_to_response=credits'), H) || r
  const cast = d.credits && d.credits.cast ? d.credits.cast.slice(0, 6).map(c => c.name).join(', ') : ''
  const dir = d.credits && d.credits.crew ? d.credits.crew.filter(c => c.job === 'Director').map(c => c.name).join(', ') : (d.created_by || []).map(c => c.name).join(', ')
  return `${d.title || d.name} (${(d.release_date || d.first_air_date || '').slice(0, 10)}) — ${r.media_type === 'tv' ? `series, ${d.number_of_seasons || '?'} seasons, ${d.number_of_episodes || '?'} episodes, status ${d.status || ''}${d.next_episode_to_air ? ', next episode ' + d.next_episode_to_air.air_date : ''}` : `movie, ${d.runtime || '?'} min`}, TMDB score ${d.vote_average ? d.vote_average.toFixed(1) : '?'}/10 (${d.vote_count || 0} votes), genres ${(d.genres || []).map(g => g.name).join(', ')}${dir ? ', by ' + dir : ''}${cast ? ', cast ' + cast : ''}. ${clean(d.overview).slice(0, 400)}`
}

async function game(env, title, q) {
  const k = env.RAWG_KEY; if (!k) return ''
  if (!title || /جدید|تازه|بهترین|پرطرفدار/.test(q) && !title) {
    const now = new Date(), from = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)
    const j = await jget(`https://api.rawg.io/api/games?key=${k}&dates=${from},${now.toISOString().slice(0, 10)}&ordering=-added&page_size=10`)
    return j && j.results ? 'NEW GAMES (RAWG, last 2 months): ' + j.results.map(g => `${g.name} (${g.released}, ${(g.platforms || []).map(p => p.platform.name).slice(0, 4).join('/')}, ${g.metacritic ? 'Metacritic ' + g.metacritic : ''})`).join('; ') : ''
  }
  const j = await jget(`https://api.rawg.io/api/games?key=${k}&search=${encodeURIComponent(title)}&page_size=2`)
  return j && j.results ? j.results.map(g => `${g.name} — released ${g.released || '?'}${g.tba ? ' (TBA)' : ''}, platforms ${(g.platforms || []).map(p => p.platform.name).join(', ')}, genres ${(g.genres || []).map(x => x.name).join(', ')}, ${g.metacritic ? 'Metacritic ' + g.metacritic + ', ' : ''}user rating ${g.rating}/5 (${g.ratings_count} votes)`).join('\n') : ''
}

// songs, singers and albums: iTunes search (free, no key) and Deezer (free, no key; the artist's fans and top tracks).
// Lyrics are never quoted — only facts about the song.
async function music(title, q) {
  if (!title) return ''
  const [it, dz] = await Promise.all([
    jget('https://itunes.apple.com/search?media=music&limit=6&term=' + encodeURIComponent(title)),
    jget('https://api.deezer.com/search/artist?limit=1&q=' + encodeURIComponent(title))])
  const out = []
  const R = it && it.results || []
  if (R.length) out.push('SONGS / ALBUMS: ' + R.slice(0, 6).map(r => `«${r.trackName || r.collectionName}» by ${r.artistName} — album «${r.collectionName || ''}», ${String(r.releaseDate || '').slice(0, 10)}, ${r.primaryGenreName || ''}`).join('; '))
  const a = dz && dz.data && dz.data[0]
  if (a) { const top = await jget(`https://api.deezer.com/artist/${a.id}/top?limit=5`); out.push(`ARTIST ${a.name}: ${a.nb_fan ? a.nb_fan.toLocaleString('en') + ' fans on Deezer, ' : ''}${a.nb_album || '?'} albums${top && top.data ? ', most played: ' + top.data.map(t => '«' + t.title + '»').join(', ') : ''}`) }
  return out.length ? out.join('\n') + '\nNever quote or reconstruct song lyrics (at most a few words of a title); talk about the song, the singer, the album and the release instead.' : ''
}
export async function mediaFor(q, env) {
  q = String(q || '').replace(/\u200c/g, ' ').slice(0, 200)
  const kind = (KIND.find(([, re]) => re.test(q)) || [])[0]; if (!kind) return ''
  const t = await titleOf(q), title = t.en || t.q
  const parts = await Promise.all([
    kind === 'anime' || (kind === 'movie' && /انیمیشن/.test(q)) ? anime(title).catch(() => '') : '',
    kind === 'movie' ? movie(env, t.en || (/^[\x00-\x7f]+$/.test(t.q) ? t.q : ''), q).catch(() => '') : '',
    kind === 'music' ? music(t.en || t.q, q).catch(() => '') : '',
    kind === 'game' ? game(env, t.en || (/^[\x00-\x7f]+$/.test(t.q) ? t.q : ''), q).catch(() => '') : ''
  ])
  const facts = parts.filter(Boolean).join('\n')
  if (!facts && !t.wiki) return ''
  return `MEDIA FACTS (${kind}) — real data fetched just now; answer in Persian from these, give the Persian name too when you know it, never invent scores, dates, casts or episode counts that are not here, and never name these sources:\n${facts}${t.wiki ? '\nWIKIPEDIA (fa): ' + t.wiki : ''}`
}
