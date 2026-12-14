/**
 * ============================================================================
 * Noche de Deseos Metalix — Motor Visual 60FPS Pantalla Gigante (pantalla.html)
 * ============================================================================
 */
(function () {
  "use strict";

  const canvas = document.getElementById("stageCanvas");
  const ctx = canvas.getContext("2d");

  const stageSubtitle = document.getElementById("stageSubtitle");
  const totalPlayersNum = document.getElementById("totalPlayersNum");
  const qrLobbyCard = document.getElementById("qrLobbyCard");
  const qrCodeImg = document.getElementById("qrCodeImg");
  const qrUrlHint = document.getElementById("qrUrlHint");
  const teamsHudList = document.getElementById("teamsHudList");
  const stageCountdown = document.getElementById("stageCountdown");
  const stageCountdownNum = document.getElementById("stageCountdownNum");
  const finaleBanner = document.getElementById("finaleBanner");

  // --------------------------------------------------------------------------
  // 1. Audio Engine (Web Audio API)
  // --------------------------------------------------------------------------
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = false;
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

    setEnabled(val) {
      this.enabled = Boolean(val);
      if (this.enabled) this.ensureContext();
    }

    playTone(freq, duration = 0.25, type = "sine", gainVal = 0.14) {
      if (!this.enabled) return;
      this.ensureContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    }

    playCountdownBeep(isGo = false) {
      this.playTone(isGo ? 880 : 523.25, isGo ? 0.55 : 0.22, "triangle", 0.18);
    }

    playTeamComplete() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.35, "sine", 0.14), idx * 90);
      });
    }

    playFinaleFanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.7, "triangle", 0.16), idx * 110);
      });
    }
  }

  const sound = new SoundEngine();

  // --------------------------------------------------------------------------
  // 2. Estado de Juego y Geometría del Árbol
  // --------------------------------------------------------------------------
  let width = 0;
  let height = 0;
  let latestState = null;
  let lastCountdownSec = null;
  let finaleTransitionTriggered = false;
  let starIgnitionProgress = 0; // 0 -> 1 en finale
  let prevPhase = "lobby";

  const snowFlakes = [];
  const bgStars = [];
  const treeLights = []; // 50 luces (10 por cada uno de los 5 colores)
  const fireworks = [];
  const fireParticles = [];
  const energyBeams = [];

  function buildSceneGeometry() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;

    snowFlakes.length = 0;
    for (let i = 0; i < 95; i++) {
      snowFlakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1 + Math.random() * 2.4,
        vy: 0.45 + Math.random() * 1.1,
        vx: (Math.random() - 0.5) * 0.45,
        alpha: 0.2 + Math.random() * 0.55
      });
    }

    bgStars.length = 0;
    for (let i = 0; i < 110; i++) {
      bgStars.push({
        x: Math.random() * width,
        y: Math.random() * (height * 0.72),
        r: 0.6 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.015 + Math.random() * 0.03
      });
    }

    // Construir 50 luces distribuidas en espiral sobre el árbol central
    treeLights.length = 0;
    const cx = width * 0.5;
    const topY = height * 0.18;
    const bottomY = height * 0.80;
    const maxRadius = Math.min(width * 0.22, height * 0.30);

    const lightsPerColor = 10;
    const totalLights = window.TEAM_COLORS.length * lightsPerColor;

    for (let i = 0; i < totalLights; i++) {
      const t = (i + 0.5) / totalLights; // 0 (arriba) -> 1 (abajo)
      const y = topY + t * (bottomY - topY);
      const halfW = t * maxRadius;
      const angle = t * Math.PI * 11;
      const x = cx + Math.sin(angle) * halfW * (0.45 + 0.55 * Math.cos(i * 1.3));
      const colorObj = window.TEAM_COLORS[i % window.TEAM_COLORS.length];
      const indexInColor = Math.floor(i / window.TEAM_COLORS.length);

      treeLights.push({
        x,
        y,
        color: colorObj.key,
        hex: colorObj.hex,
        rgb: colorObj.rgb,
        orderInColor: indexInColor, // 0..9
        lit: 0, // 0..1 interpolado suave
        pulsePhase: Math.random() * Math.PI * 2
      });
    }
  }

  window.addEventListener("resize", buildSceneGeometry);
  buildSceneGeometry();

  // --------------------------------------------------------------------------
  // 3. Efectos de Fuego, Chispas y Fuegos Artificiales
  // --------------------------------------------------------------------------
  function spawnFirework(x, y, rgb) {
    const count = 48;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
      const speed = 2.2 + Math.random() * 5.8;
      fireworks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.014 + Math.random() * 0.016,
        r: 2 + Math.random() * 2.5,
        rgb
      });
    }
  }

  function spawnStarFireParticles(starX, starY) {
    const palette = ["255, 240, 170", "255, 190, 60", "255, 110, 30", "230, 57, 70"];
    for (let i = 0; i < 6; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const speed = 1.2 + Math.random() * 3.4;
      fireParticles.push({
        x: starX + (Math.random() - 0.5) * 26,
        y: starY + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed * 0.65,
        vy: Math.sin(angle) * speed - 0.8,
        life: 1,
        decay: 0.022 + Math.random() * 0.024,
        r: 4 + Math.random() * 9,
        rgb: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  }

  function spawnEnergyBeam(colorObj) {
    const cx = width * 0.5;
    const starY = height * 0.145;
    energyBeams.push({
      x: cx + (Math.random() - 0.5) * 160,
      y: height * 0.78,
      targetX: cx,
      targetY: starY,
      progress: 0,
      rgb: colorObj.rgb
    });
  }

  // --------------------------------------------------------------------------
  // 4. Loop de Renderizado 60FPS
  // --------------------------------------------------------------------------
  let lastFireworkTick = 0;

  function renderFrame(now) {
    ctx.clearRect(0, 0, width, height);

    // Fondo cielo nocturno
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, "#030914");
    skyGrad.addColorStop(0.55, "#071821");
    skyGrad.addColorStop(1, "#091b14");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Estrellas de fondo
    for (const st of bgStars) {
      st.phase += st.speed;
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(st.phase));
      ctx.fillStyle = `rgba(255, 250, 230, ${a})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nieve cayendo
    for (const f of snowFlakes) {
      f.x += f.vx;
      f.y += f.vy;
      if (f.y > height + 5) { f.y = -5; f.x = Math.random() * width; }
      if (f.x > width + 5) f.x = -5;
      if (f.x < -5) f.x = width + 5;
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Silueta del Árbol Navideño
    const cx = width * 0.5;
    const topY = height * 0.16;
    const bottomY = height * 0.82;
    const maxR = Math.min(width * 0.24, height * 0.32);

    // Tronco
    ctx.fillStyle = "#2b1b12";
    ctx.fillRect(cx - 18, bottomY - 6, 36, 48);

    // Capas del pino
    const layers = 4;
    for (let l = 0; l < layers; l++) {
      const t0 = l / layers;
      const t1 = (l + 1.15) / layers;
      const yTop = topY + t0 * (bottomY - topY) * 0.85;
      const yBot = topY + Math.min(1, t1) * (bottomY - topY);
      const halfW = Math.min(1, t1) * maxR;

      const treeGrad = ctx.createLinearGradient(cx, yTop, cx, yBot);
      treeGrad.addColorStop(0, "rgba(18, 68, 46, 0.92)");
      treeGrad.addColorStop(1, "rgba(8, 36, 24, 0.96)");
      ctx.fillStyle = treeGrad;

      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx + halfW, yBot);
      ctx.quadraticCurveTo(cx, yBot + 16, cx - halfW, yBot);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(74, 222, 128, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Progreso de luces por equipo
    const phase = latestState?.game?.phase || "lobby";
    const teamProgress = getTeamProgressMap(latestState);

    for (const light of treeLights) {
      const pct = teamProgress[light.color] || 0; // 0..1
      const threshold = (light.orderInColor + 0.6) / 10;
      const targetLit = phase === "finale" ? 1 : pct >= threshold ? 1 : 0.08;
      light.lit += (targetLit - light.lit) * 0.12;
      light.pulsePhase += 0.05;

      const glowRadius = 9 + light.lit * 22 + (phase === "finale" ? Math.sin(light.pulsePhase) * 4 : 0);
      const alpha = 0.22 + light.lit * 0.78;

      const grad = ctx.createRadialGradient(light.x, light.y, 1, light.x, light.y, glowRadius);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.35, `rgba(${light.rgb}, ${alpha})`);
      grad.addColorStop(1, `rgba(${light.rgb}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Núcleo de la esfera
      ctx.fillStyle = light.lit > 0.5 ? light.hex : `rgba(${light.rgb}, 0.25)`;
      ctx.beginPath();
      ctx.arc(light.x, light.y, 5.5 + light.lit * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Haces de energía subiendo a la estrella
    for (let i = energyBeams.length - 1; i >= 0; i--) {
      const b = energyBeams[i];
      b.progress += 0.045;
      const curX = b.x + (b.targetX - b.x) * b.progress;
      const curY = b.y + (b.targetY - b.y) * b.progress;
      ctx.fillStyle = `rgba(${b.rgb}, ${1 - b.progress})`;
      ctx.beginPath();
      ctx.arc(curX, curY, 6 * (1 - b.progress * 0.5), 0, Math.PI * 2);
      ctx.fill();
      if (b.progress >= 1) energyBeams.splice(i, 1);
    }

    // Estrella en la punta del árbol
    const starX = cx;
    const starY = topY - 12;

    if (phase === "finale") {
      starIgnitionProgress = Math.min(1, starIgnitionProgress + 0.025);
      spawnStarFireParticles(starX, starY);
      if (now - lastFireworkTick > 750) {
        lastFireworkTick = now;
        const c = window.TEAM_COLORS[Math.floor(Math.random() * window.TEAM_COLORS.length)];
        spawnFirework(
          width * (0.18 + Math.random() * 0.64),
          height * (0.14 + Math.random() * 0.34),
          c.rgb
        );
      }
    } else {
      starIgnitionProgress = Math.max(0, starIgnitionProgress - 0.05);
    }

    // Partículas de fuego de la estrella
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = fireParticles.length - 1; i >= 0; i--) {
      const fp = fireParticles[i];
      fp.x += fp.vx;
      fp.y += fp.vy;
      fp.life -= fp.decay;
      if (fp.life <= 0) {
        fireParticles.splice(i, 1);
        continue;
      }
      const rad = fp.r * fp.life;
      const fg = ctx.createRadialGradient(fp.x, fp.y, 0, fp.x, fp.y, rad);
      fg.addColorStop(0, `rgba(255, 255, 220, ${fp.life})`);
      fg.addColorStop(0.45, `rgba(${fp.rgb}, ${fp.life * 0.85})`);
      fg.addColorStop(1, `rgba(${fp.rgb}, 0)`);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fuegos artificiales
    for (let i = fireworks.length - 1; i >= 0; i--) {
      const fw = fireworks[i];
      fw.x += fw.vx;
      fw.y += fw.vy;
      fw.vy += 0.05;
      fw.vx *= 0.985;
      fw.life -= fw.decay;
      if (fw.life <= 0) {
        fireworks.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(${fw.rgb}, ${fw.life})`;
      ctx.beginPath();
      ctx.arc(fw.x, fw.y, fw.r * fw.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Dibujar Estrella (apagada en lobby/playing, ardiente en finale)
    drawStar(starX, starY, starIgnitionProgress, now);

    requestAnimationFrame(renderFrame);
  }

  function drawStar(x, y, ignition, now) {
    const outerR = 24 + ignition * 18 + (ignition > 0.1 ? Math.sin(now * 0.01) * 3 : 0);
    const innerR = outerR * 0.44;
    const points = 8;

    if (ignition > 0.05) {
      const halo = ctx.createRadialGradient(x, y, 4, x, y, outerR * 3.2);
      halo.addColorStop(0, `rgba(255, 250, 200, ${0.9 * ignition})`);
      halo.addColorStop(0.35, `rgba(255, 165, 40, ${0.65 * ignition})`);
      halo.addColorStop(0.7, `rgba(230, 57, 70, ${0.25 * ignition})`);
      halo.addColorStop(1, "rgba(230, 57, 70, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, outerR * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ignition > 0.1 ? Math.sin(now * 0.002) * 0.08 : 0);
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / points - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();

    if (ignition > 0.1) {
      ctx.fillStyle = "#FFF7CC";
      ctx.shadowColor = "#FF9F1C";
      ctx.shadowBlur = 32 * ignition;
    } else {
      ctx.fillStyle = "rgba(255, 209, 102, 0.22)";
      ctx.strokeStyle = "rgba(255, 209, 102, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fill();
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 5. Lógica de Competencia y HUD
  // --------------------------------------------------------------------------
  function getTeamPlayerCounts(playersObj) {
    const counts = {};
    window.TEAM_COLORS.forEach((c) => { counts[c.key] = 0; });
    if (playersObj) {
      Object.values(playersObj).forEach((p) => {
        if (p && counts[p.color] !== undefined) counts[p.color] += 1;
      });
    }
    return counts;
  }

  function getTeamTarget(counts, colorKey, settings) {
    const perPlayer = Number(settings?.tapsPerPlayer || 15);
    const minTarget = Number(settings?.minTeamTarget || 25);
    return Math.max(minTarget, (counts[colorKey] || 0) * perPlayer);
  }

  function getTeamProgressMap(state) {
    const map = {};
    if (!state) {
      window.TEAM_COLORS.forEach((c) => { map[c.key] = 0; });
      return map;
    }
    const counts = getTeamPlayerCounts(state.players);
    window.TEAM_COLORS.forEach((c) => {
      const t = state.teams?.[c.key] || { taps: 0 };
      const target = getTeamTarget(counts, c.key, state.settings);
      map[c.key] = Math.min(1, (t.taps || 0) / target);
    });
    return map;
  }

  function renderQR() {
    const base = window.location.href.replace(/pantalla\.html.*$/i, "index.html");
    qrUrlHint.textContent = base;
    qrCodeImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(base)}`;
  }

  function renderTeamsHud(state) {
    const counts = getTeamPlayerCounts(state.players);
    const progressMap = getTeamProgressMap(state);
    const phase = state.game?.phase || "lobby";

    const sorted = [...window.TEAM_COLORS].sort((a, b) => {
      const ra = state.teams?.[a.key]?.rank || 99;
      const rb = state.teams?.[b.key]?.rank || 99;
      if (ra !== rb) return ra - rb;
      return (progressMap[b.key] || 0) - (progressMap[a.key] || 0);
    });

    teamsHudList.innerHTML = sorted.map((c) => {
      const teamData = state.teams?.[c.key] || { taps: 0, rank: null };
      const pct = phase === "finale" ? 100 : Math.round((progressMap[c.key] || 0) * 100);
      const rankBadge = teamData.rank ? `<span class="team-rank-badge">${teamData.rank}°</span>` : "";
      return `
        <div class="team-hud-row">
          <div class="team-hud-top">
            <span class="team-hud-name">
              <span class="team-hud-dot" style="background:${c.hex};box-shadow:0 0 10px ${c.hex};"></span>
              ${c.name} ${rankBadge}
            </span>
            <span class="team-hud-meta">${counts[c.key]} pers. · ${pct}%</span>
          </div>
          <div class="team-hud-bar">
            <div class="team-hud-fill" style="width:${pct}%;background:${c.hex};box-shadow:0 0 12px rgba(${c.rgb},0.7);"></div>
          </div>
        </div>
      `;
    }).join("");
  }

  let countdownInterval = null;

  function syncCountdown(state) {
    const phase = state.game?.phase || "lobby";
    if (phase !== "countdown") {
      stageCountdown.classList.add("is-hidden");
      if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
      }
      lastCountdownSec = null;
      return;
    }

    stageCountdown.classList.remove("is-hidden");
    const startedAt = state.game?.countdownStartedAt || Date.now();

    const tick = () => {
      const elapsed = Date.now() - startedAt;
      const rem = Math.ceil((3200 - elapsed) / 1000);
      if (rem > 0) {
        stageCountdownNum.textContent = String(rem);
        if (lastCountdownSec !== rem) {
          lastCountdownSec = rem;
          sound.playCountdownBeep(false);
        }
      } else {
        stageCountdownNum.textContent = "¡YA!";
        if (lastCountdownSec !== 0) {
          lastCountdownSec = 0;
          sound.playCountdownBeep(true);
        }
        if (elapsed >= 3600) {
          window.MetalixDB.setPhasePlaying();
        }
      }
    };

    tick();
    if (!countdownInterval) {
      countdownInterval = setInterval(tick, 100);
    }
  }

  async function checkRaceCompletion(state) {
    if (state.game?.phase !== "playing") return;
    const counts = getTeamPlayerCounts(state.players);
    const progressMap = getTeamProgressMap(state);

    let completedCount = 0;
    window.TEAM_COLORS.forEach((c) => {
      if (state.teams?.[c.key]?.completedAt) completedCount += 1;
    });

    for (const c of window.TEAM_COLORS) {
      const teamData = state.teams?.[c.key] || {};
      if (!teamData.completedAt && progressMap[c.key] >= 1) {
        completedCount += 1;
        await window.MetalixDB.markTeamCompleted(c.key, completedCount);
        sound.playTeamComplete();
        spawnFirework(width * (0.25 + Math.random() * 0.5), height * 0.3, c.rgb);
        spawnEnergyBeam(c);
      }
    }

    // Verificar si todos los equipos activos (con al menos 1 jugador, o todos si es prueba) completaron
    const activeTeams = window.TEAM_COLORS.filter((c) => counts[c.key] > 0);
    const requiredTeams = activeTeams.length > 0 ? activeTeams : window.TEAM_COLORS;
    const allDone = requiredTeams.every((c) => progressMap[c.key] >= 1);

    if (allDone && !finaleTransitionTriggered) {
      finaleTransitionTriggered = true;
      setTimeout(() => {
        window.MetalixDB.triggerFinale();
      }, 650);
    }
  }

  function handleStateUpdate(state) {
    latestState = state;
    const phase = state.game?.phase || "lobby";
    const totalPlayers = state.players ? Object.keys(state.players).length : 0;

    sound.setEnabled(Boolean(state.settings?.audioEnabled));
    totalPlayersNum.textContent = String(totalPlayers);

    if (phase === "lobby") {
      finaleTransitionTriggered = false;
      qrLobbyCard.classList.remove("is-hidden");
      finaleBanner.classList.add("is-hidden");
      stageSubtitle.textContent = "Escanea el código QR para recibir tu esfera";
    } else if (phase === "countdown") {
      qrLobbyCard.classList.add("is-hidden");
      finaleBanner.classList.add("is-hidden");
      stageSubtitle.textContent = "¡La competencia está por comenzar!";
    } else if (phase === "playing") {
      qrLobbyCard.classList.add("is-hidden");
      finaleBanner.classList.add("is-hidden");
      stageSubtitle.textContent = "¡Presiona tu esfera para encender tu color en el árbol!";
    } else if (phase === "finale") {
      qrLobbyCard.classList.add("is-hidden");
      finaleBanner.classList.remove("is-hidden");
      stageSubtitle.textContent = "¡Feliz Navidad! · Estrella encendida";
      if (prevPhase !== "finale") {
        sound.playFinaleFanfare();
        window.TEAM_COLORS.forEach((c, idx) => {
          setTimeout(() => {
            spawnFirework(width * (0.2 + idx * 0.15), height * 0.25, c.rgb);
          }, idx * 180);
        });
      }
    }

    prevPhase = phase;
    syncCountdown(state);
    renderTeamsHud(state);
    checkRaceCompletion(state);
  }

  renderQR();
  requestAnimationFrame(renderFrame);

  window.MetalixDB.init().then(() => {
    window.MetalixDB.subscribeState(handleStateUpdate);
    window.MetalixDB.subscribeCommands((cmd) => {
      if (cmd.type === "fireworks") {
        window.TEAM_COLORS.forEach((c, idx) => {
          setTimeout(() => {
            spawnFirework(width * (0.2 + Math.random() * 0.6), height * (0.18 + Math.random() * 0.3), c.rgb);
          }, idx * 140);
        });
      } else if (cmd.type === "reset") {
        finaleTransitionTriggered = false;
        starIgnitionProgress = 0;
        fireParticles.length = 0;
        fireworks.length = 0;
      }
    });
  });
})();
