// V2Fall bot ticker: a Cloudflare Worker cron (every minute) that wakes the bot's timers and the channel feed
// (POST /gtick). GitHub's own */5 schedule ran only every few hours, so the feed went slow.
export default {
  async scheduled(ev, env, ctx) {
    for (const u of ['https://dl.v2fall.com/gtick', 'https://multiap-files.pages.dev/gtick']) {
      try {
        const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tick': env.TICK_KEY }, body: '{"cron":1}', signal: AbortSignal.timeout(25000) })
        if (r.status === 200) return
      } catch (e) {}
    }
  },
  async fetch() { return new Response('ok') },
}
