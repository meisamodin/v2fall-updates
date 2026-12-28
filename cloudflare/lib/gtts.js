// Voice replies (owner, 28 Dec): someone who talks to the bot in private with a voice message also gets the answer as a
// voice message. Speech from Gemini's text-to-speech (the same free keys), turned into a Telegram voice note on the bot's
// own server (globalThis.__toOgg, ffmpeg). Short answers only; anything missing → the text answer alone, as before.
const MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-flash-tts', 'gemini-2.5-pro-preview-tts']
const KEYS = ['GEMINI_KEY', 'GEMINI_KEY2', 'GEMINI_KEY3', 'GEMINI_KEY4', 'GEMINI_KEY5', 'GEMINI_KEY6']

// what is worth reading aloud: no code, links, markup or emoji
export function speakable(t) {
  return String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+|t\.me\/\S+|@\w+/g, ' ')
    .replace(/[*_`#>|~\[\]]/g, ' ').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ' ').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim()
}

async function speech(env, text) {
  for (const k of KEYS) {
    const key = env[k]; if (!key) continue
    for (const m of MODELS) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(25000),
          body: JSON.stringify({ contents: [{ parts: [{ text: 'Read this aloud in a warm, natural Persian voice, at a calm pace:\n' + text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } }) })
        if (r.status === 404 || r.status === 400) continue
        if (!r.ok) break // this key's quota: the next key
        const j = await r.json(), p = (((j.candidates || [])[0] || {}).content || {}).parts || [], d = p.find(x => x.inlineData && x.inlineData.data)
        if (d) { const rate = +((/rate=(\d+)/.exec(d.inlineData.mimeType || '') || [])[1]) || 24000; return { pcm: Uint8Array.from(atob(d.inlineData.data), c => c.charCodeAt(0)), rate } }
      } catch (e) {}
    }
  }
  return null
}

export async function voiceReply(env, chat, answer, replyTo) {
  if (typeof globalThis.__toOgg !== 'function') return false
  const t = speakable(answer); if (t.length < 8 || t.length > 900) return false
  const s = await speech(env, t); if (!s) return false
  const ogg = globalThis.__toOgg(s.pcm, s.rate); if (!ogg) return false
  const fd = new FormData(); fd.append('chat_id', String(chat)); if (replyTo) { fd.append('reply_to_message_id', String(replyTo)); fd.append('allow_sending_without_reply', 'true') }
  fd.append('voice', new Blob([ogg], { type: 'audio/ogg' }), 'answer.ogg')
  try { const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendVoice`, { method: 'POST', body: fd }); return !!(await r.json()).ok } catch (e) { return false }
}
