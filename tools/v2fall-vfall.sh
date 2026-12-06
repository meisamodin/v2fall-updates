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
#   bash v2fall-vfall.sh --quic-hop on   --v6 on   --sni-alt a.com,b.com   harder to block: QUIC over a port range,
#        any address of the server's IPv6 /64, more cover sites the clients move to when one is blocked
#
#   bash v2fall-vfall.sh                  again with no options: the same options; links and QR again (and an update)
#   bash v2fall-vfall.sh link [name]      a user's subscription address and link again
#   bash v2fall-vfall.sh users            every user with usage, limits and subscription address
#   bash v2fall-vfall.sh adduser NAME [--days 30] [--gb 50] [--devices 2] [--mbps 20]
#                                         a user with an end date, a data limit, devices at once, a speed limit
#   bash v2fall-vfall.sh renew NAME [--days 30] [--gb 50] [--reset]  extend (--reset: usage back to zero)
#   bash v2fall-vfall.sh limit NAME [--devices 2] [--mbps 20]        change the device / speed limit (0 = none)
#   bash v2fall-vfall.sh deluser NAME     bash v2fall-vfall.sh uninstall
#   bash v2fall-vfall.sh announce "TEXT"  a notice on every user's subscription card ("" clears it)
#   bash v2fall-vfall.sh support URL      bash v2fall-vfall.sh renew URL     support / renew buttons (https:// or tg://)
#   bash v2fall-vfall.sh bot BOT_TOKEN CHAT_ID   your own Telegram bot for users and renewals (bot off: remove)
#   bash v2fall-vfall.sh status [on|off]  a public status page for your users (a long random address)
#   bash v2fall-vfall.sh import [xui|marzban]  every active user of 3x-ui / Marzban here, with data left, end date, devices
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
  systemctl disable --now v2fall-vfall v2fall-vfall-bot 2>/dev/null || true
  rm -rf "$DIR" /etc/systemd/system/v2fall-vfall.service /etc/systemd/system/v2fall-vfall-bot.service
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
    [ -s "$DIR/quichop" ] && echo "QUIC port hopping: UDP ports $(cat "$DIR/quichop") (open this range too if your provider has a firewall)."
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
  import) [ -s "$CONF" ] || die "VFall is not installed."
    # every active user of 3x-ui / x-ui / Marzban on this server becomes a VFall user with what is left of their data,
    # the same end date and device limit; the panel itself is not touched (both keep working side by side)
    FROM="${2:-auto}"
    python3 - "$CONF" "$FROM" "$B" <<'PYEOF' || exit 1
import json, os, re, sqlite3, subprocess, sys, time
conf, src, B = sys.argv[1], sys.argv[2], sys.argv[3]
c = json.load(open(conf)); have = {u['name'] for u in c['users']}; now = time.time(); found = []
def clean(n):
    n = re.sub(r'[^A-Za-z0-9_.-]+', '_', str(n or '')).strip('_.-')[:28] or 'user'
    base, i = n, 2
    while n in have: n = f'{base}_{i}'; i += 1
    have.add(n); return n
def keyed():
    k = json.loads(subprocess.check_output([B, 'keygen']))['key']; t = subprocess.check_output([B, 'token']).decode().strip()
    return k, t
xui = [x for x in ('/etc/x-ui/x-ui.db', '/usr/local/x-ui/bin/x-ui.db', '/etc/3x-ui/x-ui.db') if os.path.exists(x)]
mz = [x for x in ('/var/lib/marzban/db.sqlite3', '/var/lib/marzban/db.sqlite') if os.path.exists(x)]
if src in ('auto', 'xui') and xui:
    db = sqlite3.connect('file:' + xui[0] + '?mode=ro', uri=True); traf = {}
    try:
        for e, up, down in db.execute('SELECT email, up, down FROM client_traffics'): traf[e] = (up or 0) + (down or 0)
    except Exception: pass
    for (st,) in db.execute('SELECT settings FROM inbounds WHERE enable = 1'):
        try: cl = json.loads(st).get('clients') or []
        except Exception: continue
        for x in cl:
            if x.get('enable') is False: continue
            total, exp = int(x.get('totalGB') or 0), int(x.get('expiryTime') or 0)
            if exp > 0 and exp / 1000 < now: continue
            left = total - traf.get(x.get('email'), 0) if total > 0 else 0
            if total > 0 and left <= 0: continue
            found.append((x.get('email') or x.get('id'), left, int(exp / 1000) if exp > 0 else 0, int(x.get('limitIp') or 0)))
