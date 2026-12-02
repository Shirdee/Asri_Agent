---
created: 2026-09-27
updated: 2026-10-05
---

# Asri Publication Architecture

Defines the separate-workbook pipeline, persistence contracts, adapter boundaries, and classification evidence.

The flow below includes the current 0.8.9 monthly service. Later recovery and full-author storage sections preserve earlier release history; see [STATUS.md](STATUS.md) for live evidence.

```mermaid
flowchart TD
  Founder[Founder: maintains ASRI source catalog] --> Catalog[Sources workbook: 51 members and 252 URLs]
  Operator[Asri operator: selects manual task] --> Menu[Output-bound Asri Agent menu]
  Menu -->|Pinned runtime library; shared write lock| Script
  Menu -->|Read execution status for both ASRI projects| Processes[Google Apps Script execution API]
  Processes -->|Names, states, start times and elapsed time| Monitor[Running-script dialog and execution links]
  Catalog -->|Read only; stable member/source IDs| Script[Asri Apps Script: paginated collection]
  Script -->|Author IDs; 2026 or later; all publication types| APIs[OpenAlex and Semantic Scholar APIs]
  Script -->|Attempt public metadata; record blocks| Sites[Scholar, ResearchGate, CRIS and Scopus]
  Script -->|Verify Asri Free entitlement and available quota| Serp[SerpAPI: Scholar author and exact citation APIs]
  Serp -->|Checked profile, member and citation identities| Data
  Serp -->|Explicit arXiv ID; exact title and author| Repository[Free arXiv metadata API]
  Repository -->|Full abstract and authors; retain DOI and precise date| Data
  APIs -->|Filter to 2026 or later; bibliographic metadata| Data[New output workbook: PublicationData]
  Sites -->|Filter to 2026 or later; available metadata and provenance| Data
  Script -->|Cursors, attempts and errors| Scan[New output workbook: ScanStatus]
  Data -->|Normalize DOI; merge members| Merge[One stored record per DOI]
  Catalog -->|Member IDs and names| Searches[51 generated Crossref author searches]
  Searches -->|Free API; matching author name and Technion affiliation| Script
  Identities[Optional map: verified stable member IDs, aliases and ORCIDs] -->|Append searches; preserve original cursor URLs| Searches
  Identities -->|Conservative profile and publication identity checks| Script
  Script -->|Oversized field; save other records; retain cursor| Held[Explicit block: founder storage decision required]
  Merge -->|Existing history retained; outside active year| HistoryData[Older and undated publications: deferred]
  Menu -->|Run enrichment only; pause pipeline| Enrich[Exact-DOI metadata; bounded selected-task continuations]
  Data -->|Scraping finished; unfinished in-scope metadata| Enrich
  Enrich -->|Persist details and completion markers| Data
  Enrich -->|Whole pipeline only: enrichment finished| Classify
  Data -->|Scraping and enrichment finished; 2026 or later| Classify[Title/abstract rules; ambiguity No]
  Manual[Founder: run classifyAvailablePublications] -->|Request current stored snapshot| Classify
  Data -->|Stored title/abstract for manual snapshot| Classify
  Review[Founder: Publications manual review text] -->|Resolve DOI aliases or exact titles; reject conflicts or unmatched notes| Classify
  Classify -->|Explicit Yes/No review overrides; otherwise title/abstract rules| Evidence[Classification: decision and evidence]
  Classify --> Output[Publications: nine requested columns; review text follows identity]
  Classify -->|Snapshot and final: unsent 2026+ Yes articles| Newsletter[ASRI Scraper Logs: NewsletterDelivery queue and identity history]
  Newsletter -->|Asri account; three-recipient free quota; persisted batch| Mail[MailApp: HTML and plain-text newsletter to Asri, Lee and Dor]
  Mail -->|Receipt state and failures| Run
  Script -->|Progress and coverage| Run[RunStatus]
  Classify -->|Snapshot or Final; counts and timestamp| Run
  Script -->|Timestamp, run ID and invocation result| History[ASRI Scraper Logs: Runs tab]
  Script -->|Saved pages, retries and source errors| Debug[ASRI Scraper Logs: Debug tab]
  Script -->|One-shot continuation until completion/error| Resume[Apps Script execution resumes]
  Resume --> Script
  Calendar[Monthly reporting: 13th and 27th evening] -->|Start full cycle for the 14th and 28th| Script
```

