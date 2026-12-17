/**
 * OrthoClinical — Offline Clinical Case Synthesizer & Multi-Format File Importer
 *
 * 1. Offline 4-Part Clinical Treatment Summary Generator:
 *    Extracts structured chairside fields from orthodontic abstracts with zero network calls:
 *    - Case & Indication
 *    - Mechanics & Protocol
 *    - Treatment Outcome
 *    - Chairside Clinical Pearl
 *
 * 2. Air-Gapped Knowledge Pack & Reference File Importer:
 *    Parses .json (OrthoClinical Packs), .ris (Zotero / EndNote), .nbib/.txt (PubMed MEDLINE),
 *    and .xml (PubMed XML) 100% client-side offline, enriching with SCImago SJR & Clinical Taxonomy.
 */

window.ORTHO_SYNTHESIZER = (function () {
  function stripHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/<[^>]+>/g, " ")
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function truncateClean(text, maxChars = 270) {
    const clean = stripHtml(text)
      .replace(/^(objective|objectives|aim|aims|purpose|background|introduction|methods|materials and methods|methodology|patients and methods|results|findings|conclusions?|clinical significance|clinical relevance)\s*[:\-–]\s*/i, "")
      .trim();
    if (!clean) return "";
    if (clean.length <= maxChars) return clean;
    const cut = clean.slice(0, maxChars);
    const lastPeriod = cut.lastIndexOf(". ");
    if (lastPeriod > maxChars * 0.58) {
      return cut.slice(0, lastPeriod + 1).trim();
    }
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim() + "…";
  }

  function splitSentences(text) {
    if (!text) return [];
    // Protect common decimal numbers and abbreviations (e.g. "2.5 mm", "p < 0.05", "vs.", "Dr.", "Fig.")
    const protectedText = text
      .replace(/(\d)\.(\d)/g, "$1__DEC__$2")
      .replace(/\b(vs|al|ca|approx|fig|dr|no|vol|st)\./gi, "$1__DOT__");

    return protectedText
      .split(/(?<=[.!?])\s+(?=[A-Z0-9(])/)
      .map((s) => s.replace(/__DEC__/g, ".").replace(/__DOT__/g, ".").trim())
      .filter((s) => s.length > 18);
  }

  /**
   * Deterministic Offline 4-Part Clinical Summary Parser
   */
  function synthesizeClinicalSummary(article) {
    if (
      article &&
      article.clinicalSummary &&
      article.clinicalSummary.caseIndication &&
      article.clinicalSummary.chairsidePearl
    ) {
      return article.clinicalSummary;
    }

    const rawAbs = stripHtml(article?.abstractText || "");
    if (!rawAbs || rawAbs.length < 45) {
      return {
        caseIndication: article?.title || "Clinical orthodontic case reference.",
        mechanicsProtocol: `${article?.evidenceLevel || "Clinical Study"} · ${(article?.mechanics || []).join(", ") || "Orthodontic treatment protocol"}.`,
        treatmentOutcome: "Full abstract not included in citation metadata. Open the full article or add a personal chairside note below.",
        chairsidePearl: "Review full manuscript figures and cephalometric/CBCT tables before applying force protocols."
      };
    }

    // Attempt labeled structured abstract extraction first
    const labelRegex =
      /\b(OBJECTIVES?|AIMS?|PURPOSE|BACKGROUND|INTRODUCTION|MATERIALS?\s+AND\s+METHODS?|PATIENTS?\s+AND\s+METHODS?|METHODS?|STUDY\s+DESIGN|SELECTION\s+CRITERIA|DATA\s+COLLECTION(?:\s+AND\s+ANALYSIS)?|SEARCH\s+METHODS?|RESULTS?|MAIN\s+RESULTS?|FINDINGS?|CONCLUSIONS?|AUTHORS'?\s+CONCLUSIONS?|CLINICAL\s+SIGNIFICANCE|CLINICAL\s+IMPLICATIONS?)\s*:\s*/gi;

    const sections = {};
    const matches = [...rawAbs.matchAll(labelRegex)];

    if (matches.length >= 2) {
      for (let i = 0; i < matches.length; i++) {
        const key = matches[i][1].toUpperCase();
        const start = matches[i].index + matches[i][0].length;
        const end = i + 1 < matches.length ? matches[i + 1].index : rawAbs.length;
        const body = rawAbs.slice(start, end).trim();

        if (/OBJECTIVE|AIM|PURPOSE|BACKGROUND|INTRODUCTION/.test(key)) {
          sections.aim = (sections.aim ? sections.aim + " " : "") + body;
        } else if (/METHOD|DESIGN|CRITERIA|SEARCH|COLLECTION/.test(key)) {
          sections.methods = (sections.methods ? sections.methods + " " : "") + body;
        } else if (/RESULT|FINDING/.test(key)) {
          sections.results = (sections.results ? sections.results + " " : "") + body;
        } else if (/CONCLUSION|CLINICAL/.test(key)) {
          sections.conclusion = (sections.conclusion ? sections.conclusion + " " : "") + body;
        }
      }
    }

    const sentences = splitSentences(rawAbs);

    const aimText =
      sections.aim ||
      sentences.find((s) => /\b(aim\w*|evaluat\w*|compar\w*|investigat\w*|assess\w*|purpose|objective)\b/i.test(s)) ||
      sentences[0] ||
      article.title;

    const methodText =
      sections.methods ||
      sentences.find((s) =>
        /\b(patients?|subjects?|sample|randomized|randomised|allocated|trials?|databases?|cbct|cephalometr\w*|treated with|group\w*)\b/i.test(s)
      ) ||
      sentences[1] ||
      "";

    const resultText =
      sections.results ||
      sentences
        .filter((s) => /\b(mm\b|deg|°|p\s*[<=>]|significant\w*|showed|demonstrated|achieved|mean|reduction|increase\w*)\b/i.test(s))
        .slice(0, 2)
        .join(" ") ||
      sentences[Math.floor(sentences.length / 2)] ||
      "";

    const pearlText =
      sections.conclusion ||
      sentences[sentences.length - 1] ||
      resultText;

    return {
      caseIndication: truncateClean(aimText, 245),
      mechanicsProtocol: truncateClean(methodText, 265) || "Peer-reviewed clinical orthodontic methodology.",
      treatmentOutcome: truncateClean(resultText, 285) || "Quantified outcomes reported in full text.",
      chairsidePearl: truncateClean(pearlText, 265)
    };
  }

  const LANGUAGE_NAMES = {
    ger: "German",
    deu: "German",
    jpn: "Japanese",
    fre: "French",
    fra: "French",
    chi: "Chinese",
    zho: "Chinese",
    por: "Portuguese",
    spa: "Spanish",
    kor: "Korean",
    ita: "Italian",
    tur: "Turkish",
    rus: "Russian",
    pol: "Polish",
    ara: "Arabic",
    dut: "Dutch",
    nld: "Dutch",
    swe: "Swedish"
  };

  const ORTHO_JOURNAL_RE =
    /\b(orthod\w*|kieferorthop\w*|ortodonc\w*|dentofacial\s+orthop\w*)\b/i;

  const ORTHO_CORE_RE =
    /\b(orthodont\w*|kieferorthop\w*|ortodonc\w*|dentofacial\s+orthop\w*|malocclusion\w*|clear\s+aligner\w*|invisalign|archwire\w*|palatal\s+expansion|maxillary\s+expansion|marpe\b|sarpe\b|maxillary\s+protraction|twin[\s-]block|herbst|forsus|bionator|activator\s+appliance|cephalometr\w*|cephalogram\w*|orthognathic\w*|tooth\s+movement|fixed\s+retainer\w*|orthodontic\s+retainer\w*|hawley\s+retainer|palatally\s+displaced\s+canine\w*|impacted\s+(?:maxillary\s+|mandibular\s+)?canine\w*|canine\s+impaction|canine\s+traction|infrazygomatic|buccal\s+shelf|miniscrew\w*|mini-implant\w*|temporary\s+anchorage|skeletal\s+anchorage|self-ligating|anterior\s+open\s+bite|posterior\s+crossbite|anterior\s+crossbite|overjet|overbite|cervical\s+vertebral\s+maturation|premaxillary\s+setback|alveolar\s+cleft)\b/i;

  const HARD_EXCLUDE_RE =
    /\b(death\s+mask\w*|autopsy|post-mortem|postmortem|cadaver\s+identification|forensic\s+anthropolog\w*|forensic\s+science\w*|veterinary|equine|bovine|feline|lagomorph|ferret|canine\s+distemper|dog\s+breed\w*|dahl\s+concept)\b/i;

  /**
   * Strict orthodontic relevance verifier so every displayed PubMed record
   * is genuinely related to orthodontics / dentofacial orthopedics.
   */
  function isOrthodonticRelevant(raw) {
    if (!raw) return false;
    const journal = stripHtml(raw.journalFullTitle || raw.journalTitle || raw.journal || "");
    const text = stripHtml(
      [
        raw.title || "",
        raw.abstractText || raw.abstract || "",
        ...(Array.isArray(raw.keywords) ? raw.keywords : []),
        ...(Array.isArray(raw.meshTerms) ? raw.meshTerms : [])
      ].join(" ")
    );

    if (HARD_EXCLUDE_RE.test(text) && !/\borthodont/i.test(text)) {
      return false;
    }

    if (ORTHO_JOURNAL_RE.test(journal)) return true;
    return ORTHO_CORE_RE.test(text);
  }

  /**
   * Normalize any raw record into a complete OrthoClinical Article Schema
   */
  function normalizeClinicalRecord(raw, sourceLabel = "Offline Pack") {
    const TAX = window.ORTHO_TAXONOMY;
    const SJR = window.ORTHO_SJR_DB;

    const title = stripHtml(raw.title || "Untitled Clinical Study").replace(/\.$/, "");
    const abstractText = stripHtml(raw.abstractText || raw.abstract || "");
    const rawJournal = stripHtml(raw.journalFullTitle || raw.journalTitle || raw.journal || "Orthodontic Journal");
    const issn = (raw.issn || "").trim();
    const eissn = (raw.eissn || "").trim();
    const keywords = Array.isArray(raw.keywords) ? raw.keywords.map(stripHtml).filter(Boolean).slice(0, 10) : [];
    const meshTerms = Array.isArray(raw.meshTerms) ? raw.meshTerms.map(stripHtml).filter(Boolean).slice(0, 12) : [];
    const combinedTaxonomyContext = `${abstractText} ${meshTerms.join(" ")}`.trim();

    const jm = SJR.lookupJournal({
      journalTitle: rawJournal,
      issn,
      eissn,
      isPreprint: Boolean(raw.isPreprint)
    });

    const pmid = raw.pmid ? String(raw.pmid).trim() : "";
    const pmcid = raw.pmcid ? String(raw.pmcid).trim() : "";
    const doi = raw.doi ? String(raw.doi).replace(/^https?:\/\/doi\.org\//i, "").trim() : "";
    const id =
      raw.id ||
      (pmid ? `pmid_${pmid}` : "") ||
      (doi ? `doi_${doi.replace(/[^a-zA-Z0-9]/g, "_")}` : "") ||
      `local_${title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 36)}_${Date.now().toString(36)}`;

    const categories =
      Array.isArray(raw.categories) && raw.categories.length > 0
        ? raw.categories
        : TAX.classifyCategories(title, abstractText, [...keywords, ...meshTerms], raw.primaryCategory || null);

    const patientStages =
      Array.isArray(raw.patientStages) && raw.patientStages.length > 0
        ? raw.patientStages
        : TAX.classifyPatientStages(title, combinedTaxonomyContext);

    const mechanics =
      Array.isArray(raw.mechanics) && raw.mechanics.length > 0
        ? raw.mechanics
        : TAX.classifyMechanics(title, combinedTaxonomyContext);

    const evidenceLevel =
      raw.evidenceLevel || TAX.classifyEvidenceLevel(raw.pubTypes || [raw.studyType || ""], title, abstractText);

    const pubDate = raw.pubDate || (raw.pubYear ? `${raw.pubYear}-01-01` : new Date().toISOString().slice(0, 10));
    const pubYear = (pubDate.match(/^(\d{4})/) || [])[1] || String(new Date().getFullYear());

    const doiUrl = doi ? `https://doi.org/${doi}` : "";
    const pmcUrl = pmcid ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/` : "";
    const primaryUrl =
      raw.primaryUrl ||
      (pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : "") ||
      doiUrl ||
      "#offline-record";

    const languageCode = (raw.languageCode || "eng").toLowerCase();
    const languageLabel =
      raw.languageLabel !== undefined
        ? raw.languageLabel
        : languageCode && languageCode !== "eng"
        ? LANGUAGE_NAMES[languageCode] || languageCode.toUpperCase()
        : "";

    const record = {
      id,
      pmid,
      pmcid,
      doi,
      doiUrl,
      pmcUrl,
      title,
      authors: stripHtml(raw.authors || raw.authorString || "Clinical Orthodontics Authors"),
      affiliation: stripHtml(raw.affiliation || "").slice(0, 180),
      journalTitle: jm.shortTitle || SJR.cleanDisplayJournalTitle(rawJournal),
      journalFullTitle: jm.fullTitle || rawJournal,
      issn: jm.issn || issn || eissn,
      eissn,
      pubDate,
      pubYear,
      quartile: raw.isClinicalProtocol ? "Protocol" : jm.quartile,
      journalMetrics: jm,
      categories,
      patientStages,
      mechanics,
      evidenceLevel,
      keywords,
      meshTerms,
      languageCode,
      languageLabel,
      hasAbstract: abstractText.length >= 45,
      abstractText,
      primaryUrl,
      isOpenAccess: Boolean(raw.isOpenAccess || pmcid),
      sourceOrigin: raw.sourceOrigin || sourceLabel,
      addedAt: raw.addedAt || new Date().toISOString()
    };

    record.clinicalSummary = synthesizeClinicalSummary({
      ...record,
      clinicalSummary: raw.clinicalSummary
    });

    return record;
  }

  /**
   * Parse RIS (.ris) files from Zotero / EndNote / Mendeley offline
   */
  function parseRisText(text) {
    const entries = text.split(/\nER\s*-\s*/);
    const results = [];

    for (const block of entries) {
      const lines = block.split(/\r?\n/);
      let title = "";
      let journal = "";
      let issn = "";
      let doi = "";
      let abstractText = "";
      let pubYear = "";
      let pubDate = "";
      const authors = [];
      const keywords = [];

      for (const line of lines) {
        const m = line.match(/^([A-Z0-9]{2})\s*-\s*(.+)$/);
        if (!m) continue;
        const tag = m[1];
        const val = m[2].trim();

        if (tag === "TI" || tag === "T1") title = title || val;
        else if (tag === "JO" || tag === "T2" || tag === "JF" || tag === "JA") journal = journal || val;
        else if (tag === "SN") issn = issn || val;
        else if (tag === "DO") doi = doi || val;
        else if (tag === "AB" || tag === "N2") abstractText += (abstractText ? " " : "") + val;
        else if (tag === "AU" || tag === "A1") authors.push(val);
        else if (tag === "KW") keywords.push(val);
        else if (tag === "PY" || tag === "Y1") {
          const ym = val.match(/(\d{4})/);
          if (ym) pubYear = ym[1];
        } else if (tag === "DA") {
          const dm = val.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
          if (dm) {
            pubDate = `${dm[1]}-${dm[2].padStart(2, "0")}-${dm[3].padStart(2, "0")}`;
          }
        }
      }

      if (title) {
        results.push(
          normalizeClinicalRecord(
            {
              title,
              journalFullTitle: journal || "Orthodontic Journal",
              issn,
              doi,
              abstractText,
              authors: authors.slice(0, 8).join(", "),
              keywords,
              pubYear,
              pubDate: pubDate || (pubYear ? `${pubYear}-01-01` : "")
            },
            "RIS Import"
          )
        );
      }
    }
    return results;
  }

  /**
   * Parse PubMed MEDLINE (.nbib / .txt) exports offline
   */
  function parseNbibText(text) {
    const records = text.split(/\r?\n\r?\n+(?=PMID-)/);
    const results = [];

    for (const block of records) {
      if (!/TI\s*-/.test(block)) continue;
      // Unfold multi-line continuations
      const unfolded = block.replace(/\r?\n\s{5,}/g, " ");
      const lines = unfolded.split(/\r?\n/);

      let pmid = "";
      let title = "";
      let journal = "";
      let issn = "";
      let doi = "";
      let abstractText = "";
      let pubDate = "";
      const authors = [];
      const pubTypes = [];

      for (const line of lines) {
        const m = line.match(/^([A-Z]{2,4})\s*-\s*(.+)$/);
        if (!m) continue;
        const tag = m[1];
        const val = m[2].trim();

        if (tag === "PMID") pmid = val;
        else if (tag === "TI") title = val;
        else if (tag === "JT" || tag === "TA") journal = tag === "JT" ? val : journal || val;
        else if (tag === "IS") {
          const im = val.match(/(\d{4}-\d{3}[\dX])/i);
          if (im && !issn) issn = im[1];
        } else if (tag === "LID" || tag === "AID") {
          if (/\[doi\]/i.test(val)) {
            doi = val.replace(/\s*\[doi\].*$/i, "").trim();
          }
        } else if (tag === "AB") abstractText += (abstractText ? " " : "") + val;
        else if (tag === "AU") authors.push(val);
        else if (tag === "PT") pubTypes.push(val);
        else if (tag === "DP" && !pubDate) {
          const ym = val.match(/(\d{4})/);
          if (ym) pubDate = `${ym[1]}-01-01`;
        }
      }

      if (title) {
        results.push(
          normalizeClinicalRecord(
            {
              pmid,
              doi,
              title,
              journalFullTitle: journal,
              issn,
              abstractText,
              authors: authors.slice(0, 8).join(", "),
              pubTypes,
              pubDate
            },
            "PubMed NBIB Import"
          )
        );
      }
    }
    return results;
  }

  /**
   * Parse PubMed XML (.xml) worldwide — supports translated/non-English titles,
   * OtherAbstracts, collective authors, MeSH descriptors, keywords, affiliations, PMCID,
   * Entrez/ArticleDate/MedlineDate resolution, and strict orthodontic relevance filtering.
   */
  function parsePubMedXml(xmlText, options = {}) {
    const enforceOrthoGuard = options.enforceOrthoGuard !== false;
    const articles = [];
    const blocks = xmlText.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g) || [];
    const monthMap = {
      jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
      jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12"
    };

    const pad2 = (v) => {
      const n = parseInt(v, 10);
      return Number.isNaN(n) ? "01" : String(n).padStart(2, "0");
    };
    const normMonth = (m) => (/^\d+$/.test(m) ? pad2(m) : monthMap[m.toLowerCase().slice(0, 3)] || "01");

    for (const block of blocks) {
      const pmid = ((block.match(/<MedlineCitation[^>]*>[\s\S]*?<PMID[^>]*>(\d+)<\/PMID>/) || [])[1] || "").trim();
      let title = stripHtml((block.match(/<ArticleTitle[^>]*>([\s\S]*?)<\/ArticleTitle>/) || [])[1] || "").replace(/\.$/, "");
      if (!title) {
        title = stripHtml((block.match(/<VernacularTitle[^>]*>([\s\S]*?)<\/VernacularTitle>/) || [])[1] || "").replace(/\.$/, "");
      }
      if (!title) continue;

      const journal = stripHtml((block.match(/<Journal>[\s\S]*?<Title>([\s\S]*?)<\/Title>/) || [])[1] || "Academic Journal");
      const issn = ((block.match(/<ISSN IssnType="Print">([^<]+)<\/ISSN>/) || [])[1] || (block.match(/<ISSNLinking>([^<]+)<\/ISSNLinking>/) || [])[1] || "").trim();
      const eissn = ((block.match(/<ISSN IssnType="Electronic">([^<]+)<\/ISSN>/) || [])[1] || "").trim();
      const doi = ((block.match(/<ArticleId IdType="doi">([^<]+)<\/ArticleId>/) || [])[1] || "").trim();
      const pmcid = ((block.match(/<ArticleId IdType="pmc">([^<]+)<\/ArticleId>/) || [])[1] || "").trim();

      const absParts = [];
      const absBlock = (block.match(/<Abstract>([\s\S]*?)<\/Abstract>/) || [])[1] || "";
      const absRe = /<AbstractText(?:\s+[^>]*?Label="([^"]*)")?[^>]*>([\s\S]*?)<\/AbstractText>/g;
      let am;
      while ((am = absRe.exec(absBlock)) !== null) {
        const lbl = stripHtml(am[1] || "");
        const txt = stripHtml(am[2] || "");
        if (txt) absParts.push(lbl ? `${lbl}: ${txt}` : txt);
      }
      if (absParts.length === 0) {
        const otherAbsBlock = (block.match(/<OtherAbstract[^>]*>([\s\S]*?)<\/OtherAbstract>/) || [])[1] || "";
        absRe.lastIndex = 0;
        while ((am = absRe.exec(otherAbsBlock)) !== null) {
          const lbl = stripHtml(am[1] || "");
          const txt = stripHtml(am[2] || "");
          if (txt) absParts.push(lbl ? `${lbl}: ${txt}` : txt);
        }
      }

      const authors = [];
      const authBlocks = block.match(/<Author\b[^>]*>[\s\S]*?<\/Author>/g) || [];
      for (const ab of authBlocks) {
        const last = stripHtml((ab.match(/<LastName>([\s\S]*?)<\/LastName>/) || [])[1] || "");
        const init = stripHtml((ab.match(/<Initials>([\s\S]*?)<\/Initials>/) || [])[1] || "");
        const collective = stripHtml((ab.match(/<CollectiveName>([\s\S]*?)<\/CollectiveName>/) || [])[1] || "");
        if (last) authors.push(`${last} ${init}`.trim());
        else if (collective) authors.push(collective);
      }

      const affiliation = stripHtml((block.match(/<Affiliation>([\s\S]*?)<\/Affiliation>/) || [])[1] || "").slice(0, 180);
      const languageCode = ((block.match(/<Language>([^<]+)<\/Language>/) || [])[1] || "eng").trim().toLowerCase();
      const languageLabel =
        languageCode && languageCode !== "eng" ? LANGUAGE_NAMES[languageCode] || languageCode.toUpperCase() : "";

      const pubTypes = [];
      const ptRe = /<PublicationType[^>]*>([\s\S]*?)<\/PublicationType>/g;
      let ptm;
      while ((ptm = ptRe.exec(block)) !== null) pubTypes.push(stripHtml(ptm[1]));

      const keywords = [];
      const kwRe = /<Keyword[^>]*>([\s\S]*?)<\/Keyword>/g;
      let kwm;
      while ((kwm = kwRe.exec(block)) !== null) {
        const k = stripHtml(kwm[1]);
        if (k) keywords.push(k);
      }

      const meshTerms = [];
      const meshRe = /<DescriptorName[^>]*>([\s\S]*?)<\/DescriptorName>/g;
      let mhm;
      while ((mhm = meshRe.exec(block)) !== null) {
        const mh = stripHtml(mhm[1]);
        if (mh) meshTerms.push(mh);
      }

      const extractHistoryDate = (statusName) => {
        const re = new RegExp(
          `<PubMedPubDate PubStatus="${statusName}">[\\s\\S]*?<Year>(\\d{4})<\\/Year>[\\s\\S]*?<Month>([^<]+)<\\/Month>[\\s\\S]*?<Day>([^<]+)<\\/Day>`,
          "i"
        );
        const hm = block.match(re);
        return hm ? `${hm[1]}-${normMonth(hm[2])}-${pad2(hm[3])}` : "";
      };

      const entrezDate =
        extractHistoryDate("entrez") || extractHistoryDate("pubmed") || extractHistoryDate("medline");

      const eDateMatch = block.match(
        /<ArticleDate[^>]*>[\s\S]*?<Year>(\d{4})<\/Year>[\s\S]*?<Month>([^<]+)<\/Month>[\s\S]*?<Day>([^<]+)<\/Day>/
      );
      const articleDate = eDateMatch
        ? `${eDateMatch[1]}-${normMonth(eDateMatch[2])}-${pad2(eDateMatch[3])}`
        : "";

      const medlineDateYear = ((block.match(/<JournalIssue[^>]*>[\s\S]*?<MedlineDate>[\s\S]*?(\d{4})[\s\S]*?<\/MedlineDate>/) || [])[1]) || "";
      const jYear =
        ((block.match(/<JournalIssue[^>]*>[\s\S]*?<PubDate>[\s\S]*?<Year>(\d{4})<\/Year>/) || [])[1]) ||
        medlineDateYear ||
        (entrezDate ? entrezDate.slice(0, 4) : String(new Date().getFullYear()));
      const jMonthRaw = ((block.match(/<JournalIssue[^>]*>[\s\S]*?<PubDate>[\s\S]*?<Month>([^<]+)<\/Month>/) || [])[1] || "01").trim();
      const jDayRaw = ((block.match(/<JournalIssue[^>]*>[\s\S]*?<PubDate>[\s\S]*?<Day>([^<]+)<\/Day>/) || [])[1] || "01").trim();
      const journalDate = `${jYear}-${normMonth(jMonthRaw)}-${pad2(jDayRaw)}`;

      let pubDate = journalDate;
      if (articleDate) {
        pubDate = articleDate;
      } else if (entrezDate && Math.abs(Number(entrezDate.slice(0, 4)) - Number(jYear)) <= 1) {
        pubDate = entrezDate;
      }

      const rawObj = {
        pmid,
        pmcid,
        doi,
        title,
        journalFullTitle: journal,
        issn,
        eissn,
        abstractText: absParts.join(" "),
        authors: authors.slice(0, 8).join(", "),
        affiliation,
        languageCode,
        languageLabel,
        keywords,
        meshTerms,
        pubTypes,
        pubDate,
        pubYear: jYear,
        isOpenAccess: Boolean(pmcid)
      };

      if (enforceOrthoGuard && !isOrthodonticRelevant(rawObj)) {
        continue;
      }

      articles.push(normalizeClinicalRecord(rawObj, "NCBI PubMed Live"));
    }

    return articles;
  }

  /**
   * Auto-detect and parse any imported offline file (.json, .ris, .nbib, .txt, .xml)
   */
  function parseImportedFile(filename, rawText) {
    const ext = (filename || "").split(".").pop().toLowerCase();
    const trimmed = (rawText || "").trim();

    if (ext === "json" || trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.articles)
        ? parsed.articles
        : [];
      const customTopics = Array.isArray(parsed.customTopics) ? parsed.customTopics : [];
      const notes = parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {};
      return {
        articles: arr.map((item) => normalizeClinicalRecord(item, "Offline JSON Pack")),
        customTopics,
        notes
      };
    }

    if (ext === "xml" || /<PubmedArticle>/i.test(trimmed)) {
      return { articles: parsePubMedXml(trimmed), customTopics: [], notes: {} };
    }

    if (ext === "ris" || /^TY\s*-/m.test(trimmed)) {
      return { articles: parseRisText(trimmed), customTopics: [], notes: {} };
    }

    if (ext === "nbib" || /^PMID-\s*\d+/m.test(trimmed)) {
      return { articles: parseNbibText(trimmed), customTopics: [], notes: {} };
    }

    throw new Error("Unsupported file format. Please import .json, .ris, .nbib, or PubMed .xml files.");
  }

  return {
    stripHtml,
    isOrthodonticRelevant,
    synthesizeClinicalSummary,
    normalizeClinicalRecord,
    parsePubMedXml,
    parseRisText,
    parseNbibText,
    parseImportedFile
  };
})();