if src in ('auto', 'marzban') and mz and not found:
    db = sqlite3.connect('file:' + mz[0] + '?mode=ro', uri=True)
    for name, lim, exp, used, st in db.execute('SELECT username, data_limit, expire, used_traffic, status FROM users'):
        if st not in ('active', 'on_hold'): continue
        if exp and exp < now: continue
        left = (lim or 0) - (used or 0) if lim else 0
        if lim and left <= 0: continue
        found.append((name, left, int(exp or 0), 0))
if not found: sys.exit('No active users found in 3x-ui / x-ui / Marzban on this server.')
seen = set(); out = []
for name, left, exp, dev in found:
    if name in seen: continue  # one client in several inbounds of 3x-ui
    seen.add(name); k, t = keyed(); u = {'name': clean(name), 'key': k, 'token': t}
    if left > 0: u['quota'] = int(left)
    if exp > 0: u['expire'] = exp
    if dev > 0: u['devices'] = dev
    c['users'].append(u); out.append(u['name'])
json.dump(c, open(conf, 'w'), indent=1)
print(f'Imported {len(out)} users: ' + ', '.join(out[:30]) + (' …' if len(out) > 30 else ''))
PYEOF
    reload; sleep 1
    say "Each user's new subscription address (send it to them; their old one keeps working while the panel runs):"
    "$B" users -c "$CONF" | grep -v -E "^me " || true; exit 0 ;;
  bot) [ -s "$CONF" ] || die "VFall is not installed."
    # the seller's own Telegram bot on this server (users, add, renew, limits, links, notice); «bot off» removes it
    if [ "${2:-}" = off ]; then systemctl disable --now v2fall-vfall-bot 2>/dev/null || true; rm -f /etc/systemd/system/v2fall-vfall-bot.service "$DIR/bot.json"; systemctl daemon-reload 2>/dev/null || true; say "Bot removed."; exit 0; fi
    TK="${2:-}"; AD="${3:-}"
    [[ "$TK" =~ ^[0-9]{5,12}:[A-Za-z0-9_-]{30,50}$ ]] || die "bash $0 bot BOT_TOKEN YOUR_CHAT_ID  (token from @BotFather; your id from @userinfobot)"
    [[ "$AD" =~ ^[0-9]{3,15}(,[0-9]{3,15})*$ ]] || die "Your Telegram chat id (numbers; several with commas)"
    curl -fsSL --connect-timeout 15 "$TOOLS/v2fall-vfall.sh" -o "$DIR/vfall.sh" 2>/dev/null || cp -f "$0" "$DIR/vfall.sh" 2>/dev/null || die "Could not save the script for the bot"
    (umask 077; python3 -c 'import json,sys; json.dump({"token": sys.argv[1], "admins": [int(x) for x in sys.argv[2].split(",")], "script": sys.argv[3]}, open(sys.argv[4], "w"))' "$TK" "$AD" "$DIR/vfall.sh" "$DIR/bot.json")
    cat > /etc/systemd/system/v2fall-vfall-bot.service <<UNIT
[Unit]
Description=V2Fall VFall seller bot
After=network-online.target v2fall-vfall.service
[Service]
WorkingDirectory=$DIR
ExecStart=$B bot -c $DIR/bot.json
Restart=always
RestartSec=10
[Install]
WantedBy=multi-user.target
UNIT
    systemctl daemon-reload; systemctl enable --now v2fall-vfall-bot >/dev/null 2>&1; systemctl restart v2fall-vfall-bot
    say "Bot is on: send /start to it in Telegram. Only chat id(s) $AD are answered."; exit 0 ;;
  status) [ -s "$CONF" ] || die "VFall is not installed."
    # a public status page for your users (up, since when, paths, the notice) at a long random address; «status off» removes it
    python3 - "$CONF" "${2:-on}" <<'PYEOF' || exit 1
