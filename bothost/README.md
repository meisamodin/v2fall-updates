# The bot on its own server

The same code as `cloudflare/` (functions/tg.js, functions/gtick.js and lib/), run by Node 22 on a small Linux server
instead of Cloudflare's free plan, so its daily limits (D1 reads/writes, KV writes, CPU time) no longer apply.

- `server.mjs` — the runtime: D1 and KV become one SQLite file (`/var/lib/v2fall-bot/bot.sqlite`), the Cloudflare
  routes are served on 127.0.0.1:8787, the timers (gtick) run every minute by themselves.
- `setup.sh` — installs Node 22, a user and a systemd service of its own (memory and CPU capped), and Caddy with a free
  HTTPS certificate for the bot's domain. It changes nothing else on the server; `setup.sh remove` takes it away again.
- `import.mjs` — loads the data exported from Cloudflare.
- `.github/workflows/bot-host.yml` — `deploy`, `migrate`, `switch` (Telegram → server) and `back` (Telegram → Cloudflare).

Order: set the secrets BOT_SERVER, BOT_SSH_KEY, BOT_DOMAIN → run `deploy` → `migrate` → `switch`.
The statistics tables (radar etc.) stay on Cloudflare; the apps keep reporting there.
