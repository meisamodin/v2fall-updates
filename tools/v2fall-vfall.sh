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
#   bash v2fall-vfall.sh link [name]      print a user's link again       bash v2fall-vfall.sh users
#   bash v2fall-vfall.sh adduser NAME     a new user with their own link  bash v2fall-vfall.sh deluser NAME
#   bash v2fall-vfall.sh uninstall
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

links() { # [user]
  local u="${1:-}" A; A="$(myip)"; [ -s "$DIR/relays" ] && A="$A,$(cat "$DIR/relays")"
  echo
  say "✅ VFall is running"
  local L; L=$("$B" link -c "$CONF" -addr "$A" ${u:+-user "$u"} -name "VFall${u:+ $u}")
  echo "$L" > "$DIR/link${u:+-$u}.txt"; chmod 600 "$DIR/link${u:+-$u}.txt"
  echo "Add this link to V2Fall (Add → Link). It is long: copy ALL of it (${#L} characters), or scan the QR code:"
  echo
  echo "$L"
  echo
  command -v qrencode >/dev/null || { [ "${V2F_TEST:-}" = 1 ] || apt-get install -y -qq qrencode >/dev/null 2>&1 || true; }
  command -v qrencode >/dev/null && qrencode -t ANSIUTF8 -m 1 "$L" 2>/dev/null || true
  echo "(also saved in $DIR/link${u:+-$u}.txt)"
  echo
}

jq_users() { python3 - "$CONF" "$@" <<'PY'
import json, sys
p, cmd = sys.argv[1], sys.argv[2]
c = json.load(open(p))
if cmd == 'list':
    for u in c['users']: print(u['name'])
elif cmd == 'add':
    if any(u['name'] == sys.argv[3] for u in c['users']): sys.exit('exists')
    c['users'].append({'name': sys.argv[3], 'key': sys.argv[4]}); json.dump(c, open(p, 'w'), indent=1)
elif cmd == 'del':
    n = len(c['users']); c['users'] = [u for u in c['users'] if u['name'] != sys.argv[3]]
    if len(c['users']) == n or not c['users']: sys.exit('no such user (or the last one)')
    json.dump(c, open(p, 'w'), indent=1)
PY
}

case "${1:-}" in
  link) [ -s "$CONF" ] || die "VFall is not installed."; links "${2:-}"; exit 0 ;;
  users) [ -s "$CONF" ] || die "VFall is not installed."; jq_users list; exit 0 ;;
  adduser) [ -n "${2:-}" ] || die "bash $0 adduser NAME"; [[ "$2" =~ ^[A-Za-z0-9_.-]{1,32}$ ]] || die "Name: letters, digits, _ . -"
    K=$("$B" keygen | python3 -c 'import json,sys; print(json.load(sys.stdin)["key"])')
    jq_users add "$2" "$K" || die "That user exists."
    systemctl restart v2fall-vfall; links "$2"; exit 0 ;;
  deluser) [ -n "${2:-}" ] || die "bash $0 deluser NAME"; jq_users del "$2" || die "No such user (the last one cannot be removed)."
    systemctl restart v2fall-vfall; say "Removed $2."; exit 0 ;;
esac

PORT=443; SNI=www.speedtest.net; CDN=""; DNSZ=""; RELAYS=""
# run again with no options: the same options as last time (an update, or just to see the link and QR again)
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
echo "$SAVED_OPTS" > "$DIR/opts"

# nothing already running on this server is touched: a port in use, or another DNS tunnel here, stops the install
if [ "${V2F_TEST:-}" != 1 ]; then
  inuse() { ss -Hltnu 2>/dev/null | awk '{print $5}' | grep -qE "[:.]$1\$"; }
  mine() { systemctl is-active --quiet v2fall-vfall 2>/dev/null; }
  if ! mine; then
    inuse "$PORT" && die "Port $PORT is already in use on this server (another VPN or panel?). Pick another: --port 2053"
    [ -s "$DIR/rawport" ] || true
    [ -z "$CDN" ] || ! inuse 2096 || die "Port 2096 (the CDN path) is already in use on this server."
  fi
  if [ -n "$DNSZ" ] && ! mine && iptables -t nat -S PREROUTING 2>/dev/null | grep -q -- "--dport 53 "; then
    die "Another DNS tunnel (DNSTT / Soar / MasterDNS) already uses port 53 here; the DNS path would break it. Leave out --dns."
  fi