## Selected Stage Controller

Runtime 0.8.0/library 19 uses `21_StageControl.gs` for four public starts and `runSelectedPublicationTask` for bounded continuations. The bound menu forwards this worker into the pinned runtime. A short user control lock serializes operator selections separately from the data writer lock. A new selection changes the cancellation epoch, saves `{id, mode, status}` in Script Properties and replaces owned ASRI continuations. An active older worker saves its current request before observing the changed epoch. Every status update compares the selected ID, so an old worker cannot replace a newer task. Trigger creation also checks the current ID after creation and deletes only an obsolete trigger.

RunStatus updates write only the target key row. Selected task/status are human-readable mirrors; Script Properties remain authoritative if a stale older deployment rewrites display cells. Phase records the current worker, while Pipeline phase retains the full-flow checkpoint. Separate collection and enrichment leave the next phase untouched; classification reads stored metadata and publishes a Snapshot. A separate task completes without resuming the full pipeline. Pipeline mode reuses existing collection, enrichment, strict final classification and newsletter behavior.

```mermaid
flowchart TD
  User[Asri operator: choose command] --> Control[Runtime: persist selected task and new epoch]
  Control --> Old[Active worker: save current request and pause]
  Old --> Saved[Sheets: publications, metadata and source cursors]
  Control --> Queue[Apps Script: selected continuation after at least one minute]
  Queue --> Mode{Selected mode}
  Mode -->|Whole pipeline| Full[Collect, enrich, then classify]
  Mode -->|Collection only| Collect[Collect saved source progress]
  Mode -->|Enrichment only| Enrich[Enrich existing unfinished metadata]
  Mode -->|Classification only| Classify[Classify current stored metadata]
  Saved --> Collect
  Saved --> Enrich
  Saved --> Classify
  Collect --> Done[Selected task Completed: pipeline stays paused]
  Enrich --> Done
  Classify --> Done
  Full --> Published[Final results and existing newsletter policy]
  Classify --> Snapshot[Snapshot results and existing newsletter policy]
  Control --> Status[RunStatus: selected task and active worker displayed separately]
```

The legacy combined-job helpers remain callable for compatibility. Once a selected task exists, their old continuation returns Inactive; the selected controller owns scheduling. Historical combined-job and orphan-recovery descriptions below apply only to the legacy path.

## Findings Newsletter

`17_PublicationNewsletter.gs` queues newly relevant publications after either snapshot or final classification, under the existing script lock. NewsletterDelivery lives in ASRI Scraper Logs without changing its established schema. Selection reads verified Members flags without writing the source. Only unsent Yes publications dated 2026+ with canonical type `article` qualify, regardless of member active flag. Provider article labels use the shared type normalization; retries reject non-article or missing type metadata. Exact DOI/provider aliases merge shared publications and suppress repeat articles, including DOI promotion. The first alphabetically active associated member owns each citation when present; otherwise, the first alphabetically associated member. Groups sort by name, ignoring academic prefixes. Detail JSON retains owner, original authors and type; presentation puts the assigned member first, then shortens every known author and hyperlinks the quoted title. It moves a matching author or adds the verified member when provider authors omit that name, without changing stored byline order. Missing or known truncated author metadata is labeled and does not block sending. Raw cells and the 11-column ledger schema are preserved. Snapshot/final provenance and actual enrichment context determine message labels. `retryPendingPublicationNewsletter` drains only saved mail and uses independent one-shot triggers, preserving collection state. Before sending, a flushed Sending checkpoint records the batch; success writes Sent, while uncertain results require inbox review instead of automatic resend. Free quota exhaustion defers by 24 hours. See [NEWSLETTER.md](NEWSLETTER.md) for design, all columns, limits, permissions and activation checks.

## Runtime and Workbook Boundary

The standalone Asri-owned script opens the catalog by `ASRI_PUB.SOURCE_ID` and output by `ASRI_PUB.OUTPUT_ID`. Catalog access performs reads only. It refuses the sources workbook as an active output context. The source catalog's disabled legacy flags stay unchanged; the founder's full-import instruction explicitly includes all rows.