import json, secrets, sys
p, mode = sys.argv[1], sys.argv[2]
c = json.load(open(p)); pub = c.setdefault('public', {})
if mode == 'off': pub.pop('status', None); print('Status page removed.')
else:
    pub['status'] = pub.get('status') or secrets.token_urlsafe(18)
    print('Status page: ' + (pub.get('sub') or '').rstrip('/') + '/st/' + pub['status'])
json.dump(c, open(p, 'w'), indent=1)
PYEOF
    reload; exit 0 ;;
  announce|support|renew) [ -s "$CONF" ] || die "VFall is not installed."
    # what users see on their subscription card: a short notice, a support link, a renew link ("" clears it)
    python3 - "$CONF" "$1" "${2:-}" <<'PYEOF' || exit 1
import json, re, sys
p, k, v = sys.argv[1], sys.argv[2], sys.argv[3].strip()
c = json.load(open(p)); pub = c.setdefault('public', {})
if k != 'announce' and v and not re.match(r'^(https?|tg)://[^\s"<>]{3,290}$', v): sys.exit('A link: https://… or tg://…')
if v: pub[k] = v[:600]
else: pub.pop(k, None)
json.dump(c, open(p, 'w'), indent=1)
PYEOF
    reload; say "Saved: $1 = ${2:-(cleared)}"; exit 0 ;;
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
    --quic-hop) QHOP="$2"; shift 2 ;;   # on | off | 30000-32000: QUIC connections spread over a UDP port range
    --v6) V6="$2"; shift 2 ;;           # on | off: connections may go to any address of this server's IPv6 /64
    --sni-alt) SNIALT="$2"; shift 2 ;;  # a.com,b.com: more cover sites; clients move to the next when one is blocked
    *) die "Unknown option $1" ;;
  esac