fi

if [ "${V2F_TEST:-}" != 1 ]; then
  say "Downloading VFall..."
  curl -fL --connect-timeout 15 -o "$B.new" "$TOOLS/vfall-server-linux-$A" || die "Could not download VFall"
  chmod 755 "$B.new" && mv -f "$B.new" "$B"
else
  cp -f "${VFALL_BIN:?}" "$B"
fi
"$B" version >/dev/null || die "The VFall binary does not run here"

# keys are kept on reinstall, so links already handed out keep working
[ -s "$DIR/keys.json" ] || (umask 077; "$B" keygen > "$DIR/keys.json")
K() { python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$DIR/keys.json" "$1"; }
WSPATH="$( [ -s "$DIR/wspath" ] && cat "$DIR/wspath" || (head -c 9 /dev/urandom | base64 | tr -dc 'a-zA-Z0-9' | head -c 10 | tee "$DIR/wspath") )"
if [ -n "$RELAYS" ]; then echo "$RELAYS" > "$DIR/relays"; else rm -f "$DIR/relays"; fi
WSPORT=2096; DNSPORT=5303
# the raw port: only for relays the app sets up in front of this server (a Cloudflare Worker); it answers nothing
# to anyone without a user key
RAWPORT="$( [ -s "$DIR/rawport" ] && cat "$DIR/rawport" || (echo $((20000 + RANDOM % 20000)) | tee "$DIR/rawport") )"
python3 - "$CONF" "$PORT" "$SNI" "$(K private)" "$(K sid)" "$(K key)" "$CDN" "/$WSPATH" "$WSPORT" "$DNSZ" "$(K dns_key)" "$DNSPORT" "$RAWPORT" <<'PY'
import json, os, sys
p, port, sni, priv, sid, key, cdn, path, wsport, dnsz, dkey, dport, rawport = sys.argv[1:]
old = json.load(open(p)) if os.path.exists(p) else {}
c = {'users': old.get('users') or [{'name': 'me', 'key': key}],
     'reality': {'listen': ':' + port, 'dest': sni + ':443', 'sni': [sni], 'key': priv, 'sid': [sid]}, 'raw': ':' + rawport}
if cdn: c['ws'] = {'listen': ':' + wsport, 'path': path, 'host': cdn, 'tls': True}
if dnsz: c['dns'] = {'listen': ':' + dport, 'zone': dnsz, 'key': dkey}
json.dump(c, open(p, 'w'), indent=1)
PY
chmod 600 "$CONF"

if [ "${V2F_TEST:-}" = 1 ]; then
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
$POST
Restart=always
RestartSec=3
LimitNOFILE=1048576
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable v2fall-vfall >/dev/null 2>&1 || true
systemctl restart v2fall-vfall
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow "$PORT"/tcp >/dev/null; ufw allow "$RAWPORT"/tcp >/dev/null; [ -z "$CDN" ] || ufw allow "$WSPORT"/tcp >/dev/null; [ -z "$DNSZ" ] || { ufw allow 53/udp >/dev/null; ufw allow "$DNSPORT"/udp >/dev/null; }
fi
sleep 2
systemctl is-active --quiet v2fall-vfall || die "VFall did not start: journalctl -u v2fall-vfall -n 30"
[ -z "$CDN" ] || echo "CDN path: $CDN must be on Cloudflare with the orange cloud and SSL/TLS mode «Full» (it uses port $WSPORT)."
[ -z "$DNSZ" ] || echo "DNS path: $DNSZ needs an NS record pointing to a name whose A record is this server."
links
