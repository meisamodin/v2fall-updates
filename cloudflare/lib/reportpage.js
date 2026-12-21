// the site's daily filtering report pages: server-rendered (search engines read them as they are), right-to-left,
// the site's colours, no scripts. The text is the one posted to the channel at 21:00 Tehran time.
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
export const faDate = iso => { try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z')) } catch (e) { return iso } }
export function page({ title, desc, body, canon }) {
  return new Response(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(canon)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="article"><meta property="og:url" content="${esc(canon)}">
<link rel="icon" href="/favicon.ico"><link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;800&display=swap" rel="stylesheet">
<style>:root{--bg:#0b0a09;--card:#171412;--line:#2a2622;--tx:#f1ece4;--mu:#b9ad9f;--ac:#e8913c}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font-family:Vazirmatn,Tahoma,sans-serif;line-height:1.9}
main{max-width:760px;margin:0 auto;padding:28px 16px 60px}a{color:var(--ac)}h1{font-size:28px;line-height:1.4;margin:8px 0 6px;font-weight:800}
.sub{color:var(--mu);margin:0 0 22px}.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px 20px;margin:14px 0;white-space:pre-line;font-size:17px}
.nav{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}.nav a{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 14px;text-decoration:none}
ul.days{list-style:none;padding:0;columns:2}ul.days li{margin:4px 0}.top{display:flex;justify-content:space-between;align-items:center}.brand{font-weight:800;text-decoration:none;color:var(--tx)}
@media (prefers-color-scheme: light){:root{--bg:#faf7f2;--card:#fff;--line:#e6ded3;--tx:#1d1a17;--mu:#6b6157;--ac:#b8621b}}</style></head>
<body><main><div class="top"><a class="brand" href="/">V2Fall</a><a href="/radar">📡 رادار زنده</a></div>${body}
<div class="nav"><a href="/report">همه‌ی گزارش‌ها</a><a href="/radar">رادار زنده‌ی فیلترینگ</a><a href="/">⬇️ دانلود رایگان V2Fall</a></div>
<p class="sub">گزارش از آمار ناشناس کاربران V2Fall ساخته می‌شود: فقط نوع اتصال و اپراتور، بدون IP یا آدرس سرور.</p></main></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=1800' } })
}
