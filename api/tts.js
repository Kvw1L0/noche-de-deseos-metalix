export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Expose-Headers", "X-TTS-Provider, X-TTS-Voice-Id");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const ELEVENLABS_API_KEY = (process.env.ELEVENLABS_API_KEY || process.env.ELEVEN_LABS || "").trim();
  const ELEVENLABS_VOICE_ID = (process.env.ELEVENLABS_VOICE_ID || "oQL5kq26ctJzupM0mJot").trim();
  const OPENAI_API_KEY = (process.env.OPENAI_API_KEY || process.env.OPEN_AI || "").trim();
  const OPENAI_TTS_VOICE = (process.env.OPENAI_TTS_VOICE || "onyx").trim();

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const cleanText = String(body.text || "").trim().slice(0, 420);
    const provider = body.provider || "auto";
    const voiceId = body.voiceId || "";

    if (!cleanText) {
      res.status(400).json({ error: "Texto vacío" });
      return;
    }

    let audioBuf = null;
    let usedProvider = "";

    if ((provider === "elevenlabs" || provider === "auto") && ELEVENLABS_API_KEY) {
      const vid = voiceId || ELEVENLABS_VOICE_ID;
      const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(vid)}`, {
        method: "POST",
        headers: {
          "xi-api-key": ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
          "Accept": "audio/mpeg"
        },
        body: JSON.stringify({
          text: cleanText,
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.45, similarity_boost: 0.85, style: 0.35, use_speaker_boost: true }
        })
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`ElevenLabs ${resp.status}: ${errText.slice(0, 200)}`);
      }
      audioBuf = Buffer.from(await resp.arrayBuffer());
      usedProvider = "elevenlabs";
    } else if ((provider === "openai" || provider === "auto") && OPENAI_API_KEY) {
      const resp = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "tts-1",
          voice: voiceId || OPENAI_TTS_VOICE,
          input: cleanText,
          response_format: "mp3"
        })
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`OpenAI ${resp.status}: ${errText.slice(0, 200)}`);
      }
      audioBuf = Buffer.from(await resp.arrayBuffer());
      usedProvider = "openai";
    } else {
      res.status(501).json({ error: "Falta configurar ELEVENLABS_API_KEY o OPENAI_API_KEY en Vercel." });
      return;
    }

    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("X-TTS-Provider", usedProvider);
    res.setHeader("X-TTS-Voice-Id", usedProvider === "elevenlabs" ? (voiceId || ELEVENLABS_VOICE_ID) : (voiceId || OPENAI_TTS_VOICE));
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(audioBuf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
