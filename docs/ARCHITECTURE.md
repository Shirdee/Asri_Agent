---
created: 2026-09-27
updated: 2026-09-27
---

# Asri Publication Architecture

Defines the separate-workbook pipeline, persistence contracts, adapter boundaries, and classification evidence.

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
  APIs -->|Filter to 2026 or later; bibliographic metadata| Data[New output workbook: PublicationData]
  Sites -->|Filter to 2026 or later; available metadata and provenance| Data
  Script -->|Cursors, attempts and errors| Scan[New output workbook: ScanStatus]
  Data -->|Normalize DOI; merge members| Merge[One stored record per DOI]
  Catalog -->|Member IDs and names| Searches[51 generated Crossref author searches]
  Searches -->|Free API; matching author name and Technion affiliation| Script
  Merge -->|Existing history retained; outside active year| HistoryData[Older and undated publications: deferred]
  Menu -->|Start enrichment and classification; collection attempts finished| ManualJob[Runtime: queue manual job]
  ManualJob -->|Saved unfinished 2026 and later records| Enrich[Exact-DOI metadata; bounded continuations]
  Data -->|Scraping finished; unfinished in-scope metadata| Enrich
  Enrich -->|Persist details and completion markers| Data
  Enrich -->|All in-scope enrichment finished| Classify
  Data -->|Scraping and enrichment finished; 2026 or later| Classify[Title/abstract rules; ambiguity No]
  Manual[Founder: run classifyAvailablePublications] -->|Request current stored snapshot| Classify
  Data -->|Stored title/abstract for manual snapshot| Classify
  Classify --> Evidence[Classification: decision and evidence]
  Classify --> Output[Publications: nine requested columns]
  Classify -->|Snapshot and final: all unsent 2026+ Yes publications| Newsletter[ASRI Scraper Logs: NewsletterDelivery queue and identity history]
  Newsletter -->|Asri account; free quota; persisted batch| Mail[MailApp: HTML and plain-text newsletter to Asri itself]
  Mail -->|Receipt state and failures| Run
  Script -->|Progress and coverage| Run[RunStatus]
  Classify -->|Snapshot or Final; counts and timestamp| Run
  Script -->|Timestamp, run ID and invocation result| History[ASRI Scraper Logs: Runs tab]
  Script -->|Saved pages, retries and source errors| Debug[ASRI Scraper Logs: Debug tab]
  Script -->|One-shot continuation until completion/error| Resume[Apps Script execution resumes]
  Resume --> Script