Publication runtime lives in `10_PublicationModel.gs` through `22_ExactAbstractRecovery.gs` and reuses literal-safe text/hash helpers. Older generic JSON/RSS modules remain as the original template; they are not called by the publication pipeline and their optional daily trigger functions are not installed.

The output-bound menu delegates manual actions to a verified version of the standalone runtime as an Apps Script library. Locks and script properties are created inside that library and remain shared with runtime calls. The four stage commands queue the selected controller after at least one minute; the bound project forwards its continuation into the library. The separate status viewer reads Google's execution API for the standalone and bound projects; unavailable API results never imply idle. See [MANUAL_TASKS.md](MANUAL_TASKS.md).

## Publication and Log Tabs

| Tab | Data contract |
|---|---|
| Publications | Exactly the nine requested result columns; on-demand snapshot or automatic final results after collection/enrichment |
| PublicationData | Key, member IDs/names, title, link, date, full available authors, venue, DOI, type, abstract, provenance, enrichment marker, metadata note |
| AuthorsOverflow | Optional immutable full-list chunks: publication key, list hash, chunk number, plain author names and total author count; verified before a referencing row persists |
| Classification | Publication key, Yes/No, evidence, rule version, classification timestamp |
| ScanStatus | Source/member IDs, platform/URL, status, next cursor, collected item count, attempts, timestamp, detail |
| RunStatus | Hidden A:C retain Key / Value / Notes; live D:F dashboard exposes active work, selected task, grouped details and the logs link |
| Flow & Commands | Editable guide with automatic and manual flows, menu descriptions, and progress references |
| ScanStatusHistory (ASRI Scraper Logs) | Previous date scope, archived local time, source ID and full JSON ScanStatus checkpoint; initialized or created on the first archive write |
| NewsletterDelivery (ASRI Scraper Logs) | Queue and sent identity history; created by initialization or first classification |

Operating timestamps display `dd/mm/yy HH:mm` in `Asia/Jerusalem`. ScanStatus stores its attempt timestamp as a native date with that cell format, retaining precise retry timing. Other operating timestamp cells use literal minute text; provider publication dates retain their original precision.

Each nonblank DOI normalizes to lowercase without a URL/doi prefix and forms the identity key. Duplicate discoveries merge members and provenance. Exact title identity uses Unicode NFKC, case folding and collapsed whitespace, without punctuation removal or fuzzy similarity. A same-title group with a DOI retains a DOI-bearing record. With multiple DOIs, prefer a journal version over repository/university database or conference versions. Rank the actual venue and provider metadata, not the acquisition platform. Equal ranks choose the lexically first key. Without any DOI, distinct provider identities remain separate. Full authors and abstracts remain protected by the existing cell-limit and overflow rules.

`23_PublicationDeduplication.gs` groups normalized DOI/key aliases, provider promotions and eligible exact titles. Collection upserts use this policy; classification applies it before the year filter while leaving raw storage unchanged. Merges retain members, authors, abstracts and provenance; preferred versions retain their date, venue, type and link. Absorbed keys/DOIs live in `ASRI deduplication` provenance and become newsletter identity aliases. Sent or uncertain history takes precedence over redundant Pending entries. PublicationData/Publications writes reject duplicate normalized DOIs before changing cells. `previewPublicationDeduplication` returns proposed counts/mapping without writing.

Runtime 0.8.8 keeps one representative per DOI for each provider identity. Equal DOI records join directly; a DOI-less version may bridge different DOI versions of that same provider identity. This replaces repeated comparisons with every earlier record while preserving the established grouping result. Collection's first successful page still canonicalizes and persists stored history. Later pages with no eligible records update ScanStatus without rewriting all PublicationData rows; any page with records writes them before its cursor advances. See [STATUS.md](STATUS.md) for deployment and verification evidence.

```mermaid
flowchart TD
  Input[Runtime: existing and incoming records] --> Identity[Runtime: normalized DOI and exact title]
  Identity --> Groups[Runtime: matching identity/title groups with a DOI]
  Groups --> Prefer[Runtime: DOI then journal preference; stable tie-break]
  Prefer --> Merge[Runtime: retain members, metadata, provenance and old aliases]
  Merge --> Guard[Storage: reject duplicate normalized DOIs]
  Guard --> Stored[PublicationData: canonical records]
  Merge --> Scope[Classification: filter preferred versions by year]
  Scope --> Output[Publications: preferred versions and space decisions]
  Merge --> Preview[Operator preview: counts only; saved data unchanged]
```