done
[[ "$PORT" =~ ^[0-9]{1,5}$ ]] || die "Bad --port"
[[ "$SNI" =~ ^[A-Za-z0-9.-]+$ ]] || die "Bad --sni"
[ -z "$CDN" ] || [[ "$CDN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Bad --cdn"
[ -z "$DNSZ" ] || [[ "$DNSZ" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Bad --dns"
[ -z "$RELAYS" ] || [[ "$RELAYS" =~ ^[0-9A-Za-z.:,-]+$ ]] || die "Bad --relay"
[ -z "${QHOP:-}" ] || [[ "$QHOP" =~ ^(on|off|[0-9]{4,5}-[0-9]{4,5})$ ]] || die "Bad --quic-hop (on, off or 30000-32000)"
[ -z "${V6:-}" ] || [[ "$V6" =~ ^(on|off)$ ]] || die "Bad --v6 (on or off)"
[ -z "${SNIALT:-}" ] || [[ "$SNIALT" =~ ^[A-Za-z0-9.-]+(,[A-Za-z0-9.-]+){0,5}$ ]] || die "Bad --sni-alt (up to 6 names, with commas)"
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
# QUIC port hopping: the firewall sends a whole UDP range to the QUIC port, each connection picks its own port
HOP=""
case "${QHOP:-off}" in
  off) rm -f "$DIR/quichop" ;;
  on) HOP="$( [ -s "$DIR/quichop" ] && cat "$DIR/quichop" || true )"
      if [ -z "$HOP" ]; then for _ in 1 2 3 4 5 6; do LO=$((30000 + RANDOM % 25000)); HI=$((LO + 1999)); ss -Hlnu 2>/dev/null | awk '{print $5}' | sed 's/.*://' | awk -v l=$LO -v h=$HI '$1>=l && $1<=h{f=1} END{exit !f}' || { HOP="$LO-$HI"; break; }; done; fi ;;
  *) HOP="$QHOP" ;;
esac
[ -n "$HOP" ] && echo "$HOP" > "$DIR/quichop"
# IPv6 rotation: the whole /64 of this server answers (a local route), and the link carries it
V6P=""
if [ "${V6:-off}" = on ]; then
  V6P="$(ip -6 -o addr show scope global 2>/dev/null | awk '{print $4}' | grep '/64$' | head -1 | python3 -c 'import ipaddress,sys; l=sys.stdin.read().strip(); print(ipaddress.ip_interface(l).network if l else "")' 2>/dev/null || true)"
  [ -n "$V6P" ] || say "No IPv6 /64 on this server: --v6 left off."
fi
IP="$(myip)"; ADDR="$IP"; [ -n "$RELAYS" ] && ADDR="$IP,$RELAYS"
python3 - "$CONF" "$PORT" "$SNI" "$(K private)" "$(K sid)" "$(K key)" "$CDN" "/$WSPATH" "$WSPORT" "$DNSZ" "$(K dns_key)" "$DNSPORT" "$RAWPORT" "$ADDR" "$("$B" token)" "$IP" "$UDPOK" "$QPORT" "$QKEY" "$HOP" "$V6P" "${SNIALT:-}" <<'PYEOF'
import json, os, sys
p, port, sni, priv, sid, key, cdn, path, wsport, dnsz, dkey, dport, rawport, addr, tok, ip, udpok, qport, qkey, hop, v6p, snialt = sys.argv[1:]
old = json.load(open(p)) if os.path.exists(p) else {}
users = old.get('users') or [{'name': 'me', 'key': key}]
for i, u in enumerate(users):
    if not u.get('token'): u['token'] = tok if i == 0 else os.urandom(16).hex()
sub = ('https://%s:%s' % (cdn, wsport)) if cdn else ('http://%s:%s' % (ip, rawport))
c = {'users': users, 'public': dict({'addr': addr, 'name': (old.get('public') or {}).get('name') or 'VFall', 'sub': sub}, **{k: v for k, v in (old.get('public') or {}).items() if k in ('announce', 'support', 'renew') and v}),
     'reality': {'listen': ':' + port, 'dest': sni + ':443', 'sni': [sni], 'key': priv, 'sid': [sid]}, 'raw': ':' + rawport}
if udpok == '1': c['udp'] = ':' + port
if qkey: c['quic'] = {'listen': ':' + qport, 'key': qkey}
if qkey and hop: c['quic']['hop'] = hop
if v6p: c['reality']['v6'] = v6p
if snialt: c['reality']['alt'] = [x for x in snialt.split(',') if x and x != sni]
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
if [ -n "$HOP" ]; then
  command -v iptables >/dev/null || { apt-get update -qq && apt-get install -y -qq iptables; } || die "Please install iptables"
  HR="-t nat -I PREROUTING -i $IFACE -p udp --dport ${HOP/-/:} -j REDIRECT --to-ports $QPORT"
  PRE="$PRE
ExecStartPre=-/usr/sbin/iptables ${HR/-I /-D }
ExecStartPre=/usr/sbin/iptables $HR"
  POST="$POST
ExecStopPost=-/usr/sbin/iptables ${HR/-I /-D }"
fi
if [ -n "$V6P" ]; then
  PRE="$PRE
ExecStartPre=-/bin/sh -c 'ip -6 route replace local $V6P dev lo'"
  POST="$POST
ExecStopPost=-/bin/sh -c 'ip -6 route del local $V6P dev lo'"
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
# the seller bot (if on) runs this same script: keep its copy current and restart it with the new binary
if [ -s "$DIR/bot.json" ] && [ "${V2F_TEST:-}" != 1 ]; then curl -fsSL --connect-timeout 15 "$TOOLS/v2fall-vfall.sh" -o "$DIR/vfall.sh" 2>/dev/null || true; systemctl restart v2fall-vfall-bot 2>/dev/null || true; fi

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
