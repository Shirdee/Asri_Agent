---
created: 2026-09-27
updated: 2026-10-05
---

# ASRI Scraper Logging

Explains persistent run history, source diagnostics, and safe debugging of the Asri publication pipeline.

All project Drive files live in ASRI publication scraper, formerly ChatGPT. The original XLSX, native catalog, output workbook, standalone script, and consolidated log workbook retain separate identities. The catalog remains read-only during scraping.

The folder also contains a source and documentation archive with all 39 project source, menu, test, documentation, and safe configuration files. Local account credentials and deployment bindings are excluded. A separate review guide makes the operating instructions available in Drive.

## One Log Workbook

All historical logs and newsletter delivery checkpoints live in ASRI Scraper Logs, using one workbook ID and four tabs.

- `Runs` records local timestamp, run ID, operation, event, duration in milliseconds, phase, and result/error. Each invocation appends Started and Completed or Failed events. LoggingVerified is a deliberate verification event.
- `ScanStatusHistory` preserves source checkpoints before a collection date-scope change. Existing archived rows and future archives live here.
- `NewsletterDelivery` holds the pending delivery queue, Sending checkpoints, Sent history and DOI/provider aliases used to prevent duplicate newsletters. Its existing 11-column schema is unchanged.
- `Debug` records local timestamp, run ID, phase, level, event, source ID or DOI, platform, source URL, and detail. PagePersisted records item counts and saved cursors. SourceFailed records access blocks, retries, and exhausted failures. EnrichmentFailed records Crossref errors. Operation events and ContinuationScheduled explain phase boundaries and resumption.

The historical-status-snapshot and historical-source-snapshot rows were imported from existing RunStatus/ScanStatus. They preserve observed earlier state; they do not reconstruct complete past runs. New detailed history begins with the logging code upload. Logs append without clearing prior entries; no automatic deletion or retention limit is configured.

PublicationData member names and authors are plain text, one name per line, with no JSON list brackets/quotes. Future collection/enrichment writes preserve this presentation. JSON in structured diagnostic details continues to describe operating events; it is not a name-cell format.

## Local Time

All operating timestamps use `Asia/Jerusalem`, including daylight saving. Display uses `dd/mm/yy HH:mm`, for example `27/09/26 15:00`, without seconds or an offset suffix. Runs and Debug label their first column `Timestamp local`. ScanStatus, Classification, RunStatus, and the running-script viewer use the same formatter. Publication dates retain the precision supplied by the provider.

`localizePublicationTimestamps` converts existing timestamp columns and ISO timestamps inside operating details under the publication write lock. It validates all conversions before writing and can be repeated safely. ScanStatus stores native dates with the requested display format, preserving original instants and milliseconds for retry timing. Other operating timestamps display minute precision as literal text; legacy record timestamps remain parseable ISO internally. It also sets both writable workbooks to the local time zone.

## Implementation

`src/14_RunLogging.gs` owns the single log workbook ID, schemas, credential redaction, append operations, invocation context, and verification. Public phase entrypoints and `runPublicationPipeline` use its wrapper. Nested phase operations share the pipeline run ID; direct manual operations receive a new ID. Logs use the existing spreadsheet permission and need no new Drive scope.

Publication data and ScanStatus persist before PagePersisted is recorded. Logging never advances collection cursors. A failed log write emits an Apps Script console error and marks RunStatus's Logging value Warning when the status lock is available. The scraper's original result or exception remains authoritative. A hard timeout may leave Started without a matching finish event; confirm the execution outcome in Apps Script Executions.

Configured provider keys, common token/password/authorization fields, and Bearer credentials are redacted. Logs never intentionally capture request headers or response bodies. Log cells use literal-safe text. Details exceeding the log cell budget carry an explicit truncation marker; publication metadata is unaffected.

```mermaid
flowchart LR
  Trigger[Apps Script trigger or Asri operator] --> Wrapper[Logging wrapper: creates run ID]
  subgraph Logs[ASRI Scraper Logs: one workbook]
    Runs[Runs tab]
    Debug[Debug tab]
    History[ScanStatusHistory tab]
    Delivery[NewsletterDelivery tab]
  end
  Wrapper -->|Started and final outcome| Runs
  Wrapper --> Phase[Collection, enrichment or classification]
  Phase -->|Persist before recording success| Database[Asri Publications database and cursor]
  Database -->|Saved page counts and cursor| Debug
  Phase -->|Source errors and retries with same run ID| Debug
  Phase -->|Archive checkpoints before changed date queries| History
  Phase -->|Newsletter queue, Sending checkpoint and Sent receipt| Delivery
  Runs --> Reviewer[Reviewer: correlate run and source events]
  Debug --> Reviewer
```