The founder approved optional AuthorsOverflow storage on 27 September 2026. Lists exceeding the 49,000-character author-cell guard are split into plain-text chunks of at most 40,000 characters, keyed by publication identity and SHA-256 of the complete newline-separated list. Immutable chunks persist and flush before any referencing publication/result/newsletter row. Existing author cells show an explicit preview with key/hash/count; readers reconstruct all names and check contiguous chunks, count and hash, refusing missing or damaged data. Old list versions remain stored. Existing tab column order and newsletter delivery history are preserved. Oversized non-author fields remain isolated with the source cursor/count retained for replay. Three proved wrong author matches remain stored with notes; active results exclude them without deleting associations/history. Known merged OpenAlex profiles require publication-level evidence; exclusions use exact IDs, never fuzzy titles.

Dates remain text at provider precision. Provider metadata can be missing or abbreviated; metadata notes disclose missing/truncated authors and unsuccessful enrichment. Complete-looking fields are provider metadata, not independent publisher verification.

Publication Type uses lowercase `article` for every explicit article variant, including `Article`, `JournalArticle`, `journal-article`, `proceedings-article` and combined provider labels containing an article type. `pubType_` applies this rule at intake, merge, stored-row reads/writes and enrichment, so publication snapshots also use the canonical value. Types without an explicit article label remain unchanged; unknown metadata is not inferred to be an article.

PublicationData's Member names and ordinary Authors cells contain plain text with one name per line; oversized Authors cells carry an explicit full-list reference and labeled preview. Single names have no brackets or serialization quotes. The reader accepts both earlier JSON arrays and the plain-text format, so existing rows and subsequent collections retain member/author associations. Commas, semicolons, apostrophes, and quoted nicknames inside a name remain intact. Member IDs and structured provenance retain their machine-readable representation.

Scholar provenance may additionally carry a validated `arxivId` from its explicit listing reference. Repository metadata appends its own exact arXiv provenance entry, preserving prior entries. The optional identity map lives in Script Properties and the public configuration file; original Members/Sources rows and all established tab schemas remain unchanged. Raw full author lists recovered from metadata are protected against later known truncated provider refreshes.

## Collection and Recovery

Runtime 0.7.1 uses SerpAPI for configured Scholar author profiles and exact stored citation metadata. Every search checks the Asri Free entitlement; hourly/monthly exhaustion defers through provider properties. It reconstructs numeric pagination requests, checks profile/citation identity, retains date-frontier cursors and keeps Scholar coverage Partial. Exact arXiv references provide a free metadata fallback at three-second spacing. Durable HTTP Retry-After/reset cooldowns apply to collection and enrichment. Crossref HTTP 429 metadata stays pending beyond three attempts; other transient metadata failures remain bounded. Recovery retains completed work and delivery history. See [COLLECTION_RECOVERY.md](COLLECTION_RECOVERY.md) for implementation and provider/live evidence boundaries.

OpenAlex removes catalog article-only filters and pages author works using cursors at 100 records/page. Semantic Scholar pages author papers using continuation offsets. Scholar parses supported public author listings. CRIS/ResearchGate accept structured public article metadata; website results without proven exhaustive coverage remain Partial or Blocked. Scopus can use author search with an explicitly configured API key; unauthenticated dynamic pages never count as complete bibliographies.

Each page persists publication data before its cursor. Replaying after interruption merges identities safely. HTTP 401/403 and access challenges are blocked. In runtime 0.6.4, HTTP 429 stays Retry without a three-attempt cutoff. A provider-wide cooldown doubles from one minute to a maximum of 24 hours, using the existing attempt count and precise Last attempt timestamp. Other providers keep collecting; untouched profiles on the throttled provider remain Pending. Collection continuations wait until the earliest useful retry when every remaining source is cooling down. HTTP 5xx retains the three-failure stop. Storage failures propagate. Script locks prevent simultaneous writes. A 180-second budget leaves a persistence reserve.

Runtime 0.6.4 also requeues old source Error rows whose Detail ends in HTTP 429. It preserves saved cursors, counts, timestamps and publications, and returns the pipeline to Collection before enrichment/classification. A fatal Pipeline phase = Error still requires explicit recovery. This change includes every existing catalog link within the unchanged 2026+ policy; inaccessible websites remain coverage gaps. Runtime 0.6.4/library 14 is uploaded and verified; live recovery and full collection completion remain unverified.

