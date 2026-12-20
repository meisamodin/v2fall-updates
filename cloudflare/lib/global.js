// Global outages to the channel: when a big service itself is down (not the filtering, not the VPN), so users stop
// changing servers for nothing. Read from the services' own official status pages (the source Downdetector-style
// sites follow too; Downdetector has no open API and its terms forbid scraping). A new incident → one post; resolved
// → a short follow-up. Checked at most every 10 minutes, riding on the radar's incoming reports.
const SP = [ // Atlassian Statuspage JSON: [name in Persian, English, base, only major/critical]
  ['گیت‌هاب', 'GitHub', 'https://www.githubstatus.com', false],
  ['دیسکورد', 'Discord', 'https://discordstatus.com', false],
  ['ChatGPT', 'OpenAI', 'https://status.openai.com', false],
  ['Claude', 'Anthropic', 'https://status.anthropic.com', false],
  ['کلادفلر', 'Cloudflare', 'https://www.cloudflarestatus.com', true],
  ['ردیت', 'Reddit', 'https://www.redditstatus.com', false],
  ['زوم', 'Zoom', 'https://status.zoom.us', false],
  ['توییچ', 'Twitch', 'https://status.twitch.tv', false],
  ['اپیک گیمز', 'Epic Games', 'https://status.epicgames.com', true],
  ['دراپ‌باکس', 'Dropbox', 'https://status.dropbox.com', false],
  ['نوشن', 'Notion', 'https://status.notion.so', false],
  ['کانوا', 'Canva', 'https://www.canvastatus.com', false],
];
const IMPACT = { minor: 'جزئی', major: 'گسترده', critical: 'شدید' };
const FA = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const tag = s => '#' + String(s).replace(/[\s‌.]+/g, '_');
async function getJ(u) {
  const r = await fetch(u, { headers: { 'User-Agent': 'V2Fall-radar/1 (+https://v2fall.com/radar)', Accept: 'application/json' }, cf: { cacheTtl: 120 } });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
// every unresolved incident now: [{key, fa, en, name, impact, comps, url}]
export async function globalIncidents() {
  const out = [];
  await Promise.all(SP.map(async ([fa, en, base, bigOnly]) => {
    try {
      const j = await getJ(base + '/api/v2/incidents/unresolved.json');
      for (const i of j.incidents || []) {
        const imp = String(i.impact || 'none');
        if (!(imp in IMPACT) || (bigOnly && imp === 'minor')) continue;
        out.push({ key: en + ':' + i.id, fa, en, name: String(i.name || '').slice(0, 160), impact: imp, comps: (i.components || []).map(c => c.name).slice(0, 4), url: i.shortlink || base, at: Date.parse(i.created_at) || Date.now() });
      }
    } catch (e) {}
  }));
  // Google Workspace (Gmail, Drive, Meet…): its own dashboard feed
  try {
    const j = await getJ('https://www.google.com/appsstatus/dashboard/incidents.json');
    for (const i of (Array.isArray(j) ? j : []).filter(x => !x.end).slice(0, 5)) {
      const prods = (i.affected_products || []).map(p => p.title).slice(0, 4);
      out.push({ key: 'Google:' + i.id, fa: 'گوگل', en: 'Google Workspace', name: String((i.external_desc || '').split('\n')[0] || prods.join(', ')).slice(0, 160), impact: i.severity === 'high' ? 'major' : 'minor', comps: prods, url: 'https://www.google.com/appsstatus/dashboard/', at: Date.parse(i.begin) || Date.now() });
    }
  } catch (e) {}
  return out;
}
export async function globalCheck(env, sign) {
  const kv = env.CODES; if (!kv || !env.TELEGRAM_BOT_TOKEN) return 0;
  if (await kv.get('gl:chk')) return 0;
  await kv.put('gl:chk', '1', { expirationTtl: 600 });
  const chat = env.RADAR_CHANNEL || '@v2fall';
  const post = t => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: t + (sign ? '\n\n' + sign : ''), link_preview_options: { is_disabled: true } }) }).catch(() => {});
  const now = await globalIncidents(), open = JSON.parse((await kv.get('gl:open')) || '{}'), seen = new Set(now.map(x => x.key));
  let n = 0;
  for (const i of now) {
    if (open[i.key] || await kv.get('gl:done:' + i.key)) continue;
    if (Date.now() - i.at > 6 * 3600e3) { open[i.key] = { fa: i.fa, t: i.at, quiet: 1 }; continue; } // already old when first seen: no news
    open[i.key] = { fa: i.fa, en: i.en, t: i.at };
    if (n >= 3) continue; n++;
    await post(`🌐 اختلال جهانی در ${i.fa}${i.fa !== i.en ? ` (${i.en})` : ''}\n\n${i.name}${i.comps.length ? `\nبخش‌های درگیر: ${i.comps.join('، ')}` : ''}\nشدت: ${IMPACT[i.impact]}\n\n✋ این مشکل از خود ${i.fa} است، نه از فیلترینگ یا VPN شما؛ سرور عوض نکنید، صبر کنید تا برطرف شود.\n🔗 ${i.url}\n\n#اختلال_جهانی ${tag(i.en)}`);
  }
  for (const [k, v] of Object.entries(open)) {
    if (seen.has(k)) continue;
    delete open[k]; await kv.put('gl:done:' + k, '1', { expirationTtl: 7 * 86400 });
    if (v.quiet || n >= 4) continue; n++;
    const hrs = (Date.now() - v.t) / 3600e3;
    await post(`✅ ${v.fa} دوباره درست شد\n\nاختلال جهانی ${v.fa} برطرف شد${hrs >= 1 ? ` (حدود ${FA(Math.round(hrs))} ساعت طول کشید)` : ''}.\n\n#اختلال_جهانی ${tag(v.en || v.fa)}`);
  }
  await kv.put('gl:open', JSON.stringify(open), { expirationTtl: 30 * 86400 });
  return n;
}
