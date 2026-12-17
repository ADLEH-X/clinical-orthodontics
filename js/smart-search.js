/**
 * OrthoClinical — Smart Clinical Search Engine & Gemini AI Query Interpreter
 *
 * Dual-Tier Architecture:
 *  Tier 1 (Instant & Offline): 35+ curated clinical orthodontic concept clusters,
 *         chairside-to-academic synonym translation, UK/US + typo tolerance, weighted
 *         multi-concept semantic article ranking, and autocomplete suggestions.
 *  Tier 2 (Live Gemini AI): Calls /api/smart-search (Gemini Interactions API v1beta,
 *         gemini-3.5-flash-lite with fallback to gemini-4-hydrogen) to interpret
 *         complex clinical questions, cache results locally, and refine PubMed Boolean queries.
 */

window.ORTHO_SMART_SEARCH = (function () {
  const CACHE_KEY = "orthoclinical_smart_search_cache_v1";
  const RECENT_KEY = "orthoclinical_recent_searches_v1";
  const USER_KEY_STORAGE = "orthoclinical_gemini_key_v1";
  const CACHE_TTL_MS = 48 * 60 * 60 * 1000;
  const MAX_CACHE_ENTRIES = 80;

  const STORAGE = typeof localStorage !== "undefined" ? localStorage : null;

  const STOPWORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "best", "between", "by", "can", "case",
    "cases", "clinic", "clinical", "compare", "compared", "comparison", "do", "does",
    "during", "effect", "effective", "efficacy", "evidence", "fix", "fixing", "for",
    "from", "get", "good", "help", "how", "i", "if", "in", "into", "is", "it", "literature",
    "looking", "manage", "management", "me", "my", "need", "of", "on", "or", "orthodontic",
    "orthodontics", "orthodontist", "outcome", "outcomes", "patient", "patients", "paper",
    "papers", "please", "problem", "problems", "protocol", "protocols", "recent", "regarding",
    "search", "show", "study", "studies", "teeth", "than", "that", "the", "their", "therapy",
    "this", "to", "treat", "treating", "treatment", "update", "updated", "use", "using",
    "vs", "versus", "what", "when", "where", "which", "with", "without", "work", "year",
    "years", "old", "you", "your", "mouth", "upper", "lower", "jaw", "jaws", "dental"
  ]);

  const CURATED_PROMPTS = [
    {
      query: "Gummy smile in adult without surgery",
      hint: "Excessive gingival display -> anterior intrusion & TADs"
    },
    {
      query: "Closing extraction gaps without losing anchorage",
      hint: "En-masse retraction, sliding mechanics & skeletal anchorage"
    },
    {
      query: "Roof of mouth canine stuck in adolescent",
      hint: "Palatally displaced canine -> open vs closed exposure & traction"
    },
    {
      query: "MARPE suture split predictability in young adults",
      hint: "Miniscrew-assisted rapid palatal expansion & midpalatal maturation"
    },
    {
      query: "White chalky marks on teeth after braces",
      hint: "White spot lesions -> remineralization, fluoride & resin infiltration"
    },
    {
      query: "Fixing underbite in a 9-year-old child",
      hint: "Growing Class III -> facemask protraction, Alt-RAMEC & BAMP"
    }
  ];

  const SPELLING_NORMALIZATIONS = [
    [/\borthopaedic/gi, "orthopedic"],
    [/\bpaediatric/gi, "pediatric"],
    [/\baetiolog/gi, "etiolog"],
    [/\brandomised/gi, "randomized"],
    [/\bcentr(e|es)\b/gi, "center"],
    [/\binvislign\b/gi, "invisalign"],
    [/\bopenbite\b/gi, "open bite"],
    [/\bdeepbite\b/gi, "deep bite"],
    [/\boverbite\b/gi, "overbite"],
    [/\bcrossbite\b/gi, "crossbite"],
    [/\bunder[\s-]?bite\b/gi, "underbite"],
    [/\bmini[\s-]?screw/gi, "miniscrew"],
    [/\bmini[\s-]?implant/gi, "mini-implant"],
    [/\borthognatic\b/gi, "orthognathic"],
    [/\bcefalometr/gi, "cephalometr"],
    [/\banchorge\b/gi, "anchorage"],
    [/\bcantiliver\b/gi, "cantilever"]
  ];

  const CONCEPT_CLUSTERS = [
    {
      id: "gummy_smile",
      label: "Excessive Gingival Display (Gummy Smile)",
      triggers: /\b(gummy smile|gingival display|gum show|too much gum|vertical maxillary excess|vme|incisor intrusion|anterior intrusion)\b/i,
      pubmedClause: '("gingival display"[tiab] OR "gummy smile"[tiab] OR "vertical maxillary excess"[tiab] OR "anterior intrusion"[tiab] OR "incisor intrusion"[tiab])',
      keywords: ["gummy smile", "excessive gingival display", "vertical maxillary excess", "anterior intrusion", "miniscrew"],
      category: "vertical",
      stage: "all",
      mechanics: "TADs / Skeletal Anchorage",
      chairsideFocus: "Evaluates maxillary incisor intrusion (mm), upper lip line reduction, root resorption risk, and TAD placement sites.",
      related: [
        "Anterior miniscrew intrusion for gummy smile stability",
        "Clear aligner deep bite vs fixed intrusion arch",
        "Lip repositioning vs orthodontic intrusion"
      ]
    },
    {
      id: "space_closure_anchorage",
      label: "Extraction Space Closure & Anchorage Control",
      triggers: /\b(clos(e|ing) (extraction )?(gap|gaps|space|spaces)|space closure|en[\s-]?masse|sliding mechanics|losing anchorage|maximum anchorage|anchor loss|bimaxillary protrusion)\b/i,
      pubmedClause: '("space closure"[tiab] OR "en-masse retraction"[tiab] OR "en masse retraction"[tiab] OR "anchorage loss"[tiab] OR "maximum anchorage"[tiab] OR "sliding mechanics"[tiab])',
      keywords: ["space closure", "en-masse retraction", "anchorage loss", "sliding mechanics", "miniscrew"],
      category: "tads",
      stage: "all",
      mechanics: "TADs / Skeletal Anchorage",
      chairsideFocus: "Compares en-masse vs two-step retraction, molar anchorage preservation (mm), torque control, and retraction force levels.",
      related: [
        "TAD-supported en-masse retraction vs conventional anchorage",
        "Clear aligner extraction space closure predictability",
        "Power arm length and incisor torque during retraction"
      ]
    },
    {
      id: "molar_distalization",
      label: "Molar Distalization & Arch Length Gain",
      triggers: /\b(push(ing)? molars back|molar distaliz\w*|arch distaliz\w*|sequential distaliz\w*|pendulum|distal jet|carriere|infrazygomatic|buccal shelf)\b/i,
      pubmedClause: '(distaliz*[tiab] OR infrazygomatic[tiab] OR "buccal shelf"[tiab] OR "Carriere"[tiab] OR "pendulum appliance"[tiab])',
      keywords: ["molar distalization", "sequential distalization", "infrazygomatic crest", "buccal shelf", "TADs"],
      category: "tads",
      stage: "all",
      mechanics: "TADs / Skeletal Anchorage",
      chairsideFocus: "Assesses bodily molar distalization vs tipping, second/third molar interference, and vertical bite-opening effects.",
      related: [
        "Clear aligner sequential molar distalization predictability",
        "Infrazygomatic crest miniscrews vs Carriere motion",
        "Buccal shelf screws for Class III arch distalization"
      ]
    },
    {
      id: "impacted_canines",
      label: "Impacted & Ectopic Canines",
      triggers: /\b(impacted canine\w*|stuck canine\w*|buried canine\w*|roof of mouth canine\w*|palatally displaced|ectopic canine\w*|canine traction|surgical exposure|closed eruption|open eruption|pdc\b)\b/i,
      pubmedClause: '("impacted canine"[tiab] OR "impacted canines"[tiab] OR "palatally displaced canine"[tiab] OR "palatally displaced canines"[tiab] OR "canine impaction"[tiab] OR "surgical exposure"[tiab] OR "Tooth, Impacted"[Mesh])',
      keywords: ["impacted maxillary canine", "palatally displaced canine", "open vs closed eruption", "canine traction", "root resorption"],
      category: "impactions",
      stage: "Adolescent",
      mechanics: "Fixed Appliances",
      chairsideFocus: "Reviews CBCT sector localization, deciduous canine extraction, open vs closed surgical exposure, and cantilever traction time.",
      related: [
        "Open vs closed surgical exposure for palatal canines",
        "Deciduous canine extraction interceptive success rates",
        "Lateral incisor root resorption next to impacted canines"
      ]
    },
    {
      id: "marpe_expansion",
      label: "MARPE, RPE & Transverse Maxillary Expansion",
      triggers: /\b(marpe|sarpe|mse\b|rpe\b|narrow palate|narrow upper jaw|narrow jaw|palatal expansion|maxillary expansion|posterior crossbite|midpalatal suture|suture split|hyrax|transverse)\b/i,
      pubmedClause: '(MARPE[tiab] OR SARPE[tiab] OR "palatal expansion"[tiab] OR "maxillary expansion"[tiab] OR "Palatal Expansion Technique"[Mesh] OR "midpalatal suture"[tiab] OR "posterior crossbite"[tiab])',
      keywords: ["MARPE", "rapid palatal expansion", "midpalatal suture", "posterior crossbite", "skeletal width"],
      category: "transverse",
      stage: "all",
      mechanics: "TADs / Skeletal Anchorage",
      chairsideFocus: "Compares skeletal suture split success by age/MPS stage, dental tipping, buccal bone thickness, and nasal airway changes.",
      related: [
        "Midpalatal suture maturation stage and MARPE success",
        "MARPE vs SARPE complications in adults",
        "Bone-borne vs tooth-borne rapid palatal expanders"
      ]
    },
    {
      id: "class_ii",
      label: "Class II Malocclusion & Mandibular Advancement",
      triggers: /\b(class ii\b|class 2\b|overjet|buck teeth|protrusive upper|receding chin|retrognath\w*|twin[\s-]?block|herbst|forsus|mandibular advancement|functional appliance\w*)\b/i,
      pubmedClause: '("Malocclusion, Angle Class II"[Mesh] OR "Class II"[tiab] OR "Class 2"[tiab] OR overjet[tiab] OR "mandibular advancement"[tiab] OR "twin block"[tiab] OR Herbst[tiab] OR Forsus[tiab])',
      keywords: ["Class II malocclusion", "mandibular advancement", "overjet reduction", "functional appliance", "skeletal vs dentoalveolar"],
      category: "class-ii",
      stage: "all",
      mechanics: "Orthopedic / Functional",
      chairsideFocus: "Distinguishes skeletal mandibular length gain vs incisor proclination, optimal CVM pubertal timing, and condylar remodeling.",
      related: [
        "Twin Block vs Herbst skeletal effects at pubertal peak",
        "Clear aligner mandibular advancement (MA) outcomes",
        "Fixed functional appliances in post-adolescent Class II"
      ]
    },
    {
      id: "class_iii",
      label: "Class III Malocclusion & Underbite Protraction",
      triggers: /\b(class iii\b|class 3\b|underbite|under bite|reverse overjet|anterior crossbite|protract\w*|facemask|face mask|reverse[\s-]?pull|bamp\b|alt-ramec|mentoplate|prognath\w*)\b/i,
      pubmedClause: '("Malocclusion, Angle Class III"[Mesh] OR "Class III"[tiab] OR "Class 3"[tiab] OR "anterior crossbite"[tiab] OR "maxillary protraction"[tiab] OR facemask[tiab] OR "Alt-RAMEC"[tiab] OR BAMP[tiab])',
      keywords: ["Class III malocclusion", "maxillary protraction", "facemask", "BAMP", "Alt-RAMEC"],
      category: "class-iii",
      stage: "Growing / Mixed Dentition",
      mechanics: "Orthopedic / Functional",
      chairsideFocus: "Evaluates skeletal maxillary advancement (SNA/ANB), Alt-RAMEC expansion cycling, bone-anchored vs tooth-borne traction, and relapse.",
      related: [
        "Facemask with Alt-RAMEC vs conventional RPE in growing Class III",
        "Bone-anchored maxillary protraction (BAMP) long-term stability",
        "Camouflage Class III mechanics in non-growing adults"
      ]
    },
    {
      id: "open_bite",
      label: "Anterior Open Bite & Vertical Control",
      triggers: /\b(open bite|openbite|tongue thrust|long face|hyperdivergen\w*|molar intrusion|posterior intrusion|vertical control)\b/i,
      pubmedClause: '("Open Bite"[Mesh] OR "open bite"[tiab] OR "molar intrusion"[tiab] OR "posterior intrusion"[tiab] OR hyperdivergen*[tiab] OR "vertical control"[tiab])',
      keywords: ["anterior open bite", "posterior molar intrusion", "hyperdivergent", "autorotation", "vertical control"],
      category: "vertical",
      stage: "all",
      mechanics: "TADs / Skeletal Anchorage",
      chairsideFocus: "Measures true posterior intrusion vs incisor extrusion, mandibular autorotation, long-term open bite relapse, and habit control.",
      related: [
        "Skeletal anchorage molar intrusion open bite relapse rate",
        "Clear aligner vertical control in adult open bite",
        "Posterior bite blocks in hyperdivergent growing patients"
      ]
    },
    {
      id: "deep_bite",
      label: "Deep Overbite & Curve of Spee Leveling",
      triggers: /\b(deep bite|deepbite|deep overbite|impinging bite|curve of spee|bite turbo\w*|bite ramp\w*|reverse curve)\b/i,
      pubmedClause: '("deep bite"[tiab] OR "deep overbite"[tiab] OR "curve of Spee"[tiab] OR "bite turbo"[tiab] OR "bite turbos"[tiab] OR "bite ramp"[tiab] OR overbite[tiab])',
      keywords: ["deep overbite", "Curve of Spee", "bite turbos", "intrusion arch", "overbite leveling"],
      category: "vertical",
      stage: "all",
      mechanics: "Fixed Appliances",
      chairsideFocus: "Examines incisor intrusion vs posterior extrusion, reverse-curve archwires, aligner bite ramps, and post-retention overbite relapse.",
      related: [
        "Clear aligner predictability in deep overbite correction",
        "Anterior bite turbos vs reverse curve NiTi leveling",
        "Long-term stability of Curve of Spee flattening"
      ]
    },
    {
      id: "white_spots",
      label: "White Spot Lesions & Enamel Demineralization",
      triggers: /\b(white spot\w*|white mark\w*|chalky\w*|stain\w* after braces|decalcif\w*|demineral\w*|remineral\w*|wsl\b|icon\b|resin infiltrat\w*|cpp-acp|fluoride varnish)\b/i,
      pubmedClause: '("white spot lesion"[tiab] OR "white spot lesions"[tiab] OR demineralization[tiab] OR remineralization[tiab] OR "resin infiltration"[tiab] OR fluoride[tiab])',
      keywords: ["white spot lesions", "enamel demineralization", "resin infiltration", "CPP-ACP", "fluoride"],
      category: "retention-safety",
      stage: "Adolescent",
      mechanics: "Retention / Preventive",
      chairsideFocus: "Compares preventive hygiene/fluoride varnish protocols and post-debond esthetic masking with Icon resin infiltration vs CPP-ACP.",
      related: [
        "Resin infiltration vs fluoride for post-orthodontic white spots",
        "White spot lesion incidence: clear aligners vs fixed braces",
        "Probiotics and biofilm control in bracket patients"
      ]
    },
    {
      id: "root_resorption",
      label: "External Apical Root Resorption (EARR)",
      triggers: /\b(root resorption|short root\w*|blunted root\w*|earr\b|oiirr\b|apical resorption)\b/i,
      pubmedClause: '("Root Resorption"[Mesh] OR "root resorption"[tiab] OR EARR[tiab] OR OIIRR[tiab])',
      keywords: ["external apical root resorption", "OIIRR", "CBCT", "heavy force", "jiggling"],
      category: "retention-safety",
      stage: "all",
      mechanics: "all",
      chairsideFocus: "Identifies root resorption risk factors (torque, intrusion distance, treatment duration, history of trauma) and pause protocols.",
      related: [
        "Root resorption comparison between aligners and fixed appliances",
        "Risk factors for maxillary incisor root resorption",
        "Managing orthodontic patients with pre-existing short roots"
      ]
    },
    {
      id: "retention_relapse",
      label: "Retention, Stability & Retainer Failure",
      triggers: /\b(retainer\w*|relapse|teeth shift\w*|teeth mov\w* back|broken wire|bond failure|wire syndrome|unexpected torque|essix|hawley|vfr|memotain)\b/i,
      pubmedClause: '("Orthodontic Retainers"[Mesh] OR retainer*[tiab] OR "orthodontic retention"[tiab] OR relapse[tiab] OR "wire syndrome"[tiab] OR "long-term stability"[tiab])',
      keywords: ["orthodontic retention", "fixed lingual retainer", "vacuum-formed retainer", "relapse", "wire syndrome"],
      category: "retention-safety",
      stage: "all",
      mechanics: "Retention / Preventive",
      chairsideFocus: "Balances CAD/CAM vs multistrand bonded retainers, Essix wear regimens, failure rates, and unintended root torque ('wire syndrome').",
      related: [
        "CAD/CAM nitinol retainers vs conventional multistrand wires",
        "Unexpected torque movement (wire syndrome) with fixed retainers",
        "Full-time vs nighttime vacuum-formed retainer wear"
      ]
    },
    {
      id: "clear_aligners",
      label: "Clear Aligners, Staging & Predictability",
      triggers: /\b(clear aligner\w*|aligner\w*|invisalign|clear tray\w*|plastic tray\w*|spark aligner|angel aligner|direct[\s-]?printed|shape memory|attachment\w*|staging|overcorrection|refinement\w*)\b/i,
      pubmedClause: '("clear aligner"[tiab] OR "clear aligners"[tiab] OR Invisalign[tiab] OR "aligner therapy"[tiab] OR "direct-printed aligner"[tiab] OR "Orthodontic Appliances, Removable"[Mesh])',
      keywords: ["clear aligners", "predictability", "attachments", "staging", "direct-printed aligners"],
      category: "aligners",
      stage: "all",
      mechanics: "Clear Aligners",
      chairsideFocus: "Focuses on achieved vs planned tooth movement percentages, optimized attachment design, staging velocity, and thermoformed vs 3D-printed materials.",
      related: [
        "Clear aligner predictability for rotation, extrusion, and torque",
        "Direct-printed 3D aligners vs thermoformed PETG",
        "Weekly vs 14-day aligner change protocol outcomes"
      ]
    },
    {
      id: "tads_skeletal",
      label: "TADs, Miniscrews & Failure Rates",
      triggers: /\b(tad\b|tads\b|miniscrew\w*|mini[\s-]?implant\w*|bone screw\w*|temporary anchorage|skeletal anchorage|miniplate\w*|palatal implant|screw failure|insertion torque)\b/i,
      pubmedClause: '(miniscrew*[tiab] OR "mini-implant"[tiab] OR "mini-implants"[tiab] OR "temporary anchorage"[tiab] OR TADs[tiab] OR "skeletal anchorage"[tiab] OR "Orthodontic Anchorage Procedures"[Mesh])',
      keywords: ["miniscrew", "temporary anchorage device", "failure rate", "palatal bone", "insertion site"],
      category: "tads",
      stage: "all",
      mechanics: "TADs / Skeletal Anchorage",
      chairsideFocus: "Covers insertion site bone thickness (palate vs interradicular vs IZC), primary stability, failure risk factors, and root proximity safety.",
      related: [
        "Palatal vs interradicular miniscrew survival rates",
        "TAD insertion angle and root contact prevention",
        "Infrazygomatic crest vs buccal shelf skeletal anchorage"
      ]
    },
    {
      id: "fixed_appliances",
      label: "Brackets, Archwires & Fixed Mechanics",
      triggers: /\b(braces|bracket\w*|self[\s-]?ligating|archwire\w*|wire sequence|niti\b|nickel[\s-]?titanium|stainless steel|tma\b|torque expression|sliding|lingual orthodont\w*|debond\w*|bond strength)\b/i,
      pubmedClause: '("Orthodontic Brackets"[Mesh] OR "Orthodontic Wires"[Mesh] OR "fixed appliance"[tiab] OR "fixed appliances"[tiab] OR "self-ligating"[tiab] OR archwire*[tiab] OR "torque expression"[tiab] OR "lingual orthodontics"[tiab])',
      keywords: ["fixed appliances", "self-ligating brackets", "archwire sequence", "torque expression", "lingual orthodontics"],
      category: "fixed-mechanics",
      stage: "all",
      mechanics: "Fixed Appliances",
      chairsideFocus: "Examines bracket slot play and torque loss, self-ligating vs conventional friction, thermal NiTi efficiency, and bond strength.",
      related: [
        "Self-ligating vs conventional brackets alignment speed and pain",
        "Torque expression in 0.018 vs 0.022 bracket slots",
        "Lingual vs labial fixed appliances periodontal outcomes"
      ]
    },
    {
      id: "accelerated_ortho",
      label: "Accelerated Tooth Movement & MOPs",
      triggers: /\b(speed(ing)? up|faster braces|accelerat\w*|corticotomy|piezocision|micro[\s-]?osteoperforation\w*|mops\b|photobiomodulation|laser|vibration|acceledent|sfot\b|wilckodontics)\b/i,
      pubmedClause: '(corticotomy[tiab] OR piezocision[tiab] OR "micro-osteoperforation"[tiab] OR "micro-osteoperforations"[tiab] OR "accelerated tooth movement"[tiab] OR photobiomodulation[tiab])',
      keywords: ["accelerated tooth movement", "corticotomy", "piezocision", "micro-osteoperforations", "RAP"],
      category: "interdisciplinary",
      stage: "all",
      mechanics: "Surgical / Interdisciplinary",
      chairsideFocus: "Evaluates regional acceleratory phenomenon (RAP) duration, real time-savings in RCTs, root resorption, and alveolar bone density.",
      related: [
        "Micro-osteoperforations vs conventional space closure RCTs",
        "Piezocision and corticotomy effectiveness and periodontal safety",
        "Photobiomodulation low-level laser tooth movement trials"
      ]
    },
    {
      id: "airway_osa",
      label: "Airway Volume, Mouth Breathing & Sleep Apnea",
      triggers: /\b(airway|sleep apnea|osa\b|snoring|mouth breath\w*|adenoid\w*|tonsil\w*|pharyngeal|nasal volume)\b/i,
      pubmedClause: '("sleep apnea"[tiab] OR "Sleep Apnea, Obstructive"[Mesh] OR "upper airway"[tiab] OR "pharyngeal airway"[tiab] OR "mouth breathing"[tiab])',
      keywords: ["obstructive sleep apnea", "upper airway", "mouth breathing", "palatal expansion", "mandibular advancement"],
      category: "interdisciplinary",
      stage: "all",
      mechanics: "all",
      chairsideFocus: "Clarifies evidence on RPE/MARPE and functional appliances vs ENT/sleep medicine care in pediatric and adult airway management.",
      related: [
        "Pediatric obstructive sleep apnea and rapid maxillary expansion",
        "Mouth breathing orthodontic characteristics and airway",
        "Mandibular advancement oral appliances in adult OSA"
      ]
    },
    {
      id: "tmj_tmd",
      label: "TMJ, TMD, Jaw Pain & Condylar Resorption",
      triggers: /\b(tmj\b|tmd\b|temporomandibular|jaw pain|jaw click\w*|crepitus|condylar resorption|idiopathic condylar|disc displacement|splint therapy)\b/i,
      pubmedClause: '(temporomandibular[tiab] OR TMJ[tiab] OR TMD[tiab] OR "condylar resorption"[tiab] OR "disc displacement"[tiab])',
      keywords: ["temporomandibular disorder", "condylar resorption", "splint therapy", "joint pain"],
      category: "interdisciplinary",
      stage: "Adult / Non-Growing",
      mechanics: "all",
      chairsideFocus: "Addresses TMJ stabilization prior to active tooth movement, idiopathic condylar resorption screening, and occlusal relationships.",
      related: [
        "Orthodontic treatment and temporomandibular disorders",
        "Idiopathic condylar resorption orthodontic & surgical management",
        "Stabilization splint before orthodontic decompensation"
      ]
    },
    {
      id: "perio_black_triangles",
      label: "Periodontal Health, Gum Recession & Black Triangles",
      triggers: /\b(gum recession|gingival recession|thin biotype|thin phenotype|dehiscence|fenestration|black triangle\w*|open gingival embrasure|ipr\b|interproximal reduction|stripping|alveolar bone|perio[\s-]?ortho)\b/i,
      pubmedClause: '("gingival recession"[tiab] OR periodontal[tiab] OR "alveolar bone"[tiab] OR dehiscence[tiab] OR "black triangle"[tiab] OR "open gingival embrasures"[tiab] OR "interproximal reduction"[tiab])',
      keywords: ["gingival recession", "alveolar bone dehiscence", "black triangles", "interproximal reduction", "perio-ortho"],
      category: "interdisciplinary",
      stage: "Adult / Non-Growing",
      mechanics: "all",
      chairsideFocus: "Focuses on proclination envelope limits, CBCT alveolar thickness, periodontal phenotype augmentation, and IPR for black triangles.",
      related: [
        "Lower incisor proclination and gingival recession risk",
        "Interproximal reduction (IPR) for black triangle closure",
        "Orthodontic treatment in stage IV periodontitis patients"
      ]
    },
    {
      id: "orthognathic_asymmetry",
      label: "Orthognathic Surgery, Surgery-First & Asymmetry",
      triggers: /\b(orthognathic|jaw surgery|double jaw|bimaxillary|surgery[\s-]?first|sfa\b|le fort|bsso\b|asymmetr\w*|occlusal cant|cleft)\b/i,
      pubmedClause: '("Orthognathic Surgery"[Mesh] OR orthognathic[tiab] OR "surgery-first"[tiab] OR "Le Fort"[tiab] OR BSSO[tiab] OR "facial asymmetry"[tiab] OR "occlusal cant"[tiab] OR "Cleft Palate"[Mesh])',
      keywords: ["orthognathic surgery", "surgery-first approach", "facial asymmetry", "decompensation", "bimaxillary"],
      category: "interdisciplinary",
      stage: "Adult / Non-Growing",
      mechanics: "Surgical / Interdisciplinary",
      chairsideFocus: "Evaluates surgery-first vs conventional 3-stage ortho-surgical stability, VSP 3D surgical splints, and transverse/cant correction.",
      related: [
        "Surgery-first vs conventional orthognathic stability meta-analysis",
        "Clear aligners in orthognathic surgical cases",
        "Maxillary occlusal cant correction with TADs vs surgery"
      ]
    },
    {
      id: "missing_laterals",
      label: "Missing Lateral Incisors & Space Opening vs Closure",
      triggers: /\b(missing lateral|lateral incisor agenesis|congenitally missing|mlia\b|canine substitution|tooth agenesis|autotransplantation)\b/i,
      pubmedClause: '("incisor agenesis"[tiab] OR "missing lateral"[tiab] OR "canine substitution"[tiab] OR "tooth agenesis"[tiab] OR hypodontia[tiab] OR autotransplantation[tiab])',
      keywords: ["maxillary lateral incisor agenesis", "canine substitution", "space opening", "implant", "autotransplantation"],
      category: "interdisciplinary",
      stage: "Adolescent",
      mechanics: "all",
      chairsideFocus: "Compares esthetic, periodontal, and long-term papilla stability of canine substitution vs single-tooth implant / resin-bonded bridge space opening.",
      related: [
        "Canine substitution vs implant for missing lateral incisors",
        "Long-term periodontal outcomes of lateral incisor agenesis",
        "Premolar autotransplantation into anterior maxilla"
      ]
    },
    {
      id: "pain_hygiene_probiotics",
      label: "Orthodontic Pain, Oral Hygiene & Probiotics",
      triggers: /\b(pain|discomfort|ibuprofen|paracetamol|halitosis|bad breath|probiotic\w*|plaque|gingivitis|oral hygiene)\b/i,
      pubmedClause: '(pain[tiab] OR analgesic*[tiab] OR halitosis[tiab] OR probiotic*[tiab] OR gingivitis[tiab] OR "oral hygiene"[tiab])',
      keywords: ["orthodontic pain", "oral hygiene", "gingivitis", "probiotics", "analgesia"],
      category: "retention-safety",
      stage: "all",
      mechanics: "all",
      chairsideFocus: "Assesses post-activation pain peaks (24-48h), NSAIDs vs non-pharmacologic relief, aligner vs fixed plaque index, and probiotic adjuncts.",
      related: [
        "Oral probiotics and halitosis in aligners vs fixed braces",
        "Pain intensity: clear aligners vs fixed appliances RCT",
        "Analgesics and orthodontic tooth movement velocity"
      ]
    },
    {
      id: "ankylosis_uprighting",
      label: "Ankylosis, Infraocclusion & Molar Uprighting",
      triggers: /\b(ankylos\w*|infraocclu\w*|submerged tooth|molar uprighting|tipped molar|brodie|scissor\w* bite)\b/i,
      pubmedClause: '(ankylosis[tiab] OR infraocclusion[tiab] OR "molar uprighting"[tiab] OR "scissors bite"[tiab] OR "Brodie bite"[tiab])',
      keywords: ["tooth ankylosis", "molar uprighting", "scissors bite", "decoronation", "miniscrew cantilever"],
      category: "impactions",
      stage: "all",
      mechanics: "TADs / Skeletal Anchorage",
      chairsideFocus: "Covers diagnostic percussion/CBCT differentiation of ankylosis, TAD cantilever molar uprighting, and Brodie crossbite intrusion.",
      related: [
        "Miniscrew cantilever mechanics for impacted second molar uprighting",
        "Managing ankylosed primary or permanent teeth in growing patients",
        "Scissor bite (Brodie bite) correction with skeletal anchorage"
      ]
    },
    {
      id: "crowding_arch_form",
      label: "Crowding, Non-Extraction Expansion & Arch Form",
      triggers: /\b(crowding|crooked|arch perimeter|arch width|arch form|non[\s-]?extraction|expansion vs extraction)\b/i,
      pubmedClause: '(crowding[tiab] OR "arch width"[tiab] OR "arch perimeter"[tiab] OR "non-extraction"[tiab] OR nonextraction[tiab])',
      keywords: ["dental crowding", "non-extraction", "arch expansion", "proclination", "intercanine width"],
      category: "fixed-mechanics",
      stage: "all",
      mechanics: "all",
      chairsideFocus: "Evaluates resolving crowding via IPR, transverse expansion, or incisor proclination while maintaining intercanine width stability.",
      related: [
        "Intercanine width relapse after non-extraction expansion",
        "Clear aligners vs fixed brackets for moderate crowding",
        "Extraction vs non-extraction profile changes in borderline crowding"
      ]
    }
  ];

  const MODIFIERS = {
    nonSurgical: {
      regex: /\b(without surgery|non[\s-]?surgical|nonsurgical|avoid(ing)? surgery|camouflage)\b/i,
      pubmed: '("non-surgical"[tiab] OR nonsurgical[tiab] OR camouflage[tiab])',
      keyword: "non-surgical camouflage"
    },
    nonExtraction: {
      regex: /\b(without extraction\w*|non[\s-]?extraction|nonextraction)\b/i,
      pubmed: '("non-extraction"[tiab] OR nonextraction[tiab])',
      keyword: "non-extraction"
    },
    stages: [
      {
        stage: "Growing / Mixed Dentition",
        regex: /\b(child|children|kids?|7[\s-]?year|8[\s-]?year|9[\s-]?year|10[\s-]?year|11[\s-]?year|mixed dentition|prepubertal|interceptive|early treatment|deciduous|primary dentition)\b/i,
        pubmed: '("Child"[Mesh] OR "Dentition, Mixed"[Mesh] OR "mixed dentition"[tiab] OR interceptive[tiab] OR children[tiab])'
      },
      {
        stage: "Adolescent",
        regex: /\b(teen|teenager\w*|adolescen\w*|pubertal|12[\s-]?year|13[\s-]?year|14[\s-]?year|15[\s-]?year|16[\s-]?year|17[\s-]?year)\b/i,
        pubmed: '("Adolescent"[Mesh] OR adolescen*[tiab])'
      },
      {
        stage: "Adult / Non-Growing",
        regex: /\b(adult\w*|non[\s-]?growing|nongrowing|skeletally mature|mature patient\w*|18[\s-]?year|2\d[\s-]?year|3\d[\s-]?year|4\d[\s-]?year|5\d[\s-]?year)\b/i,
        pubmed: '("Adult"[Mesh] OR adult*[tiab] OR "non-growing"[tiab] OR "skeletally mature"[tiab])'
      }
    ],
    evidence: [
      {
        evidence: "Guideline / Meta-Analysis",
        regex: /\b(meta[\s-]?analys\w*|guideline\w*|consensus|best evidence|highest evidence)\b/i
      },
      {
        evidence: "Systematic Review",
        regex: /\b(systematic review|scoping review)\b/i
      },
      {
        evidence: "Randomized Trial (RCT)",
        regex: /\b(rct\b|randomi[sz]ed|clinical trial)\b/i
      }
    ]
  };

  function normalizeQuerySpelling(str) {
    let s = String(str || "").trim();
    for (const [pat, rep] of SPELLING_NORMALIZATIONS) {
      s = s.replace(pat, rep);
    }
    return s;
  }

  function sanitizeTermToken(raw) {
    return String(raw || "")
      .replace(/["[\]()<>]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isDirectIdentifierQuery(q) {
    const clean = String(q || "").trim();
    if (!clean) return false;
    return /^(?:pmid\s*:?\s*)?\d{6,9}$/i.test(clean) || /^10\.\d{4,9}\/\S+$/i.test(clean);
  }

  /**
   * Tier 1: Deterministic Clinical Orthodontic Ontology Interpreter (<2ms, works 100% offline)
   */
  function interpretLocally(rawQuery) {
    const original = String(rawQuery || "").trim();
    if (!original) return null;

    if (isDirectIdentifierQuery(original)) {
      return {
        source: "direct-id",
        model: "Direct Identifier Lookup",
        isDirectId: true,
        interpretation: {
          clinicalIntent: `Direct citation lookup for "${original}".`,
          pubmedBoolean: "",
          fallbackPubMedClause: "",
          expandedKeywords: [original],
          suggestedCategory: "all",
          suggestedStage: "all",
          suggestedMechanics: "all",
          suggestedEvidence: "all",
          chairsideFocus: "Matching exact PMID or DOI citation directly.",
          relatedQueries: []
        }
      };
    }

    const normalized = normalizeQuerySpelling(original);
    const matchedConcepts = [];
    for (const c of CONCEPT_CLUSTERS) {
      if (c.triggers.test(normalized) || c.triggers.test(original)) {
        matchedConcepts.push(c);
      }
    }

    let suggestedStage = "all";
    let stagePubMed = "";
    for (const st of MODIFIERS.stages) {
      if (st.regex.test(normalized)) {
        suggestedStage = st.stage;
        stagePubMed = st.pubmed;
        break;
      }
    }

    let suggestedEvidence = "all";
    for (const ev of MODIFIERS.evidence) {
      if (ev.regex.test(normalized)) {
        suggestedEvidence = ev.evidence;
        break;
      }
    }

    const nonSurgical = MODIFIERS.nonSurgical.regex.test(normalized);
    const nonExtraction = MODIFIERS.nonExtraction.regex.test(normalized);

    // Find residual meaningful tokens not already represented inside matched concepts' trigger text
    let stripped = normalized;
    for (const c of matchedConcepts) {
      stripped = stripped.replace(new RegExp(c.triggers.source, "gi"), " ");
    }
    stripped = stripped
      .replace(new RegExp(MODIFIERS.nonSurgical.regex.source, "gi"), " ")
      .replace(new RegExp(MODIFIERS.nonExtraction.regex.source, "gi"), " ");
    for (const st of MODIFIERS.stages) {
      stripped = stripped.replace(new RegExp(st.regex.source, "gi"), " ");
    }
    for (const ev of MODIFIERS.evidence) {
      stripped = stripped.replace(new RegExp(ev.regex.source, "gi"), " ");
    }

    const residualWords = stripped
      .toLowerCase()
      .split(/[^a-z0-9-]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));

    const uniqueResiduals = [...new Set(residualWords)].slice(0, 4);

    // Compose high-recall PubMed Boolean clauses
    const booleanGroups = [];
    const fallbackGroups = [];
    const keywords = new Set();

    for (const c of matchedConcepts.slice(0, 3)) {
      booleanGroups.push(c.pubmedClause);
      fallbackGroups.push(c.pubmedClause);
      c.keywords.forEach((k) => keywords.add(k));
    }

    if (nonSurgical) {
      booleanGroups.push(MODIFIERS.nonSurgical.pubmed);
      keywords.add(MODIFIERS.nonSurgical.keyword);
    }
    if (nonExtraction) {
      booleanGroups.push(MODIFIERS.nonExtraction.pubmed);
      keywords.add(MODIFIERS.nonExtraction.keyword);
    }
    if (stagePubMed && matchedConcepts.length > 0) {
      booleanGroups.push(stagePubMed);
    }

    for (const rw of uniqueResiduals) {
      const cleanRw = sanitizeTermToken(rw);
      if (cleanRw) {
        booleanGroups.push(`"${cleanRw}"[tiab]`);
        keywords.add(cleanRw);
      }
    }

    // If no ontology concepts matched (e.g. specific author name, rare syndrome, or brand)
    if (booleanGroups.length === 0) {
      const rawTerms = normalized
        .split(/\s+/)
        .map((t) => sanitizeTermToken(t))
        .filter((t) => t.length >= 2 && !STOPWORDS.has(t.toLowerCase()));
      const safeRaw = sanitizeTermToken(normalized);
      if (rawTerms.length > 1) {
        booleanGroups.push(rawTerms.map((t) => `"${t}"[All Fields]`).join(" AND "));
        fallbackGroups.push(rawTerms.map((t) => `"${t}"[All Fields]`).join(" OR "));
      } else if (safeRaw) {
        booleanGroups.push(`"${safeRaw}"[All Fields]`);
      }
      rawTerms.forEach((t) => keywords.add(t));
    }

    const primary = matchedConcepts[0] || null;
    const suggestedCategory = primary?.category || "all";
    const suggestedMechanics = primary?.mechanics || "all";
    if (suggestedStage === "all" && primary?.stage && primary.stage !== "all") {
      suggestedStage = primary.stage;
    }

    // Build clear clinical intent sentence
    let clinicalIntent = "";
    if (matchedConcepts.length > 0) {
      const labels = matchedConcepts.slice(0, 2).map((c) => c.label);
      const qualifiers = [];
      if (suggestedStage !== "all") qualifiers.push(suggestedStage);
      if (nonSurgical) qualifiers.push("non-surgical / camouflage");
      if (nonExtraction) qualifiers.push("non-extraction");
      if (uniqueResiduals.length > 0) qualifiers.push(uniqueResiduals.join(", "));
      clinicalIntent = `Interpreted as ${labels.join(" + ")}${qualifiers.length ? ` (${qualifiers.join(" · ")})` : ""}.`;
    } else {
      clinicalIntent = `Searching worldwide orthodontic literature for "${original}" across titles, abstracts, MeSH, and authors.`;
    }

    // Construct fallback clause: if complex multi-AND clause returns 0 on PubMed, broaden safely
    let fallbackPubMedClause = "";
    if (fallbackGroups.length > 1) {
      fallbackPubMedClause = fallbackGroups[0];
    } else if (booleanGroups.length > 1 && matchedConcepts.length >= 1) {
      fallbackPubMedClause = matchedConcepts[0].pubmedClause;
    } else if (fallbackGroups.length === 1 && fallbackGroups[0] !== booleanGroups[0]) {
      fallbackPubMedClause = fallbackGroups[0];
    }

    const chairsideFocus =
      primary?.chairsideFocus ||
      "Evaluates peer-reviewed treatment mechanics, appliance outcomes, and clinical safety.";
    const relatedQueries = primary?.related || [
      `${original} systematic review`,
      `${original} clear aligners vs fixed`,
      `${original} long-term stability`
    ];

    return {
      source: "ontology",
      model: "OrthoClinical Clinical Ontology",
      isDirectId: false,
      interpretation: {
        clinicalIntent,
        pubmedBoolean: booleanGroups.join(" AND "),
        fallbackPubMedClause,
        expandedKeywords: [...keywords].slice(0, 8),
        suggestedCategory,
        suggestedStage,
        suggestedMechanics,
        suggestedEvidence,
        chairsideFocus,
        relatedQueries: relatedQueries.slice(0, 3)
      }
    };
  }

  /**
   * Edit-distance tolerance (<= 1 edit for tokens >= 5 chars) for typo-resilient local search
   */
  function withinOneEdit(a, b) {
    if (a === b) return true;
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0;
    let j = 0;
    let edits = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) {
        i++;
        j++;
      } else {
        edits++;
        if (edits > 1) return false;
        if (la > lb) i++;
        else if (lb > la) j++;
        else {
          i++;
          j++;
        }
      }
    }
    if (i < la || j < lb) edits++;
    return edits <= 1;
  }

  function tokenMatchesText(token, normalizedText, wordSet) {
    if (!token || token.length < 2) return false;
    if (normalizedText.includes(token)) return true;
    if (token.length >= 5 && wordSet && wordSet.size > 0) {
      for (const w of wordSet) {
        if (w.length >= 5 && Math.abs(w.length - token.length) <= 1 && w[0] === token[0]) {
          if (withinOneEdit(token, w)) return true;
        }
      }
    }
    return false;
  }

  /**
   * Weighted semantic relevance scoring for local offline/cached articles.
   * Returns 0 if no meaningful match, > 0 ranked score otherwise.
   */
  function scoreArticle(article, rawQuery, interpretation, noteText = "") {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q) return 1;

    const pmidClean = q.replace(/^pmid\s*:?\s*/i, "").trim();
    if (article.pmid && String(article.pmid).toLowerCase() === pmidClean) return 1200;
    if (article.doi && article.doi.toLowerCase() === q) return 1200;

    const titleLow = normalizeQuerySpelling(article.title || "").toLowerCase();
    const summaryLow = normalizeQuerySpelling(
      `${article.clinicalSummary?.chairsidePearl || ""} ${article.clinicalSummary?.caseIndication || ""} ${
        article.clinicalSummary?.mechanicsProtocol || ""
      } ${article.clinicalSummary?.treatmentOutcome || ""}`
    ).toLowerCase();
    const metaLow = `${article.authors || ""} ${article.affiliation || ""} ${article.journalTitle || ""} ${
      article.journalFullTitle || ""
    } ${(article.keywords || []).join(" ")} ${(article.meshTerms || []).join(" ")} ${noteText || ""}`.toLowerCase();
    const absLow = normalizeQuerySpelling(article.abstractText || "").toLowerCase();
    const fullText = `${titleLow} ${summaryLow} ${metaLow} ${absLow}`;

    // Exact phrase boost
    if (titleLow.includes(q)) return 260;
    if (summaryLow.includes(q) || metaLow.includes(q)) return 180;
    if (absLow.includes(q)) return 130;

    const interp = interpretation || interpretLocally(rawQuery)?.interpretation;
    if (!interp) return 0;

    const wordSet = new Set(fullText.split(/[^a-z0-9]+/).filter((w) => w.length >= 5));
    let score = 0;
    let kwHits = 0;

    const expanded = Array.isArray(interp.expandedKeywords) ? interp.expandedKeywords : [];
    for (const rawKw of expanded) {
      const kw = normalizeQuerySpelling(rawKw).toLowerCase().trim();
      if (!kw || kw.length < 2) continue;
      let hitHere = false;
      if (titleLow.includes(kw)) {
        score += 42;
        hitHere = true;
      } else if (summaryLow.includes(kw)) {
        score += 28;
        hitHere = true;
      } else if (metaLow.includes(kw)) {
        score += 24;
        hitHere = true;
      } else if (absLow.includes(kw) || tokenMatchesText(kw, fullText, wordSet)) {
        score += 16;
        hitHere = true;
      }
      if (hitHere) kwHits++;
    }

    // Category / Stage / Mechanics alignment bonuses
    if (interp.suggestedCategory && interp.suggestedCategory !== "all" && (article.categories || []).includes(interp.suggestedCategory)) {
      score += 18;
    }
    if (interp.suggestedStage && interp.suggestedStage !== "all" && (article.patientStages || []).includes(interp.suggestedStage)) {
      score += 14;
    }
    if (interp.suggestedMechanics && interp.suggestedMechanics !== "all" && (article.mechanics || []).includes(interp.suggestedMechanics)) {
      score += 14;
    }

    // Also check meaningful raw query words directly
    const rawTokens = normalizeQuerySpelling(q)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
    let rawWordHits = 0;
    for (const tok of rawTokens) {
      if (tokenMatchesText(tok, fullText, wordSet)) {
        score += titleLow.includes(tok) ? 26 : 12;
        rawWordHits++;
      }
    }

    if (kwHits === 0 && rawWordHits === 0) return 0;
    if (rawTokens.length >= 3 && kwHits === 0 && rawWordHits < 2) return 0;
    return score;
  }

  /**
   * Cache helpers for Gemini AI query interpretations
   */
  function loadAiCache() {
    if (!STORAGE) return {};
    try {
      return JSON.parse(STORAGE.getItem(CACHE_KEY) || "{}") || {};
    } catch (_) {
      return {};
    }
  }

  function saveAiCache(mapObj) {
    if (!STORAGE) return;
    try {
      const entries = Object.entries(mapObj || {});
      if (entries.length > MAX_CACHE_ENTRIES) {
        entries.sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0));
        mapObj = Object.fromEntries(entries.slice(0, MAX_CACHE_ENTRIES));
      }
      STORAGE.setItem(CACHE_KEY, JSON.stringify(mapObj));
    } catch (_) {}
  }

  function makeAiCacheKey(query, ctx = {}) {
    return `${String(query || "").trim().toLowerCase()}|${ctx.activeCategory || "all"}|${ctx.activeStage || "all"}|${ctx.activeMechanics || "all"}`;
  }

  function getUserApiKey() {
    if (!STORAGE) return "";
    try {
      return (STORAGE.getItem(USER_KEY_STORAGE) || "").trim();
    } catch (_) {
      return "";
    }
  }

  function setUserApiKey(key) {
    if (!STORAGE) return;
    const clean = String(key || "").trim();
    if (clean) STORAGE.setItem(USER_KEY_STORAGE, clean);
    else STORAGE.removeItem(USER_KEY_STORAGE);
  }

  async function checkServerStatus() {
    if (typeof fetch !== "function" || typeof location === "undefined" || !/^https?:$/i.test(location.protocol)) {
      return { configured: false, offlineOrFile: true };
    }
    try {
      const res = await fetch("/api/smart-search", { method: "GET" });
      if (!res.ok) return { configured: false };
      return await res.json();
    } catch (_) {
      return { configured: false };
    }
  }

  /**
   * Direct client call fallback ONLY if user opened via file:// AND supplied their own Gemini key
   */
  async function callGeminiDirectFromFile(query, ctx, userKey, signal) {
    const prompt = [
      `Practitioner search query: "${query}"`,
      ctx.activeCategory && ctx.activeCategory !== "all" ? `Current category: ${ctx.activeCategory}` : "",
      ctx.activeStage && ctx.activeStage !== "all" ? `Current patient stage: ${ctx.activeStage}` : "",
      ctx.activeMechanics && ctx.activeMechanics !== "all" ? `Current mechanics: ${ctx.activeMechanics}` : ""
    ]
      .filter(Boolean)
      .join("\n");

    const schema = {
      type: "object",
      properties: {
        clinicalIntent: { type: "string" },
        pubmedBoolean: { type: "string" },
        expandedKeywords: { type: "array", items: { type: "string" } },
        suggestedCategory: { type: "string" },
        suggestedStage: { type: "string" },
        suggestedMechanics: { type: "string" },
        suggestedEvidence: { type: "string" },
        chairsideFocus: { type: "string" },
        relatedQueries: { type: "array", items: { type: "string" } }
      },
      required: ["clinicalIntent", "pubmedBoolean", "expandedKeywords"]
    };

    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": userKey,
        "Api-Revision": "2026-05-20"
      },
      body: JSON.stringify({
        model: "gemini-3.5-flash-lite",
        input: prompt,
        system_instruction:
          "You are an orthodontics literature specialist. Return JSON translating the practitioner query into clinicalIntent, high-recall pubmedBoolean using [tiab]/[Mesh], expandedKeywords, suggestedCategory, suggestedStage, suggestedMechanics, suggestedEvidence, chairsideFocus, and relatedQueries.",
        store: false,
        generation_config: { thinking_level: "minimal", temperature: 0.15 },
        response_format: { type: "text", mime_type: "application/json", schema }
      })
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    let txt = data.output_text || "";
    if (!txt && Array.isArray(data.steps)) {
      for (const s of data.steps) {
        if (s?.type === "model_output" && Array.isArray(s.content)) {
          txt += s.content.filter((c) => c?.type === "text").map((c) => c.text).join("\n");
        }
      }
    }
    const parsed = JSON.parse(txt.trim());
    return { source: "gemini", model: "gemini-3.5-flash-lite", interpretation: parsed };
  }

  /**
   * Tier 2: Ask Gemini AI to interpret natural-language clinical query
   */
  async function interpretWithGemini(rawQuery, ctx = {}, { signal = null, serverConfigured = false } = {}) {
    const query = String(rawQuery || "").trim();
    if (query.length < 3 || isDirectIdentifierQuery(query)) return null;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return null;

    const ck = makeAiCacheKey(query, ctx);
    const cache = loadAiCache();
    const hit = cache[ck];
    if (hit && hit.data && Date.now() - (hit.ts || 0) < CACHE_TTL_MS) {
      return { ...hit.data, fromCache: true };
    }

    const userKey = getUserApiKey();
    const isFileProto = typeof location !== "undefined" && location.protocol === "file:";

    if (!serverConfigured && !userKey) {
      return null;
    }

    let payload = null;
    if (isFileProto) {
      if (!userKey) return null;
      payload = await callGeminiDirectFromFile(query, ctx, userKey, signal);
    } else {
      const headers = { "Content-Type": "application/json" };
      if (userKey) headers["x-gemini-user-key"] = userKey;

      const res = await fetch("/api/smart-search", {
        method: "POST",
        signal,
        headers,
        body: JSON.stringify({
          query,
          activeCategory: ctx.activeCategory || "all",
          activeStage: ctx.activeStage || "all",
          activeMechanics: ctx.activeMechanics || "all"
        })
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        if (errBody?.error?.code === "NO_API_KEY") return null;
        throw new Error(errBody?.error?.message || `Gemini HTTP ${res.status}`);
      }
      payload = await res.json();
    }

    if (payload && payload.interpretation && payload.interpretation.pubmedBoolean) {
      cache[ck] = { ts: Date.now(), data: payload };
      saveAiCache(cache);
      return payload;
    }
    return null;
  }

  /**
   * Recent Clinical Searches Persistence
   */
  function loadRecentSearches() {
    if (!STORAGE) return [];
    try {
      const arr = JSON.parse(STORAGE.getItem(RECENT_KEY) || "[]");
      return Array.isArray(arr) ? arr.slice(0, 6) : [];
    } catch (_) {
      return [];
    }
  }

  function saveRecentSearch(rawQuery) {
    if (!STORAGE) return;
    const clean = String(rawQuery || "").trim();
    if (clean.length < 3) return;
    const prev = loadRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase());
    const next = [clean, ...prev].slice(0, 6);
    try {
      STORAGE.setItem(RECENT_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function clearRecentSearches() {
    if (!STORAGE) return;
    try {
      STORAGE.removeItem(RECENT_KEY);
    } catch (_) {}
  }

  /**
   * Build grouped autocomplete suggestions for #searchSuggestDropdown
   */
  function getAutocompleteSuggestions(rawQuery, { articles = [], categories = [], customTopics = [] } = {}) {
    const q = normalizeQuerySpelling(rawQuery || "").trim().toLowerCase();

    if (!q) {
      const recent = loadRecentSearches().map((rq) => ({
        type: "query",
        group: "Recent Clinical Searches",
        label: rq,
        meta: "Repeat search",
        value: rq
      }));
      const examples = CURATED_PROMPTS.map((ex) => ({
        type: "query",
        group: "Try Describing a Clinical Case",
        label: ex.query,
        meta: ex.hint,
        value: ex.query
      }));
      return [...recent, ...examples].slice(0, 8);
    }

    const items = [];

    // 1. Matching clinical concepts
    for (const c of CONCEPT_CLUSTERS) {
      const hay = `${c.label} ${c.keywords.join(" ")}`.toLowerCase();
      if (c.triggers.test(q) || hay.includes(q)) {
        items.push({
          type: "query",
          group: "Smart Clinical Concepts",
          label: c.label,
          meta: c.keywords.slice(0, 4).join(" · "),
          value: q.length >= 4 && c.triggers.test(q) ? rawQuery.trim() : c.keywords[0]
        });
      }
      if (items.length >= 3) break;
    }

    // 2. Matching Favorite Topics & Categories
    for (const t of customTopics) {
      if (`${t.name} ${t.description || ""}`.toLowerCase().includes(q)) {
        items.push({
          type: "favorite",
          group: "My Favorite Topics & Categories",
          label: t.name,
          meta: "Favorite Topic",
          topicId: t.id
        });
      }
    }
    for (const cat of categories) {
      if (`${cat.label} ${cat.subtitle || ""}`.toLowerCase().includes(q)) {
        items.push({
          type: "category",
          group: "My Favorite Topics & Categories",
          label: cat.label,
          meta: "Clinical Category",
          categoryId: cat.id
        });
      }
    }

    // 3. Matching cached/offline articles
    const localInterp = interpretLocally(rawQuery)?.interpretation;
    const scoredArticles = [];
    for (const a of articles) {
      const sc = scoreArticle(a, rawQuery, localInterp);
      if (sc > 0) scoredArticles.push({ a, sc });
    }
    scoredArticles.sort((x, y) => y.sc - x.sc);
    for (const entry of scoredArticles.slice(0, 3)) {
      const a = entry.a;
      items.push({
        type: "query",
        group: "Matching Local Cases",
        label: a.title,
        meta: `${a.journalTitle || "Orthodontics"} · ${a.pubYear || ""}${a.pmid ? ` · PMID ${a.pmid}` : ""}`,
        value: a.pmid || a.title.slice(0, 80)
      });
    }

    return items.slice(0, 9);
  }

  return {
    CONCEPT_CLUSTERS,
    CURATED_PROMPTS,
    isDirectIdentifierQuery,
    interpretLocally,
    interpretWithGemini,
    scoreArticle,
    getAutocompleteSuggestions,
    loadRecentSearches,
    saveRecentSearch,
    clearRecentSearches,
    getUserApiKey,
    setUserApiKey,
    checkServerStatus
  };
})();
