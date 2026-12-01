#!/usr/bin/env bash
# V2Fall «VFall» server — V2Fall's own protocol: one session over several paths at once (REALITY directly, WebSocket
# through a CDN, DNS for shutdowns); when one path is cut, the connections inside move to the others without breaking.
# Run on YOUR server OUTSIDE Iran, as root:
#
#   bash v2fall-vfall.sh                                   REALITY on 443 (cover site www.speedtest.net)
#   bash v2fall-vfall.sh --port 2053 --sni dl.google.com
#   bash v2fall-vfall.sh --cdn cdn.example.com             + the CDN path (Cloudflare: orange cloud, SSL mode «Full»)
#   bash v2fall-vfall.sh --dns t.example.com               + the DNS path (NS record of t.example.com → this server)
#   bash v2fall-vfall.sh --relay 5.6.7.8:443               + another address in the link (an Iranian relay to this server)
#
#   bash v2fall-vfall.sh                  again with no options: the same options; links and QR again (and an update)
#   bash v2fall-vfall.sh link [name]      a user's subscription address and link again
#   bash v2fall-vfall.sh users            every user with usage, limits and subscription address
#   bash v2fall-vfall.sh adduser NAME [--days 30] [--gb 50] [--devices 2] [--mbps 20]
#                                         a user with an end date, a data limit, devices at once, a speed limit
#   bash v2fall-vfall.sh renew NAME [--days 30] [--gb 50] [--reset]  extend (--reset: usage back to zero)
#   bash v2fall-vfall.sh limit NAME [--devices 2] [--mbps 20]        change the device / speed limit (0 = none)
#   bash v2fall-vfall.sh deluser NAME     bash v2fall-vfall.sh uninstall
#
# Every user has a subscription address (http://IP:PORT/s/…, or https through the CDN): in V2Fall it always gives the
# current link, so paths added later reach everyone by themselves; in a browser it is a page with QR codes and usage.
# Every other app (Hiddify, Happ, v2rayNG, NekoBox…) gets VLESS links to the same ports from the same address: one
# subscription for everyone. Limits hold for both (the device limit only for V2Fall).
# Your own page: template.html beside server.json, with {{NAME}} {{LINK}} {{SUB}} {{QR_LINK}} {{QR_SUB}} {{USED}}
# {{TOTAL}} {{LEFT}} {{EXPIRE}} {{DAYS_LEFT}} {{STATUS}} {{VLESS}}.
set -euo pipefail

TOOLS="${TOOLS_URL:-https://github.com/meisamodin/v2fall-updates/raw/main/tools}"
DIR="${VFALL_DIR:-/usr/local/v2fall-vfall}"
CONF="$DIR/server.json"
say() { printf '\033[1;36m%s\033[0m\n' "$*"; }
die() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }
B="$DIR/vfall"

if [ "${1:-}" = "uninstall" ]; then
  systemctl disable --now v2fall-vfall 2>/dev/null || true
  rm -rf "$DIR" /etc/systemd/system/v2fall-vfall.service
  systemctl daemon-reload 2>/dev/null || true
  say "VFall removed."; exit 0
fi

myip() { [ -s "$DIR/addr" ] && { cat "$DIR/addr"; return; }
  curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || ip -4 route get 1.1.1.1 | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}'; }

qr() { command -v qrencode >/dev/null || { [ "${V2F_TEST:-}" = 1 ] || apt-get install -y -qq qrencode >/dev/null 2>&1 || true; }
  command -v qrencode >/dev/null && qrencode -t ANSIUTF8 -m 1 "$1" 2>/dev/null || true; }

# users and links are re-read without dropping anyone's connection
reload() { [ "${V2F_TEST:-}" = 1 ] && { pkill -HUP -f "$B server" 2>/dev/null || true; return 0; }
  systemctl reload v2fall-vfall 2>/dev/null || systemctl restart v2fall-vfall; }

