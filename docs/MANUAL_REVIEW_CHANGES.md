---
created: 2026-09-27
updated: 2026-09-27
---

# Manual Review Changes

Lists the founder's publication-review notes, applied workbook corrections, deployed code changes, and completed duplicate cleanup.

## Applied Duplicate Cleanup — 27 September 2026, 22:57 Jerusalem

The founder's **Cleanup** instruction released the previous data hold. Applied the deployed 0.8.6/library 25 rules to the current workbook; no new code or deployment was needed.

| Change | Before | After |
|---|---:|---:|
| Stored publications | 8,657 | 8,294; 363 duplicate rows merged |
| Current 2026+ Publications and Classification | 394 | 268; 114 duplicate rows merged and 12 rows deferred to stored history |
| Manual review text cells | 35 | 34; all 35 original texts retained, with two texts joined |
| Explicit Yes-space review corrections | 27 | All retained |
| Delivery ledger / ScanStatus records | 122 / 332 | Unchanged |
| Deployed duplicate preview | 363 proposed removals | Zero remaining removals |

Same-title records prefer a DOI, then a journal version when both have DOIs. Canonical rows retain merged member associations, author metadata, provenance and old identity aliases under the deployed rules. Ten groups have preferred versions older than 2026, accounting for the 12 visible rows deferred to history. Current results contain 111 Yes decisions. The A&A `/pdf` identity now resolves to the registered journal DOI, with its review note retained. All seven duplicate annotations remain literal historical review text on their canonical rows.

Native value readback matches the exact plan, formatting/dashboard formula checks pass, and all prior delivery identities resolve to retained canonical aliases. The live deployed recheck reports **8,294 before / 8,294 after / zero removed**. Screenshot capture timed out, so no screenshot pass is claimed. No collection, enrichment, classification command or mail was invoked. Collection stays held. Ignored `.personal/duplicate-cleanup-20260927/` contains the original snapshots, exact atomic requests, row mapping and verification evidence.

The row numbers below are the **pre-cleanup 22:30 snapshot**. The current duplicate-note locations are recorded in the table below; other historical rows have also shifted. Three explicit guidance overrides formerly at rows 50/57/58 are now at 45/52/53. The repaired link formerly at row 137 is now on the canonical journal record at row 94.

Reviewed **35 notes** in Asri Publications: 27 `Yes space`, seven `duplicate`, and one `Unavailavble Link`. Applied targeted edits at **27/09/26 22:30 Jerusalem**. No classification command, collection, enrichment, trigger change, or mail delivery was invoked.

## Applied Classification Corrections

All 27 rows changed from **No to Yes**. Matching Classification rows retain their publication keys and now record `Manual review: Yes space`, rule `manual-review-1`, and the correction timestamp. PublicationData bibliographic fields remain unchanged for these corrections.

| Publications row | Article |
|---|---|
| 4 | Pulsed feedback control for directional rendezvous on eccentric orbits under propulsion constraints |
| 8 | Direct derivation of short-periodic J₂ corrections |
| 11 | Transient-collision trajectories in Hill’s problem with an oblate primary: application to the Mars-Deimos system |
| 45 | Author Correction: The bound origin of low-mass stellar binaries |
| 49 | Low-Thrust Orbital Differential Games with Speed Constraint Enforcement Using Cost Weighting |
| 50 | Linear Quadratic Powered Descent With Bounded Thrust and Ground-Collision Avoidance |
| 56 | Low-Thrust Orbital Linear-Quadratic Differential Games With Terminal Speed Constraints |
| 57 | Optimal 3D Soft Landing Guidance With Approach Angle Path Constraints |
| 58 | Optimal Powered Descent Guidance with Pyramid-Shaped Approach-Angle Constraints |
| 67 | Identifying a Circum-jet Southern Ring Counterpart to the Northern Jet of the Crab Nebula |
| 72 | The Early R-Process Nucleosynthesis Scenarios |
| 89 | The Powerful Shocks in RS Oph: NuSTAR X-Ray Data and a Complete Review |
| 91 | Variability of the X-Ray-obscuring Wind in Mrk 335 with the XMM-Newton Reflection Grating Spectrometer |
| 93 | The Dynamic Central Environment of NGC 3516 Revealed by XRISM |
| 94 | XRISM Spectroscopy of Variable Accretion-driven Disk Winds in NGC 4151: When, Where, and How Fast Outflows are Launched |
| 99 | Delving into the depths of NGC 3783 with XRISM |
| 100 | High-spectral-resolution X-Ray Observations of the Evolved Supermassive Stellar Binary System η Carinae: Fe K α Band Profile Revealed with XRISM |
| 101 | Chemical enrichment of the Perseus cluster core seen by XRISM /Resolve |
| 110 | Harmonic-decomposition approach to dynamical friction for eccentric orbits |
| 127 | Building three-dimensional giant stellar models for common envelope simulations |
| 130 | A XRISM/Resolve View of the Dynamics in the Hot Gaseous Atmosphere of M87 |
| 133 | Resolving the Multiple Component Outflows in PG 1211+143. II. The Soft X-Ray View of the Ultrafast Outflow |
| 135 | Observation of a Solar-like Magnetic Reconnection Event in an AGN Corona with XRISM |
| 141 | Correlation between H α Emitters and Their Cosmic Web Environment at z ∼ 1 |
| 149 | The Onset of a Compton-thick Wind in GX 13+1 |
| 151 | High Spectral Resolution X-ray Observations of the Evolved Supermassive Stellar Binary System $?$ Carinae - Iron K$?$ Band Profile Revealed with XRISM |
| 169 | Chemical enrichment of the Perseus cluster core seen by XRISM/Resolve |