After every source has a terminal attempt status, the normal pipeline enters Enrichment automatically. Exact-DOI metadata processing resumes in bounded batches and preserves completed markers; older and undated records are deferred. Final classification cannot run until eligible enrichment finishes. Classification uses stored title/abstract evidence or explicit founder `Yes space`/`No space` review overrides; venue and provider topic labels are ignored. Review values in the optional tenth column follow DOI aliases or exact title identities when results are replaced. Unmatched/conflicting annotations stop before either results tab changes. Provider failures remain explicit metadata limitations. Optional snapshots can still classify currently available metadata before final completion.

`startFullPublicationPipeline` queues the selected controller after at least one minute; the worker runs the saved phase and schedules another bounded continuation when work remains. The legacy `startPublicationPipeline` routes into selected-task control once a selected task exists. It does not establish a daily refresh. Continuation triggers stop when Published or Error. Collection coverage remains Partial when any source is blocked, failed, partial, or unfinished.

## Manual Enrichment and Classification — Legacy Compatibility

`startEnrichmentAndClassification` validates existing stored identities under the shared lock, independently of unfinished collection, then queues `runEnrichmentAndClassification` after at least one minute. RunStatus's `Manual enrichment and classification` row records Enrichment, Classification, Completed, Stopped, or Error separately from Pipeline phase. Repeated starts retain one queued continuation. Each batch enriches only unfinished 2026 and later records; complete markers and deferred history remain intact. Retryable Crossref errors persist attempt counts and continue later; after three attempts the metadata limitation is retained. Busy locks reschedule; other errors stop the job. Classification waits for all saved in-scope enrichment markers, updates both result tabs, and completes the job. With unfinished sources it is Snapshot and preserves Pipeline phase; otherwise it is Final. The job never acquires source pages or changes ScanStatus. Existing collection continuations remain scheduled and yield while the manual job is active. The manual command remains an optional shortcut for saved metadata.

```mermaid
flowchart LR
  Founder[Founder: choose Start enrichment and classification] -->|Existing saved records; collection may remain unfinished| Queue[Runtime: validate and queue job]
  Queue -->|After at least one minute| Batch[Runtime: enrich unfinished 2026 and later metadata]
  Batch -->|Exact DOI; free API| Crossref[Crossref metadata]
  Crossref -->|Metadata or explicit limitation| Saved[PublicationData: persist markers and details]
  Saved -->|More work or retry| Batch
  Saved -->|Enrichment finished| Classify[Runtime: classify title and abstract]
  Classify --> Results[Publications and Classification: Snapshot during collection; otherwise Final]
  Results --> Status[RunStatus: job Completed]
```

## Stop and Resume Tasks

`stopAllPublicationTasks` sets a shared durable stop flag without waiting for the writer lock and removes ASRI continuation triggers visible in the current project. The bound menu also removes its own continuations. Collection persists the current page before its next stop check; enrichment saves fetched metadata before exiting. New provider calls, classification work and newsletter sends check cancellation. A send already in flight retains its Sent receipt. Scheduling checks cancellation before and after trigger creation. Late workers return Stopped without processing.

RunStatus records Tasks Stopped and stops an active manual job without replacing Pipeline phase or clearing PublicationData, ScanStatus or NewsletterDelivery. Explicit stage selections clear the flag under the short control lock and change the epoch; an old worker saves its in-flight work and exits before the new writer proceeds. Cancellation is cooperative; it cannot terminate an in-flight service call. Local regressions verify concurrent-stop boundaries. Runtime 0.8.0/library 19 is uploaded and source-verified; live execution remains unverified.

```mermaid
flowchart LR
  Operator[Founder: Stop all tasks] -->|Stop request| Control[Runtime: shared stop flag]
  Operator -->|Delete bound continuations| Bound[Workbook menu project]
  Control -->|Delete runtime continuations| Triggers[Runtime project]
  Control -->|Stop before next work item| Worker[Active ASRI worker]
  Worker -->|Save page, metadata or email receipt| Saved[Existing data and checkpoints]
  Saved --> Status[RunStatus: Stopped; pipeline checkpoint retained]
  Restart[Founder: explicit stage or pipeline start] -->|Control lock; new epoch; clear stop flag| Resume[Continue saved progress]
```

