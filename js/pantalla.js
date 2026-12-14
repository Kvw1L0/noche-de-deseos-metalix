/**
 * ============================================================================
 * Noche de Deseos Methanex — Motor Visual 60FPS Pantalla Gigante (pantalla.html)
 * ============================================================================
 */
(function () {
  "use strict";

  const canvas = document.getElementById("stageCanvas");
  const ctx = canvas.getContext("2d");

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
        setTimeout(() => this.playTone(f, 0.75, "triangle", 0.16), idx * 110);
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
  let starIgnitionProgress = 0;
  let prevPhase = "lobby";

  const snowFlakes = [];
  const bgStars = [];
  const treeLights = []; // 180 luces (36 por cada uno de los 5 colores)
  const fireworks = [];
  const fireParticles = [];
  const energyBeams = [];

  const LIGHTS_PER_COLOR = 36;

  function buildSceneGeometry() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;

    snowFlakes.length = 0;
    for (let i = 0; i < 110; i++) {
      snowFlakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1 + Math.random() * 2.5,
        vy: 0.45 + Math.random() * 1.05,
        vx: (Math.random() - 0.5) * 0.45,
        alpha: 0.2 + Math.random() * 0.55
      });
    }

    bgStars.length = 0;
    for (let i = 0; i < 130; i++) {
      bgStars.push({
        x: Math.random() * width,
        y: Math.random() * (height * 0.74),
        r: 0.6 + Math.random() * 1.7,
        phase: Math.random() * Math.PI * 2,
        speed: 0.014 + Math.random() * 0.03
      });
    }

    // Construir 180 luces densamente pobladas sobre todo el árbol
    treeLights.length = 0;
    const cx = width * 0.5;
    const topY = height * 0.14;
    const bottomY = height * 0.84;
    const maxRadius = Math.min(width * 0.27, height * 0.34);

    const totalLights = window.TEAM_COLORS.length * LIGHTS_PER_COLOR;

    for (let i = 0; i < totalLights; i++) {
      // Distribución ponderada hacia la base (raíz cuadrada) para densidad uniforme en el cono
      const u = (i + 0.5) / totalLights;
      const t = Math.pow(u, 0.78);
      const y = topY + t * (bottomY - topY);
      const halfW = t * maxRadius * 0.92;
      const goldenAngle = i * 2.3999632; // Espiral áurea para cobertura natural sin huecos
      const radialSpread = Math.sin(goldenAngle) * (0.35 + 0.65 * Math.cos(i * 0.7));
      const x = cx + radialSpread * halfW;

      const colorObj = window.TEAM_COLORS[i % window.TEAM_COLORS.length];
      const indexInColor = Math.floor(i / window.TEAM_COLORS.length);

      treeLights.push({
        x,
        y,
        color: colorObj.key,
        hex: colorObj.hex,
        rgb: colorObj.rgb,
        orderInColor: indexInColor, // 0..35
        lit: 0,
        size: 4.2 + (i % 3) * 1.1,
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
    const count = 54;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
      const speed = 2.4 + Math.random() * 6.0;
      fireworks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.013 + Math.random() * 0.015,
        r: 2 + Math.random() * 2.6,
        rgb
      });
    }
  }

  function spawnStarFireParticles(starX, starY) {
    const palette = ["255, 240, 170", "255, 190, 60", "255, 110, 30", "230, 57, 70"];
    for (let i = 0; i < 7; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.65;
      const speed = 1.3 + Math.random() * 3.6;
      fireParticles.push({
        x: starX + (Math.random() - 0.5) * 28,
        y: starY + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed * 0.65,
        vy: Math.sin(angle) * speed - 0.85,
        life: 1,
        decay: 0.02 + Math.random() * 0.022,
        r: 4.5 + Math.random() * 9.5,
        rgb: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  }

  function spawnEnergyBeam(colorObj) {
    const cx = width * 0.5;
    const starY = height * 0.125;
    energyBeams.push({
      x: cx + (Math.random() - 0.5) * 180,
      y: height * 0.80,
      targetX: cx,
      targetY: starY,
      progress: 0,
      rgb: colorObj.rgb
    });
  }

  // --------------------------------------------------------------------------
  // 4. Dibujo Elegante del Árbol y Renderizado 60FPS
  // --------------------------------------------------------------------------
  function drawMajesticTree(cx, topY, bottomY, maxR, phase) {
    // Aura suave detrás del árbol
    const treeAura = ctx.createRadialGradient(cx, (topY + bottomY) * 0.52, 20, cx, (topY + bottomY) * 0.52, maxR * 1.55);
    treeAura.addColorStop(0, phase === "finale" ? "rgba(255, 209, 102, 0.16)" : "rgba(34, 197, 94, 0.10)");
    treeAura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = treeAura;
    ctx.beginPath();
    ctx.arc(cx, (topY + bottomY) * 0.52, maxR * 1.55, 0, Math.PI * 2);
    ctx.fill();

    // Base nevada sutil
    const snowBaseGrad = ctx.createRadialGradient(cx, bottomY + 34, 10, cx, bottomY + 34, maxR * 1.25);
    snowBaseGrad.addColorStop(0, "rgba(220, 240, 255, 0.18)");
    snowBaseGrad.addColorStop(1, "rgba(220, 240, 255, 0)");
    ctx.fillStyle = snowBaseGrad;
    ctx.beginPath();
    ctx.ellipse(cx, bottomY + 34, maxR * 1.25, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tronco con sombreado
    const trunkGrad = ctx.createLinearGradient(cx - 22, bottomY, cx + 22, bottomY);
    trunkGrad.addColorStop(0, "#1f120b");
    trunkGrad.addColorStop(0.5, "#3d2416");
    trunkGrad.addColorStop(1, "#180d08");
    ctx.fillStyle = trunkGrad;
    ctx.fillRect(cx - 20, bottomY - 10, 40, 46);

    // 6 capas frondosas con festoneado orgánico y nieve sutil en bordes
    const layers = 6;
    for (let l = 0; l < layers; l++) {
      const t0 = l / layers;
      const t1 = (l + 1.22) / layers;
      const yTop = topY + t0 * (bottomY - topY) * 0.82;
      const yBot = topY + Math.min(1, t1) * (bottomY - topY);
      const halfW = Math.min(1, t1) * maxR;

      const tierGrad = ctx.createLinearGradient(cx, yTop, cx, yBot);
      tierGrad.addColorStop(0, "#175438");
      tierGrad.addColorStop(0.55, "#0d3824");
      tierGrad.addColorStop(1, "#072115");
      ctx.fillStyle = tierGrad;

      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx + halfW, yBot - 6);

      // Festoneado de ramas inferiores
      const scallops = 5 + l;
      for (let s = scallops; s >= 1; s--) {
        const xEnd = cx - halfW + ((s - 1) / scallops) * (halfW * 2);
        const xMid = cx - halfW + ((s - 0.5) / scallops) * (halfW * 2);
        ctx.quadraticCurveTo(xMid, yBot + 14, xEnd, yBot - 6);
      }
      ctx.closePath();
      ctx.fill();

      // Borde sutil esmeralda y escarcha
      ctx.strokeStyle = "rgba(134, 239, 172, 0.20)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Guirnalda dorada sutil en espiral
    ctx.save();
    ctx.strokeStyle = "rgba(255, 215, 120, 0.22)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const turns = 4.5;
    for (let step = 0; step <= 140; step++) {
      const u = step / 140;
      const y = topY + 24 + u * (bottomY - topY - 30);
      const w = u * maxR * 0.88;
      const x = cx + Math.sin(u * Math.PI * 2 * turns) * w;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  let lastFireworkTick = 0;

  function renderFrame(now) {
    ctx.clearRect(0, 0, width, height);

    // Fondo cielo nocturno
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, "#030813");
    skyGrad.addColorStop(0.55, "#06161f");
    skyGrad.addColorStop(1, "#081912");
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

    const cx = width * 0.5;
    const topY = height * 0.13;
    const bottomY = height * 0.85;
    const maxR = Math.min(width * 0.27, height * 0.34);
    const phase = latestState?.game?.phase || "lobby";

    drawMajesticTree(cx, topY, bottomY, maxR, phase);

    // Progreso de luces por equipo (180 luces)
    const teamProgress = getTeamProgressMap(latestState);

    for (const light of treeLights) {
      const pct = teamProgress[light.color] || 0;
      const threshold = (light.orderInColor + 0.5) / LIGHTS_PER_COLOR;
      const targetLit = phase === "finale" ? 1 : pct >= threshold ? 1 : 0.08;
      light.lit += (targetLit - light.lit) * 0.14;
      light.pulsePhase += 0.055;

      const twinkle = phase === "finale" ? Math.sin(light.pulsePhase) * 3.5 : Math.sin(light.pulsePhase) * 1.0;
      const glowRadius = 8 + light.lit * 20 + twinkle;
      const alpha = 0.22 + light.lit * 0.78;

      const grad = ctx.createRadialGradient(light.x, light.y, 0.5, light.x, light.y, glowRadius);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.32, `rgba(${light.rgb}, ${alpha})`);
      grad.addColorStop(1, `rgba(${light.rgb}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Esfera 3D
      const r = light.size + light.lit * 2.4;
      ctx.fillStyle = light.lit > 0.45 ? light.hex : `rgba(${light.rgb}, 0.24)`;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fill();

      if (light.lit > 0.5) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
        ctx.beginPath();
        ctx.arc(light.x - r * 0.3, light.y - r * 0.3, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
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
      if (now - lastFireworkTick > 720) {
        lastFireworkTick = now;
        const c = window.TEAM_COLORS[Math.floor(Math.random() * window.TEAM_COLORS.length)];
        spawnFirework(
          width * (0.16 + Math.random() * 0.68),
          height * (0.12 + Math.random() * 0.36),
          c.rgb
        );
      }
    } else {
      starIgnitionProgress = Math.max(0, starIgnitionProgress - 0.05);
    }

    // Partículas de fuego y fuegos artificiales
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

    drawStar(starX, starY, starIgnitionProgress, now);
    requestAnimationFrame(renderFrame);
  }

  function drawStar(x, y, ignition, now) {
    const outerR = 25 + ignition * 19 + (ignition > 0.1 ? Math.sin(now * 0.01) * 3 : 0);
    const innerR = outerR * 0.44;
    const points = 8;

    if (ignition > 0.05) {
      const halo = ctx.createRadialGradient(x, y, 4, x, y, outerR * 3.4);
      halo.addColorStop(0, `rgba(255, 250, 200, ${0.9 * ignition})`);
      halo.addColorStop(0.35, `rgba(255, 165, 40, ${0.65 * ignition})`);
      halo.addColorStop(0.7, `rgba(230, 57, 70, ${0.25 * ignition})`);
      halo.addColorStop(1, "rgba(230, 57, 70, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, outerR * 3.4, 0, Math.PI * 2);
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
      ctx.fillStyle = "rgba(255, 209, 102, 0.24)";
      ctx.strokeStyle = "rgba(255, 209, 102, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fill();
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 5. Lógica de Competencia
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
        spawnFirework(width * (0.25 + Math.random() * 0.5), height * 0.28, c.rgb);
        spawnEnergyBeam(c);
      }
    }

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

    sound.setEnabled(Boolean(state.settings?.audioEnabled));

    if (phase === "lobby") {
      finaleTransitionTriggered = false;
      finaleBanner.classList.add("is-hidden");
    } else if (phase === "countdown" || phase === "playing") {
      finaleBanner.classList.add("is-hidden");
    } else if (phase === "finale") {
      finaleBanner.classList.remove("is-hidden");
      if (prevPhase !== "finale") {
        sound.playFinaleFanfare();
        window.TEAM_COLORS.forEach((c, idx) => {
          setTimeout(() => {
            spawnFirework(width * (0.2 + idx * 0.15), height * 0.24, c.rgb);
          }, idx * 180);
        });
      }
    }

    prevPhase = phase;
    syncCountdown(state);
    checkRaceCompletion(state);
  }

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