jsonget() { python3 -c 'import json,sys
d = json.load(sys.stdin)
for k in sys.argv[1:]:
    d = d[int(k)] if isinstance(d, list) else d.get(k, "")
print(d if d is not None else "")' "$@"; }

links() { # [user]
  local u="${1:-}" J L S N
  J=$("$B" users -c "$CONF" -json)
  [ -n "$u" ] || u=$(echo "$J" | jsonget 0 name)
  S=$(echo "$J" | python3 -c 'import json,sys; u=[x for x in json.load(sys.stdin) if x["name"]==sys.argv[1]]; print(u[0]["sub"] if u else "")' "$u")
  N=$(python3 -c 'import json,sys; c=json.load(open(sys.argv[1])); n=(c.get("public") or {}).get("name") or "VFall"; print(n + (" " + sys.argv[2] if len(c["users"]) > 1 else ""))' "$CONF" "$u")
  L=$("$B" link -c "$CONF" -addr "$(python3 -c 'import json,sys; print((json.load(open(sys.argv[1])).get("public") or {}).get("addr",""))' "$CONF")" -user "$u" -name "$N")
  echo "$L" > "$DIR/link-$u.txt"; chmod 600 "$DIR/link-$u.txt"
  [ "$u" = "$(echo "$J" | jsonget 0 name)" ] && cp -f "$DIR/link-$u.txt" "$DIR/link.txt"
  echo
  say "✅ VFall — $u"
  if [ -n "$S" ]; then
    echo "Subscription address (best: it always gives the current link). In V2Fall: Add → Link, or scan this QR:"
    echo
    echo "$S"
    echo
    qr "$S"
    echo "Opened in a browser it is a page with QR codes and the usage."
    echo "Other apps (Hiddify, Happ, v2rayNG, NekoBox, Streisand…): the SAME address works; they get VLESS to this server."
    [ -s "$DIR/quicport" ] && echo "QUIC path: UDP port $(cat "$DIR/quicport") (if your provider has a firewall of its own, open it there too)."
    echo
  fi
  echo "The link itself (${#L} characters; copy ALL of it):"
  echo "$L"
  echo "(saved in $DIR/link-$u.txt)"
  echo
}

users_py() { python3 - "$CONF" "$@" <<'PYEOF'
import json, sys, time
p, cmd = sys.argv[1], sys.argv[2]
c = json.load(open(p)); a = sys.argv[3:]
def opt(name):
    return a[a.index(name) + 1] if name in a and a.index(name) + 1 < len(a) else None
def save(): json.dump(c, open(p, 'w'), indent=1)
users = c['users']; find = lambda n: next((u for u in users if u['name'] == n), None)
if cmd == 'add':
    n, key, tok = a[0], a[1], a[2]; a = a[3:]
    if find(n): sys.exit('That user exists.')
    u = {'name': n, 'key': key, 'token': tok}
    if opt('--days'): u['expire'] = int(time.time()) + int(float(opt('--days')) * 86400)
    if opt('--gb'): u['quota'] = int(float(opt('--gb')) * (1 << 30))
    if opt('--devices'): u['devices'] = int(float(opt('--devices')))
    if opt('--mbps'): u['mbps'] = int(float(opt('--mbps')))
    users.append(u); save()
elif cmd == 'limit':
    u = find(a[0])
    if not u: sys.exit('No such user.')
    if opt('--devices') is not None: u['devices'] = int(float(opt('--devices')))
    if opt('--mbps') is not None: u['mbps'] = int(float(opt('--mbps')))
    save()
elif cmd == 'renew':
    u = find(a[0])
    if not u: sys.exit('No such user.')
    if opt('--days'): u['expire'] = max(int(time.time()), u.get('expire') or 0) + int(float(opt('--days')) * 86400)
    if opt('--gb'): u['quota'] = (u.get('quota') or 0) + int(float(opt('--gb')) * (1 << 30))
    save()
elif cmd == 'del':
    if not find(a[0]) or len(users) == 1: sys.exit('No such user (the last one cannot be removed).')
    c['users'] = [u for u in users if u['name'] != a[0]]; save()
PYEOF
}

reset_usage() { python3 - "$DIR/usage.json" "$1" <<'PYEOF'
import json, os, sys
p = sys.argv[1]; m = json.load(open(p)) if os.path.exists(p) else {}
m[sys.argv[2]] = {'up': 0, 'down': 0}; json.dump(m, open(p, 'w'))
PYEOF
}

numopt() { # the value after an option, checked to be a number
  local want="$1" v=""; shift
  while [ $# -gt 0 ]; do [ "$1" = "$want" ] && { v="${2:-}"; break; }; shift; done
  [ -z "$v" ] || [[ "$v" =~ ^[0-9]+(\.[0-9]+)?$ ]] || die "Not a number for $want: $v"
}

case "${1:-}" in
  link) [ -s "$CONF" ] || die "VFall is not installed."; links "${2:-}"; exit 0 ;;
  users) [ -s "$CONF" ] || die "VFall is not installed."; "$B" users -c "$CONF"; exit 0 ;;
  adduser) [ -s "$CONF" ] || die "VFall is not installed."; [ -n "${2:-}" ] || die "bash $0 adduser NAME [--days 30] [--gb 50] [--devices 2] [--mbps 20]"
    [[ "$2" =~ ^[A-Za-z0-9_.-]{1,32}$ ]] || die "Name: letters, digits, _ . -"
    N="$2"; shift 2; numopt --days "$@"; numopt --gb "$@"; numopt --devices "$@"; numopt --mbps "$@"
    K=$("$B" keygen | jsonget key)
    users_py add "$N" "$K" "$("$B" token)" "$@" || exit 1
    reload; sleep 1; links "$N"; exit 0 ;;
  renew) [ -s "$CONF" ] || die "VFall is not installed."; [ -n "${2:-}" ] || die "bash $0 renew NAME [--days 30] [--gb 50] [--reset]"
    N="$2"; shift 2; numopt --days "$@"; numopt --gb "$@"; users_py renew "$N" "$@" || exit 1
    if printf ' %s ' "$@" | grep -q -- ' --reset '; then
      systemctl stop v2fall-vfall 2>/dev/null || true; reset_usage "$N"; systemctl start v2fall-vfall 2>/dev/null || true
    else reload; fi
    sleep 1; "$B" users -c "$CONF" | grep -E "^$N " || true; exit 0 ;;
  limit) [ -s "$CONF" ] || die "VFall is not installed."; [ -n "${2:-}" ] || die "bash $0 limit NAME [--devices 2] [--mbps 20]"
    N="$2"; shift 2; numopt --devices "$@"; numopt --mbps "$@"; users_py limit "$N" "$@" || exit 1; reload
    sleep 1; "$B" users -c "$CONF" | grep -E "^$N " || true; exit 0 ;;
  deluser) [ -s "$CONF" ] || die "VFall is not installed."; [ -n "${2:-}" ] || die "bash $0 deluser NAME"
    users_py del "$2" || exit 1; reload; say "Removed $2."; exit 0 ;;
