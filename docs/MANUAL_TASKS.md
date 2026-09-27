---
created: 2026-09-27
updated: 2026-09-27
---

# ASRI Manual Tasks

Explains the workbook menu, manual publication actions, execution monitoring, and menu maintenance.

Reload Asri Publications in a desktop browser. The **Asri Agent** menu appears beside Help. First use can request Google authorization under Asri.

The Flow & Commands tab gives nontechnical readers a short B2 English guide. Its editable flowchart explains collection, duplicate merging, space relevance, results, manual enrichment followed by classification, and progress tabs. Below it, all ten menu commands have brief descriptions and usage notes. The guide reflects processing from 2026 onward, automatic scraping then enrichment then classification, and the optional saved-data job; update it when the workflow or menu changes.

## Menu Actions

| Option | Behavior |
|---|---|
| View running scripts | Checks both ASRI projects for Running, Paused, and Delayed executions. Shows function names, local start times in Asia/Jerusalem in `dd/mm/yy HH:mm` format, elapsed seconds, and execution types. The checker itself is excluded. |
| View run status | Reads RunStatus without changing data or starting collection. |
| Collect next batch | Starts or continues the full pipeline; bounded background batches scrape, enrich, then classify automatically. |
| Start enrichment and classification | Queues enrichment of unfinished saved 2026 and later records, continues in bounded batches, then classifies and refreshes both result tabs automatically. Collection attempts must finish first. Starts after at least one minute. |
| Classify available data (snapshot) | Refreshes Publications and Classification from available metadata without advancing Pipeline phase; newly relevant unsent articles also enter the newsletter queue. |
| Classify and publish finished import | Publishes 2026 and later results only after collection attempts and all in-scope enrichment finish; newly relevant unsent articles also enter the newsletter queue. |
| Retry incomplete sources | Marks blocked, failed, or partial sources pending for another collection attempt; retains collected records and cursors. |
| Maintenance: Initialize / reconcile workbook | Validates output schemas and reconciles the source catalog. |
| Maintenance: Clean member and author names | Migrates legacy name cells to plain text. |
| Maintenance: Verify logging | Checks log schemas and appends verification events. |

Manual batch actions use the runtime's existing script lock. An active writer produces a retry message. Large batches may take about three minutes. Completion/error dialogs appear after the runtime releases its lock. Opening the menu does not start work or create triggers. If a saved-data job is active, Collect next batch restores any missing job continuation, reports Queued, and resumes the full pipeline after that job. Last attempt changes only when a source is actually requested; saved-data enrichment/classification does not rescan sources. Google Sheets timeouts retain the saved job checkpoint and retry automatically. **Start enrichment and classification** creates a background continuation after validating saved data, so its Queued dialog reports job acceptance. Check RunStatus's `Manual enrichment and classification` row for Enrichment, Classification, Completed, or Error. It resumes provider retries and skips completed records; fatal errors stop the job. Repeating the command during an active job does not create duplicate continuations. Enrichment is also automatic in the normal collection flow. Active runtime/library operations also create a temporary activity cleanup check; normal completion removes it.

Running-script results are a snapshot from Google's execution API, which may update with a delay. Scheduled future triggers are not running executions. Reopen the option to refresh. If a project cannot be checked, it is labeled unavailable rather than idle; its execution-dashboard link remains available. The monitor requests the read-only `script.processes` scope. The bound project's Cloud configuration must allow the Apps Script API for inline results.

Execution monitoring and any supporting Cloud configuration must follow the [free-resource policy](PRD.md#free-resource-policy). Do not enable billing, add payment details, or activate paid services. API/Cloud setup approval does not authorize spending. If inline results cannot be enabled for free, retain the unavailable-status message and Google execution-dashboard links.

Version 12 includes the separately requested findings newsletter. Both classification options and combined job completion can send newly relevant unsent articles to Asri itself after authorization. The combined update adds send-email and execution-account email permissions. Delivery and rendered email verification remain open; see [NEWSLETTER.md](NEWSLETTER.md). Snapshot classification preserves collection/manual-job continuations, while mail uses separate retry triggers.

## Inline Monitoring Setup

The bound menu uses the Asri-owned standard Cloud project **Asri Publication Monitoring**, ID `REPLACE_WITH_GOOGLE_PROJECT_REF`, number `REPLACE_WITH_GOOGLE_PROJECT_REF`. Apps Script API is enabled. The Cloud billing page confirms that this project has no billing account; live process lookup works without billing. The standalone scraper retains its existing Cloud binding.

OAuth is External / Testing with only `asri-recipient-1@example.invalid` registered as a test user. Authorize **Asri Publication Monitoring** under that account if Google prompts. Testing authorization can expire after seven days and require reauthorization, according to [Google's OAuth guidance](https://developers.google.com/identity/protocols/oauth2). The app is not published for general use.

The monitor queries each project on demand and does not poll in the background. It caps pagination at 500 active executions. API failures, including quota responses, display unavailable status and dashboard links without buying quota or retrying indefinitely. Apps Script quota exhaustion stops execution; see [Google's service quotas](https://developers.google.com/apps-script/guides/services/quotas). Reopen the option later after the applicable quota resets.

## Implementation and Updates

The workbook-bound menu project contains menu wrappers and the status viewer. It calls the existing standalone runtime through the `AsriRuntime` library pinned to verified version **14** (2026-onward scope, automatic scraping then enrichment then classification, optional saved-data enrichment/classification, local timestamps, live row activity, and newsletter integration). This version reads both plain-text and legacy JSON name cells and includes saved-progress recovery. Version 14 adds durable HTTP 429 retries, provider cooldowns and recovery of old terminal throttled source rows. All 252 catalog links remain included. Library-created locks and script properties belong to the runtime, so manual calls use the same lock and provider configuration as automatic calls. No second scraper copy or public endpoint is created.

Source lives in `menu/Menu.gs` and `menu/Running.gs`. `menu/appsscript.template.json` has placeholders; `menu/prepare.mjs` reads the ignored runtime `.clasp.json` and builds upload files in a separate directory containing the bound project's ignored `.clasp.json`. It generates the library binding and runtime ID there. Credentials are never included.

After changing runtime behavior, upload and verify that runtime, create a new runtime version with the Asri CLI profile, then prepare and push the menu with that version. Runtime uploads alone do not update the menu's pinned library version. For menu-only changes, retain the verified runtime version:

```sh
node menu/prepare.mjs /absolute/path/to/bound-project-directory 14
```

Run the preparation command from the ASRI project. Run the Asri `clasp push --force` command from the bound-project directory, never the runtime directory. The prepared allowlist uploads only the manifest, menu source, status source, and generated runtime ID. Reload the workbook after upload.

[Setup](SETUP.md) contains the account profile and runtime CLI commands. [Testing](TESTING.md) records verification coverage.

## Live Phase and Working Row

RunStatus shows `Current row` and local `Last update` immediately below `Phase`. A value such as `ScanStatus!255` identifies the actual sheet row being collected, with member/source details in Notes. Classification and enabled enrichment show the original `PublicationData` row. Fast classification updates are sampled every five seconds, with first and final rows always reported.

When processing finishes, fails, or waits between batches, Phase and Current row show `NA`, and Last update is blank. `Pipeline phase` preserves the saved workflow stage. Cancelled or timed-out operations are cleared by a temporary check once the write lock is free, normally within one minute plus Google's trigger delay. `refreshPublicationActivity` can safely reconcile idle status manually without starting the pipeline; an active worker keeps its status.
