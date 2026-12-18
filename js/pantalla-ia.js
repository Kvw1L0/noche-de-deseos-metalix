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
    if (currentAudio && !currentAudio.paused && analyser && freqData) {
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      const bins = Math.min(10, freqData.length);
      for (let i = 1; i < bins; i++) sum += freqData[i];
      const energy = Math.min(1, sum / ((bins - 1) * 130));
      return energy > 0.015 ? energy : 0;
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
  let santaPose = "read_two_hands";
  const SANTA_POSES = ["read_two_hands", "wave_welcome", "point_magic", "belly_laugh", "celebrate"];

  const SPRITES = {};
  function loadSprite(key, src) {
    const img = new Image();
    const entry = { img, ready: false };
    img.onload = () => { entry.ready = true; };
    img.src = src;
    SPRITES[key] = entry;
  }
  loadSprite("bg", "assets/bg/taller_santa2.png");
  loadSprite("banco", "assets/sprites/banco_taller.png");
  loadSprite("arbol", "assets/sprites/arbol_taller.png");
  loadSprite("duende_frente", "assets/sprites/duende_frente.png");
  loadSprite("duende_34", "assets/sprites/duende_34.png");
  loadSprite("duende_avion", "assets/sprites/duende_avion.png");
  loadSprite("duende_baston", "assets/sprites/duende_baston.png");
  loadSprite("duende_azul_frente", "assets/sprites/duende_azul_frente.png");
  loadSprite("duende_azul_34", "assets/sprites/duende_azul_34.png");
  loadSprite("duende_azul_avion", "assets/sprites/duende_azul_avion.png");
  loadSprite("duende_azul_baston", "assets/sprites/duende_azul_baston.png");
  loadSprite("duende_amarillo_frente", "assets/sprites/duende_amarillo_frente.png");
  loadSprite("duende_amarillo_34", "assets/sprites/duende_amarillo_34.png");
  loadSprite("duende_amarillo_avion", "assets/sprites/duende_amarillo_avion.png");
  loadSprite("duende_amarillo_baston", "assets/sprites/duende_amarillo_baston.png");

  const RIG_PIECES = [
    "Pierna_I", "Pierna_D", "Abrigo", "Cinturon",
    "Manga_alta_I", "Manga_baja_I", "Puno_I", "Manopla_I",
    "Manga_alta_D", "Manga_baja_D", "Puno_D", "Manopla_D",
    "Pelo", "Oreja_I", "Oreja_D", "Cara", "Mejilla_I", "Mejilla_D",
    "Abierto_I", "Cerrado_I", "Abierto_D", "Cerrado_D", "Ceja_I", "Ceja_D",
    "Barba", "Bigote_I", "Bigote_D", "Nariz",
    "Boca_Sonrisa", "Boca_M", "Boca_A", "Boca_O", "Boca_E", "Boca_U",
    "Copa", "Pliegue", "Borde_gorro", "Pompon"
  ];
  RIG_PIECES.forEach((name) => loadSprite(`rig_${name}`, `assets/sprites/santa_rig/${name}.svg`));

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
      h: 32 + Math.random() * 12,
      w: 34 + Math.random() * 10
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

    const windowFlakes = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.003 + Math.random() * 0.005,
      r: 1.6 + Math.random() * 2.0
    }));

    function drawWorkshopBackground(now, mouthOpen) {
      const bgEntry = SPRITES.bg;
      if (bgEntry && bgEntry.ready && bgEntry.img.naturalWidth > 0) {
        const imgW = bgEntry.img.naturalWidth;
        const imgH = bgEntry.img.naturalHeight;
        const scale = Math.max(w / imgW, h / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const dx = (w - drawW) * 0.5;
        const dy = (h - drawH) * 0.5;
        const toX = (nx) => dx + nx * drawW;
        const toY = (ny) => dy + ny * drawH;

        ctx.drawImage(bgEntry.img, dx, dy, drawW, drawH);

        // Capa 1: Nieve cayendo dentro de la ventana central arqueada de taller_santa2
        const winX = toX(0.340);
        const winY = toY(0.145);
        const winW = 0.302 * drawW;
        const winH = 0.395 * drawH;
        for (const wf of windowFlakes) {
          wf.y += wf.vy * (1 + workshopSnowBoost * 2.5);
          if (wf.y > 1) wf.y = 0;
        }
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(winX, winY, winW, winH, [winW * 0.48, winW * 0.48, 8, 8]);
        ctx.clip();
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        for (const wf of windowFlakes) {
          ctx.beginPath();
          ctx.arc(winX + wf.x * winW, winY + wf.y * winH, wf.r * scale * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Capa 2: Fuego parpadeante en la chimenea derecha + luces de guirnalda superior
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const fireX = toX(0.885);
        const fireY = toY(0.565);
        const firePulse = 0.85 + 0.18 * Math.sin(now * 0.012) + mouthOpen * 0.16;
        const fireRad = 0.11 * drawW * firePulse;
        const fireGrad = ctx.createRadialGradient(fireX, fireY, 4, fireX, fireY, fireRad);
        fireGrad.addColorStop(0, "rgba(255, 220, 120, 0.42)");
        fireGrad.addColorStop(0.5, "rgba(249, 115, 22, 0.18)");
        fireGrad.addColorStop(1, "rgba(249, 115, 22, 0)");
        ctx.fillStyle = fireGrad;
        ctx.beginPath();
        ctx.arc(fireX, fireY, fireRad, 0, Math.PI * 2);
        ctx.fill();

        const garlandBulbs = [
          [0.055, 0.11], [0.165, 0.135], [0.245, 0.125], [0.35, 0.13], [0.435, 0.105],
          [0.565, 0.105], [0.65, 0.13], [0.745, 0.125], [0.835, 0.135], [0.955, 0.11]
        ];
        garlandBulbs.forEach(([nx, ny], idx) => {
          const pulse = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.004 + idx * 0.9));
          const gx = toX(nx);
          const gy = toY(ny);
          const gr = 14 * scale * (0.8 + 0.35 * pulse);
          const gg = ctx.createRadialGradient(gx, gy, 1, gx, gy, gr);
          gg.addColorStop(0, `rgba(255, 245, 175, ${0.75 * pulse})`);
          gg.addColorStop(1, "rgba(251, 191, 36, 0)");
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(gx, gy, gr, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();

        // Capa 3: Árbol de Navidad (entre la ventana y la chimenea) con estrella brillante
        const arbol = SPRITES.arbol;
        if (arbol && arbol.ready && arbol.img.naturalWidth > 0) {
          const tH = Math.min(h * 0.48, drawH * 0.48);
          const tW = tH * (arbol.img.naturalWidth / arbol.img.naturalHeight);
          const tx = toX(0.715);
          const ty = toY(0.745);

          ctx.save();
          ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
          ctx.beginPath();
          ctx.ellipse(tx, ty + 4, tW * 0.38, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(arbol.img, tx - tW * 0.5, ty - tH, tW, tH);

          // Destello en la estrella del árbol
          ctx.globalCompositeOperation = "lighter";
          const sx = tx;
          const sy = ty - tH * 0.92;
          const sRad = tW * 0.22 * (0.85 + 0.22 * Math.sin(now * 0.005) + mouthOpen * 0.2);
          const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, sRad);
          sg.addColorStop(0, "rgba(255, 250, 200, 0.78)");
          sg.addColorStop(0.45, "rgba(251, 191, 36, 0.28)");
          sg.addColorStop(1, "rgba(251, 191, 36, 0)");
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sx, sy, sRad, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Capa 4: Banco de carpintero en el piso izquierdo
        const banco = SPRITES.banco;
        if (banco && banco.ready && banco.img.naturalWidth > 0) {
          const bH = Math.min(h * 0.34, drawH * 0.34);
          const bW = bH * (banco.img.naturalWidth / banco.img.naturalHeight);
          const bx = toX(0.140);
          const by = toY(0.865);

          ctx.save();
          ctx.fillStyle = "rgba(0, 0, 0, 0.30)";
          ctx.beginPath();
          ctx.ellipse(bx, by + 4, bW * 0.44, 14, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(banco.img, bx - bW * 0.5, by - bH, bW, bH);
          ctx.restore();
        }

        // Capa 5: Duende 1 animado (separado de la mesa de herramientas)
        let elfKey = "duende_frente";
        if (isSpeaking) {
          const cycle = Math.floor(now / 1800) % 3;
          elfKey = cycle === 0 ? "duende_baston" : (cycle === 1 ? "duende_avion" : "duende_34");
        } else {
          const idleCycle = Math.floor(now / 4200) % 3;
          elfKey = idleCycle === 1 ? "duende_avion" : (idleCycle === 2 ? "duende_34" : "duende_frente");
        }
        const elfEntry = SPRITES[elfKey] || SPRITES.duende_frente;
        if (elfEntry && elfEntry.ready && elfEntry.img.naturalWidth > 0) {
          const elfBaseX = toX(0.345);
          const elfBaseY = toY(0.890);
          const elfH = Math.min(h * 0.33, drawH * 0.33);
          const elfW = elfH * (elfEntry.img.naturalWidth / elfEntry.img.naturalHeight);
          const elfJump = isSpeaking
            ? Math.abs(Math.sin(now * 0.0085)) * 14
            : Math.abs(Math.sin(now * 0.0028)) * 4;
          const elfTilt = isSpeaking
            ? Math.sin(now * 0.0065) * 0.06
            : Math.sin(now * 0.0022) * 0.028;

          ctx.save();
          ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
          ctx.beginPath();
          ctx.ellipse(elfBaseX, elfBaseY + 4, elfW * 0.32, 11, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.translate(elfBaseX, elfBaseY - elfJump);
          ctx.rotate(elfTilt);
          ctx.drawImage(elfEntry.img, -elfW * 0.5, -elfH, elfW, elfH);
          ctx.restore();
        }

        // Capa 5b: Duende Azul al otro lado de Santa, interactuando con esferas y regalos del árbol
        const elf2Cycle = Math.floor((now + 1400) / (isSpeaking ? 2000 : 3600)) % 3;
        const elf2Key = isSpeaking
          ? (elf2Cycle === 0 ? "duende_azul_baston" : (elf2Cycle === 1 ? "duende_azul_34" : "duende_azul_avion"))
          : (elf2Cycle === 0 ? "duende_azul_34" : (elf2Cycle === 1 ? "duende_azul_avion" : "duende_azul_frente"));
        const elf2Entry = SPRITES[elf2Key] || SPRITES.duende_azul_34;
        if (elf2Entry && elf2Entry.ready && elf2Entry.img.naturalWidth > 0) {
          const treeFocusX = toX(0.715);
          const treeFocusY = toY(0.745);
          // Oscila suavemente entre los regalos de la base y las esferas del árbol
          const patrol = Math.sin(now * 0.0011) * 0.016;
          const elf2X = toX(0.625 + patrol);
          const elf2Y = toY(0.790);
          const elf2H = Math.min(h * 0.28, drawH * 0.28);
          const elf2W = elf2H * (elf2Entry.img.naturalWidth / elf2Entry.img.naturalHeight);
          const elf2Jump = isSpeaking
            ? Math.abs(Math.sin(now * 0.0078 + 1.2)) * 12
            : Math.abs(Math.sin(now * 0.0028 + 1.0)) * 4;
          const elf2Tilt = isSpeaking
            ? Math.sin(now * 0.006 + 1.2) * 0.06
            : Math.sin(now * 0.0022 + 1.0) * 0.03;

          ctx.save();
          ctx.fillStyle = "rgba(0, 0, 0, 0.26)";
          ctx.beginPath();
          ctx.ellipse(elf2X, elf2Y + 4, elf2W * 0.32, 9, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.translate(elf2X, elf2Y - elf2Jump);
          ctx.rotate(elf2Tilt);
          ctx.drawImage(elf2Entry.img, -elf2W * 0.5, -elf2H, elf2W, elf2H);
          ctx.restore();

          // Destellos en las esferas y regalos del árbol cuando el duende azul interactúa
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const treeOrnaments = [
            [treeFocusX - drawW * 0.045, treeFocusY - drawH * 0.22],
            [treeFocusX + drawW * 0.035, treeFocusY - drawH * 0.27],
            [treeFocusX - drawW * 0.055, treeFocusY - drawH * 0.12],
            [treeFocusX + drawW * 0.048, treeFocusY - drawH * 0.14],
            [treeFocusX - drawW * 0.040, treeFocusY - drawH * 0.04],
            [treeFocusX + drawW * 0.025, treeFocusY - drawH * 0.04]
          ];
          treeOrnaments.forEach(([ox, oy], idx) => {
            const p = 0.25 + 0.75 * Math.abs(Math.sin(now * 0.0045 + idx * 1.3));
            const orad = 14 * scale * (0.75 + 0.45 * p);
            const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, orad);
            og.addColorStop(0, `rgba(255, 245, 190, ${0.75 * p})`);
            og.addColorStop(1, "rgba(251, 191, 36, 0)");
            ctx.fillStyle = og;
            ctx.beginPath();
            ctx.arc(ox, oy, orad, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.restore();
        }

        // Capa 5c: Duende Amarillo delante de donde aparecen las cartas (lado derecho)
        const elf3Cycle = Math.floor((now + 700) / (isSpeaking ? 1900 : 4000)) % 3;
        const elf3Key = isSpeaking
          ? (elf3Cycle === 0 ? "duende_amarillo_baston" : (elf3Cycle === 1 ? "duende_amarillo_frente" : "duende_amarillo_34"))
          : (elf3Cycle === 0 ? "duende_amarillo_frente" : (elf3Cycle === 1 ? "duende_amarillo_34" : "duende_amarillo_avion"));
        const elf3Entry = SPRITES[elf3Key] || SPRITES.duende_amarillo_frente;
        if (elf3Entry && elf3Entry.ready && elf3Entry.img.naturalWidth > 0) {
          const elf3X = toX(0.815);
          const elf3Y = toY(0.935);
          const elf3H = Math.min(h * 0.30, drawH * 0.30);
          const elf3W = elf3H * (elf3Entry.img.naturalWidth / elf3Entry.img.naturalHeight);
          const elf3Jump = isSpeaking
            ? Math.abs(Math.sin(now * 0.0082 + 2.1)) * 13
            : Math.abs(Math.sin(now * 0.0027 + 2.0)) * 4;
          const elf3Tilt = isSpeaking
            ? Math.sin(now * 0.0062 + 2.1) * 0.055
            : Math.sin(now * 0.0020 + 2.0) * 0.025;

          ctx.save();
          ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
          ctx.beginPath();
          ctx.ellipse(elf3X, elf3Y + 4, elf3W * 0.32, 10, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.translate(elf3X, elf3Y - elf3Jump);
          ctx.rotate(elf3Tilt);
          ctx.drawImage(elf3Entry.img, -elf3W * 0.5, -elf3H, elf3W, elf3H);
          ctx.restore();
        }

        // Capa 6: Regalos mágicos volando hacia el árbol de Navidad
        const startX = toX(0.18);
        const startY = toY(0.62);
        const endX = toX(0.715);
        const endY = toY(0.745);
        for (let i = conveyorGifts.length - 1; i >= 0; i--) {
          const gf = conveyorGifts[i];
          gf.progress += 0.0032;
          if (gf.progress >= 1) {
            spawnGoldenSparks(endX, endY - 18, 18);
            conveyorGifts.splice(i, 1);
            continue;
          }
          const t = gf.progress;
          const gx = startX + (endX - startX) * t;
          const arcLift = Math.sin(t * Math.PI) * (h * 0.22);
          const gy = startY + (endY - startY) * t - arcLift - gf.h;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(Math.sin(t * Math.PI * 2) * 0.14);
          ctx.shadowColor = "rgba(251, 191, 36, 0.6)";
          ctx.shadowBlur = 12;
          ctx.fillStyle = gf.color;
          ctx.fillRect(-gf.w * 0.5, 0, gf.w, gf.h);
          ctx.fillStyle = "#ffd166";
          ctx.fillRect(-3, 0, 6, gf.h);
          ctx.fillRect(-gf.w * 0.5, gf.h * 0.42, gf.w, 5);

          ctx.shadowBlur = 0;
          ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
          ctx.fillRect(-gf.w * 0.5 - 6, -18, gf.w + 12, 15);
          ctx.fillStyle = "#1e293b";
          ctx.font = "700 10px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(gf.label, 0, -7);
          ctx.restore();
        }
        return;
      }

      // Fallback procedural si la imagen aún no carga
      const horizonY = h * 0.78;
      const wallGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      wallGrad.addColorStop(0, "#1c0e07");
      wallGrad.addColorStop(0.5, "#361b0c");
      wallGrad.addColorStop(1, "#241107");
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, w, horizonY);
      const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      floorGrad.addColorStop(0, "#4a2813");
      floorGrad.addColorStop(1, "#180b04");
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);
    }

    function drawPiece(name) {
      const entry = SPRITES[`rig_${name}`];
      if (entry && entry.ready) {
        ctx.drawImage(entry.img, 0, 0, 1200, 1440);
      }
    }

    function pivotRotate(px, py, deg) {
      ctx.translate(px, py);
      ctx.rotate(deg * (Math.PI / 180));
      ctx.translate(-px, -py);
    }

    function drawAvatar(now) {
      ctx.clearRect(0, 0, w, h);
      const mouthOpen = getMouthOpenAmount(now);
      drawWorkshopBackground(now, mouthOpen);

      // Interpolación suave del Storyboard de Santa (centrado en el taller)
      const targetScale = (santaAct === "approach" || santaAct === "speaking") ? 1.18 : 1.0;
      const targetOffX = 0;
      const targetOffY = (santaAct === "approach" || santaAct === "speaking") ? h * 0.04 : 0;
      const targetLetter = (santaAct === "approach" || santaAct === "speaking") ? 1 : (santaAct === "pickup" ? 0.35 : 0);

      santaScale += (targetScale - santaScale) * 0.07;
      santaOffsetX += (targetOffX - santaOffsetX) * 0.07;
      santaOffsetY += (targetOffY - santaOffsetY) * 0.07;
      letterOpenAmt += (targetLetter - letterOpenAmt) * 0.1;

      const cx = w * 0.5 + santaOffsetX;
      const footY = h * 0.89 + santaOffsetY;
      const targetH = Math.min(h * 0.56, 510) * santaScale;
      const rigScale = targetH / 1370;

      // Parpadeo natural + guiño ocasional
      blinkTimer += 1;
      if (blinkTimer > 185) isBlinking = true;
      if (blinkTimer > 196) { isBlinking = false; blinkTimer = 0; }
      const isWinking = (santaAct === "speaking" && santaPose === "wave_welcome" && (Math.floor(now / 1500) % 3 === 1));

      // Movimientos corporales y faciales
      const laughBoost = (santaAct === "speaking" && santaPose === "belly_laugh") ? 1.75 : 1.0;
      const bobY = isSpeaking
        ? -Math.abs(Math.sin(now * 0.0085)) * (12 + mouthOpen * 16) * laughBoost
        : Math.sin(now * 0.0024) * 5;
      const torsoTilt = isSpeaking
        ? Math.sin(now * 0.0055) * (1.8 + mouthOpen * 2.2)
        : Math.sin(now * 0.0018) * 1.1;
      const headTilt = santaAct === "approach"
        ? 4.5
        : (isSpeaking ? Math.sin(now * 0.0065) * 3.5 : Math.sin(now * 0.002) * 1.8);

      // Mirada de los ojos (hacia abajo al leer, hacia la tarjeta al señalar)
      let eyeShiftX = Math.sin(now * 0.0012) * 4;
      let eyeShiftY = 0;
      if (santaAct === "approach") {
        eyeShiftX = 0;
        eyeShiftY = 6;
      } else if (santaAct === "speaking" && santaPose === "point_magic") {
        eyeShiftX = 7;
        eyeShiftY = -1;
      }

      // Cejas expresivas
      const browLift = isSpeaking ? (-5 - mouthOpen * 10) : (Math.sin(now * 0.002) * 2);

      // Ángulos de brazos jerárquicos (Brazo = hombro, Antebrazo = codo)
      // Izquierda (I): + = sube/abre hacia la izquierda, - = cruza al pecho
      // Derecha (D): - = sube/abre hacia la derecha, + = cruza al pecho
      let lShoulder = 4 + Math.sin(now * 0.0024) * 3;
      let lElbow = 5 + Math.sin(now * 0.0024) * 3;
      let rShoulder = -4 - Math.sin(now * 0.0024) * 3;
      let rElbow = -5 - Math.sin(now * 0.0024) * 3;

      if (santaAct === "idle") {
        const wavePhase = (now % 9500) / 9500;
        if (wavePhase > 0.78) {
          rShoulder = -62;
          rElbow = -45 + Math.sin(now * 0.012) * 18;
        }
      } else if (santaAct === "pickup") {
        lShoulder = -18;
        lElbow = -16;
        rShoulder = -48;
        rElbow = -32 + Math.sin(now * 0.01) * 10;
      } else if (santaAct === "approach") {
        lShoulder = -28;
        lElbow = -26;
        rShoulder = 28;
        rElbow = 26;
      } else if (santaAct === "speaking") {
        const g = Math.sin(now * 0.009) * (8 + mouthOpen * 12);
        if (santaPose === "read_two_hands") {
          lShoulder = -26 + g * 0.3;
          lElbow = -24 + g * 0.4;
          rShoulder = 26 - g * 0.3;
          rElbow = 24 - g * 0.4;
        } else if (santaPose === "wave_welcome") {
          lShoulder = -24;
          lElbow = -22;
          rShoulder = -74 + Math.sin(now * 0.008) * 8;
          rElbow = -44 + Math.sin(now * 0.013) * 20;
        } else if (santaPose === "point_magic") {
          lShoulder = -24;
          lElbow = -22;
          rShoulder = -52 - mouthOpen * 14;
          rElbow = -24 - Math.abs(g) * 0.8;
        } else if (santaPose === "belly_laugh") {
          lShoulder = 22 + Math.sin(now * 0.016) * 12;
          lElbow = 16 + Math.sin(now * 0.016) * 14;
          rShoulder = -22 - Math.sin(now * 0.016) * 12;
          rElbow = -16 - Math.sin(now * 0.016) * 14;
        } else if (santaPose === "celebrate") {
          lShoulder = 78 + Math.sin(now * 0.01) * 12;
          lElbow = 38 + Math.sin(now * 0.012) * 14;
          rShoulder = -78 - Math.sin(now * 0.01) * 12;
          rElbow = -38 - Math.sin(now * 0.012) * 14;
        }
      }

      // Selección de visema de boca para Lip-Sync
      let mouthPiece = "Boca_Sonrisa";
      if (isSpeaking) {
        if (mouthOpen < 0.08) mouthPiece = "Boca_M";
        else if (mouthOpen < 0.22) mouthPiece = (Math.sin(now * 0.018) > 0 ? "Boca_E" : "Boca_U");
        else if (mouthOpen < 0.44) mouthPiece = "Boca_O";
        else mouthPiece = "Boca_A";
      }

      // Dibujo del Rig Articulado
      if (SPRITES.rig_Abrigo && SPRITES.rig_Abrigo.ready) {
        ctx.save();
        ctx.translate(cx, footY);

        // Sombra suave en el piso
        ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
        ctx.beginPath();
        ctx.ellipse(0, 6, 310 * rigScale, 15, 0, 0, Math.PI * 2);
        ctx.fill();

        // Halo mágico dorado cuando Santa habla
        if (isSpeaking) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const auraR = targetH * 0.54;
          const aura = ctx.createRadialGradient(0, -targetH * 0.5, 10, 0, -targetH * 0.5, auraR);
          aura.addColorStop(0, `rgba(255, 224, 130, ${0.18 + mouthOpen * 0.16})`);
          aura.addColorStop(1, "rgba(251, 191, 36, 0)");
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, -targetH * 0.5, auraR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Espacio del lienzo maestro 1200 x 1440
        ctx.scale(rigScale, rigScale);
        ctx.translate(-600, -1370);

        // Piernas
        ctx.save();
        pivotRotate(476, 1088, isSpeaking && santaPose === "belly_laugh" ? Math.sin(now * 0.012) * 3 : 0);
        drawPiece("Pierna_I");
        ctx.restore();

        ctx.save();
        pivotRotate(724, 1088, isSpeaking && santaPose === "belly_laugh" ? -Math.sin(now * 0.012) * 3 : 0);
        drawPiece("Pierna_D");
        ctx.restore();

        // Torso superior (Abrigo, Cinturón, Brazos, Cabeza) con respiración y balanceo
        ctx.save();
        ctx.translate(0, bobY);
        pivotRotate(600, 1050, torsoTilt);

        drawPiece("Abrigo");
        drawPiece("Cinturon");

        // Cabeza Parte A: Pelo, orejas, cara, ojos, cejas y gorro (detrás de brazos)
        ctx.save();
        pivotRotate(600, 714, headTilt);
        drawPiece("Pelo");
        drawPiece("Oreja_I");
        drawPiece("Oreja_D");
        drawPiece("Cara");
        drawPiece("Mejilla_I");
        drawPiece("Mejilla_D");

        // Ojos
        if (isBlinking) {
          drawPiece("Cerrado_I");
          drawPiece("Cerrado_D");
        } else {
          ctx.save();
          ctx.translate(eyeShiftX, eyeShiftY);
          drawPiece("Abierto_I");
          ctx.restore();
          if (isWinking) {
            drawPiece("Cerrado_D");
          } else {
            ctx.save();
            ctx.translate(eyeShiftX, eyeShiftY);
            drawPiece("Abierto_D");
            ctx.restore();
          }
        }

        // Cejas
        ctx.save();
        ctx.translate(0, browLift);
        drawPiece("Ceja_I");
        drawPiece("Ceja_D");
        ctx.restore();

        // Gorro + Pompón con movimiento secundario
        ctx.save();
        pivotRotate(600, 318, -headTilt * 0.4 + Math.sin(now * 0.004) * 1.5);
        drawPiece("Copa");
        drawPiece("Pliegue");
        drawPiece("Borde_gorro");
        ctx.save();
        pivotRotate(994, 411, Math.sin(now * 0.007) * (isSpeaking ? 9 : 3));
        drawPiece("Pompon");
        ctx.restore();
        ctx.restore();
        ctx.restore(); // Fin Cabeza Parte A

        // Brazo Izquierdo (delante del gorro, debajo de la barba)
        ctx.save();
        pivotRotate(424, 713, lShoulder);
        drawPiece("Manga_alta_I");
        ctx.save();
        pivotRotate(303, 794, lElbow);
        drawPiece("Manga_baja_I");
        drawPiece("Manopla_I");
        drawPiece("Puno_I");
        ctx.restore();
        ctx.restore();

        // Brazo Derecho (delante del gorro, debajo de la barba)
        ctx.save();
        pivotRotate(776, 713, rShoulder);
        drawPiece("Manga_alta_D");
        ctx.save();
        pivotRotate(897, 794, rElbow);
        drawPiece("Manga_baja_D");
        drawPiece("Manopla_D");
        drawPiece("Puno_D");
        ctx.restore();
        ctx.restore();

        // Carta dorada ampliada en manos de Santa cuando lee/se acerca
        if (letterOpenAmt > 0.08 && (santaPose === "read_two_hands" || santaAct === "approach")) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, letterOpenAmt);
          ctx.shadowColor = "#FFD166";
          ctx.shadowBlur = 30 * letterOpenAmt;
          ctx.fillStyle = "#fef3c7";
          ctx.strokeStyle = "#d97706";
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.roundRect(445, 735, 310, 215, 22);
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = "#92400e";
          ctx.lineWidth = 6;
          for (let ly = 785; ly <= 905; ly += 30) {
            ctx.beginPath();
            ctx.moveTo(490, ly);
            ctx.lineTo(710, ly);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Cabeza Parte B: Barba, boca, bigote y nariz (siempre por delante de los brazos)
        ctx.save();
        pivotRotate(600, 714, headTilt);
        drawPiece("Barba");
        drawPiece(mouthPiece);

        const stacheWiggle = isSpeaking ? mouthOpen * 3.5 : 0;
        ctx.save();
        pivotRotate(600, 510, stacheWiggle);
        drawPiece("Bigote_I");
        ctx.restore();
        ctx.save();
        pivotRotate(600, 510, -stacheWiggle);
        drawPiece("Bigote_D");
        ctx.restore();

        drawPiece("Nariz");
        ctx.restore(); // Fin Cabeza Parte B

        ctx.restore(); // Fin Torso
        ctx.restore(); // Fin Rig
      }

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
  let apiBase = "";
  const FALLBACK_API_BASE = "https://esfera-de-deseos.vercel.app";

  function applyHealthData(data) {
    if (data.elevenlabs) {
      backendProvider = "elevenlabs";
      providerLabel.textContent = "Taller IA: ElevenLabs + GPT";
      return true;
    }
    if (data.openai) {
      backendProvider = "openai";
      providerLabel.textContent = "Taller IA: OpenAI + GPT";
      return true;
    }
    return false;
  }

  const healthReady = fetch("/api/health")
    .then((r) => r.json())
    .then(async (data) => {
      if (applyHealthData(data)) return;
      try {
        const remote = await fetch(`${FALLBACK_API_BASE}/api/health`).then((r) => r.json());
        if (applyHealthData(remote)) {
          apiBase = FALLBACK_API_BASE;
          return;
        }
      } catch {
        // Sin backend remoto disponible
      }
      backendProvider = "none";
      providerLabel.textContent = "Modo Estático (TTS Navegador)";
    })
    .catch(async () => {
      try {
        const remote = await fetch(`${FALLBACK_API_BASE}/api/health`).then((r) => r.json());
        if (applyHealthData(remote)) {
          apiBase = FALLBACK_API_BASE;
          return;
        }
      } catch {
        // Sin backend remoto disponible
      }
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
      const resp = await fetch(`${apiBase}/api/santa-reply`, {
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

  async function speakWithBackend(text, onStart) {
    const resp = await fetch(`${apiBase}/api/tts`, {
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

      let started = false;
      const fireStart = () => {
        if (!started) {
          started = true;
          if (typeof onStart === "function") onStart();
        }
      };

      const cleanup = () => {
        if (currentAudio === audio) currentAudio = null;
        if (skipCurrentResolver === finish) skipCurrentResolver = null;
        URL.revokeObjectURL(audioUrl);
      };
      const finish = () => { cleanup(); resolve(); };
      skipCurrentResolver = finish;

      audio.onplaying = fireStart;
      audio.onended = finish;
      audio.onerror = () => { cleanup(); reject(new Error("Audio playback error")); };
      audio.play().then(fireStart).catch((err) => {
        cleanup();
        unlockAudioBtn?.classList.remove("is-unlocked");
        audioUnlocked = false;
        reject(err);
      });
    });
  }

  function speakWithBrowser(text, onStart) {
    return new Promise((resolve) => {
      if (!("speechSynthesis" in window)) {
        if (typeof onStart === "function") onStart();
        setTimeout(resolve, 2500);
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "es-ES";
      utter.rate = 0.90;
      utter.pitch = 0.78;
      const voices = window.speechSynthesis.getVoices() || [];
      const maleEs = voices.find((v) =>
        /^es/i.test(v.lang) && /(jorge|pablo|diego|carlos|andres|raul|alvaro|mateo|male|masculino)/i.test(v.name)
      ) || voices.find((v) => /^es/i.test(v.lang));
      if (maleEs) utter.voice = maleEs;
      utter.volume = stagePausedIA ? 0 : Math.max(0, Math.min(1, voiceVolumeIA));
      skipCurrentResolver = resolve;
      utter.onstart = () => { if (typeof onStart === "function") onStart(); };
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

      // Seleccionar movimiento inicial variado para este deseo
      if (wish.isGoldenDraw) {
        santaPose = "celebrate";
      } else {
        const candidates = SANTA_POSES.filter((p) => p !== santaPose);
        santaPose = candidates[Math.floor(Math.random() * candidates.length)];
      }

      // Acto 1: Recibe el deseo de la esfera
      santaAct = "pickup";
      const scriptPromise = buildSantaReply(wish);
      await new Promise((r) => setTimeout(r, 700));

      // Acto 2: Sostiene y lee la carta en silencio mientras se genera el audio
      santaAct = "approach";
      const [script] = await Promise.all([
        scriptPromise,
        new Promise((r) => setTimeout(r, 750))
      ]);
      setSpeakingUI(false, wish, script);

      // Acto 3: Habla con Lip-Sync sincronizado exactamente al inicio del audio
      if (!skipRequested && !stagePausedIA) {
        let poseTimer = null;
        const startSpeakingPhase = () => {
          if (skipRequested || stagePausedIA) return;
          santaAct = "speaking";
          setSpeakingUI(true, wish, script);
          poseTimer = setInterval(() => {
            if (santaAct !== "speaking" || skipRequested) return;
            const next = SANTA_POSES.filter((p) => p !== santaPose);
            santaPose = next[Math.floor(Math.random() * next.length)];
          }, 3200);
        };
        try {
          if (backendProvider !== "none") {
            await speakWithBackend(script, startSpeakingPhase);
          } else {
            await speakWithBrowser(script, startSpeakingPhase);
          }
        } catch (err) {
          console.warn("Reproducción IA falló o requiere clic para audio:", err?.message || err);
          if (backendProvider === "none") {
            await speakWithBrowser(script, startSpeakingPhase);
          } else {
            await new Promise((r) => setTimeout(r, 3500));
          }
        } finally {
          if (poseTimer) clearInterval(poseTimer);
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