esac

PORT=443; SNI=www.speedtest.net; CDN=""; DNSZ=""; RELAYS=""
# run again with no options: the same options as last time (an update, or just to see the links and QR again)
if [ $# -eq 0 ] && [ -s "$DIR/opts" ]; then
  # shellcheck disable=SC2046
  set -- $(cat "$DIR/opts")
  say "Same options as last time: $*"
fi
SAVED_OPTS="$*"
while [ $# -gt 0 ]; do
  case "$1" in
    --port) PORT="$2"; shift 2 ;;
    --sni) SNI="$2"; shift 2 ;;
    --cdn) CDN="$(echo "$2" | tr 'A-Z' 'a-z')"; shift 2 ;;
    --dns) DNSZ="$(echo "$2" | tr 'A-Z' 'a-z')"; shift 2 ;;
    --relay) RELAYS="$2"; shift 2 ;;
    *) die "Unknown option $1" ;;
  esac
done
[[ "$PORT" =~ ^[0-9]{1,5}$ ]] || die "Bad --port"
[[ "$SNI" =~ ^[A-Za-z0-9.-]+$ ]] || die "Bad --sni"
[ -z "$CDN" ] || [[ "$CDN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Bad --cdn"
[ -z "$DNSZ" ] || [[ "$DNSZ" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Bad --dns"
[ -z "$RELAYS" ] || [[ "$RELAYS" =~ ^[0-9A-Za-z.:,-]+$ ]] || die "Bad --relay"
[ "${V2F_TEST:-}" = 1 ] || [ "$(id -u)" = 0 ] || die "Run as root."
case "$(uname -m)" in x86_64|amd64) A=amd64 ;; aarch64|arm64) A=arm64 ;; *) die "Unsupported CPU: $(uname -m)" ;; esac
command -v python3 >/dev/null || { apt-get update -qq && apt-get install -y -qq python3; } || die "Please install python3"
mkdir -p "$DIR"; chmod 700 "$DIR"
UDPOK=1

# nothing already running on this server is touched: a port in use, or another DNS tunnel here, stops the install
if [ "${V2F_TEST:-}" != 1 ]; then
  inuse() { ss -Hltnu 2>/dev/null | awk '{print $5}' | grep -qE "[:.]$1\$"; }
  mine() { systemctl is-active --quiet v2fall-vfall 2>/dev/null; }
  if ! mine; then
    inuse "$PORT" && die "Port $PORT is already in use on this server (another VPN or panel?). Pick another: --port 2053"
    [ -z "$CDN" ] || ! inuse 2096 || die "Port 2096 (the CDN path) is already in use on this server."
  fi
  # the UDP path is a bonus: on a port another VPN already uses on UDP (Hysteria, TUIC, WireGuard…) it is left out
  if ! mine && ss -Hlnu 2>/dev/null | awk '{print $5}' | grep -qE "[:.]$PORT\$"; then UDPOK=0; say "UDP $PORT is in use by something else: VFall runs without its UDP path for games."; fi
  if mine && ! grep -q '"udp"' "$CONF" 2>/dev/null && ss -Hlnu 2>/dev/null | awk '{print $5}' | grep -qE "[:.]$PORT\$"; then UDPOK=0; fi
  if [ -n "$DNSZ" ] && ! mine && iptables -t nat -S PREROUTING 2>/dev/null | grep -q -- "--dport 53 "; then
    die "Another DNS tunnel (DNSTT / Soar / MasterDNS) already uses port 53 here; the DNS path would break it. Leave out --dns."
  fi
fi
echo "$SAVED_OPTS" > "$DIR/opts"

if [ "${V2F_TEST:-}" != 1 ]; then
  say "Downloading VFall..."
  curl -fL --connect-timeout 15 -o "$B.new" "$TOOLS/vfall-server-linux-$A" || die "Could not download VFall"
  chmod 755 "$B.new" && mv -f "$B.new" "$B"
else
  cp -f "${VFALL_BIN:?}" "$B"
fi
"$B" version >/dev/null || die "The VFall binary does not run here"

# keys are kept on reinstall, so links and subscription addresses already handed out keep working
[ -s "$DIR/keys.json" ] || (umask 077; "$B" keygen > "$DIR/keys.json")
K() { jsonget "$1" < "$DIR/keys.json"; }
WSPATH="$( [ -s "$DIR/wspath" ] && cat "$DIR/wspath" || (head -c 9 /dev/urandom | base64 | tr -dc 'a-zA-Z0-9' | head -c 10 | tee "$DIR/wspath") )"
if [ -n "$RELAYS" ]; then echo "$RELAYS" > "$DIR/relays"; else rm -f "$DIR/relays"; fi
WSPORT=2096; DNSPORT=5303
# the UDP path for games and calls uses the same port number as REALITY, on UDP (like a site's HTTP/3)
# the raw port: carriers for relays the app sets up in front of this server (a Cloudflare Worker), and the
# subscription pages (plain HTTP; with a CDN they go through the CDN as HTTPS instead)
RAWPORT="$( [ -s "$DIR/rawport" ] && cat "$DIR/rawport" || (echo $((20000 + RANDOM % 20000)) | tee "$DIR/rawport") )"
# the QUIC path: scrambled UDP on a port of its own, with BBR (keeps its speed where TCP halves at every lost packet)
[ -s "$DIR/quickey" ] || (umask 077; "$B" keygen | jsonget quic_key > "$DIR/quickey")
QKEY="$(cat "$DIR/quickey")"
QPORT="$( [ -s "$DIR/quicport" ] && cat "$DIR/quicport" || echo "" )"
if [ -z "$QPORT" ] || { ! systemctl is-active --quiet v2fall-vfall 2>/dev/null && ss -Hlnu 2>/dev/null | awk '{print $5}' | grep -qE "[:.]$QPORT\$"; }; then
  for _ in 1 2 3 4 5 6 7 8; do QPORT=$((20000 + RANDOM % 20000)); ss -Hlnu 2>/dev/null | awk '{print $5}' | grep -qE "[:.]$QPORT\$" || break; done
  echo "$QPORT" > "$DIR/quicport"
fi
IP="$(myip)"; ADDR="$IP"; [ -n "$RELAYS" ] && ADDR="$IP,$RELAYS"
python3 - "$CONF" "$PORT" "$SNI" "$(K private)" "$(K sid)" "$(K key)" "$CDN" "/$WSPATH" "$WSPORT" "$DNSZ" "$(K dns_key)" "$DNSPORT" "$RAWPORT" "$ADDR" "$("$B" token)" "$IP" "$UDPOK" "$QPORT" "$QKEY" <<'PYEOF'
import json, os, sys
p, port, sni, priv, sid, key, cdn, path, wsport, dnsz, dkey, dport, rawport, addr, tok, ip, udpok, qport, qkey = sys.argv[1:]
old = json.load(open(p)) if os.path.exists(p) else {}
users = old.get('users') or [{'name': 'me', 'key': key}]
for i, u in enumerate(users):
    if not u.get('token'): u['token'] = tok if i == 0 else os.urandom(16).hex()
sub = ('https://%s:%s' % (cdn, wsport)) if cdn else ('http://%s:%s' % (ip, rawport))
c = {'users': users, 'public': {'addr': addr, 'name': (old.get('public') or {}).get('name') or 'VFall', 'sub': sub},
     'reality': {'listen': ':' + port, 'dest': sni + ':443', 'sni': [sni], 'key': priv, 'sid': [sid]}, 'raw': ':' + rawport}
if udpok == '1': c['udp'] = ':' + port
if qkey: c['quic'] = {'listen': ':' + qport, 'key': qkey}
if cdn: c['ws'] = {'listen': ':' + wsport, 'path': path, 'host': cdn, 'tls': True}
if dnsz: c['dns'] = {'listen': ':' + dport, 'zone': dnsz, 'key': dkey}
json.dump(c, open(p, 'w'), indent=1)
PYEOF
chmod 600 "$CONF"

if [ "${V2F_TEST:-}" = 1 ]; then
  pkill -f "$B server" 2>/dev/null || true
  ("$B" server -c "$CONF" > "$DIR/server.log" 2>&1 &); sleep 1; links; exit 0
fi

IFACE=$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="dev"){print $(i+1); exit}}'); [ -n "$IFACE" ] || IFACE=eth0
PRE=""; POST=""
if [ -n "$DNSZ" ]; then
  command -v iptables >/dev/null || { apt-get update -qq && apt-get install -y -qq iptables; } || die "Please install iptables"
  PRE="ExecStartPre=-/usr/sbin/iptables -t nat -D PREROUTING -i $IFACE -p udp --dport 53 -j REDIRECT --to-ports $DNSPORT
