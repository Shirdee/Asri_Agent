---
created: 2026-09-27
updated: 2026-09-27
---

# ASRI Manual Tasks

Explains the workbook menu, manual publication actions, execution monitoring, and menu maintenance.

Reload Asri Publications in a desktop browser. The **Asri Agent** menu appears beside Help. First use can request Google authorization under Asri.

The Flow & Commands tab explains the full pipeline, separate stages, progress tabs and all eleven commands. It is updated and read back for runtime 0.8.0/library 19. The four stage commands are visibly verified in the workbook menu.

## RunStatus Dashboard

Open RunStatus. **Current work** shows Phase, Current row and Last update. **Selected task** shows the requested mode and its status, followed by a short explanation of Running, Queued, Completed, Stopped or Error. Idle phase displays Idle (NA); the last-update display clears between batches. A completed selected task can coexist with other active maintenance work, so read Phase separately.

**Open logs** in the title opens ASRI Scraper Logs. Below the operational area, **Good to know** groups progress/results, policy/sources, system/recovery and earlier manual-job history. Values and complete notes remain available; older errors are retained as history. New runtime fields appear automatically under Additional details.

The dashboard is a live presentation, not a pasted status snapshot. Runtime data remains in hidden columns A:C under the unchanged Key / Value / Notes contract. Formula-driven display cells occupy D:F. Do not edit those formulas or reorder the source rows while a worker is active. View run status ignores blank source rows created by the longer display area. This layout does not select a task, reset progress or start processing.

## Menu Actions

| Option | Behavior |
|---|---|
| View running scripts | Checks both ASRI projects for Running, Paused and Delayed executions. Shows function names, Jerusalem start times, elapsed seconds and execution types. |
| View run status | Reads RunStatus without starting processing. |
| Stop all tasks | Cancels ASRI continuations. Active workers save their current request before stopping. Retains publications, checkpoints and delivery history. |
| Run whole pipeline | Starts or resumes collection, enrichment and strict final classification automatically in bounded batches. |
| Run collection only | Pauses the pipeline and collects from saved source progress. Stops before enrichment. |
| Run enrichment only | Pauses the pipeline and enriches unfinished saved 2026+ publications. Unfinished sources are allowed. Stops before classification. |
| Run classification only | Pauses the pipeline and refreshes Snapshot results from current stored metadata. No collection or enrichment. Existing newsletter policy can send newly relevant unsent items to Asri. |
| Retry incomplete sources | Requeues blocked, failed or partial sources, preserving publications and cursors. Select collection or the pipeline afterward. |
| Maintenance: Initialize / reconcile workbook | Validates output schemas and reconciles the source catalog. |
| Maintenance: Clean member and author names | Migrates legacy name cells to plain text. |
| Maintenance: Preview duplicate cleanup | Reads PublicationData and reports before/after/removed counts. Changes no workbook data; starts no processing or mail. |
| Maintenance: Verify logging | Checks log schemas and appends verification events. |

Stage selection uses a short control lock independent of the data writer. The Queued dialog confirms acceptance; processing begins after at least one minute and waits if an older writer is still active. The old worker saves its current request before stopping. Repeating an active command restores a missing continuation without duplicating the task. Each selected stage continues until completion, provider deferral or an error. A completed separate stage leaves the full pipeline paused. Choose **Run whole pipeline** to resume all stages.

RunStatus's **Selected task** identifies your requested mode. **Selected task status** reports Queued, Running, Completed, Stopped or Error. **Phase** shows the worker running now; while the old worker saves its current request, it can briefly remain Collection after you select Enrichment. **Pipeline phase** is the saved checkpoint for the full flow. Row-specific status writes prevent a collector from replaying stale job state. Script Properties are authoritative for selected-task control.

Only collection changes source attempts/cursors. Enrichment preserves completed markers and older stored history. Classification reads stored metadata and preserves source progress. Snapshot results may have incomplete metadata or coverage; full-pipeline final classification waits for in-scope enrichment. Existing newsletter authorization and delivery safeguards still apply. Opening the menu does not start work or create processing triggers.

Running-script results are a snapshot from Google's execution API, which may update with a delay. Scheduled future triggers are not running executions. Reopen the option to refresh. If a project cannot be checked, it is labeled unavailable rather than idle; its execution-dashboard link remains available. The monitor requests the read-only `script.processes` scope. The bound project's Cloud configuration must allow the Apps Script API for inline results.

