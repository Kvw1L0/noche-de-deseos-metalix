/**
 * ============================================================================
 * Esfera de Deseos — Taller de Santa con Storyboard & Voz IA (pantalla-ia.html)
 * ============================================================================
 */
(function () {
  "use strict";

  const iaBgVideo = document.getElementById("iaBgVideo");
  const avatarCanvas = document.getElementById("avatarCanvas");
  const avatarRing = document.getElementById("avatarRing");
  const unlockAudioBtn = document.getElementById("unlockAudioBtn");
  const providerLabel = document.getElementById("providerLabel");
  const iaWishText = document.getElementById("iaWishText");
  const iaWishAuthor = document.getElementById("iaWishAuthor");
  const iaSantaReply = document.getElementById("iaSantaReply");
  const iaSpeakingBadge = document.getElementById("iaSpeakingBadge");

  iaBgVideo?.addEventListener("error", () => {
    iaBgVideo.style.display = "none";
  });

  // --------------------------------------------------------------------------
  // 1. Audio Context + Música Navideña (Auto-Ducking) + Cascabeles
  // --------------------------------------------------------------------------
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let musicGain = null;
  let voiceGain = null;
  let musicStarted = false;
  let usingRealMusicFile = false;
  let realMusicAudio = null;
  let musicEnabledIA = true;
  let stagePausedIA = false;
  let musicVolumeIA = 0.5;
  let voiceVolumeIA = 1.0;
  let audioUnlocked = false;
  let isSpeaking = false;
  let simulatedMouth = 0;
  let backendProvider = "none";
  let lastShownWish = null;
  let currentAudio = null;
  let skipCurrentResolver = null;
  let skipRequested = false;

  const MUSIC_VOL_NORMAL = 0.22;
  const MUSIC_VOL_DUCKED = 0.04;

  function updateMusicVolume(shouldDuck) {
    const effective = (!musicEnabledIA || stagePausedIA)
      ? 0
      : (shouldDuck ? MUSIC_VOL_DUCKED : MUSIC_VOL_NORMAL) * musicVolumeIA;
    if (realMusicAudio) {
      realMusicAudio.volume = (!musicEnabledIA || stagePausedIA)
        ? 0
        : (shouldDuck ? 0.12 : 0.45) * musicVolumeIA;
    }
    if (!audioCtx || !musicGain) return;
    const now = audioCtx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(musicGain.gain.value, now);
    musicGain.gain.linearRampToValueAtTime(effective, now + (shouldDuck ? 0.35 : 0.85));
  }

  function updateVoiceVolume() {
    if (currentAudio) {
      currentAudio.volume = Math.max(0, Math.min(1, voiceVolumeIA));
    }
    if (audioCtx && voiceGain) {
      const now = audioCtx.currentTime;
      voiceGain.gain.cancelScheduledValues(now);
      voiceGain.gain.setValueAtTime(voiceGain.gain.value, now);
      voiceGain.gain.linearRampToValueAtTime(stagePausedIA ? 0 : voiceVolumeIA, now + 0.12);
    }
  }

  function stopCurrentSpeech() {
    skipRequested = true;
    if (currentAudio) {
      try {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch {}
    }
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    if (skipCurrentResolver) {
      const fn = skipCurrentResolver;
      skipCurrentResolver = null;
      fn();
    }
  }

  function playSynthSleighBell() {
    if (!audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    [1318.5, 1567.98, 2093.0].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      g.gain.setValueAtTime(0.001, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.055 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.38);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.42);
    });
  }

  function playSleighBell() {
    if (stagePausedIA) return;
    const sfx = new Audio("assets/sfx/cascabel.mp3");
    sfx.volume = Math.max(0.15, voiceVolumeIA * 0.65);
    sfx.play().catch(() => {
      playSynthSleighBell();
    });
  }

  function startBackgroundMusic() {
    if (musicStarted || !audioCtx || !musicGain) return;
    musicStarted = true;

    // Si existe assets/sfx/taller-musica.mp3 lo usa automáticamente; si no, usa caja musical Web Audio
    const bgAudio = new Audio("assets/sfx/taller-musica.mp3");
    bgAudio.loop = true;
    bgAudio.volume = (!musicEnabledIA || stagePausedIA) ? 0 : 0.45 * musicVolumeIA;
    bgAudio.play().then(() => {
      usingRealMusicFile = true;
      realMusicAudio = bgAudio;
    }).catch(() => {
      usingRealMusicFile = false;
    });

    const carolNotes = [
      659.25, 659.25, 659.25, 0,
      659.25, 659.25, 659.25, 0,
      659.25, 783.99, 523.25, 587.33, 659.25, 0,
      698.46, 698.46, 698.46, 698.46,
      698.46, 659.25, 659.25, 659.25,
      587.33, 587.33, 659.25, 587.33, 783.99, 0
    ];
    let step = 0;

    setInterval(() => {
      if (usingRealMusicFile) return;
      if (!audioCtx || audioCtx.state !== "running" || !musicEnabledIA || stagePausedIA) return;
      const freq = carolNotes[step % carolNotes.length];
      step += 1;
      if (!freq) return;

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      noteGain.gain.setValueAtTime(0.001, now);
      noteGain.gain.exponentialRampToValueAtTime(0.26, now + 0.02);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(noteGain);
      noteGain.connect(musicGain);
      osc.start(now);
      osc.stop(now + 0.45);
    }, 460);
  }

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        freqData = new Uint8Array(analyser.frequencyBinCount);

        voiceGain = audioCtx.createGain();
        voiceGain.gain.setValueAtTime(stagePausedIA ? 0 : voiceVolumeIA, audioCtx.currentTime);
        analyser.connect(voiceGain);
        voiceGain.connect(audioCtx.destination);

        musicGain = audioCtx.createGain();
        const initMusicVol = (!musicEnabledIA || stagePausedIA) ? 0 : MUSIC_VOL_NORMAL * musicVolumeIA;
        musicGain.gain.setValueAtTime(initMusicVol, audioCtx.currentTime);
        musicGain.connect(audioCtx.destination);
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    startBackgroundMusic();
    audioUnlocked = true;
    unlockAudioBtn?.classList.add("is-unlocked");
  }

  unlockAudioBtn?.addEventListener("click", () => {
    ensureAudioContext();
    if (!isProcessingQueue && speechQueue.length === 0 && lastShownWish) {
      enqueueWish(lastShownWish, false);
    } else if (!isProcessingQueue && speechQueue.length === 0 && !lastShownWish) {
      enqueueWish({
        id: "_welcome",
        author: "Santa Claus",
        message: "Bienvenidos a mi taller de juguetes. Escriban sus deseos en la esfera de cristal."
      }, false);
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
  // 2. Storyboard de Santa + Cinta de Regalos + Chispas + Ráfaga de Nieve
  // --------------------------------------------------------------------------
  // Fases del Storyboard: "idle" | "pickup" | "approach" | "speaking" | "retreat"
  let santaAct = "idle";
  let santaScale = 1.0;
  let santaOffsetX = 0;
  let santaOffsetY = 0;
  let letterOpenAmt = 0; // 0 = cerrada, 1 = abierta y brillante
  let workshopSnowBoost = 0;

  const conveyorGifts = [];
  const workshopSparks = [];
  const magicSnow = [];
  const GIFT_COLORS = ["#dc2626", "#16a34a", "#2563eb", "#9333ea", "#d97706"];

  function spawnGoldenSparks(x, y, count = 26) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 4.5;
      workshopSparks.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.5,
        life: 1,
        decay: 0.018 + Math.random() * 0.02,
        r: 2 + Math.random() * 3.5
      });
    }
  }

  function spawnConveyorGift(authorName) {
    conveyorGifts.push({
      progress: 0,
      color: GIFT_COLORS[Math.floor(Math.random() * GIFT_COLORS.length)],
      label: (authorName || "Deseo").slice(0, 12),
      h: 34 + Math.random() * 14,
      w: 36 + Math.random() * 12
    });
    if (conveyorGifts.length > 8) conveyorGifts.shift();
  }

  function initFullScreenWorkshop() {
    const ctx = avatarCanvas.getContext("2d");
    let w = 0;
    let h = 0;
    let blinkTimer = 0;
    let isBlinking = false;

    function resize() {
      w = avatarCanvas.width = window.innerWidth;
      h = avatarCanvas.height = window.innerHeight;
      magicSnow.length = 0;
      for (let i = 0; i < 65; i++) {
        magicSnow.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.5 + Math.random() * 2.5,
          vy: 0.5 + Math.random() * 1.1,
          vx: (Math.random() - 0.5) * 0.6,
          alpha: 0.15 + Math.random() * 0.35
        });
      }
    }
    resize();
    window.addEventListener("resize", resize);

    const windowFlakes = Array.from({ length: 36 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.004 + Math.random() * 0.006,
      r: 1.8 + Math.random() * 2.2
    }));

    function drawWorkshopBackground(now, mouthOpen) {
      const horizonY = h * 0.78;

      const wallGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      wallGrad.addColorStop(0, "#1c0e07");
      wallGrad.addColorStop(0.5, "#361b0c");
      wallGrad.addColorStop(1, "#241107");
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, w, horizonY);

      ctx.strokeStyle = "rgba(0, 0, 0, 0.22)";
      ctx.lineWidth = 2;
      for (let x = 50; x < w; x += 72) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, horizonY);
        ctx.stroke();
      }

      const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      floorGrad.addColorStop(0, "#4a2813");
      floorGrad.addColorStop(1, "#180b04");
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      ctx.fillStyle = "#140904";
      ctx.fillRect(0, 0, w, 42);

      // Ventana nevada
      const wx = w * 0.035;
      const wy = h * 0.12;
      const ww = Math.min(200, w * 0.14);
      const wh = Math.min(240, h * 0.30);

      ctx.fillStyle = "#07162c";
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 14);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 14);
      ctx.clip();
      for (const wf of windowFlakes) {
        wf.y += wf.vy * (1 + workshopSnowBoost * 3);
        if (wf.y > 1) wf.y = 0;
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.beginPath();
        ctx.arc(wx + wf.x * ww, wy + wf.y * wh, wf.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = "#6b3d1e";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 14);
      ctx.moveTo(wx + ww * 0.5, wy);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.moveTo(wx, wy + wh * 0.5);
      ctx.lineTo(wx + ww, wy + wh * 0.5);
      ctx.stroke();

      // Chimenea acogedora
      const fx = w * 0.03;
      const fw = Math.min(210, w * 0.15);
      const fh = h * 0.25;
      const fy = horizonY - fh;
      ctx.fillStyle = "#572916";
      ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = "#160a05";
      ctx.beginPath();
      ctx.roundRect(fx + fw * 0.16, fy + fh * 0.22, fw * 0.68, fh * 0.78, [40, 40, 0, 0]);
      ctx.fill();

      const fireFlicker = 0.75 + 0.25 * Math.sin(now * 0.014) + mouthOpen * 0.22;
      const fireGlow = ctx.createRadialGradient(fx + fw * 0.5, horizonY - 14, 6, fx + fw * 0.5, horizonY - 24, fw * 0.65);
      fireGlow.addColorStop(0, `rgba(255, 235, 150, ${0.95 * fireFlicker})`);
      fireGlow.addColorStop(0.45, `rgba(249, 115, 22, ${0.65 * fireFlicker})`);
      fireGlow.addColorStop(1, "rgba(220, 38, 38, 0)");
      ctx.fillStyle = fireGlow;
      ctx.beginPath();
      ctx.arc(fx + fw * 0.5, horizonY - 22, fw * 0.65, 0, Math.PI * 2);
      ctx.fill();

      // Estanterías con regalos
      const sx = w * 0.52;
      const sw = w * 0.42;
      [h * 0.22, h * 0.38].forEach((sy, idx) => {
        ctx.fillStyle = "#5c3217";
        ctx.fillRect(sx, sy, sw, 14);
        for (let g = 0; g < 4; g++) {
          const gx = sx + 24 + g * (sw * 0.23);
          ctx.fillStyle = GIFT_COLORS[(g + idx * 2) % GIFT_COLORS.length];
          ctx.fillRect(gx, sy - 42, 42, 42);
          ctx.fillStyle = "#ffd166";
          ctx.fillRect(gx + 18, sy - 42, 6, 42);
          ctx.fillRect(gx, sy - 24, 42, 6);
        }
      });

      // Cinta transportadora de regalos
      const beltStartX = w * 0.96;
      const beltEndX = w * 0.40;
      const beltY = horizonY - 24;

      ctx.fillStyle = "#292524";
      ctx.beginPath();
      ctx.roundRect(beltEndX, beltY, beltStartX - beltEndX, 26, 13);
      ctx.fill();
      ctx.strokeStyle = "#78716c";
      ctx.lineWidth = 2;
      ctx.stroke();

      const rollShift = (now * 0.04) % 32;
      ctx.fillStyle = "#a8a29e";
      for (let rx = beltEndX + 16 + rollShift; rx < beltStartX - 16; rx += 32) {
        ctx.beginPath();
        ctx.arc(rx, beltY + 13, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = conveyorGifts.length - 1; i >= 0; i--) {
        const gf = conveyorGifts[i];
        gf.progress += 0.0018;
        if (gf.progress >= 1) {
          spawnGoldenSparks(beltEndX, beltY - 20, 14);
          conveyorGifts.splice(i, 1);
          continue;
        }
        const gx = beltStartX - (beltStartX - beltEndX - 30) * gf.progress;
        const gy = beltY - gf.h;
        ctx.fillStyle = gf.color;
        ctx.fillRect(gx, gy, gf.w, gf.h);
        ctx.fillStyle = "#ffd166";
        ctx.fillRect(gx + gf.w * 0.44, gy, 5, gf.h);
        ctx.fillRect(gx, gy + gf.h * 0.42, gf.w, 5);

        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        ctx.fillRect(gx - 4, gy - 18, gf.w + 8, 15);
        ctx.fillStyle = "#1e293b";
        ctx.font = "700 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(gf.label, gx + gf.w * 0.5, gy - 7);
      }

      // Saco de regalos de Santa
      ctx.fillStyle = "#991b1b";
      ctx.beginPath();
      ctx.ellipse(beltEndX - 12, horizonY - 26, 56, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(beltEndX - 36, horizonY - 62, 48, 7);

      // Luces colgantes
      ctx.strokeStyle = "#14532d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 42);
      for (let seg = 1; seg <= 4; seg++) {
        const x0 = ((seg - 1) / 4) * w;
        const x1 = (seg / 4) * w;
        ctx.quadraticCurveTo((x0 + x1) * 0.5, 86, x1, 42);
      }
      ctx.stroke();

      const bulbColors = ["#ef4444", "#fbbf24", "#22c55e", "#38bdf8", "#a855f7"];
      for (let i = 1; i <= 18; i++) {
        const u = i / 19;
        const bx = u * w;
        const by = 48 + Math.abs(Math.sin(u * Math.PI * 4)) * 22;
        const pulse = 0.6 + 0.4 * Math.sin(now * 0.005 + i);
        ctx.fillStyle = bulbColors[i % bulbColors.length];
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(bx, by, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    function drawAvatar(now) {
      ctx.clearRect(0, 0, w, h);
      const mouthOpen = getMouthOpenAmount(now);
      drawWorkshopBackground(now, mouthOpen);

      // Interpolación suave del Storyboard de Santa
      const targetScale = (santaAct === "approach" || santaAct === "speaking") ? 1.24 : 1.0;
      const targetOffX = (santaAct === "approach" || santaAct === "speaking") ? w * 0.04 : 0;
      const targetOffY = (santaAct === "approach" || santaAct === "speaking") ? h * 0.05 : 0;
      const targetLetter = (santaAct === "approach" || santaAct === "speaking") ? 1 : (santaAct === "pickup" ? 0.35 : 0);

      santaScale += (targetScale - santaScale) * 0.07;
      santaOffsetX += (targetOffX - santaOffsetX) * 0.07;
      santaOffsetY += (targetOffY - santaOffsetY) * 0.07;
      letterOpenAmt += (targetLetter - letterOpenAmt) * 0.1;

      const baseScale = Math.min(1.12, Math.max(0.68, h / 720));
      const finalScale = baseScale * santaScale;
      const cx = (w < 900 ? w * 0.5 : w * 0.27) + santaOffsetX;
      const footY = h * 0.85 + santaOffsetY;

      const bob = isSpeaking ? Math.sin(now * 0.007) * 3.5 : Math.sin(now * 0.002) * 1.5;
      const gesture = isSpeaking ? Math.sin(now * 0.009) * (10 + mouthOpen * 18) : Math.sin(now * 0.002) * 3;
      const pickupReach = santaAct === "pickup" ? 38 : 0;
      const headTilt = santaAct === "approach" ? 12 : 0; // Inclina la cabeza para leer la carta

      blinkTimer += 1;
      if (blinkTimer > 190) isBlinking = true;
      if (blinkTimer > 200) { isBlinking = false; blinkTimer = 0; }

      ctx.save();
      ctx.translate(cx, footY);
      ctx.scale(finalScale, finalScale);

      // Sombra en el piso
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.beginPath();
      ctx.ellipse(0, 6, 94, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      const headY = -415 + bob + headTilt * 0.4;

      // Piernas
      ctx.fillStyle = "#b91c1c";
      ctx.beginPath();
      ctx.roundRect(-46, -145, 38, 105, 14);
      ctx.roundRect(8, -145, 38, 105, 14);
      ctx.fill();

      // Botas
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(-56, -54, 52, 48, [10, 10, 16, 16]);
      ctx.roundRect(4, -54, 52, 48, [10, 10, 16, 16]);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.roundRect(-50, -60, 44, 14, 6);
      ctx.roundRect(6, -60, 44, 14, 6);
      ctx.fill();

      // Brazo izquierdo (sostiene la carta cuando está abierta)
      ctx.save();
      ctx.translate(-72, -318 + bob);
      const leftArmAngle = letterOpenAmt > 0.2 ? -38 : (-12 + gesture * 0.4);
      ctx.rotate(leftArmAngle * (Math.PI / 180));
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

      // Brazo derecho (toma la carta en pickup, gesticula en speaking)
      ctx.save();
      ctx.translate(72, -318 + bob);
      ctx.rotate((-24 - gesture * 1.1 - pickupReach) * (Math.PI / 180));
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

      // Abrigo rojo
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(-74, -342 + bob);
      ctx.quadraticCurveTo(-102, -178 + bob, -88, -118 + bob);
      ctx.lineTo(88, -118 + bob);
      ctx.quadraticCurveTo(102, -178 + bob, 74, -342 + bob);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.roundRect(-92, -134 + bob, 184, 24, 12);
      ctx.fill();
      ctx.fillRect(-12, -342 + bob, 24, 212);

      // Cinturón
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-86, -220 + bob, 172, 26);
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 6;
      ctx.strokeRect(-22, -224 + bob, 44, 34);

      // Carta dorada en manos de Santa (Storyboard pickup -> approach -> speaking)
      if (letterOpenAmt > 0.05) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, letterOpenAmt);
        const lx = -12;
        const ly = -255 + bob;
        const lw = 68 * (0.6 + 0.4 * letterOpenAmt);
        const lh = 52;

        ctx.shadowColor = "#FFD166";
        ctx.shadowBlur = 18 * letterOpenAmt;
        ctx.fillStyle = "#fef3c7";
        ctx.strokeStyle = "#d97706";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(lx - lw * 0.5, ly - lh * 0.5, lw, lh, 6);
        ctx.fill();
        ctx.stroke();

        // Líneas de texto en la carta
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 2;
        for (let line = -10; line <= 10; line += 10) {
          ctx.beginPath();
          ctx.moveTo(lx - lw * 0.3, ly + line);
          ctx.lineTo(lx + lw * 0.3, ly + line);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Cuello y cabeza
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.ellipse(0, headY + 56, 56, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f6c9a5";
      ctx.beginPath();
      ctx.arc(0, headY, 54, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(230, 57, 70, 0.24)";
      ctx.beginPath();
      ctx.ellipse(-30, headY + 8, 11, 7, 0, 0, Math.PI * 2);
      ctx.ellipse(30, headY + 8, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Barba
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(0, headY + 22, 52, 0, Math.PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-28, headY + 28, 22, 0, Math.PI * 2);
      ctx.arc(28, headY + 28, 22, 0, Math.PI * 2);
      ctx.arc(0, headY + 48, 26, 0, Math.PI * 2);
      ctx.fill();

      // Ojos (miran hacia abajo en approach para leer la carta)
      const eyeLookY = santaAct === "approach" ? 3 : 0;
      ctx.fillStyle = "#1e293b";
      if (isBlinking) {
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = "#1e293b";
        ctx.beginPath();
        ctx.moveTo(-26, headY - 10 + eyeLookY);
        ctx.lineTo(-12, headY - 10 + eyeLookY);
        ctx.moveTo(12, headY - 10 + eyeLookY);
        ctx.lineTo(26, headY - 10 + eyeLookY);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(-19, headY - 10 + eyeLookY, 4.8, 0, Math.PI * 2);
        ctx.arc(19, headY - 10 + eyeLookY, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(-17, headY - 12 + eyeLookY, 1.8, 0, Math.PI * 2);
        ctx.arc(21, headY - 12 + eyeLookY, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      const browLift = isSpeaking ? -mouthOpen * 3.5 : 0;
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-28, headY - 21 + browLift);
      ctx.quadraticCurveTo(-19, headY - 25 + browLift, -10, headY - 21 + browLift);
      ctx.moveTo(10, headY - 21 + browLift);
      ctx.quadraticCurveTo(19, headY - 25 + browLift, 28, headY - 21 + browLift);
      ctx.stroke();

      // Boca Lip-Sync
      const openH = 2.5 + mouthOpen * 18;
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.ellipse(0, headY + 25, 13 + mouthOpen * 3, openH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bigote y nariz
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(-13, headY + 15, 16, 7.5, -0.18, 0, Math.PI * 2);
      ctx.ellipse(13, headY + 15, 16, 7.5, 0.18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#e8997a";
      ctx.beginPath();
      ctx.arc(0, headY + 4, 7.5, 0, Math.PI * 2);
      ctx.fill();

      // Gorro
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(-52, headY - 34);
      ctx.quadraticCurveTo(-8, headY - 108, 66, headY - 66);
      ctx.lineTo(52, headY - 34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(-58, headY - 42, 116, 18, 9);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(68, headY - 64, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Chispas doradas sobre el taller
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = workshopSparks.length - 1; i >= 0; i--) {
        const sp = workshopSparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.06;
        sp.life -= sp.decay;
        if (sp.life <= 0) { workshopSparks.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(255, 220, 120, ${sp.life})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Ráfaga de nieve mágica cuando baten las esferas en los celulares
      if (workshopSnowBoost > 0.01) {
        workshopSnowBoost = Math.max(0, workshopSnowBoost - 0.008);
      }
      for (const ms of magicSnow) {
        ms.x += ms.vx * (1 + workshopSnowBoost * 4);
        ms.y += ms.vy * (1 + workshopSnowBoost * 4.5);
        if (ms.y > h + 5) { ms.y = -5; ms.x = Math.random() * w; }
        if (ms.x > w + 5) ms.x = -5;
        if (ms.x < -5) ms.x = w + 5;
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, ms.alpha + workshopSnowBoost * 0.6)})`;
        ctx.beginPath();
        ctx.arc(ms.x, ms.y, ms.r + workshopSnowBoost * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(drawAvatar);
    }
    requestAnimationFrame(drawAvatar);
  }

  // --------------------------------------------------------------------------
  // 3. Cola de Lectura + Storyboard (Pickup -> Approach -> Speak -> Retreat)
  // --------------------------------------------------------------------------
  const speechQueue = [];
  let isProcessingQueue = false;
  let knownWishIds = new Set();
  let readHistoryIds = new Set();
  let autoReadIA = true;
  let lastActivityAt = Date.now();

  const healthReady = fetch("/api/health")
    .then((r) => r.json())
    .then((data) => {
      if (data.elevenlabs) {
        backendProvider = "elevenlabs";
        providerLabel.textContent = "Taller IA: ElevenLabs + GPT";
      } else if (data.openai) {
        backendProvider = "openai";
        providerLabel.textContent = "Taller IA: OpenAI + GPT";
      } else {
        backendProvider = "none";
        providerLabel.textContent = "Modo Estático (TTS Navegador)";
      }
    })
    .catch(() => {
      backendProvider = "none";
      providerLabel.textContent = "Modo Estático (TTS Navegador)";
    });

  function setSpeakingUI(active, wish = null, santaScript = "") {
    isSpeaking = active;
    updateMusicVolume(active);
    avatarRing?.classList.toggle("is-speaking", active);
    iaSpeakingBadge?.classList.toggle("is-hidden", !active);
    if (wish) {
      lastShownWish = wish;
      iaWishText.textContent = `“${wish.message}”`;
      iaWishAuthor.textContent = `— ${wish.author}`;
      if (santaScript && wish.id !== "_welcome") {
        iaSantaReply.textContent = santaScript;
        iaSantaReply.classList.remove("is-hidden");
      } else {
        iaSantaReply.classList.add("is-hidden");
      }
    }
  }

  const CLIENT_INTROS = [
    "¡Miren qué lindo mensaje acaba de llegar!",
    "¡Qué alegría leer esta carta desde la esfera!",
    "¡Atención en el taller, escuchen este deseo!",
    "¡Oh, qué hermoso mensaje nos acaban de enviar!",
    "¡Desde el taller de Santa saludamos con cariño!"
  ];

  async function buildSantaReply(wish) {
    if (wish.id === "_welcome" || wish.isCustom) return wish.message;
    if (wish.isGoldenDraw) {
      return `¡Atención en todo el taller! ¡Tenemos un Deseo Dorado ganador! Muchas felicidades a ${wish.author}, quien nos escribió: "${wish.message}". ¡Un fuerte aplauso y feliz Navidad!`;
    }
    try {
      const resp = await fetch("/api/santa-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author: wish.author, message: wish.message })
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.script) return data.script;
      }
    } catch {
      // Fallback variado
    }
    const intro = CLIENT_INTROS[Math.floor(Math.random() * CLIENT_INTROS.length)];
    return `${intro} ${wish.author} desea: "${wish.message}". ¡Que la magia de la Navidad lo haga realidad!`;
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
      audio.volume = stagePausedIA ? 0 : Math.max(0, Math.min(1, voiceVolumeIA));
      currentAudio = audio;

      try {
        if (audioCtx && analyser) {
          if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
          const srcNode = audioCtx.createMediaElementSource(audio);
          srcNode.connect(analyser);
        }
      } catch {
        // Reproducción directa
      }

      const cleanup = () => {
        if (currentAudio === audio) currentAudio = null;
        if (skipCurrentResolver === finish) skipCurrentResolver = null;
        URL.revokeObjectURL(audioUrl);
      };
      const finish = () => { cleanup(); resolve(); };
      skipCurrentResolver = finish;

      audio.onended = finish;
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
      utter.volume = stagePausedIA ? 0 : Math.max(0, Math.min(1, voiceVolumeIA));
      skipCurrentResolver = resolve;
      utter.onend = () => { if (skipCurrentResolver === resolve) skipCurrentResolver = null; resolve(); };
      utter.onerror = () => { if (skipCurrentResolver === resolve) skipCurrentResolver = null; resolve(); };
      window.speechSynthesis.speak(utter);
    });
  }

  async function processQueue() {
    if (isProcessingQueue || speechQueue.length === 0) return;
    isProcessingQueue = true;

    await healthReady;

    while (speechQueue.length > 0) {
      while (stagePausedIA) {
        await new Promise((r) => setTimeout(r, 400));
      }
      const wish = speechQueue.shift();
      skipRequested = false;
      lastActivityAt = Date.now();
      if (wish.id) readHistoryIds.add(wish.id);

      // Acto 1: Toma la carta y genera respuesta IA en paralelo
      santaAct = "pickup";
      const scriptPromise = buildSantaReply(wish);
      await new Promise((r) => setTimeout(r, 750));

      // Acto 2: Se acerca a cámara y abre la carta para leerla
      santaAct = "approach";
      const [script] = await Promise.all([
        scriptPromise,
        new Promise((r) => setTimeout(r, 850))
      ]);

      // Acto 3: Habla con Lip-Sync y Auto-Ducking de música
      if (!skipRequested && !stagePausedIA) {
        santaAct = "speaking";
        setSpeakingUI(true, wish, script);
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
      }

      // Acto 4: Cierre y regreso a espera
      setSpeakingUI(false);
      santaAct = "retreat";
      await new Promise((r) => setTimeout(r, 650));
      santaAct = "idle";
      lastActivityAt = Date.now();
    }

    isProcessingQueue = false;
  }

  function enqueueWish(wish, withBellAndGift = true, prioritize = false) {
    if (!wish) return;
    if (withBellAndGift && wish.id !== "_welcome") {
      spawnConveyorGift(wish.author);
      playSleighBell();
      spawnGoldenSparks(window.innerWidth * 0.52, window.innerHeight * 0.72, 24);
    }
    if (prioritize) {
      speechQueue.unshift(wish);
    } else {
      speechQueue.push(wish);
    }
    processQueue();
  }

  function setupQrShortcut() {
    const overlay = document.getElementById("iaQrOverlay");
    const qrImg = document.getElementById("iaQrImg");
    const qrUrlEl = document.getElementById("iaQrUrl");
    if (!overlay || !qrImg || !qrUrlEl) return;

    const targetUrl = new URL("index.html", window.location.href).href;
    qrUrlEl.textContent = targetUrl;
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(targetUrl)}`;

    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.key === "q" || e.key === "Q") {
        const hidden = overlay.classList.toggle("is-hidden");
        overlay.setAttribute("aria-hidden", String(hidden));
      }
    });
  }

  // Modo Carrusel en Pausa (si pasan 25s sin deseos nuevos, lee uno pendiente de leer)
  let allWishes = [];
  setInterval(() => {
    if (isProcessingQueue || speechQueue.length > 0 || !autoReadIA || stagePausedIA) return;
    if (Date.now() - lastActivityAt < 25000) return;

    const approved = allWishes.filter((w) => w.status === "approved");
    if (approved.length === 0) return;

    let unread = approved.filter((w) => !readHistoryIds.has(w.id));
    if (unread.length === 0) {
      readHistoryIds.clear();
      unread = approved;
    }
    const pick = unread[Math.floor(Math.random() * unread.length)];
    enqueueWish(pick, false);
  }, 5000);

  setupQrShortcut();
  initFullScreenWorkshop();

  window.EsferaDB.init().then(() => {
    window.EsferaDB.subscribeSettings((settings) => {
      autoReadIA = settings.autoReadIA !== false;
      musicEnabledIA = settings.musicEnabledIA !== false;
      stagePausedIA = Boolean(settings.stagePausedIA);
      musicVolumeIA = typeof settings.musicVolumeIA === "number" ? settings.musicVolumeIA : 0.5;
      voiceVolumeIA = typeof settings.voiceVolumeIA === "number" ? settings.voiceVolumeIA : 1.0;

      if (stagePausedIA) {
        stopCurrentSpeech();
      }
      updateMusicVolume(isSpeaking);
      updateVoiceVolume();
    });

    window.EsferaDB.subscribeWishes((wishes) => {
      allWishes = wishes;
      const approved = wishes.filter((w) => w.status === "approved");
      const newOnes = approved.filter((w) => !knownWishIds.has(w.id));
      knownWishIds = new Set(approved.map((w) => w.id));

      if (autoReadIA && !stagePausedIA) {
        newOnes.forEach((w) => enqueueWish(w, true));
      }
    });

    window.EsferaDB.subscribeCommands((cmd) => {
      if ((cmd.type === "readAloud" || cmd.type === "highlight") && cmd.wishId) {
        const found = allWishes.find((w) => w.id === cmd.wishId);
        if (found) enqueueWish(found, true);
      } else if (cmd.type === "shake") {
        workshopSnowBoost = 1.0;
        spawnGoldenSparks(window.innerWidth * 0.28, window.innerHeight * 0.45, 16);
      } else if (cmd.type === "speakCustom" && cmd.text) {
        enqueueWish({
          id: "_custom_" + Date.now(),
          author: "Santa Claus (En Vivo)",
          message: cmd.text,
          isCustom: true
        }, false, true);
      } else if (cmd.type === "goldenDraw" && cmd.wish) {
        workshopSnowBoost = 1.0;
        playSleighBell();
        for (let i = 0; i < 4; i++) {
          setTimeout(() => {
            spawnGoldenSparks(
              window.innerWidth * (0.2 + Math.random() * 0.6),
              window.innerHeight * (0.2 + Math.random() * 0.45),
              34
            );
          }, i * 260);
        }
        enqueueWish({
          id: "_golden_" + Date.now(),
          author: cmd.wish.author || "Invitado Especial",
          message: cmd.wish.message || "",
          isGoldenDraw: true
        }, false, true);
      } else if (cmd.type === "skipWish") {
        stopCurrentSpeech();
      }
    });
  });
})();
