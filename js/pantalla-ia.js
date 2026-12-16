/**
 * ============================================================================
 * Esfera de Deseos — Proyección Voz IA & Avatar Lip-Sync (pantalla-ia.html)
 * ============================================================================
 */
(function () {
  "use strict";

  const iaBgVideo = document.getElementById("iaBgVideo");
  const snowCanvas = document.getElementById("iaSnowCanvas");
  const avatarCanvas = document.getElementById("avatarCanvas");
  const avatarRing = document.getElementById("avatarRing");
  const unlockAudioBtn = document.getElementById("unlockAudioBtn");
  const providerLabel = document.getElementById("providerLabel");
  const iaWishText = document.getElementById("iaWishText");
  const iaWishAuthor = document.getElementById("iaWishAuthor");
  const iaSpeakingBadge = document.getElementById("iaSpeakingBadge");

  // Ocultar video si aún no existe assets/bg/esfera-ia-loop.mp4
  iaBgVideo?.addEventListener("error", () => {
    iaBgVideo.style.display = "none";
  });

  // --------------------------------------------------------------------------
  // 1. Nieve de fondo 60FPS
  // --------------------------------------------------------------------------
  function initSnow() {
    const ctx = snowCanvas.getContext("2d");
    let w = 0;
    let h = 0;
    const flakes = [];

    function resize() {
      w = snowCanvas.width = window.innerWidth;
      h = snowCanvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    for (let i = 0; i < 80; i++) {
      flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 2.4,
        vy: 0.45 + Math.random() * 0.9,
        vx: (Math.random() - 0.5) * 0.4,
        alpha: 0.2 + Math.random() * 0.5
      });
    }

    function loop() {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.x += f.vx;
        f.y += f.vy;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  // --------------------------------------------------------------------------
  // 2. Motor de Audio IA + Lip-Sync en Tiempo Real (AnalyserNode)
  // --------------------------------------------------------------------------
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let audioUnlocked = false;
  let isSpeaking = false;
  let simulatedMouth = 0;
  let backendProvider = "none"; // "elevenlabs" | "openai" | "none"
  let lastShownWish = null;

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        freqData = new Uint8Array(analyser.frequencyBinCount);
        analyser.connect(audioCtx.destination);
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    audioUnlocked = true;
    unlockAudioBtn?.classList.add("is-unlocked");
  }

  unlockAudioBtn?.addEventListener("click", () => {
    ensureAudioContext();
    if (!isProcessingQueue && speechQueue.length === 0 && lastShownWish) {
      enqueueWish(lastShownWish);
    } else if (!isProcessingQueue && speechQueue.length === 0 && !lastShownWish) {
      enqueueWish({
        id: "_welcome",
        author: "Santa Claus",
        message: "¡Jo, jo, jo! La esfera de deseos está lista para leer sus mensajes navideños."
      });
    }
  });

  function getMouthOpenAmount(now) {
    if (!isSpeaking) return 0;
    if (analyser && freqData) {
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      const bins = Math.min(10, freqData.length);
      for (let i = 1; i < bins; i++) sum += freqData[i];
      const energy = Math.min(1, sum / ((bins - 1) * 145));
      if (energy > 0.02) return energy;
    }
    simulatedMouth = 0.25 + 0.55 * Math.abs(Math.sin(now * 0.016)) * Math.abs(Math.cos(now * 0.009));
    return simulatedMouth;
  }

  // --------------------------------------------------------------------------
  // 3. Renderizado del Avatar Navideño con Lip-Sync
  // --------------------------------------------------------------------------
  function initAvatarRenderer() {
    const ctx = avatarCanvas.getContext("2d");
    const w = avatarCanvas.width;
    const h = avatarCanvas.height;
    let blinkTimer = 0;
    let isBlinking = false;

    function drawAvatar(now) {
      ctx.clearRect(0, 0, w, h);
      const mouthOpen = getMouthOpenAmount(now);
      const bob = isSpeaking ? Math.sin(now * 0.008) * 3.5 : Math.sin(now * 0.002) * 1.5;

      blinkTimer += 1;
      if (blinkTimer > 190) { isBlinking = true; }
      if (blinkTimer > 200) { isBlinking = false; blinkTimer = 0; }

      const cx = w * 0.5;
      const cy = h * 0.54 + bob;

      if (isSpeaking) {
        const aura = ctx.createRadialGradient(cx, cy, 40, cx, cy, 180);
        aura.addColorStop(0, `rgba(255, 209, 102, ${0.15 + mouthOpen * 0.25})`);
        aura.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, w, h);
      }

      // Traje rojo navideño (hombros)
      ctx.fillStyle = "#b91c1c";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 125, 130, 80, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Cuello blanco peludo
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 68, 72, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rostro cálido
      ctx.fillStyle = "#f6c9a5";
      ctx.beginPath();
      ctx.arc(cx, cy, 68, 0, Math.PI * 2);
      ctx.fill();

      // Mejillas sonrojadas
      ctx.fillStyle = "rgba(230, 57, 70, 0.24)";
      ctx.beginPath();
      ctx.ellipse(cx - 38, cy + 10, 14, 9, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 38, cy + 10, 14, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Barba blanca esponjosa
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(cx, cy + 28, 66, 0, Math.PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - 36, cy + 36, 26, 0, Math.PI * 2);
      ctx.arc(cx + 36, cy + 36, 26, 0, Math.PI * 2);
      ctx.arc(cx, cy + 60, 32, 0, Math.PI * 2);
      ctx.fill();

      // Ojos expresivos
      ctx.fillStyle = "#1e293b";
      if (isBlinking) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#1e293b";
        ctx.beginPath();
        ctx.moveTo(cx - 32, cy - 12);
        ctx.lineTo(cx - 16, cy - 12);
        ctx.moveTo(cx + 16, cy - 12);
        ctx.lineTo(cx + 32, cy - 12);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx - 24, cy - 12, 6, 0, Math.PI * 2);
        ctx.arc(cx + 24, cy - 12, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx - 22, cy - 14, 2.2, 0, Math.PI * 2);
        ctx.arc(cx + 26, cy - 14, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cejas blancas
      const browLift = isSpeaking ? -mouthOpen * 4 : 0;
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 35, cy - 26 + browLift);
      ctx.quadraticCurveTo(cx - 24, cy - 31 + browLift, cx - 13, cy - 26 + browLift);
      ctx.moveTo(cx + 13, cy - 26 + browLift);
      ctx.quadraticCurveTo(cx + 24, cy - 31 + browLift, cx + 35, cy - 26 + browLift);
      ctx.stroke();

      // Boca sincronizada con la voz IA (Lip-Sync)
      const openH = 3 + mouthOpen * 22;
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 32, 16 + mouthOpen * 4, openH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bigote blanco encima de la boca
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(cx - 16, cy + 20, 20, 9, -0.18, 0, Math.PI * 2);
      ctx.ellipse(cx + 16, cy + 20, 20, 9, 0.18, 0, Math.PI * 2);
      ctx.fill();

      // Nariz
      ctx.fillStyle = "#e8997a";
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 9, 0, Math.PI * 2);
      ctx.fill();

      // Gorro navideño
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(cx - 66, cy - 42);
      ctx.quadraticCurveTo(cx - 10, cy - 135, cx + 82, cy - 82);
      ctx.lineTo(cx + 66, cy - 42);
      ctx.closePath();
      ctx.fill();

      // Pompón y borde blanco del gorro
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(cx - 72, cy - 52, 144, 22, 11);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 85, cy - 80, 15, 0, Math.PI * 2);
      ctx.fill();

      requestAnimationFrame(drawAvatar);
    }
    requestAnimationFrame(drawAvatar);
  }

  // --------------------------------------------------------------------------
  // 4. Cola de Lectura con Voz IA (ElevenLabs / OpenAI / Fallback Navegador)
  // --------------------------------------------------------------------------
  const speechQueue = [];
  let isProcessingQueue = false;
  let knownWishIds = new Set();
  let autoReadIA = true;

  const healthReady = fetch("/api/health")
    .then((r) => r.json())
    .then((data) => {
      if (data.elevenlabs) {
        backendProvider = "elevenlabs";
        providerLabel.textContent = "Voz IA: ElevenLabs (Santa Claus)";
      } else if (data.openai) {
        backendProvider = "openai";
        providerLabel.textContent = "Voz IA: OpenAI + Lip-Sync";
      } else {
        backendProvider = "none";
        providerLabel.textContent = "Modo Estático (TTS Navegador)";
      }
    })
    .catch(() => {
      backendProvider = "none";
      providerLabel.textContent = "Modo Estático (TTS Navegador)";
    });

  function setSpeakingUI(active, wish = null) {
    isSpeaking = active;
    avatarRing?.classList.toggle("is-speaking", active);
    iaSpeakingBadge?.classList.toggle("is-hidden", !active);
    if (wish) {
      lastShownWish = wish;
      iaWishText.textContent = `“${wish.message}”`;
      iaWishAuthor.textContent = `— ${wish.author}`;
    }
  }

  async function speakWithBackend(text) {
    const resp = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, provider: backendProvider === "none" ? "auto" : backendProvider })
    });
    if (!resp.ok) throw new Error(`TTS API ${resp.status}`);
    const usedProv = resp.headers.get("X-TTS-Provider") || backendProvider;
    const usedVoice = resp.headers.get("X-TTS-Voice-Id") || "";
    if (providerLabel && usedVoice) {
      providerLabel.textContent = `Voz IA: ${usedProv} (${usedVoice.slice(0, 10)}…)`;
    }
    const blob = await resp.blob();
    const audioUrl = URL.createObjectURL(blob);

    return new Promise((resolve, reject) => {
      const audio = new Audio(audioUrl);
      audio.crossOrigin = "anonymous";

      try {
        if (audioCtx && analyser) {
          if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
          const srcNode = audioCtx.createMediaElementSource(audio);
          srcNode.connect(analyser);
        }
      } catch {
        // Si createMediaElementSource falla, reproduce directo sin AnalyserNode
      }

      const cleanup = () => URL.revokeObjectURL(audioUrl);
      audio.onended = () => { cleanup(); resolve(); };
      audio.onerror = () => { cleanup(); reject(new Error("Audio playback error")); };
      audio.play().catch((err) => {
        cleanup();
        unlockAudioBtn?.classList.remove("is-unlocked");
        audioUnlocked = false;
        reject(err);
      });
    });
  }

  function speakWithBrowser(text) {
    return new Promise((resolve) => {
      if (!("speechSynthesis" in window)) {
        setTimeout(resolve, 2500);
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "es-ES";
      utter.rate = 0.96;
      utter.onend = resolve;
      utter.onerror = resolve;
      window.speechSynthesis.speak(utter);
    });
  }

  async function processQueue() {
    if (isProcessingQueue || speechQueue.length === 0) return;
    isProcessingQueue = true;

    await healthReady;

    while (speechQueue.length > 0) {
      const wish = speechQueue.shift();
      setSpeakingUI(true, wish);
      const script = wish.id === "_welcome" ? wish.message : `${wish.author} desea: ${wish.message}`;
      try {
        if (backendProvider !== "none") {
          await speakWithBackend(script);
        } else {
          await speakWithBrowser(script);
        }
      } catch (err) {
        console.warn("Reproducción IA falló o requiere clic para audio:", err?.message || err);
        if (backendProvider === "none") {
          await speakWithBrowser(script);
        } else {
          await new Promise((r) => setTimeout(r, 3500));
        }
      }
      setSpeakingUI(false);
      await new Promise((r) => setTimeout(r, 650));
    }

    isProcessingQueue = false;
  }

  function enqueueWish(wish) {
    if (!wish) return;
    speechQueue.push(wish);
    processQueue();
  }

  initSnow();
  initAvatarRenderer();

  let allWishes = [];
  window.EsferaDB.init().then(() => {
    window.EsferaDB.subscribeSettings((settings) => {
      autoReadIA = settings.autoReadIA !== false;
    });

    window.EsferaDB.subscribeWishes((wishes) => {
      allWishes = wishes;
      const approved = wishes.filter((w) => w.status === "approved");
      const newOnes = approved.filter((w) => !knownWishIds.has(w.id));
      knownWishIds = new Set(approved.map((w) => w.id));

      if (autoReadIA) {
        newOnes.forEach((w) => enqueueWish(w));
      }
    });

    window.EsferaDB.subscribeCommands((cmd) => {
      if ((cmd.type === "readAloud" || cmd.type === "highlight") && cmd.wishId) {
        const found = allWishes.find((w) => w.id === cmd.wishId);
        if (found) enqueueWish(found);
      }
    });
  });
})();
