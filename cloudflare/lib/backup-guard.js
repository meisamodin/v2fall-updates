// Abuse guard for the backup codes (shared by /b and /b/<id>):
// - wrong codes per IP: 30 an hour, then that IP is blocked for an hour
// - 100 wrong codes a day from one IP: blocked for 24 hours
// - more than 3000 wrong codes an hour from everyone together: lookups pause for 15 minutes
// - new backups per IP: 10 an hour
// Limits are generous because many people in Iran share one IP (mobile networks, VPN servers).
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Del' };
import { rlPeek, rlAdd } from './rl.js'
const H = 3600, D = 86400;
export const ipOf = (request) => request.headers.get('CF-Connecting-IP') || 'x';
// the counters live in memory and the Cache API, never in KV (see rl.js): a brute force cannot use up KV's daily writes

export async function blocked(kv, ip) {
  if ((await rlPeek('ban:' + ip)) > 0) return true;
  return (await rlPeek('bg')) > 3000;
}

export async function miss(kv, ip) {
  const h = await rlAdd('bh:' + ip, H), d = await rlAdd('bd:' + ip, D);
  await rlAdd('bg', H);
  if (d >= 100) await rlAdd('ban:' + ip, D);
  else if (h >= 30) await rlAdd('ban:' + ip, H);
}

export async function canStore(kv, ip) {
  return (await rlAdd('bp:' + ip, H)) <= 10;
}