ExecStartPre=/usr/sbin/iptables -t nat -I PREROUTING -i $IFACE -p udp --dport 53 -j REDIRECT --to-ports $DNSPORT"
  POST="ExecStopPost=-/usr/sbin/iptables -t nat -D PREROUTING -i $IFACE -p udp --dport 53 -j REDIRECT --to-ports $DNSPORT"
fi
cat > /etc/systemd/system/v2fall-vfall.service <<UNIT
[Unit]
Description=V2Fall VFall server
After=network-online.target
[Service]
WorkingDirectory=$DIR
$PRE
ExecStart=$B server -c $CONF
ExecReload=/bin/kill -HUP \$MAINPID
$POST
Restart=always
RestartSec=3
LimitNOFILE=1048576
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable v2fall-vfall >/dev/null 2>&1 || true

# BBR: on long, lossy routes like Iran to Europe it keeps the speed where the default (cubic) halves it at every lost
# packet. Only when the server still uses the default; one file, removed with: rm /etc/sysctl.d/90-v2fall-net.conf
CC=$(sysctl -n net.ipv4.tcp_congestion_control 2>/dev/null || echo "")
if [ "$CC" = cubic ] || [ "$CC" = reno ]; then
  modprobe tcp_bbr 2>/dev/null || true
  if grep -qw bbr /proc/sys/net/ipv4/tcp_available_congestion_control 2>/dev/null; then
    cat > /etc/sysctl.d/90-v2fall-net.conf <<'SYSEOF'
