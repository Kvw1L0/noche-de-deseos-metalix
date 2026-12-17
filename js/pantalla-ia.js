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
  // 3. Renderizado de Santa Cuerpo Completo en Taller de Juguetes Navideños
  // --------------------------------------------------------------------------
  function initAvatarRenderer() {
    const ctx = avatarCanvas.getContext("2d");
    const w = avatarCanvas.width;
    const h = avatarCanvas.height;
    let blinkTimer = 0;
    let isBlinking = false;

    const windowFlakes = Array.from({ length: 24 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.004 + Math.random() * 0.006,
      r: 1.5 + Math.random() * 1.8
    }));

    function drawWorkshopBackground(now, mouthOpen) {
      // Pared de madera cálida del taller
      const wallGrad = ctx.createLinearGradient(0, 0, 0, h * 0.78);
      wallGrad.addColorStop(0, "#231209");
      wallGrad.addColorStop(0.55, "#3a1e0e");
      wallGrad.addColorStop(1, "#2a1409");
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, w, h * 0.78);

      // Listones verticales sutiles
      ctx.strokeStyle = "rgba(0, 0, 0, 0.22)";
      ctx.lineWidth = 2;
      for (let x = 40; x < w; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h * 0.78);
        ctx.stroke();
      }

      // Piso de madera del taller
      const floorGrad = ctx.createLinearGradient(0, h * 0.78, 0, h);
      floorGrad.addColorStop(0, "#4a2813");
      floorGrad.addColorStop(1, "#1e0e06");
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, h * 0.78, w, h * 0.22);

      // Viga superior de madera
      ctx.fillStyle = "#1b0d06";
      ctx.fillRect(0, 0, w, 34);

      // Ventana nevada (izquierda)
      const wx = 34, wy = 78, ww = 126, wh = 148;
      ctx.fillStyle = "#08182e";
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 12);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 12);
      ctx.clip();
      for (const wf of windowFlakes) {
        wf.y += wf.vy;
        if (wf.y > 1) wf.y = 0;
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.beginPath();
        ctx.arc(wx + wf.x * ww, wy + wf.y * wh, wf.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = "#6b3d1e";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 12);
      ctx.moveTo(wx + ww * 0.5, wy);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.moveTo(wx, wy + wh * 0.5);
      ctx.lineTo(wx + ww, wy + wh * 0.5);
      ctx.stroke();

      // Estantería con juguetes y regalos (derecha)
      const sx = w - 165;
      [115, 210].forEach((sy, shelfIdx) => {
        ctx.fillStyle = "#5c3217";
        ctx.fillRect(sx, sy, 136, 12);
        // Regalos en la repisa
        ctx.fillStyle = shelfIdx === 0 ? "#dc2626" : "#16a34a";
        ctx.fillRect(sx + 14, sy - 38, 34, 38);
        ctx.fillStyle = "#ffd166";
        ctx.fillRect(sx + 28, sy - 38, 6, 38);
        ctx.fillRect(sx + 14, sy - 22, 34, 6);

        ctx.fillStyle = shelfIdx === 0 ? "#2563eb" : "#eab308";
        ctx.fillRect(sx + 60, sy - 30, 28, 30);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx + 72, sy - 30, 4, 30);

        // Osito / juguete redondo
        ctx.fillStyle = "#b45309";
        ctx.beginPath();
        ctx.arc(sx + 112, sy - 16, 14, 0, Math.PI * 2);
        ctx.arc(sx + 112, sy - 34, 10, 0, Math.PI * 2);
        ctx.arc(sx + 104, sy - 42, 4, 0, Math.PI * 2);
        ctx.arc(sx + 120, sy - 42, 4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Chimenea acogedora (abajo izquierda)
      const fx = 24, fy = h * 0.56, fw = 128, fh = h * 0.22;
      ctx.fillStyle = "#572916";
      ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = "#180c06";
      ctx.beginPath();
      ctx.roundRect(fx + 20, fy + 32, fw - 40, fh - 32, [34, 34, 0, 0]);
      ctx.fill();
      const fireFlicker = 0.75 + 0.25 * Math.sin(now * 0.014) + mouthOpen * 0.2;
      const fireGlow = ctx.createRadialGradient(fx + fw * 0.5, fy + fh - 12, 4, fx + fw * 0.5, fy + fh - 22, 75);
      fireGlow.addColorStop(0, `rgba(255, 230, 140, ${0.95 * fireFlicker})`);
      fireGlow.addColorStop(0.45, `rgba(249, 115, 22, ${0.65 * fireFlicker})`);
      fireGlow.addColorStop(1, "rgba(220, 38, 38, 0)");
      ctx.fillStyle = fireGlow;
      ctx.beginPath();
      ctx.arc(fx + fw * 0.5, fy + fh - 20, 75, 0, Math.PI * 2);
      ctx.fill();

      // Saco de regalos en el piso (abajo derecha)
      ctx.fillStyle = "#991b1b";
      ctx.beginPath();
      ctx.ellipse(w - 88, h * 0.79, 48, 38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(w - 110, h * 0.73, 44, 6);

      // Luces navideñas colgantes arriba
      ctx.strokeStyle = "#14532d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 32);
      ctx.quadraticCurveTo(w * 0.25, 62, w * 0.5, 34);
      ctx.quadraticCurveTo(w * 0.75, 62, w, 32);
      ctx.stroke();

      const bulbColors = ["#ef4444", "#fbbf24", "#22c55e", "#38bdf8", "#a855f7"];
      for (let i = 1; i <= 9; i++) {
        const u = i / 10;
        const bx = u * w;
        const by = 34 + Math.sin(u * Math.PI * 2) * 14 + 8;
        const col = bulbColors[i % bulbColors.length];
        const pulse = 0.65 + 0.35 * Math.sin(now * 0.005 + i);
        ctx.fillStyle = col;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    function drawAvatar(now) {
      ctx.clearRect(0, 0, w, h);
      const mouthOpen = getMouthOpenAmount(now);
      drawWorkshopBackground(now, mouthOpen);

      const bob = isSpeaking ? Math.sin(now * 0.007) * 3 : Math.sin(now * 0.002) * 1.5;
      const gesture = isSpeaking ? Math.sin(now * 0.009) * (10 + mouthOpen * 18) : Math.sin(now * 0.002) * 3;

      blinkTimer += 1;
      if (blinkTimer > 190) isBlinking = true;
      if (blinkTimer > 200) { isBlinking = false; blinkTimer = 0; }

      const cx = w * 0.5;
      const headY = 192 + bob;

      // Sombra de Santa en el piso
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.beginPath();
      ctx.ellipse(cx, 608, 92, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Piernas (pantalón rojo)
      ctx.fillStyle = "#b91c1c";
      ctx.beginPath();
      ctx.roundRect(cx - 46, 465, 38, 105, 14);
      ctx.roundRect(cx + 8, 465, 38, 105, 14);
      ctx.fill();

      // Botas negras con borde blanco
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(cx - 56, 554, 52, 46, [10, 10, 16, 16]);
      ctx.roundRect(cx + 4, 554, 52, 46, [10, 10, 16, 16]);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.roundRect(cx - 50, 548, 44, 14, 6);
      ctx.roundRect(cx + 6, 548, 44, 14, 6);
      ctx.fill();

      // Brazo izquierdo (gesticula hacia afuera)
      ctx.save();
      ctx.translate(cx - 72, 290 + bob);
      ctx.rotate((-12 + gesture * 0.4) * (Math.PI / 180));
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.roundRect(-18, 0, 34, 110, 16);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.roundRect(-20, 96, 38, 16, 8);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 122, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Brazo derecho (gesticula animadamente hacia la tarjeta de deseo)
      ctx.save();
      ctx.translate(cx + 72, 290 + bob);
      ctx.rotate((-24 - gesture * 1.1) * (Math.PI / 180));
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.roundRect(-16, 0, 34, 112, 16);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.roundRect(-18, 98, 38, 16, 8);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 124, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Abrigo rojo (cuerpo completo)
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(cx - 74, 265 + bob);
      ctx.quadraticCurveTo(cx - 102, 430 + bob, cx - 88, 492 + bob);
      ctx.lineTo(cx + 88, 492 + bob);
      ctx.quadraticCurveTo(cx + 102, 430 + bob, cx + 74, 265 + bob);
      ctx.closePath();
      ctx.fill();

      // Borde inferior blanco del abrigo
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.roundRect(cx - 92, 476 + bob, 184, 24, 12);
      ctx.fill();

      // Tira vertical blanca central
      ctx.fillRect(cx - 12, 265 + bob, 24, 215);

      // Cinturón negro con hebilla dorada
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(cx - 86, 388 + bob, 172, 26);
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 6;
      ctx.strokeRect(cx - 22, 384 + bob, 44, 34);

      // Cuello blanco
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.ellipse(cx, headY + 56, 56, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cabeza / Rostro
      ctx.fillStyle = "#f6c9a5";
      ctx.beginPath();
      ctx.arc(cx, headY, 54, 0, Math.PI * 2);
      ctx.fill();

      // Mejillas
      ctx.fillStyle = "rgba(230, 57, 70, 0.24)";
      ctx.beginPath();
      ctx.ellipse(cx - 30, headY + 8, 11, 7, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30, headY + 8, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Barba blanca
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(cx, headY + 22, 52, 0, Math.PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - 28, headY + 28, 22, 0, Math.PI * 2);
      ctx.arc(cx + 28, headY + 28, 22, 0, Math.PI * 2);
      ctx.arc(cx, headY + 48, 26, 0, Math.PI * 2);
      ctx.fill();

      // Ojos
      ctx.fillStyle = "#1e293b";
      if (isBlinking) {
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = "#1e293b";
        ctx.beginPath();
        ctx.moveTo(cx - 26, headY - 10);
        ctx.lineTo(cx - 12, headY - 10);
        ctx.moveTo(cx + 12, headY - 10);
        ctx.lineTo(cx + 26, headY - 10);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx - 19, headY - 10, 4.8, 0, Math.PI * 2);
        ctx.arc(cx + 19, headY - 10, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx - 17, headY - 12, 1.8, 0, Math.PI * 2);
        ctx.arc(cx + 21, headY - 12, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cejas
      const browLift = isSpeaking ? -mouthOpen * 3.5 : 0;
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 28, headY - 21 + browLift);
      ctx.quadraticCurveTo(cx - 19, headY - 25 + browLift, cx - 10, headY - 21 + browLift);
      ctx.moveTo(cx + 10, headY - 21 + browLift);
      ctx.quadraticCurveTo(cx + 19, headY - 25 + browLift, cx + 28, headY - 21 + browLift);
      ctx.stroke();

      // Boca Lip-Sync
      const openH = 2.5 + mouthOpen * 18;
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.ellipse(cx, headY + 25, 13 + mouthOpen * 3, openH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bigote
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(cx - 13, headY + 15, 16, 7.5, -0.18, 0, Math.PI * 2);
      ctx.ellipse(cx + 13, headY + 15, 16, 7.5, 0.18, 0, Math.PI * 2);
      ctx.fill();

      // Nariz
      ctx.fillStyle = "#e8997a";
      ctx.beginPath();
      ctx.arc(cx, headY + 4, 7.5, 0, Math.PI * 2);
      ctx.fill();

      // Gorro navideño
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(cx - 52, headY - 34);
      ctx.quadraticCurveTo(cx - 8, headY - 108, cx + 66, headY - 66);
      ctx.lineTo(cx + 52, headY - 34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(cx - 58, headY - 42, 116, 18, 9);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 68, headY - 64, 12, 0, Math.PI * 2);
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