## On-Demand Classification

Publications member-name and full-author cells use the same one-name-per-line serializer as PublicationData. Keeping newline separators preserves complete lists without increasing their length; joining a near-limit author list with semicolon-space separators can exceed the 49,000-character write guard. Oversized full author lists use the approved integrity-checked overflow reference and explicit preview; other oversized cells fail explicitly.

`classifyAvailablePublications` applies the existing classifier to currently stored records on demand, before or after enrichment. It rebuilds Publications and Classification under the write lock without changing PublicationData, source cursors, Pipeline phase, or collection/manual-job continuation triggers. Newsletter queue and delivery can create their own independent triggers. RunStatus labels results Snapshot, with unfinished-source/enrichment counts and a classification timestamp. Snapshot decisions can change when later metadata establishes explicit space relevance. Strict `classifyAndPublishPublications` requires completed collection attempts and any enabled or active manual enrichment, labels results Final, and advances Pipeline phase to Published. Final describes processing completion, not exhaustive provider coverage or independently validated classification accuracy.

Pipeline phase operations tag lock contention separately from failures. A busy continuation schedules another one-shot invocation and preserves phase/cursors, allowing a manual classification snapshot to finish safely. Other runtime failures still stop the pipeline at Error.

After fixing a runtime failure, the founder can run `resumePublicationPipeline` in the standalone editor. Under the shared lock it validates stored publication rows and source statuses, retains the original error in RunStatus, and derives the next phase from unfinished-source and enrichment markers. It then resumes the normal pipeline and one-shot continuations without resetting stored records or cursors.

```mermaid
flowchart TD
  Founder[Founder: run resumePublicationPipeline after fixing cause] --> Validate[Runtime lock: validate saved rows and source states]
  Validate -->|Invalid data or active writer| Stop[Keep Error; report recovery failure]
  Validate -->|Valid saved data| Progress[Read unfinished sources and enrichment markers]
  Progress -->|Sources unfinished| Collect[Resume Collection from saved cursors]
  Progress -->|Enrichment unfinished| Enrich[Resume Enrichment; skip completed records]
  Progress -->|Collection and enrichment finished| Publish[Classify publications dated 2026 or later]
  Collect --> Continue[Normal one-shot continuations]
  Enrich --> Continue
  Publish --> Results[Publications and Classification; Pipeline phase Published]
```

## Persistent History

The logging wrapper records every publication entrypoint and shares a run ID across nested pipeline phases. Run and debug history use append-only Runs and Debug tabs in one ASRI Scraper Logs workbook in the project folder. Both writers use ASRI_LOG.WORKBOOK_ID. Data/cursors persist before success events. Logging failures remain visible in the Apps Script console and, when the status lock is available, RunStatus. They do not replace scraper errors or cause a cursor reset. See [LOGGING.md](LOGGING.md) for schemas and recovery.

## Technion CRIS and ORCID Sources

Runtime 0.9.0 adds `24_InstitutionalSources.gs`. Technion CRIS profile pages return HTTP 403 and its `robots.txt` disallows the per-person RSS feeds, so catalog CRIS sources harvest the public OAI-PMH endpoint (`/ws/oai`, MODS format) by publication-year set, from the minimum year to the following year. Each record names Technion people by Pure person UUID. A UUID belongs to a member only when the portal redirects `/en/persons/<uuid>/` to the catalog profile slug, or when the record carries the member's verified ORCID. Verified UUIDs persist in the `ASRI_CRIS_PERSONS` script property; rejected candidates are cached for six hours. Pages are fetched with the site's five-second crawl delay and cached in chunks for six hours, so the 26 CRIS sources share one harvest. Staff email roles in the export are never parsed or stored. A member whose UUID never appears in the harvested sets finishes Partial.

Each member with a verified ORCID also gets a generated `<member>-orcid-01` source reading `pub.orcid.org/v3.0/<orcid>/works` as JSON. Work summaries supply title, DOI, date, type and venue; authors come from the existing DOI enrichment. Like generated Crossref identity searches, these sources are appended by `pubReconcileCrossrefSources_` without reinitializing ScanStatus. `recoverPublicationSources` requeues CRIS rows previously Blocked by HTML access with an empty cursor, retaining saved counts and data.

