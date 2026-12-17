# OrthoClinical (Offline Edition) — Web Application Infrastructure & Architecture

## 1. System Overview

**OrthoClinical** is a standalone, **offline-first** web application designed for practicing orthodontists, postgraduate residents, and clinical educators to keep updated, structured evidence on the treatment of diverse orthodontic cases.

Built on a zero-build, portable client-side architecture inspired by the sibling *Ortho Papers* platform, **OrthoClinical** eliminates every external runtime dependency so it operates **100% offline** out of the box—whether opened directly from disk (`file://`), launched via the bundled local Node server (`http://localhost:3040`), or installed as an offline Progressive Web App (PWA).

```
clinical-orthodontics/
├── index.html                        # Offline clinical web app shell (zero external CDN links)
├── styles.css                        # Clinical Journal UI system (Paper / Sepia / Midnight)
├── fonts.css                         # Self-hosted @font-face declarations
├── manifest.webmanifest              # Installable offline PWA manifest
├── sw.js                             # Offline-first Service Worker (Cache-First + Runtime Sync)
├── server.js                         # Zero-dependency local HTTP server (port 3040)
├── Launch OrthoClinical Offline.bat  # 1-Click Windows launcher
├── package.json                      # Standalone package manifest
├── ARCHITECTURE.md                   # Infrastructure & data flow blueprint
├── PRODUCT.md                        # Durable product specification
├── assets/
│   ├── fonts/                        # Self-hosted WOFF2 fonts (Fraunces, Instrument Sans, DM Mono)
│   └── icons/                        # App icons for offline PWA installation
├── data/
│   └── clinical-library.js           # Pre-bundled peer-reviewed clinical case & treatment database
└── js/
    ├── journals-sjr.js               # Offline SCImago Journal Rank (Q1–Q4) lookup engine
    ├── taxonomy-engine.js            # Clinical orthodontic categories, facets & Custom Topic matcher
    ├── clinical-synthesizer.js       # Offline 4-part clinical protocol parser & file importer (RIS/NBIB/XML/JSON)
    ├── offline-store.js              # IndexedDB + localStorage persistence & backup pack manager
    ├── clinical-sync.js              # Optional 1-click NCBI PubMed & Europe PMC clinical updater (when online)
    └── app.js                        # UI controller, topic builder, filters, chairside notes & exports
```

---

## 2. Three-Tier Offline Data & Storage Infrastructure

### Tier 1: Self-Contained Seed Knowledge Base (`data/clinical-library.js`)
- Ships as a standard `<script>` UMD data bundle rather than `fetch('./data.json')` alone so that opening `index.html` directly via `file://` (e.g., from a clinic desktop or USB drive without a web server) loads the complete curated clinical library immediately with **zero browser CORS blocks**.
- Every record includes verified journal metadata, ISSN, PMID/DOI, SCImago Quartile (`Q1`–`Q4`), clinical domain categories, patient growth stage, treatment mechanics, evidence level, structured 4-part clinical summary, and full abstract.

### Tier 2: Dual-Engine Client Persistence (`js/offline-store.js`)
- **Primary Engine (`IndexedDB` — `OrthoClinicalDB_v1`):**
  - Object Store `articles`: Stores user-imported clinical packs, manually added case protocols, and synced PubMed clinical studies without hitting `localStorage`'s 5 MB quota limit.
  - Object Store `notes`: Stores personal chairside clinician notes keyed by article ID.
- **Synchronous Mirror & Fallback (`localStorage`):**
  - Stores reader preferences (`theme`, `textSize`, `fontStyle`, `width`, `dimRead`), **Reader-Defined Custom Topics**, `readIds`, `savedIds`, and a fallback mirror when restricted `file://` contexts block `IndexedDB`.

### Tier 3: Offline Update & Optional Sync Channels (`js/clinical-synthesizer.js` & `js/clinical-sync.js`)
1. **Air-Gapped File Import (100% Offline):**
   - **`.json` Knowledge Packs:** Merge curated or colleague-exported `OrthoClinical` packs seamlessly with deduplication by `DOI`, `PMID`, and normalized title.
   - **`.ris` (Zotero / EndNote / Mendeley) & `.nbib` / `.txt` (PubMed MEDLINE format) & `.xml` (PubMed XML):** Client-side parsers extract titles, authors, journals, ISSNs, dates, DOIs/PMIDs, and abstracts, then automatically run the **Taxonomy Engine**, **SCImago SJR Matcher**, and **Clinical Protocol Synthesizer**.
   - **Manual Case / Protocol Entry:** Built-in offline form allowing clinicians to record study club summaries or clinic treatment protocols directly into their library.
