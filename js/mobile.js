/**
 * ============================================================================
 * Noche de Deseos Methanex — Experiencia Móvil Holográfica (index.html)
 * ============================================================================
 */
(function () {
  "use strict";

  const SESSION_KEY = "metalix_player_session_v1";

  const stageCard = document.getElementById("stageCard");
  const loadingView = document.getElementById("loadingView");
  const playerView = document.getElementById("playerView");
  const teamPill = document.getElementById("teamPill");
  const teamDot = document.getElementById("teamDot");
  const teamNameLabel = document.getElementById("teamNameLabel");
  const statusText = document.getElementById("statusText");
  const tapSphereBtn = document.getElementById("tapSphereBtn");
  const sphereIcon = document.getElementById("sphereIcon");
  const sphereHint = document.getElementById("sphereHint");
  const rankBanner = document.getElementById("rankBanner");
  const rankBannerText = document.getElementById("rankBannerText");
  const countdownOverlay = document.getElementById("countdownOverlay");
  const countdownNumber = document.getElementById("countdownNumber");

  let myPlayer = null;
  let currentRoundId = null;
  let currentPhase = "lobby";
  let pendingTaps = 0;
  let flushTimer = null;
  let countdownTimer = null;
  let joining = false;
  let comboHeat = 0; // 0..1 sobrecarga festiva
  let cardFlashTimer = null;

  // --------------------------------------------------------------------------
  // 1. Motor de Sonido Móvil (Celesta Cristalina + Melodía Navideña)
  // --------------------------------------------------------------------------
  class MobileSoundEngine {
    constructor() {
      this.ctx = null;
      this.noteIndex = 0;
      // Jingle Bells (E5=659.25, G5=783.99, C5=523.25, D5=587.33, F5=698.46)
      this.melody = [
        659.25, 659.25, 659.25,
        659.25, 659.25, 659.25,
        659.25, 783.99, 523.25, 587.33, 659.25,
        698.46, 698.46, 698.46, 698.46,
        698.46, 659.25, 659.25, 659.25, 659.25,
        587.33, 587.33, 659.25, 587.33, 783.99
      ];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    playCrystalTap(isCompetition, heat = 0) {
      this.ensureContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      let freq = 880;
      if (isCompetition) {
        freq = this.melody[this.noteIndex % this.melody.length];
        this.noteIndex += 1;
        if (heat > 0.7) freq *= 1.0; // Mantiene afinación pura de celesta
      }

      // Tono principal (celesta / campana)
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(isCompetition ? 0.16 : 0.06, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);

      // Armónico cristalino agudo (brillo de campana)
      const over = this.ctx.createOscillator();
      const overGain = this.ctx.createGain();
      over.type = "sine";
      over.frequency.setValueAtTime(freq * 2, now);
      overGain.gain.setValueAtTime(0.001, now);
      overGain.gain.exponentialRampToValueAtTime(isCompetition ? 0.07 + heat * 0.05 : 0.025, now + 0.01);
      overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      over.connect(overGain);
      overGain.connect(this.ctx.destination);
      over.start(now);
      over.stop(now + 0.25);
    }
  }

  const mobileSound = new MobileSoundEngine();

  // --------------------------------------------------------------------------
  // 2. Canvas de Nieve + Chispas Estrella + Ondas Holográficas + Lens Flares
  // --------------------------------------------------------------------------
  const sparks = [];
  const ripples = [];
  const flares = [];
  const HOLO_PALETTE = ["0, 245, 255", "255, 215, 102", "255, 100, 190", "120, 255, 170"];

  function spawnSparks(x, y, rgb, count = 12, isOverdrive = false) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * (isOverdrive ? 6.2 : 4.5);
      const useHolo = isOverdrive && Math.random() > 0.45;
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.0,
        life: 1,
        decay: 0.022 + Math.random() * 0.022,
        r: 2.2 + Math.random() * 3.4,
        isStar: Math.random() > 0.35,
        rgb: useHolo ? HOLO_PALETTE[Math.floor(Math.random() * HOLO_PALETTE.length)] : rgb
      });
    }
  }

  function spawnRipple(x, y, rgb, isHolo = false) {
    ripples.push({
      x,
      y,
      r: 42,
      maxR: isHolo ? 230 : 175,
      alpha: 0.9,
      rgb: isHolo ? HOLO_PALETTE[Math.floor(Math.random() * HOLO_PALETTE.length)] : rgb
    });
  }

  function spawnLensFlare(x, y, rgb) {
    flares.push({ x, y, life: 1, r: 44 + Math.random() * 35, rgb });
  }

  function drawMiniStar(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.9);
    ctx.lineTo(x + r * 0.45, y - r * 0.45);
    ctx.lineTo(x + r * 1.9, y);
    ctx.lineTo(x + r * 0.45, y + r * 0.45);
    ctx.lineTo(x, y + r * 1.9);
    ctx.lineTo(x - r * 0.45, y + r * 0.45);
    ctx.lineTo(x - r * 1.9, y);
    ctx.lineTo(x - r * 0.45, y - r * 0.45);
    ctx.closePath();
    ctx.fill();
  }

  function initCanvas() {
    const canvas = document.getElementById("mobileSnowCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w = 0;
    let h = 0;
    const flakes = [];

    let dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    for (let i = 0; i < 48; i++) {
      flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 2,
        vy: 0.35 + Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.35,
        alpha: 0.22 + Math.random() * 0.48
      });
    }

    function loop() {
      ctx.clearRect(0, 0, w, h);

      // Decaimiento del combo festivo
      if (comboHeat > 0) {
        comboHeat = Math.max(0, comboHeat - 0.012);
        tapSphereBtn.classList.toggle("is-overdrive", comboHeat > 0.42 && currentPhase === "playing");
      }

      // Nieve (se vuelve dorada/brillante en sobrecarga)
      for (const f of flakes) {
        f.x += f.vx;
        f.y += f.vy * (1 + comboHeat * 1.6);
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        if (f.x > w + 5) f.x = -5;
        if (f.x < -5) f.x = w + 5;
        ctx.fillStyle = comboHeat > 0.5
          ? `rgba(255, 225, 140, ${Math.min(0.95, f.alpha + 0.3)})`
          : `rgba(255, 255, 255, ${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ondas de choque holográficas
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 5.4;
        rp.alpha *= 0.91;
        ctx.strokeStyle = `rgba(${rp.rgb}, ${rp.alpha})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        if (rp.alpha < 0.04 || rp.r > rp.maxR) ripples.splice(i, 1);
      }

      // Destellos de lente (Lens Flares)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = flares.length - 1; i >= 0; i--) {
        const fl = flares[i];
        fl.life -= 0.065;
        if (fl.life <= 0) {
          flares.splice(i, 1);
          continue;
        }
        const fg = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.r);
        fg.addColorStop(0, `rgba(255, 255, 255, ${fl.life * 0.85})`);
        fg.addColorStop(0.4, `rgba(${fl.rgb}, ${fl.life * 0.45})`);
        fg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Chispas en estrella
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.09;
        s.life -= s.decay;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        const color = `rgba(${s.rgb}, ${s.life})`;
        if (s.isStar) {
          drawMiniStar(ctx, s.x, s.y, s.r * s.life, color);
        } else {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  // --------------------------------------------------------------------------
  // 3. Sesión y asignación equilibrada
  // --------------------------------------------------------------------------
  function loadSavedSession(roundId) {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed.roundId !== roundId) return null;
      return parsed.playerId || null;
    } catch {
      return null;
    }
  }

  function saveSession(roundId, player) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      roundId,
      playerId: player.id,
      color: player.color
    }));
  }

  function applyColorTheme(colorKey) {
    const cfg = window.TEAM_COLOR_MAP[colorKey] || window.TEAM_COLOR_MAP.gold;
    document.documentElement.style.setProperty("--team-hex", cfg.hex);
    document.documentElement.style.setProperty("--team-rgb", cfg.rgb);
    teamDot.style.backgroundColor = cfg.hex;
    teamDot.style.boxShadow = `0 0 14px ${cfg.hex}`;
    teamPill.style.borderColor = `rgba(${cfg.rgb}, 0.55)`;
    teamNameLabel.textContent = `Equipo ${cfg.name}`;
  }

  async function ensureJoined(roundId) {
    if (joining) return;
    if (myPlayer && currentRoundId === roundId) return;
    joining = true;
    try {
      const existingId = loadSavedSession(roundId);
      const player = await window.MetalixDB.joinPlayer(existingId);
      myPlayer = player;
      currentRoundId = roundId;
      saveSession(roundId, player);
      applyColorTheme(player.color);
      loadingView.classList.add("is-hidden");
      playerView.classList.remove("is-hidden");
    } finally {
      joining = false;
    }
  }

  // --------------------------------------------------------------------------
  // 4. Cuenta regresiva sincronizada
  // --------------------------------------------------------------------------
  function updateCountdownOverlay(phase, startedAt) {
    if (phase !== "countdown") {
      countdownOverlay.classList.add("is-hidden");
      if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
      return;
    }

    countdownOverlay.classList.remove("is-hidden");
    const tick = () => {
      const elapsed = Math.max(0, Date.now() - (startedAt || Date.now()));
      const remaining = Math.ceil((3200 - elapsed) / 1000);
      if (remaining > 0) {
        countdownNumber.textContent = String(remaining);
      } else {
        countdownNumber.textContent = "¡YA!";
      }
    };
    tick();
    if (!countdownTimer) {
      countdownTimer = setInterval(tick, 120);
    }
  }

  // --------------------------------------------------------------------------
  // 5. Envío por lotes de taps + Efecto A+C
  // --------------------------------------------------------------------------
  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(async () => {
      flushTimer = null;
      if (pendingTaps > 0 && myPlayer && currentPhase === "playing") {
        const batch = pendingTaps;
        pendingTaps = 0;
        try {
          await window.MetalixDB.addTeamTaps(myPlayer.color, batch);
        } catch (err) {
          console.warn("Error enviando taps:", err);
        }
      }
    }, 120);
  }

  function handleSphereTap(e) {
    if (!myPlayer || currentPhase === "ready") return;
    const cfg = window.TEAM_COLOR_MAP[myPlayer.color] || window.TEAM_COLOR_MAP.gold;
    const isComp = currentPhase === "playing";

    const rect = tapSphereBtn.getBoundingClientRect();
    const cx = e.clientX || (e.touches && e.touches[0]?.clientX) || (rect.left + rect.width / 2);
    const cy = e.clientY || (e.touches && e.touches[0]?.clientY) || (rect.top + rect.height / 2);

    if (isComp) {
      comboHeat = Math.min(1, comboHeat + 0.18);
    }
    const overdrive = isComp && comboHeat > 0.42;

    spawnSparks(cx, cy, cfg.rgb, isComp ? (overdrive ? 20 : 14) : 6, overdrive);
    spawnRipple(rect.left + rect.width / 2, rect.top + rect.height / 2, cfg.rgb, isComp);
    if (isComp) {
      spawnLensFlare(cx, cy, cfg.rgb);
      if (stageCard) {
        stageCard.classList.add("is-holo-flash");
        if (cardFlashTimer) clearTimeout(cardFlashTimer);
        cardFlashTimer = setTimeout(() => stageCard.classList.remove("is-holo-flash"), 110);
      }
    }

    mobileSound.playCrystalTap(isComp, comboHeat);

    if (navigator.vibrate) {
      navigator.vibrate(isComp ? (overdrive ? [16, 10, 14] : 20) : 10);
    }

    tapSphereBtn.classList.remove("is-tapped");
    void tapSphereBtn.offsetWidth;
    tapSphereBtn.classList.add("is-tapped");

    if (isComp) {
      pendingTaps += 1;
      scheduleFlush();
    }
  }

  tapSphereBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    handleSphereTap(e);
  });

  // --------------------------------------------------------------------------
  // 6. Sincronización en tiempo real con Firebase
  // --------------------------------------------------------------------------
  function renderState(state) {
    const game = state.game || {};
    const roundId = game.roundId || "default";

    if (currentRoundId && currentRoundId !== roundId) {
      myPlayer = null;
      pendingTaps = 0;
      comboHeat = 0;
      loadingView.classList.remove("is-hidden");
      playerView.classList.add("is-hidden");
    }

    ensureJoined(roundId);

    currentPhase = game.phase || "lobby";
    updateCountdownOverlay(currentPhase, game.countdownStartedAt);

    if (!myPlayer) return;

    const myTeam = (state.teams && state.teams[myPlayer.color]) || { taps: 0, rank: null };

    tapSphereBtn.disabled = currentPhase === "ready";
    tapSphereBtn.classList.toggle("is-active-game", currentPhase === "playing");
    tapSphereBtn.classList.toggle("is-finale", currentPhase === "finale" || currentPhase === "ready");
    if (currentPhase !== "playing") {
      tapSphereBtn.classList.remove("is-overdrive");
    }

    if (currentPhase === "lobby") {
      statusText.textContent = "¡Ya tienes tu esfera! Mira la pantalla gigante y prepárate cuando inicie la competencia.";
      sphereHint.textContent = "ESPERANDO";
      sphereIcon.textContent = "✦";
      rankBanner.classList.add("is-hidden");
    } else if (currentPhase === "countdown") {
      statusText.textContent = "¡Atentos a la pantalla gigante!";
      sphereHint.textContent = "¡LISTOS!";
    } else if (currentPhase === "playing") {
      if (myTeam.completedAt) {
        statusText.textContent = "¡Tu color ya encendió su luz en el árbol! Sigue apoyando hasta que todos terminen.";
        sphereHint.textContent = "¡ENCENDIDA!";
        sphereIcon.textContent = "★";
        rankBanner.classList.remove("is-hidden");
        rankBannerText.textContent = `🏆 ¡${myTeam.rank || ""}° Lugar! Luz encendida`;
      } else {
        statusText.textContent = "¡Toca tu esfera lo más rápido posible para encender tu luz en el árbol!";
        sphereHint.textContent = "¡TOCA RÁPIDO!";
        sphereIcon.textContent = "⚡";
        rankBanner.classList.add("is-hidden");
      }
    } else if (currentPhase === "ready") {
      statusText.textContent = "¡Árbol encendido! Energía lista, esperando la activación del Gran Final.";
      sphereHint.textContent = "¡ENERGÍA LISTA!";
      sphereIcon.textContent = "⚡";
      rankBanner.classList.remove("is-hidden");
      rankBannerText.textContent = "✨ ¡Árbol encendido! Esperando Gran Final";
    } else if (currentPhase === "finale") {
      statusText.textContent = "¡Todos los colores iluminaron el árbol! Gracias por participar.";
      sphereHint.textContent = "¡ILUMINADO!";
      sphereIcon.textContent = "★";
      rankBanner.classList.remove("is-hidden");
      rankBannerText.textContent = "🌟 ¡Estrella encendida con éxito!";
    }
  }

  initCanvas();
  window.MetalixDB.init().then(() => {
    window.MetalixDB.subscribeState(renderState);
  });
})();
