---
created: 2026-09-27
updated: 2026-10-05
---

# Asri Agent Testing

Defines publication-specific checks, legacy regressions, and the limits of live verification.

## Timeout and Lock Recovery Verification — 5 October 2026

`npm run validate` passed **215 checks** in the local workspace, which also contains undeployed 0.9.0 source-adapter work. Separately, **179 publication tests** passed against an isolated copy of the live runtime plus the scoped recovery fix. These counts describe different suites; they do not claim that all local source was deployed. `git diff --check` also passed.

The five added tests in [publications.test.js](../tests/publications.test.js) cover:

| Regression test | Verified behavior |
|---|---|
| `hard execution termination retains recovery and resumes the same selected task` | A VM execution deadline interrupts an infinite loop; recovery survives, cleanup queues the task, and the same selection later completes. |
| `failed recovery trigger creation retains the previous continuation and does not start work` | Failure to create the replacement leaves the existing trigger intact and prevents work from starting. |
| `normal provider cooldown replaces emergency recovery with the requested delay` | The seven-minute fallback is replaced with the provider's requested delay, retaining one selected continuation. |
| `idle recovery does not resume stopped or failed selected tasks` | Stopped, Error and Completed selections remain inactive. |
| `task-control lock contention preserves a retry even when status cannot be updated` | A busy user lock does not turn the task into Error or remove its retry. |

