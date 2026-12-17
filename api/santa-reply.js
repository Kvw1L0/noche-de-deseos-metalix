export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const OPENAI_API_KEY = process.env.OPENAI_API_KEY || process.env.OPEN_AI || "";

  const FALLBACK_INTROS = [
    "¡Miren qué hermoso mensaje acaba de llegar al taller!",
    "¡Qué alegría leer esto desde la esfera mágica!",
    "¡Oh, qué lindo deseo nos acaban de enviar!",
    "¡Atención en el taller, tenemos un mensaje muy especial!",
    "¡Ho, ho, ho! Escuchen con cariño este deseo navideño:"
  ];

  const FALLBACK_CLOSINGS = [
    "¡Lo guardaré con mucho cariño para que se cumpla esta Navidad!",
    "¡Que la magia de estas fiestas abrace a toda tu familia!",
    "¡Qué noble intención, un abrazo enorme desde el Polo Norte!",
    "¡Mis duendes ya tomaron nota de este hermoso deseo!"
  ];

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const author = String(body.author || "Amigo").trim().slice(0, 36);
    const message = String(body.message || "").trim().slice(0, 140);

    if (!message) {
      res.status(400).json({ error: "Mensaje vacío" });
      return;
    }

    const randIntro = FALLBACK_INTROS[Math.floor(Math.random() * FALLBACK_INTROS.length)];
    const randClosing = FALLBACK_CLOSINGS[Math.floor(Math.random() * FALLBACK_CLOSINGS.length)];
    const fallbackScript = `${randIntro} ${author} desea: ${message}. ${randClosing}`;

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
        temperature: 0.95,
        max_tokens: 150,
        messages: [
          {
            role: "system",
            content:
              "Eres Santa Claus en tu taller de juguetes leyendo deseos navideños en vivo. " +
              "Debes responder en español con un guion breve y natural que SIEMPRE incluya:\n" +
              "1) Una introducción corta y VARIADA (NO empieces siempre igual ni abuses de 'Jo, jo, jo'; varía entre saludos espontáneos como '¡Qué emoción!', 'Miren lo que nos escribe...', '¡Vaya, qué lindo!', 'Desde el taller saludamos a...', etc.).\n" +
              "2) La lectura TEXTUAL del deseo de la persona (diciendo su nombre y leyendo su deseo completo).\n" +
              "3) Un cierre cálido y diferente de 1 frase corta.\n" +
              "Máximo 320 caracteres en total."
          },
          {
            role: "user",
            content: `Autor: ${author}\nDeseo textual a leer: "${message}"`
          }
        ]
      })
    });

    if (!resp.ok) {
      res.status(200).json({ script: fallbackScript, ai: false });
      return;
    }

    const data = await resp.json();
    let script = data?.choices?.[0]?.message?.content?.trim() || fallbackScript;
    // Asegurar que si el modelo resumió demasiado, el deseo textual siempre esté presente
    if (!script.toLowerCase().includes(message.slice(0, Math.min(18, message.length)).toLowerCase())) {
      script = `${randIntro} ${author} dice: "${message}". ${script}`;
    }
    res.status(200).json({ script: script.slice(0, 340), ai: true });
  } catch {
    const randIntro = FALLBACK_INTROS[Math.floor(Math.random() * FALLBACK_INTROS.length)];
    res.status(200).json({
      script: `${randIntro} ¡Qué hermoso deseo navideño acabamos de recibir!`,
      ai: false
    });
  }
}
