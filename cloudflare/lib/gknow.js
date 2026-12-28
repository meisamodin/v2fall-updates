// Real sources for the bot's answers in more fields (owner, 28 Dec: «همه رو به منابع مهم وصل کن»). A question in one of
// these fields gets fresh facts before the AI writes; the AI is told to answer from them and to say so when they are thin.
//   · law (Iran): search limited to the official law databases and well-known legal sites
//   · medicines: the official US drug label (openFDA) — what it is for, warnings, interactions; never a personal dose
//   · study / concepts: Wikipedia, Persian and English, for the topic of the question
//   · other sports (volleyball, wrestling, basketball, tennis, F1, UFC…): the latest news headlines about it
import { titleOf } from './gmedia.js'
const UA = { 'User-Agent': 'V2FallBot/1.0 (+https://v2fall.com)' }
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
async function text(url, ms = 7000) { try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) }); return r.ok ? await r.text() : '' } catch (e) { return '' } }
async function json(url, ms = 7000) { try { const r = await fetch(url, { headers: { ...UA, Accept: 'application/json' }, signal: AbortSignal.timeout(ms) }); return r.ok ? await r.json() : null } catch (e) { return null } }
async function ddg(q, n = 6) {
  const h = await text('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q)), out = []
  const re = /class="result__a"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g; let m
  while ((m = re.exec(h)) && out.length < n) out.push(`${strip(m[1])}: ${strip(m[2])}`)
  return out
}
async function news(q, n = 6) {
  const x = await text(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=fa&gl=IR&ceid=IR:fa`), out = []
  const re = /<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<pubDate>([\s\S]*?)<\/pubDate>/g; let m
  while ((m = re.exec(x)) && out.length < n) out.push(`[${m[2].slice(5, 16)}] ${strip(m[1].replace(/<!\[CDATA\[|\]\]>/g, ''))}`)
  return out
}
async function wikiSum(lang, title) {
  const s = await json(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=${encodeURIComponent(title)}`)
  const h = s && s.query && s.query.search && s.query.search[0]; if (!h) return ''
  const e = await json(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exchars=1200&format=json&formatversion=2&titles=${encodeURIComponent(h.title)}`)
  const p = e && e.query && e.query.pages && e.query.pages[0]; return p && p.extract ? `${h.title}: ${strip(p.extract)}` : ''
}

const LAW = /قانون|قانونی|ماده ?\d|ماده ی|حقوقی|حقوق (?:کار|شهروندی|مدنی)|دادگاه|دادسرا|مهریه|نفقه|طلاق|حضانت|ارث|وراثت|وصیت|اجاره ?نامه|قولنامه|سند|چک برگشتی|کیفری|مجازات|جرم|شکایت|وکیل|دیه|قرارداد|بیمه ی? (?:بیکاری|تامین)|سربازی|معافیت|مالیات/
const SUBST = /مواد(?! ?(?:اولیه|غذایی|شیمیایی|درسی|قانون))|مخدر|کوکائین|(?<![\u0600-\u06FF])کوک(?![\u0600-\u06FF])|کراک|شیشه|تریاک|هروئین|هرویین|حشیش|ماری ?جوانا|(?<![\u0600-\u06FF])گل(?![\u0600-\u06FF])(?= ?(?:کشیدن|بکشم|میکشی|می کشی|زدن))|اکستازی|(?<![\u0600-\u06FF])اکس(?![\u0600-\u06FF])|ال ?اس ?دی|قارچ جادویی|ترامادول|متادون|بوپرنورفین|کتامین|مت ?آمفتامین|آمفتامین|مشروب|الکل|عرق سگی|ترک اعتیاد|اعتیاد|اوردوز|اوور ?دوز|نشئه|خمار|ویپ|سیگار|قلیان/
const DRUG = /دارو|قرص|کپسول|شربت|آمپول|عوارض|تداخل|استامینوفن|ایبوپروفن|آموکسی|سرماخوردگی چی بخورم|آنتی ?بیوتیک|مسکن/
const STUDY = /درس|دانشگاه|کنکور|امتحان|تعریف|فرمول|قضیه|مفهوم|یعنی چی|یعنی چه|چیست\?|توضیح بده|اثبات|مسئله|معادله|انتگرال|مشتق|فیزیک|شیمی|زیست|اقتصاد|حسابداری|برنامه ?نویسی|الگوریتم|تاریخ ?(?:ایران|جهان)|فلسفه|روانشناسی/
const SPORT = /والیبال|کشتی|بسکتبال|تنیس|فرمول ?(?:یک|1)|\bf1\b|ufc|بوکس|هندبال|شطرنج|المپیک|تکواندو|کاراته|وزنه ?برداری|فوتسال|nba|nfl|موتو ?جی ?پی|دوچرخه ?سواری|شنا/i

export async function knowFor(q, env) {
  q = String(q || '').replace(/\u200c/g, ' ').replace(/وی ?تو ?فال|v2fall|@v2fallbot/gi, '').trim().slice(0, 200)
  if (q.length < 6) return ''
  const out = []
  if (LAW.test(q)) {
    const r = await ddg(q + ' (site:qavanin.ir OR site:rc.majlis.ir OR site:dotic.ir OR site:ekhtebar.com OR site:dadgostari.ir OR site:vekalatonline.ir)', 6)
    if (r.length) out.push('LAW SOURCES (Iranian official law databases and legal sites, searched just now):\n' + r.join('\n') + '\nAnswer from these; quote an article number only if it appears here; say the law may have changed and that for a real case they should ask a lawyer (one short line, not a lecture).')
  }
  if (DRUG.test(q)) {
    const t = await titleOf(q), en = (t.en || '').toLowerCase()
    if (en && /^[a-z][a-z \-]{2,40}$/.test(en)) {
      const j = await json(`https://api.fda.gov/drug/label.json?search=openfda.generic_name:%22${encodeURIComponent(en)}%22&limit=1`)
      const L = j && j.results && j.results[0]
      if (L) out.push(`DRUG LABEL (official, ${en}): uses: ${strip((L.indications_and_usage || []).join(' ')).slice(0, 500)} · warnings: ${strip((L.warnings || L.boxed_warning || []).join(' ')).slice(0, 600)} · interactions: ${strip((L.drug_interactions || []).join(' ')).slice(0, 400)}\nExplain in simple Persian; never give a personal dose or tell someone to start or stop a medicine — for that, a doctor or pharmacist.`)
    }
  }
  if (SUBST.test(q)) { // owner, 29 Dec: «در مورد مواد هم ازش پرسیدن کامل جواب بده» — full, honest facts; never how-to
    const t = await titleOf(q), [fa, en] = await Promise.all([t.q ? wikiSum('fa', t.q) : '', t.en ? wikiSum('en', t.en) : ''])
    out.push((fa || en ? 'ENCYCLOPEDIA (Wikipedia):\n' + [fa && 'fa — ' + fa, en && 'en — ' + en].filter(Boolean).join('\n') + '\n' : '') + `SUBSTANCES (drugs, alcohol, smoking, addiction): this is a real question — answer it seriously and completely, like a well-informed friend, not with a joke and not by pretending it was about a soft drink. If a word can be street slang or an everyday thing (کوک = cocaine or Coca-Cola, شیشه = meth or glass, گل = weed or flower) and anything suggests drugs, answer the drug meaning; if really unclear, cover both in one line each. Give the facts plainly: what it is, how it acts on the body and brain, short- and long-term effects, how addictive it is, the real dangers (heart, psychosis, dependence, impure street supply), dangerous mixes (e.g. with alcohol or other drugs), signs of overdose and what to do (call 115 at once, keep the person on their side, never leave them alone), and one short line on Iranian law (possession and use are crimes with heavy penalties). For «which is better/stronger» questions, compare the HARMS honestly and say neither is safe; never recommend one. Never give doses, how to take, prepare, cook, grow, buy or hide anything, or how to pass a drug test. If someone wants to quit or a friend is in trouble, be warm and practical: quitting is possible, the first step is a doctor or an addiction treatment centre (مراکز ترک اعتیاد / کلینیک‌های درمان سوءمصرف مواد), and some drugs (alcohol, benzodiazepines, opioids) are dangerous to stop alone without a doctor. No moralising, no lecture — facts.`)
  }
  if (STUDY.test(q) && !LAW.test(q) && !SUBST.test(q)) {
    const t = await titleOf(q), [fa, en] = await Promise.all([t.q ? wikiSum('fa', t.q) : '', t.en ? wikiSum('en', t.en) : ''])
    if (fa || en) out.push('ENCYCLOPEDIA (Wikipedia):\n' + [fa && 'fa — ' + fa, en && 'en — ' + en].filter(Boolean).join('\n') + '\nTeach it clearly step by step, with a small example; for a problem, show the working and check the result.')
  }
  if (SPORT.test(q)) {
    const r = await news(q.replace(/[؟?!]/g, ' ') + ' نتیجه', 6)
    if (r.length) out.push('SPORTS NEWS (latest headlines, with dates):\n' + r.join('\n') + '\nUse only these for results and dates; if the answer is not here, say you do not have the latest result.')
  }
  return out.length ? out.join('\n\n') + '\nNever name these sources or sites in your answer.' : ''
}
