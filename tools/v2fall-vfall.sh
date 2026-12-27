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
#   bash v2fall-vfall.sh --all            everything at once: VFall, the web panel and every other protocol (VMess,
#        Trojan, Shadowsocks, Hysteria2, TUIC, WireGuard, OpenVPN, L2TP/IKEv2, Telegram proxy); prints the panel's
#        address, password and a QR to open it on the phone
#   bash v2fall-vfall.sh                  again with no options: the same options; links and QR again (and an update)
#   vfall                                 after installing, the short command: a menu of everything (vfall update,
#                                         vfall panel url, vfall users, …)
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
#   bash v2fall-vfall.sh import [xui|marzban|pasarguard|marzneshin]  every active user of the panel here, with data left,
#        end date, devices; then «takeover-sub» (3x-ui): the old subscription addresses give VFall, nobody gets a new link
#   bash v2fall-vfall.sh panel [on|url|pass|2fa-off|off] [--port P] [--cert F --key F]   the web panel (users, nodes,
#        hosts, inbounds, the tunnel, bots' API…): prints its address and the admin's password
#   bash v2fall-vfall.sh node [--join PANEL --key API_KEY]   make this server a node of a panel on another server
#        (prints its API and key, or adds itself to the panel)
#   bash v2fall-vfall.sh node --join PANEL --token vfj_… [--reverse]   the one-line command from the panel (Nodes ›
#        New node › install command; 15 minutes, one use); --reverse: this server calls the panel (behind NAT)
#   bash v2fall-vfall.sh forward SERVER_IP [--ports 443,8443 | --all]   on an IRANIAN server: the simplest Iran
#        relay; the kernel hands every connection (TCP and UDP) on those ports to the server abroad (iptables NAT)
#   bash v2fall-vfall.sh gre PEER_IP --side iran|abroad   a GRE tunnel between the two servers (10.77.0.1 abroad,
#        10.77.0.2 Iran); then on Iran: forward 10.77.0.1 --all (traffic between them rides the tunnel)
#   bash v2fall-vfall.sh standby --main MAIN_IP --key KEY   this server keeps a copy of the main panel and takes over
#        when the main is silent for 10 minutes (the key and the command are on the main panel: Settings › Backup)
#   bash v2fall-vfall.sh probe --panel URL --key KEY   on an IRANIAN server: tells the panel every 10 minutes which
#        paths open from this network (the command with its key is on the panel's «Reach from Iran» page)
#   bash v2fall-vfall.sh tunnel [--look tls|ws|tcp] [--reverse IRAN_IP]   VFall's own Iran ⇄ abroad tunnel (prints the
#        command for the Iranian server: … relay --server …); then «tunnel add IRAN_IP» puts it into every link
#
# Every user has a subscription address (http://IP:PORT/s/…, or https through the CDN): in V2Fall it always gives the
# current link, so paths added later reach everyone by themselves; in a browser it is a page with QR codes and usage.
# Every other app (Hiddify, Happ, v2rayNG, NekoBox…) gets VLESS links to the same ports from the same address: one
# subscription for everyone. Limits hold for both (the device limit only for V2Fall).
# Your own page: template.html beside server.json, with {{NAME}} {{LINK}} {{SUB}} {{QR_LINK}} {{QR_SUB}} {{USED}}
# {{TOTAL}} {{LEFT}} {{EXPIRE}} {{DAYS_LEFT}} {{STATUS}} {{VLESS}}.
set -euo pipefail

TOOLS="${TOOLS_URL:-https://github.com/meisamodin/v2fall-updates/raw/main/tools}"
# the install counter: one tiny file of the «stats» release is downloaded on a new install, an update or a new web
# panel, and GitHub counts the downloads; nothing about this server or anyone is sent
counted() { [ "${V2F_TEST:-}" = 1 ] || (curl -fsSL -o /dev/null --max-time 8 "https://github.com/meisamodin/v2fall-updates/releases/download/stats/$1" >/dev/null 2>&1 &) ; }
DIR="${VFALL_DIR:-/usr/local/v2fall-vfall}"
CONF="$DIR/server.json"
say() { printf '\033[1;36m%s\033[0m\n' "$*"; }
die() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }
B="$DIR/vfall"

if [ "${1:-}" = "uninstall" ]; then
  # Everything VFall put on this server, in one command: services, tunnels and relays, DNS tunnels, the classic VPNs
  # it set up (WireGuard/OpenVPN/Cisco/L2TP/IKEv2) with their NAT rules, the firewall openings, its tuning files and
  # swap, and the «vfall» command. A backup of users and settings is kept in /root first (unless --no-backup).
  # Packages VFall installed with apt are removed too (only those: it keeps a list); what the server had stays.
  #   vfall uninstall [--yes] [--no-backup]
  shift; YES=0; NOBK=0
  for a in "$@"; do case "$a" in --yes|-y) YES=1 ;; --no-backup) NOBK=1 ;; esac; done
  [ "$(id -u)" = 0 ] || die "Run as root."
  if [ "$YES" != 1 ]; then
    printf '\033[1;31mThis removes VFall completely: the panel, every user and setting, tunnels and relays on this server.\033[0m\n'
    [ "$NOBK" = 1 ] || echo "(A backup of users and settings is saved in /root first.)"
    if [ -t 0 ]; then read -r -p "Type YES to remove: " ans; else ans=""; fi
    [ "$ans" = YES ] || die "Nothing removed. (Without a question: vfall uninstall --yes)"
  fi
  # 0. a backup first: users and settings can come back with «vfall restore» on a new install
  if [ "$NOBK" != 1 ] && [ -s "$CONF" ]; then
    BK="/root/vfall-backup-$(date +%Y%m%d-%H%M%S).tar.gz"
    ( cd "$DIR" && tar czf "$BK" --exclude='./cores' --exclude='./*.log' --exclude='./vfall' --exclude='./vfall.sh' . 2>/dev/null ) && chmod 600 "$BK" && say "Backup: $BK"
  fi
  # 1. what the config says was opened or routed (read before it is deleted)
  SUBNETS=""; PORTS=""
  if [ -s "$CONF" ] && command -v python3 >/dev/null; then
    read -r SUBNETS PORTS <<< "$(python3 - "$CONF" <<'PYEOF' 2>/dev/null
import json, sys, re
c = json.load(open(sys.argv[1]))
nets = []
for k, d in (('wg', '10.66.0.0/16'), ('ovpn', '10.67.0.0/16'), ('cisco', '10.68.0.0/16')):
    if c.get(k): nets.append(c[k].get('subnet') or d)
if c.get('ipsec'):
    nets.append(c['ipsec'].get('subnet') or '10.69.0.0/16'); nets.append(c['ipsec'].get('subnet2') or '10.70.0.0/16')
ports = set()
def walk(v):
    if isinstance(v, dict):
        for k, x in v.items():
            if k in ('listen', 'port') and isinstance(x, (str, int)):
                m = re.search(r'(\d{2,5})$', str(x))
                if m and 1 <= int(m.group(1)) <= 65535: ports.add(m.group(1))
            else: walk(x)
    elif isinstance(v, list):
        for x in v: walk(x)
