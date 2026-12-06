#!/bin/sh
# V2Fall «VFall» for home routers (OpenWrt 22.03 and newer): the whole home through one VFall link, nothing to set up
# on phones, TVs or consoles. Run on the router (SSH as root):
#
#   wget -O /tmp/v.sh https://github.com/meisamodin/v2fall-updates/raw/main/tools/v2fall-openwrt.sh && sh /tmp/v.sh 'vfall://…'
#   sh /tmp/v.sh 'https://…/s/…'     a VFall subscription address instead (the link is fetched again every day)
#   sh /tmp/v.sh status | stop | start | uninstall
#
# What it does: the home's TCP goes to VFall through the firewall (nftables), Iranian addresses and the local network
# stay direct, DNS goes through the tunnel (dnsmasq → VFall → 1.1.1.1), and browsers' QUIC (UDP 443) is closed so
# they use TCP through VFall. Other UDP (games, calls) stays direct. Everything it changes is undone by «uninstall».
set -e

TOOLS="${TOOLS_URL:-https://github.com/meisamodin/v2fall-updates/raw/main/tools}"
DIR=/etc/vfall
BIN=/usr/bin/vfall
REDIR=12345
DNSP=5353

say() { printf '\033[1;36m%s\033[0m\n' "$*"; }
die() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "Run as root on the router."
command -v nft >/dev/null 2>&1 || die "This needs OpenWrt 22.03 or newer (nftables)."
fetch() { # url file
  if command -v curl >/dev/null 2>&1; then curl -fsSL --connect-timeout 15 -o "$2" "$1"; else wget -q -T 20 -O "$2" "$1"; fi
}

fw_on() {
  nft delete table inet vfall 2>/dev/null || true
  nft -f - <<NFT
table inet vfall {
  set direct4 { type ipv4_addr; flags interval; auto-merge; elements = { 0.0.0.0/8, 10.0.0.0/8, 100.64.0.0/10, 127.0.0.0/8, 169.254.0.0/16, 172.16.0.0/12, 192.168.0.0/16, 224.0.0.0/4, 240.0.0.0/4 } }
  chain vf_pre {
    type nat hook prerouting priority dstnat - 5; policy accept;
    iifname != "br-lan" return
    ip daddr @direct4 return
    meta l4proto tcp redirect to :$REDIR
  }
  chain vf_fwd {
    type filter hook forward priority filter - 5; policy accept;
    iifname "br-lan" udp dport 443 ip daddr != @direct4 reject
  }
}
NFT
  # Iranian addresses stay direct (Iranian sites are faster without the tunnel, and some refuse foreign IPs)
  if [ -s "$DIR/ir.cidr" ]; then
    { printf 'add element inet vfall direct4 { '; grep -E '^[0-9.]+/[0-9]+$' "$DIR/ir.cidr" | tr '\n' ',' | sed 's/,$//'; printf ' }\n'; } | nft -f - 2>/dev/null || say "Could not load the Iranian address list; everything goes through VFall."
  fi
}
fw_off() { nft delete table inet vfall 2>/dev/null || true; }

dns_on() {
  # what dnsmasq had before, kept once (a restart must not save VFall's own setting as «before»)
  if [ ! -f "$DIR/dns.old" ]; then
    uci -q get dhcp.@dnsmasq[0].server > "$DIR/dns.old" 2>/dev/null || : > "$DIR/dns.old"
    uci -q get dhcp.@dnsmasq[0].noresolv > "$DIR/noresolv.old" 2>/dev/null || : > "$DIR/noresolv.old"
  fi
  uci -q delete dhcp.@dnsmasq[0].server || true
  uci add_list dhcp.@dnsmasq[0].server="127.0.0.1#$DNSP"
  uci set dhcp.@dnsmasq[0].noresolv='1'
  uci commit dhcp; /etc/init.d/dnsmasq restart >/dev/null 2>&1 || true
}
dns_off() {
  [ -f "$DIR/dns.old" ] || return 0
  uci -q delete dhcp.@dnsmasq[0].server || true
  for s in $(cat "$DIR/dns.old"); do uci add_list dhcp.@dnsmasq[0].server="$s"; done
  if [ -s "$DIR/noresolv.old" ]; then uci set dhcp.@dnsmasq[0].noresolv="$(cat "$DIR/noresolv.old")"; else uci -q delete dhcp.@dnsmasq[0].noresolv || true; fi
  uci commit dhcp; /etc/init.d/dnsmasq restart >/dev/null 2>&1 || true
  rm -f "$DIR/dns.old" "$DIR/noresolv.old"
}

