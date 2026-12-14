/**
 * ============================================================================
 * Noche de Deseos Metalix — Experiencia Móvil (index.html)
 * ============================================================================
 */
(function () {
  "use strict";

  const SESSION_KEY = "metalix_player_session_v1";

  const loadingView = document.getElementById("loadingView");
  const playerView = document.getElementById("playerView");
  const teamPill = document.getElementById("teamPill");
  const teamDot = document.getElementById("teamDot");
  const teamNameLabel = document.getElementById("teamNameLabel");
  const statusText = document.getElementById("statusText");
  const tapSphereBtn = document.getElementById("tapSphereBtn");
  const sphereIcon = document.getElementById("sphereIcon");
  const sphereHint = document.getElementById("sphereHint");
  const progressLabel = document.getElementById("progressLabel");
  const progressPct = document.getElementById("progressPct");
  const progressFill = document.getElementById("progressFill");
  const myTapsCounter = document.getElementById("myTapsCounter");
  const rankBanner = document.getElementById("rankBanner");
  const rankBannerText = document.getElementById("rankBannerText");
  const countdownOverlay = document.getElementById("countdownOverlay");
  const countdownNumber = document.getElementById("countdownNumber");

  let myPlayer = null;
  let currentRoundId = null;
  let currentPhase = "lobby";
  let myLocalTaps = 0;
  let pendingTaps = 0;
  let flushTimer = null;
  let countdownTimer = null;
  let joining = false;

  // --------------------------------------------------------------------------
  // 1. Canvas de nieve + chispas al tocar la esfera
  // --------------------------------------------------------------------------
  const sparks = [];
  const ripples = [];

  function spawnSparks(x, y, rgb, count = 8) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.4 + Math.random() * 4.2;
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        life: 1,
        decay: 0.025 + Math.random() * 0.025,
        r: 2 + Math.random() * 3,
        rgb
      });
    }
  }

  function spawnRipple(x, y, rgb) {
    ripples.push({ x, y, r: 45, maxR: 170, alpha: 0.85, rgb });
  }

  function initCanvas() {
    const canvas = document.getElementById("mobileSnowCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w = 0;
    let h = 0;
    const flakes = [];

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    for (let i = 0; i < 42; i++) {
      flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 2,
        vy: 0.35 + Math.random() * 0.75,
        vx: (Math.random() - 0.5) * 0.3,
        alpha: 0.2 + Math.random() * 0.45
      });
    }

    function loop() {
      ctx.clearRect(0, 0, w, h);

      for (const f of flakes) {
        f.x += f.vx;
        f.y += f.vy;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        if (f.x > w + 5) f.x = -5;
        if (f.x < -5) f.x = w + 5;
        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 4.5;
        rp.alpha *= 0.92;
        ctx.strokeStyle = `rgba(${rp.rgb}, ${rp.alpha})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        if (rp.alpha < 0.04 || rp.r > rp.maxR) ripples.splice(i, 1);
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.08;
        s.life -= s.decay;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(${s.rgb}, ${s.life})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  // --------------------------------------------------------------------------
  // 2. Sesión y asignación equilibrada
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
    progressFill.style.background = `linear-gradient(90deg, rgba(${cfg.rgb}, 0.75), ${cfg.hex})`;
    progressFill.style.boxShadow = `0 0 14px rgba(${cfg.rgb}, 0.65)`;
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
  // 3. Cuenta regresiva sincronizada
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
  // 4. Envío por lotes de taps (60FPS local + Firebase atómico)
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
    if (!myPlayer) return;
    const cfg = window.TEAM_COLOR_MAP[myPlayer.color] || window.TEAM_COLOR_MAP.gold;

    const rect = tapSphereBtn.getBoundingClientRect();
    const cx = e.clientX || (e.touches && e.touches[0]?.clientX) || (rect.left + rect.width / 2);
    const cy = e.clientY || (e.touches && e.touches[0]?.clientY) || (rect.top + rect.height / 2);

    spawnSparks(cx, cy, cfg.rgb, currentPhase === "playing" ? 12 : 6);
    spawnRipple(rect.left + rect.width / 2, rect.top + rect.height / 2, cfg.rgb);

    if (navigator.vibrate) {
      navigator.vibrate(currentPhase === "playing" ? 18 : 10);
    }

    tapSphereBtn.classList.remove("is-tapped");
    void tapSphereBtn.offsetWidth;
    tapSphereBtn.classList.add("is-tapped");

    if (currentPhase === "playing") {
      myLocalTaps += 1;
      pendingTaps += 1;
      myTapsCounter.textContent = `Tus toques: ${myLocalTaps}`;
      scheduleFlush();
    }
  }

  tapSphereBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    handleSphereTap(e);
  });

  // --------------------------------------------------------------------------
  // 5. Sincronización en tiempo real con Firebase
  // --------------------------------------------------------------------------
  function computeTeamTarget(playersObj, colorKey, settings) {
    let teamPlayers = 0;
    if (playersObj) {
      Object.values(playersObj).forEach((p) => {
        if (p && p.color === colorKey) teamPlayers += 1;
      });
    }
    const perPlayer = Number(settings?.tapsPerPlayer || 15);
    const minTarget = Number(settings?.minTeamTarget || 25);
    return Math.max(minTarget, teamPlayers * perPlayer);
  }

  function renderState(state) {
    const game = state.game || {};
    const roundId = game.roundId || "default";

    if (currentRoundId && currentRoundId !== roundId) {
      myPlayer = null;
      myLocalTaps = 0;
      pendingTaps = 0;
      myTapsCounter.textContent = "Tus toques: 0";
      loadingView.classList.remove("is-hidden");
      playerView.classList.add("is-hidden");
    }

    ensureJoined(roundId);

    currentPhase = game.phase || "lobby";
    updateCountdownOverlay(currentPhase, game.countdownStartedAt);

    if (!myPlayer) return;

    const myTeam = (state.teams && state.teams[myPlayer.color]) || { taps: 0, rank: null };
    const target = computeTeamTarget(state.players, myPlayer.color, state.settings);
    const pct = Math.min(100, Math.round(((myTeam.taps || 0) / target) * 100));

    progressPct.textContent = `${pct}%`;
    progressFill.style.width = `${pct}%`;

    tapSphereBtn.classList.toggle("is-active-game", currentPhase === "playing");
    tapSphereBtn.classList.toggle("is-finale", currentPhase === "finale");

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
    } else if (currentPhase === "finale") {
      statusText.textContent = "¡Todos los colores iluminaron el árbol! ¡Feliz Navidad, Methanex!";
      sphereHint.textContent = "¡FELIZ NAVIDAD!";
      sphereIcon.textContent = "🎄";
      rankBanner.classList.remove("is-hidden");
      rankBannerText.textContent = "🌟 ¡Estrella encendida con éxito!";
    }
  }

  initCanvas();
  window.MetalixDB.init().then(() => {
    window.MetalixDB.subscribeState(renderState);
  });
})();
