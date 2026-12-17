/**
 * OrthoClinical (Offline Edition) — Main Application Controller
 *
 * Orchestrates:
 * - Offline seed library + IndexedDB/localStorage merging
 * - 10 Clinical Orthodontic Categories & Multi-Facet Case Filtering
 * - Reader-Defined Custom Topics ("Define Your Topic" builder + live match preview)
 * - 4-Part Chairside Clinical Cards & Personal Offline Clinician Notes
 * - Air-gapped file imports (.json, .ris, .nbib, .xml), manual protocol entry, & optional PubMed sync
 * - SCImago Journal Quartile (Q1–Q4) inspection & academic/backup exports
 */

(function () {
  const TAX = window.ORTHO_TAXONOMY;
  const SJR = window.ORTHO_SJR_DB;
  const SYNTH = window.ORTHO_SYNTHESIZER;
  const STORE = window.ORTHO_OFFLINE_STORE;
  const SYNC = window.ORTHO_CLINICAL_SYNC;
  const SMART = window.ORTHO_SMART_SEARCH;

  const state = {
    seedArticles: [],
    userArticles: [],
    allArticles: [],
    customTopics: [],
    notesMap: new Map(),
    savedIds: new Set(),
    readIds: new Set(),
    openNoteEditorIds: new Set(),
    openAbstractIds: new Set(),

    // Navigation & Active Topic Scope
    // scopeMode: "all" | "category" | "custom-topic"
    scopeMode: "all",
    selectedCategoryId: "all",
    selectedCustomTopicId: null,

    // Secondary Case Facets
    activeTab: "all", // "all" | "unread" | "saved" | "notes"
    selectedStage: "all",
    selectedMechanics: "all",
    selectedEvidence: "all",
    selectedQuartile: "all", // "all" | "Q1" | "Q2" | "Q3" | "Q4" | "Unranked"
    yearWindow: "all", // "all" | "30d" | "90d" | "2026" | "2025" | "2024" | "2020-2023" | "2010-2019" | "pre-2010"
    sortBy: "newest", // "newest" | "pub_date" | "relevance" | "evidence" | "quartile" | "sjr"
    searchQuery: "",

    // Global PubMed Live Connection State
    pubmedCatCounts: {},
    liveQueryKey: "",
    liveQueryArticleIds: [],
    liveTotalCount: null,
    liveNextRetstart: 0,
    liveHasMore: false,
    liveHitOffsetCap: false,
    liveLoading: false,
    liveLoadingMore: false,
    liveError: "",

    // Smart AI & Clinical Semantic Search State
    smartSearchEnabled: true,
    smartInterpretation: null,
    smartSource: "ontology", // "ontology" | "gemini" | "direct-id"
    smartModel: "",
    smartFallbackPubMedClause: "",
    smartAiLoading: false,
    serverGeminiConfigured: false,
    suggestOpen: false,
    suggestItems: [],
    suggestIndex: -1,

    // Topic Builder Modal Temp Color
    draftTopicColor: "emerald",
    syncing: false,

    // Reading Comfort Preferences
    prefs: {
      theme: "paper",
      lastLightTheme: "paper",
      textSize: "default",
      fontStyle: "serif",
      width: "focused",
      dimRead: true,
      showClinicalCards: true
    }
  };

  const STAGE_CODE = {
    "Growing / Mixed Dentition": "growing",
    Adolescent: "adolescent",
    "Adult / Non-Growing": "adult"
  };

  const STAGE_SHORT = {
    "Growing / Mixed Dentition": "Growing / Mixed",
    Adolescent: "Adolescent",
    "Adult / Non-Growing": "Adult"
  };

  const MECH_CODE = {
    "Fixed Appliances": "fixed",
    "Clear Aligners": "aligners",
    "TADs / Skeletal Anchorage": "tads",
    "Orthopedic / Functional": "orthopedic",
    "Surgical / Interdisciplinary": "surgical",
    "Retention / Preventive": "retention"
  };

  const MECH_SHORT = {
    "Fixed Appliances": "Fixed",
    "Clear Aligners": "Aligners",
    "TADs / Skeletal Anchorage": "TADs",
    "Orthopedic / Functional": "Orthopedic",
    "Surgical / Interdisciplinary": "Surgical",
    "Retention / Preventive": "Retention"
  };

  const EV_CODE = {
    "Guideline / Meta-Analysis": "meta",
    "Systematic Review": "sr",
    "Randomized Trial (RCT)": "rct",
    "Clinical Cohort / Comparative": "cohort",
    "Case Protocol": "protocol"
  };

  const STAR_SVG_PATH =
    "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z";

  const MOON_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  const SUN_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;

  // Crisp 16x16 stroke SVG icons (no emoji icons)
  const CATEGORY_ICONS = {
    all: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
    "class-ii": `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13"/><path d="m14 5 3 3-3 3"/><path d="M4 16h9"/></svg>`,
    "class-iii": `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h9"/><path d="M4 16h14"/><path d="m15 13 3 3-3 3"/></svg>`,
    vertical: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="m8 7 4-4 4 4"/><path d="m8 17 4 4 4-4"/></svg>`,
    transverse: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18"/><path d="m7 8-4 4 4 4"/><path d="m17 8 4 4-4 4"/></svg>`,
    impactions: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M12 11.5v8"/><path d="m9 16.5 3 3 3-3"/></svg>`,
    aligners: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15c0-5.5 3.6-9 8-9s8 3.5 8 9"/><path d="M7 15c0-3.2 2.2-5.5 5-5.5s5 2.3 5 5.5"/></svg>`,
    tads: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="2.5"/><path d="M12 8.5V20"/><path d="M9.5 12.5h5"/><path d="M10 16h4"/></svg>`,
    fixed: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h20"/><rect x="5" y="9" width="4" height="6" rx="0.8"/><rect x="15" y="9" width="4" height="6" rx="0.8"/></svg>`,
    interdisciplinary: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/></svg>`,
    retention: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z"/><path d="m9.5 12 2 2 3.5-3.5"/></svg>`
  };

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatPubDate(dateStr) {
    if (!dateStr) return "Recent";
    const parts = String(dateStr).split("-");
    const year = parts[0];
    const mIdx = parts[1] ? parseInt(parts[1], 10) - 1 : -1;
    const day = parts[2] ? parseInt(parts[2], 10) : null;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mName = mIdx >= 0 && months[mIdx] ? months[mIdx] : "";
    if (day && mName && day > 1) return `${day} ${mName} ${year}`;
    if (mName) return `${mName} ${year}`;
    return year;
  }

  function showToast(msg) {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const item = document.createElement("div");
    item.className = "toast-item";
    item.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 6 9 17l-5-5"/>
      </svg>
      <span>${escapeHtml(msg)}</span>
    `;
    container.appendChild(item);
    setTimeout(() => {
      item.style.opacity = "0";
      item.style.transform = "translateY(6px)";
      item.style.transition = "opacity 0.2s ease, transform 0.2s ease";
      setTimeout(() => item.remove(), 220);
    }, 3200);
  }

  /**
   * Merge bundled offline seed articles with user-stored/imported/synced articles
   */
  function rebuildMergedLibrary() {
    const byKey = new Map();
    const merged = [];

    function makeKey(a) {
      if (a.pmid) return `pmid:${a.pmid}`;
      if (a.doi) return `doi:${a.doi.toLowerCase()}`;
      return `title:${(a.title || "").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    }

    // User-added/imported/synced items take priority first
    for (const item of state.userArticles) {
      if (!item || !item.title) continue;
      const k = makeKey(item);
      if (!byKey.has(k)) {
        const normalized = item.clinicalSummary ? item : SYNTH.normalizeClinicalRecord(item, item.sourceOrigin || "Local Library");
        byKey.set(k, normalized);
        merged.push(normalized);
      }
    }

    for (const item of state.seedArticles) {
      if (!item || !item.title) continue;
      const k = makeKey(item);
      if (!byKey.has(k)) {
        byKey.set(k, item);
        merged.push(item);
      }
    }

    state.allArticles = merged;
  }

  function formatAuthorsShort(authorsStr) {
    if (!authorsStr) return "Clinical Orthodontics Authors";
    const parts = String(authorsStr)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length <= 3) return parts.join(", ");
    return `${parts.slice(0, 3).join(", ")} et al.`;
  }

  function applyPrefsToDom() {
    const root = document.documentElement;
    const isDark = state.prefs.theme === "midnight";
    root.setAttribute("data-theme", state.prefs.theme);
    root.setAttribute("data-text-size", state.prefs.textSize);
    root.setAttribute("data-font-style", state.prefs.fontStyle);
    root.setAttribute("data-width", state.prefs.width);
    document.body.setAttribute("data-dim-read", state.prefs.dimRead ? "true" : "false");

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", isDark ? "#0D1322" : "#F1ECE2");
    }

    const darkBtn = document.getElementById("btnToggleDarkMode");
    if (darkBtn) {
      darkBtn.innerHTML = isDark ? SUN_ICON_SVG : MOON_ICON_SVG;
      darkBtn.setAttribute("aria-pressed", isDark ? "true" : "false");
      darkBtn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
      darkBtn.setAttribute("title", isDark ? "Switch to light mode" : "Switch to dark mode");
    }

    document.querySelectorAll("[data-pref-key]").forEach((btn) => {
      const k = btn.getAttribute("data-pref-key");
      const v = btn.getAttribute("data-pref-val");
      btn.classList.toggle("active", String(state.prefs[k]) === String(v));
    });
  }

  function updateNetworkIndicator() {
    const isOnline = typeof navigator !== "undefined" ? navigator.onLine : false;
    const syncBtn = document.getElementById("btnSyncOnline");

    if (syncBtn && !state.syncing) {
      syncBtn.title = isOnline
        ? "Fetch newest clinical orthodontic studies from PubMed and save offline"
        : "Currently offline — all local cases, categories, and imports work without internet";
    }
  }

  function startDeviceClock() {
    const timeEl = document.getElementById("clockTime");
    const dateEl = document.getElementById("clockDate");
    const zoneEl = document.getElementById("clockZone");
    if (!timeEl) return;

    const timeFmt = new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    const dateFmt = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
    const zonePartsFmt = new Intl.DateTimeFormat(undefined, { timeZoneName: "short" });
    const resolvedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";

    let timerId = null;

    function tick() {
      const now = new Date();
      timeEl.textContent = timeFmt.format(now);
      timeEl.setAttribute("datetime", now.toISOString());

      if (dateEl) dateEl.textContent = dateFmt.format(now);
      if (zoneEl) {
        const tzPart = zonePartsFmt.formatToParts(now).find((p) => p.type === "timeZoneName")?.value || "";
        zoneEl.textContent = [resolvedTz, tzPart].filter(Boolean).join(" · ");
      }

      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(tick, 1000 - now.getMilliseconds());
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) tick();
    });

    tick();
  }

  /**
   * Format large worldwide PubMed numbers compactly for narrow rail badges
   */
  function formatCompactCount(n) {
    const num = Number(n) || 0;
    if (num >= 100000) return `${(num / 1000).toFixed(0)}k`;
    if (num >= 10000) return `${(num / 1000).toFixed(1)}k`;
    return num.toLocaleString();
  }

  function getActiveFilterPayload() {
    const customTopic =
      state.scopeMode === "custom-topic" && state.selectedCustomTopicId
        ? state.customTopics.find((t) => t.id === state.selectedCustomTopicId) || null
        : null;
    const useSmart = Boolean(state.smartSearchEnabled && state.searchQuery.trim() && state.smartInterpretation);
    return {
      scopeMode: state.scopeMode,
      categoryId: state.scopeMode === "category" ? state.selectedCategoryId : "all",
      customTopic,
      stage: state.selectedStage,
      mechanics: state.selectedMechanics,
      evidence: state.selectedEvidence,
      searchQuery: state.searchQuery,
      smartMode: state.smartSearchEnabled,
      smartPubMedClause: useSmart ? state.smartInterpretation.pubmedBoolean || "" : "",
      fallbackPubMedClause: useSmart ? state.smartFallbackPubMedClause || "" : ""
    };
  }

  function getActiveLiveQueryKey() {
    const filters = getActiveFilterPayload();
    const pubmedSort = state.sortBy === "pub_date" || state.sortBy === "relevance" ? state.sortBy : "newest";
    return JSON.stringify({
      scopeMode: filters.scopeMode,
      categoryId: filters.categoryId,
      customTopicId: filters.customTopic?.id || "",
      stage: filters.stage,
      mechanics: filters.mechanics,
      evidence: filters.evidence,
      searchQuery: (filters.searchQuery || "").trim().toLowerCase(),
      smartMode: filters.smartMode !== false,
      smartClause: (filters.smartPubMedClause || "").trim(),
      yearWindow: state.yearWindow || "all",
      pubmedSort
    });
  }

  function isLiveFeedActive() {
    return state.liveQueryArticleIds.length > 0 && state.liveQueryKey === getActiveLiveQueryKey();
  }

  function matchesYearWindow(article, yearWindow) {
    if (!yearWindow || yearWindow === "all") return true;
    const pubYear = parseInt(article.pubYear || (article.pubDate || "").slice(0, 4), 10);
    if (yearWindow === "30d" || yearWindow === "90d") {
      const days = yearWindow === "30d" ? 30 : 90;
      const d = new Date(article.pubDate || `${pubYear || 2025}-01-01`);
      return Date.now() - d.getTime() <= days * 24 * 60 * 60 * 1000;
    }
    if (yearWindow === "2026") return pubYear === 2026;
    if (yearWindow === "2025") return pubYear === 2025;
    if (yearWindow === "2024") return pubYear === 2024;
    if (yearWindow === "2020-2023") return pubYear >= 2020 && pubYear <= 2023;
    if (yearWindow === "2010-2019") return pubYear >= 2010 && pubYear <= 2019;
    if (yearWindow === "pre-2010") return pubYear > 0 && pubYear < 2010;
    return true;
  }

  function matchesLocalScopeAndFacets(article, { ignoreTab = false, ignore = null } = {}) {
    if (state.scopeMode === "category" && state.selectedCategoryId !== "all") {
      if (!(article.categories || []).includes(state.selectedCategoryId)) return false;
    } else if (state.scopeMode === "custom-topic" && state.selectedCustomTopicId) {
      const topic = state.customTopics.find((t) => t.id === state.selectedCustomTopicId);
      if (topic && !TAX.matchesCustomTopic(article, topic)) return false;
    }

    if (!ignoreTab) {
      if (state.activeTab === "unread" && state.readIds.has(article.id)) return false;
      if (state.activeTab === "saved" && !state.savedIds.has(article.id)) return false;
      if (state.activeTab === "notes" && !state.notesMap.has(article.id)) return false;
    }

    if (ignore !== "stage" && state.selectedStage !== "all" && !(article.patientStages || []).includes(state.selectedStage)) {
      return false;
    }
    if (ignore !== "mech" && state.selectedMechanics !== "all" && !(article.mechanics || []).includes(state.selectedMechanics)) {
      return false;
    }
    if (ignore !== "ev" && state.selectedEvidence !== "all" && article.evidenceLevel !== state.selectedEvidence) {
      return false;
    }
    if (ignore !== "quartile" && state.selectedQuartile !== "all" && article.quartile !== state.selectedQuartile) {
      return false;
    }
    if (!matchesYearWindow(article, state.yearWindow)) {
      return false;
    }

    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      const noteTxt = state.notesMap.get(article.id)?.text || "";
      if (state.smartSearchEnabled && SMART) {
        if (SMART.scoreArticle(article, q, state.smartInterpretation, noteTxt) <= 0) return false;
      } else {
        const hay = `${article.title} ${article.authors} ${article.affiliation || ""} ${article.journalTitle} ${
          article.journalFullTitle
        } ${article.pmid} ${article.doi} ${article.abstractText} ${(article.keywords || []).join(" ")} ${
          (article.meshTerms || []).join(" ")
        } ${article.clinicalSummary?.caseIndication || ""} ${article.clinicalSummary?.mechanicsProtocol || ""} ${
          article.clinicalSummary?.chairsidePearl || ""
        } ${noteTxt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
    }

    return true;
  }

  /**
   * Scope & Facet Filtering Pipeline (combines live global PubMed order + local protocols)
   */
  function getScopeFilteredArticles() {
    if (isLiveFeedActive()) {
      const byId = new Map(state.allArticles.map((a) => [a.id, a]));
      const liveIds = new Set(state.liveQueryArticleIds);
      const liveList = state.liveQueryArticleIds.map((id) => byId.get(id)).filter(Boolean);

      // Keep local clinic protocols & manual file imports visible alongside live PubMed results
      const localManual = state.allArticles.filter(
        (a) =>
          !liveIds.has(a.id) &&
          (a.sourceOrigin === "Local Case Protocol" ||
            a.sourceOrigin === "RIS Import" ||
            a.sourceOrigin === "PubMed NBIB Import" ||
            a.sourceOrigin === "Offline JSON Pack") &&
          matchesLocalScopeAndFacets(a, { ignoreTab: true, ignore: "quartile" })
      );

      return [...liveList, ...localManual];
    }

    if (state.scopeMode === "category" && state.selectedCategoryId !== "all") {
      return state.allArticles.filter((a) => (a.categories || []).includes(state.selectedCategoryId));
    }
    if (state.scopeMode === "custom-topic" && state.selectedCustomTopicId) {
      const topic = state.customTopics.find((t) => t.id === state.selectedCustomTopicId);
      if (topic) {
        return state.allArticles.filter((a) => TAX.matchesCustomTopic(a, topic));
      }
    }
    return state.allArticles;
  }

  function applySecondaryFacets(articles, { ignoreTab = false, ignore = null } = {}) {
    const liveActive = isLiveFeedActive();
    const liveIds = liveActive ? new Set(state.liveQueryArticleIds) : null;
    let list = articles;

    if (!ignoreTab) {
      if (state.activeTab === "unread") {
        list = list.filter((a) => !state.readIds.has(a.id));
      } else if (state.activeTab === "saved") {
        list = list.filter((a) => state.savedIds.has(a.id));
      } else if (state.activeTab === "notes") {
        list = list.filter((a) => state.notesMap.has(a.id));
      }
    }

    if (ignore !== "stage" && state.selectedStage !== "all") {
      list = list.filter((a) => (liveIds && liveIds.has(a.id)) || (a.patientStages || []).includes(state.selectedStage));
    }

    if (ignore !== "mech" && state.selectedMechanics !== "all") {
      list = list.filter((a) => (liveIds && liveIds.has(a.id)) || (a.mechanics || []).includes(state.selectedMechanics));
    }

    if (ignore !== "ev" && state.selectedEvidence !== "all") {
      list = list.filter((a) => (liveIds && liveIds.has(a.id)) || a.evidenceLevel === state.selectedEvidence);
    }

    if (ignore !== "quartile" && state.selectedQuartile !== "all") {
      list = list.filter((a) => a.quartile === state.selectedQuartile);
    }

    if (!liveActive && state.yearWindow !== "all") {
      list = list.filter((a) => matchesYearWindow(a, state.yearWindow));
    }

    const q = state.searchQuery.trim().toLowerCase();
    if (q && !liveActive) {
      list = list.filter((a) => {
        const noteTxt = state.notesMap.get(a.id)?.text || "";
        if (state.smartSearchEnabled && SMART) {
          return SMART.scoreArticle(a, q, state.smartInterpretation, noteTxt) > 0;
        }
        const hay = `${a.title} ${a.authors} ${a.affiliation || ""} ${a.journalTitle} ${a.journalFullTitle} ${
          a.pmid
        } ${a.doi} ${a.abstractText} ${(a.keywords || []).join(" ")} ${articleKeywordsAndMesh(a)} ${
          a.clinicalSummary?.caseIndication || ""
        } ${a.clinicalSummary?.mechanicsProtocol || ""} ${a.clinicalSummary?.chairsidePearl || ""} ${noteTxt}`.toLowerCase();
        return hay.includes(q);
      });
    }

    return list;
  }

  function articleKeywordsAndMesh(a) {
    return `${(a.keywords || []).join(" ")} ${(a.meshTerms || []).join(" ")}`;
  }

  function sortArticles(list) {
    const copy = [...list];
    if (state.sortBy === "evidence") {
      copy.sort((a, b) => {
        const diff = TAX.getEvidenceRank(a.evidenceLevel) - TAX.getEvidenceRank(b.evidenceLevel);
        return diff !== 0 ? diff : (b.pubDate || "").localeCompare(a.pubDate || "");
      });
    } else if (state.sortBy === "quartile") {
      copy.sort((a, b) => {
        const diff = SJR.getQuartileRankValue(a.quartile) - SJR.getQuartileRankValue(b.quartile);
        if (diff !== 0) return diff;
        return (b.journalMetrics?.sjr || 0) - (a.journalMetrics?.sjr || 0);
      });
    } else if (state.sortBy === "sjr") {
      copy.sort((a, b) => (b.journalMetrics?.sjr || 0) - (a.journalMetrics?.sjr || 0));
    } else if (state.searchQuery.trim() && state.smartSearchEnabled && SMART && !isLiveFeedActive()) {
      const q = state.searchQuery.trim();
      copy.sort((a, b) => {
        const sa = SMART.scoreArticle(a, q, state.smartInterpretation, state.notesMap.get(a.id)?.text || "");
        const sb = SMART.scoreArticle(b, q, state.smartInterpretation, state.notesMap.get(b.id)?.text || "");
        if (sb !== sa) return sb - sa;
        return (b.pubDate || "").localeCompare(a.pubDate || "");
      });
    } else if (isLiveFeedActive() && (state.sortBy === "newest" || state.sortBy === "pub_date" || state.sortBy === "relevance")) {
      const orderMap = new Map(state.liveQueryArticleIds.map((id, idx) => [id, idx]));
      copy.sort((a, b) => {
        const oa = orderMap.has(a.id) ? orderMap.get(a.id) : Number.MAX_SAFE_INTEGER;
        const ob = orderMap.has(b.id) ? orderMap.get(b.id) : Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
        return (b.pubDate || "").localeCompare(a.pubDate || "");
      });
    } else {
      copy.sort((a, b) => (b.pubDate || "").localeCompare(a.pubDate || ""));
    }
    return copy;
  }

  /**
   * Render Left Rail: My Favorite Topics + 10 Clinical Categories
   */
  function renderNavigationRail() {
    // 1. Favorite Topics
    const customContainer = document.getElementById("customTopicsList");
    if (customContainer) {
      if (state.customTopics.length === 0) {
        customContainer.innerHTML = `
          <div style="font-size:0.78rem; color:var(--text-muted); padding:0.35rem 0.2rem;">
            No favorite topics yet. Tap <strong>Add</strong> to star a topic you read often.
          </div>
        `;
      } else {
        customContainer.innerHTML = state.customTopics
          .map((t) => {
            const count = state.allArticles.filter((a) => TAX.matchesCustomTopic(a, t)).length;
            const isActive = state.scopeMode === "custom-topic" && state.selectedCustomTopicId === t.id;
            return `
              <div class="custom-topic-item ${isActive ? "active" : ""}" role="listitem">
                <button
                  type="button"
                  class="custom-topic-select-btn"
                  data-action="select-custom-topic"
                  data-topic-id="${escapeHtml(t.id)}"
                  title="${escapeHtml(t.description || t.name)}"
                >
                  <svg class="topic-star" data-color="${escapeHtml(t.color || "emerald")}" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="${STAR_SVG_PATH}"/>
                  </svg>
                  <span class="custom-topic-name">${escapeHtml(t.name)}</span>
                </button>
                <div class="custom-topic-actions">
                  <span class="rail-count-pill">${count}</span>
                  <button
                    type="button"
                    class="topic-mini-btn"
                    data-action="edit-custom-topic"
                    data-topic-id="${escapeHtml(t.id)}"
                    title="Edit favorite topic"
                    aria-label="Edit ${escapeHtml(t.name)}"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                    </svg>
                  </button>
                  <button
                    type="button"
                    class="topic-mini-btn"
                    data-action="delete-custom-topic"
                    data-topic-id="${escapeHtml(t.id)}"
                    title="Remove from favorites"
                    aria-label="Remove ${escapeHtml(t.name)}"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                      <path d="M18 6 6 18M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
              </div>
            `;
          })
          .join("");
      }
    }

    // 2. Clinical Categories List
    const catContainer = document.getElementById("categoryNavList");
    if (catContainer) {
      const allActive = state.scopeMode === "all";
      const allPubMedCount = state.pubmedCatCounts.all;
      const allDisplayCount =
        typeof allPubMedCount === "number" && allPubMedCount > 0
          ? formatCompactCount(allPubMedCount)
          : state.allArticles.length;
      const allTitle =
        typeof allPubMedCount === "number" && allPubMedCount > 0
          ? `${allPubMedCount.toLocaleString()} orthodontic articles worldwide on PubMed · ${state.allArticles.length} cached offline`
          : `${state.allArticles.length} articles cached offline`;

      const allRow = `
        <button
          type="button"
          class="category-nav-btn ${allActive ? "active" : ""}"
          data-action="select-category"
          data-category-id="all"
          title="${escapeHtml(allTitle)}"
        >
          <span class="cat-btn-left">
            <span class="cat-icon-wrap">${CATEGORY_ICONS.all}</span>
            <span class="cat-btn-label">All Clinical Cases</span>
          </span>
          <span class="rail-count-pill">${escapeHtml(allDisplayCount)}</span>
        </button>
      `;

      const catRows = TAX.CATEGORIES.map((cat) => {
        const localCount = state.allArticles.filter((a) => (a.categories || []).includes(cat.id)).length;
        const pmCount = state.pubmedCatCounts[cat.id];
        const displayCount =
          typeof pmCount === "number" && pmCount > 0 ? formatCompactCount(pmCount) : localCount;
        const catTitle =
          typeof pmCount === "number" && pmCount > 0
            ? `${cat.subtitle} (${pmCount.toLocaleString()} on PubMed · ${localCount} cached offline)`
            : cat.subtitle;
        const isActive = state.scopeMode === "category" && state.selectedCategoryId === cat.id;
        return `
          <button
            type="button"
            class="category-nav-btn ${isActive ? "active" : ""}"
            data-action="select-category"
            data-category-id="${escapeHtml(cat.id)}"
            title="${escapeHtml(catTitle)}"
          >
            <span class="cat-btn-left">
              <span class="cat-icon-wrap">${CATEGORY_ICONS[cat.icon] || CATEGORY_ICONS.all}</span>
              <span class="cat-btn-label">${escapeHtml(cat.shortLabel)}</span>
            </span>
            <span class="rail-count-pill">${escapeHtml(displayCount)}</span>
          </button>
        `;
      }).join("");

      catContainer.innerHTML = allRow + catRows;
    }
  }

  /**
   * Render Active Category / Favorite Topic Scope Banner + Gemini Strip
   */
  function renderActiveScopeBanner() {
    const banner = document.getElementById("activeScopeBanner");
    const mobileLabel = document.getElementById("mobileActiveTopicLabel");
    if (!banner) return;

    let headingText = "All Clinical Orthodontics Cases";
    const isUnfilteredScope =
      state.scopeMode === "all" &&
      state.selectedStage === "all" &&
      state.selectedMechanics === "all" &&
      state.selectedEvidence === "all" &&
      state.yearWindow === "all" &&
      !state.searchQuery.trim();
    const worldCount =
      state.pubmedCatCounts.all ||
      (isUnfilteredScope && isLiveFeedActive() && typeof state.liveTotalCount === "number" ? state.liveTotalCount : null);
    let descText =
      typeof worldCount === "number" && worldCount > 0
        ? `Connected to NCBI PubMed worldwide (${worldCount.toLocaleString()} orthodontic articles indexed globally across all journals and years) with local offline caching.`
        : "Complete offline clinical collection across malocclusion classes, skeletal anchorage, clear aligners, impacted teeth, transverse expansion, and retention.";
    let badgeStarHtml = "";
    let extraActionHtml = `
      <button type="button" class="btn-secondary" id="btnBannerDefineTopic">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14"/>
        </svg>
        <span>Add Favorite Topic</span>
      </button>
    `;

    if (state.scopeMode === "category" && state.selectedCategoryId !== "all") {
      const cat = TAX.getCategoryById(state.selectedCategoryId);
      if (cat) {
        headingText = cat.label;
        descText = cat.subtitle;
      }
    } else if (state.scopeMode === "custom-topic" && state.selectedCustomTopicId) {
      const topic = state.customTopics.find((t) => t.id === state.selectedCustomTopicId);
      if (topic) {
        headingText = topic.name;
        const summaryParts = [];
        if (topic.description) summaryParts.push(topic.description);
        if (topic.stages?.length) summaryParts.push(`Stages: ${topic.stages.join(", ")}`);
        if (topic.mechanics?.length) summaryParts.push(`Mechanics: ${topic.mechanics.join(", ")}`);
        if (topic.includeKeywords?.length) summaryParts.push(`Keywords: ${topic.includeKeywords.join(", ")}`);
        descText = summaryParts.join(" · ") || "Favorite clinical topic.";
        badgeStarHtml = `<svg class="topic-star" data-color="${escapeHtml(topic.color || "emerald")}" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${STAR_SVG_PATH}"/></svg>`;
        extraActionHtml = `
          <button type="button" class="btn-secondary" data-action="edit-custom-topic" data-topic-id="${escapeHtml(topic.id)}">
            <span>Edit Topic</span>
          </button>
          <button type="button" class="btn-secondary" data-action="select-category" data-category-id="all">
            <span>Show All</span>
          </button>
        `;
      }
    }

    if (mobileLabel) {
      mobileLabel.textContent =
        state.scopeMode === "all" ? "Browse Categories & Favorites" : `Topic: ${headingText}`;
    }

    banner.innerHTML = `
      <div class="scope-banner-row">
        <div class="scope-banner-copy">
          <h2 class="scope-banner-title">${badgeStarHtml}<span>${escapeHtml(headingText)}</span></h2>
          <p class="scope-banner-desc">${escapeHtml(descText)}</p>
        </div>
        <div class="scope-banner-actions">
          ${extraActionHtml}
        </div>
      </div>

      <div class="gemini-strip">
        <svg class="gemini-mark" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <defs>
            <linearGradient id="geminiGrad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#4796E3"/>
              <stop offset=".55" stop-color="#9177C7"/>
              <stop offset="1" stop-color="#CA6673"/>
            </linearGradient>
          </defs>
          <path d="M12 24A14.3 14.3 0 0 0 0 12 14.3 14.3 0 0 0 12 0a14.3 14.3 0 0 0 12 12 14.3 14.3 0 0 0-12 12" fill="url(#geminiGrad)"/>
        </svg>
        <p class="gemini-strip-text">
          <strong>Powered by Gemini.</strong> A helpful tool for orthodontists to keep their knowledge up to date on whatever topic they're looking for — easy to reach, right from the clinic.
        </p>
      </div>
    `;

    const defineBtn = document.getElementById("btnBannerDefineTopic");
    if (defineBtn) {
      defineBtn.addEventListener("click", () => openTopicModalFromCurrentState(false));
    }
  }

  function renderFacetChipRow(containerId, facetKey, items, selectedValue, scopeArticles) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const baseList = applySecondaryFacets(scopeArticles, { ignore: facetKey });
    const allChip = `
      <button type="button" class="facet-chip ${selectedValue === "all" ? "active" : ""}" data-action="set-facet" data-facet="${facetKey}" data-value="all">
        <span>All</span>
        <span class="q-count">${baseList.length}</span>
      </button>
    `;

    const itemChips = items
      .map((item) => {
        const count = baseList.filter((a) => item.match(a)).length;
        const isAct = selectedValue === item.value;
        return `
          <button
            type="button"
            class="facet-chip ${item.cls} ${isAct ? "active" : ""}"
            data-action="set-facet"
            data-facet="${facetKey}"
            data-value="${escapeHtml(item.value)}"
          >
            <span class="code-mark ${item.mark}"></span>
            <span>${escapeHtml(item.label)}</span>
            <span class="q-count">${count}</span>
          </button>
        `;
      })
      .join("");

    container.innerHTML = allChip + itemChips;
  }

  /**
   * Render Telemetry, Tab Counts, Color-Coded Facet Chips, Quartile Counts, and "Save as Favorite"
   */
  function renderCountsAndControls() {
    const scopeArticles = getScopeFilteredArticles();

    // Tab counts within current category/favorite-topic scope
    const facetAll = applySecondaryFacets(scopeArticles, { ignoreTab: true });
    const unreadCount = facetAll.filter((a) => !state.readIds.has(a.id)).length;
    const savedCount = facetAll.filter((a) => state.savedIds.has(a.id)).length;
    const notesCount = facetAll.filter((a) => state.notesMap.has(a.id)).length;

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    setTxt("tabCountAll", facetAll.length);
    setTxt("tabCountUnread", unreadCount);
    setTxt("tabCountSaved", savedCount);
    setTxt("tabCountNotes", notesCount);

    document.querySelectorAll(".view-tab").forEach((btn) => {
      const isAct = btn.getAttribute("data-tab") === state.activeTab;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", isAct ? "true" : "false");
    });

    const savedBar = document.getElementById("savedExportBar");
    if (savedBar) {
      savedBar.style.display = state.activeTab === "saved" ? "flex" : "none";
    }

    // Color-coded Stage, Mechanics, and Evidence facet chips
    renderFacetChipRow(
      "facetChips_stage",
      "stage",
      TAX.PATIENT_STAGES.map((s) => ({
        value: s.id,
        label: STAGE_SHORT[s.id] || s.shortLabel,
        cls: `c-stage-${STAGE_CODE[s.id]}`,
        mark: "mark-dot",
        match: (a) => (a.patientStages || []).includes(s.id)
      })),
      state.selectedStage,
      scopeArticles
    );

    renderFacetChipRow(
      "facetChips_mech",
      "mech",
      TAX.MECHANICS_TYPES.map((m) => ({
        value: m.id,
        label: MECH_SHORT[m.id] || m.id,
        cls: `c-mech-${MECH_CODE[m.id]}`,
        mark: "mark-square",
        match: (a) => (a.mechanics || []).includes(m.id)
      })),
      state.selectedMechanics,
      scopeArticles
    );

    renderFacetChipRow(
      "facetChips_ev",
      "ev",
      TAX.EVIDENCE_LEVELS.map((ev) => ({
        value: ev.id,
        label: ev.shortLabel,
        cls: `c-ev-${EV_CODE[ev.id]}`,
        mark: "mark-bar",
        match: (a) => a.evidenceLevel === ev.id
      })),
      state.selectedEvidence,
      scopeArticles
    );

    // Quartile counts (ignoring active quartile filter so user sees distribution)
    const preQuartile = applySecondaryFacets(scopeArticles, { ignore: "quartile" });
    const qCounts = { all: preQuartile.length, Q1: 0, Q2: 0, Q3: 0, Q4: 0, Unranked: 0 };
    for (const a of preQuartile) {
      if (qCounts[a.quartile] !== undefined) qCounts[a.quartile]++;
      else qCounts.Unranked++;
    }
    Object.keys(qCounts).forEach((k) => setTxt(`qCount_${k}`, qCounts[k]));

    document.querySelectorAll(".q-filter-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-q") === state.selectedQuartile);
    });

    const yearSel = document.getElementById("selectYearWindow");
    if (yearSel) yearSel.value = state.yearWindow;
    const sortSel = document.getElementById("selectSortBy");
    if (sortSel) sortSel.value = state.sortBy;

    // Show "Save as Favorite" shortcut whenever visitor combined facets or search outside an existing favorite topic
    const hasCustomCombination =
      state.scopeMode !== "custom-topic" &&
      (state.selectedStage !== "all" ||
        state.selectedMechanics !== "all" ||
        state.searchQuery.trim().length > 1 ||
        (state.scopeMode === "category" && state.selectedCategoryId !== "all"));

    const saveFilterBtn = document.getElementById("btnSaveCurrentFilterAsTopic");
    if (saveFilterBtn) {
      saveFilterBtn.style.display = hasCustomCombination ? "inline-flex" : "none";
    }

    // Masthead Telemetry
    const isPureGlobal =
      state.scopeMode === "all" &&
      state.selectedStage === "all" &&
      state.selectedMechanics === "all" &&
      state.selectedEvidence === "all" &&
      state.yearWindow === "all" &&
      !state.searchQuery.trim();
    const globalTotal =
      state.pubmedCatCounts.all ||
      (isPureGlobal && isLiveFeedActive() && typeof state.liveTotalCount === "number" ? state.liveTotalCount : null);
    const telSummary = document.getElementById("telemetryLibrarySummary");
    if (telSummary) {
      if (typeof globalTotal === "number" && globalTotal > 0) {
        telSummary.textContent = `${globalTotal.toLocaleString()} orthodontic articles on PubMed worldwide · ${state.allArticles.length} cached offline · ${state.customTopics.length} favorite topics`;
      } else {
        const q1q2Total = state.allArticles.filter((a) => a.quartile === "Q1" || a.quartile === "Q2").length;
        telSummary.textContent = `${state.allArticles.length} clinical cases offline (${q1q2Total} in Q1/Q2 journals · ${state.customTopics.length} favorite topics)`;
      }
    }

    const lastSync = STORE.getLastSyncInfo();
    const telSync = document.getElementById("telemetrySyncStatus");
    if (telSync) {
      const isOnline = typeof navigator !== "undefined" ? navigator.onLine : false;
      if (state.liveLoading) {
        telSync.textContent = "Querying NCBI PubMed worldwide…";
      } else if (isOnline && lastSync && lastSync.timestamp) {
        const d = new Date(lastSync.timestamp);
        telSync.textContent = `PubMed Live connected · ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
      } else if (lastSync && lastSync.timestamp) {
        const d = new Date(lastSync.timestamp);
        telSync.textContent = `Offline cache · last synced ${d.toLocaleDateString()}`;
      } else {
        telSync.textContent = isOnline
          ? "Connecting to NCBI PubMed worldwide…"
          : "Offline seed library ready · zero network required";
      }
    }

    updateNetworkIndicator();
  }

  /**
   * Build Takeaway-First 4-Part Clinical Brief HTML (or clean citation-only note when no English abstract)
   */
  function buildClinicalSummaryHtml(article) {
    if (!state.prefs.showClinicalCards) return "";

    if (article.hasAbstract === false && article.sourceOrigin === "NCBI PubMed Live") {
      const tags = [...(article.meshTerms || []), ...(article.keywords || [])].slice(0, 6);
      return `
        <div class="clinical-brief brief-citation-only">
          <p>Indexed on NCBI PubMed without an English abstract — open <strong>Source</strong> to view the full publication.</p>
          ${
            tags.length > 0
              ? `<p class="brief-citation-terms"><strong>Indexed MeSH / Keywords:</strong> ${escapeHtml(tags.join(" · "))}</p>`
              : ""
          }
        </div>
      `;
    }

    const cs = article.clinicalSummary || SYNTH.synthesizeClinicalSummary(article);

    return `
      <div class="clinical-brief">
        <div class="brief-pearl">
          <div class="brief-pearl-head">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 18h6"/>
              <path d="M10 22h4"/>
              <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/>
            </svg>
            <h3 class="brief-pearl-title">Clinical takeaway</h3>
          </div>
          <p class="brief-pearl-body">${escapeHtml(cs.chairsidePearl)}</p>
        </div>

        <div class="brief-grid">
          <div class="brief-cell">
            <h4 class="brief-cell-label">Indication</h4>
            <p class="brief-cell-body">${escapeHtml(cs.caseIndication)}</p>
          </div>
          <div class="brief-cell">
            <h4 class="brief-cell-label">Protocol</h4>
            <p class="brief-cell-body">${escapeHtml(cs.mechanicsProtocol)}</p>
          </div>
          <div class="brief-cell">
            <h4 class="brief-cell-label">Outcome</h4>
            <p class="brief-cell-body">${escapeHtml(cs.treatmentOutcome)}</p>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Build Personal Chairside Clinician Note Drawer HTML
   */
  function buildChairsideNoteHtml(article) {
    const existing = state.notesMap.get(article.id);
    const isEditing = state.openNoteEditorIds.has(article.id);

    if (!existing && !isEditing) return "";

    if (isEditing) {
      return `
        <div class="chairside-note-box">
          <div class="chairside-note-header">
            <span class="chairside-note-label">My Chairside Clinical Note (stored offline)</span>
          </div>
          <div class="chairside-note-editor">
            <textarea
              class="textarea-input"
              id="noteTextarea_${escapeHtml(article.id)}"
              rows="2"
              placeholder="Record wire size, TAD insertion site, force (g), retention protocol, or patient-specific reminder…"
            >${escapeHtml(existing?.text || "")}</textarea>
            <div class="note-editor-actions">
              <button type="button" class="card-action-btn" data-action="cancel-note" data-id="${escapeHtml(article.id)}">Cancel</button>
              ${
                existing
                  ? `<button type="button" class="card-action-btn" data-action="clear-note" data-id="${escapeHtml(article.id)}">Delete Note</button>`
                  : ""
              }
              <button type="button" class="btn-primary-action" style="height:30px; font-size:0.78rem;" data-action="save-note" data-id="${escapeHtml(article.id)}">Save Note</button>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="chairside-note-box">
        <div class="chairside-note-header">
          <span class="chairside-note-label">My Chairside Clinical Note</span>
          <button type="button" class="link-action" data-action="toggle-note-editor" data-id="${escapeHtml(article.id)}">Edit</button>
        </div>
        <div class="chairside-note-display">${escapeHtml(existing.text)}</div>
      </div>
    `;
  }

  /**
   * Render Main Clinical Evidence Feed
   */
  function renderFeedList() {
    const container = document.getElementById("feedListContainer");
    if (!container) return;

    const filtered = sortArticles(applySecondaryFacets(getScopeFilteredArticles()));

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state-box">
          <h3 class="empty-state-title">No matching clinical cases in this view</h3>
          <p class="empty-state-desc">
            ${
              state.activeTab === "saved"
                ? "Your offline Saved list is empty. Click 'Save Case' on any protocol or clinical study to bookmark it."
                : state.activeTab === "notes"
                ? "You have not added any personal chairside notes yet. Click 'Chairside Note' on any card to record force levels or clinical reminders."
                : "Try broadening your patient growth stage, mechanics, or quartile filters, or switch to All Clinical Cases."
            }
          </p>
          <button type="button" class="btn-secondary" id="btnResetActiveFilters">Reset Filters</button>
        </div>
      `;
      const resetBtn = document.getElementById("btnResetActiveFilters");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          state.activeTab = "all";
          state.selectedStage = "all";
          state.selectedMechanics = "all";
          state.selectedEvidence = "all";
          state.selectedQuartile = "all";
          state.yearWindow = "all";
          state.searchQuery = "";
          const inp = document.getElementById("searchInput");
          if (inp) inp.value = "";
          document.getElementById("btnClearSearch")?.classList.remove("visible");
          applyLocalSmartInterpretation();
          renderAll();
          fetchLivePubMedView({ resetPage: true, silent: true });
        });
      }
      return;
    }

    container.innerHTML = filtered
      .map((art) => {
        const isRead = state.readIds.has(art.id);
        const isSaved = state.savedIds.has(art.id);
        const hasNote = state.notesMap.has(art.id);
        const absOpen = state.openAbstractIds.has(art.id);
        const q = art.quartile || "Unranked";
        const sjrVal = art.journalMetrics?.sjr;
        const evInfo = TAX.EVIDENCE_LEVELS.find((e) => e.id === art.evidenceLevel);
        const evShort = evInfo ? evInfo.shortLabel : art.evidenceLevel || "Clinical Study";
        const evCode = EV_CODE[art.evidenceLevel] || "cohort";

        const firstStage = (art.patientStages || [])[0];
        const stageChipHtml = firstStage
          ? `<span class="code-chip c-stage-${STAGE_CODE[firstStage] || "adolescent"}" title="${escapeHtml(firstStage)}">
              <span class="code-mark mark-dot"></span>
              <span>${escapeHtml(STAGE_SHORT[firstStage] || firstStage)}</span>
            </span>`
          : "";

        const firstMech = (art.mechanics || [])[0];
        const mechChipHtml = firstMech
          ? `<span class="code-chip c-mech-${MECH_CODE[firstMech] || "fixed"}" title="${escapeHtml(firstMech)}">
              <span class="code-mark mark-square"></span>
              <span>${escapeHtml(MECH_SHORT[firstMech] || firstMech)}</span>
            </span>`
          : "";

        const oaChipHtml = art.isOpenAccess
          ? `<span class="oa-chip" title="Free Open Access full text via PubMed Central">Open Access</span>`
          : "";

        const langChipHtml = art.languageLabel
          ? `<span class="lang-chip" title="Published in ${escapeHtml(art.languageLabel)}">${escapeHtml(art.languageLabel)}</span>`
          : "";

        const catChips = (art.categories || [])
          .map((cid) => {
            const cat = TAX.getCategoryById(cid);
            if (!cat) return "";
            return `<button type="button" class="card-cat-tag" data-action="select-category" data-category-id="${escapeHtml(
              cat.id
            )}">${escapeHtml(cat.shortLabel)}</button>`;
          })
          .join("");

        const hasExternalLink = art.primaryUrl && !art.primaryUrl.startsWith("#");

        return `
          <article class="paper-card case-card ${isRead ? "is-read" : ""}" data-id="${escapeHtml(art.id)}">
            <div class="case-card-top">
              <div class="case-chips">
                <button
                  type="button"
                  class="quartile-badge q-${escapeHtml(q)}"
                  data-action="inspect-quartile"
                  data-id="${escapeHtml(art.id)}"
                  title="Inspect SCImago Journal Rank (SJR) &amp; H-Index"
                >
                  <span>${escapeHtml(q === "Unranked" ? "Other" : q)}</span>
                  ${sjrVal ? `<span class="quartile-sjr-sub">SJR ${sjrVal.toFixed(2)}</span>` : ""}
                </button>
                <span class="code-chip c-ev-${evCode}" title="${escapeHtml(art.evidenceLevel)}">
                  <span class="code-mark mark-bar"></span>
                  <span>${escapeHtml(evShort)}</span>
                </span>
                ${stageChipHtml}
                ${mechChipHtml}
                ${oaChipHtml}
                ${langChipHtml}
              </div>

              <div class="case-quick">
                <button
                  type="button"
                  class="quick-icon-btn"
                  data-action="toggle-save"
                  data-id="${escapeHtml(art.id)}"
                  aria-pressed="${isSaved ? "true" : "false"}"
                  aria-label="${isSaved ? "Remove from saved" : "Save case"}"
                  title="${isSaved ? "Remove from saved" : "Save case"}"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="${isSaved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
                  </svg>
                </button>

                <button
                  type="button"
                  class="quick-icon-btn"
                  data-action="toggle-read"
                  data-id="${escapeHtml(art.id)}"
                  aria-pressed="${isRead ? "true" : "false"}"
                  aria-label="${isRead ? "Mark as unread" : "Mark as read"}"
                  title="${isRead ? "Mark as unread" : "Mark as read"}"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M20 6 9 17l-5-5"/>
                  </svg>
                </button>
              </div>
            </div>

            <h2 class="card-title">
              ${
                hasExternalLink
                  ? `<a href="${escapeHtml(art.primaryUrl)}" target="_blank" rel="noopener noreferrer" data-action="mark-read-on-open" data-id="${escapeHtml(
                      art.id
                    )}">${escapeHtml(art.title)}</a>`
                  : `<span>${escapeHtml(art.title)}</span>`
              }
            </h2>

            <p class="case-byline">
              <span
                class="card-journal-name"
                data-action="inspect-quartile"
                data-id="${escapeHtml(art.id)}"
                title="${escapeHtml(art.journalFullTitle)} — Click for SCImago metrics"
              >${escapeHtml(art.journalTitle)}</span>
              <span>·</span>
              <time class="card-pub-date">${escapeHtml(formatPubDate(art.pubDate))}</time>
              ${
                art.pmid
                  ? `<span>·</span><span class="card-pmid-ref">PMID ${escapeHtml(art.pmid)}</span>`
                  : ""
              }
              <span>·</span>
              <span>${escapeHtml(formatAuthorsShort(art.authors))}</span>
            </p>

            ${buildClinicalSummaryHtml(art)}
            ${buildChairsideNoteHtml(art)}

            <div class="abstract-drawer ${absOpen ? "open" : ""}" id="absDrawer_${escapeHtml(art.id)}">
              <p class="abstract-drawer-heading">
                Published Abstract ${art.pmid ? `· PMID ${escapeHtml(art.pmid)}` : ""} ${
          art.doi ? `· DOI ${escapeHtml(art.doi)}` : ""
        }
              </p>
              <div>${escapeHtml(art.abstractText || "Full abstract text not attached to this local entry.")}</div>
            </div>

            <div class="case-card-foot">
              <div class="case-cats">${catChips}</div>

              <div class="case-actions">
                <button
                  type="button"
                  class="ghost-action-btn ${hasNote ? "has-note" : ""}"
                  data-action="toggle-note-editor"
                  data-id="${escapeHtml(art.id)}"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                  </svg>
                  <span>${hasNote ? "Edit note" : "Note"}</span>
                </button>

                <button
                  type="button"
                  class="ghost-action-btn"
                  data-action="toggle-abstract"
                  data-id="${escapeHtml(art.id)}"
                >
                  <span>${absOpen ? "Hide abstract" : "Abstract"}</span>
                </button>

                <button
                  type="button"
                  class="ghost-action-btn"
                  data-action="copy-citation"
                  data-id="${escapeHtml(art.id)}"
                >
                  <span>Cite</span>
                </button>

                ${
                  hasExternalLink
                    ? `<a href="${escapeHtml(art.primaryUrl)}" target="_blank" rel="noopener noreferrer" class="ghost-action-btn" data-action="mark-read-on-open" data-id="${escapeHtml(
                        art.id
                      )}" title="Open source on PubMed or Publisher when online">
                        <span>Source</span>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M7 17 17 7"/><path d="M7 7h10v10"/>
                        </svg>
                      </a>`
                    : ""
                }
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderLiveStatusAndPagination() {
    const strip = document.getElementById("livePubmedStatusStrip");
    const pagBox = document.getElementById("pubmedPaginationBox");
    const isOnline = typeof navigator !== "undefined" ? navigator.onLine : false;
    const liveActive = isLiveFeedActive();

    if (strip) {
      if (state.liveLoading) {
        strip.style.display = "flex";
        strip.innerHTML = `
          <div class="live-pubmed-strip-left">
            <svg class="live-pubmed-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>
            </svg>
            <span>Querying NCBI PubMed worldwide for matching orthodontic literature…</span>
          </div>
          <span>${state.allArticles.length} cached offline</span>
        `;
      } else if (state.liveError && isOnline) {
        strip.style.display = "flex";
        strip.innerHTML = `
          <div class="live-pubmed-strip-left">
            <span>PubMed request paused (${escapeHtml(state.liveError)}) — showing ${state.allArticles.length} locally cached articles.</span>
          </div>
          <button type="button" class="link-action" id="btnRetryPubmedLive">Retry PubMed</button>
        `;
        document.getElementById("btnRetryPubmedLive")?.addEventListener("click", () => {
          fetchLivePubMedView({ resetPage: true, bypassCache: true });
        });
      } else if (liveActive && typeof state.liveTotalCount === "number") {
        strip.style.display = "flex";
        const loadedCount = state.liveQueryArticleIds.length;
        strip.innerHTML = `
          <div class="live-pubmed-strip-left">
            <span class="live-pubmed-dot" aria-hidden="true"></span>
            <span><strong>NCBI PubMed Live:</strong> showing ${loadedCount.toLocaleString()} of <strong>${state.liveTotalCount.toLocaleString()}</strong> orthodontic articles worldwide</span>
          </div>
          <span>Automatically cached offline</span>
        `;
      } else if (!isOnline) {
        strip.style.display = "flex";
        strip.innerHTML = `
          <div class="live-pubmed-strip-left">
            <span>Offline mode — browsing ${state.allArticles.length} locally stored orthodontic articles.</span>
          </div>
          <span>Reconnect to sync worldwide PubMed</span>
        `;
      } else {
        strip.style.display = "none";
      }
    }

    if (pagBox) {
      if (liveActive && typeof state.liveTotalCount === "number" && state.activeTab === "all") {
        pagBox.style.display = "flex";
        const loadedCount = state.liveQueryArticleIds.length;
        let actionHtml = "";
        let hintText = "Every loaded page is saved automatically on this device for offline reading.";

        if (state.liveHasMore) {
          actionHtml = `
            <button type="button" class="btn-primary-action" data-action="load-more-pubmed" ${
              state.liveLoadingMore ? "disabled" : ""
            }>
              ${state.liveLoadingMore ? "Loading from PubMed…" : "Load Next 40 Articles from PubMed"}
            </button>
          `;
        } else if (state.liveHitOffsetCap) {
          hintText = "NCBI PubMed limits single-query scrolling to 10,000 results. Pick a narrower Years window above to explore older eras in full.";
        }

        pagBox.innerHTML = `
          <div class="pubmed-pagination-info">
            <span class="pubmed-pagination-count">Loaded ${loadedCount.toLocaleString()} of ${state.liveTotalCount.toLocaleString()} matching PubMed orthodontic articles worldwide</span>
            <span class="pubmed-pagination-hint">${escapeHtml(hintText)}</span>
          </div>
          ${actionHtml}
        `;
      } else {
        pagBox.style.display = "none";
      }
    }
  }

  function renderAll() {
    applyPrefsToDom();
    updateAiSearchIndicators();
    renderNavigationRail();
    renderActiveScopeBanner();
    renderSmartSearchBanner();
    renderCountsAndControls();
    renderFeedList();
    renderLiveStatusAndPagination();
  }

  /**
   * Smart AI & Clinical Semantic Search UI + Pipeline
   */
  function updateAiSearchIndicators() {
    const hasUserKey = Boolean(SMART?.getUserApiKey());
    const aiReady = Boolean(state.serverGeminiConfigured || hasUserKey);

    const dot = document.getElementById("aiStatusDot");
    const cfgLabel = document.getElementById("aiConfigBtnLabel");
    if (dot) dot.classList.toggle("ready", aiReady);
    if (cfgLabel) cfgLabel.textContent = aiReady ? "Gemini AI" : "AI Key";

    const smartBtn = document.getElementById("btnToggleSmartMode");
    const smartLbl = document.getElementById("smartModeLabel");
    if (smartBtn) {
      smartBtn.classList.toggle("active", state.smartSearchEnabled);
      smartBtn.setAttribute("aria-pressed", state.smartSearchEnabled ? "true" : "false");
    }
    if (smartLbl) smartLbl.textContent = state.smartSearchEnabled ? "Smart AI" : "Exact";

    const modalStatus = document.getElementById("aiModalStatusBox");
    if (modalStatus) {
      if (state.serverGeminiConfigured) {
        modalStatus.innerHTML =
          "<strong>Gemini AI Search is active on server</strong> — live natural-language interpretation uses Gemini (`gemini-3.5-flash-lite` / `gemini-4-hydrogen`) automatically alongside our offline Clinical Ontology.";
      } else if (hasUserKey) {
        modalStatus.innerHTML =
          "<strong>Personal Gemini AI Key saved on this device</strong> — natural-language queries use your Google Gemini key directly, alongside the instant Clinical Ontology.";
      } else {
        modalStatus.innerHTML =
          "<strong>Offline Clinical Ontology active</strong> — 35+ orthodontic concept clusters and fuzzy semantic ranking are ready without an API key. Optionally add your free Google AI Studio key below for open-ended Gemini AI query understanding.";
      }
    }
  }

  function applyLocalSmartInterpretation() {
    const q = state.searchQuery.trim();
    if (!q || !state.smartSearchEnabled || !SMART) {
      state.smartInterpretation = null;
      state.smartFallbackPubMedClause = "";
      state.smartSource = "ontology";
      state.smartModel = "";
      return;
    }
    const localRes = SMART.interpretLocally(q);
    state.smartInterpretation = localRes?.interpretation || null;
    state.smartFallbackPubMedClause = localRes?.interpretation?.fallbackPubMedClause || "";
    state.smartSource = localRes?.source || "ontology";
    state.smartModel = localRes?.model || "OrthoClinical Clinical Ontology";
  }

  function renderSmartSearchBanner() {
    const banner = document.getElementById("smartSearchBanner");
    if (!banner) return;

    const q = state.searchQuery.trim();
    if (!q) {
      banner.hidden = true;
      banner.innerHTML = "";
      return;
    }

    banner.hidden = false;

    if (!state.smartSearchEnabled) {
      banner.innerHTML = `
        <div class="smart-banner-head">
          <span class="smart-source-badge is-exact">Exact Keyword Match</span>
          <button type="button" class="link-action" id="btnSwitchToSmartFromBanner">Switch to Smart AI Search</button>
        </div>
        <p class="smart-banner-focus">Matching exact text for <strong>${escapeHtml(q)}</strong> across titles, abstracts, and PMIDs.</p>
      `;
      document.getElementById("btnSwitchToSmartFromBanner")?.addEventListener("click", () => {
        state.smartSearchEnabled = true;
        updateAiSearchIndicators();
        triggerSearchPipeline({ immediate: true });
      });
      return;
    }

    const interp = state.smartInterpretation;
    if (!interp) {
      banner.hidden = true;
      return;
    }

    const sourceLabel =
      state.smartSource === "gemini"
        ? `Gemini Clinical AI${state.smartModel ? ` · ${state.smartModel}` : ""}`
        : state.smartSource === "direct-id"
        ? "Direct Citation Lookup"
        : "Smart Clinical Ontology";

    const kwHtml = (interp.expandedKeywords || [])
      .map((kw) => `<span class="smart-kw-tag">${escapeHtml(kw)}</span>`)
      .join("");

    // Filter action chips only for suggestions not already active
    const filterChips = [];
    if (
      interp.suggestedCategory &&
      interp.suggestedCategory !== "all" &&
      !(state.scopeMode === "category" && state.selectedCategoryId === interp.suggestedCategory)
    ) {
      const cat = TAX.getCategoryById(interp.suggestedCategory);
      if (cat) {
        filterChips.push(
          `<button type="button" class="smart-action-pill" data-action="apply-smart-filter" data-filter-type="category" data-filter-value="${escapeHtml(
            cat.id
          )}">+ Filter: ${escapeHtml(cat.shortLabel)}</button>`
        );
      }
    }
    if (interp.suggestedStage && interp.suggestedStage !== "all" && state.selectedStage !== interp.suggestedStage) {
      filterChips.push(
        `<button type="button" class="smart-action-pill" data-action="apply-smart-filter" data-filter-type="stage" data-filter-value="${escapeHtml(
          interp.suggestedStage
        )}">+ Stage: ${escapeHtml(STAGE_SHORT[interp.suggestedStage] || interp.suggestedStage)}</button>`
      );
    }
    if (
      interp.suggestedMechanics &&
      interp.suggestedMechanics !== "all" &&
      state.selectedMechanics !== interp.suggestedMechanics
    ) {
      filterChips.push(
        `<button type="button" class="smart-action-pill" data-action="apply-smart-filter" data-filter-type="mech" data-filter-value="${escapeHtml(
          interp.suggestedMechanics
        )}">+ Mechanics: ${escapeHtml(MECH_SHORT[interp.suggestedMechanics] || interp.suggestedMechanics)}</button>`
      );
    }
    if (
      interp.suggestedEvidence &&
      interp.suggestedEvidence !== "all" &&
      state.selectedEvidence !== interp.suggestedEvidence
    ) {
      filterChips.push(
        `<button type="button" class="smart-action-pill" data-action="apply-smart-filter" data-filter-type="ev" data-filter-value="${escapeHtml(
          interp.suggestedEvidence
        )}">+ Evidence: ${escapeHtml(interp.suggestedEvidence)}</button>`
      );
    }

    const relatedHtml = (interp.relatedQueries || [])
      .map(
        (rq) =>
          `<button type="button" class="smart-related-pill" data-action="run-smart-query" data-query="${escapeHtml(
            rq
          )}">${escapeHtml(rq)}</button>`
      )
      .join("");

    banner.innerHTML = `
      <div class="smart-banner-head">
        <span class="smart-source-badge">
          <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 24A14.3 14.3 0 0 0 0 12 14.3 14.3 0 0 0 12 0a14.3 14.3 0 0 0 12 12 14.3 14.3 0 0 0-12 12" fill="currentColor"/>
          </svg>
          <span>${escapeHtml(sourceLabel)}</span>
        </span>
        <span class="smart-row-label">
          ${
            state.smartAiLoading
              ? "Refining with Gemini AI…"
              : typeof state.liveTotalCount === "number" && isLiveFeedActive()
              ? `${state.liveTotalCount.toLocaleString()} worldwide PubMed matches`
              : "Instant offline semantic match"
          }
        </span>
      </div>
      <p class="smart-banner-intent">${escapeHtml(interp.clinicalIntent || "")}</p>
      ${interp.chairsideFocus ? `<p class="smart-banner-focus">${escapeHtml(interp.chairsideFocus)}</p>` : ""}
      ${
        kwHtml
          ? `<div class="smart-banner-row"><span class="smart-row-label">Academic terms:</span>${kwHtml}</div>`
          : ""
      }
      ${
        filterChips.length > 0
          ? `<div class="smart-banner-row"><span class="smart-row-label">Suggested filters:</span>${filterChips.join("")}</div>`
          : ""
      }
      ${
        relatedHtml
          ? `<div class="smart-banner-row"><span class="smart-row-label">Related queries:</span>${relatedHtml}</div>`
          : ""
      }
    `;
  }

  function closeSearchSuggestions() {
    state.suggestOpen = false;
    state.suggestIndex = -1;
    const dd = document.getElementById("searchSuggestDropdown");
    const inp = document.getElementById("searchInput");
    if (dd) {
      dd.hidden = true;
      dd.innerHTML = "";
    }
    if (inp) inp.setAttribute("aria-expanded", "false");
  }

  function renderSearchSuggestions() {
    const dd = document.getElementById("searchSuggestDropdown");
    const inp = document.getElementById("searchInput");
    if (!dd || !SMART) return;

    const topicPool = state.customTopics || [];
    const items = SMART.getAutocompleteSuggestions(state.searchQuery, {
      articles: state.allArticles,
      categories: TAX.CATEGORIES,
      customTopics: topicPool
    });

    state.suggestItems = items;
    state.suggestIndex = -1;

    if (!items || items.length === 0) {
      closeSearchSuggestions();
      return;
    }

    let html = "";
    let lastGroup = "";
    items.forEach((item, idx) => {
      if (item.group && item.group !== lastGroup) {
        lastGroup = item.group;
        html += `<div class="suggest-group-title">${escapeHtml(item.group)}</div>`;
      }
      html += `
        <button type="button" class="suggest-item" role="option" data-suggest-idx="${idx}" aria-selected="false">
          <span class="suggest-item-label">${escapeHtml(item.label)}</span>
          <span class="suggest-item-meta">${escapeHtml(item.meta || "")}</span>
        </button>
      `;
    });

    dd.innerHTML = html;
    dd.hidden = false;
    state.suggestOpen = true;
    if (inp) inp.setAttribute("aria-expanded", "true");
  }

  function executeSuggestionItem(item) {
    if (!item) return;
    closeSearchSuggestions();
    if (item.type === "category" && item.categoryId) {
      state.scopeMode = "category";
      state.selectedCategoryId = item.categoryId;
      state.selectedCustomTopicId = null;
      state.searchQuery = "";
      const inp = document.getElementById("searchInput");
      if (inp) inp.value = "";
      document.getElementById("btnClearSearch")?.classList.remove("visible");
      applyLocalSmartInterpretation();
      renderAll();
      fetchLivePubMedView({ resetPage: true, silent: true });
      return;
    }
    if (item.type === "favorite" && item.topicId) {
      state.scopeMode = "custom-topic";
      state.selectedCustomTopicId = item.topicId;
      state.searchQuery = "";
      const inp = document.getElementById("searchInput");
      if (inp) inp.value = "";
      document.getElementById("btnClearSearch")?.classList.remove("visible");
      applyLocalSmartInterpretation();
      renderAll();
      fetchLivePubMedView({ resetPage: true, silent: true });
      return;
    }
    if (item.value) {
      const inp = document.getElementById("searchInput");
      if (inp) inp.value = item.value;
      state.searchQuery = item.value;
      document.getElementById("btnClearSearch")?.classList.toggle("visible", item.value.length > 0);
      triggerSearchPipeline({ immediate: true });
    }
  }

  let searchDebounceTimer = null;
  let geminiAbortController = null;

  function triggerSearchPipeline({ immediate = false } = {}) {
    if (searchDebounceTimer) {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
    }
    if (geminiAbortController) {
      geminiAbortController.abort();
      geminiAbortController = null;
    }

    applyLocalSmartInterpretation();
    renderSmartSearchBanner();
    renderCountsAndControls();
    renderFeedList();
    renderLiveStatusAndPagination();

    const q = state.searchQuery.trim();
    const runAsyncLookup = async () => {
      if (q && SMART) {
        SMART.saveRecentSearch(q);
      }

      fetchLivePubMedView({ resetPage: true, silent: true });

      const hasAi = state.serverGeminiConfigured || Boolean(SMART?.getUserApiKey());
      if (q && state.smartSearchEnabled && SMART && !SMART.isDirectIdentifierQuery(q) && hasAi) {
        const localClause = state.smartInterpretation?.pubmedBoolean || "";
        const controller = new AbortController();
        geminiAbortController = controller;
        state.smartAiLoading = true;
        renderSmartSearchBanner();

        try {
          const aiRes = await SMART.interpretWithGemini(
            q,
            {
              activeCategory: state.scopeMode === "category" ? state.selectedCategoryId : "all",
              activeStage: state.selectedStage,
              activeMechanics: state.selectedMechanics
            },
            { signal: controller.signal, serverConfigured: state.serverGeminiConfigured }
          );

          if (controller.signal.aborted || state.searchQuery.trim() !== q) return;
          if (aiRes && aiRes.interpretation) {
            state.smartInterpretation = aiRes.interpretation;
            state.smartSource = "gemini";
            state.smartModel = aiRes.model || "gemini-3.5-flash-lite";
            state.smartAiLoading = false;
            renderSmartSearchBanner();
            renderCountsAndControls();
            renderFeedList();

            if (aiRes.interpretation.pubmedBoolean && aiRes.interpretation.pubmedBoolean !== localClause) {
              fetchLivePubMedView({ resetPage: true, silent: true });
            }
          }
        } catch (err) {
          if (err && err.name === "AbortError") return;
        } finally {
          if (geminiAbortController === controller) {
            state.smartAiLoading = false;
            renderSmartSearchBanner();
          }
        }
      }
    };

    if (immediate || !q) {
      runAsyncLookup();
    } else {
      searchDebounceTimer = setTimeout(runAsyncLookup, 480);
    }
  }

  /**
   * SCImago Quartile Popover Inspector (100% Offline-first)
   */
  async function openQuartilePopover(articleId, anchorEl) {
    const art = state.allArticles.find((a) => a.id === articleId);
    const popover = document.getElementById("quartilePopover");
    if (!art || !popover) return;

    const jm = art.journalMetrics || {};
    const q = art.quartile || "Unranked";

    const draw = (metrics) => {
      const catHtml = (metrics.categories || [])
        .map(
          (c) => `
            <div class="qp-cat-item">
              <span>${escapeHtml(c.name)}</span>
              <span class="quartile-badge q-${escapeHtml(c.quartile || q)}" style="padding:0.1rem 0.42rem; font-size:0.7rem;">
                ${escapeHtml(c.quartile || q)}
              </span>
            </div>
          `
        )
        .join("");

      popover.innerHTML = `
        <div class="qp-header">
          <div>
            <div>
              <span class="quartile-badge q-${escapeHtml(q)}" style="display:inline-flex; flex-direction:row; gap:0.35rem;">
                ${escapeHtml(metrics.badgeLabel || q)}
              </span>
              <span style="font-size:0.72rem; color:var(--text-muted); margin-left:0.35rem;">
                ${escapeHtml(metrics.edition || SJR.EDITION)}
              </span>
            </div>
            <div class="qp-journal-title">${escapeHtml(metrics.fullTitle || art.journalFullTitle)}</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:0.15rem;">
              ${escapeHtml(metrics.publisher || "Academic Publisher")}${art.issn ? ` · ISSN ${escapeHtml(art.issn)}` : ""}
            </div>
          </div>
          <button type="button" class="modal-close-btn" id="btnCloseQuartilePopover" aria-label="Close journal details">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <path d="M18 6 6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div class="qp-metrics-grid">
          <div class="qp-metric-box">
            <span class="qp-metric-label">Quartile</span>
            <span class="qp-metric-val">${escapeHtml(metrics.badgeLabel || q)}</span>
          </div>
          <div class="qp-metric-box">
            <span class="qp-metric-label">SJR Score</span>
            <span class="qp-metric-val">${metrics.sjr ? metrics.sjr.toFixed(2) : "—"}</span>
          </div>
          <div class="qp-metric-box">
            <span class="qp-metric-label">H-Index</span>
            <span class="qp-metric-val">${metrics.hIndex || "—"}</span>
          </div>
        </div>

        <div class="qp-cat-list">${catHtml}</div>
        <div class="qp-note">
          ${escapeHtml(
            metrics.note ||
              "Verified offline from the bundled SCImago Journal Rank (SJR) orthodontic reference index."
          )}
        </div>
      `;

      const closeBtn = document.getElementById("btnCloseQuartilePopover");
      if (closeBtn) closeBtn.addEventListener("click", () => popover.classList.remove("open"));
    };

    draw(jm);
    popover.classList.add("open");

    const rect = anchorEl.getBoundingClientRect();
    const popW = 340;
    let left = rect.left;
    if (left + popW > window.innerWidth - 16) left = Math.max(12, window.innerWidth - popW - 16);
    let top = rect.bottom + 8;
    if (top + 280 > window.innerHeight) top = Math.max(12, rect.top - 270);
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;

    if (!jm.matched && (art.issn || art.eissn)) {
      const enriched = await SJR.enrichJournalFromOpenAlex(art.issn || art.eissn);
      if (enriched && popover.classList.contains("open")) {
        draw({ ...jm, hIndex: enriched.hIndex, publisher: enriched.publisher });
      }
    }
  }

  /**
   * Custom Topic Builder Modal Logic
   */
  function populateStaticFormControls() {
    // Color picker swatches
    const colorRow = document.getElementById("topicColorPicker");
    if (colorRow) {
      colorRow.innerHTML = TAX.CUSTOM_TOPIC_COLORS.map(
        (c) => `
          <button
            type="button"
            class="color-swatch-btn ${c.id === state.draftTopicColor ? "active" : ""}"
            data-topic-color="${escapeHtml(c.id)}"
            style="background:${escapeHtml(c.hex)};"
            title="${escapeHtml(c.label)}"
            aria-label="${escapeHtml(c.label)}"
          ></button>
        `
      ).join("");
    }

    // Categories checkboxes
    const catGrid = document.getElementById("topicCategoriesCheckboxes");
    if (catGrid) {
      catGrid.innerHTML = TAX.CATEGORIES.map(
        (c) => `
          <label class="check-chip">
            <input type="checkbox" name="topicCat" value="${escapeHtml(c.id)}" />
            <span>${escapeHtml(c.shortLabel)}</span>
          </label>
        `
      ).join("");
    }

    // Patient Stage checkboxes
    const stageGrid = document.getElementById("topicStagesCheckboxes");
    if (stageGrid) {
      stageGrid.innerHTML = TAX.PATIENT_STAGES.map(
        (s) => `
          <label class="check-chip">
            <input type="checkbox" name="topicStage" value="${escapeHtml(s.id)}" />
            <span>${escapeHtml(s.shortLabel)}</span>
          </label>
        `
      ).join("");
    }

    // Mechanics checkboxes
    const mechGrid = document.getElementById("topicMechanicsCheckboxes");
    if (mechGrid) {
      mechGrid.innerHTML = TAX.MECHANICS_TYPES.map(
        (m) => `
          <label class="check-chip">
            <input type="checkbox" name="topicMech" value="${escapeHtml(m.id)}" />
            <span>${escapeHtml(m.id)}</span>
          </label>
        `
      ).join("");
    }

    // Manual protocol & Sync category selects
    const manualCat = document.getElementById("manualCategory");
    const syncCat = document.getElementById("syncCategorySelect");
    if (manualCat) {
      manualCat.innerHTML = TAX.CATEGORIES.map(
        (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`
      ).join("");
    }
    if (syncCat) {
      syncCat.innerHTML =
        `<option value="all">All Worldwide Orthodontics Literature (NCBI PubMed Global)</option>` +
        TAX.CATEGORIES.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`).join("");
    }
  }

  function readDraftTopicFromModal() {
    const getChecked = (name) =>
      [...document.querySelectorAll(`input[name="${name}"]:checked`)].map((el) => el.value);

    const parseCsvWords = (id) =>
      (document.getElementById(id)?.value || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    return {
      id: document.getElementById("topicEditId")?.value || `topic_${Date.now().toString(36)}`,
      name: (document.getElementById("topicNameInput")?.value || "").trim(),
      description: (document.getElementById("topicDescInput")?.value || "").trim(),
      color: state.draftTopicColor,
      categories: getChecked("topicCat"),
      stages: getChecked("topicStage"),
      mechanics: getChecked("topicMech"),
      includeKeywords: parseCsvWords("topicIncludeKeywords"),
      excludeKeywords: parseCsvWords("topicExcludeKeywords")
    };
  }

  function updateTopicLivePreview() {
    const meter = document.getElementById("topicLiveMatchPreview");
    if (!meter) return;
    const draft = readDraftTopicFromModal();
    const hasAnyCriteria =
      draft.categories.length > 0 ||
      draft.stages.length > 0 ||
      draft.mechanics.length > 0 ||
      draft.includeKeywords.length > 0 ||
      draft.excludeKeywords.length > 0;

    const matchCount = hasAnyCriteria
      ? state.allArticles.filter((a) => TAX.matchesCustomTopic(a, draft)).length
      : state.allArticles.length;

    meter.innerHTML = hasAnyCriteria
      ? `Live preview: matches <strong>${matchCount}</strong> clinical ${matchCount === 1 ? "case" : "cases"} in your offline library`
      : `Select categories, patient stages, mechanics, or keywords above (${state.allArticles.length} total cases available)`;
  }

  function openTopicModal(topicToEdit = null) {
    const backdrop = document.getElementById("topicModalBackdrop");
    const titleEl = document.getElementById("topicModalTitle");
    if (!backdrop) return;

    document.getElementById("topicEditId").value = topicToEdit?.id || "";
    document.getElementById("topicNameInput").value = topicToEdit?.name || "";
    document.getElementById("topicDescInput").value = topicToEdit?.description || "";
    document.getElementById("topicIncludeKeywords").value = (topicToEdit?.includeKeywords || []).join(", ");
    document.getElementById("topicExcludeKeywords").value = (topicToEdit?.excludeKeywords || []).join(", ");

    state.draftTopicColor = topicToEdit?.color || "emerald";
    document.querySelectorAll("[data-topic-color]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-topic-color") === state.draftTopicColor);
    });

    const setChecked = (name, vals = []) => {
      document.querySelectorAll(`input[name="${name}"]`).forEach((inp) => {
        inp.checked = vals.includes(inp.value);
      });
    };

    setChecked("topicCat", topicToEdit?.categories || []);
    setChecked("topicStage", topicToEdit?.stages || []);
    setChecked("topicMech", topicToEdit?.mechanics || []);

    if (titleEl) {
      titleEl.textContent = topicToEdit?.id ? "Edit Favorite Topic" : "Add a Favorite Topic";
    }

    updateTopicLivePreview();
    backdrop.classList.add("open");
    setTimeout(() => document.getElementById("topicNameInput")?.focus(), 40);
  }

  function openTopicModalFromCurrentState(prefillActiveFilters = false) {
    if (!prefillActiveFilters) {
      openTopicModal(null);
      return;
    }

    const cats = state.scopeMode === "category" && state.selectedCategoryId !== "all" ? [state.selectedCategoryId] : [];
    const stages = state.selectedStage !== "all" ? [state.selectedStage] : [];
    const mechs = state.selectedMechanics !== "all" ? [state.selectedMechanics] : [];
    const kws = state.searchQuery.trim() ? [state.searchQuery.trim()] : [];

    const suggestedParts = [];
    if (stages.length) suggestedParts.push(stages[0].split(" ")[0]);
    if (cats.length) suggestedParts.push(TAX.getCategoryById(cats[0])?.shortLabel || "");
    if (mechs.length) suggestedParts.push(mechs[0].split(" ")[0]);

    openTopicModal({
      id: "",
      name: suggestedParts.filter(Boolean).join(" · "),
      description: "Saved from chairside filter selection",
      color: "vermilion",
      categories: cats,
      stages,
      mechanics: mechs,
      includeKeywords: kws,
      excludeKeywords: []
    });
  }

  /**
   * Offline Library Import / Sync / Export Operations
   */
  async function handleFileImport(file) {
    if (!file) return;
    try {
      const rawText = await file.text();
      const imported = SYNTH.parseImportedFile(file.name, rawText);

      let addedArticles = 0;
      if (imported.articles.length > 0) {
        const existingKeys = new Set(
          state.allArticles.map((a) => a.pmid || a.doi || a.title.toLowerCase().replace(/[^a-z0-9]/g, ""))
        );
        for (const art of imported.articles) {
          const k = art.pmid || art.doi || art.title.toLowerCase().replace(/[^a-z0-9]/g, "");
          if (!existingKeys.has(k)) addedArticles++;
        }
        state.userArticles = [...imported.articles, ...state.userArticles];
        rebuildMergedLibrary();
        await STORE.saveStoredArticles(state.userArticles);
      }

      if (imported.customTopics.length > 0) {
        const byId = new Map(state.customTopics.map((t) => [t.id, t]));
        imported.customTopics.forEach((t) => {
          if (t && t.id && t.name) byId.set(t.id, t);
        });
        state.customTopics = [...byId.values()];
        STORE.saveCustomTopics(state.customTopics);
      }

      if (imported.notes && typeof imported.notes === "object") {
        for (const [artId, noteObj] of Object.entries(imported.notes)) {
          const text = typeof noteObj === "string" ? noteObj : noteObj?.text;
          if (text) {
            const rec = await STORE.saveNote(artId, text);
            if (rec) state.notesMap.set(artId, rec);
          }
        }
      }

      STORE.setLastSyncInfo({
        timestamp: new Date().toISOString(),
        source: `Imported ${file.name}`
      });

      document.getElementById("libraryModalBackdrop")?.classList.remove("open");
      renderAll();
      showToast(
        `Imported ${imported.articles.length} clinical records (${addedArticles} new) offline from ${file.name}`
      );
    } catch (err) {
      showToast(err.message || "Could not parse imported file.");
    }
  }

  let activeAbortController = null;

  async function fetchLivePubMedView({ resetPage = true, bypassCache = false, silent = false } = {}) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      state.liveLoading = false;
      state.liveLoadingMore = false;
      state.liveError = "";
      renderLiveStatusAndPagination();
      if (!silent) {
        showToast("Offline mode active — showing locally cached clinical library.");
      }
      return;
    }

    if (resetPage && activeAbortController) {
      activeAbortController.abort();
    }
    const controller = new AbortController();
    activeAbortController = controller;

    const filters = getActiveFilterPayload();
    const expectedKey = getActiveLiveQueryKey();
    const retstart = resetPage ? 0 : state.liveNextRetstart;

    state.liveError = "";
    if (resetPage) state.liveLoading = true;
    else state.liveLoadingMore = true;

    const headerBtn = document.getElementById("btnSyncOnline");
    const headerLbl = document.getElementById("syncBtnLabel");
    if (!silent && headerBtn) {
      headerBtn.disabled = true;
      headerBtn.classList.add("loading");
    }
    if (!silent && headerLbl) headerLbl.textContent = "Updating…";

    renderCountsAndControls();
    renderLiveStatusAndPagination();

    try {
      const res = await SYNC.queryGlobalPubMed({
        filters,
        yearWindow: state.yearWindow,
        sortBy: state.sortBy,
        retstart,
        retmax: 40,
        signal: controller.signal,
        bypassCache
      });

      if (activeAbortController !== controller || getActiveLiveQueryKey() !== expectedKey) {
        return;
      }

      if (res.articles.length > 0) {
        const existingMap = new Map(state.userArticles.map((a) => [a.id, a]));
        for (const art of res.articles) {
          existingMap.set(art.id, art);
        }
        state.userArticles = [...existingMap.values()];
        rebuildMergedLibrary();
        STORE.upsertArticlesBatch(res.articles, state.userArticles);
      }

      state.liveQueryKey = expectedKey;
      state.liveTotalCount = res.totalCount;
      state.liveNextRetstart = res.nextRetstart;
      state.liveHasMore = res.hasMore;
      state.liveHitOffsetCap = res.hitPubMedOffsetCap;

      if (resetPage) {
        state.liveQueryArticleIds = res.articles.map((a) => a.id);
      } else {
        const seen = new Set(state.liveQueryArticleIds);
        for (const a of res.articles) {
          if (!seen.has(a.id)) {
            seen.add(a.id);
            state.liveQueryArticleIds.push(a.id);
          }
        }
      }

      // Update worldwide category count badge if no extra facet/year/search filter is narrowing it
      const isPureScope =
        state.selectedStage === "all" &&
        state.selectedMechanics === "all" &&
        state.selectedEvidence === "all" &&
        state.yearWindow === "all" &&
        !state.searchQuery.trim();
      if (isPureScope && (state.scopeMode === "all" || state.scopeMode === "category")) {
        const key = state.scopeMode === "all" ? "all" : state.selectedCategoryId;
        state.pubmedCatCounts[key] = res.totalCount;
        STORE.savePubMedCategoryCounts(state.pubmedCatCounts);
      }

      STORE.setLastSyncInfo({
        timestamp: new Date().toISOString(),
        source: "NCBI PubMed Live"
      });

      if (!silent) {
        showToast(
          resetPage
            ? `Loaded ${res.articles.length} newest articles (${res.totalCount.toLocaleString()} total on PubMed worldwide)`
            : `Loaded ${res.articles.length} more articles (${state.liveQueryArticleIds.length} of ${res.totalCount.toLocaleString()})`
        );
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      state.liveError = err?.message || "PubMed request failed";
      if (!silent) {
        showToast(state.liveError);
      }
    } finally {
      if (activeAbortController === controller) {
        state.liveLoading = false;
        state.liveLoadingMore = false;
        if (headerBtn) {
          headerBtn.disabled = false;
          headerBtn.classList.remove("loading");
        }
        if (headerLbl) headerLbl.textContent = "Updates";
        renderAll();
      }
    }
  }

  async function runOnlineSync(categoryId = "all") {
    if (state.syncing) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      showToast("Offline mode active — connect to Wi-Fi to sync PubMed, or import a local pack.");
      return;
    }

    state.syncing = true;
    const modalStatus = document.getElementById("modalSyncStatusBox");
    const modalBtn = document.getElementById("btnRunTargetedSync");
    if (modalBtn) modalBtn.disabled = true;
    if (modalStatus) modalStatus.textContent = "Querying NCBI PubMed worldwide across all orthodontic journals…";

    try {
      if (categoryId && categoryId !== "all") {
        state.scopeMode = "category";
        state.selectedCategoryId = categoryId;
        state.selectedCustomTopicId = null;
      } else {
        state.scopeMode = "all";
        state.selectedCategoryId = "all";
        state.selectedCustomTopicId = null;
      }
      await fetchLivePubMedView({ resetPage: true, bypassCache: true, silent: false });
      if (modalStatus && typeof state.liveTotalCount === "number") {
        modalStatus.textContent = `Connected to PubMed worldwide: ${state.liveTotalCount.toLocaleString()} matching orthodontic articles (${state.liveQueryArticleIds.length} loaded and cached offline).`;
      }
    } finally {
      state.syncing = false;
      if (modalBtn) modalBtn.disabled = false;
    }
  }

  function exportRecords(format) {
    const targetArticles =
      state.activeTab === "saved"
        ? state.allArticles.filter((a) => state.savedIds.has(a.id))
        : sortArticles(applySecondaryFacets(getScopeFilteredArticles()));

    if (format === "json") {
      const notesObj = {};
      state.notesMap.forEach((v, k) => {
        notesObj[k] = v;
      });
      const pack = {
        schema: "OrthoClinicalOfflinePack_v1",
        exportedAt: new Date().toISOString(),
        customTopics: state.customTopics,
        notes: notesObj,
        articles: state.allArticles
      };
      downloadBlob(
        JSON.stringify(pack, null, 2),
        `orthoclinical-offline-pack-${new Date().toISOString().slice(0, 10)}.json`,
        "application/json"
      );
      showToast(`Exported full offline pack (${state.allArticles.length} cases & ${state.customTopics.length} favorite topics)`);
      return;
    }

    if (targetArticles.length === 0) {
      showToast("No cases in current view to export.");
      return;
    }

    if (format === "ris") {
      const ris = targetArticles
        .map((a) => {
          const lines = [
            "TY  - JOUR",
            `TI  - ${a.title}`,
            ...(a.authors || "")
              .split(",")
              .map((au) => au.trim())
              .filter(Boolean)
              .map((au) => `AU  - ${au}`),
            `JO  - ${a.journalFullTitle || a.journalTitle}`,
            `PY  - ${a.pubYear || ""}`,
            a.issn ? `SN  - ${a.issn}` : "",
            a.doi ? `DO  - ${a.doi}` : "",
            a.primaryUrl && !a.primaryUrl.startsWith("#") ? `UR  - ${a.primaryUrl}` : "",
            a.abstractText ? `AB  - ${a.abstractText}` : "",
            `N1  - SCImago ${a.quartile} | Pearl: ${a.clinicalSummary?.chairsidePearl || ""}`,
            "ER  - "
          ].filter(Boolean);
          return lines.join("\r\n");
        })
        .join("\r\n\r\n");

      downloadBlob(ris, "orthoclinical-citations.ris", "application/x-research-info-systems");
      showToast(`Exported ${targetArticles.length} citations to .RIS`);
    } else if (format === "bib") {
      const bib = targetArticles
        .map((a, i) => {
          const key = `ortho_${a.pmid || i + 1}_${a.pubYear || "2026"}`;
          return `@article{${key},\n  title = {${a.title}},\n  author = {${(a.authors || "").replace(/,/g, " and")}},\n  journal = {${
            a.journalFullTitle || a.journalTitle
          }},\n  year = {${a.pubYear || ""}}${a.doi ? `,\n  doi = {${a.doi}}` : ""}\n}`;
        })
        .join("\n\n");
      downloadBlob(bib, "orthoclinical-citations.bib", "application/x-bibtex");
      showToast(`Exported ${targetArticles.length} citations to .BibTeX`);
    } else if (format === "csv") {
      const escCsv = (val) => `"${String(val || "").replace(/"/g, '""')}"`;
      const header = [
        "Title",
        "Journal",
        "Quartile",
        "SJR",
        "Evidence_Level",
        "Categories",
        "Patient_Stage",
        "Mechanics",
        "Pub_Date",
        "PMID",
        "DOI",
        "Chairside_Clinical_Pearl",
        "Personal_Chairside_Note"
      ].join(",");
      const rows = targetArticles.map((a) =>
        [
          escCsv(a.title),
          escCsv(a.journalTitle),
          escCsv(a.quartile),
          escCsv(a.journalMetrics?.sjr || ""),
          escCsv(a.evidenceLevel),
          escCsv((a.categories || []).join("; ")),
          escCsv((a.patientStages || []).join("; ")),
          escCsv((a.mechanics || []).join("; ")),
          escCsv(a.pubDate),
          escCsv(a.pmid),
          escCsv(a.doi),
          escCsv(a.clinicalSummary?.chairsidePearl || ""),
          escCsv(state.notesMap.get(a.id)?.text || "")
        ].join(",")
      );
      downloadBlob([header, ...rows].join("\r\n"), "orthoclinical-cases.csv", "text/csv;charset=utf-8");
      showToast(`Exported ${targetArticles.length} clinical cases to .CSV`);
    }
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  /**
   * Event Listeners & Delegation
   */
  function bindEvents() {
    // Online/offline listeners
    window.addEventListener("online", () => {
      updateNetworkIndicator();
      fetchLivePubMedView({ resetPage: true, silent: true });
    });
    window.addEventListener("offline", () => {
      updateNetworkIndicator();
      renderLiveStatusAndPagination();
    });

    // Header actions
    document.getElementById("btnToggleDarkMode")?.addEventListener("click", () => {
      if (state.prefs.theme === "midnight") {
        state.prefs.theme = state.prefs.lastLightTheme || "paper";
      } else {
        state.prefs.lastLightTheme = state.prefs.theme || "paper";
        state.prefs.theme = "midnight";
      }
      STORE.savePrefs(state.prefs);
      applyPrefsToDom();
    });

    document.getElementById("btnOpenTopicModalRail")?.addEventListener("click", () => openTopicModalFromCurrentState(false));
    document.getElementById("btnOpenTopicModalMobile")?.addEventListener("click", () => openTopicModalFromCurrentState(false));
    document.getElementById("btnSaveCurrentFilterAsTopic")?.addEventListener("click", () => openTopicModalFromCurrentState(true));

    // Mobile Rail Toggle
    const mobToggle = document.getElementById("btnToggleMobileRail");
    const railEl = document.getElementById("clinicalSidebar");
    if (mobToggle && railEl) {
      mobToggle.addEventListener("click", () => {
        const open = railEl.classList.toggle("mobile-open");
        mobToggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }

    // Library Modal & Tabs
    const libModal = document.getElementById("libraryModalBackdrop");
    const switchLibTab = (tabName) => {
      document.querySelectorAll(".lib-tab").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-lib-tab") === tabName);
      });
      ["import", "manual", "sync"].forEach((k) => {
        const pane = document.getElementById(`libPane_${k}`);
        if (pane) pane.style.display = k === tabName ? "block" : "none";
      });
    };

    document.getElementById("btnOpenLibraryModal")?.addEventListener("click", () => {
      switchLibTab("import");
      libModal?.classList.add("open");
    });

    document.getElementById("btnOpenManualEntry")?.addEventListener("click", () => {
      switchLibTab("manual");
      libModal?.classList.add("open");
    });

    document.getElementById("btnCloseLibraryModal")?.addEventListener("click", () => libModal?.classList.remove("open"));
    document.querySelectorAll(".lib-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchLibTab(btn.getAttribute("data-lib-tab")));
    });

    // File import input & drag-and-drop
    const fileInp = document.getElementById("offlineFileInput");
    const dropzone = document.getElementById("offlineDropzone");
    fileInp?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) handleFileImport(f);
      fileInp.value = "";
    });
    if (dropzone) {
      dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("dragover");
      });
      dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
      dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("dragover");
        const f = e.dataTransfer?.files?.[0];
        if (f) handleFileImport(f);
      });
    }

    // Manual Case Protocol Form
    document.getElementById("manualEntryForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = (document.getElementById("manualTitle")?.value || "").trim();
      const pearl = (document.getElementById("manualPearl")?.value || "").trim();
      if (!title || !pearl) {
        showToast("Please enter at least a Case Protocol Title and Chairside Clinical Pearl.");
        return;
      }
      const primaryCat = document.getElementById("manualCategory")?.value || "fixed-mechanics";
      const stage = document.getElementById("manualStage")?.value || "Adolescent";
      const mech = document.getElementById("manualMechanics")?.value || "Fixed Appliances";
      const journalRaw = (document.getElementById("manualJournal")?.value || "").trim();
      const authors = (document.getElementById("manualAuthors")?.value || "").trim() || "Clinical Orthodontics Protocol";
      const indication = (document.getElementById("manualIndication")?.value || "").trim() || title;
      const protocol = (document.getElementById("manualProtocol")?.value || "").trim() || `${mech} (${stage})`;
      const outcome = (document.getElementById("manualOutcome")?.value || "").trim() || "Monitor clinical response and root/anchorage stability.";

      const newRec = SYNTH.normalizeClinicalRecord(
        {
          title,
          authors,
          journalFullTitle: journalRaw || "Chairside Clinical Protocol",
          isClinicalProtocol: !journalRaw,
          primaryCategory: primaryCat,
          categories: [primaryCat],
          patientStages: [stage],
          mechanics: [mech],
          evidenceLevel: "Case Protocol",
          pubDate: new Date().toISOString().slice(0, 10),
          abstractText: `Case & Indication: ${indication}. Mechanics & Protocol: ${protocol}. Outcome: ${outcome}. Clinical Pearl: ${pearl}`,
          clinicalSummary: {
            caseIndication: indication,
            mechanicsProtocol: protocol,
            treatmentOutcome: outcome,
            chairsidePearl: pearl
          }
        },
        "Local Case Protocol"
      );

      state.userArticles = [newRec, ...state.userArticles];
      rebuildMergedLibrary();
      await STORE.saveStoredArticles(state.userArticles);
      e.target.reset();
      libModal?.classList.remove("open");
      state.scopeMode = "category";
      state.selectedCategoryId = primaryCat;
      renderAll();
      showToast("Saved clinical case protocol to your offline library");
    });

    // Online Updates triggers
    document.getElementById("btnSyncOnline")?.addEventListener("click", () => {
      fetchLivePubMedView({ resetPage: true, bypassCache: true, silent: false });
    });
    document.getElementById("btnRunTargetedSync")?.addEventListener("click", () => {
      const cat = document.getElementById("syncCategorySelect")?.value || "all";
      runOnlineSync(cat);
    });

    // Reading Comfort Modal
    const comfortModal = document.getElementById("comfortModalBackdrop");
    document.getElementById("btnOpenComfortModal")?.addEventListener("click", () => comfortModal?.classList.add("open"));
    document.getElementById("btnCloseComfortModal")?.addEventListener("click", () => comfortModal?.classList.remove("open"));
    document.querySelectorAll("[data-pref-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.getAttribute("data-pref-key");
        let v = btn.getAttribute("data-pref-val");
        if (v === "true") v = true;
        else if (v === "false") v = false;
        state.prefs[k] = v;
        if (k === "theme" && v !== "midnight") {
          state.prefs.lastLightTheme = v;
        }
        STORE.savePrefs(state.prefs);
        renderAll();
      });
    });

    // Custom Topic Modal controls
    const topicModal = document.getElementById("topicModalBackdrop");
    document.getElementById("btnCloseTopicModal")?.addEventListener("click", () => topicModal?.classList.remove("open"));
    document.getElementById("btnCancelTopicModal")?.addEventListener("click", () => topicModal?.classList.remove("open"));

    document.getElementById("topicColorPicker")?.addEventListener("click", (e) => {
      const sw = e.target.closest("[data-topic-color]");
      if (!sw) return;
      state.draftTopicColor = sw.getAttribute("data-topic-color");
      document.querySelectorAll("[data-topic-color]").forEach((b) => {
        b.classList.toggle("active", b === sw);
      });
    });

    document.getElementById("customTopicForm")?.addEventListener("input", updateTopicLivePreview);
    document.getElementById("customTopicForm")?.addEventListener("change", updateTopicLivePreview);

    document.getElementById("customTopicForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const draft = readDraftTopicFromModal();
      if (!draft.name) {
        showToast("Please name your favorite topic.");
        document.getElementById("topicNameInput")?.focus();
        return;
      }
      if (
        draft.categories.length === 0 &&
        draft.stages.length === 0 &&
        draft.mechanics.length === 0 &&
        draft.includeKeywords.length === 0
      ) {
        showToast("Pick at least one category, patient stage, mechanics type, or keyword.");
        return;
      }

      const idx = state.customTopics.findIndex((t) => t.id === draft.id);
      if (idx >= 0) {
        state.customTopics[idx] = draft;
      } else {
        state.customTopics.unshift(draft);
      }
      STORE.saveCustomTopics(state.customTopics);

      // Activate newly starred favorite topic immediately
      state.scopeMode = "custom-topic";
      state.selectedCustomTopicId = draft.id;
      state.selectedStage = "all";
      state.selectedMechanics = "all";
      topicModal?.classList.remove("open");
      renderAll();
      showToast(`Added "${draft.name}" to My Favorite Topics`);
      fetchLivePubMedView({ resetPage: true, silent: true });
    });

    // View Tabs, Quartiles, Year Window, Search & Sort
    document.querySelectorAll(".view-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.getAttribute("data-tab") || "all";
        renderAll();
      });
    });

    document.querySelectorAll(".q-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedQuartile = btn.getAttribute("data-q") || "all";
        renderAll();
      });
    });

    document.getElementById("selectYearWindow")?.addEventListener("change", (e) => {
      state.yearWindow = e.target.value || "all";
      renderAll();
      fetchLivePubMedView({ resetPage: true, silent: true });
    });

    document.getElementById("selectSortBy")?.addEventListener("change", (e) => {
      const prev = state.sortBy;
      state.sortBy = e.target.value;
      renderAll();
      const pubmedSorts = new Set(["newest", "pub_date", "relevance"]);
      if (pubmedSorts.has(state.sortBy) && state.sortBy !== prev) {
        fetchLivePubMedView({ resetPage: true, silent: true });
      }
    });

    const searchInp = document.getElementById("searchInput");
    const clearBtn = document.getElementById("btnClearSearch");
    const suggestDd = document.getElementById("searchSuggestDropdown");

    document.getElementById("btnToggleSmartMode")?.addEventListener("click", () => {
      state.smartSearchEnabled = !state.smartSearchEnabled;
      updateAiSearchIndicators();
      triggerSearchPipeline({ immediate: true });
      showToast(
        state.smartSearchEnabled
          ? "Smart AI Clinical Search enabled"
          : "Switched to Exact Keyword Search"
      );
    });

    const aiModal = document.getElementById("aiSearchModalBackdrop");
    document.getElementById("btnOpenAiSearchConfig")?.addEventListener("click", () => {
      updateAiSearchIndicators();
      const keyInp = document.getElementById("geminiUserKeyInput");
      if (keyInp) keyInp.value = SMART?.getUserApiKey() || "";
      aiModal?.classList.add("open");
    });
    document.getElementById("btnCloseAiSearchModal")?.addEventListener("click", () => {
      aiModal?.classList.remove("open");
    });
    document.getElementById("btnClearGeminiKey")?.addEventListener("click", () => {
      SMART?.setUserApiKey("");
      const keyInp = document.getElementById("geminiUserKeyInput");
      if (keyInp) keyInp.value = "";
      updateAiSearchIndicators();
      showToast("Removed local Gemini API key");
    });
    document.getElementById("aiKeyForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = (document.getElementById("geminiUserKeyInput")?.value || "").trim();
      SMART?.setUserApiKey(val);
      updateAiSearchIndicators();
      aiModal?.classList.remove("open");
      showToast(val ? "Saved personal Gemini AI key on this device" : "Local Gemini AI key cleared");
      if (val && state.searchQuery.trim() && state.smartSearchEnabled) {
        triggerSearchPipeline({ immediate: true });
      }
    });

    searchInp?.addEventListener("focus", () => {
      renderSearchSuggestions();
    });

    searchInp?.addEventListener("input", () => {
      state.searchQuery = searchInp.value;
      clearBtn?.classList.toggle("visible", searchInp.value.length > 0);
      renderSearchSuggestions();
      triggerSearchPipeline({ immediate: false });
    });

    searchInp?.addEventListener("keydown", (e) => {
      if (state.suggestOpen && state.suggestItems.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          state.suggestIndex = (state.suggestIndex + 1) % state.suggestItems.length;
          suggestDd?.querySelectorAll(".suggest-item").forEach((el, idx) => {
            const active = idx === state.suggestIndex;
            el.classList.toggle("is-active", active);
            el.setAttribute("aria-selected", active ? "true" : "false");
          });
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          state.suggestIndex =
            state.suggestIndex <= 0 ? state.suggestItems.length - 1 : state.suggestIndex - 1;
          suggestDd?.querySelectorAll(".suggest-item").forEach((el, idx) => {
            const active = idx === state.suggestIndex;
            el.classList.toggle("is-active", active);
            el.setAttribute("aria-selected", active ? "true" : "false");
          });
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          closeSearchSuggestions();
          return;
        }
      }

      if (e.key === "Enter") {
        e.preventDefault();
        if (state.suggestOpen && state.suggestIndex >= 0 && state.suggestItems[state.suggestIndex]) {
          executeSuggestionItem(state.suggestItems[state.suggestIndex]);
          return;
        }
        closeSearchSuggestions();
        state.searchQuery = searchInp.value;
        triggerSearchPipeline({ immediate: true });
      }
    });

    suggestDd?.addEventListener("mousedown", (e) => {
      const btn = e.target.closest("[data-suggest-idx]");
      if (btn) {
        e.preventDefault();
        const idx = parseInt(btn.getAttribute("data-suggest-idx"), 10);
        executeSuggestionItem(state.suggestItems[idx]);
      }
    });

    clearBtn?.addEventListener("click", () => {
      if (searchInp) searchInp.value = "";
      state.searchQuery = "";
      clearBtn.classList.remove("visible");
      closeSearchSuggestions();
      triggerSearchPipeline({ immediate: true });
    });

    // Export Buttons
    document.querySelectorAll("[data-export-format]").forEach((btn) => {
      btn.addEventListener("click", () => {
        exportRecords(btn.getAttribute("data-export-format"));
      });
    });

    // Global Click Delegation (Rail + Cards + Modals backdrop)
    document.addEventListener("click", async (e) => {
      // Close quartile popover & search autocomplete when clicking outside
      const pop = document.getElementById("quartilePopover");
      if (pop?.classList.contains("open") && !pop.contains(e.target) && !e.target.closest('[data-action="inspect-quartile"]')) {
        pop.classList.remove("open");
      }
      const searchShell = document.getElementById("smartSearchShell");
      if (state.suggestOpen && searchShell && !searchShell.contains(e.target)) {
        closeSearchSuggestions();
      }

      // Close modal when clicking backdrop directly
      if (e.target.classList.contains("modal-backdrop")) {
        e.target.classList.remove("open");
        return;
      }

      const actEl = e.target.closest("[data-action]");
      if (!actEl) return;

      const action = actEl.getAttribute("data-action");
      const id = actEl.getAttribute("data-id");

      if (action === "set-facet") {
        const facet = actEl.getAttribute("data-facet");
        const val = actEl.getAttribute("data-value") || "all";
        if (facet === "stage") state.selectedStage = val;
        else if (facet === "mech") state.selectedMechanics = val;
        else if (facet === "ev") state.selectedEvidence = val;
        renderAll();
        fetchLivePubMedView({ resetPage: true, silent: true });
      } else if (action === "select-category") {
        const catId = actEl.getAttribute("data-category-id") || "all";
        state.scopeMode = catId === "all" ? "all" : "category";
        state.selectedCategoryId = catId;
        state.selectedCustomTopicId = null;
        document.getElementById("clinicalSidebar")?.classList.remove("mobile-open");
        renderAll();
        fetchLivePubMedView({ resetPage: true, silent: true });
      } else if (action === "select-custom-topic") {
        const topicId = actEl.getAttribute("data-topic-id");
        state.scopeMode = "custom-topic";
        state.selectedCustomTopicId = topicId;
        document.getElementById("clinicalSidebar")?.classList.remove("mobile-open");
        renderAll();
        fetchLivePubMedView({ resetPage: true, silent: true });
      } else if (action === "load-more-pubmed") {
        fetchLivePubMedView({ resetPage: false, silent: true });
      } else if (action === "apply-smart-filter") {
        const fType = actEl.getAttribute("data-filter-type");
        const fVal = actEl.getAttribute("data-filter-value") || "all";
        if (fType === "category") {
          state.scopeMode = fVal === "all" ? "all" : "category";
          state.selectedCategoryId = fVal;
          state.selectedCustomTopicId = null;
        } else if (fType === "stage") {
          state.selectedStage = fVal;
        } else if (fType === "mech") {
          state.selectedMechanics = fVal;
        } else if (fType === "ev") {
          state.selectedEvidence = fVal;
        }
        renderAll();
        fetchLivePubMedView({ resetPage: true, silent: true });
      } else if (action === "run-smart-query") {
        const rq = actEl.getAttribute("data-query") || "";
        if (rq) {
          const inp = document.getElementById("searchInput");
          if (inp) inp.value = rq;
          state.searchQuery = rq;
          document.getElementById("btnClearSearch")?.classList.add("visible");
          closeSearchSuggestions();
          triggerSearchPipeline({ immediate: true });
        }
      } else if (action === "edit-custom-topic") {
        const topicId = actEl.getAttribute("data-topic-id");
        const found = state.customTopics.find((t) => t.id === topicId);
        if (found) openTopicModal(found);
      } else if (action === "delete-custom-topic") {
        const topicId = actEl.getAttribute("data-topic-id");
        state.customTopics = state.customTopics.filter((t) => t.id !== topicId);
        STORE.saveCustomTopics(state.customTopics);
        if (state.selectedCustomTopicId === topicId) {
          state.scopeMode = "all";
          state.selectedCustomTopicId = null;
        }
        renderAll();
        showToast("Removed from My Favorite Topics");
      } else if (action === "inspect-quartile" && id) {
        openQuartilePopover(id, actEl);
      } else if (action === "toggle-save" && id) {
        if (state.savedIds.has(id)) {
          state.savedIds.delete(id);
          showToast("Removed from offline Saved list");
        } else {
          state.savedIds.add(id);
          showToast("Saved case offline to your reading list");
        }
        STORE.saveSavedIds(state.savedIds);
        renderCountsAndControls();
        renderFeedList();
      } else if (action === "toggle-read" && id) {
        if (state.readIds.has(id)) state.readIds.delete(id);
        else state.readIds.add(id);
        STORE.saveReadIds(state.readIds);
        renderCountsAndControls();
        renderFeedList();
      } else if (action === "mark-read-on-open" && id) {
        if (!state.readIds.has(id)) {
          state.readIds.add(id);
          STORE.saveReadIds(state.readIds);
          renderCountsAndControls();
        }
      } else if (action === "toggle-abstract" && id) {
        if (state.openAbstractIds.has(id)) state.openAbstractIds.delete(id);
        else state.openAbstractIds.add(id);
        renderFeedList();
      } else if (action === "toggle-note-editor" && id) {
        if (state.openNoteEditorIds.has(id)) state.openNoteEditorIds.delete(id);
        else state.openNoteEditorIds.add(id);
        renderFeedList();
        if (state.openNoteEditorIds.has(id)) {
          document.getElementById(`noteTextarea_${id}`)?.focus();
        }
      } else if (action === "cancel-note" && id) {
        state.openNoteEditorIds.delete(id);
        renderFeedList();
      } else if (action === "save-note" && id) {
        const val = document.getElementById(`noteTextarea_${id}`)?.value || "";
        const rec = await STORE.saveNote(id, val);
        if (rec) state.notesMap.set(id, rec);
        else state.notesMap.delete(id);
        state.openNoteEditorIds.delete(id);
        renderCountsAndControls();
        renderFeedList();
        showToast(rec ? "Chairside note saved offline" : "Chairside note cleared");
      } else if (action === "clear-note" && id) {
        await STORE.saveNote(id, "");
        state.notesMap.delete(id);
        state.openNoteEditorIds.delete(id);
        renderCountsAndControls();
        renderFeedList();
        showToast("Chairside note deleted");
      } else if (action === "copy-citation" && id) {
        const art = state.allArticles.find((a) => a.id === id);
        if (art) {
          const cit = `${art.authors}. ${art.title}. ${art.journalFullTitle || art.journalTitle}. ${art.pubYear}${
            art.doi ? `. doi:${art.doi}` : ""
          }${art.pmid ? ` (PMID: ${art.pmid})` : ""}`;
          try {
            await navigator.clipboard.writeText(cit);
            showToast("Copied academic citation to clipboard");
          } catch (_) {
            showToast(cit.slice(0, 85) + "…");
          }
        }
      }
    });

    // Keyboard shortcuts: '/' for search, 'Escape' to close overlays
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName || "")) {
        e.preventDefault();
        searchInp?.focus();
      } else if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop.open").forEach((m) => m.classList.remove("open"));
        document.getElementById("quartilePopover")?.classList.remove("open");
      }
    });
  }

  /**
   * Register Service Worker when served via HTTP/HTTPS for installable offline PWA support
   */
  function registerOfflineServiceWorker() {
    if ("serviceWorker" in navigator && /^https?:$/i.test(window.location.protocol)) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  /**
   * Boot Application
   */
  async function init() {
    const hadStoredPrefs = STORE.hasStoredPrefs();
    state.prefs = STORE.loadPrefs(state.prefs);
    if (!hadStoredPrefs && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      state.prefs.theme = "midnight";
    }
    STORE.requestPersistentStorage();

    state.savedIds = STORE.loadSavedIds();
    state.readIds = STORE.loadReadIds();
    state.customTopics = STORE.loadCustomTopics();

    // Load bundled offline seed dataset
    const rawSeed = window.ORTHO_CLINICAL_SEED?.articles || [];
    state.seedArticles = rawSeed.map((item) =>
      item.clinicalSummary ? item : SYNTH.normalizeClinicalRecord(item, "Bundled Offline Library")
    );

    // Load user-stored offline articles and personal chairside notes from IndexedDB / localStorage
    const [storedArticles, notesMap] = await Promise.all([
      STORE.loadStoredArticles(),
      STORE.loadAllNotes()
    ]);

    state.userArticles = storedArticles;
    state.notesMap = notesMap;
    state.pubmedCatCounts = STORE.loadPubMedCategoryCounts() || {};

    rebuildMergedLibrary();
    populateStaticFormControls();
    bindEvents();
    startDeviceClock();
    renderAll();
    registerOfflineServiceWorker();

    if (SMART) {
      SMART.checkServerStatus().then((status) => {
        state.serverGeminiConfigured = Boolean(status?.configured);
        updateAiSearchIndicators();
      });
    }

    // Automatically connect to live NCBI PubMed worldwide when online and cache results offline
    if (typeof navigator === "undefined" || navigator.onLine !== false) {
      fetchLivePubMedView({ resetPage: true, silent: true }).then(() => {
        SYNC.hydrateCategoryGlobalCounts({
          cachedCounts: state.pubmedCatCounts,
          onCount: (catId, count) => {
            state.pubmedCatCounts[catId] = count;
            STORE.savePubMedCategoryCounts(state.pubmedCatCounts);
            renderNavigationRail();
            renderCountsAndControls();
          }
        });
      });
    }
  }

  init();
})();
