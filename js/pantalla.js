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
  const energyReadyBanner = document.getElementById("energyReadyBanner");
  const stageQrOverlay = document.getElementById("stageQrOverlay");
  const stageQrImg = document.getElementById("stageQrImg");
  const stageQrUrl = document.getElementById("stageQrUrl");

  // Cargar silueta de Cordillera Rinconada para fondo cinematográfico
  const mountainImg = new Image();
  let mountainLoaded = false;
  mountainImg.onload = () => { mountainLoaded = true; };
  mountainImg.src = "assets/bg/cordillera-rinconada.png";

  // Asset opcional de árbol personalizado (si existe assets/arbol-navidad.png reemplaza al pino procedural)
  const customTreeImg = new Image();
  let customTreeLoaded = false;
  customTreeImg.onload = () => { customTreeLoaded = true; };
  customTreeImg.src = "assets/arbol-navidad.png";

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
      const notes = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.85, "triangle", 0.16), idx * 120);
      });
    }
  }

  const sound = new SoundEngine();

  // --------------------------------------------------------------------------
  // 2. Estado de Juego, Geometría del Árbol y Constelación "METHANEX"
  // --------------------------------------------------------------------------
  let width = 0;
  let height = 0;
  let latestState = null;
  let lastCountdownSec = null;
  let finaleTransitionTriggered = false;
  let starIgnitionProgress = 0;
  let prevPhase = "lobby";
  let finaleStartMs = 0;
  let bannerShownForFinale = false;
  let bannerHideTimer = null;

  const snowFlakes = [];
  const bgStars = [];
  const treeLights = []; // 75 luces (15 por color, distribuidas en filas limpias)
  const fireworks = [];
  const fireParticles = [];
  const spiralBeams = [];
  const constellationStars = [];
  const teamFlash = { gold: 0, red: 0, green: 0, purple: 0, cyan: 0 };

  const LIGHTS_PER_COLOR = 15;

  // Puntos exactos muestreados de assets/logo-methanex.png (réplica fiel en puntitos estrella)
  const methanexLogoPoints = [];
  const methanexLogoImg = new Image();
  methanexLogoImg.src = "assets/logo-methanex.png";
  methanexLogoImg.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = methanexLogoImg.naturalWidth;
      c.height = methanexLogoImg.naturalHeight;
      const g = c.getContext("2d");
      g.drawImage(methanexLogoImg, 0, 0);
      const imgData = g.getImageData(0, 0, c.width, c.height).data;
      const rawPts = [];
      let minX = c.width, maxX = 0, minY = c.height, maxY = 0;
      for (let y = 0; y < c.height; y += 5) {
        for (let x = 0; x < c.width; x += 5) {
          // Excluir la frase inferior "the power of agility" manteniendo intacto el isotipo derecho
          if (x < c.width * 0.61 && y > c.height * 0.66) continue;
          const i = (y * c.width + x) * 4;
          const a = imgData[i + 3];
          if (a > 125) {
            rawPts.push({ x, y });
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const lcx = (minX + maxX) * 0.5;
      const lcy = (minY + maxY) * 0.5;
      const spanX = Math.max(1, (maxX - minX) * 0.5);
      const spanY = Math.max(1, (maxY - minY) * 0.5);
      const aspect = spanY / spanX;
      for (const p of rawPts) {
        methanexLogoPoints.push({
          nx: (p.x - lcx) / spanX,
          ny: ((p.y - lcy) / spanY) * aspect
        });
      }
      buildConstellationTargets();
    } catch {
      // Fallback si el canvas estuviera bloqueado
    }
  };

  function buildConstellationTargets() {
    constellationStars.length = 0;
    const pts = methanexLogoPoints;
    if (pts.length === 0) return;

    const halfWidth = Math.min(width * 0.42, 490);
    const centerY = height * 0.48;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const tx = width * 0.5 + p.nx * halfWidth;
      const ty = centerY + p.ny * halfWidth;
      const cObj = window.TEAM_COLORS[(i * 7 + Math.floor(Math.random() * 5)) % window.TEAM_COLORS.length];
      constellationStars.push({
        x: width * 0.5 + (Math.random() - 0.5) * 260,
        y: height * 0.5 + (Math.random() - 0.5) * 180,
        tx,
        ty,
        rgb: cObj.rgb,
        r: 1.15 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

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

    // 75 luces (15 por color) distribuidas de forma natural y aleatoria sin amontonarse
    treeLights.length = 0;
    const cx = width * 0.5;
    const topY = height * 0.21;
    const bottomY = height * 0.87;
    const maxRadius = Math.min(width * 0.26, height * 0.33);
    const totalLights = window.TEAM_COLORS.length * LIGHTS_PER_COLOR;

    const placed = [];
    let minDist = Math.min(width, height) * 0.044;

    for (let i = 0; i < totalLights; i++) {
      let bestCandidate = null;
      let localMinDist = minDist;

      for (let attempt = 0; attempt < 90; attempt++) {
        if (attempt === 45) localMinDist *= 0.78;
        if (attempt === 70) localMinDist *= 0.75;

        // Muestreo uniforme en área del triángulo (raíz cuadrada en t)
        const t = 0.08 + Math.sqrt(Math.random()) * 0.88;
        const y = topY + t * (bottomY - topY);
        const halfW = t * maxRadius * 0.82;
        const x = cx + (Math.random() * 2 - 1) * halfW;

        let ok = true;
        for (const p of placed) {
          const dx = p.x - x;
          const dy = p.y - y;
          if (dx * dx + dy * dy < localMinDist * localMinDist) {
            ok = false;
            break;
          }
        }
        if (ok || attempt === 89) {
          bestCandidate = { x, y, t };
          if (ok) break;
        }
      }
      placed.push(bestCandidate);
    }

    // Mezclar colores aleatoriamente manteniendo exactamente 15 por color
    const colorPool = [];
    for (let i = 0; i < totalLights; i++) {
      colorPool.push({
        colorObj: window.TEAM_COLORS[i % window.TEAM_COLORS.length],
        orderInColor: Math.floor(i / window.TEAM_COLORS.length)
      });
    }
    for (let i = colorPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [colorPool[i], colorPool[j]] = [colorPool[j], colorPool[i]];
    }

    placed.forEach((pt, idx) => {
      const { colorObj, orderInColor } = colorPool[idx];
      treeLights.push({
        x: pt.x,
        y: pt.y,
        yNorm: pt.t,
        color: colorObj.key,
        hex: colorObj.hex,
        rgb: colorObj.rgb,
        orderInColor,
        lit: 0,
        size: 3.1 + Math.random() * 1.1,
        pulsePhase: Math.random() * Math.PI * 2
      });
    });

    buildConstellationTargets();
  }

  window.addEventListener("resize", buildSceneGeometry);
  buildSceneGeometry();

  // --------------------------------------------------------------------------
  // 3. Efectos de Fuego, Aurora Boreal, Espirales y Fuegos Artificiales
  // --------------------------------------------------------------------------
  function spawnFirework(x, y, rgb) {
    const count = 56;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
      const speed = 2.4 + Math.random() * 6.2;
      fireworks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.012 + Math.random() * 0.015,
        r: 2 + Math.random() * 2.8,
        rgb
      });
    }
  }

  function spawnStarFireParticles(starX, starY) {
    const palette = ["255, 240, 170", "255, 190, 60", "255, 110, 30", "230, 57, 70"];
    for (let i = 0; i < 8; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.65;
      const speed = 1.4 + Math.random() * 3.8;
      fireParticles.push({
        x: starX + (Math.random() - 0.5) * 28,
        y: starY + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed * 0.65,
        vy: Math.sin(angle) * speed - 0.9,
        life: 1,
        decay: 0.02 + Math.random() * 0.022,
        r: 4.5 + Math.random() * 10,
        rgb: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  }

  function launchFinaleSpirals() {
    spiralBeams.length = 0;
    window.TEAM_COLORS.forEach((c, idx) => {
      spiralBeams.push({
        rgb: c.rgb,
        offsetAngle: (idx * Math.PI * 2) / window.TEAM_COLORS.length,
        progress: 0
      });
    });
  }

  function drawAuroraBorealis(now, intensity) {
    if (intensity <= 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const t = now * 0.00055;
    window.TEAM_COLORS.forEach((c, idx) => {
      const yBase = height * (0.14 + idx * 0.045);
      const grad = ctx.createLinearGradient(0, yBase - 80, 0, yBase + 90);
      grad.addColorStop(0, `rgba(${c.rgb}, 0)`);
      grad.addColorStop(0.5, `rgba(${c.rgb}, ${0.14 * intensity})`);
      grad.addColorStop(1, `rgba(${c.rgb}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, yBase + 80);
      for (let x = 0; x <= width; x += 60) {
        const wave = Math.sin(x * 0.004 + t + idx * 1.2) * 34 + Math.cos(x * 0.002 - t * 0.8) * 20;
        ctx.lineTo(x, yBase + wave);
      }
      ctx.lineTo(width, yBase + 120);
      ctx.lineTo(0, yBase + 120);
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 4. Dibujo del Árbol y Renderizado 60FPS
  // --------------------------------------------------------------------------
  function drawMajesticTree(cx, topY, bottomY, maxR, phase) {
    const treeAura = ctx.createRadialGradient(cx, (topY + bottomY) * 0.52, 20, cx, (topY + bottomY) * 0.52, maxR * 1.6);
    treeAura.addColorStop(0, phase === "finale" ? "rgba(255, 209, 102, 0.18)" : "rgba(34, 197, 94, 0.11)");
    treeAura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = treeAura;
    ctx.beginPath();
    ctx.arc(cx, (topY + bottomY) * 0.52, maxR * 1.6, 0, Math.PI * 2);
    ctx.fill();

    const snowBaseGrad = ctx.createRadialGradient(cx, bottomY + 34, 10, cx, bottomY + 34, maxR * 1.25);
    snowBaseGrad.addColorStop(0, "rgba(220, 240, 255, 0.18)");
    snowBaseGrad.addColorStop(1, "rgba(220, 240, 255, 0)");
    ctx.fillStyle = snowBaseGrad;
    ctx.beginPath();
    ctx.ellipse(cx, bottomY + 34, maxR * 1.25, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    if (customTreeLoaded) {
      const treeH = (bottomY - topY) + 38;
      const aspect = customTreeImg.naturalWidth / Math.max(1, customTreeImg.naturalHeight);
      const treeW = treeH * aspect;
      ctx.drawImage(customTreeImg, cx - treeW * 0.5, topY - 4, treeW, treeH);
      return;
    }

    const trunkGrad = ctx.createLinearGradient(cx - 22, bottomY, cx + 22, bottomY);
    trunkGrad.addColorStop(0, "#1f120b");
    trunkGrad.addColorStop(0.5, "#3d2416");
    trunkGrad.addColorStop(1, "#180d08");
    ctx.fillStyle = trunkGrad;
    ctx.fillRect(cx - 20, bottomY - 10, 40, 46);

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

      const scallops = 5 + l;
      for (let s = scallops; s >= 1; s--) {
        const xEnd = cx - halfW + ((s - 1) / scallops) * (halfW * 2);
        const xMid = cx - halfW + ((s - 0.5) / scallops) * (halfW * 2);
        ctx.quadraticCurveTo(xMid, yBot + 14, xEnd, yBot - 6);
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(134, 239, 172, 0.22)";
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

    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, "#050E0B");
    skyGrad.addColorStop(0.55, "#0A1A14");
    skyGrad.addColorStop(1, "#101612");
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

    const phase = latestState?.game?.phase || "lobby";
    const finaleElapsed = phase === "finale" ? Math.max(0, Date.now() - finaleStartMs) : 0;
    const isPostImpact = phase === "finale" && finaleElapsed >= 1750;

    // Aurora boreal tras la ignición
    if (isPostImpact) {
      const auroraIntensity = Math.min(1, (finaleElapsed - 1750) / 1400);
      drawAuroraBorealis(now, auroraIntensity);
    }

    // Silueta sutil de Cordillera Rinconada en el horizonte
    if (mountainLoaded) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      const mH = Math.min(height * 0.34, width * (mountainImg.height / mountainImg.width));
      ctx.drawImage(mountainImg, 0, height - mH, width, mH);
      ctx.restore();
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
    const topY = height * 0.21;
    const bottomY = height * 0.87;
    const maxR = Math.min(width * 0.26, height * 0.33);

    drawMajesticTree(cx, topY, bottomY, maxR, phase);

    // Decaimiento de destellos de equipo ganador
    Object.keys(teamFlash).forEach((k) => {
      if (teamFlash[k] > 0) teamFlash[k] = Math.max(0, teamFlash[k] - 0.018);
    });

    const teamProgress = getTeamProgressMap(latestState);

    for (const light of treeLights) {
      const pct = teamProgress[light.color] || 0;
      const threshold = (light.orderInColor + 0.5) / LIGHTS_PER_COLOR;
      const targetLit = (phase === "finale" || phase === "ready") ? 1 : pct >= threshold ? 1 : 0.08;
      light.lit += (targetLit - light.lit) * 0.14;
      light.pulsePhase += 0.055;

      // Efecto latido de corazón ascendente en los primeros 1.75s del finale
      let heartbeatBoost = 0;
      if (phase === "finale" && !isPostImpact) {
        const wave = Math.sin((1 - light.yNorm) * 10 - finaleElapsed * 0.012);
        heartbeatBoost = Math.max(0, wave) * 0.65;
      }

      const flashBoost = teamFlash[light.color] || 0;
      const twinkle = phase === "finale" ? Math.sin(light.pulsePhase) * 2.0 : Math.sin(light.pulsePhase) * 0.7;
      const glowRadius = 5 + light.lit * 11 + twinkle + flashBoost * 10 + heartbeatBoost * 12;
      const alpha = Math.min(0.85, 0.18 + light.lit * 0.62 + flashBoost * 0.25);

      const grad = ctx.createRadialGradient(light.x, light.y, 0.5, light.x, light.y, glowRadius);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.35, `rgba(${light.rgb}, ${alpha * 0.9})`);
      grad.addColorStop(1, `rgba(${light.rgb}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      const r = light.size + light.lit * 1.2 + flashBoost * 1.5;
      ctx.fillStyle = light.lit > 0.45 ? light.hex : `rgba(${light.rgb}, 0.24)`;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fill();

      if (light.lit > 0.5) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
        ctx.beginPath();
        ctx.arc(light.x - r * 0.3, light.y - r * 0.3, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5 haces de luz en espiral subiendo hacia la estrella
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = spiralBeams.length - 1; i >= 0; i--) {
      const b = spiralBeams[i];
      b.progress += 0.011;
      const t = 1 - b.progress; // 1 (abajo) -> 0 (arriba)
      const angle = b.offsetAngle + b.progress * Math.PI * 6;
      const rad = t * maxR * 0.9;
      const bx = cx + Math.cos(angle) * rad;
      const by = topY + t * (bottomY - topY);

      const bg = ctx.createRadialGradient(bx, by, 1, bx, by, 22);
      bg.addColorStop(0, "#ffffff");
      bg.addColorStop(0.4, `rgba(${b.rgb}, 0.9)`);
      bg.addColorStop(1, `rgba(${b.rgb}, 0)`);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, 22, 0, Math.PI * 2);
      ctx.fill();

      if (b.progress >= 1) spiralBeams.splice(i, 1);
    }
    ctx.restore();

    // Estrella en la punta del árbol
    const starX = cx;
    const starY = topY - 12;

    if (isPostImpact) {
      starIgnitionProgress = Math.min(1, starIgnitionProgress + 0.035);
      spawnStarFireParticles(starX, starY);

      if (!bannerShownForFinale && finaleElapsed >= 5550) {
        bannerShownForFinale = true;
        finaleBanner.classList.remove("is-hidden", "is-fading-out");
        if (bannerHideTimer) clearTimeout(bannerHideTimer);
        bannerHideTimer = setTimeout(() => {
          finaleBanner.classList.add("is-fading-out");
          setTimeout(() => {
            finaleBanner.classList.add("is-hidden");
        energyReadyBanner?.classList.add("is-hidden");
          }, 950);
        }, 5000);
      }

      if (now - lastFireworkTick > 680) {
        lastFireworkTick = now;
        const c = window.TEAM_COLORS[Math.floor(Math.random() * window.TEAM_COLORS.length)];
        spawnFirework(
          width * (0.14 + Math.random() * 0.72),
          height * (0.12 + Math.random() * 0.38),
          c.rgb
        );
      }
    } else if (phase !== "finale") {
      starIgnitionProgress = Math.max(0, starIgnitionProgress - 0.05);
    }

    // Logo gigante de Methanex en puntitos estrella de los 5 colores (aparece ~3s antes del cartel final)
    if (isPostImpact && finaleElapsed <= 5450) {
      const fadeIn = Math.min(1, (finaleElapsed - 1750) / 700);
      const fadeOut = finaleElapsed > 4750 ? Math.max(0, 1 - (finaleElapsed - 4750) / 700) : 1;
      const cFade = fadeIn * fadeOut;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const cs of constellationStars) {
        cs.x += (cs.tx - cs.x) * 0.14;
        cs.y += (cs.ty - cs.y) * 0.14;
        cs.phase += 0.09;
        const tw = 0.72 + 0.28 * Math.sin(cs.phase);
        const a = cFade * tw;

        // Halo del color de la esfera
        ctx.fillStyle = `rgba(${cs.rgb}, ${a * 0.42})`;
        ctx.beginPath();
        ctx.arc(cs.x, cs.y, cs.r * 2.7, 0, Math.PI * 2);
        ctx.fill();

        // Núcleo blanco brillante de estrella
        ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
        ctx.beginPath();
        ctx.arc(cs.x, cs.y, cs.r * 0.9, 0, Math.PI * 2);
        ctx.fill();

        // Destello en cruz de 4 puntas en estrellas brillantes
        if (tw > 0.91) {
          const spike = cs.r * 3.1;
          ctx.strokeStyle = `rgba(${cs.rgb}, ${a * 0.75})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(cs.x - spike, cs.y);
          ctx.lineTo(cs.x + spike, cs.y);
          ctx.moveTo(cs.x, cs.y - spike);
          ctx.lineTo(cs.x, cs.y + spike);
          ctx.stroke();
        }
      }
      ctx.restore();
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
    const outerR = 25 + ignition * 20 + (ignition > 0.1 ? Math.sin(now * 0.01) * 3.5 : 0);
    const innerR = outerR * 0.44;
    const points = 8;

    if (ignition > 0.05) {
      const halo = ctx.createRadialGradient(x, y, 4, x, y, outerR * 3.6);
      halo.addColorStop(0, `rgba(255, 250, 200, ${0.95 * ignition})`);
      halo.addColorStop(0.35, `rgba(255, 165, 40, ${0.68 * ignition})`);
      halo.addColorStop(0.7, `rgba(230, 57, 70, ${0.28 * ignition})`);
      halo.addColorStop(1, "rgba(230, 57, 70, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, outerR * 3.6, 0, Math.PI * 2);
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
      ctx.shadowBlur = 34 * ignition;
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
  // 5. QR con tecla Q + Lógica de Competencia
  // --------------------------------------------------------------------------
  function setupQrShortcut() {
    const joinUrl = window.location.href.replace(/pantalla\.html.*$/i, "index.html");
    if (stageQrUrl) stageQrUrl.textContent = joinUrl;
    if (stageQrImg) {
      stageQrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(joinUrl)}`;
    }
    window.addEventListener("keydown", (e) => {
      if (e.key === "q" || e.key === "Q") {
        stageQrOverlay?.classList.toggle("is-hidden");
      }
    });
  }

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
        teamFlash[c.key] = 1.0;
        spawnFirework(width * (0.25 + Math.random() * 0.5), height * 0.28, c.rgb);
      }
    }

    const activeTeams = window.TEAM_COLORS.filter((c) => counts[c.key] > 0);
    const requiredTeams = activeTeams.length > 0 ? activeTeams : window.TEAM_COLORS;
    const allDone = requiredTeams.every((c) => progressMap[c.key] >= 1);

    if (allDone && !finaleTransitionTriggered) {
      finaleTransitionTriggered = true;
      setTimeout(() => {
        window.MetalixDB.setEnergyReady();
      }, 650);
    }
  }

  function handleStateUpdate(state) {
    latestState = state;
    const phase = state.game?.phase || "lobby";

    sound.setEnabled(Boolean(state.settings?.audioEnabled));

    if (phase === "lobby") {
      finaleTransitionTriggered = false;
      bannerShownForFinale = false;
      finaleBanner.classList.add("is-hidden");
      energyReadyBanner?.classList.add("is-hidden");
    } else if (phase === "countdown" || phase === "playing") {
      stageQrOverlay?.classList.add("is-hidden");
      bannerShownForFinale = false;
      finaleBanner.classList.add("is-hidden");
      energyReadyBanner?.classList.add("is-hidden");
    } else if (phase === "ready") {
      stageQrOverlay?.classList.add("is-hidden");
      bannerShownForFinale = false;
      finaleBanner.classList.add("is-hidden");
      energyReadyBanner?.classList.remove("is-hidden");
    } else if (phase === "finale") {
      energyReadyBanner?.classList.add("is-hidden");
      if (prevPhase !== "finale") {
        finaleStartMs = Date.now();
        bannerShownForFinale = false;
        finaleBanner.classList.add("is-hidden");
        energyReadyBanner?.classList.add("is-hidden");
        launchFinaleSpirals();
        buildConstellationTargets();
        sound.playFinaleFanfare();
        setTimeout(() => {
          window.TEAM_COLORS.forEach((c, idx) => {
            setTimeout(() => {
              spawnFirework(width * (0.18 + idx * 0.16), height * 0.24, c.rgb);
            }, idx * 160);
          });
        }, 1750);
      }
    }

    prevPhase = phase;
    syncCountdown(state);
    checkRaceCompletion(state);
  }

  setupQrShortcut();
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
        bannerShownForFinale = false;
        starIgnitionProgress = 0;
        fireParticles.length = 0;
        fireworks.length = 0;
        spiralBeams.length = 0;
        finaleBanner.classList.add("is-hidden");
        energyReadyBanner?.classList.add("is-hidden");
      }
    });
  });
})();
