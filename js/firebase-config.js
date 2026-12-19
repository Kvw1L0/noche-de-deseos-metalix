/**
 * ============================================================================
 * Noche de Deseos Metalix (Methanex) — Firebase RTDB + Modo Demo
 * ============================================================================
 * Usa la ruta separada `/methanex/` en Firebase Realtime Database para no
 * interferir con otros eventos en el mismo proyecto.
 * Si `apiKey` o `databaseURL` están vacíos, usa `localStorage` + `BroadcastChannel`.
 */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyClGXO8Xz08-qdUva_FZFKZk_Ig8tfAJgE",
  authDomain: "vela-compartida-01a14bed.firebaseapp.com",
  databaseURL: "https://vela-compartida-01a14bed-default-rtdb.firebaseio.com",
  projectId: "vela-compartida-01a14bed",
  storageBucket: "vela-compartida-01a14bed.firebasestorage.app",
  messagingSenderId: "899370760497",
  appId: "1:899370760497:web:2b94cf0e2261b79ec5d810"
};

const DB_ROOT = "methanex";

const TEAM_COLORS = [
  { key: "gold", name: "Dorado", hex: "#FFD166", rgb: "255, 209, 102" },
  { key: "red", name: "Rojo", hex: "#E63946", rgb: "230, 57, 70" },
  { key: "green", name: "Verde", hex: "#22C55E", rgb: "34, 197, 94" },
  { key: "purple", name: "Morado", hex: "#A855F7", rgb: "168, 85, 247" },
  { key: "cyan", name: "Celeste", hex: "#00D4FF", rgb: "0, 212, 255" }
];

const TEAM_COLOR_MAP = Object.fromEntries(TEAM_COLORS.map((c) => [c.key, c]));

