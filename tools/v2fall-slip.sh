#!/usr/bin/env bash
# V2Fall Slipstream (QUIC over DNS) server — run on YOUR server OUTSIDE Iran.
# Slipstream: github.com/EndPositive/slipstream (Apache-2.0). Faster than DNSTT and uses many resolvers at once.
# Before running, in your domain's DNS panel create:
#     ns.example.com   A    <this server's IP>
#     s.example.com    NS   ns.example.com
# then:  bash v2fall-slip.sh s.example.com
# It prints a slipstream:// link to add in V2Fall. The tunnel carries Shadowsocks 2022, so it is encrypted and only
# the holder of the link can use the server.
#
#   bash v2fall-slip.sh uninstall   remove everything
set -euo pipefail

XRAY_VERSION="${XRAY_VERSION:-26.10.31}"
TOOLS="${TOOLS_URL:-https://github.com/meisamodin/v2fall-updates/raw/main/tools/slip}"
DIR=/usr/local/v2fall-slip
say() { printf '\033[1;36m%s\033[0m\n' "$*"; }
die() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

if [ "${1:-}" = "uninstall" ]; then
  systemctl disable --now v2fall-slip v2fall-slip-ss 2>/dev/null || true
  rm -rf "$DIR" /etc/systemd/system/v2fall-slip.service /etc/systemd/system/v2fall-slip-ss.service
  systemctl daemon-reload 2>/dev/null || true
  say "Slipstream removed."; exit 0
fi

DOMAIN="$(echo "${1:-}" | tr 'A-Z' 'a-z')"
[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Usage: bash $0 s.example.com   (the subdomain whose NS points to this server)"
[ "${V2F_TEST:-}" = 1 ] || [ "$(id -u)" = 0 ] || die "Run as root (sudo bash $0 $DOMAIN)."

case "$(uname -m)" in
  x86_64|amd64) A=amd64; XA=64 ;;
  aarch64|arm64) A=arm64; XA=arm64-v8a ;;
  *) die "Unsupported CPU: $(uname -m)" ;;
esac
mkdir -p "$DIR"

if [ "${V2F_TEST:-}" != 1 ]; then
  command -v unzip >/dev/null || { apt-get update -qq && apt-get install -y -qq unzip; } || die "Please install unzip"
  command -v iptables >/dev/null || { apt-get update -qq && apt-get install -y -qq iptables; } || die "Please install iptables"
  say "Downloading slipstream-server and Xray..."
  curl -fL --connect-timeout 15 -o "$DIR/slipstream-server" "$TOOLS/slipstream-server-linux-$A" || die "Could not download slipstream-server"
  chmod 755 "$DIR/slipstream-server"
  tmp=$(mktemp -d)
  curl -fL --connect-timeout 15 -o "$tmp/x.zip" "https://github.com/XTLS/Xray-core/releases/download/v$XRAY_VERSION/Xray-linux-$XA.zip" || die "Could not download Xray"
  unzip -o -q "$tmp/x.zip" xray -d "$DIR" && chmod 755 "$DIR/xray"; rm -rf "$tmp"
fi
XRAY="${XRAY_BIN:-$DIR/xray}"

# the Shadowsocks 2022 key (kept on reinstall so existing links keep working)
[ -s "$DIR/ss.key" ] || { head -c 16 /dev/urandom | base64 | tr -d '\n' > "$DIR/ss.key"; chmod 600 "$DIR/ss.key"; }
KEY=$(cat "$DIR/ss.key"); METHOD=2022-blake3-aes-128-gcm

# Shadowsocks only reachable from this machine; the tunnel delivers the app's connection to it
cat > "$DIR/ss.json" <<EOF
{
  "log": { "loglevel": "warning" },
  "inbounds": [{ "listen": "127.0.0.1", "port": 1082, "protocol": "shadowsocks", "settings": { "method": "$METHOD", "password": "$KEY", "network": "tcp" } }],
  "outbounds": [{ "protocol": "freedom", "tag": "direct" }, { "protocol": "blackhole", "tag": "block" }],
  "routing": { "rules": [{ "type": "field", "ip": ["127.0.0.0/8", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16"], "outboundTag": "block" }] }
}
EOF
"$XRAY" run -test -c "$DIR/ss.json" >/dev/null || die "Shadowsocks config test failed"

if [ "${V2F_TEST:-}" != 1 ]; then
  IFACE=$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="dev"){print $(i+1); exit}}')
  [ -n "$IFACE" ] || IFACE=eth0
  cat > /etc/systemd/system/v2fall-slip-ss.service <<EOF
[Unit]
Description=V2Fall Slipstream backend (local Shadowsocks)
After=network-online.target
[Service]
ExecStart=$DIR/xray run -c $DIR/ss.json
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
EOF
  # slipstream listens on 5301; port 53 on the public interface is redirected to it (no clash with systemd-resolved).
  # A server can run DNSTT or Slipstream on port 53, not both.
  cat > /etc/systemd/system/v2fall-slip.service <<EOF
[Unit]
Description=V2Fall Slipstream server ($DOMAIN)
After=network-online.target v2fall-slip-ss.service
Wants=v2fall-slip-ss.service
Conflicts=v2fall-dnstt.service
[Service]
WorkingDirectory=$DIR
ExecStartPre=-/usr/sbin/iptables -t nat -D PREROUTING -i $IFACE -p udp --dport 53 -j REDIRECT --to-ports 5301
ExecStartPre=/usr/sbin/iptables -t nat -I PREROUTING -i $IFACE -p udp --dport 53 -j REDIRECT --to-ports 5301
ExecStart=$DIR/slipstream-server --dns-listen-port 5301 --target-address 127.0.0.1:1082 --domain $DOMAIN --cert $DIR/cert.pem --key $DIR/key.pem
ExecStopPost=-/usr/sbin/iptables -t nat -D PREROUTING -i $IFACE -p udp --dport 53 -j REDIRECT --to-ports 5301
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
EOF
  command -v openssl >/dev/null || { apt-get update -qq && apt-get install -y -qq openssl; } || die "Please install openssl"
  # a certificate of its own (the one in slipstream's source is public)
  [ -s "$DIR/cert.pem" ] || openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -keyout "$DIR/key.pem" -out "$DIR/cert.pem" -days 36500 -subj "/CN=$DOMAIN" >/dev/null 2>&1 || die "Could not make a certificate"; chmod 600 "$DIR/key.pem"
  systemctl daemon-reload
  systemctl enable --now v2fall-slip-ss v2fall-slip >/dev/null 2>&1 || systemctl restart v2fall-slip-ss v2fall-slip
  command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active" && { ufw allow 53/udp >/dev/null; ufw allow 5301/udp >/dev/null; } || true
  sleep 1
  systemctl is-active --quiet v2fall-slip || die "slipstream did not start: journalctl -u v2fall-slip -n 30"
fi

ENC=$(printf %s "$KEY" | sed 's/+/%2B/g; s#/#%2F#g; s/=/%3D/g')
echo
say "✅ Slipstream is running for $DOMAIN"
echo "Check the DNS records: $DOMAIN must have an NS record pointing to a name whose A record is this server."
echo
echo "Add this link to V2Fall (the app finds the DNS resolvers that work on your internet by itself):"
echo
echo "slipstream://$METHOD:$ENC@$DOMAIN?cc=dcubic#Slipstream"
echo