## Review and Debugging

1. Filter Runs by run ID or latest timestamp. Read the completion result for counts and the next phase.
2. Filter Debug by the same run ID. Inspect WARN/ERROR rows and the source ID/DOI before retrying.
3. Read the current RunStatus and ScanStatus in the output workbook. Historical logs describe earlier events, while these tabs describe current state.
4. For Started without Completed/Failed, inspect Apps Script Executions for timeout, cancellation, or a still-running invocation. For Logging Warning, inspect its console log.
5. After a resolved provider failure, use the existing recovery entrypoint. Do not clear data/cursors or start an overlapping import merely to test logging.

Run `verifyPublicationLogging` in the Asri script editor to check both schemas and append access without fetching publications or resetting the pipeline. Local `npm run validate` includes correlation, append history, source retry diagnostics, redaction/literal safety, schema failure, and preservation of scraper errors when logging fails.

## Timeout Recovery Triage

Library 32 schedules a recovery continuation before selected-task work begins. A Started log without a final event may therefore describe an interrupted batch that will resume automatically. Selected task status alone is insufficient evidence of a live worker.

1. Check Apps Script Executions for the actual start time, duration and Running, Timed Out or Failed outcome.
2. Compare RunStatus's live Phase/Current row/Last update with the durable Pipeline phase and the latest saved ScanStatus cursor or Debug PagePersisted event.
3. Check for `runSelectedPublicationTask` in Triggers. Its presence means recovery or another batch is scheduled, not that collection is currently active. Google may fire it later than its minimum delay.
4. After a hard timeout, allow the prearmed continuation to resume saved work. Cleanup may show Queued while waiting. For task-control lock contention, the worker preserves a retry even if it cannot update the displayed status.
5. If the task is Error or Stopped, inspect the error or operator intent before restarting. Do not clear checkpoints or invoke the scheduled fresh-cycle handler to repair a missing continuation. An authorized `startFullPublicationPipeline` resumes the selected flow from saved state.
6. Verify email separately in `NewsletterDelivery`: a Sent receipt is evidence of a send, not confirmation of inbox delivery. Collection progress and a Completed editor command do not prove that emails were sent.

The [5 October incident record](STATUS.md#timeout-recovery-fix--5-october-2026) links cause, changes, tests and startup evidence. This procedure is on demand; it does not establish a monitoring task.

## Consolidation History

At the founder's request, run/debug logging was consolidated into ASRI Scraper Logs, retaining the former Run Log workbook ID. All 263 existing debug records were copied with their exact cell values and formatting into Debug. The previous writer had completed, and the next scheduled invocation appended correlated events to Runs and Debug in the unified workbook. The previous debug file is an inactive backup in the project folder's Archive subfolder; runtime code no longer references it. Both tab headers, history, UTC strings, wrapping, and frozen panes were checked through the Sheets API. Native visual reinspection was unavailable because the Mac was locked.

Current RunStatus and ScanStatus remain in Asri Publications. Classification remains the current publication decision table.

RunStatus now separates live Phase/Current row/Last update from the saved Pipeline phase. Phase is NA with a blank Last update between invocations. Runs and Debug remain append-only historical evidence. See [live status](MANUAL_TASKS.md#live-phase-and-working-row).

## Historical Tab Migration — 2026-09-27

The founder requested all historical logs in the log workbook. ScanStatusHistory moved with all 303 archived records. NewsletterDelivery moved with its exact 11-column headers; it had no delivery records. Bounded cell readback verified every copied value and explicit cell format, and a fresh source read confirmed neither tab changed before their originals were removed. Native Sheets inspection verified both destination tabs. Their existing narrow columns were preserved; some long cells remain clipped as before.

Runtime 0.6.3 routes initialization, future scan archives and every newsletter ledger read/write to ASRI Scraper Logs. All 15 runtime files and four menu files match upload readback; the menu pins immutable library 13. All 117 local tests pass, including separated workbook routing, preserved Sent aliases, archive failure preserving progress and empty-ledger recovery. Current ScanStatus, RunStatus, Classification and publication results remain in Asri Publications. No collection, classification or mail action was started for verification; the previously started collection continued independently. New live archive/delivery writes remain unverified until their intended operations run.