walk(c)
ports.discard('22')
print(','.join(nets) or '-', ','.join(sorted(ports, key=int)) or '-')
PYEOF
)"
  fi
  # 2. services: VFall itself, its bot, tunnels, relays, forwards, GRE, the probe, DNS tunnels
  for u in v2fall-vfall v2fall-vfall-bot v2fall-vfall-trunk v2fall-anytrunk v2fall-relay v2fall-probe v2fall-forward v2fall-gre \
           v2fall-dnstt v2fall-dnstt-socks v2fall-mdv v2fall-soar; do
    systemctl disable --now "$u" >/dev/null 2>&1 || true; rm -f "/etc/systemd/system/$u.service"
  done
  ip link del vfgre 2>/dev/null || true
  # 3. the classic VPNs VFall set up: its own units and files only; a config it replaced goes back
  systemctl disable --now openvpn-server@vfall >/dev/null 2>&1 || true; rm -f /etc/openvpn/server/vfall.conf
  ip link del vf0 2>/dev/null || true
  if [ -f /etc/ocserv/ocserv.conf.vfall ] || grep -qs "VFall" /etc/ocserv/ocserv.conf; then
    systemctl disable --now ocserv >/dev/null 2>&1 || true; rm -f /etc/ocserv/ocserv.conf.vfall
    [ -f /etc/ocserv/ocserv.conf.before-vfall ] && mv -f /etc/ocserv/ocserv.conf.before-vfall /etc/ocserv/ocserv.conf
  fi
  if [ -f /etc/swanctl/conf.d/vfall.conf ]; then
    rm -f /etc/swanctl/conf.d/vfall.conf /etc/swanctl/x509/vfall.crt /etc/swanctl/private/vfall.key 2>/dev/null
    (swanctl --load-all >/dev/null 2>&1 || systemctl restart strongswan >/dev/null 2>&1) || true
  fi
  for f in /etc/xl2tpd/xl2tpd.conf /etc/ppp/chap-secrets; do
    if [ -f "$f.before-vfall" ]; then mv -f "$f.before-vfall" "$f"; elif grep -qs "managed by VFall" "$f"; then rm -f "$f"; fi
  done
  grep -qs "managed by VFall" /etc/xl2tpd/xl2tpd.conf || systemctl restart xl2tpd >/dev/null 2>&1 || true
  # 4. NAT and forward rules VFall added for those VPNs' address ranges
  if command -v iptables >/dev/null && [ -n "$SUBNETS" ] && [ "$SUBNETS" != - ]; then
    for n in ${SUBNETS//,/ }; do
      while iptables -t nat -D POSTROUTING -s "$n" -j MASQUERADE 2>/dev/null; do :; done
      for d in "-s $n" "-d $n"; do while iptables -D FORWARD $d -j ACCEPT 2>/dev/null; do :; done; done
      for p in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16; do while iptables -D FORWARD -s "$n" -d "$p" -j DROP 2>/dev/null; do :; done; done
    done
    command -v netfilter-persistent >/dev/null && netfilter-persistent save >/dev/null 2>&1 || true
  fi
  # 5. the firewall openings for its ports (SSH stays open)
  if [ -n "$PORTS" ] && [ "$PORTS" != - ]; then
    if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
      for p in ${PORTS//,/ }; do ufw delete allow "$p/tcp" >/dev/null 2>&1 || true; ufw delete allow "$p/udp" >/dev/null 2>&1 || true; done
    fi
    if command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then
      for p in ${PORTS//,/ }; do firewall-cmd --permanent --remove-port="$p/tcp" >/dev/null 2>&1; firewall-cmd --permanent --remove-port="$p/udp" >/dev/null 2>&1; done
      firewall-cmd --reload >/dev/null 2>&1 || true
    fi
  fi
  # 6. packages VFall itself installed for the classic VPNs (listed when it installed them; never what the server
  #    had before). An older VFall kept no list: then the ones it may have added are named for removing by hand.
  if [ -s "$DIR/apt-installed.txt" ] && command -v apt-get >/dev/null; then
    PK=""; for x in $(cat "$DIR/apt-installed.txt"); do case "$x" in repo:*) ;; *) dpkg-query -W -f='${Status}' "$x" 2>/dev/null | grep -q "ok installed" && PK="$PK $x" ;; esac; done
    if [ -n "$PK" ]; then say "Removing what VFall installed:$PK"; DEBIAN_FRONTEND=noninteractive apt-get purge -y -qq $PK >/dev/null 2>&1 || echo "(apt could not remove some of them:$PK)"; fi
    for x in $(grep '^repo:' "$DIR/apt-installed.txt"); do add-apt-repository -y --remove "${x#repo:}" >/dev/null 2>&1 || true; done
    PKG_DONE=1
  fi
  # 7. its tuning files and swap (the running kernel keeps today's values until the next reboot)
  rm -f /etc/sysctl.d/90-v2fall-net.conf /etc/sysctl.d/91-v2fall-forward.conf /etc/sysctl.d/92-v2fall-bbr.conf
  if [ -f /swapfile-v2fall ]; then swapoff /swapfile-v2fall 2>/dev/null || true; rm -f /swapfile-v2fall; sed -i '/swapfile-v2fall/d' /etc/fstab 2>/dev/null || true; fi
  # 8. its files and the «vfall» command
  rm -f /usr/local/bin/vfall /usr/local/sbin/v2fall-forward /usr/local/sbin/v2fall-gre
  rm -rf /usr/local/v2fall-relay /usr/local/v2fall-trunk /usr/local/v2fall-dnstt /usr/local/v2fall-mdv /usr/local/v2fall-soar /usr/local/v2fall-bridge
  rm -rf "$DIR"
  systemctl daemon-reload 2>/dev/null || true
  say "VFall removed completely."
  if [ -z "${PKG_DONE:-}" ]; then
    LEFT=""; for x in wireguard-tools amneziawg openvpn ocserv strongswan-swanctl charon-systemd xl2tpd; do dpkg-query -W -f='${Status}' "$x" 2>/dev/null | grep -q "ok installed" && LEFT="$LEFT $x"; done
    [ -n "$LEFT" ] && { echo "These VPN packages are still installed (this VFall was set up before it kept a list, so they may predate it):$LEFT"; echo "If nothing else on this server uses them:  apt purge$LEFT"; }
  fi
  [ -n "${BK:-}" ] && [ -f "$BK" ] && echo "Back later with the same users:  install VFall, then  vfall restore $BK"
  exit 0
fi

# the short command «vfall»: always the latest script, or the copy here when GitHub can't be reached
shortcmd() { [ "${V2F_TEST:-}" != 1 ] || return 0
  curl -fsSL --connect-timeout 15 "$TOOLS/v2fall-vfall.sh" -o "$DIR/vfall.sh.new" 2>/dev/null && mv -f "$DIR/vfall.sh.new" "$DIR/vfall.sh" || rm -f "$DIR/vfall.sh.new"
  cat > /usr/local/bin/vfall <<SHORT
#!/bin/sh
# VFall's short command (v2fall-vfall.sh): «vfall» alone shows the menu
T="\$(mktemp)"
if curl -fsSL --connect-timeout 10 "$TOOLS/v2fall-vfall.sh" -o "\$T" 2>/dev/null && [ -s "\$T" ]; then mv -f "\$T" "$DIR/vfall.sh"; else rm -f "\$T"; fi
[ \$# -gt 0 ] || set -- menu
exec bash "$DIR/vfall.sh" "\$@"
SHORT
  chmod 755 /usr/local/bin/vfall
}

myip() { [ -s "$DIR/addr" ] && { cat "$DIR/addr"; return; }
  curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || ip -4 route get 1.1.1.1 | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}'; }

qr() { command -v qrencode >/dev/null || { [ "${V2F_TEST:-}" = 1 ] || apt-get install -y -qq qrencode >/dev/null 2>&1 || true; }
  command -v qrencode >/dev/null && qrencode -t ANSIUTF8 -m 1 "$1" 2>/dev/null || true; }

# users and links are re-read without dropping anyone's connection
reload() { [ "${V2F_TEST:-}" = 1 ] && { pkill -HUP -f "$B server" 2>/dev/null || true; return 0; }
  systemctl reload v2fall-vfall 2>/dev/null || systemctl restart v2fall-vfall; }

# ---- the doctor: everything that has stopped installs or connections on real servers, found and fixed by itself ----
#   pre   before an install: root, apt locks and half-done upgrades, missing tools, DNS, the clock, the disk, swap, GitHub
#   post  after an install or update: the service, the panel, ports in the firewalls, kernel settings, reachability
#   full  both (vfall doctor)
D_FIX=0; D_WARN=0
dok()  { printf '  \033[1;32m✔\033[0m %s\n' "$*"; }
dfix() { printf '  \033[1;33m🔧\033[0m %s\n' "$*"; D_FIX=$((D_FIX+1)); }
dwarn(){ printf '  \033[1;31m⚠\033[0m %s\n' "$*"; D_WARN=$((D_WARN+1)); }
apt_ok() { # wait for another apt (unattended upgrades on a new VPS) and finish a half-done dpkg
  command -v apt-get >/dev/null || return 0
  local i=0
  while fuser /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/lib/apt/lists/lock >/dev/null 2>&1; do
    [ $i -eq 0 ] && echo "  … another package install is running (often the server's first automatic update); waiting for it"
    i=$((i+1)); sleep 5; [ $i -gt 60 ] && { dwarn "apt stayed busy for 5 minutes: reboot the server and run this again"; return 1; }
  done
  if dpkg --audit 2>/dev/null | grep -q .; then DEBIAN_FRONTEND=noninteractive dpkg --configure -a >/dev/null 2>&1 && dfix "a half-finished package install was completed (dpkg --configure -a)"; fi
  return 0
}
need() { # command, package
  command -v "$1" >/dev/null && return 0
  apt_ok || return 1
  { DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$2" >/dev/null 2>&1 || { apt-get update -qq >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$2" >/dev/null 2>&1; }; } && dfix "installed $2" || dwarn "could not install $2 (apt-get install $2)"
}
d_dns() {
  getent hosts github.com >/dev/null 2>&1 && return 0
  ping -c1 -W3 1.1.1.1 >/dev/null 2>&1 || curl -s -o /dev/null --max-time 5 https://1.1.1.1 || { dwarn "this server has no internet at all (no answer from 1.1.1.1)"; return; }
  if [ -e /run/systemd/resolve/stub-resolv.conf ]; then
    mkdir -p /etc/systemd/resolved.conf.d; printf '[Resolve]\nDNS=1.1.1.1 8.8.8.8\nFallbackDNS=9.9.9.9\n' > /etc/systemd/resolved.conf.d/v2fall.conf
    systemctl restart systemd-resolved 2>/dev/null
  else
    cp -f /etc/resolv.conf /etc/resolv.conf.v2fall-bak 2>/dev/null; printf 'nameserver 1.1.1.1\nnameserver 8.8.8.8\n' > /etc/resolv.conf
  fi
  getent hosts github.com >/dev/null 2>&1 && dfix "the server could not resolve names: public DNS added" || dwarn "the server cannot resolve names and public DNS did not help (no internet on this server?)"
}
d_clock() {
  local web now off
  web=$(curl -sI --max-time 8 https://www.cloudflare.com 2>/dev/null | awk -F': ' 'tolower($1)=="date"{print $2}' | tr -d '\r' || true)
  [ -n "$web" ] || return 0
  now=$(date -u +%s); off=$(( $(date -u -d "$web" +%s 2>/dev/null || echo "$now") - now )); off=${off#-}
  if [ "$off" -gt 30 ]; then timedatectl set-ntp true 2>/dev/null; date -u -s "$web" >/dev/null 2>&1 && dfix "the clock was ${off}s off (REALITY and TLS fail on a wrong clock): set, and NTP turned on"
  else dok "the clock"; fi
}
d_disk() {
  local p; p=$(df -P / | awk 'NR==2{gsub("%","",$5); print $5}')
  [ "${p:-0}" -lt 90 ] && { dok "disk ($p% used)"; return; }
  journalctl --vacuum-size=100M >/dev/null 2>&1; apt-get clean >/dev/null 2>&1
  ls -1t "$DIR"/backups/vfall-*.json 2>/dev/null | tail -n +4 | xargs -r rm -f
  dfix "the disk was $p% full: old logs, package caches and old backups cleared (now $(df -P / | awk 'NR==2{print $5}'))"
}
d_swap() { # a 512 MB–1 GB VPS runs out of memory while cores download and start
  local mem; mem=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
  [ "$mem" -ge 1500 ] && return 0
  swapon --show 2>/dev/null | grep -q . && return 0
  [ "$(df -P / | awk 'NR==2{print $4}')" -gt 1500000 ] || return 0
  { fallocate -l 1G /swapfile-v2fall 2>/dev/null || dd if=/dev/zero of=/swapfile-v2fall bs=1M count=1024 status=none; } && chmod 600 /swapfile-v2fall && mkswap /swapfile-v2fall >/dev/null && swapon /swapfile-v2fall \
    && { grep -q swapfile-v2fall /etc/fstab || echo '/swapfile-v2fall none swap sw 0 0' >> /etc/fstab; dfix "only ${mem} MB of memory and no swap: 1 GB of swap added"; }
}
d_github() {
  curl -fsI --max-time 10 https://github.com >/dev/null 2>&1 && { dok "GitHub reachable"; return 0; }
  dwarn "this server cannot reach github.com: downloads (VFall, the cores) fail. Some providers block it; check the provider's firewall, or use another server"
}
d_ports() { # name port proto lines of every listener VFall should have
  python3 - "$CONF" <<'PYEOF' 2>/dev/null
import json, sys
c = json.load(open(sys.argv[1]))
def port(l):
    try: return int(str(l).rsplit(':', 1)[1])
    except Exception: return 0
out = []
r = c.get('reality') or {}
if r.get('listen'): out.append(('REALITY', port(r['listen']), 'tcp'))
if c.get('udp'): out.append(('UDP path', port(c['udp']), 'udp'))
if (c.get('quic') or {}).get('listen'): out.append(('QUIC', port(c['quic']['listen']), 'udp'))
if c.get('raw'): out.append(('raw', port(c['raw']), 'tcp'))
if (c.get('ws') or {}).get('listen'): out.append(('CDN', port(c['ws']['listen']), 'tcp'))
p = c.get('panel') or {}
if p.get('listen'): out.append(('panel', port(p['listen']), 'tcp'))
for x in (c.get('xray') or {}).get('inbounds') or []:
    if not x.get('disabled'): out.append(('Xray ' + x.get('tag', ''), x.get('port', 0), 'both' if x.get('protocol') == 'shadowsocks' else 'tcp'))
h = c.get('hysteria') or {}
if h and not h.get('disabled') and h.get('port'): out.append(('Hysteria2', h['port'], 'udp'))
for x in (c.get('singbox') or {}).get('inbounds') or []:
    if not x.get('disabled'): out.append(('sing-box ' + x.get('tag', ''), x.get('port', 0), 'udp' if x.get('protocol') == 'tuic' else 'tcp'))
w = c.get('wg') or {}
if w and not w.get('disabled') and w.get('port'): out.append(('WireGuard', w['port'], 'udp'))
o = c.get('ovpn') or {}
if o and not o.get('disabled') and o.get('port'): out.append(('OpenVPN', o['port'], o.get('proto') or 'udp'))
o = c.get('cisco') or {}
if o and not o.get('disabled') and o.get('port'): out.append(('Cisco', o['port'], 'both'))
if (c.get('ipsec') or {}) and not (c.get('ipsec') or {}).get('disabled'): out += [('IPsec', 500, 'udp'), ('IPsec', 4500, 'udp')]
t = c.get('tunnel') or {}
if t.get('listen'):
    out.append(('tunnel', port(t['listen']), 'tcp'))
    if t.get('look') == 'multi': out.append(('tunnel', port(t['listen']) + 1, 'tcp'))
for n, pt, pr in out:
    if pt: print(n.replace(' ', '_'), pt, pr)
PYEOF
}
d_firewall() { # every port of this server open in ufw, firewalld and a DROP-by-default iptables
  [ -s "$CONF" ] || return 0
  local n pt pr opened=0
  while read -r n pt pr; do
    for q in $( [ "$pr" = both ] && echo "tcp udp" || echo "$pr" ); do
      if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active" && ! ufw status 2>/dev/null | grep -qE "^$pt/$q|^$pt "; then ufw allow "$pt/$q" >/dev/null 2>&1 && opened=$((opened+1)); fi
      if command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1 && ! firewall-cmd --query-port="$pt/$q" >/dev/null 2>&1; then firewall-cmd --permanent --add-port="$pt/$q" >/dev/null 2>&1 && opened=$((opened+1)); fi
      if iptables -S INPUT 2>/dev/null | head -1 | grep -q -- "-P INPUT DROP" && ! iptables -C INPUT -p "$q" --dport "$pt" -j ACCEPT 2>/dev/null; then iptables -I INPUT -p "$q" --dport "$pt" -j ACCEPT 2>/dev/null && opened=$((opened+1)); fi
    done
  done < <(d_ports)
  command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1 && [ $opened -gt 0 ] && firewall-cmd --reload >/dev/null 2>&1
  [ $opened -gt 0 ] && dfix "$opened port(s) were closed in this server's firewall: opened" || dok "this server's firewall"
}
d_kernel() {
  [ "$(sysctl -n net.ipv4.ip_forward 2>/dev/null)" = 1 ] || { sysctl -qw net.ipv4.ip_forward=1 2>/dev/null; echo 'net.ipv4.ip_forward = 1' > /etc/sysctl.d/91-v2fall-forward.conf; dfix "IP forwarding was off (WireGuard, OpenVPN, L2TP and forwards need it): on"; }
  local cc; cc=$(sysctl -n net.ipv4.tcp_congestion_control 2>/dev/null)
  if [ "$cc" != bbr ]; then modprobe tcp_bbr 2>/dev/null; if grep -qw bbr /proc/sys/net/ipv4/tcp_available_congestion_control 2>/dev/null; then
    printf 'net.core.default_qdisc = fq\nnet.ipv4.tcp_congestion_control = bbr\n' > /etc/sysctl.d/92-v2fall-bbr.conf; sysctl -q -p /etc/sysctl.d/92-v2fall-bbr.conf 2>/dev/null && dfix "BBR was off ($cc): on, faster on long routes"; fi; fi
}
d_service() {
  [ -s "$CONF" ] || return 0
  if ! systemctl is-active --quiet v2fall-vfall; then
    systemctl restart v2fall-vfall 2>/dev/null; sleep 3
    if systemctl is-active --quiet v2fall-vfall; then dfix "VFall was not running: started"
    else
      journalctl -u v2fall-vfall -n 8 --no-pager 2>/dev/null | tail -8
      dwarn "VFall does not start (the lines above say why); vfall logs shows more"
      return
    fi
  else dok "VFall is running"; fi
  # every listener answering; a port another program holds is named
  local n pt pr who bad=0
  while read -r n pt pr; do
    [ "$pr" = udp ] && continue
    if ! ss -Hltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]$pt\$"; then bad=$((bad+1)); continue; fi
    who=$(ss -Hltnp 2>/dev/null | awk -v p=":$pt\$" '$4 ~ p {print $6}' | grep -o '"[^"]*"' | head -1 | tr -d '"')
    case "$who" in ""|vfall|xray|sing-box|hysteria|mtg|ocserv|openvpn) ;; *) dwarn "port $pt (${n//_/ }) is held by «$who», not VFall: stop it or give that inbound another port";; esac
  done < <(d_ports)
  if [ $bad -gt 0 ]; then systemctl restart v2fall-vfall; sleep 3; dfix "$bad listener(s) did not answer: VFall restarted"; fi
}
d_reach() { # the panel from outside: works here but not from the internet = the provider's own firewall
  [ -s "$CONF" ] || return 0
  local pp pa ip
  pp=$(python3 -c 'import json,sys; p=json.load(open(sys.argv[1])).get("panel") or {}; print((p.get("listen") or ":").rsplit(":",1)[1], p.get("path",""))' "$CONF" 2>/dev/null) || return 0
  read -r pp pa <<< "$pp"; [ -n "$pp" ] || return 0
  ip=$(myip | cut -d, -f1); [ -n "$ip" ] || return 0
  if curl -sk -o /dev/null --max-time 6 "https://127.0.0.1:$pp$pa/" ; then
    if curl -sk -o /dev/null --max-time 8 "https://$ip:$pp$pa/"; then dok "the panel answers on https://$ip:$pp (the address: vfall panel url)"
    else dwarn "the panel works on this server but not from the internet: open TCP port $pp in your provider's own firewall (its website: Firewall / Security group)"; fi
  fi
  command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active" && ! ufw status | grep -qE "^(22|ssh)" && { ufw allow 22/tcp >/dev/null; dfix "SSH (22) was not allowed in ufw: allowed, so you are not locked out"; }
}
doctor() { # pre | post | full
  set +e +o pipefail # a check that fails is a finding, not the end of the install
  D_FIX=0; D_WARN=0
  [ "$1" = post ] || { say "Checking this server…"; [ "$(id -u)" = 0 ] || die "Run as root (sudo -i first)."
    grep -qiE 'ubuntu|debian' /etc/os-release 2>/dev/null || dwarn "this is not Ubuntu or Debian: VFall is tested on Ubuntu 20.04+ and Debian 11+"
    apt_ok; need curl curl; need python3 python3; need ss iproute2; need openssl openssl; need iptables iptables; need fuser psmisc
    [ -s /etc/ssl/certs/ca-certificates.crt ] || need update-ca-certificates ca-certificates
    d_dns; d_clock; d_disk; d_swap; d_github
    ip -4 route get 1.1.1.1 >/dev/null 2>&1 || dwarn "this server has no IPv4 route: IPv6-only servers are not reachable from most Iranian networks"; }
  [ "$1" = pre ] || { [ "$1" = full ] && say "Checking VFall…"; d_service; d_firewall; d_kernel; d_reach; [ -x /usr/local/bin/vfall ] || { shortcmd; dfix "the short command «vfall» was missing: made"; }; }
  if [ $D_FIX -eq 0 ] && [ $D_WARN -eq 0 ]; then dok "everything is fine"
  else echo "  fixed: $D_FIX   needs you: $D_WARN"; fi
  set -e -o pipefail
}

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

