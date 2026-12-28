#!/usr/bin/env bash
# Sets up (or updates) the V2Fall bot on this server. Run by the «bot-host» GitHub workflow over SSH, after it copied
# the code to /opt/v2fall-bot/app.tgz and the settings to /opt/v2fall-bot/env.json. Safe to run again.
#   • Node 22 (if missing), a user of its own (v2fall-bot), a systemd service with a memory and CPU cap
#   • Caddy in front, with a free Let's Encrypt certificate for BOT_DOMAIN (Telegram needs HTTPS)
#   • it touches nothing else on the server; «bash setup.sh remove» takes all of it away again (the data is kept in
#     /var/lib/v2fall-bot unless --purge)
set -euo pipefail
DOMAIN="${BOT_DOMAIN:-}"; APP=/opt/v2fall-bot; DATA=/var/lib/v2fall-bot
[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }
if [ "${1:-}" = remove ]; then
  systemctl disable --now v2fall-bot 2>/dev/null || true; rm -f /etc/systemd/system/v2fall-bot.service; systemctl daemon-reload
  [ -f /etc/caddy/Caddyfile ] && sed -i '/# v2fall-bot start/,/# v2fall-bot end/d' /etc/caddy/Caddyfile && systemctl reload caddy 2>/dev/null || true
  rm -rf "$APP"; [ "${2:-}" = --purge ] && rm -rf "$DATA"; userdel v2fall-bot 2>/dev/null || true; echo "removed"; exit 0
fi
export DEBIAN_FRONTEND=noninteractive
# a small server (1 GB RAM): 1 GB of swap so a busy moment doesn't kill the bot
if [ "$(free -m | awk '/^Swap:/{print $2}')" = 0 ] && [ ! -f /swapfile ]; then fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab; fi
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  apt-get update -qq && apt-get install -y -qq ca-certificates curl gnupg >/dev/null
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null && apt-get install -y -qq nodejs >/dev/null
fi
id v2fall-bot >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin v2fall-bot
mkdir -p "$APP/app" "$DATA"
rm -rf "$APP/app.new" && mkdir -p "$APP/app.new" && tar xzf "$APP/app.tgz" -C "$APP/app.new"
install -m 600 -o v2fall-bot "$APP/env.json" "$DATA/env.json" && rm -f "$APP/env.json"
chown -R v2fall-bot "$DATA"
# 28 Dec, no gap while updating: the new code first runs as a standby copy on 8788 (answers Telegram, no timer); Caddy
# points at it, the main service restarts on 8787 with the new code, then Caddy points back and the standby stops.
# If the standby does not come up, nothing has changed: the old version keeps running and the owner hears about it.
caddy_to() { [ -n "$DOMAIN" ] && [ -f /etc/caddy/Caddyfile ] && command -v caddy >/dev/null || return 0
  sed -i '/# v2fall-bot start/,/# v2fall-bot end/d' /etc/caddy/Caddyfile
  printf '# v2fall-bot start\n%s {\n  reverse_proxy 127.0.0.1:%s\n}\n# v2fall-bot end\n' "$DOMAIN" "$1" >> /etc/caddy/Caddyfile
  systemctl reload caddy || systemctl restart caddy; }
up_on() { for i in $(seq 1 15); do sleep 2; [ "$(curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:$1/tg || true)" = 403 ] && return 0; done; return 1; }
STANDBY=0
if [ -n "$DOMAIN" ] && command -v caddy >/dev/null && systemctl is-active --quiet v2fall-bot; then
  systemctl stop v2fall-bot-standby 2>/dev/null || true; systemctl reset-failed v2fall-bot-standby 2>/dev/null || true
  rm -rf "$APP/app.sb" && cp -a "$APP/app.new" "$APP/app.sb" && chown -R root:root "$APP/app.sb" && chmod -R a+rX "$APP/app.sb"
  systemd-run --quiet --unit=v2fall-bot-standby --uid=v2fall-bot -p MemoryMax=500M -p NoNewPrivileges=true \
    -E BOT_ROOT="$APP/app.sb/cloudflare" -E BOT_DATA="$DATA" -E RENDER_DIR="$APP/render" -E PORT=8788 -E BIND=127.0.0.1 -E NO_TICK=1 -E NODE_OPTIONS=--no-warnings \
    /usr/bin/node "$APP/app.sb/bothost/server.mjs"
  if up_on 8788; then caddy_to 8788 && STANDBY=1 && echo "standby on 8788 is answering"
  else
    echo "the new version did not start (standby) — nothing changed, the current version keeps running"
    journalctl -u v2fall-bot-standby -n 25 --no-pager | grep -viE 'token|key|secret' | tail -12 || true
    systemctl stop v2fall-bot-standby 2>/dev/null || true; rm -rf "$APP/app.sb" "$APP/app.new"
    node -e "const e=JSON.parse(require('fs').readFileSync('$DATA/env.json','utf8'));if(e.TELEGRAM_BOT_TOKEN&&e.TELEGRAM_ADMIN_ID)fetch('https://api.telegram.org/bot'+e.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:e.TELEGRAM_ADMIN_ID,text:'⚠️ نسخه‌ی تازه‌ی ربات بالا نیامد؛ نسخه‌ی فعلی بدون وقفه کار می‌کند.'})}).catch(()=>{})" || true
    exit 1
  fi
