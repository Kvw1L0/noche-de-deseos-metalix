export default function handler(req, res) {
  res.status(200).json({
    ok: true,
    elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY || process.env.ELEVEN_LABS),
    openai: Boolean(process.env.OPENAI_API_KEY || process.env.OPEN_AI)
  });
}