svc() { # name, command: a systemd service that keeps one VFall process running
  cat > "/etc/systemd/system/$1.service" <<UNIT
[Unit]
Description=V2Fall $1
After=network-online.target
[Service]
WorkingDirectory=$DIR
ExecStart=$2
Restart=always
RestartSec=3
LimitNOFILE=1048576
[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload; systemctl enable "$1" >/dev/null 2>&1 || true; systemctl restart "$1"; }
fwopen() { command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active" && for x in "$@"; do ufw allow "$x" >/dev/null; done; return 0; }

case "${1:-}" in
  menu|help|-h|--help)
    say "VFall — the short command"
    if [ -s "$CONF" ]; then
      systemctl is-active --quiet v2fall-vfall 2>/dev/null && echo "State:  running" || echo "State:  NOT running (vfall logs)"
      python3 -c 'import json,sys; p=json.load(open(sys.argv[1])).get("panel"); print("Panel:  on, port " + p["listen"].rsplit(":",1)[1] + "   (its address: vfall panel url)" if p else "Panel:  off   (turn it on: vfall panel)")' "$CONF" 2>/dev/null || true
    else echo "VFall is not installed here yet: vfall update"; fi
    cat <<'MENU'

  vfall panel url        the web panel's address (https://IP:PORT/secret-path; the IP alone shows nothing, on purpose)
  vfall panel            turn the web panel on and print its address and password
  vfall panel port N    move the panel to port N   ·   vfall panel path   a new secret address
  vfall panel pass       forgot the password? a new one for the panel's admin   (vfall panel pass MYPASS: your own)
  vfall panel open       locked out by the address allowlist? clear it        vfall panel 2fa-off: turn 2FA off
  vfall users            every user with usage      vfall link NAME     a user's link and QR
  vfall adduser NAME --days 30 --gb 50              vfall renew NAME --days 30 --reset
  vfall deluser NAME     vfall import (from Marzban, PasarGuard, Marzneshin, 3x-ui)
  vfall forward IP       (on an Iranian server) hand connections to the server abroad (kernel NAT, fastest)
  vfall gre IP --side    a GRE tunnel between Iran and abroad; vfall tunnel: VFall's own encrypted tunnel
  vfall pathtest IP      (on an Iranian server) which way to the server abroad is open today, and what to use
  vfall spoof-test       can this data centre forge a packet's source? (experimental «direct return» saving, run on two servers)
  vfall anytunnel --ports 443,8443   VFall's multi-path tunnel for ANY panel (Marzban, PasarGuard, 3x-ui…) on this server
  vfall all              add every protocol this server lacks (VMess, Trojan, Shadowsocks, Hysteria2, TUIC,
                         WireGuard, OpenVPN, L2TP/IKEv2, Telegram proxy) to every user's subscription
  vfall update           update VFall, keeping every setting and user
  vfall logs             the last lines of VFall's log      vfall restart
  vfall doctor           check this server and fix by itself whatever stops installs or connections
  vfall uninstall        remove VFall completely (everything it set up; a backup is kept in /root)
  vfall restore [FILE]   bring that backup back on a fresh install (the same users and panel)
MENU
    exit 0 ;;
  logs) journalctl -u v2fall-vfall -n "${2:-40}" --no-pager; exit 0 ;;
  doctor|fix) doctor full; exit 0 ;;
  restart) systemctl restart v2fall-vfall && sleep 2 && { systemctl is-active --quiet v2fall-vfall && say "VFall restarted." || { journalctl -u v2fall-vfall -n 15 --no-pager | tail -15; die "VFall did not start."; }; }; exit 0 ;;
  update) shift ;;
  standby) shift; SMAIN=""; SKEY=""; SAFTER=10
    while [ $# -gt 0 ]; do case "$1" in --main) SMAIN="$2"; shift 2 ;; --key) SKEY="$2"; shift 2 ;; --after) SAFTER="$2"; shift 2 ;; off) SMAIN=off; shift ;; *) die "Unknown option $1" ;; esac; done
    [ -s "$CONF" ] || die "Install VFall here first:  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh)   then run this again."
    if [ "$SMAIN" = off ]; then python3 -c 'import json,sys; p=sys.argv[1]; c=json.load(open(p)); c.pop("standby_of",None); json.dump(c,open(p,"w"),indent=1)' "$CONF"; reload; say "No longer a standby."; exit 0; fi
    [[ "$SMAIN" =~ ^[0-9A-Za-z.:-]+$ ]] && [[ "$SKEY" =~ ^[A-Za-z0-9_-]{16,}$ ]] && [[ "$SAFTER" =~ ^[0-9]+$ ]] || die "bash $0 standby --main MAIN_IP --key KEY [--after 10]"
    RAWP="$(python3 - "$CONF" "$SMAIN" "$SKEY" "$SAFTER" <<'PYEOF'
import json, sys
p, main, key, after = sys.argv[1:]
c = json.load(open(p))
checks = [main if ':' in main else main + ':443']
c['standby_of'] = {'key': key, 'check': checks, 'after': int(after)}
json.dump(c, open(p, 'w'), indent=1)
print((c.get('raw') or ':24873').rsplit(':', 1)[1])
PYEOF
)" || exit 1
    chmod 600 "$CONF"; reload; fwopen "$RAWP/tcp" 2>/dev/null || true
    say "✅ This server is now the standby of $SMAIN (takes over after $SAFTER minutes of silence)."
    echo "On the main panel (Settings › Backup › Standby server), the standby's address: http://$(myip | cut -d, -f1):$RAWP"
    exit 0 ;;
  pathtest) shift; PT="${1:-}"; [ $# -gt 0 ] && shift; PTP="${1:-}"
    # run on the Iranian server: which way to the server abroad is open from this data centre today
    [[ "$PT" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || die "vfall pathtest SERVER_ABROAD_IP [TUNNEL_PORT]   (run it on the Iranian server)"
    ok() { printf '  \033[1;32m✔\033[0m %s\n' "$*"; }; no() { printf '  \033[1;31m✘\033[0m %s\n' "$*"; }
    tcp() { timeout 4 bash -c "exec 3<>/dev/tcp/$PT/$1" 2>/dev/null; }
    say "Testing the way from here to $PT …"
    P_ICMP=0; P_TCP=""; P_TLS=0
    if ping -c 2 -W 2 "$PT" >/dev/null 2>&1; then ok "ping"; P_ICMP=1; else no "ping (often closed; not a problem by itself)"; fi
    for p in 443 80 22 8443 2053 ${PTP}; do if tcp "$p"; then ok "TCP $p"; P_TCP="$P_TCP $p"; else no "TCP $p"; fi; done
    if command -v openssl >/dev/null && echo | timeout 6 openssl s_client -connect "$PT:443" -servername www.speedtest.net >/dev/null 2>&1; then ok "TLS on 443 (looks like a website)"; P_TLS=1; else no "TLS on 443"; fi
    T0=$(date +%s%N); tcp 443 && T1=$(date +%s%N) && echo "  time to connect: $(( (T1-T0)/1000000 )) ms"
    echo
    if [ -n "$P_TCP" ]; then
      say "Way out is open (TCP:$P_TCP)."
      echo "  Fastest: plain forward      vfall forward $PT --all"
      echo "  If a port gets filtered:    VFall's own tunnel with a TLS look (Panel › Tunnel), or GRE: vfall gre $PT --side iran"
    else
      say "Nothing gets out from this server to $PT."
      echo "  Use the reverse tunnel: the server abroad dials this one (Panel › Tunnel › Direction: abroad → Iran),"
      echo "  or a server abroad in another data centre."
    fi
    exit 0 ;;
  spoof-test) shift
    # can this data centre send a packet with a forged source IP, and does the other side get it that way?
    # that is the one thing «direct return» (letting downloads come straight from abroad, so the Iran server's
    # traffic drops ~90%) depends on — and it only works on some data centres. This just tests it between two
    # of your servers; it sends a handful of tiny test packets and changes nothing.
    [ "$(id -u)" = 0 ] || die "Run as root (raw sockets need it)."
    case "$(uname -m)" in x86_64|amd64) A=amd64 ;; aarch64|arm64) A=arm64 ;; *) die "Unsupported CPU: $(uname -m)" ;; esac
    SD=/usr/local/v2fall-relay; SB="$SD/vfall"
    if [ ! -x "$SB" ] || ! "$SB" version >/dev/null 2>&1; then
      mkdir -p "$SD"; chmod 700 "$SD"; say "Downloading VFall..."
      if curl -fL --connect-timeout 15 -o "$SB.new" "$TOOLS/vfall-server-linux-$A"; then chmod 755 "$SB.new" && mv -f "$SB.new" "$SB"
      else rm -f "$SB.new"; die "Could not download VFall (GitHub not reachable? vfall doctor checks why)."; fi
    fi
    if [ "${1:-}" = "" ]; then
      echo "On the FIRST server:   vfall spoof-test listen --port 2390"
      echo "On the SECOND server:  vfall spoof-test send --peer <FIRST-server-IP> --port 2390 --spoof auto"
      echo "Open UDP 2390 between the two servers first. Read the result on the LISTENER."
      exit 0
    fi
    exec "$SB" spoof-test "$@" ;;
  forward) shift; FTO="${1:-}"; [ $# -gt 0 ] && shift; FPORTS=""; FALL=0
    [ "$FTO" = off ] && { systemctl disable --now v2fall-forward 2>/dev/null || true; rm -f /etc/systemd/system/v2fall-forward.service /usr/local/sbin/v2fall-forward; say "Forwarding off."; exit 0; }
    while [ $# -gt 0 ]; do case "$1" in --ports) FPORTS="$2"; shift 2 ;; --all) FALL=1; shift ;; *) die "Unknown option $1" ;; esac; done
    [[ "$FTO" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || die "bash $0 forward SERVER_IP [--ports 443,8443 | --all]   (SERVER_IP: the server abroad, or 10.77.0.1 over GRE)"
    [ -n "$FPORTS" ] || [ "$FALL" = 1 ] || FPORTS="443,2053,2082,2083,2087,2096,8080,8388,8443,8444,24873,1194,51820"
    [ -z "$FPORTS" ] || [[ "$FPORTS" =~ ^[0-9]+(,[0-9]+)*$ ]] || die "--ports: numbers with commas"
    SSHP="$(ss -Htlnp 2>/dev/null | awk '/sshd/ {n=split($4,a,":"); print a[n]; exit}')"; SSHP="${SSHP:-22}"
    cat > /usr/local/sbin/v2fall-forward <<FWD
#!/bin/sh
# V2Fall: this Iranian server hands connections to $FTO (made by v2fall-vfall.sh forward)
sysctl -qw net.ipv4.ip_forward=1
iptables -t nat -N VF_FWD 2>/dev/null; iptables -t nat -F VF_FWD
iptables -t nat -C PREROUTING -j VF_FWD 2>/dev/null || iptables -t nat -A PREROUTING -j VF_FWD
iptables -t nat -C POSTROUTING -d $FTO -j MASQUERADE 2>/dev/null || iptables -t nat -A POSTROUTING -d $FTO -j MASQUERADE
FWD
    if [ "$FALL" = 1 ]; then
      for pr in tcp udp; do echo "iptables -t nat -A VF_FWD -p $pr -m multiport ! --dports $SSHP -j DNAT --to-destination $FTO" >> /usr/local/sbin/v2fall-forward; done
    else
      for pr in tcp udp; do echo "iptables -t nat -A VF_FWD -p $pr -m multiport --dports $FPORTS -j DNAT --to-destination $FTO" >> /usr/local/sbin/v2fall-forward; done
    fi
    chmod 755 /usr/local/sbin/v2fall-forward
    cat > /etc/systemd/system/v2fall-forward.service <<UNIT
[Unit]
Description=V2Fall forward to the server abroad
After=network-online.target
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/v2fall-forward
ExecStop=-/bin/sh -c 'iptables -t nat -F VF_FWD'
[Install]
WantedBy=multi-user.target
UNIT
    systemctl daemon-reload; systemctl enable v2fall-forward >/dev/null 2>&1; systemctl restart v2fall-forward || die "iptables refused (the lines above say why)"
    MYIP="$(curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || true)"
    say "✅ Connections on $( [ "$FALL" = 1 ] && echo "every port but SSH ($SSHP)" || echo "ports $FPORTS" ) go to $FTO."
    echo "In the panel (Hosts), add this server's IP${MYIP:+ ($MYIP)} as a «Direct / relay» host; users' links take it at their next update. Off: bash $0 forward off"
    exit 0 ;;
  gre) shift; PEER="${1:-}"; [ $# -gt 0 ] && shift; SIDE=""
    [ "$PEER" = off ] && { systemctl disable --now v2fall-gre 2>/dev/null || true; rm -f /etc/systemd/system/v2fall-gre.service /usr/local/sbin/v2fall-gre; ip link del vfgre 2>/dev/null || true; say "GRE off."; exit 0; }
    while [ $# -gt 0 ]; do case "$1" in --side) SIDE="$2"; shift 2 ;; *) die "Unknown option $1" ;; esac; done
    [[ "$PEER" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] && [[ "$SIDE" =~ ^(iran|abroad)$ ]] || die "bash $0 gre PEER_IP --side iran|abroad   (run it on both servers, each with the other's IP)"
    ME="$(ip -4 route get "$PEER" | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}')"
    [ "$SIDE" = abroad ] && LOC=10.77.0.1 || LOC=10.77.0.2
    cat > /usr/local/sbin/v2fall-gre <<GRE
#!/bin/sh
ip link del vfgre 2>/dev/null
ip tunnel add vfgre mode gre remote $PEER local $ME ttl 255
ip addr add $LOC/30 dev vfgre
ip link set vfgre mtu 1436 up
GRE
    chmod 755 /usr/local/sbin/v2fall-gre
    cat > /etc/systemd/system/v2fall-gre.service <<UNIT
[Unit]
Description=V2Fall GRE tunnel to $PEER
After=network-online.target
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/v2fall-gre
ExecStop=-/sbin/ip link del vfgre
[Install]
WantedBy=multi-user.target
UNIT
    systemctl daemon-reload; systemctl enable v2fall-gre >/dev/null 2>&1; systemctl restart v2fall-gre || die "The GRE tunnel did not come up"
    command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active" && ufw allow proto gre from "$PEER" >/dev/null 2>&1 || true
    say "✅ GRE up: this side is $LOC."
    if [ "$SIDE" = abroad ]; then echo "Now on the Iranian server: bash $0 gre $ME --side iran   then: bash $0 forward 10.77.0.1 --all"
    else ping -c 2 -W 2 10.77.0.1 >/dev/null 2>&1 && say "The server abroad answers over the tunnel." || echo "No answer from 10.77.0.1 yet: run the gre command abroad too (and allow GRE in its firewall)."; echo "Then: bash $0 forward 10.77.0.1 --all"; fi
    exit 0 ;;
  probe) shift; PPANEL=""; PKEY=""
    while [ $# -gt 0 ]; do case "$1" in --panel) PPANEL="$2"; shift 2 ;; --key) PKEY="$2"; shift 2 ;; off) PPANEL=off; shift ;; *) die "Unknown option $1" ;; esac; done
    if [ "$PPANEL" = off ]; then systemctl disable --now v2fall-probe 2>/dev/null || true; rm -f /etc/systemd/system/v2fall-probe.service; say "The probe is off."; exit 0; fi
    [[ "$PPANEL" =~ ^https?://[A-Za-z0-9.:/_-]+$ ]] && [[ "$PKEY" =~ ^[A-Za-z0-9_-]{20,}$ ]] || die "bash $0 probe --panel https://IP:PORT/PATH --key KEY   (both from the panel's «Reach from Iran» page)"
    mkdir -p "$DIR"
    case "$(uname -m)" in x86_64|amd64) A=amd64 ;; aarch64|arm64) A=arm64 ;; *) die "Unsupported CPU: $(uname -m)" ;; esac
    say "Downloading VFall..."
    curl -fL --connect-timeout 20 -o "$B.new" "$TOOLS/vfall-server-linux-$A" || die "Could not download VFall (is GitHub reachable from here?)"
    chmod 755 "$B.new" && mv -f "$B.new" "$B"
    cat > /etc/systemd/system/v2fall-probe.service <<UNIT
[Unit]
Description=V2Fall VFall probe (which paths open from this network)
After=network-online.target
[Service]
ExecStart=$B probe -panel $PPANEL -key $PKEY
Restart=always
RestartSec=30
[Install]
WantedBy=multi-user.target
UNIT
    chmod 600 /etc/systemd/system/v2fall-probe.service
    systemctl daemon-reload; systemctl enable --now v2fall-probe >/dev/null 2>&1; systemctl restart v2fall-probe; sleep 4
    journalctl -u v2fall-probe -n 3 --no-pager 2>/dev/null | tail -3 || true
    say "✅ The probe runs here; its results show on the panel within a few minutes. Off: bash $0 probe off"
    exit 0 ;;
  all) [ -s "$CONF" ] || die "VFall is not installed. Everything at once:  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh) --all"
    say "Adding every protocol this server lacks (a few minutes: the cores download)…"
    "$B" all-protocols -c "$CONF" || die "It did not work (the lines above say why)."
    systemctl restart v2fall-vfall 2>/dev/null || true; sleep 2
    say "✅ Done. Every user's subscription now carries them all. If your provider has a firewall of its own, open the ports above there too."
    exit 0 ;;
  tunnel) [ -s "$CONF" ] || die "VFall is not installed."
    # VFall's own Iran ⇄ abroad tunnel (no GRE, Rathole or other tools). On THIS server (abroad): the end that hands the
    # relay's connections to VFall's own ports. It prints the one command to run on the Iranian server.
    #   bash v2fall-vfall.sh tunnel [--look tls|ws|tcp] [--reverse IRAN_IP | --both IRAN_IP]
    #        set up (reverse: this server dials Iran; both: each side dials the other, whichever direction is open works)
    #   bash v2fall-vfall.sh tunnel add IRAN_IP                                  put the relay's address into every link
    #   bash v2fall-vfall.sh tunnel remove IRAN_IP     bash v2fall-vfall.sh tunnel off
    shift
    case "${1:-}" in
      off) systemctl disable --now v2fall-vfall-trunk 2>/dev/null || true; rm -f /etc/systemd/system/v2fall-vfall-trunk.service "$DIR/trunk.json"; systemctl daemon-reload 2>/dev/null || true; say "Tunnel end removed."; exit 0 ;;
      add|remove) IR="${2:-}"; [[ "$IR" =~ ^[0-9A-Za-z.:-]+$ ]] || die "bash $0 tunnel $1 IRAN_IP"
        python3 - "$CONF" "$DIR" "$1" "$IR" <<'PYEOF' || exit 1
import json, os, re, sys
conf, d, op, ir = sys.argv[1:]
c = json.load(open(conf)); pub = c.setdefault('public', {})
addrs = [a for a in (pub.get('addr') or '').split(',') if a]
if not addrs: sys.exit('No address in the config yet: run the install once.')
own, rel = addrs[0], addrs[1:]
rel = [a for a in rel if a.split(':')[0] != ir.split(':')[0]]
if op == 'add': rel.append(ir)
pub['addr'] = ','.join([own] + rel); json.dump(c, open(conf, 'w'), indent=1)
open(os.path.join(d, 'relays'), 'w').write(','.join(rel) + '\n') if rel else (os.path.exists(os.path.join(d, 'relays')) and os.remove(os.path.join(d, 'relays')))
op_path = os.path.join(d, 'opts')
o = open(op_path).read().split() if os.path.exists(op_path) else []
out, skip = [], False
for x in o:
    if skip: skip = False; continue
    if x == '--relay': skip = True; continue
    out.append(x)
if rel: out += ['--relay', ','.join(rel)]
open(op_path, 'w').write(' '.join(out) + '\n')
print('Addresses in the links: ' + pub['addr'])
PYEOF
        reload; say "Done: every user's subscription now carries it (V2Fall takes it at its next update)."; exit 0 ;;
    esac
    LOOK=tls; REV=""; BOTH=""
    while [ $# -gt 0 ]; do case "$1" in --look) LOOK="$2"; shift 2 ;; --reverse) REV="$2"; shift 2 ;; --both) REV="$2"; BOTH=1; shift 2 ;; *) die "Unknown option $1" ;; esac; done
    [[ "$LOOK" =~ ^(tls|ws|tcp|multi|auto|kcp)$ ]] || die "--look tls, ws, tcp, multi, auto or kcp"
    [ -z "$REV" ] || [[ "$REV" =~ ^[0-9A-Za-z.-]+$ ]] || die "--reverse IRAN_IP"
    [ "$LOOK" != ws ] || [ -z "$REV" ] || die "ws works only one way (Iran → abroad, through a CDN): leave out --reverse"
    eval "$(python3 - "$CONF" <<'PYEOF'
import json, sys
c = json.load(open(sys.argv[1]))
p = lambda a: (a or ':').rsplit(':', 1)[1]
print('RP=%s UP=%s QP=%s XP=%s SN=%s' % (p((c.get('reality') or {}).get('listen')), p(c.get('udp')), p((c.get('quic') or {}).get('listen')), p(c.get('raw')), ((c.get('reality') or {}).get('sni') or ['www.speedtest.net'])[0]))
PYEOF
)"
    TP="$( [ -s "$DIR/trunkport" ] && cat "$DIR/trunkport" || (echo $((20000 + RANDOM % 20000)) | tee "$DIR/trunkport") )"
    [ -s "$DIR/trunkkey" ] || (umask 077; "$B" token > "$DIR/trunkkey")
    TK="$(cat "$DIR/trunkkey")"; WP="/$(head -c 9 /dev/urandom | base64 | tr -dc 'a-zA-Z0-9' | head -c 10)"
    [ -s "$DIR/trunkpath" ] && WP="$(cat "$DIR/trunkpath")" || echo "$WP" > "$DIR/trunkpath"
    PORTS="$RP/tcp"; [ -n "$UP" ] && PORTS="$RP"; [ -n "$QP" ] && PORTS="$PORTS,$QP/udp"; [ -n "$XP" ] && PORTS="$PORTS,$XP/tcp"
    (umask 077; python3 - "$DIR/trunk.json" "$TK" "$LOOK" "$TP" "$REV" "$SN" "$WP" "$RP $UP $QP $XP" "$BOTH" <<'PYEOF'
import json, sys
p, key, look, tp, rev, sni, wp, ports, both = sys.argv[1:]
c = {'key': key, 'look': look, 'sni': sni, 'ws_path': wp, 'allow': sorted({int(x) for x in ports.split() if x})}
if rev: c.update(mode='both' if both else 'reverse', relays=['%s:%s' % (rev, tp)])
if not rev or both: c['listen'] = ':' + tp
json.dump(c, open(p, 'w'), indent=1)
PYEOF
)
    svc v2fall-vfall-trunk "$B trunk -c $DIR/trunk.json"
    [ -n "$REV" ] && [ -z "$BOTH" ] || fwopen "$TP/tcp"
    { [ "$LOOK" != multi ] && [ "$LOOK" != auto ]; } || { [ -n "$REV" ] && [ -z "$BOTH" ]; } || fwopen "$((TP+1))/tcp"
    { [ "$LOOK" != auto ] && [ "$LOOK" != kcp ]; } || { [ -n "$REV" ] && [ -z "$BOTH" ]; } || fwopen "$TP/udp"
    sleep 1; systemctl is-active --quiet v2fall-vfall-trunk || { journalctl -u v2fall-vfall-trunk -n 10 --no-pager | tail -10; die "The tunnel end did not start."; }
    IP="$(myip | cut -d, -f1)"
    say "✅ This end of the tunnel is ready ($LOOK$( [ -n "$REV" ] && echo ", reverse: this server dials $REV" ))."
    echo "Now run this on the IRANIAN server (as root):"
    echo
    if [ "$LOOK" = ws ]; then
      echo "  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh) relay --server CDN_NAME:443 --look ws --ws-path $WP --key $TK --ports $PORTS"
      echo
      echo "(ws goes through Cloudflare: a name on the CDN with the orange cloud, its origin port set to $TP on this server.)"
    elif [ -n "$BOTH" ]; then
      echo "  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh) relay --server $IP:$TP --reverse $TP --look $LOOK --sni $SN --key $TK --ports $PORTS"
    elif [ -n "$REV" ]; then
      echo "  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh) relay --reverse $TP --look $LOOK --sni $SN --key $TK --ports $PORTS"
    else
      echo "  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh) relay --server $IP:$TP --look $LOOK --sni $SN --key $TK --ports $PORTS"
    fi
    echo
    echo "Then, back here:  bash $0 tunnel add IRAN_IP     (every user's link then has the Iranian address too)"
    exit 0 ;;
  anytunnel)
    # VFall's tunnel for ANY panel (Marzban, PasarGuard, Marzneshin, 3x-ui, Hiddify, a plain Xray…): on the server
    # ABROAD, the end that hands the Iranian relay's connections to the panel's own inbound ports. Nothing of the panel
    # is touched; VFall itself is not installed.
    #   bash v2fall-vfall.sh anytunnel --ports 443,8443,2053/udp [--look multi|tls|tcp] [--both IRAN_IP | --reverse IRAN_IP]
    #   bash v2fall-vfall.sh anytunnel off
    shift
    TD=/usr/local/v2fall-trunk; TB="$TD/vfall"
    if [ "${1:-}" = off ]; then systemctl disable --now v2fall-anytrunk 2>/dev/null || true; rm -rf "$TD" /etc/systemd/system/v2fall-anytrunk.service; systemctl daemon-reload 2>/dev/null || true; say "Tunnel end removed."; exit 0; fi
    [ "$(id -u)" = 0 ] || die "Run as root."
    LOOK=multi; REV=""; BOTH=""; APORTS=""
    while [ $# -gt 0 ]; do case "$1" in --ports) APORTS="$2"; shift 2 ;; --look) LOOK="$2"; shift 2 ;; --reverse) REV="$2"; shift 2 ;; --both) REV="$2"; BOTH=1; shift 2 ;; *) die "Unknown option $1" ;; esac; done
    [[ "$APORTS" =~ ^[0-9]{1,5}(/(tcp|udp))?(,[0-9]{1,5}(/(tcp|udp))?)*$ ]] || die "--ports: the panel's inbound ports, like 443,8443,2053/udp   (Marzban/PasarGuard: Inbounds; 3x-ui: each inbound's port)"
    [[ "$LOOK" =~ ^(tls|tcp|multi)$ ]] || die "--look multi, tls or tcp"
    [ -z "$REV" ] || [[ "$REV" =~ ^[0-9A-Za-z.-]+$ ]] || die "--reverse IRAN_IP"
    case "$(uname -m)" in x86_64|amd64) A=amd64 ;; aarch64|arm64) A=arm64 ;; *) die "Unsupported CPU: $(uname -m)" ;; esac
    command -v python3 >/dev/null || { apt-get update -qq && apt-get install -y -qq python3; } || die "Please install python3"
    mkdir -p "$TD"; chmod 700 "$TD"
    say "Downloading VFall's tunnel..."
    if curl -fL --connect-timeout 15 -o "$TB.new" "$TOOLS/vfall-server-linux-$A"; then chmod 755 "$TB.new" && mv -f "$TB.new" "$TB"
    elif [ -x "$TB" ]; then rm -f "$TB.new"; else rm -f "$TB.new"; die "Could not download VFall from GitHub."; fi
    [ -s "$TD/key" ] || (umask 077; "$TB" token > "$TD/key"); TK="$(cat "$TD/key")"
    TP="$( [ -s "$TD/port" ] && cat "$TD/port" || (echo $((20000 + RANDOM % 20000)) | tee "$TD/port") )"
    (umask 077; python3 - "$TD/trunk.json" "$TK" "$LOOK" "$TP" "$REV" "$APORTS" "$BOTH" <<'PYEOF'
import json, sys
p, key, look, tp, rev, ports, both = sys.argv[1:]
c = {'key': key, 'look': look, 'sni': 'www.speedtest.net', 'allow': sorted({int(x.split('/')[0]) for x in ports.split(',')})}
if rev: c.update(mode='both' if both else 'reverse', relays=['%s:%s' % (rev, tp)])
if not rev or both: c['listen'] = ':' + tp
json.dump(c, open(p, 'w'), indent=1)
PYEOF
)
    DIR="$TD"; B="$TB"; svc v2fall-anytrunk "$TB trunk -c $TD/trunk.json"
    if [ -z "$REV" ] || [ -n "$BOTH" ]; then fwopen "$TP/tcp"; [ "$LOOK" != multi ] || fwopen "$((TP+1))/tcp"; fi
    sleep 2; systemctl is-active --quiet v2fall-anytrunk || { journalctl -u v2fall-anytrunk -n 10 --no-pager | tail -10; die "The tunnel end did not start."; }
    IP="$(curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || ip -4 route get 1.1.1.1 | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}')"
    say "✅ The tunnel end is ready ($LOOK$( [ -n "$REV" ] && echo ", this server also dials $REV" ))."
    echo "Now on the IRANIAN server (as root):"; echo
    if [ -n "$BOTH" ]; then R="--server $IP:$TP --reverse $TP"; elif [ -n "$REV" ]; then R="--reverse $TP"; else R="--server $IP:$TP"; fi
    echo "  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh) relay $R --look $LOOK --key $TK --ports $APORTS"
    echo
    echo "Last, in your panel's host settings put the Iranian server's IP as the address (Marzban/PasarGuard: Hosts;"
    echo "3x-ui: the inbound's external address), so the users' links point to Iran. Remove:  … anytunnel off"
    exit 0 ;;
  relay)
    # the IRANIAN side of VFall's own tunnel: users connect here, it carries them to the server abroad. Nothing else
    # of VFall is installed here.   bash v2fall-vfall.sh relay off | relay stats
    shift
    RD=/usr/local/v2fall-relay; RB="$RD/vfall"
    case "${1:-}" in
      off) systemctl disable --now v2fall-relay 2>/dev/null || true; rm -rf "$RD" /etc/systemd/system/v2fall-relay.service; systemctl daemon-reload 2>/dev/null || true; say "Relay removed."; exit 0 ;;
      stats) "$RB" relay-stats -c "$RD/relay.json"; exit 0 ;;
    esac
    [ "$(id -u)" = 0 ] || die "Run as root."
    SRV=""; LOOK=tls; KEY=""; PORTS=""; REVP=""; RSNI=""; WSP=""; WSA=""; POOL=0; KNOCK=""; PRESET=""
    while [ $# -gt 0 ]; do case "$1" in
      --server) SRV="$2"; shift 2 ;; --look) LOOK="$2"; shift 2 ;; --key) KEY="$2"; shift 2 ;; --ports) PORTS="$2"; shift 2 ;;
      --reverse) REVP="$2"; shift 2 ;; --sni) RSNI="$2"; shift 2 ;; --ws-path) WSP="$2"; shift 2 ;; --ws-ip) WSA="$2"; shift 2 ;; --pool) POOL="$2"; shift 2 ;;
      --knock) KNOCK="$2"; shift 2 ;; --preset) PRESET="$2"; shift 2 ;;
      *) die "Unknown option $1" ;; esac; done
    [[ "$KEY" =~ ^[A-Za-z0-9_-]{16,64}$ ]] || die "--key is missing (copy the whole command the server printed)"
    [[ "$PORTS" =~ ^[0-9]{1,5}(:[0-9]{1,5})?(/(tcp|udp))?(,[0-9]{1,5}(:[0-9]{1,5})?(/(tcp|udp))?)*$ ]] || die "--ports like 443,31744/udp,24873/tcp   (a port taken here by another tunnel? 2443:443 = users connect to 2443 here, it goes to 443 there)"
    [[ "$LOOK" =~ ^(tls|ws|tcp|multi|auto|kcp)$ ]] || die "--look tls, ws, tcp, multi, auto or kcp"
    [[ "$POOL" =~ ^[0-9]{1,2}$ ]] || die "--pool 1..32"
    [ -z "$KNOCK" ] || [[ "$KNOCK" =~ ^[0-9]{1,5}:[A-Za-z0-9_-]{8,128}$ ]] || die "--knock PORT:KEY (copy the whole command the panel printed)"
    [ -z "$PRESET" ] || [[ "$PRESET" =~ ^(balance|turbo|steady|light)$ ]] || die "--preset balance, turbo, steady or light"
    [ -z "$REVP" ] || [[ "$REVP" =~ ^[0-9]{1,5}$ ]] || die "--reverse PORT"
    [ -z "$SRV" ] || [[ "$SRV" =~ ^[0-9A-Za-z.-]+:[0-9]{1,5}$ ]] || die "--server HOST:PORT"
    [ -n "$SRV$REVP" ] || die "--server HOST:PORT and/or --reverse PORT"
    case "$(uname -m)" in x86_64|amd64) A=amd64 ;; aarch64|arm64) A=arm64 ;; *) die "Unsupported CPU: $(uname -m)" ;; esac
    command -v python3 >/dev/null || { apt-get update -qq && apt-get install -y -qq python3; } || die "Please install python3"
    # nothing already running is touched: a port in use stops here
    for x in ${PORTS//,/ }; do pn="${x%%/*}"; pn="${pn%%:*}"; pr="${x#*/}"; [ "$pr" = "$x" ] && pr=both
      if ! systemctl is-active --quiet v2fall-relay 2>/dev/null; then
        [ "$pr" = udp ] || ! ss -Hltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]$pn\$" || die "TCP port $pn is already in use on this server (another tunnel?). Keep both: take another port here, e.g. --ports 2$pn:$pn (users then use port 2$pn with this server's IP: in the panel's Hosts write IRAN_IP:2$pn)."
      fi; done
    mkdir -p "$RD"; chmod 700 "$RD"
    say "Downloading VFall..."
    if curl -fL --connect-timeout 15 -o "$RB.new" "$TOOLS/vfall-server-linux-$A"; then chmod 755 "$RB.new" && mv -f "$RB.new" "$RB"
    elif [ -x "$RB" ] && "$RB" version >/dev/null 2>&1; then rm -f "$RB.new"; say "GitHub is not reachable from here: using the VFall already in $RB."
    else rm -f "$RB.new"; die "Could not download VFall (GitHub not reachable from this server? Upload vfall-server-linux-$A to $RB yourself and run again.)"; fi
    (umask 077; python3 - "$RD/relay.json" "$KEY" "$LOOK" "$SRV" "$REVP" "$RSNI" "$WSP" "$WSA" "$POOL" "$PORTS" "$KNOCK" "$PRESET" <<'PYEOF'
import json, sys
p, key, look, srv, revp, sni, wsp, wsa, pool, ports, knock, preset = sys.argv[1:]
c = {'key': key, 'look': look, 'ports': []}
if int(pool): c['pool'] = int(pool)
if knock: c['knock'] = knock
if preset and preset != 'balance': c['preset'] = preset
for x in ports.split(','):
    n, _, pr = x.partition('/')
    n, _, to = n.partition(':')
    e = {'port': int(n)}
    if to and int(to) != int(n): e['to'] = int(to)
    if pr: e['proto'] = pr
    c['ports'].append(e)
if revp: c.update(mode='both' if srv else 'reverse', trunk_listen=':' + revp)
if srv: c['server'] = srv
if sni: c['sni'] = sni
if wsp: c['ws_path'] = wsp
if wsa: c['ws_addr'] = wsa
json.dump(c, open(p, 'w'), indent=1)
PYEOF
)
    DIR="$RD"; svc v2fall-relay "$RB relay -c $RD/relay.json"
    for x in ${PORTS//,/ }; do pn="${x%%/*}"; pn="${pn%%:*}"; pr="${x#*/}"; [ "$pr" = "$x" ] && fwopen "$pn/tcp" "$pn/udp" || fwopen "$pn/$pr"; done
    [ -z "$REVP" ] || fwopen "$REVP/tcp"
    [ -z "$REVP" ] || { [ "$LOOK" != multi ] && [ "$LOOK" != auto ]; } || fwopen "$((REVP+1))/tcp"
    [ -z "$REVP" ] || { [ "$LOOK" != auto ] && [ "$LOOK" != kcp ]; } || fwopen "$REVP/udp"   # auto: QUIC, kcp: KCP — UDP at the same port
    sleep 4
    systemctl is-active --quiet v2fall-relay || { journalctl -u v2fall-relay -n 10 --no-pager | tail -10; die "The relay did not start."; }
    journalctl -u v2fall-relay -n 6 --no-pager 2>/dev/null | tail -6 || true
    MYIP="$(curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || ip -4 route get 1.1.1.1 | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}')"
    say "✅ Relay is up. On the server abroad run:  bash v2fall-vfall.sh tunnel add $MYIP"
    echo "Traffic through it:  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh) relay stats      Remove:  … relay off"
    exit 0 ;;
  panel) [ -s "$CONF" ] || die "VFall is not installed. Install first:  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh)"
    # the web panel (users, nodes, hosts, inbounds, tunnel…) inside VFall itself, on its own TLS port and a long random
    # address; nobody without the address sees anything but nginx's 404
    #   panel [on] [--port 2087] [--cert FILE --key FILE]   panel url   panel pass   panel 2fa-off   panel off
    shift; OP="${1:-on}"; [ $# -gt 0 ] && shift
    [ "$OP" = login ] && OP=url
    MYPASS=""; if [ "$OP" = pass ] && [ $# -gt 0 ] && [ "${1#--}" = "$1" ]; then MYPASS="$1"; shift; fi
    [ -z "$MYPASS" ] || [ ${#MYPASS} -ge 8 ] || die "The password needs 8 characters or more."
    PPORT=""; PCERT=""; PKEY=""
    if [ "$OP" = port ]; then PPORT="${1:-}"; [ $# -gt 0 ] && shift; [ -n "$PPORT" ] || die "vfall panel port NEW_PORT"; fi
    while [ $# -gt 0 ]; do case "$1" in --port) PPORT="$2"; shift 2 ;; --cert) PCERT="$2"; shift 2 ;; --key) PKEY="$2"; shift 2 ;; *) die "Unknown option $1" ;; esac; done
    [ -z "$PPORT" ] || [[ "$PPORT" =~ ^[0-9]{2,5}$ ]] || die "--port: a number"
    case "$OP" in on|url|pass|2fa-off|off|open|port|path) ;; *) die "bash $0 panel [on|url|login|pass [NEW_PASSWORD]|port NEW_PORT|path|2fa-off|open|off]" ;; esac
    PASS=""; [ "$OP" = on ] || [ "$OP" = pass ] && PASS="$(head -c 12 /dev/urandom | base64 | tr -dc 'a-zA-Z0-9' | head -c 14)"
    [ -z "$MYPASS" ] || PASS="$MYPASS"
    HASH=""; [ -n "$PASS" ] && HASH="$(printf '%s\n' "$PASS" | "$B" panel-hash)"
    OUT="$(python3 - "$CONF" "$OP" "$PPORT" "$PCERT" "$PKEY" "$HASH" "$("$B" token)$("$B" token)" "$("$B" token)" <<'PYEOF'
import json, os, random, sys
conf, op, port, cert, key, h, path, secret = sys.argv[1:]
c = json.load(open(conf)); p = c.get('panel')
if op == 'off':
    c.pop('panel', None); json.dump(c, open(conf, 'w'), indent=1); print('off'); sys.exit()
if op != 'on' and not p: sys.exit('The panel is off: bash v2fall-vfall.sh panel on')
fresh = not p
if not p:
    p = {'listen': ':' + (port or str(random.randint(20000, 60000))), 'path': '/' + path[:24], 'secret': secret, 'admins': []}
if port: p['listen'] = ':' + port
if cert and key: p['cert'], p['key'] = cert, key
adm = p.setdefault('admins', [])
main = next((a for a in adm if a.get('sudo')), None)
if op == 'on' and main and not fresh: h = ''  # on again: the password stays (panel pass gives a new one)
if h:
    if main: main['hash'] = h
    else: adm.insert(0, {'user': 'admin', 'hash': h, 'sudo': True}); main = adm[0]
if op == '2fa-off' and main: main.pop('totp', None)
if op == 'open': p.pop('allow_ips', None)  # locked out by the address allowlist
if op == 'path': p['path'] = '/' + path[:24]  # a new secret address; the old one stops working
c['panel'] = p; json.dump(c, open(conf, 'w'), indent=1)
print('%s %s %s %s' % (p['listen'].rsplit(':', 1)[1], p['path'], main['user'] if main else 'admin', 'new' if h else 'same'))
PYEOF
)" || exit 1
    chmod 600 "$CONF"
    if [ "$OUT" = off ]; then systemctl restart v2fall-vfall 2>/dev/null || true; say "Panel off."; exit 0; fi
    read -r PP PPATH PUSER PNEW <<< "$OUT"
    [ "$OP" = on ] && [ ! -e "$DIR/.panel-counted" ] && { counted vfall-panel; touch "$DIR/.panel-counted"; }
    [ "$PNEW" = new ] || PASS=""
    case "$OP" in
      on) fwopen "$PP/tcp"; systemctl restart v2fall-vfall 2>/dev/null || true; sleep 2 ;;
      pass) reload ;;
      2fa-off) reload; say "2FA of $PUSER is off." ;;
      open) reload; say "The panel answers every address again." ;;
      path) reload; say "New panel address (the old one no longer works):" ;;
    esac
    # a new port only takes once the panel listens again: open it and restart, whatever the command was
    if [ -n "$PPORT" ] && [ "$OP" != on ]; then fwopen "$PP/tcp"; systemctl restart v2fall-vfall 2>/dev/null || true; sleep 2; say "Panel moved to port $PP."; fi
    H="$(myip | cut -d, -f1)"; [ -z "$PCERT" ] || H="YOUR_DOMAIN"
    shortcmd
    say "Panel:  https://$H:$PP$PPATH"
    [ "$OP" = url ] || [ "$OP" = on ] && { echo "Open it on your phone with this QR:"; qr "https://$H:$PP$PPATH"; }
    echo "(Open exactly this address, with https:// and the port; the IP alone shows nothing. Later: vfall panel url)"
    if [ -n "$PASS" ]; then
      printf '\n\033[1;33m┌──────────────────────────────────────────┐\n│  User:      %-29s│\n│  Password:  %-29s│\n└──────────────────────────────────────────┘\033[0m\n' "$PUSER" "$PASS"
      echo "Write the password down now: it is not shown again. Forgot it later?  vfall panel pass   (a new one)"
      echo "Your own password instead:  vfall panel pass YOUR_PASSWORD   (8+ characters)"
      echo "(Keep the address secret: it is the panel's lock too.)"
    else
      echo "User:   $PUSER   (password unchanged. Forgot it?  vfall panel pass   gives a new one; vfall panel pass YOUR_PASSWORD sets yours)"
    fi
    [ -z "$PCERT" ] && echo "The browser warns about the certificate the first time (it is this server's own): choose «Advanced › Proceed». With a domain: panel on --cert /path/fullchain.pem --key /path/privkey.pem"
    exit 0 ;;
  node) [ -s "$CONF" ] || die "Install VFall here first:  bash <(curl -fsSL $TOOLS/v2fall-vfall.sh)   then run this again."
    # this server becomes a node of a VFall panel on another server: its users come from there
    [ "${2:-}" = off ] && { python3 -c 'import json,sys; c=json.load(open(sys.argv[1])); c.pop("node",None); json.dump(c,open(sys.argv[1],"w"),indent=1)' "$CONF"; reload; say "Not a node any more."; exit 0; }
    NK="$(python3 -c 'import json,sys; print((json.load(open(sys.argv[1])).get("node") or {}).get("key",""))' "$CONF")"
    [ -n "$NK" ] || { NK="$("$B" token)$("$B" token)"; python3 - "$CONF" "$NK" <<'PYEOF'
import json, sys
c = json.load(open(sys.argv[1])); c['node'] = {'key': sys.argv[2]}; json.dump(c, open(sys.argv[1], 'w'), indent=1)
PYEOF
      systemctl restart v2fall-vfall 2>/dev/null || true; sleep 2; }
    RP="$(python3 -c 'import json,sys; print((json.load(open(sys.argv[1])).get("raw") or ":").rsplit(":",1)[1])' "$CONF")"
    [ -n "$RP" ] || die "This server has no raw port; run the install again."
    fwopen "$RP/tcp"
    # node --join PANEL_ADDRESS --key API_KEY [--name NAME]: it adds itself to the panel (an API key from API keys)
    if [ "${2:-}" = --join ]; then
      JU="${3:-}"; JK=""; JT=""; JR=0; JN="$(hostname -s 2>/dev/null || echo node)"; shift 3 || true
      while [ $# -gt 0 ]; do case "$1" in --key) JK="$2"; shift 2 ;; --token) JT="$2"; shift 2 ;; --name) JN="$2"; shift 2 ;; --reverse) JR=1; shift ;; *) shift ;; esac; done
      # a one-time join command from the panel (Nodes › New node › install command): good for 15 minutes, one use;
      # --reverse: this server calls the panel (behind NAT / no open port), the panel never connects here
      if [ -n "$JT" ]; then
        [ -n "$JU" ] || die "node --join https://PANEL:PORT/PATH --token vfj_… [--name de1] [--reverse]"
        BODY="$(printf '{"token":"%s","api":"http://%s:%s","key":"%s"}' "$JT" "$(myip | cut -d, -f1)" "$RP" "$NK")"
        ANS="$(curl -sSk --max-time 30 -H 'Content-Type: application/json' -d "$BODY" "${JU%/}/join" || true)"
        printf '%s' "$ANS" | grep -q '"ok":true' || die "The panel did not accept it: $(printf '%s' "$ANS" | sed -E 's/.*"error":"([^"]*)".*/\1/' | head -c 200)"
        NAME="$(printf '%s' "$ANS" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("name",""))')"
        if [ "$JR" = 1 ]; then
          MASTER="$(printf '%s' "$ANS" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("master",""))')"
          [ -n "$MASTER" ] || die "The panel has no raw port to call; run its install again."
          python3 - "$CONF" "$MASTER" "$NAME" <<'PYEOF'
import json, sys
c = json.load(open(sys.argv[1])); n = c.get('node') or {}; n['master'] = sys.argv[2]; n['name'] = sys.argv[3]; c['node'] = n
json.dump(c, open(sys.argv[1], 'w'), indent=1)
PYEOF
          systemctl restart v2fall-vfall 2>/dev/null || true
          say "This server is now the reverse node «$NAME»: it calls the panel ($MASTER); nothing has to reach it. Users arrive within a minute."
        else
          say "This server is now the node «$NAME» of the panel; users arrive within a minute."
        fi
        exit 0
      fi
      [ -n "$JU" ] && [ -n "$JK" ] || die "node --join https://PANEL:PORT/PATH --key vfk_… [--name de1]   (or --token vfj_… from the panel's install command)"
      JN="$(printf '%s' "$JN" | tr -c 'A-Za-z0-9_.-' '-' | cut -c1-32)"
      BODY="$(printf '{"name":"%s","api":"http://%s:%s","key":"%s","cores":true}' "$JN" "$(myip | cut -d, -f1)" "$RP" "$NK")"
      if curl -fsSk --max-time 30 -H "Authorization: Bearer $JK" -H 'Content-Type: application/json' -d "$BODY" "${JU%/}/api/nodes" >/dev/null; then
        say "This server is now the node «$JN» of the panel; users arrive within a minute."
      else
        die "The panel did not accept it: check the address and that the API key belongs to an admin with the Nodes permission."
      fi
      exit 0
    fi
    say "This server is ready to be a node. In the panel: Servers › Nodes › New node:"
    echo "  API address:  http://$(myip | cut -d, -f1):$RP"
    echo "  Node key:     $NK"
    exit 0 ;;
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
  restore) # the backup «vfall uninstall» left in /root: the same users, settings and panel on a fresh install
    F="${2:-}"; [ -n "$F" ] || F="$(ls -1t /root/vfall-backup-*.tar.gz 2>/dev/null | head -1)"
    [ -n "$F" ] && [ -f "$F" ] || die "vfall restore /root/vfall-backup-….tar.gz"
    [ -s "$CONF" ] || die "Install VFall first, then run this again."
    tar tzf "$F" 2>/dev/null | grep -q '^\./server\.json$' || die "$F is not a VFall backup."
    systemctl stop v2fall-vfall 2>/dev/null || true
    cp -f "$CONF" "$CONF.before-restore" 2>/dev/null || true
    tar xzf "$F" -C "$DIR" || die "Could not unpack $F"
    chmod 600 "$CONF"; systemctl restart v2fall-vfall 2>/dev/null || true; sleep 2
    say "Restored from $F: users, settings and the panel are back."; echo "The panel's address:  vfall panel url"; exit 0 ;;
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
if os.path.isfile(src): xui, src = [src], 'xui'  # a 3x-ui / x-ui backup file (x-ui.db), e.g. uploaded from the panel
mz = [x for x in ('/var/lib/marzban/db.sqlite3', '/var/lib/marzban/db.sqlite', '/var/lib/pasarguard/db.sqlite3', '/var/lib/pasarguard/db.sqlite', '/var/lib/marzneshin/db.sqlite3', '/var/lib/marzneshin/db.sqlite') if os.path.exists(x)]
d = os.path.dirname(conf)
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
            used = traf.get(x.get('email'), 0); left = total - used if total > 0 else 0
            if total > 0 and left <= 0: continue
            hold = 0
            if exp < 0: hold, exp = max(1, round(-exp / 86400000)), 0  # 3x-ui: days that start at the first connection
            found.append((x.get('email') or x.get('id'), left, int(exp / 1000) if exp > 0 else -hold, int(x.get('limitIp') or 0), x.get('subId') or '', total, used))
    # the panel's subscription settings: «takeover-sub» later answers the same addresses from VFall
    try:
        st = dict(db.execute("SELECT key, value FROM settings WHERE key IN ('subEnable','subPort','subPath','subCertFile','subKeyFile','subDomain')").fetchall())
        if st: json.dump(st, open(os.path.join(d, 'oldsub.json'), 'w'))
    except Exception: pass
# MySQL / MariaDB (Marzban, PasarGuard, Marzneshin in docker): from «import mysql://user:pass@host:port/db», or the
# panel's own .env; read with the mysql client, here or inside the database's container
my = None
if src.startswith('mysql://') or src.startswith('mariadb://'): my = src
elif src in ('auto', 'marzban', 'pasarguard', 'marzneshin') and not mz:
    for env in ('/opt/marzban/.env', '/opt/pasarguard/.env', '/etc/opt/marzneshin/.env', '/opt/marzneshin/.env'):
        if os.path.exists(env):
            for line in open(env, errors='ignore'):
                m = re.match(r'\s*SQLALCHEMY_DATABASE_URL\s*=\s*["\']?([^"\'\s]+)', line)
                if m and ('mysql' in m.group(1) or 'mariadb' in m.group(1)): my = m.group(1)
            if my: break
class MyDB:
    def __init__(self, url):
        from urllib.parse import urlparse, unquote
        u = urlparse(re.sub(r'^[a-z]+(\+[a-z]+)?://', 'mysql://', url))
        self.a = ['-u', unquote(u.username or 'root'), '-p' + unquote(u.password or ''), '-h', u.hostname or '127.0.0.1', '-P', str(u.port or 3306), (u.path or '/').strip('/'), '-B', '-N', '-e']
        self.pre = []
        if subprocess.run(['sh', '-c', 'command -v mysql'], capture_output=True).returncode != 0:
            ids = subprocess.run(['sh', '-c', "docker ps --format '{{.Names}} {{.Image}}' 2>/dev/null | grep -Ei 'mysql|mariadb' | head -1 | cut -d' ' -f1"], capture_output=True, text=True).stdout.strip()
            if not ids: sys.exit('MySQL: no mysql client here and no database container found. apt install mysql-client, then run again.')
            self.pre = ['docker', 'exec', '-i', ids]; self.a[4] = '127.0.0.1'
    def execute(self, sql):
        r = subprocess.run(self.pre + ['mysql'] + self.a + [sql], capture_output=True, text=True)
        if r.returncode != 0: sys.exit('MySQL: ' + r.stderr.strip()[-300:])
        return [tuple(None if x == 'NULL' else x for x in l.split('\t')) for l in r.stdout.splitlines()]
if (mz or my) and src in ('auto', 'marzban', 'pasarguard', 'marzneshin') + ((my,) if my else ()) and not found:
    # Marzban and the panels made from it (PasarGuard, Marzneshin): the columns are read by name, dates as numbers or text
    import datetime
    if my:
        db = MyDB(my); cols = [r[0] for r in db.execute('SHOW COLUMNS FROM users')]
    else:
        db = sqlite3.connect('file:' + mz[0] + '?mode=ro', uri=True); cols = [r[1] for r in db.execute('PRAGMA table_info(users)')]
    pick = lambda *ns: next((n for n in ns if n in cols), None)
    cu, cl, ce, cus, cs = pick('username'), pick('data_limit'), pick('expire', 'expire_date'), pick('used_traffic'), pick('status', 'enabled', 'activated')
    ch = pick('on_hold_expire_duration')
    def ts(v):
        if not v: return 0
        if isinstance(v, (int, float)): return int(v)
        try: return int(datetime.datetime.fromisoformat(str(v).replace('Z', '+00:00')).replace(tzinfo=datetime.timezone.utc).timestamp())
        except Exception: return 0
    for row in db.execute('SELECT %s, %s, %s, %s, %s, %s FROM users' % (cu, cl or 'NULL', ce or 'NULL', cus or 'NULL', cs or "'active'", ch or 'NULL')):
        name, lim, exp, used, st, hold = row
        if str(st) not in ('active', 'on_hold', '1', 'True', 'true'): continue
        lim, used = int(float(lim or 0)), int(float(used or 0))
        exp = ts(int(float(exp)) if str(exp or '').replace('.', '', 1).isdigit() else exp)
        if exp and exp < now: continue
        left = lim - used if lim else 0
        if lim and left <= 0: continue
        if str(st) == 'on_hold' and hold and not exp: exp = -max(1, round(int(float(hold)) / 86400))  # days that start at the first connection
        found.append((name, left, exp, 0, '', lim, used))
if not found: sys.exit('No active users found in 3x-ui / x-ui / Marzban / PasarGuard / Marzneshin on this server (MySQL: bash v2fall-vfall.sh import mysql://user:pass@127.0.0.1:3306/marzban).')
seen = set(); out = []; usedmap = {}
for name, left, exp, dev, subid, total, used in found:
    if name in seen: continue  # one client in several inbounds of 3x-ui
    seen.add(name); k, t = keyed(); u = {'name': clean(name), 'key': k, 'token': t}
    # the plan's whole data, and what was used there becomes this user's usage (import-used.json, read by VFall)
    if total > 0: u['quota'] = int(total)
    elif left > 0: u['quota'] = int(left)
    if used and total > 0: usedmap[u['name']] = int(used)
    if exp > 0: u['expire'] = exp
    if exp < 0: u['hold_days'] = -exp
    if dev > 0: u['devices'] = dev
    if subid and len(str(subid)) >= 10: u['alias'] = [str(subid)]  # the old subscription address keeps working
    c['users'].append(u); out.append(u['name'])
json.dump(c, open(conf, 'w'), indent=1)
if usedmap: json.dump(usedmap, open(os.path.join(d, 'import-used.json'), 'w'))
print(f'Imported {len(out)} users: ' + ', '.join(out[:30]) + (' …' if len(out) > 30 else ''))
PYEOF
    reload; sleep 1
    say "Each user's new subscription address (send it to them; their old one keeps working while the panel runs):"
    "$B" users -c "$CONF" | grep -v -E "^me " || true
    [ -s "$DIR/oldsub.json" ] && say "3x-ui users can also keep their OLD subscription address: bash $0 takeover-sub   (their apps then get VFall at the next update)"
    exit 0 ;;
  takeover-sub) [ -s "$CONF" ] || die "VFall is not installed."
    # the old 3x-ui subscription addresses answered by VFall: the panel's subscription server is turned off, VFall
    # listens on its port (with its certificate), and every imported user's app gets VFall at its next update.
    # «takeover-sub off» gives the port back to the panel.
    [ -s "$DIR/oldsub.json" ] || die "Run «import» first (from 3x-ui)."
    MODE="${2:-on}"
    XDB=""; for x in /etc/x-ui/x-ui.db /usr/local/x-ui/bin/x-ui.db /etc/3x-ui/x-ui.db; do [ -f "$x" ] && { XDB="$x"; break; }; done
    python3 - "$CONF" "$DIR/oldsub.json" "$MODE" "$XDB" <<'PYEOF' || exit 1
import json, sqlite3, sys
conf, old, mode, xdb = sys.argv[1:]
c = json.load(open(conf)); o = json.load(open(old))
port = str(o.get('subPort') or '2096')
if mode == 'off': c.pop('sub_ports', None)
else:
    sp = {'listen': ':' + port}
    if o.get('subCertFile') and o.get('subKeyFile'): sp.update(cert=o['subCertFile'], key=o['subKeyFile'])
    c['sub_ports'] = [sp]
json.dump(c, open(conf, 'w'), indent=1)
if xdb:
    db = sqlite3.connect(xdb)
    v = 'true' if mode == 'off' else 'false'
    if db.execute("SELECT 1 FROM settings WHERE key='subEnable'").fetchone(): db.execute("UPDATE settings SET value=? WHERE key='subEnable'", (v,))
    else: db.execute("INSERT INTO settings (key, value) VALUES ('subEnable', ?)", (v,))
    db.commit()
print('Port %s back to the panel.' % port if mode == 'off' else 'VFall answers the old subscription addresses on port %s%s.' % (port, " (https, the panel's certificate)" if o.get('subCertFile') else ''))
PYEOF
    systemctl restart x-ui 2>/dev/null || systemctl restart 3x-ui 2>/dev/null || true
    sleep 2; systemctl restart v2fall-vfall; sleep 2
    systemctl is-active --quiet v2fall-vfall || { journalctl -u v2fall-vfall -n 10 --no-pager | tail -10; die "VFall did not start."; }
    [ "$MODE" = off ] || fwopen "$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("subPort") or 2096)' "$DIR/oldsub.json")/tcp"
    say "Done."; exit 0 ;;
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
    --all) ALL=1; shift ;;               # the web panel and every other protocol too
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
[ "${V2F_TEST:-}" = 1 ] || doctor pre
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
[ -s "$CONF" ] && WASHERE=1 || WASHERE=0

