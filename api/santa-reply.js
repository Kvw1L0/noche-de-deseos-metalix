export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const OPENAI_API_KEY = (process.env.OPENAI_API_KEY || process.env.OPEN_AI || "").trim();

  const INTROS = [
    "¡Miren qué hermoso mensaje acaba de llegar al taller!",
    "¡Qué alegría recibir esta carta en nuestra esfera mágica!",
    "¡Atención en el taller, tenemos un deseo muy especial!",
    "¡Oh, qué lindo sobre dorado acaba de aterrizar en mi saco!",
    "¡Escuchen con mucho cariño este deseo navideño!",
    "¡Desde el Polo Norte saludamos con una sonrisa gigante!",
    "¡Vaya sorpresa tan linda nos llegó por la esfera!",
    "¡Mis duendes acaban de envolver este mensaje con polvo de estrellas!",
    "¡Qué emoción leer estas palabras junto a la chimenea!",
    "¡Tenemos una nueva carta brillante esperando ser escuchada!",
    "¡Ho, ho, ho! Miren quién nos escribió hace un instante:",
    "¡Qué momento tan cálido en el taller, escuchen esto!"
  ];

  const CLOSINGS = [
    "¡Lo guardaré con mucho cariño para que se cumpla esta Navidad!",
    "¡Que la magia de estas fiestas abrace a toda tu familia!",
    "¡Qué noble intención, un abrazo enorme desde el Polo Norte!",
    "¡Mis duendes ya tomaron nota de este hermoso deseo!",
    "¡Que esa ilusión brille tanto como la estrella del árbol!",
    "¡Muchas gracias por compartir tu corazón en esta noche tan especial!",
    "¡Ojalá cada palabra de este deseo se haga realidad muy pronto!",
    "¡Desde el taller te enviamos los mejores deseos y mucha alegría!",
    "¡Qué espíritu navideño tan hermoso, felicidades!",
    "¡La esfera mágica ya guardó tu deseo entre sus copos de nieve!"
  ];

  let author = "Un amigo";
  let message = "";

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    author = String(body.author || "Un amigo").trim().slice(0, 36) || "Un amigo";
    message = String(body.message || "").trim().slice(0, 140);

    if (!message) {
      res.status(400).json({ error: "Mensaje vacío" });
      return;
    }

    const randIntro = INTROS[Math.floor(Math.random() * INTROS.length)];
    const randClosing = CLOSINGS[Math.floor(Math.random() * CLOSINGS.length)];
    const fallbackScript = `${randIntro} ${author} desea: ${message}. ${randClosing}`;

    if (!OPENAI_API_KEY) {
      res.status(200).json({ script: fallbackScript, intro: randIntro, closing: randClosing, ai: false });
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
        temperature: 1.0,
        max_tokens: 130,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Eres Santa Claus en tu taller de juguetes leyendo deseos navideños en vivo. " +
              "Devuelve un JSON con exactamente 2 claves: \"intro\" y \"closing\".\n" +
              "- \"intro\": Una frase corta, espontánea y MUY VARIADA en español para presentar la carta (NO uses siempre 'Jo, jo, jo'; varía con expresiones cálidas, distintas cada vez). Máximo 90 caracteres.\n" +
              "- \"closing\": Una reacción cálida, personalizada al tema del deseo que escribió la persona, en 1 frase corta. Máximo 110 caracteres."
          },
          {
            role: "user",
            content: `Autor: ${author}\nDeseo: "${message}"`
          }
        ]
      })
    });

    if (!resp.ok) {
      res.status(200).json({ script: fallbackScript, intro: randIntro, closing: randClosing, ai: false, openaiStatus: resp.status });
      return;
    }

    const data = await resp.json();
    const rawJson = data?.choices?.[0]?.message?.content || "{}";
    let parsed = {};
    try { parsed = JSON.parse(rawJson); } catch { parsed = {}; }

    const intro = (parsed.intro || randIntro).trim();
    const closing = (parsed.closing || randClosing).trim();
    const script = `${intro} ${author} desea: "${message}". ${closing}`;

    res.status(200).json({ script: script.slice(0, 380), intro, closing, ai: true });
  } catch {
    const randIntro = INTROS[Math.floor(Math.random() * INTROS.length)];
    const randClosing = CLOSINGS[Math.floor(Math.random() * CLOSINGS.length)];
    const safeWish = message ? `${author} desea: "${message}".` : "Tenemos un hermoso deseo navideño.";
    res.status(200).json({
      script: `${randIntro} ${safeWish} ${randClosing}`,
      intro: randIntro,
      closing: randClosing,
      ai: false
    });
  }
}