## Applied Link Correction

**Publications!C137** and **PublicationData!E8400** changed from `https://doi.org/10.1051/0004-6361/202557710/pdf` to [the registered DOI](https://doi.org/10.1051/0004-6361/202557710). [Crossref's exact DOI record](https://api.crossref.org/works/10.1051/0004-6361/202557710) confirms the title *Delving into the depths of NGC 3783 with XRISM* and canonical URL.

The malformed resolver route returns **404**. Canonical resolver and publisher requests return **403** to the automated client, so the registered link is repaired but accessible full text is not verified. The stored DOI/key ending in `/pdf` was unchanged during the 22:30 correction pass. The subsequently authorized cleanup absorbed it into the existing canonical journal record, retaining its old identity alias and review text.

## Code Changes — Deployed 0.8.6/library 25

The founder subsequently authorized deployment and the duplicate check. **Runtime 0.8.6/library 25 is deployed**: all 21 runtime files and all four menu files match the tested source, and the menu pins immutable version 25. Runtime uploaded at 22:42:17 Jerusalem; menu uploaded at 22:43:37.

- Added explicit astronomy terms: stellar binaries/models, nebulae, r-process nucleosynthesis, cosmic web, active galactic nuclei/AGN, Seyfert, numbered NGC/Mrk objects, M87, RS Oph, GX objects, Perseus cluster, NuSTAR, XMM-Newton, XRISM, and Mars-Deimos.
- Added eccentric orbits, orbit propagation, orbital perturbations/elements, and orbital differential/linear-quadratic games. Atomic/electron orbitals remain excluded.
- Extended central abstract statements to first-person singular and papers that explicitly “consider” their application. Background-only and speculative mentions still cannot establish Yes.
- Explicit whole-line `Yes space`/`No space` notes override automatic rules. `duplicate`, link notes, and speculative instructions do not change classifications.
- Review text follows DOI aliases or exact titles when results reorder or merge. Conflicting reviews or unmatched annotated publications stop before results are replaced.
- A&A `/pdf` document suffixes are corrected on **new provider intake only**. Other DOI suffixes and existing stored identities remain unchanged.
- Duplicate title identity now handles `PG 1211+ 143` versus `PG 1211+143`, and `K$α$`/`K$\alpha$` versus `K α`/`Kα`. Numbered studies I/II and different catalog numbers remain separate. No fuzzy title matching was added.

The new automatic rules classify **24 of the 27** reviewed papers as Yes from their saved title/abstract alone. Three guidance papers remain ambiguous under the automatic policy and use the founder's explicit review override: rows **50, 57, 58**.

## Duplicate Notes — Cleanup Applied

| Original annotated row | Original matching rows | Current row | Applied action |
|---|---|---|---|
| 6 | 284 | 6 | Retained DOI version |
| 40 | 356 | 35 | Retained DOI version |
| 52 | 347 | 47 | Retained DOI version |
| 98 | 170, 201 | 93 | Retained journal DOI version |
| 129 | 247 | 124 | Merged numeric-spacing title variant |
| 159 | 227 | 142 | Retained DOI version |
| 167 | 163, 164, 212 | 148 | Merged math-rendering variants; retained journal DOI |

All seven annotations are preserved on the canonical records. The founder released the wait instruction, and duplicate cleanup is complete.

## Verification

All **195 tests pass**, including seven new regressions for terms, negative cases, manual overrides, review reordering, journal alias transfer, conflict/unmatched protection, provider DOI routing, and title rendering. `git diff --check` passes.

Native Sheets readback verifies exactly **28 changed Publications cells**, **108 Classification cells**, and **one PublicationData link cell**: **137 cell values total**. All **394 result rows**, all **35 review texts**, and the remaining result values are unchanged. Cell validation, notes, and visual formatting remain unchanged; the two repaired hyperlinks point to the new URL. Sources and delivery history were not written.

Before/after evidence and the exact update plan are stored locally in ignored `.personal/manual-review-20260927/`.

The deployed read-only duplicate check completed: **8,657 before / 8,294 after / 363 proposed removals**. This is nine more than the previous 354-removal preview. A separate DOI audit finds zero duplicate normalized DOI groups. Before/after native reads of all Publications!A:J values, all PublicationData!D:J values and RunStatus!A:C are identical. No rows were removed; all 27 manual corrections and 35 review texts remain. Deployment and preview evidence is in ignored `.personal/manual-review-release-086/`.

The preceding verification paragraphs describe the deployment/correction checkpoints before cleanup. The completed cleanup section above supersedes their unchanged-row counts and removal hold; no further duplicate cleanup is needed at this checkpoint.