if [ "${V2F_TEST:-}" != 1 ]; then
  say "Downloading VFall..."
  curl -fL --connect-timeout 15 --retry 3 --retry-delay 3 -o "$B.new" "$TOOLS/vfall-server-linux-$A" \
    || curl -fL --connect-timeout 15 --retry 2 -o "$B.new" "https://cdn.jsdelivr.net/gh/meisamodin/v2fall-updates@main/tools/vfall-server-linux-$A" \
    || { [ -x "$B" ] && "$B" version >/dev/null 2>&1 && say "GitHub is not reachable: keeping the VFall already here." && cp -f "$B" "$B.new"; } \
    || die "Could not download VFall: this server cannot reach GitHub (vfall doctor checks why)"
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
opub = dict(old.get('public') or {})
if opub.get('sub') and not opub['sub'].startswith('http://') and not cdn: sub = opub['sub']  # a name set in the panel stays
opub.update({'addr': addr, 'name': opub.get('name') or 'VFall', 'sub': sub})
# what the panel set up (panel, cores, nodes, groups, tunnel, hosts…) stays; this script owns only the paths below
c = {k: v for k, v in old.items() if k not in ('reality', 'raw', 'udp', 'quic', 'ws', 'dns')}
c.update({'users': users, 'public': opub,
     'reality': {'listen': ':' + port, 'dest': sni + ':443', 'sni': [sni], 'key': priv, 'sid': [sid]}, 'raw': ':' + rawport})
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
systemctl is-active --quiet v2fall-vfall || { [ "${V2F_TEST:-}" = 1 ] || { set +e; d_swap; systemctl restart v2fall-vfall; sleep 3; set -e; }; }
systemctl is-active --quiet v2fall-vfall || { journalctl -u v2fall-vfall -n 15 --no-pager 2>/dev/null | tail -15; die "VFall did not start (the lines above say why). Send them to us, or try another port: --port 2053"; }
[ -z "$CDN" ] || echo "CDN path: $CDN must be on Cloudflare with the orange cloud and SSL/TLS mode «Full» (it uses port $WSPORT)."
[ -z "$DNSZ" ] || echo "DNS path: $DNSZ needs an NS record pointing to a name whose A record is this server."
shortcmd
[ "${V2F_TEST:-}" = 1 ] || doctor post
[ "$WASHERE" = 1 ] && counted vfall-update || counted vfall-install
links
if python3 -c 'import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get("panel") else 1)' "$CONF" 2>/dev/null; then
  say "Web panel: vfall panel url   (the IP alone shows nothing: the panel has its own port and a secret path)"
else
  say "Web panel (users, plans, nodes, bots…): vfall panel"
fi
echo "Every command: vfall"
if [ "${ALL:-}" = 1 ] && [ "${V2F_TEST:-}" != 1 ]; then
  echo; say "Every other protocol (a few minutes: the cores download)…"
  "$B" all-protocols -c "$CONF" || echo "(some did not install; the panel's Inbounds page can try again)"
  echo; bash "$DIR/vfall.sh" panel on
fi
