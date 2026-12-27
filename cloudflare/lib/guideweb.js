// The full guide as one web page, inside the stats site (owner, 27 Dec: «the bot can do so much I can't learn it all»):
// /stats?p=guide — the owner's own handbook first, then everything every user can do, with search.
import { OWNER_PAGES, OWNER_ORDER } from './gguide.js'
import { HELP_SECTIONS, HELP_ORDER } from './helpcenter.js'
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// Telegram HTML (b, i, code, a) is kept; plain text is escaped; bullets become list rows
const cmd = x => x.replace(/(^|[\s(«،:])(\/[a-z_]+(?:@\w+)?)/gi, '$1<code>$2</code>')
const body = (t, html) => cmd(String(html ? t : esc(t))).split('\n').map(l => { const x = l.trim(); if (!x) return '<div class="gap"></div>'; return /^[•▫️·-]\s?/.test(x) ? `<div class="li">${x.replace(/^[•▫️·-]\s?/, '')}</div>` : `<p>${x}</p>` }).join('')
const slug = t => t.replace(/<[^>]+>/g, '')
export function guidePage() {
  const own = OWNER_ORDER.map(k => ['o-' + k, OWNER_PAGES[k][0], body(OWNER_PAGES[k][1], false)])
  const keys = []; for (const r of HELP_ORDER) for (const k of (Array.isArray(r) ? r : [r])) if (HELP_SECTIONS[k] && !keys.includes(k)) keys.push(k)
  for (const k of Object.keys(HELP_SECTIONS)) if (!keys.includes(k) && k !== 'home') keys.push(k)
  const pub = keys.map(k => ['u-' + k, HELP_SECTIONS[k][0], body(HELP_SECTIONS[k][1], true)])
  const sec = (L, cls) => L.map(([id, t, b]) => `<section id="${id}" class="${cls}"><h2>${esc(slug(t))}</h2>${b}</section>`).join('')
  const chips = L => L.map(([id, t]) => `<a href="#${id}">${esc(slug(t))}</a>`).join('')
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>راهنمای کامل ربات V2Fall</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vazirmatn@33.0.3/Vazirmatn-font-face.css">
<style>
:root{--bg:#0c1220;--card:#131b2c;--line:#22304a;--txt:#e6edf7;--dim:#93a3bb;--acc:#5eb3ff;--own:#f5b041}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:120px}
body{margin:0;background:var(--bg);color:var(--txt);font:16px/1.9 Vazirmatn,system-ui,sans-serif}
header{position:sticky;top:0;z-index:5;background:rgba(12,18,32,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--line);padding:12px 16px}
.top{max-width:860px;margin:0 auto;display:flex;gap:12px;align-items:center}
.top h1{font-size:18px;margin:0;flex:none}.top a.back{color:var(--dim);text-decoration:none;font-size:14px;flex:none}
#q{flex:1;min-width:0;border:1px solid var(--line);background:#0f1729;color:var(--txt);border-radius:12px;padding:9px 14px;font:inherit;font-size:15px}
main{max-width:860px;margin:0 auto;padding:16px}
.lead{color:var(--dim);margin:6px 0 18px}
h3.grp{font-size:15px;color:var(--dim);margin:26px 0 10px;font-weight:600}
nav.toc{display:flex;flex-wrap:wrap;gap:8px}
nav.toc a{color:var(--txt);text-decoration:none;font-size:13.5px;border:1px solid var(--line);background:var(--card);border-radius:999px;padding:5px 12px}
nav.toc.own a{border-color:rgba(245,176,65,.45)}
section{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px 18px;margin:14px 0}
section.own{border-color:rgba(245,176,65,.35)}
section h2{font-size:18px;margin:0 0 8px}
section.own h2::after{content:'فقط شما';font-size:11.5px;font-weight:600;color:#1a1200;background:var(--own);border-radius:999px;padding:1px 9px;margin-inline-start:10px;vertical-align:middle}
section p{margin:4px 0}.gap{height:6px}
.li{position:relative;padding-inline-start:16px;margin:3px 0}.li::before{content:'';position:absolute;inset-inline-start:2px;top:.85em;width:6px;height:6px;border-radius:50%;background:var(--acc)}
code{font-family:ui-monospace,Menlo,monospace;font-size:.88em;background:#0b2238;color:#9fd2ff;border-radius:6px;padding:1px 6px;direction:ltr;unicode-bidi:isolate}
mark{background:rgba(94,179,255,.3);color:inherit;border-radius:3px}
.none{display:none;color:var(--dim);text-align:center;padding:30px}
@media(max-width:560px){.top h1{display:none}}
</style></head><body>
<header><div class="top"><a class="back" href="/stats">→ آمار</a><h1>راهنمای کامل ربات</h1><input id="q" type="search" placeholder="جستجو: مثلاً فوتبال، ساکت، کویز، /hush"></div></header>
<main>
<p class="lead">هر کاری که ربات بلد است، در یک صفحه. بخش‌های طلایی فقط مخصوص خود شماست؛ بقیه را همه‌ی کاربران دارند. بالای صفحه می‌توانید جستجو کنید.</p>
<h3 class="grp">مخصوص شما</h3><nav class="toc own">${chips(own)}</nav>
<h3 class="grp">برای همه</h3><nav class="toc">${chips(pub)}</nav>
${sec(own, 'own')}${sec(pub, '')}
<div class="none" id="none">چیزی پیدا نشد.</div>
</main>
<script>
const q=document.getElementById('q'),S=[...document.querySelectorAll('section')],O=new Map(S.map(s=>[s,s.innerHTML]));
q.oninput=()=>{const v=q.value.trim().toLowerCase();let n=0;S.forEach(s=>{s.innerHTML=O.get(s);if(!v){s.style.display='';n++;return}
 const rows=[...s.querySelectorAll('.li,p')],hit=s.querySelector('h2').textContent.toLowerCase().includes(v);let any=hit;
 rows.forEach(r=>{const m=r.textContent.toLowerCase().includes(v);r.style.display=m||hit?'':'none';if(m)any=true});s.style.display=any?'':'none';if(any)n++});
 document.getElementById('none').style.display=n?'none':'block';document.querySelectorAll('nav.toc,h3.grp').forEach(t=>t.style.display=v?'none':'')};
</script></body></html>`
}
