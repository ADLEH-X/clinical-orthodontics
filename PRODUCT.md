# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Zero-build vanilla HTML5, CSS3, and ES6+ JavaScript inside an independent `clinical-orthodontics/` directory, paired with self-hosted `.woff2` typography, an offline Service Worker (`sw.js`), `IndexedDB` + `localStorage` persistence, and an optional zero-dependency Node.js local HTTP server (`server.js` + Windows `.bat` launcher).

## Users

Practicing clinical orthodontists, orthodontic residents/postgraduates, and clinical faculty looking up current, evidence-based treatment protocols and outcome studies for diverse orthodontic cases—often in clinics with restricted or unreliable Wi-Fi, during case-planning sessions, study clubs, or travel.

## Product Purpose

An offline-first clinical orthodontics knowledge and literature web application (`OrthoClinical`) that helps clinicians stay updated on the treatment of various orthodontic cases. Visitors can immediately browse structured clinical categories, filter by patient growth stage and appliance mechanics, define and save their own custom clinical topics, attach personal chairside notes, and update their offline library via local knowledge packs or optional one-click PubMed sync when online.

## Positioning

Unlike general live-only literature search engines or the sibling AI-focused research feed, `OrthoClinical` runs 100% offline from first open (both via direct `file://` launch and installed PWA Service Worker), organizes peer-reviewed orthodontic literature around real chairside malocclusion and treatment mechanics categories, lets each clinician define persistent custom topics matching their caseload, and translates abstracts into four-part clinical treatment summaries (Case & Indication, Mechanics & Protocol, Treatment Outcome, Chairside Clinical Pearl) verified with SCImago Journal Quartiles (Q1–Q4).

## Operating Context

- Used during chairside treatment planning, morning case conferences, residency seminars, and personal reading on desktop laptops or tablets.
- Must operate reliably with zero internet connection (self-hosted fonts, bundled clinical evidence dataset, offline SCImago SJR journal database, client-side deterministic clinical abstract parser, and local IndexedDB/localStorage storage).
- Existing files in the parent `AI + Orthodontics` directory must remain completely untouched; `clinical-orthodontics/` is a standalone, self-contained application folder.

## Capabilities and Constraints

- **100% Offline Execution:** Works immediately via direct `index.html` open (`file://`) and via local server (`http://localhost:3040`) with Service Worker offline caching. Zero external CDN dependencies (no external Google Fonts or external icon stylesheets).
- **Clinical Taxonomy & Multi-Facet Case Filtering:** Structured categories covering Class II, Class III, Vertical Control (Open/Deep Bite), Transverse/Expansion (RPE/MARPE), Impacted Canines, Clear Aligners, TADs & Skeletal Anchorage, Fixed Mechanics, Orthognathic/Interdisciplinary, and Retention/Safety—combinable with Patient Growth Stage, Appliance Mechanics, SCImago Quartile (Q1–Q4), and Evidence Level filters.
- **Reader-Defined Custom Topics:** Interactive topic builder allowing visitors to define, color-label, edit, and save custom clinical topics (combining categories, patient stages, mechanics, inclusion/exclusion keywords) persisted locally on their device.
- **Offline Library Updates & Portability:** Client-side import of `.json` Knowledge Packs, `.ris` (Zotero/EndNote), and PubMed `.nbib` / `.xml` exports; manual clinical case/entry creation; full offline library backup export (`.json`, `.ris`, `.bib`, `.csv`); plus optional one-click live NCBI PubMed + Europe PMC clinical orthodontics sync whenever online.
- **Chairside Personal Notes & Reading Comfort:** Per-article offline clinician notes, Saved Case Reading Lists, Read/Unread tracking, and Paper / Sepia / Midnight eye-comfort themes with adjustable typography and reading width.

## Brand Commitments

- Shares the established editorial "Clinical Journal" heritage of the sibling `Ortho Papers` project (warm bone-paper reading ground, Sepia and Midnight modes, SCImago Q1–Q4 journal rank verification, and calm, high-contrast scholarly typography) adapted specifically for clinical case treatment and 100% self-hosted offline operation.

## Evidence on Hand

- Curated seed database of real, peer-reviewed clinical orthodontic treatment studies (RCTs, systematic reviews, meta-analyses, and prospective clinical cohorts) from leading orthodontic journals (*AJODO*, *The Angle Orthodontist*, *European Journal of Orthodontics*, *Progress in Orthodontics*, *Orthodontics & Craniofacial Research*, *Korean Journal of Orthodontics*, *Seminars in Orthodontics*) with verified PMIDs/DOIs and SCImago SJR metrics.
- Offline SCImago Journal Rank (SJR) orthodontic and dental journal lookup database.

## Product Principles

1. **Offline Certainty First:** Every core feature—browsing, searching, category filtering, defining custom topics, SCImago quartile inspection, clinical summaries, notes, and citation export—must work instantaneously without network access.
2. **Clinician-Defined Wayfinding:** Let the visitor find evidence the way orthodontists think about patients—by malocclusion/problem category, growth stage, treatment mechanics, or their own saved custom topic definition.
3. **Chairside Actionability Over Raw Abstracts:** Surface patient indications, appliance mechanics/force protocols, quantified outcomes, and clinical pearls clearly while keeping the full abstract and verification identifiers (PMID, DOI, SJR Quartile) one click away.
4. **Effortless Zero-Setup Portability:** Openable directly from a folder or USB drive, or installable as an offline local web app, with clean file-based import/export for updating and sharing clinical packs.
