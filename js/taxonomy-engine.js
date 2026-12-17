/**
 * OrthoClinical — Clinical Orthodontics Taxonomy & Reader-Defined Topic Engine
 *
 * Powers:
 * 1. 10 Core Clinical Orthodontic Categories (with clinical descriptions, sub-problems, and auto-tagging regexes)
 * 2. Chairside Case Facets (Patient Growth Stage, Treatment Mechanics, Evidence Level)
 * 3. Reader-Defined Custom Topics ("Define Your Topic") — combines categories, case facets,
 *    inclusion keywords, and exclusion terms so visitors can build persistent clinical lenses.
 */

window.ORTHO_TAXONOMY = (function () {
  const CATEGORIES = [
    {
      id: "class-ii",
      label: "Class II Malocclusion",
      shortLabel: "Class II",
      subtitle: "Functional appliances, mandibular advancement, molar distalization & camouflage",
      icon: "class-ii",
      regex: /\b(class ii\b|class 2\b|twin[\s-]?block|herbst|forsus|mandibular advancement|mandibular retrognath\w*|maxillary molar distaliz\w*|arch distaliz\w*|overjet|bionator|marA\b|class ii elastics)\b/i
    },
    {
      id: "class-iii",
      label: "Class III & Protraction",
      shortLabel: "Class III",
      subtitle: "Facemask, BAMP bone-anchored protraction, Alt-RAMEC & Class III camouflage",
      icon: "class-iii",
      regex: /\b(class iii\b|class 3\b|maxillary protraction|facemask|face mask|reverse[\s-]?pull|bamp\b|mentoplate|alt-ramec|anterior crossbite|mandibular prognath\w*|skeletal class iii)\b/i
    },
    {
      id: "vertical",
      label: "Vertical Control (Open & Deep Bite)",
      shortLabel: "Open / Deep Bite",
      subtitle: "Molar intrusion, hyperdivergent control, anterior open bite & deep overbite leveling",
      icon: "vertical",
      regex: /\b(open[\s-]?bite|deep[\s-]?bite|molar intrusion|posterior intrusion|anterior intrusion|intrusion arch|bite[\s-]?turbo\w*|bite[\s-]?block\w*|hyperdivergen\w*|hypodivergen\w*|vertical dimension|vertical control|curve of spee|overbite)\b/i
    },
    {
      id: "transverse",
      label: "Transverse & Maxillary Expansion",
      shortLabel: "Expansion & MARPE",
      subtitle: "RPE, MARPE/MSE skeletal expansion, SARPE, midpalatal suture & posterior crossbite",
      icon: "transverse",
      regex: /\b(marpe\b|sarpe\b|rpe\b|sme\b|rapid palatal expansion|rapid maxillary expansion|maxillary expansion|palatal expansion|midpalatal suture|posterior crossbite|hyrax|transverse discrepancy|maxillary constriction|miniscrew-assisted rapid)\b/i
    },
    {
      id: "impactions",
      label: "Impacted Canines & Eruption",
      shortLabel: "Impacted Canines",
      subtitle: "Palatal vs buccal exposure, surgical-orthodontic traction, cantilever mechanics & resorption",
      icon: "impactions",
      regex: /\b(impacted canine\w*|impacted maxillary canine\w*|palatally displaced canine\w*|pdc\b|ectopic canine\w*|impacted tooth|impacted teeth|tooth impaction|surgical exposure|closed eruption|open exposure|canine traction|transmigrated)\b/i
    },
    {
      id: "aligners",
      label: "Clear Aligner Biomechanics",
      shortLabel: "Clear Aligners",
      subtitle: "Staging, attachment geometry, torque/rotation predictability & extraction space closure",
      icon: "aligners",
      regex: /\b(clear aligner\w*|invisalign|aligner therapy|aligner biomechanics|attachment\w*|thermoformed aligner\w*|direct[\s-]?printed aligner\w*|aligner staging|overcorrection|refinement\w*)\b/i
    },
    {
      id: "tads",
      label: "TADs & Skeletal Anchorage",
      shortLabel: "TADs & Anchorage",
      subtitle: "Infrazygomatic crest, buccal shelf, palatal miniscrews, en-masse retraction & stability",
      icon: "tads",
      regex: /\b(miniscrew\w*|mini-implant\w*|mini[\s-]?screw\w*|temporary anchorage device\w*|tads?\b|skeletal anchorage|infrazygomatic|izc\b|buccal shelf|palatal implant\w*|miniplate\w*|bone-anchored|en[\s-]?masse retraction)\b/i
    },
    {
      id: "fixed-mechanics",
      label: "Fixed Appliances & Archwires",
      shortLabel: "Fixed Mechanics",
      subtitle: "Self-ligating vs conventional brackets, archwire sequence, sliding mechanics & torque",
      icon: "fixed",
      regex: /\b(fixed appliance\w*|self-ligating|conventional bracket\w*|archwire\w*|nickel-titanium|niti\b|stainless steel wire|sliding mechanics|space closure|friction|torque expression|lingual orthodont\w*|bracket bonding|cantilever)\b/i
    },
    {
      id: "interdisciplinary",
      label: "Orthognathic & Interdisciplinary",
      shortLabel: "Surgery & Perio/Airway",
      subtitle: "Surgery-first protocols, bimaxillary osteotomy, perio-ortho, sleep apnea & TMJ",
      icon: "interdisciplinary",
      regex: /\b(orthognathic|surgery-first|le fort|bsso\b|bilateral sagittal split|bimaxillary|decompensation|periodontal|gingival recession|alveolar bone|corticotomy|piezocision|sleep apnea|osa\b|upper airway|temporomandibular|tmj\b|tmd\b|cleft)\b/i
    },
    {
      id: "retention-safety",
      label: "Retention, Stability & Tissue Safety",
      shortLabel: "Retention & Safety",
      subtitle: "CAD/CAM & bonded retainers, vacuum-formed retention, relapse, root resorption & WSL",
      icon: "retention",
      regex: /\b(retainer\w*|orthodontic retention|fixed retention|vacuum-formed|hawley|relapse|long-term stability|post-treatment stability|white spot lesion\w*|wsl\b|enamel demineral\w*|root resorption|earr\b|external apical root)\b/i
    }
  ];

  const PATIENT_STAGES = [
    {
      id: "Growing / Mixed Dentition",
      shortLabel: "Growing / Mixed",
      regex: /\b(mixed dentition|early treatment|interceptive|prepubertal|children|pediatric|paediatric|growing patient\w*|juvenile|7[\s-]to[\s-]11|8[\s-]to[\s-]12|cervical vertebral maturation|cs1|cs2|cs3)\b/i
    },
    {
      id: "Adolescent",
      shortLabel: "Adolescent",
      regex: /\b(adolescen\w*|teen\w*|pubertal|12[\s-]to[\s-]17|young patient\w*|permanent dentition)\b/i
    },
    {
      id: "Adult / Non-Growing",
      shortLabel: "Adult / Non-Growing",
      regex: /\b(adult\w*|non-growing|nongrowing|skeletally mature|mature patient\w*|post-pubertal|cs5|cs6|18[\s-]years and older)\b/i
    }
  ];

  const MECHANICS_TYPES = [
    {
      id: "Fixed Appliances",
      regex: /\b(fixed appliance\w*|bracket\w*|archwire\w*|self-ligating|sliding mechanics|edgewise|mbt\b|roth\b|lingual appliance|cantilever)\b/i
    },
    {
      id: "Clear Aligners",
      regex: /\b(clear aligner\w*|invisalign|aligner\w*|attachment\w*)\b/i
    },
    {
      id: "TADs / Skeletal Anchorage",
      regex: /\b(miniscrew\w*|mini-implant\w*|temporary anchorage|tads?\b|skeletal anchorage|infrazygomatic|buccal shelf|miniplate\w*|mentoplate|marpe\b|bone-anchored)\b/i
    },
    {
      id: "Orthopedic / Functional",
      regex: /\b(twin[\s-]?block|herbst|forsus|facemask|face mask|protraction|rapid palatal expansion|rapid maxillary expansion|hyrax|functional appliance\w*|bionator|activator)\b/i
    },
    {
      id: "Surgical / Interdisciplinary",
      regex: /\b(orthognathic|surgery-first|osteotomy|le fort|bsso\b|sarpe\b|surgical exposure|corticotomy|piezocision|periodontal)\b/i
    },
    {
      id: "Retention / Preventive",
      regex: /\b(retainer\w*|retention|vacuum-formed|hawley|fluoride|remineral\w*|white spot)\b/i
    }
  ];

  const EVIDENCE_LEVELS = [
    { id: "Guideline / Meta-Analysis", rank: 1, shortLabel: "Meta-Analysis" },
    { id: "Systematic Review", rank: 2, shortLabel: "Systematic Review" },
    { id: "Randomized Trial (RCT)", rank: 3, shortLabel: "RCT" },
    { id: "Clinical Cohort / Comparative", rank: 4, shortLabel: "Clinical Study" },
    { id: "Case Protocol", rank: 5, shortLabel: "Case Protocol" }
  ];

  const CUSTOM_TOPIC_COLORS = [
    { id: "vermilion", label: "Ligature Vermilion", hex: "#CF3512" },
    { id: "emerald", label: "Clinical Emerald", hex: "#1B6B47" },
    { id: "cobalt", label: "Cephalometric Blue", hex: "#28559A" },
    { id: "amber", label: "Ochre Gold", hex: "#94600A" },
    { id: "plum", label: "Archival Plum", hex: "#6B3278" }
  ];

  // Starter example custom topics so first-time visitors immediately see how custom topics work
  const DEFAULT_CUSTOM_TOPICS = [
    {
      id: "preset_adult_openbite",
      name: "Adult Open Bite & Molar Intrusion",
      description: "Non-growing anterior open bite closure via miniscrew intrusion or clear aligner vertical control",
      color: "emerald",
      categories: ["vertical"],
      stages: ["Adult / Non-Growing"],
      mechanics: [],
      includeKeywords: ["open bite", "intrusion", "vertical"],
      excludeKeywords: []
    },
    {
      id: "preset_marpe_skeletal",
      name: "Skeletal MARPE & Transverse",
      description: "Miniscrew-assisted palatal expansion in late adolescents and adults",
      color: "cobalt",
      categories: ["transverse", "tads"],
      stages: [],
      mechanics: ["TADs / Skeletal Anchorage"],
      includeKeywords: ["MARPE", "expansion", "suture", "miniscrew"],
      excludeKeywords: []
    }
  ];

  const categoryMap = new Map(CATEGORIES.map((c) => [c.id, c]));

  function getCategoryById(id) {
    return categoryMap.get(id) || null;
  }

  function classifyCategories(title, abstractText, keywords = [], explicitPrimary = null) {
    const combined = `${title || ""} ${abstractText || ""} ${(keywords || []).join(" ")}`;
    const matched = [];
    if (explicitPrimary && categoryMap.has(explicitPrimary)) {
      matched.push(explicitPrimary);
    }
    for (const cat of CATEGORIES) {
      if (!matched.includes(cat.id) && cat.regex.test(combined)) {
        matched.push(cat.id);
      }
    }
    if (matched.length === 0) {
      matched.push("fixed-mechanics");
    }
    return matched.slice(0, 3);
  }

  function classifyPatientStages(title, abstractText) {
    const combined = `${title || ""} ${abstractText || ""}`;
    const matched = [];
    for (const st of PATIENT_STAGES) {
      if (st.regex.test(combined)) {
        matched.push(st.id);
      }
    }
    if (matched.length === 0) {
      // Infer sensible default from clinical context
      if (/\b(twin[\s-]?block|facemask|interceptive|early|mixed dentition|protraction)\b/i.test(combined)) {
        matched.push("Growing / Mixed Dentition");
      } else if (/\b(orthognathic|marpe|sarpe|adult)\b/i.test(combined)) {
        matched.push("Adult / Non-Growing");
      } else {
        matched.push("Adolescent");
      }
    }
    return matched;
  }

  function classifyMechanics(title, abstractText) {
    const combined = `${title || ""} ${abstractText || ""}`;
    const matched = [];
    for (const m of MECHANICS_TYPES) {
      if (m.regex.test(combined)) {
        matched.push(m.id);
      }
    }
    if (matched.length === 0) {
      matched.push("Fixed Appliances");
    }
    return matched.slice(0, 3);
  }

  function classifyEvidenceLevel(rawPubTypes = [], title = "", abstractText = "") {
    const combined = `${(rawPubTypes || []).join(" ")} ${title}`.toLowerCase();
    const abs = (abstractText || "").toLowerCase();

    if (/meta-analysis|consensus|practice guideline|guideline/.test(combined) || /meta-analysis/.test(abs)) {
      return "Guideline / Meta-Analysis";
    }
    if (/systematic review|scoping review/.test(combined) || /systematic review/.test(abs)) {
      return "Systematic Review";
    }
    if (
      /randomized controlled trial|randomised controlled trial|clinical trial|\brct\b/.test(combined) ||
      /randomized controlled trial|randomised controlled trial|randomly allocated|two-arm parallel/.test(abs)
    ) {
      return "Randomized Trial (RCT)";
    }
    if (/protocol|case report|case series/.test(combined)) {
      return "Case Protocol";
    }
    return "Clinical Cohort / Comparative";
  }

  function getEvidenceRank(level) {
    const found = EVIDENCE_LEVELS.find((e) => e.id === level);
    return found ? found.rank : 4;
  }

  /**
   * Evaluates whether an article matches a Reader-Defined Custom Topic
   */
  function matchesCustomTopic(article, topic) {
    if (!article || !topic) return false;

    const hay = `${article.title || ""} ${article.abstractText || ""} ${
      article.clinicalSummary?.caseIndication || ""
    } ${article.clinicalSummary?.mechanicsProtocol || ""} ${
      article.clinicalSummary?.chairsidePearl || ""
    } ${(article.categories || []).join(" ")}`.toLowerCase();

    // 1. Exclusion keywords strictly disqualify
    if (Array.isArray(topic.excludeKeywords) && topic.excludeKeywords.length > 0) {
      for (const ex of topic.excludeKeywords) {
        const cleanEx = String(ex || "").trim().toLowerCase();
        if (cleanEx && hay.includes(cleanEx)) return false;
      }
    }

    // 2. Category match (if categories specified, article must match at least one OR match an include keyword)
    const hasCats = Array.isArray(topic.categories) && topic.categories.length > 0;
    const catHit = hasCats
      ? (article.categories || []).some((c) => topic.categories.includes(c))
      : true;

    // 3. Stage match (if specified, article must overlap)
    const hasStages = Array.isArray(topic.stages) && topic.stages.length > 0;
    const stageHit = hasStages
      ? (article.patientStages || []).some((s) => topic.stages.includes(s))
      : true;

    // 4. Mechanics match (if specified, article must overlap)
    const hasMechs = Array.isArray(topic.mechanics) && topic.mechanics.length > 0;
    const mechHit = hasMechs
      ? (article.mechanics || []).some((m) => topic.mechanics.includes(m))
      : true;

    // 5. Inclusion keywords (if specified, at least one keyword phrase must appear if categories also matched,
    //    or if no categories were selected, at least one keyword must match)
    const incList = (topic.includeKeywords || [])
      .map((k) => String(k || "").trim().toLowerCase())
      .filter(Boolean);

    if (incList.length === 0) {
      return catHit && stageHit && mechHit;
    }

    const kwHit = incList.some((kw) => hay.includes(kw));

    if (!hasCats) {
      return kwHit && stageHit && mechHit;
    }

    // Smart clinical intersection: matches selected facets AND (matches category + keyword, or strong keyword match within stage/mechanics)
    return stageHit && mechHit && ((catHit && kwHit) || (catHit && incList.length >= 3 && incList.filter((k) => hay.includes(k)).length >= 1));
  }

  return {
    CATEGORIES,
    PATIENT_STAGES,
    MECHANICS_TYPES,
    EVIDENCE_LEVELS,
    CUSTOM_TOPIC_COLORS,
    DEFAULT_CUSTOM_TOPICS,
    getCategoryById,
    classifyCategories,
    classifyPatientStages,
    classifyMechanics,
    classifyEvidenceLevel,
    getEvidenceRank,
    matchesCustomTopic
  };
})();