2. **Optional Online PubMed Clinical Sync (`navigator.onLine`):**
   - When internet connectivity is available, clicking **Sync Online Updates** queries NCBI PubMed E-Utilities (`esearch` + `efetch`) for recent clinical orthodontic treatment studies (RCTs, systematic reviews, clinical cohorts across core orthodontic journals), merges new entries into `IndexedDB`, and caches them permanently for offline reading.

---

## 3. Clinical Category Taxonomy & Reader-Defined Topic Engine (`js/taxonomy-engine.js`)

To make navigation intuitive for visitors while giving clinicians full control over defining their own clinical topics, classification operates on **three composable layers**:

### Layer A: 10 Core Clinical Orthodontic Categories
1. `class-ii` — **Class II Malocclusion** (Mandibular advancement, functional appliances, molar distalization, Class II camouflage)
2. `class-iii` — **Class III & Protraction** (Facemask, BAMP bone-anchored protraction, Class III camouflage & mechanics)
3. `vertical` — **Vertical Control (Open & Deep Bite)** (Posterior intrusion with TADs, hyperdivergent control, deep-bite leveling)
4. `transverse` — **Transverse & Expansion** (RPE, MARPE/MSE skeletal expansion, SARPE, crossbite correction)
5. `impactions` — **Impacted Canines & Eruption** (Palatal/buccal canine exposure, traction biomechanics, root resorption safety)
6. `aligners` — **Clear Aligner Therapy** (Staging, attachments, extraction space closure, movement predictability)
7. `tads` — **TADs & Skeletal Anchorage** (IZC, buccal shelf, palatal miniscrews, en-masse retraction, molar protraction)
8. `fixed-mechanics` — **Fixed Appliances & Archwires** (Bracket prescriptions, torque control, friction/sliding mechanics, finishing)
9. ` interdisciplinary` — **Orthognathic & Interdisciplinary** (Surgery-first protocols, perio-ortho, airway/OSA, TMJ considerations)
10. `retention-safety` — **Retention, Stability & Safety** (Bonded vs VFR retainers, relapse prevention, EARR root resorption, white spot lesions)

### Layer B: Chairside Case Facets (Multi-Dimensional Filtering)
Visitors can refine any category (or combine facets across all categories) by:
- **Patient Growth Stage:** `Growing / Mixed Dentition` · `Adolescent` · `Adult / Non-Growing`
- **Treatment Mechanics:** `Fixed Appliances` · `Clear Aligners` · `TADs / Skeletal Anchorage` · `Orthopedic / Functional` · `Surgical / Interdisciplinary` · `Retention / Preventive`
- **Evidence Level:** `Guideline / Meta-Analysis` · `Systematic Review` · `Randomized Trial (RCT)` · `Clinical Cohort / Comparative` · `Case Protocol`
- **Journal Rank:** SCImago `Q1` · `Q2` · `Q3` · `Q4` · `Protocol / Unranked`

### Layer C: Reader-Defined Custom Topics (`CustomTopicSchema`)
Visitors can click **`+ Define Your Topic`** (or **"Save Current Filter as Topic"**) to build persistent custom topic lenses:

```json
{
  "id": "topic_custom_1734381200",
  "name": "Adult Open Bite (Aligners + TADs)",
  "description": "Anterior open bite closure in non-growing patients using aligners or miniscrew molar intrusion",
  "color": "teal",
  "categories": ["vertical", "aligners", "tads"],
  "stages": ["Adult / Non-Growing"],
  "mechanics": ["Clear Aligners", "TADs / Skeletal Anchorage"],
  "includeKeywords": ["open bite", "intrusion", "hyperdivergent"],
  "excludeKeywords": ["deciduous"],
  "matchMode": "smart"
}
```
Custom topics evaluate dynamically against the entire offline database (including newly imported or synced papers) and appear as pinned first-class tabs in the visitor's **My Defined Topics** bar.