```

## Findings Newsletter

`17_PublicationNewsletter.gs` queues newly relevant publications after either snapshot or final classification, under the existing script lock. NewsletterDelivery lives in ASRI Scraper Logs without changing its established schema. Selection reads verified Members flags without writing the source. All unsent Yes publications dated 2026+ qualify, regardless of type or active flag. Exact DOI/provider aliases merge shared publications and suppress repeat articles, including DOI promotion. The first alphabetically active associated member owns each citation when present; otherwise, the first alphabetically associated member. Groups sort by name, ignoring academic prefixes. Detail JSON retains owner, original authors and type; presentation shortens every known author and hyperlinks the quoted title. Missing or known truncated author metadata is labeled and does not block sending. Raw cells and the 11-column ledger schema are preserved. Snapshot/final provenance and actual enrichment context determine message labels. `retryPendingPublicationNewsletter` drains only saved mail and uses independent one-shot triggers, preserving collection state. Before sending, a flushed Sending checkpoint records the batch; success writes Sent, while uncertain results require inbox review instead of automatic resend. Free quota exhaustion defers by 24 hours. See [NEWSLETTER.md](NEWSLETTER.md) for design, all columns, limits, permissions and activation checks.

## Runtime and Workbook Boundary

The standalone Asri-owned script opens the catalog by `ASRI_PUB.SOURCE_ID` and output by `ASRI_PUB.OUTPUT_ID`. Catalog access performs reads only. It refuses the sources workbook as an active output context. The source catalog's disabled legacy flags stay unchanged; the founder's full-import instruction explicitly includes all rows.

Publication runtime lives in `10_PublicationModel.gs` through `17_PublicationNewsletter.gs` and reuses literal-safe text/hash helpers. Older generic JSON/RSS modules remain as the original template; they are not called by the publication pipeline and their optional daily trigger functions are not installed.

The output-bound menu delegates manual actions to a verified version of the standalone runtime as an Apps Script library. Locks and script properties are created inside that library and remain shared with runtime calls. Most menu callbacks perform one batch or task. **Start enrichment and classification** queues a job and automatic bounded continuations; the bound project also forwards its continuation handler to the library. The separate status viewer reads Google's execution API for the standalone and bound projects; unavailable API results never imply idle. See [MANUAL_TASKS.md](MANUAL_TASKS.md).

## Publication and Log Tabs

| Tab | Data contract |
|---|---|
| Publications | Exactly the nine requested result columns; on-demand snapshot or automatic final results after collection/enrichment |
| PublicationData | Key, member IDs/names, title, link, date, full available authors, venue, DOI, type, abstract, provenance, enrichment marker, metadata note |
| Classification | Publication key, Yes/No, evidence, rule version, classification timestamp |
| ScanStatus | Source/member IDs, platform/URL, status, next cursor, collected item count, attempts, timestamp, detail |
| RunStatus | Live Phase, Current row and Last update; durable Pipeline phase; coverage, counts and historical operating notes |
| Flow & Commands | Editable guide with automatic and manual flows, menu descriptions, and progress references |
| ScanStatusHistory (ASRI Scraper Logs) | Previous date scope, archived local time, source ID and full JSON ScanStatus checkpoint; initialized or created on the first archive write |
| NewsletterDelivery (ASRI Scraper Logs) | Queue and sent identity history; created by initialization or first classification |

Operating timestamps display `dd/mm/yy HH:mm` in `Asia/Jerusalem`. ScanStatus stores its attempt timestamp as a native date with that cell format, retaining precise retry timing. Other operating timestamp cells use literal minute text; provider publication dates retain their original precision.

Each nonblank DOI normalizes to lowercase without a URL/doi prefix and forms the identity key. Duplicate discoveries merge member associations and source provenance. Without DOI, provider ID establishes identity; records are not merged by ambiguous title similarity. DOI promotion reconciles the same provider ID. Full authors and abstracts are stored without silent truncation; a field exceeding the Sheets cell limit stops persistence explicitly.

Dates remain text at provider precision. Provider metadata can be missing or abbreviated; metadata notes disclose missing/truncated authors and unsuccessful enrichment. Complete-looking fields are provider metadata, not independent publisher verification.

PublicationData's Member names and Authors cells contain plain text with one name per line. Single names have no brackets or serialization quotes. The reader accepts both earlier JSON arrays and the plain-text format, so existing rows and subsequent collections retain member/author associations. Commas, semicolons, apostrophes, and quoted nicknames inside a name remain intact. Member IDs and structured provenance retain their machine-readable representation.

## Collection and Recovery

OpenAlex removes catalog article-only filters and pages author works using cursors at 100 records/page. Semantic Scholar pages author papers using continuation offsets. Scholar parses supported public author listings. CRIS/ResearchGate accept structured public article metadata; website results without proven exhaustive coverage remain Partial or Blocked. Scopus can use author search with an explicitly configured API key; unauthenticated dynamic pages never count as complete bibliographies.

Each page persists publication data before its cursor. Replaying after interruption merges identities safely. HTTP 401/403 and access challenges are blocked. In runtime 0.6.4, HTTP 429 stays Retry without a three-attempt cutoff. A provider-wide cooldown doubles from one minute to a maximum of 24 hours, using the existing attempt count and precise Last attempt timestamp. Other providers keep collecting; untouched profiles on the throttled provider remain Pending. Collection continuations wait until the earliest useful retry when every remaining source is cooling down. HTTP 5xx retains the three-failure stop. Storage failures propagate. Script locks prevent simultaneous writes. A 180-second budget leaves a persistence reserve.

Runtime 0.6.4 also requeues old source Error rows whose Detail ends in HTTP 429. It preserves saved cursors, counts, timestamps and publications, and returns the pipeline to Collection before enrichment/classification. A fatal Pipeline phase = Error still requires explicit recovery. This change includes every existing catalog link within the unchanged 2026+ policy; inaccessible websites remain coverage gaps. Runtime 0.6.4/library 14 is uploaded and verified; live recovery and full collection completion remain unverified.

After every source has a terminal attempt status, the normal pipeline enters Enrichment automatically. Exact-DOI metadata processing resumes in bounded batches and preserves completed markers; older and undated records are deferred. Final classification cannot run until eligible enrichment finishes. Classification uses stored title/abstract evidence; venue and provider topic labels are ignored. Provider failures remain explicit metadata limitations. Optional snapshots can still classify currently available metadata before final completion.

`startPublicationPipeline` runs the current phase and creates a one-shot continuation after at least one minute when more work remains. It does not establish a daily refresh. Continuation triggers stop when Published or Error. Collection coverage remains Partial when any source is blocked, failed, partial, or unfinished.

## Manual Enrichment and Classification

`startEnrichmentAndClassification` validates terminal collection states and stored identities under the shared lock, then queues `runEnrichmentAndClassification` after at least one minute. RunStatus's `Manual enrichment and classification` row records Enrichment, Classification, Completed, or Error separately from Pipeline phase. Repeated starts retain one queued continuation. Each batch enriches only unfinished 2026 and later records; complete markers and deferred history remain intact. Retryable Crossref errors persist attempt counts and continue later; after three attempts the metadata limitation is retained. Busy locks reschedule; other errors stop the job. Final classification waits for all in-scope enrichment markers, updates both result tabs, and marks the job Completed. Default pipeline continuations yield while the manual job is active. The manual command remains an optional shortcut for saved metadata.

```mermaid
flowchart LR
  Founder[Founder: choose Start enrichment and classification] -->|Saved records; collection attempts finished| Queue[Runtime: validate and queue job]
  Queue -->|After at least one minute| Batch[Runtime: enrich unfinished 2026 and later metadata]
  Batch -->|Exact DOI; free API| Crossref[Crossref metadata]
  Crossref -->|Metadata or explicit limitation| Saved[PublicationData: persist markers and details]
  Saved -->|More work or retry| Batch
  Saved -->|Enrichment finished| Classify[Runtime: classify title and abstract]
  Classify --> Results[Publications and Classification: refreshed final results]
  Results --> Status[RunStatus: job Completed]
