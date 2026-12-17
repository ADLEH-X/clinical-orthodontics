/**
 * OrthoClinical — Global NCBI PubMed Live Literature Engine
 *
 * Connects directly to NCBI PubMed E-Utilities (esearch + efetch) to read and present
 * published orthodontic articles worldwide across all journals, countries, years,
 * and publication types (with or without abstracts), while enforcing strict orthodontic
 * relevance and rate-limit-safe serialized pacing.
 */

window.ORTHO_CLINICAL_SYNC = (function () {
  const ES_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";

  const ORTHO_TERMS = [
    "orthodont*[tiab]",
    "orthodont*[ot]",
    '"Orthodontics"[Mesh]',
    '"Orthodontic Appliances"[Mesh]',
    "malocclusion*[tiab]",
    "malocclusion*[ot]",
    '"Malocclusion"[Mesh]',
    '"clear aligner*"[tiab]',
    '"clear aligner*"[ot]',
    "invisalign[tiab]",
    "archwire*[tiab]",
    '"orthodontic tooth movement"[tiab]',
    '"palatal expansion"[tiab]',
    '"maxillary expansion"[tiab]',
    "MARPE[tiab]",
    "SARPE[tiab]",
    '"maxillary protraction"[tiab]',
    '"twin block"[tiab]',
    '"fixed retainer*"[tiab]',
    '"palatally displaced canine*"[tiab]',
    '"impacted maxillary canine*"[tiab]',
    '"lateral cephalogram*"[tiab]',
    '"cephalometric analysis"[tiab]',
    "(cephalometr*[tiab] AND (dental[tiab] OR skeletal[tiab] OR craniofacial[tiab] OR jaw[tiab] OR mandible[tiab] OR maxilla[tiab] OR airway[tiab] OR orthognathic[tiab] OR occlusion[tiab]))"
  ].join(" OR ");

  const SPECIALIST_ORTHO_JOURNALS = [
    '"Am J Orthod Dentofacial Orthop"[jour]',
    '"Am J Orthod"[jour]',
    '"2666-4305"[jour]',
    '"Angle Orthod"[jour]',
    '"Eur J Orthod"[jour]',
    '"Prog Orthod"[jour]',
    '"Orthod Craniofac Res"[jour]',
    '"Korean J Orthod"[jour]',
    '"Semin Orthod"[jour]',
    '"Int Orthod"[jour]',
    '"J Orofac Orthop"[jour]',
    '"2212-4438"[jour]',
    '"Dental Press J Orthod"[jour]',
    '"Turk J Orthod"[jour]',
    '"J Orthod"[jour]',
    '"Br J Orthod"[jour]',
    '"J Orthod Sci"[jour]',
    '"Aust Orthod J"[jour]',
    '"J Clin Orthod"[jour]',
    '"World J Orthod"[jour]',
    '"Orthod Waves"[jour]'
  ].join(" OR ");

  const GLOBAL_ORTHO_QUERY = `((${ORTHO_TERMS}) OR (${SPECIALIST_ORTHO_JOURNALS})) NOT ("J Vet Dent"[jour] OR "Veterinary Medicine"[Mesh] OR "Forensic Sciences"[Mesh] OR forensic[ti])`;

  const CATEGORY_SUBQUERIES = {
    "class-ii":
      '("Malocclusion, Angle Class II"[Mesh] OR "Class II"[tiab] OR "Class 2"[tiab] OR "twin block"[tiab] OR Herbst[tiab] OR Forsus[tiab] OR "mandibular advancement"[tiab] OR "molar distalization"[tiab] OR overjet[tiab])',
    "class-iii":
      '("Malocclusion, Angle Class III"[Mesh] OR "Class III"[tiab] OR "Class 3"[tiab] OR "maxillary protraction"[tiab] OR facemask[tiab] OR "face mask"[tiab] OR BAMP[tiab] OR mentoplate[tiab] OR "Alt-RAMEC"[tiab] OR "anterior crossbite"[tiab])',
    vertical:
      '("Open Bite"[Mesh] OR "open bite"[tiab] OR "deep bite"[tiab] OR "molar intrusion"[tiab] OR "posterior intrusion"[tiab] OR hyperdivergen*[tiab] OR "vertical control"[tiab] OR "vertical dimension"[tiab] OR overbite[tiab])',
    transverse:
      '("Palatal Expansion Technique"[Mesh] OR MARPE[tiab] OR SARPE[tiab] OR RPE[tiab] OR "rapid palatal expansion"[tiab] OR "rapid maxillary expansion"[tiab] OR "maxillary expansion"[tiab] OR "palatal expansion"[tiab] OR "midpalatal suture"[tiab] OR "posterior crossbite"[tiab])',
    impactions:
      '("Tooth, Impacted"[Mesh] OR "impacted canine*"[tiab] OR "impacted maxillary canine*"[tiab] OR "palatally displaced canine*"[tiab] OR "ectopic canine*"[tiab] OR "canine impaction"[tiab] OR "canine traction"[tiab] OR "surgical exposure"[tiab])',
    aligners:
      '("Orthodontic Appliances, Removable"[Mesh] OR "clear aligner*"[tiab] OR Invisalign[tiab] OR "aligner therapy"[tiab] OR "aligner biomechanics"[tiab] OR "direct-printed aligner*"[tiab])',
    tads:
      '(miniscrew*[tiab] OR "mini-implant*"[tiab] OR "temporary anchorage"[tiab] OR TAD[tiab] OR TADs[tiab] OR "skeletal anchorage"[tiab] OR infrazygomatic[tiab] OR "buccal shelf"[tiab] OR miniplate*[tiab] OR "Orthodontic Anchorage Procedures"[Mesh])',
    "fixed-mechanics":
      '("Orthodontic Brackets"[Mesh] OR "Orthodontic Wires"[Mesh] OR "fixed appliance*"[tiab] OR "self-ligating"[tiab] OR archwire*[tiab] OR "sliding mechanics"[tiab] OR "space closure"[tiab] OR "torque expression"[tiab] OR "lingual orthodont*"[tiab])',
    interdisciplinary:
      '("Orthognathic Surgery"[Mesh] OR "Orthognathic Surgical Procedures"[Mesh] OR orthognathic[tiab] OR "surgery-first"[tiab] OR corticotomy[tiab] OR piezocision[tiab] OR periodontal[tiab] OR "sleep apnea"[tiab] OR "upper airway"[tiab] OR "Cleft Palate"[Mesh])',
    "retention-safety":
      '("Orthodontic Retainers"[Mesh] OR retainer*[tiab] OR "orthodontic retention"[tiab] OR relapse[tiab] OR "Root Resorption"[Mesh] OR "root resorption"[tiab] OR "white spot lesion*"[tiab] OR "enamel demineralization"[tiab])'
  };

  const STAGE_QUERIES = {
    "Growing / Mixed Dentition":
      '("Child"[Mesh] OR "Dentition, Mixed"[Mesh] OR "mixed dentition"[tiab] OR interceptive[tiab] OR pediatric[tiab] OR paediatric[tiab] OR children[tiab] OR "early treatment"[tiab] OR "growing patient*"[tiab])',
    Adolescent:
      '("Adolescent"[Mesh] OR adolescen*[tiab] OR teen*[tiab] OR pubertal[tiab] OR "permanent dentition"[tiab])',
    "Adult / Non-Growing":
      '("Adult"[Mesh] OR adult*[tiab] OR "non-growing"[tiab] OR "skeletally mature"[tiab] OR "mature patient*"[tiab])'
  };

  const MECHANICS_QUERIES = {
    "Fixed Appliances":
      '("Orthodontic Brackets"[Mesh] OR "Orthodontic Wires"[Mesh] OR "fixed appliance*"[tiab] OR bracket*[tiab] OR archwire*[tiab] OR "self-ligating"[tiab] OR "sliding mechanics"[tiab])',
    "Clear Aligners":
      '("clear aligner*"[tiab] OR Invisalign[tiab] OR "aligner therapy"[tiab] OR "Orthodontic Appliances, Removable"[Mesh])',
    "TADs / Skeletal Anchorage":
      '(miniscrew*[tiab] OR "mini-implant*"[tiab] OR "temporary anchorage"[tiab] OR "skeletal anchorage"[tiab] OR infrazygomatic[tiab] OR "buccal shelf"[tiab] OR MARPE[tiab] OR miniplate*[tiab])',
    "Orthopedic / Functional":
      '("Orthodontic Appliances, Functional"[Mesh] OR "twin block"[tiab] OR Herbst[tiab] OR facemask[tiab] OR "face mask"[tiab] OR protraction[tiab] OR "palatal expansion"[tiab] OR "functional appliance*"[tiab])',
    "Surgical / Interdisciplinary":
      '("Orthognathic Surgery"[Mesh] OR orthognathic[tiab] OR "surgery-first"[tiab] OR osteotomy[tiab] OR SARPE[tiab] OR corticotomy[tiab] OR piezocision[tiab] OR "surgical exposure"[tiab])',
    "Retention / Preventive":
      '("Orthodontic Retainers"[Mesh] OR retainer*[tiab] OR retention[tiab] OR "white spot"[tiab] OR fluoride[tiab] OR remineral*[tiab])'
  };

  const EVIDENCE_QUERIES = {
    "Guideline / Meta-Analysis":
      '("Meta-Analysis"[pt] OR "Practice Guideline"[pt] OR "Consensus Development Conference"[pt] OR "meta-analysis"[tiab] OR consensus[ti])',
    "Systematic Review":
      '("Systematic Review"[pt] OR "systematic review"[tiab] OR "scoping review"[tiab])',
    "Randomized Trial (RCT)":
      '("Randomized Controlled Trial"[pt] OR "Controlled Clinical Trial"[pt] OR "Clinical Trial"[pt] OR randomized[tiab] OR randomised[tiab])',
    "Clinical Cohort / Comparative":
      '("Cohort Studies"[Mesh] OR "Comparative Study"[pt] OR retrospective[tiab] OR prospective[tiab] OR cohort[tiab] OR "cross-sectional"[tiab])',
    "Case Protocol":
      '("Case Reports"[pt] OR "case report"[tiab] OR "case series"[tiab] OR protocol[ti])'
  };

  const YEAR_WINDOWS = {
    all: "",
    "30d": "&reldate=30&datetype=edat",
    "90d": "&reldate=90&datetype=edat",
    "2026": "&mindate=2026/01/01&maxdate=2026/12/31&datetype=pdat",
    "2025": "&mindate=2025/01/01&maxdate=2025/12/31&datetype=pdat",
    "2024": "&mindate=2024/01/01&maxdate=2024/12/31&datetype=pdat",
    "2020-2023": "&mindate=2020/01/01&maxdate=2023/12/31&datetype=pdat",
    "2010-2019": "&mindate=2010/01/01&maxdate=2019/12/31&datetype=pdat",
    "pre-2010": "&mindate=1900/01/01&maxdate=2009/12/31&datetype=pdat"
  };

  function sanitizeSearchTerm(raw) {
    let clean = String(raw || "").trim();
    if (!clean) return "";
    // Remove unbalanced quotes to keep PubMed Boolean syntax valid
    const quotes = (clean.match(/"/g) || []).length;
    if (quotes % 2 !== 0) {
      clean = clean.replace(/"/g, "");
    }
    return clean.replace(/[[\]]/g, " ").replace(/\s+/g, " ").trim();
  }

  function buildPubMedQuery(filters = {}) {
    const clauses = [`(${GLOBAL_ORTHO_QUERY})`];

    if (filters.scopeMode === "category" && filters.categoryId && filters.categoryId !== "all") {
      const catQ = CATEGORY_SUBQUERIES[filters.categoryId];
      if (catQ) clauses.push(catQ);
    } else if (filters.scopeMode === "custom-topic" && filters.customTopic) {
      const ct = filters.customTopic;
      if (Array.isArray(ct.categories) && ct.categories.length > 0) {
        const sub = ct.categories.map((cid) => CATEGORY_SUBQUERIES[cid]).filter(Boolean);
        if (sub.length > 0) clauses.push(`(${sub.join(" OR ")})`);
      }
      if (Array.isArray(ct.stages) && ct.stages.length > 0) {
        const sub = ct.stages.map((st) => STAGE_QUERIES[st]).filter(Boolean);
        if (sub.length > 0) clauses.push(`(${sub.join(" OR ")})`);
      }
      if (Array.isArray(ct.mechanics) && ct.mechanics.length > 0) {
        const sub = ct.mechanics.map((m) => MECHANICS_QUERIES[m]).filter(Boolean);
        if (sub.length > 0) clauses.push(`(${sub.join(" OR ")})`);
      }
      if (Array.isArray(ct.includeKeywords) && ct.includeKeywords.length > 0) {
        const kws = ct.includeKeywords
          .map((k) => sanitizeSearchTerm(k))
          .filter(Boolean)
          .map((k) => `"${k}"[All Fields]`);
        if (kws.length > 0) clauses.push(`(${kws.join(" OR ")})`);
      }
      if (Array.isArray(ct.excludeKeywords) && ct.excludeKeywords.length > 0) {
        const exs = ct.excludeKeywords
          .map((k) => sanitizeSearchTerm(k))
          .filter(Boolean)
          .map((k) => `"${k}"[tiab]`);
        if (exs.length > 0) {
          return `${clauses.join(" AND ")} NOT (${exs.join(" OR ")})`;
        }
      }
    }

    if (filters.stage && filters.stage !== "all" && STAGE_QUERIES[filters.stage]) {
      clauses.push(STAGE_QUERIES[filters.stage]);
    }

    if (filters.mechanics && filters.mechanics !== "all" && MECHANICS_QUERIES[filters.mechanics]) {
      clauses.push(MECHANICS_QUERIES[filters.mechanics]);
    }

    if (filters.evidence && filters.evidence !== "all" && EVIDENCE_QUERIES[filters.evidence]) {
      clauses.push(EVIDENCE_QUERIES[filters.evidence]);
    }

    const q = String(filters.searchQuery || "").trim();
    if (q) {
      const pmidMatch = q.match(/^(?:pmid\s*:?\s*)?(\d{6,9})$/i);
      const doiMatch = q.match(/^10\.\d{4,9}\/\S+$/i);
      if (pmidMatch) {
        clauses.push(`${pmidMatch[1]}[uid]`);
      } else if (doiMatch) {
        clauses.push(`"${doiMatch[0]}"[lid]`);
      } else if (filters.smartMode !== false && filters.smartPubMedClause) {
        clauses.push(`(${filters.smartPubMedClause})`);
      } else {
        const safeQ = sanitizeSearchTerm(q);
        if (safeQ) {
          clauses.push(`(${safeQ})`);
        }
      }
    }

    return clauses.join(" AND ");
  }

  function getPubMedSortParam(sortBy) {
    if (sortBy === "pub_date") return "&sort=pub_date";
    if (sortBy === "relevance") return "&sort=relevance";
    return "";
  }

  /**
   * Two-Priority Serialized NCBI Request Pacer (stays safely under 3 req/sec)
   */
  const MIN_INTERVAL_MS = 380;
  const highQueue = [];
  const lowQueue = [];
  let pacerRunning = false;
  let lastRequestAt = 0;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function runFetchWithRetry(url, signal) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    const res = await fetch(url, signal ? { signal } : undefined);
    if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
      await sleep(1200);
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      return fetch(url, signal ? { signal } : undefined);
    }
    return res;
  }

  async function drainQueues() {
    if (pacerRunning) return;
    pacerRunning = true;
    try {
      while (highQueue.length > 0 || lowQueue.length > 0) {
        const job = highQueue.length > 0 ? highQueue.shift() : lowQueue.shift();
        if (!job) continue;

        if (job.signal?.aborted) {
          job.reject(new DOMException("Aborted", "AbortError"));
          continue;
        }

        const elapsed = Date.now() - lastRequestAt;
        if (elapsed < MIN_INTERVAL_MS) {
          await sleep(MIN_INTERVAL_MS - elapsed);
        }

        if (job.signal?.aborted) {
          job.reject(new DOMException("Aborted", "AbortError"));
          continue;
        }

        lastRequestAt = Date.now();
        try {
          const response = await runFetchWithRetry(job.url, job.signal);
          job.resolve(response);
        } catch (err) {
          job.reject(err);
        }
      }
    } finally {
      pacerRunning = false;
    }
  }

  function pacedFetch(url, { priority = "high", signal = null } = {}) {
    return new Promise((resolve, reject) => {
      const task = { url, signal, resolve, reject };
      if (priority === "low") {
        lowQueue.push(task);
      } else {
        highQueue.push(task);
      }
      drainQueues();
    });
  }

  // In-memory 10-minute query cache to avoid redundant round-trips when revisiting filters
  const QUERY_CACHE_TTL_MS = 10 * 60 * 1000;
  const queryCache = new Map();

  function makeQueryKey(filters, yearWindow, sortBy, retstart, retmax) {
    const pubmedSort = sortBy === "pub_date" || sortBy === "relevance" ? sortBy : "newest";
    return JSON.stringify({
      scopeMode: filters.scopeMode || "all",
      categoryId: filters.categoryId || "all",
      customTopicId: filters.customTopic?.id || "",
      stage: filters.stage || "all",
      mechanics: filters.mechanics || "all",
      evidence: filters.evidence || "all",
      searchQuery: (filters.searchQuery || "").trim().toLowerCase(),
      smartMode: filters.smartMode !== false,
      smartClause: (filters.smartPubMedClause || "").trim(),
      yearWindow: yearWindow || "all",
      pubmedSort,
      retstart,
      retmax
    });
  }

  /**
   * Query NCBI PubMed globally across all orthodontic literature worldwide
   */
  async function queryGlobalPubMed({
    filters = {},
    yearWindow = "all",
    sortBy = "newest",
    retstart = 0,
    retmax = 40,
    signal = null,
    bypassCache = false
  } = {}) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("Device is currently offline. Showing locally cached clinical library.");
    }

    const queryKey = makeQueryKey(filters, yearWindow, sortBy, retstart, retmax);
    const cached = queryCache.get(queryKey);
    if (!bypassCache && cached && Date.now() - cached.ts < QUERY_CACHE_TTL_MS) {
      return cached.data;
    }

    let term = buildPubMedQuery(filters);
    const dateParam = YEAR_WINDOWS[yearWindow] || "";
    const sortParam = getPubMedSortParam(sortBy);

    const runEsearch = async (queryTerm) => {
      const searchUrl = `${ES_BASE}/esearch.fcgi?db=pubmed&retmode=json&retstart=${retstart}&retmax=${retmax}${sortParam}${dateParam}&term=${encodeURIComponent(
        queryTerm
      )}`;
      const res = await pacedFetch(searchUrl, { priority: "high", signal });
      if (!res.ok) {
        throw new Error(`PubMed search returned HTTP ${res.status}`);
      }
      const json = await res.json();
      const esr = json?.esearchresult || {};
      return {
        totalCount: parseInt(esr.count || "0", 10) || 0,
        pmids: Array.isArray(esr.idlist) ? esr.idlist : []
      };
    };

    let { totalCount, pmids } = await runEsearch(term);
    let usedBroadFallback = false;

    // Self-healing fallback: if a strict multi-concept smart Boolean returns 0 hits, broaden cleanly
    if (
      totalCount === 0 &&
      retstart === 0 &&
      filters.smartMode !== false &&
      filters.fallbackPubMedClause &&
      filters.fallbackPubMedClause !== filters.smartPubMedClause
    ) {
      const fallbackTerm = buildPubMedQuery({
        ...filters,
        smartPubMedClause: filters.fallbackPubMedClause
      });
      const broadened = await runEsearch(fallbackTerm);
      if (broadened.totalCount > 0) {
        totalCount = broadened.totalCount;
        pmids = broadened.pmids;
        usedBroadFallback = true;
      }
    }

    let articles = [];
    if (pmids.length > 0) {
      const fetchUrl = `${ES_BASE}/efetch.fcgi?db=pubmed&retmode=xml&id=${pmids.join(",")}`;
      const xmlRes = await pacedFetch(fetchUrl, { priority: "high", signal });
      if (!xmlRes.ok) {
        throw new Error(`PubMed fetch returned HTTP ${xmlRes.status}`);
      }
      const xmlText = await xmlRes.text();
      const parsed = window.ORTHO_SYNTHESIZER.parsePubMedXml(xmlText, { enforceOrthoGuard: true });

      // Preserve exact PubMed ranking order when sorting by newest / pub_date / relevance
      const byPmid = new Map(parsed.map((a) => [String(a.pmid), a]));
      articles = pmids.map((id) => byPmid.get(String(id))).filter(Boolean);

      // Ensure explicit active category tag appears on articles returned for that PubMed category query
      if (filters.scopeMode === "category" && filters.categoryId && filters.categoryId !== "all") {
        for (const art of articles) {
          if (!art.categories.includes(filters.categoryId)) {
            art.categories = [filters.categoryId, ...art.categories].slice(0, 3);
          }
        }
      }
    }

    const nextRetstart = retstart + pmids.length;
    const hitPubMedOffsetCap = nextRetstart >= 9960 && totalCount > nextRetstart;
    const hasMore = pmids.length > 0 && nextRetstart < totalCount && nextRetstart < 9960;

    const result = {
      totalCount,
      retstart,
      retmax,
      fetchedRawCount: pmids.length,
      nextRetstart,
      hasMore,
      hitPubMedOffsetCap,
      usedBroadFallback,
      articles,
      queryKey
    };

    queryCache.set(queryKey, { ts: Date.now(), data: result });
    return result;
  }

  /**
   * Backwards-compatible wrapper for targeted category sync
   */
  async function fetchClinicalUpdatesFromPubMed({ categoryId = "all", maxResults = 40 } = {}) {
    const res = await queryGlobalPubMed({
      filters: {
        scopeMode: categoryId && categoryId !== "all" ? "category" : "all",
        categoryId: categoryId || "all"
      },
      retstart: 0,
      retmax: maxResults,
      bypassCache: true
    });
    return res.articles;
  }

  /**
   * Background low-priority hydration of exact worldwide PubMed counts for all 10 categories
   */
  async function hydrateCategoryGlobalCounts({ cachedCounts = {}, onCount } = {}) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const TAX = window.ORTHO_TAXONOMY;
    const ids = ["all", ...(TAX?.CATEGORIES || []).map((c) => c.id)];

    for (const catId of ids) {
      if (typeof cachedCounts[catId] === "number" && cachedCounts[catId] > 0) {
        continue;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) break;

      try {
        const term = buildPubMedQuery({
          scopeMode: catId === "all" ? "all" : "category",
          categoryId: catId
        });
        const countUrl = `${ES_BASE}/esearch.fcgi?db=pubmed&rettype=count&retmode=json&term=${encodeURIComponent(term)}`;
        const res = await pacedFetch(countUrl, { priority: "low" });
        if (!res.ok) continue;
        const json = await res.json();
        const cnt = parseInt(json?.esearchresult?.count || "0", 10);
        if (!Number.isNaN(cnt) && cnt > 0 && typeof onCount === "function") {
          onCount(catId, cnt);
        }
      } catch (_) {
        // Non-blocking background count hydration
      }
    }
  }

  return {
    GLOBAL_ORTHO_QUERY,
    YEAR_WINDOWS,
    buildPubMedQuery,
    queryGlobalPubMed,
    fetchClinicalUpdatesFromPubMed,
    hydrateCategoryGlobalCounts
  };
})();
