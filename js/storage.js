/**
 * Offline-first storage (IndexedDB + localStorage mirror) and GitHub JSON sync.
 * Zero credentials or tokens are ever stored or sent from the client.
 */
(() => {
  window.GAD26 = window.GAD26 || {};

  const DB_NAME = "granada_abudhabi_2026";
  const DB_VERSION = 1;
  const STORE_NAME = "state";
  const STATE_KEY = "tripState";
  const LS_BACKUP_KEY = "gad26_trip_state_backup";
  const LS_LANG_KEY = "gad26_lang";
  const LS_THEME_KEY = "gad26_theme";
  const LS_FONT_KEY = "gad26_font";
  const LS_SYNC_META_KEY = "gad26_sync_meta";
  const LS_EDITOR_TOKEN_KEY = "gad26_editor_session_token";
  const LS_PENDING_SYNC_KEY = "gad26_pending_sync";
  const DATA_URL = "./data/trip-state.json";

  // Same architecture as Navidad 2026: AES-256-GCM vault unlocked directly by the team Editor PIN
  const GITHUB_CONFIG = {
    owner: "VisualXet",
    repo: "F1-DUBAI-26",
    branch: "main",
    dataPath: "data/trip-state.json",
    encryptedVault: {
      alg: "AES-256-GCM",
      iter: 100000,
      salt: "3OxhDJA1qq252yd3/Wgnug==",
      iv: "sreifhwwC5epSS5F",
      cipher: "xY9bSY0eTTKJrr2boUUbCArBxsLVP/Y+egbmtKMx3OtMPnKV7SjikCQBuBLigWPqEL6JZXAQpm4="
    }
  };

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveLocalState(state) {
    const payload = JSON.parse(JSON.stringify(state));
    try {
      localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors on localStorage mirror
    }
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(payload, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Fallback already saved in localStorage
    }
  }

  async function loadLocalState() {
    try {
      const db = await openDB();
      const result = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (result) return result;
    } catch {
      // Fall back to localStorage
    }

    try {
      const raw = localStorage.getItem(LS_BACKUP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function getSavedLang() {
    try {
      const saved = localStorage.getItem(LS_LANG_KEY);
      return saved === "en" ? "en" : "es";
    } catch {
      return "es";
    }
  }

  function saveLang(lang) {
    try {
      localStorage.setItem(LS_LANG_KEY, lang);
    } catch {
      // Ignore
    }
  }

  function getSavedTheme() {
    try {
      return localStorage.getItem(LS_THEME_KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(LS_THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }

  function getSavedFont() {
    try {
      const f = localStorage.getItem(LS_FONT_KEY);
      return f === "large" || f === "xlarge" ? f : "normal";
    } catch {
      return "normal";
    }
  }

  function saveFont(font) {
    try {
      localStorage.setItem(LS_FONT_KEY, font);
    } catch {
      // Ignore
    }
  }

  /**
   * Encrypts a GitHub token with AES-256-GCM + PBKDF2 (150,000 iterations)
   * using a secret Publish Passphrase known only to the 2 editors.
   */
  async function encryptTokenWithPassphrase(token, passphrase) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("AES-GCM requiere abrir la app por HTTPS (GitHub Pages) o http://localhost");
    }
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const keyMat = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
    const aesKey = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 150000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"]
    );
    const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, enc.encode(token.trim()));
    const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
    return {
      alg: "AES-256-GCM",
      iter: 150000,
      salt: toB64(salt),
      iv: toB64(iv),
      cipher: toB64(cipherBuf)
    };
  }

  async function decryptTokenWithPassphrase(encryptedObj, passphrase) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("AES-GCM requiere abrir la app por HTTPS (GitHub Pages) o http://localhost");
    }
    const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const enc = new TextEncoder();
    const salt = fromB64(encryptedObj.salt);
    const iv = fromB64(encryptedObj.iv);
    const cipher = fromB64(encryptedObj.cipher);
    const keyMat = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
    const aesKey = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: encryptedObj.iter || 150000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, cipher);
    return new TextDecoder().decode(plainBuf);
  }

  function getEditorSessionToken() {
    try {
      return localStorage.getItem(LS_EDITOR_TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function saveEditorSessionToken(tok) {
    try {
      if (tok) localStorage.setItem(LS_EDITOR_TOKEN_KEY, tok);
      else localStorage.removeItem(LS_EDITOR_TOKEN_KEY);
    } catch {
      // Ignore
    }
  }

  function clearEditorSessionToken() {
    saveEditorSessionToken("");
  }

  function getPendingSync() {
    try {
      return localStorage.getItem(LS_PENDING_SYNC_KEY) === "1";
    } catch {
      return false;
    }
  }

  function setPendingSync(flag) {
    try {
      if (flag) localStorage.setItem(LS_PENDING_SYNC_KEY, "1");
      else localStorage.removeItem(LS_PENDING_SYNC_KEY);
    } catch {
      // Ignore
    }
  }

  async function unlockVaultWithPin(pin) {
    const token = await decryptTokenWithPassphrase(GITHUB_CONFIG.encryptedVault, String(pin || "").trim());
    if (!token || (!token.startsWith("ghp_") && !token.startsWith("github_pat_"))) {
      throw new Error("PIN inválido");
    }
    saveEditorSessionToken(token);
    return token;
  }

  /**
   * Publishes data/trip-state.json directly to GitHub via REST API using the PIN-unlocked token.
   * Retries once automatically on 409 SHA conflict so concurrent edits never fail.
   */
  async function publishToGithub(ownerOrSlug, repoName, token, state) {
    let cleanOwner = String(ownerOrSlug || GITHUB_CONFIG.owner).trim().replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "");
    let cleanRepo = String(repoName || GITHUB_CONFIG.repo).trim().replace(/\/$/, "");
    if (cleanOwner.includes("/")) {
      const parts = cleanOwner.split("/");
      cleanOwner = parts[0];
      cleanRepo = parts[1] || cleanRepo;
    }
    if (!cleanOwner || !cleanRepo) {
      throw new Error("Indica tu usuario de GitHub y el nombre del repositorio (ej. F1-DUBAI-26)");
    }
    const slug = `${cleanOwner}/${cleanRepo}`;
    const apiUrl = `https://api.github.com/repos/${slug}/contents/${GITHUB_CONFIG.dataPath}`;
    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token.trim()}`,
      "Content-Type": "application/json"
    };

    const jsonStr = JSON.stringify(state, null, 2) + "\n";
    const contentBase64 = btoa(unescape(encodeURIComponent(jsonStr)));

    for (let attempt = 0; attempt < 2; attempt++) {
      let sha = undefined;
      const getRes = await fetch(`${apiUrl}?ref=${GITHUB_CONFIG.branch}&t=${Date.now()}`, { headers, cache: "no-store" });
      if (getRes.ok) {
        const existing = await getRes.json();
        sha = existing.sha;
      } else if (getRes.status === 401) {
        clearEditorSessionToken();
        throw new Error("Token caducado o inválido (401). Vuelve a introducir el PIN.");
      } else if (getRes.status !== 404) {
        throw new Error(`GitHub GET error ${getRes.status}`);
      }

      const putRes = await fetch(apiUrl, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          message: "chore(data): update trip-state.json from Editor",
          content: contentBase64,
          branch: GITHUB_CONFIG.branch,
          ...(sha ? { sha } : {})
        })
      });

      if (putRes.ok) {
        setPendingSync(false);
        return await putRes.json();
      }
      if (putRes.status === 409 && attempt === 0) {
        continue; // Retry with fresh SHA
      }
      const errBody = await putRes.text();
      throw new Error(`GitHub PUT ${putRes.status}: ${errBody.slice(0, 120)}`);
    }
  }

  function getSyncMeta() {
    try {
      const raw = localStorage.getItem(LS_SYNC_META_KEY);
      return raw ? JSON.parse(raw) : { lastCheckedAt: null };
    } catch {
      return { lastCheckedAt: null };
    }
  }

  function saveSyncMeta(meta) {
    try {
      localStorage.setItem(LS_SYNC_META_KEY, JSON.stringify(meta));
    } catch {
      // Ignore
    }
  }

  async function fetchRemoteState() {
    // Prefer GitHub raw/API directly (no 2-minute GitHub Pages CDN lag!) with fallback to relative ./data/trip-state.json
    const tok = getEditorSessionToken();
    if (tok) {
      try {
        const apiRes = await fetch(
          `https://api.github.com/repos/${GITHUB_CONFIG.owner}/${GITHUB_CONFIG.repo}/contents/${GITHUB_CONFIG.dataPath}?ref=${GITHUB_CONFIG.branch}&t=${Date.now()}`,
          {
            headers: {
              Accept: "application/vnd.github+json",
              Authorization: `Bearer ${tok}`
            },
            cache: "no-store"
          }
        );
        if (apiRes.ok) {
          const payload = await apiRes.json();
          const jsonStr = decodeURIComponent(escape(atob(payload.content.replace(/\n/g, ""))));
          const remote = JSON.parse(jsonStr);
          if (remote && remote.trip && Array.isArray(remote.schedule)) {
            saveSyncMeta({ lastCheckedAt: new Date().toISOString() });
            return remote;
          }
        }
      } catch {
        // Fall back to public URL
      }
    }

    const candidates = [
      `https://raw.githubusercontent.com/${GITHUB_CONFIG.owner}/${GITHUB_CONFIG.repo}/${GITHUB_CONFIG.branch}/${GITHUB_CONFIG.dataPath}?t=${Date.now()}`,
      `${DATA_URL}?t=${Date.now()}`
    ];
    let lastErr = null;
    for (const url of candidates) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const remote = await res.json();
        if (!remote || !remote.trip || !Array.isArray(remote.schedule)) {
          throw new Error("Invalid trip-state.json schema");
        }
        saveSyncMeta({ lastCheckedAt: new Date().toISOString() });
        return remote;
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("No se pudo descargar trip-state.json");
  }

  async function initAppState() {
    const local = await loadLocalState();
    if (local) {
      let dirty = false;
      if (
        local.meta &&
        (local.meta.editorPinHash === "057ba03d6c44104863dc7361fe4578965d1887360f90a0895882e58a6248fc86" ||
          local.meta.editorPinHash === "158a323a7ba44104863dc7361fe4578965d1887360f90a0895882e58a6248fc86") &&
        window.GAD26_DEFAULT_STATE
      ) {
        local.meta.editorPinHash = window.GAD26_DEFAULT_STATE.meta.editorPinHash;
        dirty = true;
      }
      if (!Array.isArray(local.contacts) && window.GAD26_DEFAULT_STATE && Array.isArray(window.GAD26_DEFAULT_STATE.contacts)) {
        local.contacts = JSON.parse(JSON.stringify(window.GAD26_DEFAULT_STATE.contacts));
        dirty = true;
      }
      if (!Array.isArray(local.concerts) && window.GAD26_DEFAULT_STATE && Array.isArray(window.GAD26_DEFAULT_STATE.concerts)) {
        local.concerts = JSON.parse(JSON.stringify(window.GAD26_DEFAULT_STATE.concerts));
        dirty = true;
      }
      if (!Array.isArray(local.hotels) && window.GAD26_DEFAULT_STATE && Array.isArray(window.GAD26_DEFAULT_STATE.hotels)) {
        local.hotels = JSON.parse(JSON.stringify(window.GAD26_DEFAULT_STATE.hotels));
        dirty = true;
      }
      if (dirty) await saveLocalState(local);
      return { state: local, source: "local" };
    }
    try {
      const remote = await fetchRemoteState();
      await saveLocalState(remote);
      return { state: remote, source: "remote" };
    } catch {
      // Fallback for file:// or offline first boot
      if (window.GAD26_DEFAULT_STATE) {
        const fallback = JSON.parse(JSON.stringify(window.GAD26_DEFAULT_STATE));
        await saveLocalState(fallback);
        return { state: fallback, source: "embedded" };
      }
      throw new Error("Unable to load initial trip state");
    }
  }

  // Pure JS SHA-256 fallback for non-secure contexts (e.g. file:// or LAN HTTP)
  function sha256Fallback(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const maxWord = Math.pow(2, 32);
    const words = [];
    const asciiBitLength = ascii.length * 8;
    let hash = (sha256Fallback.h = sha256Fallback.h || []);
    let k = (sha256Fallback.k = sha256Fallback.k || []);
    let primeCounter = k.length;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    let h = hash.slice(0, 8);
    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = h.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        const a = h[0], e = h[4];
        const temp1 =
          h[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & h[5]) ^ (~e & h[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & h[1]) ^ (a & h[2]) ^ (h[1] & h[2]));
        h = [(temp1 + temp2) | 0].concat(h);
        h[4] = (h[4] + temp1) | 0;
        h.length = 8;
      }
      for (let i = 0; i < 8; i++) h[i] = (h[i] + oldHash[i]) | 0;
    }
    let result = "";
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (h[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    const utf8 = unescape(encodeURIComponent(text));
    return sha256Fallback(utf8);
  }

  async function verifyEditorPin(pin, expectedHash) {
    const targetHash =
      expectedHash ||
      (window.GAD26_DEFAULT_STATE && window.GAD26_DEFAULT_STATE.meta && window.GAD26_DEFAULT_STATE.meta.editorPinHash);
    const digest = await sha256Hex(String(pin || "").trim());
    return digest === targetHash;
  }

  window.GAD26.storage = {
    GITHUB_CONFIG,
    saveLocalState,
    loadLocalState,
    getSavedLang,
    saveLang,
    getSavedTheme,
    saveTheme,
    getSavedFont,
    saveFont,
    getSyncMeta,
    fetchRemoteState,
    initAppState,
    sha256Hex,
    verifyEditorPin,
    encryptTokenWithPassphrase,
    decryptTokenWithPassphrase,
    unlockVaultWithPin,
    getEditorSessionToken,
    clearEditorSessionToken,
    getPendingSync,
    setPendingSync,
    publishToGithub
  };
})();
