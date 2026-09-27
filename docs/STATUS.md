---
created: 2026-09-27
updated: 2026-09-27
---

# Asri Agent Status

Records verified implementation, live import progress, and unresolved coverage/classification limits.

## Full Catalog Throttle Recovery — Uploaded, 2026-09-27

The founder clarified that the scraper must process all 252 profile links. Catalog intake already includes those links plus 51 Crossref member searches; no member flags filter collection. A read-only check under verified Asri account at approximately 17:17 Jerusalem found Collection active. ScanStatus contained 303 sources: 224 Pending, seven Retry, 16 Complete, 35 Blocked and 21 Error. Thus 79 sources had an attempt timestamp; this was an in-progress scan, not a catalog-size limit. Fifteen rows reported HTTP 429 (13 OpenAlex and two Semantic Scholar). The previous policy permanently abandoned throttled sources after three failures. OpenAlex documents HTTP 429 for exhausted daily budget or request-rate limits; no new API key, account or paid resource was configured. See [OpenAlex authentication](https://help.openalex.org/api/authentication/).

Uploaded runtime **0.6.4** keeps HTTP 429 sources queued with exponential provider cooldowns from one minute to 24 hours. Other providers continue; blocked websites remain explicit gaps. Old Error rows ending in HTTP 429 are requeued on the next pipeline/collection invocation without resetting source cursors, counts or stored publications. Fatal pipeline errors and the three-attempt HTTP 5xx cutoff remain. All 252 links, source IDs and the 2026+ publication policy are retained.

`npm run validate`: **123 tests pass**, including a simulated automatic collection through every one of the 252 profile links and 51 member searches. Four throttle regressions failed before the fix. Founder approved deployment. Asri CLI uploaded runtime **0.6.4** at **17:24:36 Jerusalem**, created immutable library **14**, and uploaded its menu binding at **17:25:35**. Downloaded HEAD and immutable version 14 each match all 15 local runtime/manifest files byte-for-byte; all four menu files also match readback, with developmentMode false and library 14 pinned. Only the two intended runtime files differed from the pre-upload source; runtime permissions and menu code remain unchanged.

Read-only checks immediately before upload verification and at **17:26 Jerusalem** found the same 303 sources: 202 Pending, one Collecting, five Retry, 23 Complete, 42 Blocked and 30 Error. Twelve Error rows and five Retry rows report HTTP 429. RunStatus is idle between batches, with Pipeline phase Collection and 8,444 stored publications. No processing, classification or mail was started for verification. The next pipeline/collection invocation will recover the old throttled Error rows. Live cooldown behavior, that recovery and full scan completion remain unverified. Next action: inspect the scheduled collection's ScanStatus and Pipeline phase; inaccessible websites remain coverage gaps.

## Classification Cell-Limit Fix — Uploaded, 2026-09-27

Read-only inspection under the verified Asri account confirms the reported snapshot failure and a saved manual-job Error with the same message. PublicationData row 6521, DOI `10.22323/1.485.0390`, contains 2,927 authors in 48,408 characters. Classification joined these names with `; `, increasing the result cell to 51,334 characters and exceeding the 49,000-character write guard. The stored data itself fits.

The uploaded fix reuses `pubNameCell_` for Publications member and author cells, retaining every name with newline separators. The nine-column schema, stored metadata, source cursors and cell-limit guard are preserved. A regression reproduced the original error before the fix and verifies both snapshot and strict final classification with a 3,000-author list afterward. `npm run validate`: 111 tests pass. The combined release below includes this fix. Live classification, job restart and email delivery after the fix remain unverified.

## Current State — 2026-09-27

Runtime **0.6.4** and the bound Asri Agent menu are uploaded and verified byte-for-byte: 15 runtime/manifest files and four menu files. The menu pins immutable runtime library **14**, whose content also matches local source byte-for-byte. The latest combined validation has **123 passing tests**. Runtime upload completed at 17:24:36 Jerusalem; menu upload completed at 17:25:35. The newest section above records durable throttle recovery and the latest live readback. ScanStatusHistory and NewsletterDelivery remain in ASRI Scraper Logs; the earlier migration preserved values and cell formats before removing the originals. These checks do not establish live newsletter delivery or completion of the ongoing collection.

The source catalog remains read-only. Scope includes all 51 members, 252 profile links and 51 generated Crossref searches. Explicit publication dates from **2026 onward** enter active processing/results, with no upper year or publication-type cutoff. Earlier/undated history stays stored. **Collect next batch** starts/continues scraping, automatic enrichment, then final classification. The optional **Start enrichment and classification** command processes unfinished saved in-scope records after collection attempts finish.

On the first collection/pipeline run with broader date queries, old source checkpoints are archived in ScanStatusHistory before searches restart. Saved publications, completed enrichment markers, stable source IDs and sent newsletter history remain intact. The migration runs once per query-scope change. The live Flow & Commands guide now shows scraping → enrichment → classification; it is inspected at 100% zoom. No actual pipeline was started to test the new defaults.

A read-only RunStatus check at approximately **27/09/26 16:15 Jerusalem** reports the following state under the preceding exact-2026/paused policy. These saved counts have not been recomputed under the new defaults.

| Field | Observed value |
|---|---|
| Live Phase / Current row / Last update | NA / NA / blank |
| Pipeline phase | Published |
| Stored publications / deferred history | 8,389 / 8,260 |
| Last final classification | 27/09/26 15:57; 129 publications; 33 space related |
| Unfinished sources / sources with incomplete coverage | 0 / 243 |
| Collection coverage | Partial |
| Enrichment at the earlier readback | Disabled; new runtime default Enabled |
| Manual job / newsletter state | No rows present; new workflows not yet invoked |

RunStatus's stored Version still reads 0.4.0 from the previous initialization; it is not the deployed code version. The verified upload and pinned library establish version 0.6.4/library 14. No initialization or processing was run to refresh that cell during this documentation update.

Operating timestamps display local Jerusalem `dd/mm/yy HH:mm`; ScanStatus retains native dates and precise retry timing. Snapshot and final classification now also queue newly relevant, unsent 2026+ Yes items for a newsletter to Asri itself. Added OAuth authorization, inbox receipt, triggered newsletter retries, and email rendering remain unverified. NewsletterDelivery is created on initialization or first classification using the new code. See [NEWSLETTER.md](NEWSLETTER.md).

## Gaps and Next Action

**Next owner: founder.** The blocked full-flow request is resumed and collecting automatically. Inspect ScanStatus Last attempt and RunStatus Pipeline phase; source timestamps now update after actual requests. Collection is still in progress. DEV/QA should verify final classification and newsletter delivery after the scheduled flow finishes.

After that intended run, DEV/QA can verify persisted progress, automatic final classification, newsletter delivery history and actual inbox receipt. Email-client rendering and an independent labeled classification evaluation remain open. Provider access gaps and missing/abbreviated/truncated metadata prevent exhaustive bibliographic or classification-quality claims. Use only verified free resources; preserve source cursors, completed markers, source IDs, and sent history.

## Rollout History — 2026-09-27

The following sections record earlier rollout snapshots. Their versions, test counts, active phases, and pending counts describe those checkpoints; Current State above is the latest verified summary.

### Initial Import Snapshot

`startPublicationPipeline` and its first time-driven continuation completed. At the `2026-09-27T10:48:35.448Z` Google-rendered snapshot, RunStatus recorded 4,180 stored publications, 137 unfinished source rows, and 87 sources with incomplete coverage. Results were then unpopulated while collection/enrichment remained unfinished. Later scoped collection and final classification supersede this initial state.

### Live 2026 Restriction and Enrichment Stop — 2026-09-27

The founder requested immediate live intervention. The pending `runPublicationPipeline` trigger was removed; Google showed zero triggers and no running invocation. Combined runtime 0.4.0 was uploaded under the verified Asri CLI account; immutable version 4 was created and the bound menu updated to it. Both scheduled and manual enrichment now return Disabled without metadata requests or publication writes. Collection and both classification entrypoints accept only explicit 2026 dates; earlier/future/unknown dates are deferred. OpenAlex, Crossref discovery, and Scopus queries also use provider date/year filters. No publication-type restriction was introduced.

Live `focusOn2026Publications` completed at 15:29:10 Jerusalem. Its result recorded 8,348 stored publications, 88 eligible 2026 publications, and 8,260 deferred records. The visible results contain 24 space-related decisions from existing title/abstract metadata. Connector readback confirms 88 Publications rows, zero non-2026 dates, and 88 unique Classification keys. RunStatus records `Publication year = 2026`, `Enrichment = Disabled`, and Phase Collection. All 51 Crossref search states were added; the continuation now collects under the 2026 policy. Existing PublicationData history and original scan progress remain intact. The original migration classified before adding Crossref sources. A snapshot refresh completed at 15:35:39 Jerusalem and corrects that initial Final label: 112 publications, 32 space-related decisions, 42 unfinished sources, and zero pending enrichment under the disabled policy. Full visible readback confirms all 112 publication dates are 2026 and all 112 classification keys are unique. First scoped collection persisted 10 pages and added 24 records, all from 2026; all 8,348 original publication dates remain exactly unchanged. Two earlier snapshot attempts encountered the active collection lock and made no result changes.

`npm run validate`: 76 tests pass, including date precision/boundaries, deferred history, zero-request enrichment, manual/final filters, live migration with source reconciliation, phase bypass, and provider query filters. Historical all-year/enrichment tests explicitly configure the former policy; current-policy tests run actual shipped defaults. The timestamp task verified all 13 final runtime files and all four bound-menu files byte-for-byte; the bound menu now uses combined immutable library version 6, including live activity reporting.

### Live Phase and Current Row — 2026-09-27

The founder requested the working sheet row and latest update under Phase, with NA and no timestamp when idle. `16_RunActivity.gs` adds Phase, Current row, and Last update; the former workflow checkpoint is preserved as Pipeline phase. All routing, continuations and Error recovery use that checkpoint. Collection reports the ScanStatus row with member/source/cursor details; classification and enabled enrichment report original PublicationData rows. Fast classification is sampled every five seconds. Normal completion/failure clears the live fields immediately. A temporary lock-aware one-shot check repairs cancelled/timed-out status once the worker's lock is released; it does not start collection or reset progress.

All 82 tests pass. The Asri CLI uploaded 14 runtime/manifest files and four menu files; Apps Script API readback matches every file byte-for-byte. The bound menu is pinned to immutable runtime version 6 and forwards the cleanup handler for library calls. Live scheduled collection displayed Phase Collection, Current row ScanStatus!284 and Last update `2026-09-27T15:46:07.847+03:00`. A bounded source read confirms row 284 belongs to Prof. Amos Ori's Crossref search. Later active readback advanced through row 287 and row 289 with newer local timestamps. Native RunStatus at 1636 × 1118, 100% zoom shows all three fields directly together, readable without horizontal scrolling. The trigger page showed one temporary refreshPublicationActivity check during the batch. After normal completion at `2026-09-27T15:48:42.287+03:00`, live readback and the same native viewport show Phase NA, Current row NA and empty Last update. Pipeline phase remains Collection with 12 unfinished sources; 8,388 publications are stored. The trigger page now shows only runPublicationPipeline, confirming activity cleanup removed its check and preserved the next continuation. Cancellation/hard-timeout cleanup and bound-handler delegation are regression-tested; no real worker was cancelled to manufacture a test state.

### Verified Evidence

These earlier feature checks establish specific rollout behavior without replacing the current state or later verification gaps.

#### Plain-Name Enrichment Recovery — 2026-09-27

The founder supplied a failed `runPublicationPipeline` execution showing `Unexpected token 'P', "Prof. Yoav Schechner" is not valid JSON` in `pubFromRow_`. Live source download confirmed HEAD had the older JSON-only name reader/writer; the local reader already supported plain text and legacy arrays. The bound menu also used older runtime library version 1. The live workbook retained 8,348 publications with unique keys, all plain member-name cells, and 1,684 completed enrichment markers. All 252 source attempts were terminal: 60 Complete, 101 Blocked, and 91 Error.

The compatible runtime and `resumePublicationPipeline` recovery entrypoint are uploaded through the verified Asri CLI profile. All 12 runtime/manifest files match tested local source byte-for-byte. Immutable runtime version 2 was created, and the bound menu now uses that verified version. Recovery validates saved data under the shared lock, preserves the original error, derives the next phase, and resumes without resetting source cursors, attempts, publications, or completed enrichment.

At `2026-09-27T12:11:25.477Z`, live RunStatus changed from Error to Enrichment, recording zero unfinished sources and 6,664 publications awaiting enrichment. Recovery run `1919dce5-c230-4509-8b15-f2438ffe4d93` completed at `2026-09-27T12:11:51.011Z`, with 32,013 ms logged duration and six publications processed. The browser editor also reports Execution completed. Debug records a continuation scheduled after 60 seconds, and automatic run `0998a87b-61b1-46c1-a0d3-df71ad92201c` started at `2026-09-27T12:13:00.706Z`.

Full bounded identity readback confirms all 8,348 publication keys, member IDs, and member-name cells remain exactly unchanged; all 252 complete ScanStatus rows remain unchanged. Completed enrichment markers increased from 1,684 to 1,730 with zero previous completed markers lost. Crossref HTTP 429 remains a retryable provider limit, recorded in metadata/debug history; RunStatus remains Enrichment. These checks verify the parsing fix, saved-progress recovery, and automatic resumption, not complete metadata or import coverage. `npm run validate`: **59 tests pass**, including the reported plain-name row, legacy-name enrichment, all recovery phases, saved-progress preservation, malformed-data rejection, duplicate-key rejection, active phases, and concurrent locks. The fix uses existing free services; no billing, paid provider, or new permissions were introduced.

#### On-Demand Classification — 2026-09-27

The founder requested code to fill the sheet on demand and automatically after scraping. The local runtime now exposes `classifyAvailablePublications`, which rebuilds the nine-column Publications tab and Classification evidence from stored title/abstract metadata at any phase. RunStatus labels the result Snapshot and records counts of unfinished sources and publications awaiting enrichment. Stored metadata, source cursors, pipeline phase, and continuation triggers remain intact.

The existing automatic final step uses the same classifier after collection attempts and enrichment finish. It rebuilds both result tabs, records Final, and advances Phase to Published. A scheduled invocation that encounters another operation's write lock reschedules without marking the scrape Error. Genuine runtime failures still stop the pipeline.

At the earlier local implementation checkpoint, `npm run validate` passed **47 tests**, zero failures. Checks cover on-demand sheets/evidence, literal text, phase/cursor/data preservation, repeatable refresh after metadata/DOI/member changes, empty data, duplicate keys, concurrent locks, and automatic final replacement using real mocked phase operations. The classifier was subsequently uploaded as part of runtime version 2 during the founder-requested parsing-error recovery documented above. A live classification snapshot/final run remains unverified; enrichment and continuation recovery are verified separately.

#### Earlier Live Evidence

- `npm run validate`: **38 tests pass**, zero failures. Tests cover DOI/member merging, provider identity/promotion, all-type paging, collection beyond 200 items, date precision, formula-safe text, phase ordering, source/storage failures, conservative classifications, and continuation lifecycle, plus legacy regressions.
- CLI pushed 12 source/manifest files. CLI clone readback compares byte-for-byte with all local runtime files. Source upload is verified; no Git push occurred.
- Asri editor execution log: `startPublicationPipeline` completed in 168.029 seconds. Executions view: automatic time-driven continuation completed in 167.165 seconds. These prove initial continuation execution, not final pipeline completion.
- Live PublicationData contains actual Semantic Scholar and OpenAlex records, bibliographic fields, stored abstracts, stable member IDs, and source provenance. Example stored work: Telemetry is a Sensor: Opportunistic Wavefront Estimation for the James Webb Space Telescope, DOI 10.1109/iccp69532.2026.11668879.
- A bounded integrity read of the first 3,664 stored records confirms 3,048 nonblank DOIs with 3,048 unique values and 35 records associated with multiple ASRI members. This is a running-import snapshot, not a final whole-dataset validation.
- ScanStatus contains all 252 catalog rows and records provider paging/access errors. Live examples include successful OpenAlex/Semantic Scholar bibliographies, OpenAlex HTTP 429, Scholar/ResearchGate/CRIS HTTP 403, and Scopus redirect/address errors.
- After runtime start, connector comparison confirms all Members/Sources cell values exactly match the pre-implementation read. The original uploaded XLSX and raw catalog were not edited.
- Output workbook and script are both in Asri's ChatGPT folder. Native workbook sharing remains private to Asri. Result headers were visually inspected at 100% zoom, including right-hand DOI/type/classification columns; populated final-result rendering is not yet verified.
- Documentation links/purpose checks and root `git diff --check` pass. JobHunter and unrelated workspace changes were not edited. Project directories remain excluded by workspace Git; no Asri Git repository/commit was created.

### Folder and Logging Update — 2026-09-27

The founder’s folder consolidation and logging request is implemented. The existing ChatGPT folder is now ASRI publication scraper. The original sources XLSX moved into it without changing file identity/content. Run/debug files were created separately and seeded with clearly labeled historical status snapshots; they do not claim reconstructed past execution history.

`14_RunLogging.gs` wraps pipeline/manual publication operations and records correlated invocation outcomes, source failures/retries, saved pages/cursors, enrichment errors, and continuation scheduling. It redacts credentials, protects literal text, and reports logging outages without suppressing scraper failures. All 38 local tests pass. Asri CLI uploaded all 12 files; initial download readback matched byte-for-byte. A subsequent wrapping-format update was uploaded too.

Live `verifyPublicationLogging` completed at 2026-09-27T10:59:49Z. Runs contains Started, LoggingVerified and Completed under run ID 841bac87-1105-4f6e-bd8f-1e7b3d893bf6, with 4,025 ms recorded duration. Debug contains matching operation and verification events. Its RunStatus update was safely deferred because collection held the lock; no pipeline phase/cursor was overwritten.

The later completed-batch RunStatus snapshot at 2026-09-27T10:56:37.901Z recorded 6,331 stored publications, 67 unfinished sources, and 144 with incomplete coverage. Import remains active. Detailed future history begins with uploaded logging; prior events survive only as labeled status snapshots.

The first observed automatic invocation with persistent logging ran from 2026-09-27T11:02:11.128Z to 2026-09-27T11:05:12.926Z under run ID 31a9819b-13f5-40ab-a9ad-54685841216f. Its Completed record reports 181,798 ms, 13 persisted pages, 7,496 publications, 25 unfinished sources, and 177 sources with incomplete coverage. Debug readback confirms matching PagePersisted and HTTP 429 SourceFailed events, including saved continuation cursors. This verifies actual scheduled collection logging, not final scrape completion.

Final CLI download readback matches all 12 local runtime/manifest files byte-for-byte. Both native log files were visually inspected at 100% zoom; imported timestamps were corrected to exact UTC text and detail cells wrap. The project folder includes a source/documentation archive with 30 safe files and a separate Drive review guide. Account credentials and local deployment bindings were excluded.

### Sheet Name Formatting — 2026-09-27

The founder requested removing JSON brackets/quotes from all names in the sheets and preventing their return in future code. PublicationData member-name and author cells now store plain text with one name per line. Legacy rows remain readable; punctuation, full lists, and member associations are preserved. A lock-protected, repeatable `cleanPublicationNames` entrypoint changes only the two name columns if another legacy workbook needs cleanup.

The updated script was uploaded through Asri CLI. The next scheduled invocation rewrote existing publication names using the new format. Full bounded readback across 8,317 rows found zero JSON wrappers in both Member names and Authors. It retained 159 multi-member cells and 7,483 multi-author cells in that snapshot. Current metadata confirms literal text formatting and wrapping. Browser/native visual inspection was unavailable because the Mac was locked; connector verification completed without requiring screen access.

All 41 tests pass, including legacy compatibility, punctuation/list preservation, repeatable migration, and refusal of lossy conversions. CLI clone readback matches all 12 runtime/manifest files byte-for-byte. Collection remains active, so row counts can continue growing.

### Manual Task Menu — 2026-09-27

A separate output-bound manual-task menu project is installed. Reloading Asri Publications shows **Asri Agent** beside Help, with collection, enrichment, snapshot/final classification, retry, run-status, and maintenance options. The menu delegates to verified standalone runtime version 1 rather than copying the scraper; source workbook access and automatic continuation ownership remain unchanged. All 55 tests pass. CLI download matches all four bound-menu files.

Desktop browser verification at 1636 × 1118 and 100% zoom confirms the main menu, maintenance submenu, accessible action labels, and run-status dialog. Initial monitoring correctly showed unavailable status for HTTP 403 `SERVICE_DISABLED`. After Cloud setup and menu reauthorization, both project requests succeeded: the `2026-09-27T12:10:15.461Z` snapshot showed no running, paused, or delayed scripts in either project. A safe read-only probe then left the run-status dialog open. At `2026-09-27T12:10:55.820Z`, inline monitoring displayed `asriMenuStatus — PAUSED`, start `2026-09-27T12:10:51.644Z`, elapsed 4 seconds, type MENU, while the standalone scraper was idle. The probe dialog was dismissed afterward. This verifies actual process lookup and active-function rendering; API pagination/partial-error behavior remains mock-tested. Account-specific execution-dashboard links remain available.

The bound project's execution history confirms `asriMenuVerifyLogs` completed in 26.069 seconds at 15:00:33 Jerusalem time, verifying a manual callback through the shared runtime library. The founder approved Cloud configuration and personally accepted Google Cloud's first-use terms and Google API Services User Data Policy. Asri-owned standard Cloud project **Asri Publication Monitoring**, ID `REPLACE_WITH_GOOGLE_PROJECT_REF`, number `REPLACE_WITH_GOOGLE_PROJECT_REF`, is linked to the bound menu with Apps Script API enabled. Its billing page explicitly reports no billing account. No billing or trial was activated, no paid service was added, and no client secret was downloaded. The scraper retains its existing Cloud binding. OAuth remains External / Testing with Asri as its sole test user; seven-day reauthorization can apply. Quota/API failures use the unavailable-status/dashboard fallback without automatic paid upgrades.

The read-only RunStatus dialog reported Phase **Error**, 8,348 stored publications, and an existing plain-name JSON parsing error at the `12:10Z` snapshot. This is historical persisted status, not proof of an execution still running or a new menu failure. The menu installation did not restart the import or reset its phase/cursors. The separate recovery task subsequently updated the runtime/menu library to version 2 and resumed saved progress; see the recovery evidence above. See [MANUAL_TASKS.md](MANUAL_TASKS.md) for usage and library-version maintenance.

### Unified Run and Debug Logs — 2026-09-27

The founder's request for one log file is implemented. ASRI Scraper Logs retains the previous Run Log workbook ID and now contains Runs and Debug tabs. Migration preserved all 263 existing debug records byte-for-byte at the cell-value level and retained their formatting. No publication data or pipeline cursors were changed by consolidation. The old debug workbook is an inactive backup in Archive within the project folder.

Asri CLI uploaded the single-workbook logger; all 47 current local tests pass. CLI download readback matches all 12 runtime/manifest files byte-for-byte. The automatic run starting at 2026-09-27T11:48:05.166Z under run ID 26cc9e89-db04-4da6-bfe3-9aed631a9357 appended Started to Runs and correlated Pipeline/Enrichment OperationStarted events to Debug in the same workbook. Its eventual outcome remains live in those tabs; this evidence verifies the new logging destination without claiming import completion.

Both native tabs, headers, historical values, UTC strings, wrapping and freeze panes were checked through the Sheets API. Native visual reinspection was unavailable because the Mac was locked. The supplied Drive source archive and review guide include the updated logging code and documentation.

### Crossref Sources — 2026-09-27

The founder's request to add Crossref for all members is implemented. The runtime derives one stable author search per Members ID. Live ScanStatus readback verifies 303 unique scan sources: the original 252 profile URLs plus 51 Crossref searches, with every member covered exactly once. The original 252 scan rows were unchanged at source reconciliation, including status, cursor, attempt and publication counts. Sources/raw catalog tabs remain unchanged.

Crossref candidates require a normalized full author-name match and Technion affiliation on that same author. Explicit catalog aliases and optional middle initials are supported; unrelated authors, initial-only given names and coauthor-only affiliation evidence are rejected. Accepted DOIs use existing member/provenance merging. Keyless public/polite API access is free; search exhaustion, missing metadata and the offset limit remain explicit partial-coverage gaps.

The simultaneous founder request for 2026-only processing and disabled enrichment is preserved in combined runtime 0.4.0. Live scope setup added the 51 Crossref states and scheduled scoped Collection; no second source setup was launched. At this verification snapshot, all new searches were Pending. Source addition is verified; successful Apps Script Crossref collection is not yet established. Native Google Sheets rows were inspected at 100% zoom: source IDs, member IDs, platform, wrapped URLs and statuses render correctly.

The subsequent Apps Script Crossref page for member 001 persisted at 2026-09-27T15:31:18.407+03:00: 40 candidate works examined, two accepted, and the exhausted search correctly marked Partial. This establishes actual Apps Script source acquisition. Remaining member searches continue under the 2026-only policy; no complete-import claim is made. The combined local suite passes all 76 tests.

### Local Operating Timestamps — 2026-09-27

The founder requested local time throughout ASRI. `formatAsriTimestamp` now supplies offset-bearing Jerusalem timestamps for Runs, Debug, ScanStatus, Classification, RunStatus, legacy record/log writes, and the workbook’s running-script viewer. Summer and winter offsets come from `Asia/Jerusalem`; milliseconds and original event instants are retained. Publication dates retain provider precision.

Live `localizePublicationTimestamps` completed at 2026-09-27T15:30:58+03:00, converting 605 existing cells under the publication write lock. Both writable workbooks report `Asia/Jerusalem`. Immediate bounded readback found 52 Runs timestamps, 308 Debug timestamps, 254 ScanStatus timestamps and 88 Classification timestamps, all with valid local offsets and zero remaining UTC strings in those timestamp columns. RunStatus timestamps and ISO timestamps embedded in historical operating details were converted too. Native Runs and RunStatus inspection at 100% zoom confirms readable timestamps and the `Timestamp local` label.

The final combined runtime includes the concurrent Crossref and 2026-scope work. All 13 runtime/manifest files and all four bound-menu files match uploaded source byte-for-byte; the menu uses immutable runtime version 5. The 76 local checks pass, including summer/winter transitions, preserved instants, repeatable conversion, unchanged publication dates/cursors, invalid timestamp refusal, and menu start-time formatting. This timestamp change does not claim complete publication collection.

The live running-script dialog at 2026-09-27T15:32:24.079+03:00 displayed `classifyAvailablePublications` started at 15:32:03.669+03:00 and `runPublicationPipeline` started at 15:30:53.360+03:00, with elapsed seconds and the explicit Asia/Jerusalem label. Native inspection confirms both active entries render within the dialog.

### Workbook Flow Guide — 2026-09-27

Added the output workbook's Flow & Commands tab under the Asri account. It contains an editable cell-based flowchart, current policy, early-result flow, progress references, and all ten manual menu commands with descriptions and usage notes. Following the founder's clarification, the guide uses short B2 English for nontechnical readers. Only the new guide tab was written; no runtime upload or manual pipeline action was performed.

Connector readback verifies the guide cells. Native Google Sheets inspection at 100% zoom verifies the flowchart and command descriptions, and the live main menu and Maintenance submenu confirm all ten command labels.

### Date and Time Display Correction — 2026-09-27

The founder corrected the requested presentation to `dd/mm/yy HH:mm` in local Jerusalem time, for example `27/09/26 15:44`. The runtime formatter, RunStatus, Classification, Runs, Debug, operating detail text, and bound execution viewer now use that format. ScanStatus stores native dates with the same cell format, retaining milliseconds and the exact 60-second retry delay. Legacy record timestamps remain parseable ISO internally; publication date precision is unchanged.

Asri CLI uploaded and read back all 14 runtime/manifest files byte-for-byte. The bound menu is pinned to immutable runtime version 7; all four menu files match uploaded source. Two migration attempts encountered the active collection lock and made no timestamp changes. After Collection became idle, `localizePublicationTimestamps` completed at 15:56:55 Jerusalem, reporting 578 converted cells.

Immediate bounded connector readback verifies 303 ScanStatus, 112 Classification, 77 Runs and 404 Debug timestamp cells, all displayed in the requested format with zero remaining ISO text in those columns or RunStatus values/notes. ScanStatus metadata confirms native numeric dates and `dd/MM/yy HH:mm` formatting. Native inspection at 100% zoom verifies each affected tab and the running-script dialog. The subsequent automatic classification also writes the corrected format. All 83 local tests pass, including the screenshot timestamp, summer/winter rollover, repeatable migration, invalid input, unchanged publication dates/cursors, legacy upsert, and precise retry timing.

### Findings Newsletter — Uploaded, 2026-09-27

The founder requested an ARIA-designed newsletter to Asri itself after full processing, and subsequently confirmed that manual classification snapshots must send too. Runtime 0.5.0 adds `17_PublicationNewsletter.gs`, durable NewsletterDelivery history, and queue/send hooks on both classification paths. Only newly relevant, unsent active-year Yes articles are included; the first update includes the relevant backlog. Each entry contains title, all ASRI members, source-precision date, journal/venue and link. Snapshot messages identify their stage; final messages disclose coverage. Sent identity aliases suppress repeats through member merging and DOI promotion.

Free MailApp checks quota before each issue and defers zero quota by 24 hours. Issues split at 20 articles/75,000 body bytes. Sending checkpoints and batch IDs stop automatic resends after ambiguous sends or failed receipts. The new send-only mail permission and execution-account email permission appear in both manifest sources. Existing workbook contracts, automatic enrichment policy and collection cursors remain unchanged. The concurrent manual-enrichment task completed the combined upload: all 15 runtime files and four bound-menu files match source byte-for-byte, with immutable library version 8 pinned in the menu. Runtime upload completed at 16:12:15 Jerusalem and menu upload at 16:13:06. The menu also forwards the newsletter retry handler. No real job, classification, mail send or new OAuth permission was invoked during verification.

`npm run validate`: 100 combined tests pass. Illustrative [newsletter preview](newsletter-preview.html) and [390px preview](newsletter-preview-mobile.html) use the production renderer. Browser connection and local-file URL policy prevented visual inspection; no rendered pass is claimed. Newsletter OAuth authorization, inbox receipt and real-client rendering remain unverified. See [NEWSLETTER.md](NEWSLETTER.md) and [SETUP.md](SETUP.md#findings-newsletter-activation).


### Manual Enrichment and Classification — 2026-09-27

The founder requested a manual option and clarified one command: start enrichment, then classify automatically. **Asri Agent → Start enrichment and classification** now queues a bounded background job for unfinished saved 2026 records after all collection attempts finish. It preserves completed markers and stored history, resumes retries, and automatically refreshes Publications and Classification when enrichment finishes. RunStatus records the job separately from Pipeline phase. Automatic enrichment remains paused. The acceptance dialog says Queued; it does not claim the job has finished.

Combined validation passes **100 tests**, including real mocked manual job operations, year/history preservation, queued startup, duplicate starts, collection/identity guards, bounded batches, provider throttling, lock contention, fatal storage failure, final classification, and bound continuation forwarding. Runtime upload at 16:12:15 Jerusalem matches all 15 files byte-for-byte. Immutable version **8** was created; menu upload at 16:13:06 matches all four files and pins that version. The coordinated newsletter source and scopes are preserved; its activation evidence and gaps belong to the newsletter section.

The native Flow & Commands guide now shows Start → Add missing details in batches → Classify and show results, with the matching command description and prerequisites. Connector readback verifies changed cells. Native Google Sheets inspection at 100% confirms both flow and command row fit. After reload, the live Asri Agent menu visibly includes Start enrichment and classification. No real manual job, enrichment requests, classification, or email was started as a feature test; live background completion remains unverified. Reload the workbook before choosing the command. Google may request Asri authorization for the combined update's email permissions.

### Automatic Enrichment and 2026-Onward Flow — Uploaded, 2026-09-27

The founder corrected the default flow to scraping, automatic enrichment, then final classification, for publications from 2026 onward. Runtime 0.6.0 enables enrichment and uses a minimum publication year without an upper cap. Provider query lower bounds and central scope checks agree. Final classification waits for unfinished eligible enrichment; provisional snapshots remain available. Collect next batch now invokes the complete bounded pipeline and reports automatic continuation while work remains.

The first broader collection run archives saved ScanStatus checkpoints before restarting searches, with publication history and completed markers preserved. Scope-marker tests prevent repeated resets and prove archive failure retains existing progress. The optional saved-data command remains available. Flow & Commands is updated and visually verified at 100% zoom.

Combined validation passes 111 tests, including automatic stage ordering, later-year data, date-query migration, continuation handling, the newsletter corrections and the full-author-list fix. All 15 runtime files match the 16:39:35 upload byte-for-byte; all four menu files match the 16:40:07 upload and pin immutable library 10. Version 9 was an intermediate, unpinned checkpoint before the concurrent author-list fix. No live scrape/enrichment/classification/mail was invoked by this release task; saved counts above still describe their earlier readback.

### Collect Next Batch False Completion and Interrupted Job — 2026-09-27

The founder reported that Collect next batch said finished while source Last attempt remained unchanged. Live Runs readback identifies the cause: the 16:41 saved-data worker timed out in Google Sheets at 16:42; its manual checkpoint remained Classification. Full-pipeline invocations at 16:42 and 16:43 returned only `manualJob: true`, which the menu displayed as completed. Neither invocation scanned sources; ScanStatus timestamps therefore correctly remained at the earlier actual requests. The original source catalog stays read-only.

Runtime 0.6.1 now restores a missing saved-job continuation and schedules the waiting full pipeline. Its response is Queued and explicitly says no sources were scanned during that invocation. Repeated manual starts restore missing continuations without duplicates. Transient Sheets timeouts preserve the manual checkpoint and retry automatically; genuine storage failures still stop. The menu also guards legacy manual-job responses from displaying completion. All 115 tests pass, including recovery through actual mocked collection and updated Last attempt after requests. All 15 runtime files and four menu files match uploaded source byte-for-byte, with immutable library 11 pinned. Flow & Commands and manual-task docs explain waiting and actual source timestamp updates.

At 16:50 Jerusalem, DEV resumed the founder's blocked Collect next batch request through the verified bound menu. The native dialog now says **Publication pipeline queued** and explains that no sources were scanned during this invocation. Runs records Queued under run ID `8d53d62b-e3a0-4df0-9001-356e904cb624`. The saved-job and full-pipeline continuations were restored; subsequent source requests are verified below. This is recovery of the intended run, rather than a separate test import.

The restored saved worker ran at 16:51. At 16:52 it exposed an entirely blank NewsletterDelivery tab left by interrupted creation. Empty-sheet readback confirmed no ledger records; the exact 11-column headers were restored and read back. Runtime 0.6.2 now handles existing empty tabs while still rejecting nonempty schema changes. The full-flow continuation then resumed Collection: first-source Last attempt values changed from 13:37/13:41 to **27/09/26 16:53**; RunStatus at 16:54 shows Collection at ScanStatus!10. All 303 archived source checkpoints preserve source IDs, member IDs, platforms and URLs. Native inspection confirms the corrected queued dialog and readable Flow & Commands recovery note. The previous manual Error remains historical; the full pipeline is now processing independently. Source access blocks and HTTP 429 remain real provider limitations.

Final runtime 0.6.2 upload at 16:54:19 and menu upload at 16:55:28 match all 15 and four files byte-for-byte, with immutable library 12 pinned. All 116 tests pass. Live final processing and mail receipt remain unverified while this resumed collection continues.

### Historical Logs Moved — 2026-09-27

At the founder's request, ScanStatusHistory and NewsletterDelivery moved from Asri Publications to ASRI Scraper Logs. All 303 archived checkpoints are preserved. The delivery ledger contained only its 11-column header and no queued, Sending or Sent records. Exact bounded cell comparisons verified copied values and explicit cell formats. A fresh pre-removal comparison confirmed the source tabs stayed unchanged; their originals were removed only after verified runtime/menu uploads. Final metadata confirms Publications contains only Publications, PublicationData, Classification, ScanStatus, RunStatus and Flow & Commands; Logs contains Runs, Debug, ScanStatusHistory and NewsletterDelivery. Native Sheets inspection verifies both migrated tabs; existing narrow-column clipping is preserved.

Runtime 0.6.3 directs initialization, future checkpoint archives and all newsletter ledger reads/writes to the log workbook. Runtime upload at 17:02:32 and menu upload at 17:03:22 match all 15 and four files byte-for-byte; immutable library 13 is pinned. All 117 tests pass. No live collection, classification or mail operation was initiated for verification. The already-running collection continued independently; new archive/delivery writes await their intended operations. See [LOGGING.md](LOGGING.md).
