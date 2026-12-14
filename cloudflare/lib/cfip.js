// Cloudflare's published IPv4 ranges (cloudflare.com/ips-v4): only these may be stored as «clean IPs»
const R = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22']
const num = ip => ip.split('.').reduce((a, x) => a * 256 + +x, 0)
const NETS = R.map(r => { const [b, m] = r.split('/'); return [num(b), 2 ** (32 - +m)] })
export function cfIp(ip) {
  if (!/^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(String(ip))) return false
  const n = num(ip); return NETS.some(([b, s]) => n >= b && n < b + s)
}