Execution monitoring and any supporting Cloud configuration must follow the [free-resource policy](PRD.md#free-resource-policy). Do not enable billing, add payment details, or activate paid services. API/Cloud setup approval does not authorize spending. If inline results cannot be enabled for free, retain the unavailable-status message and Google execution-dashboard links.

Classification retains the previously authorized findings newsletter policy. Newly relevant unsent 2026+ publications can be queued/sent to Asri itself. Existing sent markers and delivery history remain protected; see [NEWSLETTER.md](NEWSLETTER.md). Stage isolation separates collection, enrichment and classification; it does not change that communication policy.

## Stop and Resume

Stop records Tasks Stopped, marks an active selected task Stopped and cancels owned ASRI continuations. Pipeline phase remains the resumable checkpoint. An in-flight fetch or email cannot be recalled; workers save its result/receipt before exiting. Shared stop state blocks late continuations and retries. Choose any explicit stage or Run whole pipeline to resume saved progress. Runtime 0.8.0/library 19 is uploaded and source-verified. Menu visibility is verified; real stage switching and background completion have not been exercised for this release.

## Inline Monitoring Setup

The bound menu uses the Asri-owned standard Cloud project **Asri Publication Monitoring**, ID `REPLACE_WITH_GOOGLE_PROJECT_REF`, number `REPLACE_WITH_GOOGLE_PROJECT_REF`. Apps Script API is enabled. The Cloud billing page confirms that this project has no billing account; live process lookup works without billing. The standalone scraper retains its existing Cloud binding.

OAuth is External / Testing with only `asri-recipient-1@example.invalid` registered as a test user. Authorize **Asri Publication Monitoring** under that account if Google prompts. Testing authorization can expire after seven days and require reauthorization, according to [Google's OAuth guidance](https://developers.google.com/identity/protocols/oauth2). The app is not published for general use.

The monitor queries each project on demand and does not poll in the background. It caps pagination at 500 active executions. API failures, including quota responses, display unavailable status and dashboard links without buying quota or retrying indefinitely. Apps Script quota exhaustion stops execution; see [Google's service quotas](https://developers.google.com/apps-script/guides/services/quotas). Reopen the option later after the applicable quota resets.

## Implementation and Updates

The workbook-bound menu project contains menu wrappers and the status viewer. It calls the existing standalone runtime through the `AsriRuntime` library pinned to verified version **19** (four explicit stage commands, durable task selection, pipeline pause, row-specific status writes, existing recovery and newsletter integration). This version reads both plain-text and legacy JSON name cells and includes saved-progress recovery. Version 14 adds durable HTTP 429 retries, provider cooldowns and recovery of old terminal throttled source rows. All 252 catalog links remain included. Library-created locks and script properties belong to the runtime, so manual calls use the same lock and provider configuration as automatic calls. No second scraper copy or public endpoint is created.

Source lives in `menu/Menu.gs` and `menu/Running.gs`. `menu/appsscript.template.json` has placeholders; `menu/prepare.mjs` reads the ignored runtime `.clasp.json` and builds upload files in a separate directory containing the bound project's ignored `.clasp.json`. It generates the library binding and runtime ID there. Credentials are never included.

After changing runtime behavior, upload and verify that runtime, create a new runtime version with the Asri CLI profile, then prepare and push the menu with that version. Runtime uploads alone do not update the menu's pinned library version. For menu-only changes, retain the verified runtime version:

```sh
node menu/prepare.mjs /absolute/path/to/bound-project-directory 19
```

Run the preparation command from the ASRI project. Run the Asri `clasp push --force` command from the bound-project directory, never the runtime directory. The prepared allowlist uploads only the manifest, menu source, status source, and generated runtime ID. Reload the workbook after upload.

[Setup](SETUP.md) contains the account profile and runtime CLI commands. [Testing](TESTING.md) records verification coverage.

## Live Phase and Working Row

RunStatus shows `Current row` and local `Last update` immediately below `Phase`. A value such as `ScanStatus!255` identifies the actual sheet row being collected, with member/source details in Notes. Classification and enabled enrichment show the original `PublicationData` row. Fast classification updates are sampled every five seconds, with first and final rows always reported.

When processing finishes, fails, or waits between batches, Phase and Current row show `NA`, and Last update is blank. `Pipeline phase` preserves the saved workflow stage. Cancelled or timed-out operations are cleared by a temporary check once the write lock is free, normally within one minute plus Google's trigger delay. `refreshPublicationActivity` can safely reconcile idle status manually without starting the pipeline; an active worker keeps its status.