## Crossref Member Discovery

The runtime derives one Crossref source per stored member ID, including members with no profile links. The original Members, Sources and raw catalog tabs remain read-only. Source IDs use `<member-id>-crossref-01`; ScanStatus contains the 252 profile sources plus 51 searches. Reconciliation appends missing Crossref states under the runtime lock and returns Pipeline phase to Collection while retaining stored publication rows, original scan statuses, attempts and cursors. Automatic continuations reconcile before choosing a phase; `addCrossrefSources` provides an explicit setup entrypoint and schedules collection when needed. Catalog profile changes still require normal initialization.

Crossref author queries return broad candidates. Accepted works need a normalized full-name match (case, accents, punctuation and optional middle initials normalized) and Technion affiliation attached to that same author. Academic titles are removed; only aliases explicitly present in the member catalog are recognized. Initial-only authors and another coauthor's affiliation cannot establish membership. Full authors, title, DOI, date precision, venue, type and available abstract use the existing DOI merge and classification pipeline.

Searches use keyless public/polite REST access, `query.author`, `query.affiliation=Technion`, and 100-item offset pages. Offsets survive delayed continuations without expiring cursors; the API's 10,000-offset boundary ends a search with an explicit partial-coverage note. Rejected candidates still advance pagination. Searches remain Partial when exhausted because missing affiliations, name variants, other institutions and non-Crossref publications are excluded. Crossref uses `from-pub-date:2026-01-01` with no upper date limit. OpenAlex uses the corresponding lower-bound date filter; Scopus uses `PUBYEAR > 2025`. Central collection, enrichment and classification guards accept explicit years from 2026 onward. Publication types remain unrestricted for the scraper; newsletter selection has its separate requirements.

## Live Scope Change

`applyPublicationPolicy` validates saved identities and records the current minimum year/enrichment policy without starting processing or changing records/cursors. The legacy `focusOn2026Publications` name forwards to it and cannot restore the superseded pause. When collection or the automatic pipeline next runs under the broader date query, `pubRefreshCollectionScope_` archives old ScanStatus checkpoints in ASRI Scraper Logs / ScanStatusHistory before requeuing sources from fresh cursors. Archive failure stops before clearing source progress. Collection query scope prevents repeated restarts. PublicationData, completed enrichment markers and sent-mail history remain intact. Unknown dates stay deferred.

## RunStatus Presentation Contract

The dashboard preserves RunStatus's first-three-column schema and original source row positions. Existing worker ranges and row-specific writes still target A:C. D:F use exact-key lookups, preserving values and notes as processing changes. Phase, Current row, Last update and selected task/status lead the view; all other known keys are grouped below. A FILTER/MATCH spill includes new nonblank source keys absent from the known groups, so later runtime fields are not silently omitted.

Extending the display area increases `getLastRow()` even when source rows there are blank. Runtime key lookups preserve physical row indexes; the menu status reader filters blank keys before composing its dialog. New source rows appended after the display remain discoverable by the open-ended lookups. Headers and source cells are never merged or moved. Column hiding and dashboard formatting affect presentation only. Native hyperlink F1 targets ASRI Scraper Logs; no authorization scope or runtime-library change is required.

## Live Run Status

RunStatus keeps `Phase`, `Current row`, and `Last update` together in that order. Phase describes work holding the publication write lock. Collection reports the one-based ScanStatus sheet row, source ID, member, platform and page cursor before each provider request. Classification and enabled enrichment report the original PublicationData sheet row, even after publication-year filtering. Fast classification loops sample updates at most once every five seconds and report the first and final rows. Last update uses the shared Jerusalem formatter.

The former persistent Phase value is migrated to `Pipeline phase` without changing its checkpoint or note. Pipeline routing, retries, recovery and continuations read this durable value. Activity completion or failure clears Phase to `NA`, Current row to `NA`, and Last update to an empty cell. A scheduled continuation does not imply active processing.