net.core.default_qdisc = fq
net.ipv4.tcp_congestion_control = bbr
net.core.rmem_max = 16777216
net.core.wmem_max = 16777216
net.ipv4.tcp_rmem = 4096 131072 16777216
net.ipv4.tcp_wmem = 4096 65536 16777216
net.ipv4.tcp_mtu_probing = 1
net.ipv4.tcp_slow_start_after_idle = 0
SYSEOF
    sysctl -q -p /etc/sysctl.d/90-v2fall-net.conf 2>/dev/null && say "TCP tuned for long routes (BBR)."
  fi
fi
systemctl restart v2fall-vfall
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow "$PORT"/tcp >/dev/null; ufw allow "$PORT"/udp >/dev/null; ufw allow "$RAWPORT"/tcp >/dev/null; ufw allow "$QPORT"/udp >/dev/null; [ -z "$CDN" ] || ufw allow "$WSPORT"/tcp >/dev/null; [ -z "$DNSZ" ] || { ufw allow 53/udp >/dev/null; ufw allow "$DNSPORT"/udp >/dev/null; }
fi
sleep 2
systemctl is-active --quiet v2fall-vfall || { journalctl -u v2fall-vfall -n 15 --no-pager 2>/dev/null | tail -15; die "VFall did not start (the lines above say why). Send them to us, or try another port: --port 2053"; }
[ -z "$CDN" ] || echo "CDN path: $CDN must be on Cloudflare with the orange cloud and SSL/TLS mode «Full» (it uses port $WSPORT)."
[ -z "$DNSZ" ] || echo "DNS path: $DNSZ needs an NS record pointing to a name whose A record is this server."
links