Runtime HEAD file readback and the bound-menu library **32** pin were verified. Live startup reached Collection and saved a source page at 09:05 Israel time with a recovery trigger present. See [STATUS.md](STATUS.md#timeout-recovery-fix--5-october-2026) for timestamps, the intermediate library 31 failure and deployment scope. Real hard-timeout recovery, full-cycle completion and email receipt remain unverified. No new run is required merely to validate these documentation changes.

## Twice-Monthly Delivery Verification — 2026-09-29

`npm run validate` passes **206 tests** on runtime 0.8.9. Focused checks cover both monthly dates and timezone, repeat-safe trigger installation, scheduled reopening and archiving of completed source checkpoints, operator-stop and active-stage precedence, three-recipient MailApp quota, Bcc routing, and member-first email author order without changing stored author arrays. Runtime HEAD and menu readback match all local upload files; menu pins immutable library 30. The Asri editor confirmed two enabled monthly triggers with the intended day/hour and immediate failure alerts. No scheduled cycle or email has run yet, so 09:00 completion and receipt at each destination remain open.

## Previous 0.8.8 Local Validation — 2026-09-29

Run `npm run validate` from the project root. The dependency-free Node VM suite passes **201/201 tests** for runtime **0.8.8/library 29**. New checks preserve distinct provider-associated DOIs unless a DOI-less version links them, and verify that empty collection pages advance the saved cursor without a second full PublicationData write. A deterministic 120-case randomized comparison against the prior committed deduplication code produced identical serialized outputs. One synthetic 4,000-record shared-provider benchmark measured roughly **92 ms before / 24 ms after**; it does not measure live Google Sheets latency or provider behavior. `git diff --check` passes. Runtime HEAD and immutable version 29 match all 21 local files; the bound menu's four files match readback and pin 29. RunStatus Version readback shows 0.8.8 with Phase NA and selected Pipeline Completed. No live processing was started to manufacture a performance result.

The older test counts and deployment statements below are dated checkpoints. They do not supersede the 0.8.9 verification above or the current live-release state in [STATUS.md](STATUS.md).

## Current-Data Cleanup Verification — 2026-09-27

The founder-authorized migration uses the unchanged deployed 0.8.6/library 25 policy, whose release suite passed **195 checks**. A read-only local VM plan checks canonical selection, member/provenance/identity preservation, manual overrides, title boundaries, year filtering and idempotence before writing. Complete native value readback matches the applied plan: **8,657 → 8,294** stored records and **394 → 268** current results. All 35 review texts and 27 explicit Yes corrections survive; 122 delivery rows, 332 scan rows and overflow values are identical. Previous sent identities resolve through canonical aliases. Independent DOI uniqueness and local repeated-dedup checks pass.

Native metadata comparison defaults omitted grid offsets to zero and maps retained cells across deleted rows. It verifies **13,657 retained cells** across affected storage, results, classifications and status: existing formats, validation, cell notes and chips are preserved; 338 returned D:F dashboard cells retain values/formulas. Only canonical hyperlink targets and the planned audit-row style copy are exempted from exact format comparison. Live deployed **Preview duplicate cleanup** reports **before 8294 / after 8294 / removed 0** in the native dialog. Screenshot capture timed out; no screenshot pass is claimed. Evidence is in ignored `.personal/duplicate-cleanup-20260927/`. No source code changed, and no collection, enrichment, classification or mail command was run. Earlier held-migration sections below describe historical checkpoints.

## Manual Review Rules — Deployed 0.8.6

All **195 checks pass**. Seven added regressions cover reviewed astronomy/orbit terms with non-space and background/speculative negatives, explicit Yes/No overrides, review text following reordered DOIs, journal alias transfer, pre-write conflict/unmatched protection, A&A intake-only PDF route correction, and catalog/math title equivalence without collapsing different numbered studies. Saved identities retain their original DOI until approved cleanup. Native readback verifies 137 applied workbook cell-value corrections, all 394 result rows and all 35 review texts retained, and unchanged validation/notes/visual formatting apart from repaired hyperlink destinations. Runtime 0.8.6/library 25 and all four menu files are source-verified. The deployed read-only duplicate preview proposes 363 removals (8,657 to 8,294), and bounded Publications/PublicationData/RunStatus readback is unchanged. Current-data cleanup remains held. Full details are in [MANUAL_REVIEW_CHANGES.md](MANUAL_REVIEW_CHANGES.md).

## DOI and Exact-Title Deduplication — 0.8.5

All **188 checks pass**. New regressions cover normalized DOI collisions with inconsistent keys, DOI preference in either discovery order, journal versus repository/conference preference, university-hosted journal records, exact title boundaries, DOI-less ambiguity, stable ties, idempotence, archived-identity reimport, year filtering after version selection, read-only preview, storage rejection before writes, and Sent-versus-Pending newsletter aliases. Existing multi-publication pagination/scope/mail fixtures now use distinct titles so they continue testing their intended behavior under the new duplicate policy. Deployment readback verifies 21 runtime and four menu files. Current-sheet migration remains explicitly on hold.

Node's built-in test runner loads Apps Script source in a VM; no runtime dependencies are required. The 0.6.4 checkpoint passed **123 tests** with zero failures. See [STATUS.md](STATUS.md) for current deployment and live verification evidence. Older counts/versions below describe rollout checkpoints.

Full-catalog regressions simulate all 252 disabled profile links and 51 member searches across automatic batches, verifying 303 distinct visits and an unchanged source catalog. Throttle checks cover retries beyond three failures, saved-page resumption, provider cooldowns with other providers progressing, recovery of old terminal HTTP 429 rows, a 24-hour maximum delay and useful continuation scheduling. HTTP 5xx still stops after three failures; fatal pipeline errors still require explicit recovery. Four new throttle regressions failed against the previous implementation before the fix. These mocks do not prove live provider access or completion.

Menu checks cover task delegation, output-workbook guards, busy/error feedback, read-only status, execution API pagination, active-state filtering, checker exclusion, HTML escaping, partial API failures, idle responses, and repeated-page refusal. Mocks do not establish live authorization or API availability; these require workbook verification.

Publication tests cover normalized DOI uniqueness, shared members, DOI-less identity and promotion, full catalog intake despite disabled scaffold flags, OpenAlex all-type pagination, Semantic Scholar offsets, actual date precision, blocked/retryable HTTP responses, phase ordering, formula-safe persistence, source failure isolation, storage failure without cursor advancement, exact DOI enrichment, and positive/negative space examples. Venue/topic labels, generic engineering terms, speculative background mentions, and acoustic-black-hole analogies cannot establish Yes.

Legacy tests retain the original scaffold's JSON/RSS, locks, source isolation, literal text, cursor recovery, and optional-trigger regressions. Legacy adapters are not the publication pipeline.

Live verification must distinguish API availability from Apps Script network availability. Local OpenAlex/Semantic Scholar probes succeeded; Scholar returned a CAPTCHA page, CRIS/ResearchGate returned HTTP 403, and Scopus encountered redirects. In Apps Script, first readback confirms real Semantic Scholar metadata, source-specific blocked statuses, and OpenAlex HTTP 429. CLI upload is verified by 12 pushed files and the Asri editor's source list.

Passing mocks do not establish exhaustive provider coverage, trigger completion, publisher-level metadata correctness, or classification accuracy across all papers. Inspect live ScanStatus/RunStatus, verify data uniqueness and member merging after the import, and independently evaluate classification on labeled examples. Record current live evidence and gaps in [STATUS.md](STATUS.md).

Logging checks use one mocked log workbook for both tabs and verify its shared ID and tab names. They cover append-only history, nested run correlation, source retries, strict schema verification, secret redaction, literal-safe values, and logging outages that preserve the original scraper exception and cursor. Live `verifyPublicationLogging` completed and appended correlated verification events before consolidation; both histories now belong to one workbook. See [logging](LOGGING.md).

Name-format checks verify plain member/author cells, legacy JSON compatibility, punctuation and association preservation, repeatable cleanup restricted to name columns, and refusal of malformed/lossy conversions before writing. Live bounded readback of both name columns across 8,317 publication rows found zero JSON wrappers. Sheets metadata confirms text formatting and wrapping; visual reinspection was unavailable because the Mac was locked.

The reported enrichment failure has a regression using the exact plain member name `Prof. Yoav Schechner`, multiline authors, and a legacy JSON name row. It verifies enrichment completes without losing keys, DOI, members, authors, or provenance. Recovery checks derive all three resumable phases from saved data, retain cursors/attempts/enrichment markers and the original error, and reject unknown scan states, malformed structured fields, duplicate keys, active phases, and concurrent writers before clearing Error.

Live recovery completed, scheduled a continuation, and the next automatic invocation started. Full identity readback retained all 8,348 keys/member IDs/member names and all 252 source scan rows unchanged. Completed enrichment markers increased from 1,684 to 1,730 with no previous completed markers lost. All 12 runtime/manifest files matched tested source; the menu binding was verified on immutable runtime version 2. Crossref throttling and incomplete source coverage remain explicit; these checks do not claim final import completion.

On-demand classification checks cover both result tabs during active collection, stored-data/cursor/phase preservation, literal-safe output, empty snapshots, duplicate-key rejection, and lock contention. Rerun checks verify new abstract evidence, DOI promotion, member merging, and removal of stale result rows. A pipeline test executes real mocked collection, enrichment, and final classification after a snapshot; busy continuations retain phase/cursors and schedule one replacement trigger. Upload and live classification evidence are recorded separately in STATUS; mocks do not prove provider access or production execution.

## Separate Stage Checks — 0.8.0

The full suite passes **168/168 tests**. New regressions exercise the real mocked controller and workers: row-specific status writes cannot replay stale job state; collection/enrichment stop before the next stage; classification preserves metadata and source progress; full pipeline retains automatic ordering; switching during acquisition or enrichment saves the in-flight result and prevents old workers from resuming; throttling and busy writers retry; starts are idempotent; invalid identities stop; stop/restart retains progress; trigger races remove only the obsolete trigger. Menu tests verify all four explicit commands and continuation forwarding.

Deployment verification compares all 19 runtime files, immutable library 19 and four menu files byte-for-byte. The Asri workbook visibly renders all four commands; the edited guide is read back. Deployment checks did not start processing or mail. Subsequent read-only status inspection at 20:31 observed independently selected Enrichment Queued then Running, with an active publication row and unchanged Collection checkpoint/last collection. This establishes live selected-worker startup; real switching, successful metadata persistence and background completion remain unverified.

## Automatic Enrichment and Minimum-Year Checks

The shipped policy enables enrichment and accepts explicit dates from 2026 onward, including later years and provider year/month precision. Scope tests reject older, undated and malformed-year values while preserving stored history. A mocked full pipeline verifies scraping, enrichment and final classification in that order; snapshots remain available during processing, and final classification waits for all unfinished eligible enrichment. OpenAlex, Crossref and Scopus requests use lower bounds without upper-year caps.

Collection-query migration tests archive saved ScanStatus rows before restarting broader searches, preserve publication/completion markers, stop without clearing checkpoints when archiving fails, and avoid repeated restarts once the scope marker matches. Published/Ready checkpoints with unfinished eligible metadata return to enrichment; provider throttling schedules a continuation without publishing results. Menu checks verify that Collect next batch calls the full pipeline, forwards its continuation, and reports automatic continuation rather than completion for an unfinished phase.

The live Flow & Commands guide is updated and visually inspected at 100% zoom. Upload/readback evidence is in [STATUS.md](STATUS.md). No live scrape, enrichment request, classification or mail was started to manufacture automatic-flow verification; trigger completion remains a live verification gap.

## Manual Enrichment and Classification Checks

Manual job checks exercise actual mocked start, enrichment, continuation, and final classification operations. They verify terminal collection prerequisites, identity validation, duplicate start handling, queued-only startup, an explicitly configured legacy pause, final classification waiting for manual enrichment, processing from 2026 onward, preserved history and completed markers, bounded batch continuation, persisted throttling retries, busy rescheduling, and fatal storage errors without result publication. Menu tests verify the combined command and continuation forwarding. These checks do not establish live provider success or background job completion; the feature is uploaded without starting a real job as a test.

The combined command and its flow guide are uploaded and native-verified with library version 8. Real manual-job trigger completion and provider requests were not invoked as a feature test. The recorded final results at 15:57 preceded this command's upload and are not manual-job completion evidence.

## Crossref Discovery Checks

At the Crossref/scope checkpoint, `npm run validate` passed 76 tests. Crossref checks cover every member (including members without profile links), stable IDs, unchanged source workbook, idempotent reconciliation, preservation of saved scan/publication data, academic-title removal, explicit aliases, optional middle initials, rejection of unrelated authors and coauthor-only affiliation evidence, DOI merging, rejected-page pagination, the offset cap, malformed responses and continuation scheduling. A live keyless query for Yoav Schechner with Technion affiliation returned HTTP 200 and candidate author/affiliation metadata. Local API access does not establish Apps Script collection success.

## Local Time Checks

Timestamp checks cover Jerusalem summer/winter conversion, midnight rollover, repeated clock times when daylight saving ends, exact `dd/mm/yy HH:mm` display, repeatable history conversion, invalid timestamps rejected before writes, unchanged scan cursors and publication dates, future log appends, and local execution-viewer timestamps with unknown-start fallback. A native-date regression checks millisecond preservation through repeated ScanStatus writes and the exact 60-second retry boundary. The Apps Script date formatter is mocked through Node’s IANA timezone data; live formatter execution and workbook readback provide the integration check.

## 2026 Scope Verification — 2026-09-27

The scope checkpoint passed 76 combined tests. Policy cases verify year-only/full dates, older/future/unknown exclusions, retained history and cursors, zero-request legacy enrichment while paused, final classification with unmodified incomplete enrichment markers, saved Enrichment phase bypass, Crossref reconciliation, and OpenAlex/Crossref query dates. At that checkpoint, live connector readback verified 88 visible publications all dated 2026 and 88 unique classification keys. The live intervention completed and RunStatus records year 2026 with enrichment Disabled. Full source availability and classification accuracy remain separate coverage limitations.

Live Apps Script Crossref collection is verified for the first member at 2026-09-27T15:31:18.407+03:00: 40 candidates examined, two accepted and persisted, exhausted search marked Partial. The request respects the active 2026 scope. Other member searches were then pending or in progress; this verifies the adapter in Apps Script without claiming full collection completion.

Live timestamp migration completed with 605 converted cells. Readback verifies local offsets across all populated timestamp columns and `Asia/Jerusalem` in both writable workbook settings. Native Runs and RunStatus render correctly at 100% zoom. The combined runtime and menu match uploaded files byte-for-byte, with menu library version 5.

Live menu verification at 15:32:24.079+03:00 displayed both an editor classification invocation and an automatic pipeline invocation with local start times and elapsed seconds. This verifies real active-execution rendering through library version 5, beyond the mocked timestamp checks.

After the first scoped collection batch, the completed 15:35:39 Jerusalem snapshot contains 112 Publications rows with zero dates outside 2026 and 112 unique Classification keys. All original 8,348 publication dates remain unchanged; all 24 added records are dated 2026. RunStatus labels Snapshot, 42 unfinished sources, and Enrichment Disabled.

## Live Activity Checks

Activity regression checks verify exact one-based ScanStatus row reporting before provider requests, member/source details, local update timestamps, immediate blank timestamps after completion or source failures, preserved pipeline continuations/checkpoints, original PublicationData row numbers after year filtering, busy workers protected from competing invocations/cleanup, idempotent legacy Phase migration, and interrupted-worker cleanup that preserves scan/publication data. A storage error remains authoritative even if activity cleanup fails. Fast loops sample progress instead of writing status for every in-memory record.

Live scheduled collection advanced through actual ScanStatus rows with local update timestamps; row 284 independently matches Prof. Amos Ori. After normal batch completion, connector readback and native RunStatus at 1636 × 1118, 100% zoom verify Phase NA, Current row NA and blank Last update, while Pipeline phase remains Collection. The temporary cleanup trigger disappeared and the pipeline continuation remained. All 14 runtime/manifest and four menu files match live source byte-for-byte; menu library version 6 is pinned. Interrupted-worker cleanup remains mock-tested because no real invocation was cancelled.

## Date and Time Display Correction

All 83 local checks passed at the timestamp checkpoint. The screenshot value `2026-09-27T15:44:22.955+03:00` now displays as `27/09/26 15:44`. Live migration completed with 578 converted cells after the active batch released its lock. Immediate bounded readback found zero ISO text in the operating timestamp columns and RunStatus values/notes. Native inspection at 100% zoom confirms RunStatus, ScanStatus, Classification, Runs, Debug and the execution viewer. ScanStatus remains a native date with precise retry timing; other operating timestamps use minute text. The 14 runtime/manifest files and four menu files match uploaded source, with library version 7 pinned.

## Findings Newsletter Checks — 2026-09-27

The original newsletter checkpoint passed 100 tests, including the concurrent manual enrichment command. Newsletter regressions exercise actual classification and mail mocks: snapshot and final sending, active-year/Yes-only selection, merged members and five requested fields, repeat suppression across snapshots/finals, DOI promotion, newly relevant stored records, refreshed/retracted pending records, free-quota deferral and independent retry, wrong accounts/missing authorization, bounded multi-issue digests, provider HTML escaping, unsafe-link rejection, missing metadata, actual date precision, and busy locks. A post-send ledger failure and an ambiguous send exception both leave Sending and suppress automatic duplicates. At that checkpoint manual enrichment completion produced an enriched final newsletter under the paused default policy.

`node tests/newsletter-preview.js` generates illustrative desktop and 390px preview files from the production renderer without sending mail. The browser runtime failed to connect; the alternate browser's URL policy then rejected local-file previews. Visual QA is not verified and no screenshots were obtained. Real Gmail delivery, new OAuth consent, triggered retries and Gmail/Outlook/mobile rendering are not established by mocks. See [NEWSLETTER.md](NEWSLETTER.md) for activation checks.

## Newsletter Formatting Checks — 2026-09-27

The final combined release passes **111 tests**, including the all-items newsletter and concurrent full-name cell-limit correction. Runtime 0.6.0 and immutable menu library 10 are uploaded with byte-for-byte source readback; release evidence is in [STATUS.md](STATUS.md). Checks cover active-member flags and catalog-header validation for grouping; every Yes type/member within 2026+ scope; exclusion of No/older items; later years and scope labels; shared DOI merging with preferred active owner or alphabetically first associated-member fallback; sorted groups; raw metadata preservation; real HTML title links; all authors in a 35-author list; initials, particles, hyphens, surname-first names, suffixes and mononyms. Missing/truncated authors and legacy detail are explicitly labeled while eligible new items send; metadata changes to sent items never cause repeats. Final fixtures require completed enrichment under automatic policy. This supersedes the earlier article/active-member exclusions and metadata hold behavior. Generated previews remain illustrative. Mocks establish no real mail receipt or rendered client QA.

## Interrupted Saved-Job Recovery Checks — 2026-09-27

A regression reproduces the reported Collect next batch skip: an orphaned manual Classification checkpoint and no worker trigger. The full command now reports Queued, restores one saved-job trigger and one pipeline continuation, and leaves source timestamps unchanged until actual collection. After saved-job completion, the mocked next pipeline run archives the old query scope, collects all sources and updates Last attempt. Repeated starts restore missing triggers without duplicates. A Sheets-timeout regression preserves the Classification checkpoint, retries once and completes; fatal storage errors still stop. Menu checks prevent any manual-job skip from displaying Completed. The combined suite passes 115 tests.

The interrupted-tab regression accepts only a truly blank NewsletterDelivery sheet, restores its exact headers, and retains strict rejection of a nonempty sheet with unknown headers. Final combined validation passes 116 tests. Live recovery now verifies the corrected Queued dialog, a restored worker, actual Collection and source Last attempt changes to 16:53. All 303 archived source checkpoints retain IDs, member IDs, platforms and URLs. Full import and email delivery are still separate verification gaps.


## Exact Metadata Recovery Checks — 0.8.2 / Library 21

`npm run validate` passes 173 checks. New regressions require exact Europe PMC DOI/title/full-author proof, reject ambiguous/unrelated responses, preserve existing identities and completion markers through cooldowns, and restrict five observed Scholar title-rendering losses to evidenced repository IDs and titles. Saved repository recovery preserves source cursors and works without spending Scholar quota. Live Europe PMC run checked 35 stored DOI gaps and persisted two abstracts with exact before/after identity, marker and ScanStatus preservation. Two metadata-only enrichment batches processed 106 saved records, then deferred at a free hourly limit. Classification-only subsequently completed a 394-record snapshot with 122 Yes classifications and an actual inbox receipt for the first 20-article batch; remaining deliveries stay in the existing durable ledger. See COLLECTION_RECOVERY for final repository and preservation evidence. Local checks do not establish recovery of held collection sources or institutional access.

Final 21:00 readback verifies 89 gained abstracts since 20:12 and complete original identity/member/provenance/marker preservation with zero duplicate keys/DOIs and unchanged source rows. The final 11 title pairs pass local regressions and deployed-source verification; 14 affected/unattempted repository records still await the correct live helper invocation. Do not treat the two zero-attempt Europe PMC executions as repository recovery. See newest closeout for held gates.
