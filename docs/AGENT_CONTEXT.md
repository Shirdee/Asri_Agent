---
created: 2026-09-27
updated: 2026-09-27
---

# Asri Agent Handoff

Gives future agents the current publication requirements, resources, and safe resumption path.

## Current Product and Verified State

Runtime **0.6.4/library 14** is uploaded under verified Asri account with founder approval. Downloaded runtime HEAD, immutable version 14 and all four menu files match local source byte-for-byte. All **123 tests pass**, including a simulated visit to all 252 profile links and 51 Crossref searches. HTTP 429 remains Retry with exponential provider cooldowns from one minute to 24 hours; old terminal HTTP 429 rows recover on the next collection/pipeline invocation without resetting cursors, counts or publication data. At 17:26 Jerusalem, RunStatus is idle between batches with Pipeline phase Collection and 8,444 publications. ScanStatus has 202 Pending, one Collecting, five Retry, 23 Complete, 42 Blocked and 30 Error rows; twelve Error rows still await the new throttle recovery. No processing or mail was started for deployment verification. Observe the next scheduled batch; live cooldown/recovery behavior and full completion remain unverified. Read the newest STATUS section for evidence.

The preceding release moved ScanStatusHistory and NewsletterDelivery into ASRI Scraper Logs. All 303 archived checkpoints and the empty delivery ledger's exact header are preserved. The originals are removed from Publications. Runtime 0.6.3 and library 13 route future archives and every newsletter ledger read/write to Logs. All 117 local tests pass; all 15 runtime and four menu files match upload readback. No live processing or mail was started for verification. Read STATUS and LOGGING for migration evidence and remaining live-write verification.

Asri Agent collects publications into a separate output workbook under **asri-recipient-1@example.invalid**. Read project rules first, then [STATUS.md](STATUS.md) for dated live evidence. The current runtime is 0.6.4; the bound menu pins immutable library version **14**. All 15 runtime/manifest files and four menu files match uploaded source byte-for-byte. The latest combined suite has **123 passing tests**.

The 27/09/26 16:15 Jerusalem read-only status check reports Published, idle Phase/row, 8,389 stored publications, and final results of 129 publications with 33 space-related decisions. All collection attempts are terminal; 243 sources have incomplete coverage. The collection is Partial. RunStatus's old Version cell still says 0.4.0 from prior initialization; deployment evidence establishes current code version. Do not run initialization solely to update that display.

## Scope and Actions

- Include all 51 members and 252 mapped profile links, plus one Crossref discovery search per member. Keep original source values, disabled preparation flags and stable IDs unchanged.
- Process explicit publication years **2026 or later**. Keep earlier/undated history stored but excluded from active results. No upper year cutoff or publication-type restriction.
- Enrich automatically after scraping and before final classification. **Asri Agent > Collect next batch** now starts/continues that bounded background pipeline. The optional **Start enrichment and classification** command operates on unfinished saved 2026 and later records after collection attempts finish. Completed markers/history survive. Final classification refuses pending in-scope enrichment. The acceptance dialog reports Queued for the saved-data job; its separate RunStatus row records progress.
- **Classify available data (snapshot)** uses stored metadata at any phase. It preserves PublicationData, source cursors, Pipeline phase and processing continuations. Newsletter queue/delivery can add independent mail triggers. Strict final classification waits for all pending in-scope enrichment.
- Snapshot and final classification queue **all** unsent 2026+ Yes publications, every type/member. Latest founder correction supersedes article/active-only exclusions. Group shared publications once under the alphabetically first active associated member (worker OR post-relevant flag 1), otherwise first associated member. Quoted HTML-linked title, every known shortened author, journal/conference, date beneath. Label incomplete metadata without blocking delivery; preserve raw cells. Newsletter only, no Word document. Emails go to Asri itself. Preserve NewsletterDelivery identity/sent history. The first email includes the unsent relevant backlog. New email authorization, real inbox delivery, triggered retries and rendered email QA remain unverified; no real job/classification/mail was started during upload verification.

## Data and Runtime Boundaries

Asri Publications holds the nine-column results, PublicationData, Classification, ScanStatus, RunStatus and Flow & Commands guide. NewsletterDelivery lives in ASRI Scraper Logs and is created there by initialization or first classification. Sources is read-only. ASRI publication scraper contains the project Drive artifacts.

The standalone runtime opens configured workbook IDs. The separate workbook-bound menu calls its pinned AsriRuntime library and forwards activity, manual-job and newsletter continuation handlers. Runtime/library calls share locks and provider properties. On the first pipeline/collection run after changing date queries, archive old ScanStatus checkpoints in ASRI Scraper Logs / ScanStatusHistory before replaying sources; Collection query scope prevents repeated resets. PublicationData and completion/sent markers stay intact. No permanent daily schedule or public endpoint is configured. Asri CLI credentials stay separate from Shir's profile; read [SETUP.md](SETUP.md) before an authorized upload. Source upload alone does not change the menu's library version.

