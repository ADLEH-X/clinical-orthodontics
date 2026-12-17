/**
 * OrthoClinical — Offline Persistence Store (IndexedDB + localStorage Fallback)
 *
 * Provides durable, high-capacity client-side storage that works both on
 * http://localhost (PWA + IndexedDB) and direct file:// opens (localStorage fallback):
 * - Imported / synced / manually created clinical articles
 * - Favorite Topics ("My Favorite Topics") persisted on this device
 * - Personal Chairside Clinical Notes per article
 * - Saved Case Reading List, Read/Unread tracking, and Reader Comfort preferences
 * - Full JSON Knowledge Pack export & merge import
 */

window.ORTHO_OFFLINE_STORE = (function () {
  const DB_NAME = "OrthoClinicalOfflineDB_v1";
  const DB_VERSION = 1;

  const LS_KEYS = {
    USER_ARTICLES_FALLBACK: "orthoclinical_user_articles_v1",
    CUSTOM_TOPICS: "orthoclinical_custom_topics_v1",
    NOTES_FALLBACK: "orthoclinical_chairside_notes_v1",
    SAVED_IDS: "orthoclinical_saved_ids_v1",
    READ_IDS: "orthoclinical_read_ids_v1",
    PREFS: "orthoclinical_reader_prefs_v1",
    LAST_SYNC: "orthoclinical_last_sync_v1",
    PUBMED_CAT_COUNTS: "orthoclinical_pubmed_cat_counts_v1"
  };

  let idbPromise = null;

  function openDatabase() {
    if (idbPromise) return idbPromise;

    idbPromise = new Promise((resolve) => {
      if (typeof indexedDB === "undefined") {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains("articles")) {
            db.createObjectStore("articles", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("notes")) {
            db.createObjectStore("notes", { keyPath: "id" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });

    return idbPromise;
  }

  function safeJsonParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function safeLsSet(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  /**
   * Load all user-added / imported / synced articles stored offline
   */
  async function loadStoredArticles() {
    const db = await openDatabase();
    if (db) {
      try {
        const items = await new Promise((resolve, reject) => {
          const tx = db.transaction("articles", "readonly");
          const store = tx.objectStore("articles");
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
        if (Array.isArray(items) && items.length > 0) {
          return items;
        }
      } catch (_) {}
    }
    return safeJsonParse(localStorage.getItem(LS_KEYS.USER_ARTICLES_FALLBACK), []);
  }

  /**
   * Persist user-added / imported / synced articles offline
   */
  async function saveStoredArticles(articlesArray) {
    const clean = Array.isArray(articlesArray) ? articlesArray : [];
    safeLsSet(LS_KEYS.USER_ARTICLES_FALLBACK, clean.slice(0, 250));

    const db = await openDatabase();
    if (!db) return;

    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction("articles", "readwrite");
        const store = tx.objectStore("articles");
        clean.forEach((art) => {
          if (art && art.id) store.put(art);
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}
  }

  /**
   * Incrementally upsert a newly fetched batch of PubMed articles without rewriting every stored record
   */
  async function upsertArticlesBatch(newArticles, allUserArticlesForFallback = null) {
    const batch = Array.isArray(newArticles) ? newArticles.filter((a) => a && a.id) : [];
    if (batch.length === 0) return;

    const fallbackList = Array.isArray(allUserArticlesForFallback) ? allUserArticlesForFallback : batch;
    safeLsSet(LS_KEYS.USER_ARTICLES_FALLBACK, fallbackList.slice(0, 250));

    const db = await openDatabase();
    if (!db) return;

    try {
      await new Promise((resolve) => {
        const tx = db.transaction("articles", "readwrite");
        const store = tx.objectStore("articles");
        batch.forEach((art) => store.put(art));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (_) {}
  }

  function loadPubMedCategoryCounts() {
    const parsed = safeJsonParse(localStorage.getItem(LS_KEYS.PUBMED_CAT_COUNTS), null);
    if (!parsed || !parsed.counts || !parsed.updatedAt) return null;
    const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
    if (Date.now() - parsed.updatedAt > TWELVE_HOURS_MS) return null;
    return parsed.counts;
  }

  function savePubMedCategoryCounts(countsObj) {
    if (!countsObj || typeof countsObj !== "object") return;
    safeLsSet(LS_KEYS.PUBMED_CAT_COUNTS, {
      updatedAt: Date.now(),
      counts: countsObj
    });
  }

  /**
   * Load all personal chairside notes (Map: articleId -> { id, text, updatedAt })
   */
  async function loadAllNotes() {
    const fallbackObj = safeJsonParse(localStorage.getItem(LS_KEYS.NOTES_FALLBACK), {});
    const map = new Map(Object.entries(fallbackObj));

    const db = await openDatabase();
    if (db) {
      try {
        const rows = await new Promise((resolve, reject) => {
          const tx = db.transaction("notes", "readonly");
          const req = tx.objectStore("notes").getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
        rows.forEach((r) => {
          if (r && r.id && r.text) map.set(r.id, r);
        });
      } catch (_) {}
    }
    return map;
  }

  /**
   * Save or delete a chairside note for an article
   */
  async function saveNote(articleId, text) {
    const trimmed = String(text || "").trim();
    const record = trimmed
      ? { id: articleId, text: trimmed, updatedAt: new Date().toISOString() }
      : null;

    // Update localStorage mirror
    const fallbackObj = safeJsonParse(localStorage.getItem(LS_KEYS.NOTES_FALLBACK), {});
    if (record) {
      fallbackObj[articleId] = record;
    } else {
      delete fallbackObj[articleId];
    }
    safeLsSet(LS_KEYS.NOTES_FALLBACK, fallbackObj);

    const db = await openDatabase();
    if (db) {
      try {
        await new Promise((resolve) => {
          const tx = db.transaction("notes", "readwrite");
          const store = tx.objectStore("notes");
          if (record) store.put(record);
          else store.delete(articleId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch (_) {}
    }

    return record;
  }

  /**
   * Reader-Defined Custom Topics
   */
  function loadCustomTopics() {
    const raw = localStorage.getItem(LS_KEYS.CUSTOM_TOPICS);
    if (!raw) {
      // Seed default starter custom topics on first visit
      const defaults = window.ORTHO_TAXONOMY.DEFAULT_CUSTOM_TOPICS;
      safeLsSet(LS_KEYS.CUSTOM_TOPICS, defaults);
      return [...defaults];
    }
    const parsed = safeJsonParse(raw, []);
    return Array.isArray(parsed) ? parsed : [];
  }

  function saveCustomTopics(topicsArray) {
    safeLsSet(LS_KEYS.CUSTOM_TOPICS, Array.isArray(topicsArray) ? topicsArray : []);
  }

  function loadSavedIds() {
    return new Set(safeJsonParse(localStorage.getItem(LS_KEYS.SAVED_IDS), []));
  }

  function saveSavedIds(setObj) {
    safeLsSet(LS_KEYS.SAVED_IDS, [...setObj]);
  }

  function loadReadIds() {
    return new Set(safeJsonParse(localStorage.getItem(LS_KEYS.READ_IDS), []));
  }

  function saveReadIds(setObj) {
    safeLsSet(LS_KEYS.READ_IDS, [...setObj]);
  }

  function hasStoredPrefs() {
    try {
      return localStorage.getItem(LS_KEYS.PREFS) !== null;
    } catch (_) {
      return false;
    }
  }

  function loadPrefs(defaults) {
    const stored = safeJsonParse(localStorage.getItem(LS_KEYS.PREFS), {});
    return { ...defaults, ...stored };
  }

  function savePrefs(prefsObj) {
    safeLsSet(LS_KEYS.PREFS, prefsObj);
  }

  function requestPersistentStorage() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === "function") {
        navigator.storage.persist().catch(() => {});
      }
    } catch (_) {}
  }

  function getLastSyncInfo() {
    return safeJsonParse(localStorage.getItem(LS_KEYS.LAST_SYNC), null);
  }

  function setLastSyncInfo(info) {
    safeLsSet(LS_KEYS.LAST_SYNC, info);
  }

  return {
    loadStoredArticles,
    saveStoredArticles,
    upsertArticlesBatch,
    loadPubMedCategoryCounts,
    savePubMedCategoryCounts,
    loadAllNotes,
    saveNote,
    loadCustomTopics,
    saveCustomTopics,
    loadSavedIds,
    saveSavedIds,
    loadReadIds,
    saveReadIds,
    loadPrefs,
    hasStoredPrefs,
    savePrefs,
    requestPersistentStorage,
    getLastSyncInfo,
    setLastSyncInfo
  };
})();
