/**
 * ============================================================================
 * Esfera de Deseos — Firebase RTDB (/esfera_deseos) + Modo Demo Local
 * ============================================================================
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

const DB_ROOT = "esfera_deseos";

const BLOCKED_WORDS = [
  "idiota", "estupido", "estupida", "imbecil", "mierda", "puta", "puto",
  "weon", "weona", "huevon", "huevona", "conchetumare", "ctm", "maricon",
  "culiao", "culiada", "cabron", "pendejo", "pendeja", "verga", "chucha",
  "fuck", "shit", "bitch", "asshole"
];

function normalizeForFilter(text) {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function containsBlockedWords(text) {
  const clean = normalizeForFilter(text);
  return BLOCKED_WORDS.some((word) => new RegExp(`\\b${word}\\b`, "i").test(clean));
}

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
        <div class="nd-modal-icon" id="ndModalIcon">❄</div>
        <h3 class="nd-modal-title" id="ndModalTitle">Esfera de Deseos</h3>
        <p class="nd-modal-message" id="ndModalMessage"></p>
        <div id="ndModalBody"></div>
        <div class="nd-modal-actions" id="ndModalActions"></div>
      </div>
    `;
    document.body.appendChild(backdrop);
    return backdrop;
  }

  function showModal({ title = "Esfera de Deseos", message = "", icon = "❄", variant = "default", bodyHtml = "", buttons = [] }) {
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
    alert(message, title = "Aviso", icon = "❄") {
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
// Adaptador de Base de Datos (/esfera_deseos)
// ============================================================================
(function initEsferaDatabase() {
  const STORAGE_KEY = "esfera_deseos_state_v1";
  const CHANNEL_NAME = "esfera_deseos_channel_v1";
  const isDemoMode = !FIREBASE_CONFIG.apiKey || !FIREBASE_CONFIG.databaseURL;

  const DEFAULT_STATE = {
    wishes: {},
    settings: {
      moderationMode: "auto", // "auto" | "manual"
      audioEnabled: false,
      autoReadIA: true,
      musicEnabledIA: true,
      stagePausedIA: false,
      musicVolumeIA: 0.5,
      voiceVolumeIA: 1.0
    },
    commands: {
      shake: 0,
      highlight: null,
      readAloud: null,
      speakCustom: null,
      goldenDraw: null,
      skipWish: 0,
      fireworks: 0,
      reset: 0
    }
  };

  function generateId() {
    return "w_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function normalizeWishes(wishesObj) {
    if (!wishesObj) return [];
    return Object.values(wishesObj).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }

  // --------------------------------------------------------------------------
  // MODO DEMO (localStorage + BroadcastChannel)
  // --------------------------------------------------------------------------
  function createDemoAdapter() {
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL_NAME) : null;
    const wishListeners = new Set();
    const settingsListeners = new Set();
    const commandListeners = new Set();
    let lastCmd = { shake: 0, highlightTs: 0, readAloudTs: 0, speakCustomTs: 0, goldenDrawTs: 0, skipWish: 0, fireworks: 0, reset: 0 };

    function readState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(DEFAULT_STATE);
        const parsed = JSON.parse(raw);
        return {
          wishes: parsed.wishes || {},
          settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
          commands: { ...DEFAULT_STATE.commands, ...(parsed.commands || {}) }
        };
      } catch {
        return structuredClone(DEFAULT_STATE);
      }
    }

    function writeState(nextState) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      if (channel) channel.postMessage({ ts: Date.now() });
      notifyAll(nextState);
    }

    function notifyAll(state) {
      wishListeners.forEach((cb) => cb(normalizeWishes(state.wishes)));
      settingsListeners.forEach((cb) => cb(state.settings));

      const cmds = state.commands || {};
      if (cmds.shake && cmds.shake > lastCmd.shake) {
        lastCmd.shake = cmds.shake;
        commandListeners.forEach((cb) => cb({ type: "shake", timestamp: cmds.shake }));
      }
      if (cmds.highlight && cmds.highlight.timestamp > lastCmd.highlightTs) {
        lastCmd.highlightTs = cmds.highlight.timestamp;
        commandListeners.forEach((cb) => cb({ type: "highlight", wishId: cmds.highlight.wishId, timestamp: cmds.highlight.timestamp }));
      }
      if (cmds.readAloud && cmds.readAloud.timestamp > lastCmd.readAloudTs) {
        lastCmd.readAloudTs = cmds.readAloud.timestamp;
        commandListeners.forEach((cb) => cb({ type: "readAloud", wishId: cmds.readAloud.wishId, timestamp: cmds.readAloud.timestamp }));
      }
      if (cmds.speakCustom && cmds.speakCustom.timestamp > lastCmd.speakCustomTs) {
        lastCmd.speakCustomTs = cmds.speakCustom.timestamp;
        commandListeners.forEach((cb) => cb({ type: "speakCustom", text: cmds.speakCustom.text, timestamp: cmds.speakCustom.timestamp }));
      }
      if (cmds.goldenDraw && cmds.goldenDraw.timestamp > lastCmd.goldenDrawTs) {
        lastCmd.goldenDrawTs = cmds.goldenDraw.timestamp;
        commandListeners.forEach((cb) => cb({ type: "goldenDraw", wishId: cmds.goldenDraw.wishId, author: cmds.goldenDraw.author, message: cmds.goldenDraw.message, timestamp: cmds.goldenDraw.timestamp }));
      }
      if (cmds.skipWish && cmds.skipWish > lastCmd.skipWish) {
        lastCmd.skipWish = cmds.skipWish;
        commandListeners.forEach((cb) => cb({ type: "skipWish", timestamp: cmds.skipWish }));
      }
      if (cmds.fireworks && cmds.fireworks > lastCmd.fireworks) {
        lastCmd.fireworks = cmds.fireworks;
        commandListeners.forEach((cb) => cb({ type: "fireworks", timestamp: cmds.fireworks }));
      }
      if (cmds.reset && cmds.reset > lastCmd.reset) {
        lastCmd.reset = cmds.reset;
        commandListeners.forEach((cb) => cb({ type: "reset", timestamp: cmds.reset }));
      }
    }

    const initial = readState();
    lastCmd = {
      shake: initial.commands.shake || 0,
      highlightTs: initial.commands.highlight?.timestamp || 0,
      readAloudTs: initial.commands.readAloud?.timestamp || 0,
      speakCustomTs: initial.commands.speakCustom?.timestamp || 0,
      goldenDrawTs: initial.commands.goldenDraw?.timestamp || 0,
      skipWish: initial.commands.skipWish || 0,
      fireworks: initial.commands.fireworks || 0,
      reset: initial.commands.reset || 0
    };
    if (!localStorage.getItem(STORAGE_KEY)) localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    if (channel) channel.addEventListener("message", () => notifyAll(readState()));
    window.addEventListener("storage", (e) => { if (e.key === STORAGE_KEY) notifyAll(readState()); });

    return {
      isDemoMode: true,
      async init() { return { isDemoMode: true }; },
      subscribeWishes(cb) {
        wishListeners.add(cb);
        cb(normalizeWishes(readState().wishes));
        return () => wishListeners.delete(cb);
      },
      subscribeSettings(cb) {
        settingsListeners.add(cb);
        cb(readState().settings);
        return () => settingsListeners.delete(cb);
      },
      subscribeCommands(cb) {
        commandListeners.add(cb);
        return () => commandListeners.delete(cb);
      },
      async submitWish({ author, message }) {
        const state = readState();
        const id = generateId();
        const blocked = containsBlockedWords(author) || containsBlockedWords(message);
        const status = blocked ? "rejected" : (state.settings.moderationMode === "auto" ? "approved" : "pending");
        const wish = {
          id,
          author: (author || "Anónimo").trim().slice(0, 36),
          message: (message || "").trim().slice(0, 140),
          status,
          createdAt: Date.now()
        };
        state.wishes[id] = wish;
        state.commands.shake = Date.now();
        writeState(state);
        return wish;
      },
      async updateWishStatus(wishId, status) {
        const state = readState();
        if (state.wishes[wishId]) {
          state.wishes[wishId].status = status;
          if (status === "approved") state.commands.shake = Date.now();
          writeState(state);
        }
      },
      async updateSettings(patch) {
        const state = readState();
        state.settings = { ...state.settings, ...patch };
        writeState(state);
      },
      async triggerShake() {
        const state = readState();
        state.commands.shake = Date.now();
        writeState(state);
      },
      async triggerHighlight(wishId) {
        const state = readState();
        state.commands.highlight = { wishId, timestamp: Date.now() };
        state.commands.shake = Date.now();
        writeState(state);
      },
      async triggerReadAloud(wishId) {
        const state = readState();
        state.commands.readAloud = { wishId, timestamp: Date.now() };
        state.commands.shake = Date.now();
        writeState(state);
      },
      async triggerCustomSpeak(text) {
        const state = readState();
        state.commands.speakCustom = { text: String(text || "").trim().slice(0, 220), timestamp: Date.now() };
        writeState(state);
      },
      async triggerGoldenDraw(wish) {
        const state = readState();
        state.commands.goldenDraw = {
          wishId: wish.id,
          author: wish.author,
          message: wish.message,
          timestamp: Date.now()
        };
        state.commands.fireworks = Date.now();
        writeState(state);
      },
      async triggerSkipWish() {
        const state = readState();
        state.commands.skipWish = Date.now();
        writeState(state);
      },
      async triggerFireworks() {
        const state = readState();
        state.commands.fireworks = Date.now();
        writeState(state);
      },
      async resetAll() {
        const state = readState();
        state.wishes = {};
        state.commands.reset = Date.now();
        writeState(state);
      }
    };
  }

  // --------------------------------------------------------------------------
  // FIREBASE REALTIME DATABASE (/esfera_deseos)
  // --------------------------------------------------------------------------
  function createFirebaseAdapter() {
    let db = null;
    let fbDb = null;
    let currentSettings = { ...DEFAULT_STATE.settings };
    let initialized = false;
    let initPromise = null;
    const baseline = {
      shake: Date.now(), highlightTs: Date.now(), readAloudTs: Date.now(),
      speakCustomTs: Date.now(), goldenDrawTs: Date.now(), skipWish: Date.now(),
      fireworks: Date.now(), reset: Date.now()
    };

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

        const settingsRef = fbDb.ref(db, `${DB_ROOT}/settings`);
        const snap = await fbDb.get(settingsRef);
        if (!snap.exists()) {
          await fbDb.set(settingsRef, DEFAULT_STATE.settings);
        } else {
          currentSettings = { ...DEFAULT_STATE.settings, ...snap.val() };
        }
        initialized = true;
        return { isDemoMode: false };
      })();

      return initPromise;
    }

    return {
      isDemoMode: false,
      init: ensureInit,
      subscribeWishes(cb) {
        let unsub = () => {};
        ensureInit().then(() => {
          unsub = fbDb.onValue(fbDb.ref(db, `${DB_ROOT}/wishes`), (snap) => {
            cb(normalizeWishes(snap.val()));
          });
        });
        return () => unsub();
      },
      subscribeSettings(cb) {
        let unsub = () => {};
        ensureInit().then(() => {
          unsub = fbDb.onValue(fbDb.ref(db, `${DB_ROOT}/settings`), (snap) => {
            currentSettings = { ...DEFAULT_STATE.settings, ...(snap.val() || {}) };
            cb(currentSettings);
          });
        });
        return () => unsub();
      },
      subscribeCommands(cb) {
        let unsub = () => {};
        ensureInit().then(() => {
          unsub = fbDb.onValue(fbDb.ref(db, `${DB_ROOT}/commands`), (snap) => {
            const cmds = snap.val() || {};
            if (cmds.shake && cmds.shake > baseline.shake) {
              baseline.shake = cmds.shake;
              cb({ type: "shake", timestamp: cmds.shake });
            }
            if (cmds.highlight && cmds.highlight.timestamp > baseline.highlightTs) {
              baseline.highlightTs = cmds.highlight.timestamp;
              cb({ type: "highlight", wishId: cmds.highlight.wishId, timestamp: cmds.highlight.timestamp });
            }
            if (cmds.readAloud && cmds.readAloud.timestamp > baseline.readAloudTs) {
              baseline.readAloudTs = cmds.readAloud.timestamp;
              cb({ type: "readAloud", wishId: cmds.readAloud.wishId, timestamp: cmds.readAloud.timestamp });
            }
            if (cmds.speakCustom && cmds.speakCustom.timestamp > baseline.speakCustomTs) {
              baseline.speakCustomTs = cmds.speakCustom.timestamp;
              cb({ type: "speakCustom", text: cmds.speakCustom.text, timestamp: cmds.speakCustom.timestamp });
            }
            if (cmds.goldenDraw && cmds.goldenDraw.timestamp > baseline.goldenDrawTs) {
              baseline.goldenDrawTs = cmds.goldenDraw.timestamp;
              cb({ type: "goldenDraw", wishId: cmds.goldenDraw.wishId, author: cmds.goldenDraw.author, message: cmds.goldenDraw.message, timestamp: cmds.goldenDraw.timestamp });
            }
            if (cmds.skipWish && cmds.skipWish > baseline.skipWish) {
              baseline.skipWish = cmds.skipWish;
              cb({ type: "skipWish", timestamp: cmds.skipWish });
            }
            if (cmds.fireworks && cmds.fireworks > baseline.fireworks) {
              baseline.fireworks = cmds.fireworks;
              cb({ type: "fireworks", timestamp: cmds.fireworks });
            }
            if (cmds.reset && cmds.reset > baseline.reset) {
              baseline.reset = cmds.reset;
              cb({ type: "reset", timestamp: cmds.reset });
            }
          });
        });
        return () => unsub();
      },
      async submitWish({ author, message }) {
        await ensureInit();
        const id = generateId();
        const blocked = containsBlockedWords(author) || containsBlockedWords(message);
        const status = blocked ? "rejected" : (currentSettings.moderationMode === "auto" ? "approved" : "pending");
        const wish = {
          id,
          author: (author || "Anónimo").trim().slice(0, 36),
          message: (message || "").trim().slice(0, 140),
          status,
          createdAt: Date.now()
        };
        await fbDb.set(fbDb.ref(db, `${DB_ROOT}/wishes/${id}`), wish);
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), { shake: Date.now() });
        return wish;
      },
      async updateWishStatus(wishId, status) {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/wishes/${wishId}`), { status });
        if (status === "approved") {
          await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), { shake: Date.now() });
        }
      },
      async updateSettings(patch) {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/settings`), patch);
      },
      async triggerShake() {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), { shake: Date.now() });
      },
      async triggerHighlight(wishId) {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), {
          highlight: { wishId, timestamp: Date.now() },
          shake: Date.now()
        });
      },
      async triggerReadAloud(wishId) {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), {
          readAloud: { wishId, timestamp: Date.now() },
          shake: Date.now()
        });
      },
      async triggerCustomSpeak(text) {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), {
          speakCustom: { text: String(text || "").trim().slice(0, 220), timestamp: Date.now() }
        });
      },
      async triggerGoldenDraw(wish) {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), {
          goldenDraw: {
            wishId: wish.id,
            author: wish.author,
            message: wish.message,
            timestamp: Date.now()
          },
          fireworks: Date.now()
        });
      },
      async triggerSkipWish() {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), { skipWish: Date.now() });
      },
      async triggerFireworks() {
        await ensureInit();
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), { fireworks: Date.now() });
      },
      async resetAll() {
        await ensureInit();
        await fbDb.set(fbDb.ref(db, `${DB_ROOT}/wishes`), null);
        await fbDb.update(fbDb.ref(db, `${DB_ROOT}/commands`), { reset: Date.now() });
      }
    };
  }

  window.EsferaDB = isDemoMode ? createDemoAdapter() : createFirebaseAdapter();
  window.containsBlockedWords = containsBlockedWords;
})();
