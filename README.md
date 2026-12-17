# OrthoClinical — Offline Clinical Orthodontics Reference

> **Live Global PubMed Orthodontics + Offline-First Chairside Reference**  
> Built for busy clinical orthodontists—connected live to **NCBI PubMed** across **115,000+ published orthodontic articles worldwide** (every journal, country, and publication year) with strict orthodontic relevance verification, **10 clinical categories**, **My Favorite Topics**, **SCImago Journal Quartiles (Q1–Q4)**, **color-coded stage, mechanics, and evidence chips**, **takeaway-first clinical briefs**, a **dark-mode toggle**, a **real-time device clock**, and automatic offline caching in `IndexedDB`.

---

## Key Capabilities

1. **100% Offline Execution Out of the Box (`file://` & Offline PWA):**
   - Pre-bundled with **33 peer-reviewed clinical orthodontic studies** (RCTs, systematic reviews, meta-analyses, and clinical cohorts from *AJODO*, *The Angle Orthodontist*, *European Journal of Orthodontics*, *Progress in Orthodontics*, and *Orthodontics & Craniofacial Research*).
   - All typography (`Fraunces`, `Instrument Sans`, `DM Mono`) is **self-hosted locally as `.woff2` files**—no internet or external CDN required.
   - Works immediately when double-clicking `index.html` directly from a folder/USB drive, or as an installable offline PWA via `Launch OrthoClinical Offline.bat`.

2. **Clinical Orthodontic Taxonomy & My Favorite Topics:**
   - **10 Core Clinical Categories:** *Class II Malocclusion*, *Class III & Protraction*, *Vertical Control (Open & Deep Bite)*, *Transverse & Maxillary Expansion (RPE/MARPE)*, *Impacted Canines & Eruption*, *Clear Aligner Biomechanics*, *TADs & Skeletal Anchorage*, *Fixed Appliances & Archwires*, *Orthognathic & Interdisciplinary*, and *Retention, Stability & Tissue Safety*.
   - **Color-Coded Case Profile Filters:** Narrow any category by **Patient Stage**, **Mechanics / Appliance**, **Evidence Level**, and **SCImago Quartile (`Q1–Q4`)**.
   - **My Favorite Topics:** Visitors can star, color-tag, and save favorite clinical topics combining categories, case stages, mechanics, and custom inclusion/exclusion keywords—or save any active filter combination in one click (`Save as Favorite`), persisted on-device across sessions.

3. **4-Part Chairside Clinical Cards & Personal Notes:**
   - Every study is structured into **Case & Indication**, **Mechanics & Protocol**, **Treatment Outcome**, and a highlighted **Chairside Clinical Pearl**, alongside an inline offline **My Chairside Note** editor.

4. **Live Global PubMed Connection + Air-Gapped Offline Resilience:**
   - **Global PubMed Literature Engine (`Updates` & Live Search):** Connects directly to **NCBI PubMed E-Utilities** across all orthodontic and international dental journals worldwide (with or without abstracts), supports **deep pagination (`Load Next 40 Articles from PubMed`)** and **Publication Year windows (`Years: All PubMed` / `30d` / `90d` / `2026` / `2020–2023` / `Archive <2010`)**, and verifies every record through an orthodontic relevance guard.
   - **Automatic Offline Caching:** Every loaded PubMed page is automatically cached in `IndexedDB` so articles remain readable without internet access.
   - **Offline File Import:** Import `.json` Knowledge Packs, `.ris` (Zotero/EndNote), `.nbib` (PubMed MEDLINE), or `.xml` (PubMed XML) 100% offline in the browser via **Library**, or add clinic protocols manually.
   - **Portable Backup:** Export your complete offline database (including favorite topics and personal chairside notes) as a `.json` pack, or export citations as `.ris`, `.bib`, or `.csv`.
   - **Dark Mode & Real-Time Device Clock:** Toggle light/dark mode directly from the header moon/sun button, and view a live clock synced to your device's local timezone in the masthead.

---

## Quick Start

- **Zero-Server Offline Open:** Double-click `index.html` in any modern browser.
- **Local PWA Server (Port 3040):** Double-click `Launch OrthoClinical Offline.bat` or run:
  ```bash
  node server.js --open
  ```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the complete offline data-flow and storage infrastructure specification.