# the link from a subscription address (VFall answers V2Fall with the vfall:// link, base64)
sub_link() {
  fetch "$1" /tmp/vfall.sub || return 1
  l=$(base64 -d < /tmp/vfall.sub 2>/dev/null | grep -m1 '^vfall://' || grep -m1 '^vfall://' /tmp/vfall.sub || true)
  rm -f /tmp/vfall.sub
  [ -n "$l" ] && printf '%s\n' "$l"
}

case "${1:-}" in
  status)
    /etc/init.d/vfall status 2>/dev/null || true
    nft list table inet vfall >/dev/null 2>&1 && say "Firewall: on" || say "Firewall: off"
    logread -e vfall 2>/dev/null | tail -n 8 || true; exit 0 ;;
  stop) /etc/init.d/vfall stop; exit 0 ;;
  start) /etc/init.d/vfall start; exit 0 ;;
  uninstall)
    /etc/init.d/vfall stop 2>/dev/null || true; /etc/init.d/vfall disable 2>/dev/null || true
    fw_off; dns_off
    sed -i '/vfall-sub-refresh/d' /etc/crontabs/root 2>/dev/null || true
    rm -rf "$DIR" /etc/init.d/vfall "$BIN" /tmp/vfall-bin
    say "VFall removed from the router."; exit 0 ;;
  fw-on) fw_on; exit 0 ;;   # used by the service
  fw-off) fw_off; exit 0 ;;
  dns-on) dns_on; exit 0 ;;
  dns-off) dns_off; exit 0 ;;
  refresh) # daily, from cron: the subscription's current link
    [ -s "$DIR/sub" ] || exit 0
    l=$(sub_link "$(cat "$DIR/sub")") || exit 0
    if [ -n "$l" ] && [ "$l" != "$(cat "$DIR/link" 2>/dev/null)" ]; then printf '%s\n' "$l" > "$DIR/link"; /etc/init.d/vfall restart; fi
    exit 0 ;;
esac

IN="${1:-}"
[ -n "$IN" ] || die "Give your VFall link or subscription address:  sh $0 'vfall://…'"
mkdir -p "$DIR"; chmod 700 "$DIR"
case "$IN" in
  vfall://*) printf '%s\n' "$IN" > "$DIR/link"; rm -f "$DIR/sub" ;;
  http://*|https://*)
    printf '%s\n' "$IN" > "$DIR/sub"
    l=$(sub_link "$IN") || die "Could not read the subscription."
    [ -n "$l" ] || die "The subscription gave no VFall link."
    printf '%s\n' "$l" > "$DIR/link" ;;
  *) die "Not a VFall link or subscription address." ;;
esac
chmod 600 "$DIR/link"

# the program: for this router's CPU, packed; the plain one when this router cannot run packed programs
case "$(uname -m)" in
  mips*) # byte 6 of any program says little (1) or big (2) endian
    if [ "$(dd if=/bin/busybox bs=1 skip=5 count=1 2>/dev/null | hexdump -e '1/1 "%d"' 2>/dev/null)" = 2 ]; then A=mips; else A=mipsle; fi ;;
  aarch64) A=arm64 ;;
  armv7*|armv8l) A=armv7 ;;
  x86_64) A=amd64 ;;
  *) die "This router's CPU ($(uname -m)) is not supported." ;;