// ============================================================================
// Sistema de Modales Personalizados
// ============================================================================
(function initModalSystem() {
  let backdrop = null;

  function ensureModalDOM() {
    if (backdrop) return backdrop;
    backdrop = document.createElement("div");
    backdrop.className = "nd-modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML = `
      <div class="nd-modal-card">
        <div class="nd-modal-icon" id="ndModalIcon">✦</div>
        <h3 class="nd-modal-title" id="ndModalTitle">Aviso</h3>
        <p class="nd-modal-message" id="ndModalMessage"></p>
        <div id="ndModalBody"></div>
        <div class="nd-modal-actions" id="ndModalActions"></div>
      </div>
    `;
    document.body.appendChild(backdrop);
    return backdrop;
  }

  function showModal({ title = "Noche de Deseos", message = "", icon = "✦", variant = "default", bodyHtml = "", buttons = [] }) {
    return new Promise((resolve) => {
      const el = ensureModalDOM();
      const iconEl = el.querySelector("#ndModalIcon");
      const titleEl = el.querySelector("#ndModalTitle");
      const msgEl = el.querySelector("#ndModalMessage");
      const bodyEl = el.querySelector("#ndModalBody");
      const actionsEl = el.querySelector("#ndModalActions");

      iconEl.textContent = icon;
      iconEl.className = "nd-modal-icon" + (variant === "danger" ? " is-danger" : variant === "success" ? " is-success" : "");
      titleEl.textContent = title;
      msgEl.textContent = message;
      msgEl.style.display = message ? "block" : "none";
      bodyEl.innerHTML = bodyHtml;
      actionsEl.innerHTML = "";

      function close(result) {
        el.classList.remove("is-open");
        document.removeEventListener("keydown", onKeyDown);
        resolve(result);
      }

      function onKeyDown(e) {
        if (e.key === "Escape") close(null);
      }

      buttons.forEach((btnCfg) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `btn ${btnCfg.className || "btn-ghost"}`;
        btn.textContent = btnCfg.label;
        btn.addEventListener("click", () => close(btnCfg.value));
        actionsEl.appendChild(btn);
      });

      document.addEventListener("keydown", onKeyDown);
      el.classList.add("is-open");
    });
  }

  window.NDModal = {
    alert(message, title = "Aviso", icon = "✦") {
      return showModal({
        title,
        message,
        icon,
        buttons: [{ label: "Entendido", className: "btn-gold", value: true }]
      });
    },
    confirm({ title = "Confirmar", message = "", icon = "⚠", variant = "default", confirmLabel = "Confirmar", cancelLabel = "Cancelar", confirmClass = "btn-gold" }) {
      return showModal({
        title,
        message,
        icon,
        variant,
        buttons: [
          { label: cancelLabel, className: "btn-ghost", value: false },
          { label: confirmLabel, className: confirmClass, value: true }
        ]
      });
    }
  };
})();

// ============================================================================
// Adaptador de Base de Datos en Tiempo Real (/methanex)
// ============================================================================
(function initMetalixDatabase() {
  const STORAGE_KEY = "metalix_noche_deseos_state_v1";
  const CHANNEL_NAME = "metalix_noche_deseos_channel_v1";
  const isDemoMode = !FIREBASE_CONFIG.apiKey || !FIREBASE_CONFIG.databaseURL;

  function createEmptyTeams() {
    const teams = {};
    TEAM_COLORS.forEach((c) => {
      teams[c.key] = { taps: 0, completedAt: null, rank: null };
    });
    return teams;
  }

  function generateRoundId() {
    return "r_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
  }

  function generatePlayerId() {
    return "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  const DEFAULT_STATE = {
    game: {
      phase: "lobby", // "lobby" | "countdown" | "playing" | "ready" | "finale"
      roundId: generateRoundId(),
      countdownStartedAt: 0,
      startedAt: 0,
      readyAt: 0,
      finaleAt: 0
    },
    teams: createEmptyTeams(),
    players: {},
    settings: {
      audioEnabled: false,
      tapsPerPlayer: 15,
      minTeamTarget: 25
    },
    commands: {
      fireworks: 0,
      reset: 0
    }
  };

  function pickBalancedColor(playersObj) {
    const counts = {};
    TEAM_COLORS.forEach((c) => { counts[c.key] = 0; });
    if (playersObj) {
      Object.values(playersObj).forEach((p) => {
        if (p && counts[p.color] !== undefined) {
          counts[p.color] += 1;
        }
      });
    }
    let minCount = Infinity;
    TEAM_COLORS.forEach((c) => {
      if (counts[c.key] < minCount) minCount = counts[c.key];
    });
    const candidates = TEAM_COLORS.filter((c) => counts[c.key] === minCount);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    return chosen.key;
  }

  function normalizeState(raw) {
    const src = raw || {};
    const teams = createEmptyTeams();
    if (src.teams) {
      TEAM_COLORS.forEach((c) => {
        if (src.teams[c.key]) {
          teams[c.key] = { ...teams[c.key], ...src.teams[c.key] };
        }
      });
    }
    return {
      game: { ...DEFAULT_STATE.game, ...(src.game || {}) },
      teams,
      players: src.players || {},
      settings: { ...DEFAULT_STATE.settings, ...(src.settings || {}) },
      commands: { ...DEFAULT_STATE.commands, ...(src.commands || {}) }
    };
  }

  // --------------------------------------------------------------------------
  // MODO DEMO (localStorage + BroadcastChannel)
  // --------------------------------------------------------------------------
  function createDemoAdapter() {
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL_NAME) : null;
    const stateListeners = new Set();
    const commandListeners = new Set();
    let lastCmds = { fireworks: 0, reset: 0 };

    function readState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return normalizeState(DEFAULT_STATE);
        return normalizeState(JSON.parse(raw));
      } catch {
        return normalizeState(DEFAULT_STATE);
      }
    }

    function writeState(nextState) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      if (channel) channel.postMessage({ ts: Date.now() });
      notifyAll(nextState);
    }

    function notifyAll(state) {
      stateListeners.forEach((cb) => cb(state));
      const cmds = state.commands || {};
      if (cmds.fireworks && cmds.fireworks > lastCmds.fireworks) {
        lastCmds.fireworks = cmds.fireworks;
        commandListeners.forEach((cb) => cb({ type: "fireworks", timestamp: cmds.fireworks }));
      }
      if (cmds.reset && cmds.reset > lastCmds.reset) {
        lastCmds.reset = cmds.reset;
        commandListeners.forEach((cb) => cb({ type: "reset", timestamp: cmds.reset }));
      }
    }

    const initial = readState();
    lastCmds = { fireworks: initial.commands.fireworks || 0, reset: initial.commands.reset || 0 };
    if (!localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    }

    if (channel) {
      channel.addEventListener("message", () => notifyAll(readState()));
    }
    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) notifyAll(readState());
    });

    return {
      isDemoMode: true,
      async init() { return { isDemoMode: true }; },
      subscribeState(cb) {
        stateListeners.add(cb);
        cb(readState());
        return () => stateListeners.delete(cb);
      },
      subscribeCommands(cb) {
        commandListeners.add(cb);
        return () => commandListeners.delete(cb);
      },
      async joinPlayer(existingPlayerId = null) {
        const state = readState();
        if (existingPlayerId && state.players[existingPlayerId]) {
          return state.players[existingPlayerId];
        }
        const id = generatePlayerId();
        const color = pickBalancedColor(state.players);
        const player = { id, color, joinedAt: Date.now() };
        state.players[id] = player;
        writeState(state);
        return player;
      },
      async addTeamTaps(color, count = 1) {
        const state = readState();
        if (state.game.phase !== "playing") return;
        if (!state.teams[color]) return;
        state.teams[color].taps = (state.teams[color].taps || 0) + count;
        writeState(state);
      },
      async startCountdown() {
        const state = readState();
        state.game.phase = "countdown";
        state.game.countdownStartedAt = Date.now();
        writeState(state);
      },
      async setPhasePlaying() {
        const state = readState();
        if (state.game.phase === "countdown") {
          state.game.phase = "playing";
          state.game.startedAt = Date.now();
          writeState(state);
        }
      },
      async markTeamCompleted(color, rank) {
        const state = readState();
        if (state.teams[color] && !state.teams[color].completedAt) {
          state.teams[color].completedAt = Date.now();
          state.teams[color].rank = rank;
          writeState(state);
        }
      },
      async setEnergyReady() {
        const state = readState();
        if (state.game.phase === "playing") {
          state.game.phase = "ready";
          state.game.readyAt = Date.now();
          writeState(state);
        }
      },
      async triggerFinale() {
        const state = readState();
        state.game.phase = "finale";
        state.game.finaleAt = Date.now();
        writeState(state);
      },
      async updateSettings(patch) {
        const state = readState();
        state.settings = { ...state.settings, ...patch };
        writeState(state);
      },
      async triggerFireworks() {
        const state = readState();
        state.commands.fireworks = Date.now();
        writeState(state);
      },
      async resetRound() {
        const prev = readState();
        const next = normalizeState({
          game: {
            phase: "lobby",
            roundId: generateRoundId(),
            countdownStartedAt: 0,
            startedAt: 0,
            readyAt: 0,
            finaleAt: 0
          },
          teams: createEmptyTeams(),
          players: {},
          settings: prev.settings,
          commands: { ...prev.commands, reset: Date.now() }
        });
        writeState(next);
      }
    };
  }

  // --------------------------------------------------------------------------
  // FIREBASE REALTIME DATABASE (/methanex)
  // --------------------------------------------------------------------------
  function createFirebaseAdapter() {
    let db = null;
    let fbDb = null;
    let initialized = false;
    let initPromise = null;
    const commandBaseline = { fireworks: Date.now(), reset: Date.now() };

    async function ensureInit() {
      if (initialized) return { isDemoMode: false };
      if (initPromise) return initPromise;

      initPromise = (async () => {
        const [{ initializeApp }, databaseMod] = await Promise.all([
          import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
          import("https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js")
        ]);
        const app = initializeApp(FIREBASE_CONFIG);
        db = databaseMod.getDatabase(app);
        fbDb = databaseMod;

        const rootRef = fbDb.ref(db, DB_ROOT);
        const snap = await fbDb.get(rootRef);
        if (!snap.exists()) {
          await fbDb.set(rootRef, normalizeState(DEFAULT_STATE));
        }
        initialized = true;
        return { isDemoMode: false };
      })();

      return initPromise;
    }

    return {
      isDemoMode: false,
      init: ensureInit,
      subscribeState(cb) {
        let unsub = () => {};
        ensureInit().then(() => {
          const rootRef = fbDb.ref(db, DB_ROOT);
          unsub = fbDb.onValue(rootRef, (snapshot) => {
            cb(normalizeState(snapshot.val()));
          });
        });
        return () => unsub();
      },
      subscribeCommands(cb) {
        let unsub = () => {};
        ensureInit().then(() => {
          const cmdRef = fbDb.ref(db, `${DB_ROOT}/commands`);
          unsub = fbDb.onValue(cmdRef, (snapshot) => {
            const cmds = snapshot.val() || {};
            if (cmds.fireworks && cmds.fireworks > commandBaseline.fireworks) {
              commandBaseline.fireworks = cmds.fireworks;
              cb({ type: "fireworks", timestamp: cmds.fireworks });
            }
            if (cmds.reset && cmds.reset > commandBaseline.reset) {
              commandBaseline.reset = cmds.reset;
              cb({ type: "reset", timestamp: cmds.reset });
            }
          });
        });
        return () => unsub();
      },
      async joinPlayer(existingPlayerId = null) {
        await ensureInit();
        if (existingPlayerId) {
          const pSnap = await fbDb.get(fbDb.ref(db, `${DB_ROOT}/players/${existingPlayerId}`));
          if (pSnap.exists()) return pSnap.val();
        }
        const playersSnap = await fbDb.get(fbDb.ref(db, `${DB_ROOT}/players`));
        const playersObj = playersSnap.exists() ? playersSnap.val() : {};
        const id = generatePlayerId();
        const color = pickBalancedColor(playersObj);
        const player = { id, color, joinedAt: Date.now() };
        await fbDb.set(fbDb.ref(db, `${DB_ROOT}/players/${id}`), player);
        return player;
      },
      async addTeamTaps(color, count = 1) {
        await ensureInit();
        if (!TEAM_COLOR_MAP[color]) return;
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/teams/${color}`), {
          taps: fbDb.increment(count)
        });
      },
      async startCountdown() {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/game`), {
          phase: "countdown",
          countdownStartedAt: Date.now()
        });
      },
      async setPhasePlaying() {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/game`), {
          phase: "playing",
          startedAt: Date.now()
        });
      },
      async markTeamCompleted(color, rank) {
        await ensureInit();
        const teamRef = fbDb.ref(db, `${DB_ROOT}/teams/${color}`);
        await fbDb.runTransaction(teamRef, (current) => {
          const cur = current || { taps: 0, completedAt: null, rank: null };
          if (cur.completedAt) return cur;
          return { ...cur, completedAt: Date.now(), rank };
        });
      },
      async setEnergyReady() {
        await ensureInit();
        const gameRef = fbDb.ref(db, `${DB_ROOT}/game`);
        await fbDb.runTransaction(gameRef, (current) => {
          if (!current || current.phase !== "playing") return current;
          return { ...current, phase: "ready", readyAt: Date.now() };
        });
      },
      async triggerFinale() {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/game`), {
          phase: "finale",
          finaleAt: Date.now()
        });
      },
      async updateSettings(patch) {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/settings`), patch);
      },
      async triggerFireworks() {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), {
          fireworks: Date.now()
        });
      },
      async resetRound() {
        await ensureInit();
        const settingsSnap = await fbDb.get(fbDb.ref(db, `${DB_ROOT}/settings`));
        const settings = settingsSnap.exists() ? settingsSnap.val() : DEFAULT_STATE.settings;
        const fresh = normalizeState({
          game: {
            phase: "lobby",
            roundId: generateRoundId(),
            countdownStartedAt: 0,
            startedAt: 0,
            readyAt: 0,
            finaleAt: 0
          },
          teams: createEmptyTeams(),
          players: {},
          settings,
          commands: { fireworks: 0, reset: Date.now() }
        });
        await fbDb.set(fbDb.ref(db, DB_ROOT), fresh);
      }
    };
  }

  window.TEAM_COLORS = TEAM_COLORS;
  window.TEAM_COLOR_MAP = TEAM_COLOR_MAP;
  window.MetalixDB = isDemoMode ? createDemoAdapter() : createFirebaseAdapter();
})();
