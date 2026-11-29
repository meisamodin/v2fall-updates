// POST /c/K7M2QX/ext  {"k":"<admin key>","days":30,"gb":20} — the seller renews a sales link that has buyer
// status: more days and/or more data. The buyer's app picks it up with its next status report (lib/sales.js).
import { saleExtend } from '../../../lib/sales.js';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
export const onRequestOptions = () => new Response(null, { headers: CORS });
export async function onRequestPost({ params, request, env }) {
  const id = String(params.id || '').toUpperCase();
  if (!/^[2-9A-HJ-NP-Z]{6}$/.test(id)) return new Response('bad code', { status: 400, headers: CORS });
  let j = null; try { const t = await request.text(); if (t.length < 400) j = JSON.parse(t); } catch (e) {}
  if (!j || !/^[0-9a-f]{32}$/.test(String(j.k || ''))) return new Response('key needed', { status: 403, headers: CORS });
  const r = await saleExtend(env, id, String(j.k), j.days, j.gb);
  if (r.status !== 200) return new Response(null, { status: r.status, headers: CORS });
  return Response.json(r.body, { headers: { ...CORS, 'Cache-Control': 'no-store' } });
}
