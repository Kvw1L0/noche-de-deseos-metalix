/**
 * ============================================================================
 * Noche de Deseos Metalix — Panel de Administración (admin.html)
 * ============================================================================
 */
(function () {
  "use strict";

  const audioToggle = document.getElementById("audioEnabledToggle");
  const audioLabel = document.getElementById("audioLabel");
  const connectionBadge = document.getElementById("connectionBadge");
  const connectionLabel = document.getElementById("connectionLabel");

  const metricPlayers = document.getElementById("metricPlayers");
  const metricPhase = document.getElementById("metricPhase");
  const metricCompleted = document.getElementById("metricCompleted");
  const metricTaps = document.getElementById("metricTaps");

  const startCompetitionBtn = document.getElementById("startCompetitionBtn");
  const forceFinaleBtn = document.getElementById("forceFinaleBtn");
  const fireworksBtn = document.getElementById("fireworksBtn");
  const toggleQrBtn = document.getElementById("toggleQrBtn");
  const simulateCrowdBtn = document.getElementById("simulateCrowdBtn");
  const resetRoundBtn = document.getElementById("resetRoundBtn");
  const tapsPerPlayerSelect = document.getElementById("tapsPerPlayerSelect");
  const adminTeamsList = document.getElementById("adminTeamsList");
  const adminQrImg = document.getElementById("adminQrImg");
  const adminQrUrl = document.getElementById("adminQrUrl");
  const copyQrUrlBtn = document.getElementById("copyQrUrlBtn");

  const PHASE_LABELS = {
    lobby: "Lobby (Inscripción)",
    countdown: "Cuenta Regresiva...",
    playing: "Competencia Activa",
    finale: "Gran Final ★"
  };

  let latestState = null;
  let simTimer = null;

  function initAdminQR() {
    const joinUrl = window.location.href.replace(/admin\.html.*$/i, "index.html");
    if (adminQrUrl) adminQrUrl.textContent = joinUrl;
    if (adminQrImg) {
      adminQrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=4&data=${encodeURIComponent(joinUrl)}`;
    }
    copyQrUrlBtn?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(joinUrl);
        copyQrUrlBtn.textContent = "✓ Enlace Copiado";
        setTimeout(() => { copyQrUrlBtn.textContent = "📋 Copiar Enlace"; }, 2000);
      } catch {
        window.NDModal.alert(joinUrl, "Enlace para Participantes");
      }
    });
  }

  function getTeamCounts(playersObj) {
    const counts = {};
    window.TEAM_COLORS.forEach((c) => { counts[c.key] = 0; });
    if (playersObj) {
      Object.values(playersObj).forEach((p) => {
        if (p && counts[p.color] !== undefined) counts[p.color] += 1;
      });
    }
    return counts;
  }

  function renderAdminState(state) {
    latestState = state;
    const phase = state.game?.phase || "lobby";
    const playersObj = state.players || {};
    const totalPlayers = Object.keys(playersObj).length;
    const counts = getTeamCounts(playersObj);
    const perPlayer = Number(state.settings?.tapsPerPlayer || 15);
    const minTarget = Number(state.settings?.minTeamTarget || 25);

    audioToggle.checked = Boolean(state.settings?.audioEnabled);
    audioLabel.textContent = audioToggle.checked ? "On" : "Off";
    tapsPerPlayerSelect.value = String(perPlayer);

    metricPlayers.textContent = String(totalPlayers);
    metricPhase.textContent = PHASE_LABELS[phase] || phase;

    let completedTeams = 0;
    let totalTaps = 0;

    adminTeamsList.innerHTML = window.TEAM_COLORS.map((c) => {
      const t = state.teams?.[c.key] || { taps: 0, completedAt: null, rank: null };
      const target = Math.max(minTarget, counts[c.key] * perPlayer);
      const pct = phase === "finale" ? 100 : Math.min(100, Math.round(((t.taps || 0) / target) * 100));
      if (t.completedAt || phase === "finale") completedTeams += 1;
      totalTaps += (t.taps || 0);

      const statusBadge = t.rank
        ? `<span style="color:#FFD166;font-weight:700;">🏆 ${t.rank}° Lugar</span>`
        : `<span style="color:rgba(255,255,255,0.65);">${pct}%</span>`;

      return `
        <div class="wish-card" style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 18px;">
          <div style="display:flex;align-items:center;gap:12px;min-width:160px;">
            <span style="width:16px;height:16px;border-radius:50%;background:${c.hex};box-shadow:0 0 12px ${c.hex};display:inline-block;"></span>
            <div>
              <strong style="color:#fff;">Equipo ${c.name}</strong>
              <div style="font-size:0.8rem;color:rgba(255,255,255,0.65);">${counts[c.key]} participantes</div>
            </div>
          </div>
          <div style="flex:1;max-width:340px;">
            <div style="height:10px;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:${c.hex};transition:width 0.2s ease;"></div>
            </div>
            <div style="font-size:0.75rem;color:rgba(255,255,255,0.6);margin-top:4px;">${t.taps || 0} / ${target} toques</div>
          </div>
          <div style="min-width:95px;text-align:right;">
            ${statusBadge}
          </div>
        </div>
      `;
    }).join("");

    metricCompleted.textContent = `${completedTeams} / 5`;
    metricTaps.textContent = String(totalTaps);

    startCompetitionBtn.disabled = phase !== "lobby";
    forceFinaleBtn.disabled = phase === "finale";
    if (toggleQrBtn) {
      const qrVisible = Boolean(state.settings?.showQr);
      toggleQrBtn.textContent = qrVisible ? "🙈 Ocultar QR" : "📷 Mostrar QR";
      toggleQrBtn.style.borderColor = qrVisible ? "#FFD166" : "";
      toggleQrBtn.style.boxShadow = qrVisible ? "0 0 18px rgba(255, 209, 102, 0.45)" : "";
    }
  }

  audioToggle.addEventListener("change", () => {
    window.MetalixDB.updateSettings({ audioEnabled: audioToggle.checked });
  });

  tapsPerPlayerSelect.addEventListener("change", () => {
    window.MetalixDB.updateSettings({ tapsPerPlayer: Number(tapsPerPlayerSelect.value) });
  });

  startCompetitionBtn.addEventListener("click", async () => {
    const total = latestState?.players ? Object.keys(latestState.players).length : 0;
    if (total === 0) {
      const ok = await window.NDModal.confirm({
        title: "Sin participantes aún",
        message: "Todavía no hay personas inscritas con el QR. ¿Deseas iniciar la competencia de todas formas?",
        icon: "🚀",
        confirmLabel: "Sí, iniciar",
        cancelLabel: "Esperar"
      });
      if (!ok) return;
    }
    await window.MetalixDB.startCountdown();
  });

  forceFinaleBtn.addEventListener("click", async () => {
    const ok = await window.NDModal.confirm({
      title: "Activar Gran Final",
      message: "¿Encender la estrella con fuego y fuegos artificiales en la pantalla gigante ahora?",
      icon: "🌟",
      confirmLabel: "Encender Estrella",
      cancelLabel: "Cancelar"
    });
    if (ok) await window.MetalixDB.triggerFinale();
  });

  fireworksBtn.addEventListener("click", () => {
    window.MetalixDB.triggerFireworks();
  });

  toggleQrBtn?.addEventListener("click", () => {
    const nextShowQr = !Boolean(latestState?.settings?.showQr);
    window.MetalixDB.updateSettings({ showQr: nextShowQr });
  });

  simulateCrowdBtn.addEventListener("click", async () => {
    simulateCrowdBtn.disabled = true;
    simulateCrowdBtn.textContent = "⏳ Inscribiendo 50...";
    for (let i = 0; i < 50; i++) {
      await window.MetalixDB.joinPlayer();
    }
    simulateCrowdBtn.textContent = "✓ 50 Simulados";
    if (!simTimer) {
      simTimer = setInterval(() => {
        if (latestState?.game?.phase === "playing") {
          window.TEAM_COLORS.forEach((c) => {
            if (!latestState.teams?.[c.key]?.completedAt) {
              const burst = 3 + Math.floor(Math.random() * 8);
              window.MetalixDB.addTeamTaps(c.key, burst);
            }
          });
        }
      }, 280);
    }
  });

  resetRoundBtn.addEventListener("click", async () => {
    const ok = await window.NDModal.confirm({
      title: "Nueva Ronda",
      message: "Se reiniciarán los contadores, las luces del árbol y los jugadores deberán volver a escanear / recargar para recibir esfera.",
      icon: "🔄",
      variant: "danger",
      confirmClass: "btn-danger",
      confirmLabel: "Reiniciar Ronda",
      cancelLabel: "Cancelar"
    });
    if (ok) {
      if (simTimer) {
        clearInterval(simTimer);
        simTimer = null;
      }
      simulateCrowdBtn.disabled = false;
      simulateCrowdBtn.textContent = "⚡ Simular Público (50)";
      await window.MetalixDB.resetRound();
    }
  });

  initAdminQR();
  window.MetalixDB.init().then(({ isDemoMode }) => {
    connectionBadge.classList.add(isDemoMode ? "is-demo" : "is-live");
    connectionLabel.textContent = isDemoMode ? "Modo Demo Local" : "Firebase En Vivo";
    window.MetalixDB.subscribeState(renderAdminState);
  });
})();