esac
say "Downloading VFall for $A..."
fetch "$TOOLS/vfall-router-linux-$A" /tmp/vfall.new || die "Could not download VFall (is GitHub reachable from the router?)"
chmod 755 /tmp/vfall.new
if ! /tmp/vfall.new version >/dev/null 2>&1; then
  fetch "$TOOLS/vfall-router-linux-$A-full" /tmp/vfall.new && chmod 755 /tmp/vfall.new && /tmp/vfall.new version >/dev/null 2>&1 || die "VFall does not run on this router."
fi
# kept in flash when there is room; otherwise in memory, downloaded again at every boot
FREE=$(df -k /overlay 2>/dev/null | awk 'NR==2{print $4}'); SIZE=$(( $(wc -c < /tmp/vfall.new) / 1024 + 1024 ))
if [ -n "$FREE" ] && [ "$FREE" -gt "$SIZE" ]; then mv -f /tmp/vfall.new "$BIN"; RUNBIN="$BIN"; else mkdir -p /tmp/vfall-bin; mv -f /tmp/vfall.new /tmp/vfall-bin/vfall; RUNBIN=/tmp/vfall-bin/vfall; echo "$A" > "$DIR/arch"; say "Not enough flash: VFall stays in memory and is downloaded again after a reboot."; fi

# Iranian address ranges (direct)
fetch "https://raw.githubusercontent.com/herrbischoff/country-ip-blocks/master/ipv4/ir.cidr" "$DIR/ir.cidr" 2>/dev/null || fetch "https://www.ipdeny.com/ipblocks/data/aggregated/ir-aggregated.zone" "$DIR/ir.cidr" 2>/dev/null || say "No Iranian address list: everything goes through VFall."

cp -f "$0" "$DIR/v2fall-openwrt.sh" 2>/dev/null || fetch "$TOOLS/v2fall-openwrt.sh" "$DIR/v2fall-openwrt.sh"

cat > /etc/init.d/vfall <<INIT
#!/bin/sh /etc/rc.common
# V2Fall VFall: the whole home through VFall (v2fall-openwrt.sh)
START=99
STOP=10
USE_PROCD=1
start_service() {
  B=$RUNBIN
  # VFall's own lookups (its server, the CDN) go to the ISP's DNS: the router's DNS is VFall itself
  NS=\$(awk '/^nameserver/{print \$2; exit}' /tmp/resolv.conf.d/resolv.conf.auto 2>/dev/null); [ -n "\$NS" ] || NS=178.22.122.100
  if [ ! -x "\$B" ] && [ -s $DIR/arch ]; then mkdir -p /tmp/vfall-bin; wget -q -T 30 -O /tmp/vfall-bin/vfall "$TOOLS/vfall-router-linux-\$(cat $DIR/arch)" && chmod 755 /tmp/vfall-bin/vfall; fi
  procd_open_instance
  procd_set_param command "\$B" client -link-file $DIR/link -listen 127.0.0.1:1080 -redir :$REDIR -dns 127.0.0.1:$DNSP -boot-dns "\$NS"
  procd_set_param respawn 3600 5 0
  procd_set_param stderr 1
  procd_close_instance
  sh $DIR/v2fall-openwrt.sh fw-on
  sh $DIR/v2fall-openwrt.sh dns-on
}
stop_service() {
  sh $DIR/v2fall-openwrt.sh fw-off
  sh $DIR/v2fall-openwrt.sh dns-off
}
INIT
chmod 755 /etc/init.d/vfall
if [ -s "$DIR/sub" ]; then
  sed -i '/vfall-sub-refresh/d' /etc/crontabs/root 2>/dev/null || true
  echo "17 5 * * * sh $DIR/v2fall-openwrt.sh refresh # vfall-sub-refresh" >> /etc/crontabs/root; /etc/init.d/cron restart >/dev/null 2>&1 || true
fi
/etc/init.d/vfall enable
/etc/init.d/vfall restart
sleep 3
if pgrep -f "vfall client" >/dev/null 2>&1; then
  say "Done: every device on this router's network now goes through VFall (Iranian sites direct)."
  say "Check: sh $DIR/v2fall-openwrt.sh status    Remove: sh $DIR/v2fall-openwrt.sh uninstall"
else
  die "VFall did not start. See: logread -e vfall"
fi