fi
rm -rf "$APP/app.old" && { [ -d "$APP/app" ] && mv "$APP/app" "$APP/app.old" || true; } && mv "$APP/app.new" "$APP/app"
chown -R v2fall-bot "$DATA"; chown -R root:root "$APP"; chmod -R a+rX "$APP"
# league-table pictures: resvg and the Vazirmatn font (MIT / OFL), kept between deploys; the bot runs without them
if [ ! -f "$APP/render/node_modules/vazirmatn/fonts/ttf/Vazirmatn-Bold.ttf" ] || [ ! -d "$APP/render/node_modules/@resvg/resvg-js" ]; then
  mkdir -p "$APP/render" && (cd "$APP/render" && { [ -f package.json ] || echo '{"name":"render","private":true}' > package.json; } && npm i --silent --no-audit --no-fund @resvg/resvg-js@2 vazirmatn >/dev/null 2>&1) || echo "render: install failed (text tables only)"
  chmod -R a+rX "$APP/render" 2>/dev/null || true
fi
# voice replies need ffmpeg (OGG/Opus); the bot works without it
command -v ffmpeg >/dev/null || apt-get install -y -qq ffmpeg >/dev/null 2>&1 || echo "ffmpeg: install failed (no voice replies)"
cat > /etc/systemd/system/v2fall-bot.service <<UNIT
[Unit]
Description=V2Fall Telegram bot
After=network-online.target
[Service]
User=v2fall-bot
Environment=BOT_ROOT=$APP/app/cloudflare BOT_DATA=$DATA RENDER_DIR=$APP/render PORT=8787 BIND=127.0.0.1 NODE_OPTIONS=--no-warnings
ExecStart=/usr/bin/node $APP/app/bothost/server.mjs
Restart=always
RestartSec=3
MemoryMax=600M
CPUQuota=80%
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$DATA
ProtectHome=true
PrivateTmp=true
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now v2fall-bot >/dev/null 2>&1 && systemctl restart v2fall-bot
if [ -n "$DOMAIN" ]; then
  if ! command -v caddy >/dev/null; then
    apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https >/dev/null 2>&1 || true
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -qq && apt-get install -y -qq caddy >/dev/null
  fi
  touch /etc/caddy/Caddyfile
  if [ "$STANDBY" != 1 ]; then sed -i '/# v2fall-bot start/,/# v2fall-bot end/d' /etc/caddy/Caddyfile
  printf '# v2fall-bot start\n%s {\n  reverse_proxy 127.0.0.1:8787\n}\n# v2fall-bot end\n' "$DOMAIN" >> /etc/caddy/Caddyfile; fi
  grep -q '^:80\|^http://' /etc/caddy/Caddyfile && true
  systemctl enable --now caddy >/dev/null 2>&1; systemctl reload caddy || systemctl restart caddy
  command -v ufw >/dev/null && ufw status | grep -q active && { ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; } || true
fi
# 2) did the new code come up? (the webhook answers 403 without the secret) — if not within 30 s, the previous version
# goes back in, and the owner hears about it
ok=0; for i in $(seq 1 15); do sleep 2; c=$(curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:8787/tg || true); [ "$c" = 403 ] && { ok=1; break; }; done
if [ "$ok" != 1 ]; then
  echo "the new version did not start — going back to the previous one"
  journalctl -u v2fall-bot -n 25 --no-pager | grep -viE 'token|key|secret' | tail -12 || true
  if [ -d "$APP/app.old" ]; then rm -rf "$APP/app.bad"; mv "$APP/app" "$APP/app.bad"; mv "$APP/app.old" "$APP/app"; systemctl restart v2fall-bot; sleep 4; fi
  [ "$STANDBY" = 1 ] && { up_on 8787 && caddy_to 8787; systemctl stop v2fall-bot-standby 2>/dev/null || true; rm -rf "$APP/app.sb"; }
  node -e "const e=JSON.parse(require('fs').readFileSync('$DATA/env.json','utf8'));if(e.TELEGRAM_BOT_TOKEN&&e.TELEGRAM_ADMIN_ID)fetch('https://api.telegram.org/bot'+e.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:e.TELEGRAM_ADMIN_ID,text:'⚠️ نسخه‌ی تازه‌ی ربات بالا نیامد؛ نسخه‌ی قبلی برگردانده شد و ربات کار می‌کند.'})}).catch(()=>{})" || true
  exit 1
fi
[ "$STANDBY" = 1 ] && { caddy_to 8787; sleep 2; systemctl stop v2fall-bot-standby 2>/dev/null || true; rm -rf "$APP/app.sb"; echo "back on 8787, standby stopped"; }
systemctl is-active v2fall-bot && echo 'local: 403'
