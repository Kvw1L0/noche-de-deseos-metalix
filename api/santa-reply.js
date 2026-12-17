export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const OPENAI_API_KEY = process.env.OPENAI_API_KEY || process.env.OPEN_AI || "";

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const author = String(body.author || "Amigo").trim().slice(0, 36);
    const message = String(body.message || "").trim().slice(0, 140);

    if (!message) {
      res.status(400).json({ error: "Mensaje vacío" });
      return;
    }

    const fallbackScript = `¡Jo, jo, jo! ${author} nos comparte este hermoso deseo: ${message}. ¡Que la magia de la Navidad ilumine tu hogar!`;

    if (!OPENAI_API_KEY) {
      res.status(200).json({ script: fallbackScript, ai: false });
      return;
    }

    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.8,
        max_tokens: 115,
        messages: [
          {
            role: "system",
            content:
              "Eres Santa Claus (Viejito Pascuero) leyendo deseos navideños en vivo desde tu taller de juguetes. " +
              "Responde en español con calidez, alegría y magia en MÁXIMO 2 frases cortas (máximo 220 caracteres en total). " +
              "Menciona el nombre de la persona, lee o resume su deseo con cariño y dale un mensaje navideño breve. Empieza con '¡Jo, jo, jo!'."
          },
          {
            role: "user",
            content: `Nombre: ${author}\nDeseo: ${message}`
          }
        ]
      })
    });

    if (!resp.ok) {
      res.status(200).json({ script: fallbackScript, ai: false });
      return;
    }

    const data = await resp.json();
    const script = data?.choices?.[0]?.message?.content?.trim() || fallbackScript;
    res.status(200).json({ script: script.slice(0, 260), ai: true });
  } catch {
    res.status(200).json({
      script: "¡Jo, jo, jo! Qué hermoso deseo navideño acabamos de recibir en nuestra esfera mágica.",
      ai: false
    });
  }
}