Each active operation creates one temporary cleanup check. Normal completion removes it. After cancellation or a hard timeout, the check clears stale activity once the shared write lock becomes available, normally within one minute plus Google's trigger delay. A busy check preserves the running worker's status and schedules one later check. It preserves checkpoints, source cursors and publication data. If a selected task still says Running after the writer lock is released, cleanup restores its continuation and marks it Queued. Each selected worker also creates a seven-minute recovery continuation before doing work; normal completion replaces that trigger with the requested batch or provider-cooldown delay, while a hard timeout leaves it available. Successful completion, fatal errors and explicit stops remove selected continuations. The bound menu exposes a forwarding handler for checks created by library calls. Task-control lock contention is retryable: the worker schedules the next invocation before attempting to display Queued, and preserves that retry if the display update also encounters a busy control lock. The seven-minute delay is a minimum, not an execution-time guarantee.

```mermaid
flowchart LR
  Selected[Selected-task worker] -->|Before work: schedule seven-minute fallback| Recovery[Recovery continuation]
  Selected --> Worker[Runtime or menu operation]
  Worker -->|Acquire shared write lock| Activity[Phase, Current row, local Last update]
  Worker -->|Save resumable step| Checkpoint[Pipeline phase]
  Activity -->|Completion or failure; release lock| Idle[Phase NA; row NA; blank update time]
  Watchdog[Temporary cleanup check] -->|Lock free after interrupted work| Idle
  Watchdog -->|Lock held; preserve current status| Later[Retry check after one minute]
  Later --> Watchdog
  Watchdog -->|Abandoned Running selection: ensure continuation| Recovery
  Recovery -->|Resume saved phase and cursors| Selected
  Worker -->|Normal pending result: replace fallback with requested delay| Recovery
  Checkpoint -->|Saved data for next invocation| Selected
```

## Interrupted Saved-Job Recovery — Legacy Compatibility

If a full-flow request encounters an active saved-data job, restore a missing job continuation and queue the full pipeline afterward. Report Queued and disclose that source scanning has not occurred during that invocation. Restore missing continuations idempotently on repeated saved-job starts. Transient Google Sheets timeouts retain the manual checkpoint and retry; fatal storage/schema errors stop the saved job. Last attempt changes only after actual source requests.

NewsletterDelivery initialization also handles an existing empty tab left by a timeout between tab creation and header persistence. Initialize only an empty sheet; validate every nonempty sheet strictly before reading or writing ledger records.

```mermaid
flowchart LR
  Founder[Founder: Collect next batch] --> Pipeline[Runtime: full-flow request]
  Pipeline -->|Active saved-data job| Wait[Queued: restore missing job trigger]
  Wait --> Saved[Runtime: finish saved-data processing]
  Saved -->|Job settles; queued pipeline resumes| Collect[Runtime: collect sources]
  Pipeline -->|No active saved-data job| Collect
  Collect -->|Actual source request and persisted outcome| Scan[ScanStatus: updated Last attempt]
  Collect --> Enrich[Runtime: enrich metadata]
  Enrich --> Classify[Runtime: classify and publish]
```


## Exact Saved-Record Recovery

`22_ExactAbstractRecovery.gs` exposes two bounded editor commands without changing the selected task, source cursors, original catalog or completed enrichment markers. `recoverMissingPublicationAbstracts` queries the public, keyless Europe PMC REST API by exact DOI. It accepts an abstract only when DOI, title and a full existing author (including a collective author) agree; punctuation normalization removes only a terminal period, and collective-name normalization removes only an opening “The”. Ambiguous results and unrelated identities remain excluded. `recoverSavedRepositoryMetadata` uses an already stored Scholar arXiv identifier, the exact repository ID, matching title and matching existing-author proof. Eleven separately evidenced title pairs account for observed Scholar loss of math text or added spaces around plus signs; the pairs are tied to exact IDs, with no general fuzzy title matching. Saved titles, keys and DOI values remain intact. Both commands save acquired metadata under the writer lock, honor operator cancellation and provider cooldowns, and leave failed/no-result attempts explicit. Neither command schedules collection or classification.

```mermaid
flowchart LR
  Operator[ASRI operator: run bounded metadata recovery] --> Saved[PublicationData: stored 2026+ verified candidates]
  Saved --> DOI[Europe PMC: exact DOI, title and author proof]
  Saved --> ID[arXiv: stored exact ID, title and author proof]
  DOI --> Write[ASRI writer lock: save abstract and provenance]
  ID --> Write
  Write --> Retain[PublicationData: retain identity, members and completion markers]
```