Normalize DOI once and merge member associations/provenance. Retain DOI-less records by exact provider identity; do not infer fuzzy DOI/researcher matches. PublicationData member/author cells use plain text, one name per line; readers accept legacy JSON arrays. Preserve punctuation, identities, publication date precision and enrichment markers.

Operating timestamps display `dd/mm/yy HH:mm` in `Asia/Jerusalem`. ScanStatus stores native dates retaining milliseconds for retry timing. Other operating timestamps use minute text; publication dates keep provider precision. Live migration converted 578 cells at 15:56:55 Jerusalem. Do not restore ISO presentation in operating cells.

RunStatus's **Phase** describes an active writer; **Current row** and **Last update** sit below it. Idle Phase/row are NA and Last update blank. **Pipeline phase** is the durable checkpoint used by routing/recovery. Temporary lock-aware activity cleanup handles interrupted workers. A scheduled continuation does not mean a worker is running. `refreshPublicationActivity` reconciles idle status without starting processing.

ASRI Scraper Logs is the only active log workbook, with Runs, Debug, ScanStatusHistory and NewsletterDelivery tabs. Runs and Debug share run IDs. Keep append history; the old debug workbook is an inactive Archive backup. See [LOGGING.md](LOGGING.md).

## Constraints and Remaining Verification

All Asri work uses **free resources only**. Follow [PRD.md's free-resource policy](PRD.md#free-resource-policy). No billing activation, payment details, paid providers/inference, subscriptions/credits or trials that later charge. Verify no-charge entitlement and quota behavior before optional keys/services. Defer, stop or use a verified free fallback at a limit. API/Cloud setup approval does not authorize spending.

Classification uses conservative title/abstract rules; venues/topics cannot establish Yes and ambiguity defaults to No. Missing abstracts and unusual terminology can produce false negatives. Crossref discovery requires a matching full author name and that author's Technion affiliation. Inaccessible sites, missing identity metadata, provider throttling and incomplete author lists remain coverage limits. Final processing status does not prove exhaustive coverage or classification accuracy.

The bound monitor uses Asri's Cloud project `REPLACE_WITH_GOOGLE_PROJECT_REF` (`REPLACE_WITH_GOOGLE_PROJECT_REF`), with Apps Script API enabled and no billing account. OAuth is External / Testing, restricted to Asri. Inline process lookup and unavailable-status dashboard fallback are verified. Keep account boundaries and free-resource constraints.

If Collect next batch encounters an active saved-data job, it reports Queued, restores any missing job trigger, and queues the full flow afterward. An orphaned Classification checkpoint previously caused a false completed dialog; runtime 0.6.2/library 12 fixes it and retries transient Sheets timeouts. Source Last attempt changes only after actual collection requests. See STATUS for the 16:42 timeout evidence.

## Next Owner and Reading Routes

**Founder:** the blocked full-flow request is resumed. Let its scheduled batches continue; inspect ScanStatus Last attempt and Pipeline phase. Inspect Pipeline phase through Collection, Enrichment, Ready to classify and Published. The optional saved-data command has its own manual-job row. **DEV/QA:** verify the intended live run, delivery history, inbox receipt and client rendering after activation. Do not start live work merely to manufacture verification evidence.

Run `npm run validate` for code changes. Read [MANUAL_TASKS.md](MANUAL_TASKS.md) for menu behavior, [NEWSLETTER.md](NEWSLETTER.md) for mail recovery, [ARCHITECTURE.md](ARCHITECTURE.md) for contracts, and [SOURCES.md](SOURCES.md) for catalog provenance. Historical recovery/migration evidence stays in STATUS. After a genuine pipeline error is fixed, `resumePublicationPipeline` validates saved state without resetting cursors or completed markers; inspect state before resuming.

Preserve unrelated founder work, JobHunter and other accounts. ASRI has an independent local Git repository on `main`; its initial commit captures the current project source, tests and documentation. No remote or Git push has been created. Local credentials and deployment bindings remain excluded. This documentation update starts no processing, authorization or mail.

Recovery at 16:50 restored the blocked flow; actual source Last attempt values now show 16:53, and RunStatus shows Collection. The timeout also left an empty NewsletterDelivery tab, whose headers are repaired and verified. Runtime 0.6.2/library 12 recovers empty-tab initialization; all 116 tests pass. All 303 archived checkpoints preserve source/member IDs, platforms and URLs. The previous manual Error describes that earlier failed attempt; the current full pipeline is collecting. Full completion and mail receipt remain open.
