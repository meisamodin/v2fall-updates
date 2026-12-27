// POST /s/hit?k=active&p=android&ch=stable&v=18.9.5 — the app says "in use today" once a day (no ID)
// POST /s/hit?k=err&p=windows&e=timeout&pr=vless — opt-in: a failed connection's kind of error and protocol (no ID)
import { bump } from '../../lib/stats.js';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
export const onRequestOptions = () => new Response(null, { headers: CORS });
export async function onRequestPost(ctx) {
  const u = new URL(ctx.request.url), k = u.searchParams.get('k');
  // a download counted on Cloudflare (lib/stats.js), signed with the bot token's hash
  if (k === 'dl' && ctx.env.TELEGRAM_BOT_TOKEN) { const want = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('v2fall-cnt:' + ctx.env.TELEGRAM_BOT_TOKEN)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32); if (ctx.request.headers.get('x-cnt') === want) ctx.waitUntil(bump(ctx.env, ctx.request, 'dl', u.searchParams.get('p'), u.searchParams.get('ch'), u.searchParams.get('v'))) }
  if (k === 'active') ctx.waitUntil(bump(ctx.env, ctx.request, 'active', u.searchParams.get('p'), u.searchParams.get('ch'), u.searchParams.get('v')));
  // opt-in connection error report: kind of error (column "channel") and protocol type (column "version"), nothing else
  if (k === 'err') ctx.waitUntil(bump(ctx.env, ctx.request, 'err', u.searchParams.get('p'), u.searchParams.get('e'), u.searchParams.get('pr')));
  return new Response('ok', { headers: { ...CORS, 'Cache-Control': 'no-store' } });
}