```

## On-Demand Classification

Publications member-name and full-author cells use the same one-name-per-line serializer as PublicationData. Keeping newline separators preserves complete lists without increasing their length; joining a near-limit author list with semicolon-space separators can exceed the 49,000-character write guard. Oversized cells still fail explicitly rather than truncating metadata.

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

## Crossref Member Discovery

The runtime derives one Crossref source per stored member ID, including members with no profile links. The original Members, Sources and raw catalog tabs remain read-only. Source IDs use `<member-id>-crossref-01`; ScanStatus contains the 252 profile sources plus 51 searches. Reconciliation appends missing Crossref states under the runtime lock and returns Pipeline phase to Collection while retaining stored publication rows, original scan statuses, attempts and cursors. Automatic continuations reconcile before choosing a phase; `addCrossrefSources` provides an explicit setup entrypoint and schedules collection when needed. Catalog profile changes still require normal initialization.

Crossref author queries return broad candidates. Accepted works need a normalized full-name match (case, accents, punctuation and optional middle initials normalized) and Technion affiliation attached to that same author. Academic titles are removed; only aliases explicitly present in the member catalog are recognized. Initial-only authors and another coauthor's affiliation cannot establish membership. Full authors, title, DOI, date precision, venue, type and available abstract use the existing DOI merge and classification pipeline.

Searches use keyless public/polite REST access, `query.author`, `query.affiliation=Technion`, and 100-item offset pages. Offsets survive delayed continuations without expiring cursors; the API's 10,000-offset boundary ends a search with an explicit partial-coverage note. Rejected candidates still advance pagination. Searches remain Partial when exhausted because missing affiliations, name variants, other institutions and non-Crossref publications are excluded. Crossref uses `from-pub-date:2026-01-01` with no upper date limit. OpenAlex uses the corresponding lower-bound date filter; Scopus uses `PUBYEAR > 2025`. Central collection, enrichment and classification guards accept explicit years from 2026 onward. Publication types remain unrestricted for the scraper; newsletter selection has its separate requirements.

## Live Scope Change

`applyPublicationPolicy` validates saved identities and records the current minimum year/enrichment policy without starting processing or changing records/cursors. The legacy `focusOn2026Publications` name forwards to it and cannot restore the superseded pause. When collection or the automatic pipeline next runs under the broader date query, `pubRefreshCollectionScope_` archives old ScanStatus checkpoints in ASRI Scraper Logs / ScanStatusHistory before requeuing sources from fresh cursors. Archive failure stops before clearing source progress. Collection query scope prevents repeated restarts. PublicationData, completed enrichment markers and sent-mail history remain intact. Unknown dates stay deferred.

## Live Run Status

RunStatus keeps `Phase`, `Current row`, and `Last update` together in that order. Phase describes work holding the publication write lock. Collection reports the one-based ScanStatus sheet row, source ID, member, platform and page cursor before each provider request. Classification and enabled enrichment report the original PublicationData sheet row, even after publication-year filtering. Fast classification loops sample updates at most once every five seconds and report the first and final rows. Last update uses the shared Jerusalem formatter.

The former persistent Phase value is migrated to `Pipeline phase` without changing its checkpoint or note. Pipeline routing, retries, recovery and continuations read this durable value. Activity completion or failure clears Phase to `NA`, Current row to `NA`, and Last update to an empty cell. A scheduled continuation does not imply active processing.

Each active operation creates one temporary cleanup check. Normal completion removes it. After cancellation or a hard timeout, the check clears stale activity once the shared write lock becomes available, normally within one minute plus Google's trigger delay. A busy check preserves the running worker's status and schedules one later check. It never starts collection, changes the checkpoint, resets cursors or alters publication data. The bound menu exposes a forwarding handler for checks created by library calls.

```mermaid
flowchart LR
  Worker[Runtime or menu operation] -->|Acquire shared write lock| Activity[Phase, Current row, local Last update]
  Worker -->|Save resumable step| Checkpoint[Pipeline phase]
  Activity -->|Completion or failure; release lock| Idle[Phase NA; row NA; blank update time]
  Watchdog[Temporary cleanup check] -->|Lock free after interrupted work| Idle
  Watchdog -->|Lock held; preserve current status| Later[Retry check after one minute]
  Later --> Watchdog
  Checkpoint -->|Next one-shot invocation| Worker
```

## Interrupted Saved-Job Recovery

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
