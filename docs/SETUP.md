---
created: 2026-09-27
updated: 2026-09-27
---

# Asri Publication Setup

Explains the existing Asri-owned script, CLI upload, execution entrypoints, and optional provider credentials.

## Cost Constraint

All setup must follow the [free-resource policy](PRD.md#free-resource-policy). Do not activate billing, add payment details, purchase subscriptions/credits, or enable trials that later charge. Verify current no-charge access and quota behavior before enabling any optional provider key or Cloud service. API or Cloud project setup approval does not authorize spending. If a free limit blocks progress, stop, defer within the quota, or retain a verified free fallback and document the limitation.

## Existing Resources

- Output workbook, stored in Asri Drive's ASRI publication scraper folder.
- Read-only source catalog.
- Standalone Apps Script, owned by asri-recipient-1@example.invalid.

The bound-script redirect returned a Google account error. A standalone project was created under the verified Asri account instead. It writes only the configured output workbook. No web-app or public API deployment is required.

## Local Git Repository

Asri Agent has an independent local Git repository on `main`. The parent workspace ignores project directories, so ASRI files belong to this repository. The initial commit captures the current source, tests and documentation. No remote is configured yet.

The existing `.gitignore` excludes `.clasp.json`, `.clasprc.json`, environment files, dependencies, coverage and logs. Keep credentials and deployment bindings excluded. Commit and push require a founder request.

## CLI

Use Google's `@google/clasp` package through npx. Credentials are separated from Shir's default profile:

```sh
npx --yes @google/clasp -A /Users/Shir/.clasprc-asri.json -u asri show-authorized-user
npx --yes @google/clasp -A /Users/Shir/.clasprc-asri.json -u asri show-file-status
npx --yes @google/clasp -A /Users/Shir/.clasprc-asri.json -u asri push --force
```

Run these from the project root. `.clasp.json` is a local ignored binding to the new Asri script. `.claspignore` permits only Apps Script source and manifest. Credentials remain outside the project and are never committed. The founder explicitly approved enabling Asri's Apps Script API; other accounts remain unchanged.

`push --force` accepts replacement of this new project's manifest. It does not mean Git push and does not publish a web endpoint. Do not use these commands against JobHunter or any other project's binding.

## Import and Recovery

The output workbook now has an **Asri Agent** menu for manual tasks and execution status. Reload the workbook in a desktop browser. See [MANUAL_TASKS.md](MANUAL_TASKS.md) for actions, first-use authorization, and the separate bound-menu upload procedure.

Inline monitoring uses Cloud project `REPLACE_WITH_GOOGLE_PROJECT_REF` (`REPLACE_WITH_GOOGLE_PROJECT_REF`) with Apps Script API enabled and no billing account linked. Only the bound menu uses this standard Cloud project. OAuth is External / Testing with Asri as its sole test user; testing authorization can require renewal after seven days. Keep billing disabled and retain dashboard links when quota or authorization prevents lookup. [Manual monitoring setup](MANUAL_TASKS.md#inline-monitoring-setup) records the verified configuration and limits.

In the Asri script editor, run `startPublicationPipeline`. Authorize the expected spreadsheet, external-request, and script-trigger permissions as Asri. The pipeline uses temporary one-shot continuation triggers and stops after publication or a pipeline error.

The active policy includes publications dated **2026 or later**, with automatic enrichment after scraping and before classification. Choose **Asri Agent > Collect next batch**, or run `startPublicationPipeline`, to start/continue the full background flow. `continuePublicationCollection` remains a single-batch editor helper. On the first collection/pipeline run under changed date queries, old source checkpoints are archived in ASRI Scraper Logs / ScanStatusHistory before sources are requeued with fresh cursors. Stored publication data, completed enrichment and sent history remain intact. `Collection query scope` prevents repeated resets.

Runtime 0.6.4/library 14 is uploaded and verified. Rate-limited sources remain queued with provider cooldowns from one minute to 24 hours. The next pipeline/collection invocation requeues old HTTP 429 Error rows without resetting saved cursors, counts or data. Access challenges and HTTP 403 remain explicit coverage gaps.

`applyPublicationPolicy` only validates saved identities and records the current policy/phase. `focusOn2026Publications` is its compatible legacy name; it no longer disables enrichment. Other editor helpers include `addCrossrefSources`, `initializePublications`, `enrichPublicationMetadata`, both classification actions and `retryIncompleteSources`. Do not reset data or overlap active writers.

For the combined job, choose **Asri Agent > Start enrichment and classification**, or run `startEnrichmentAndClassification` in the standalone editor. All collection attempts must have terminal statuses first; blocked/error/partial coverage is allowed and remains disclosed. The command validates saved identities, reports Queued, then schedules enrichment after at least one minute. `runEnrichmentAndClassification` continues bounded batches and classifies automatically when enrichment finishes. Inspect RunStatus's `Manual enrichment and classification` row for Enrichment, Classification, Completed, or Error. A repeated active start does not create another job. Fix a reported fatal error before starting again; saved enrichment markers are retained. Automatic enrichment follows the same ordering in the normal scraping flow.

After fixing the cause of `Pipeline phase = Error`, run `resumePublicationPipeline` in the standalone script editor. It validates saved source states and publication rows under the runtime lock, preserves the previous error in RunStatus, and derives Collection, Enrichment, or Ready to classify from saved cursors and enrichment markers. It then runs that phase and restores one-shot continuations. It refuses active phases, malformed stored data, and concurrent writers. This recovery entrypoint does not reset source attempts, cursors, collected records, or completed enrichment.

Inspect RunStatus for active Phase, Current row and Last update. Pipeline phase records the saved next step, including while Phase is NA. Inspect ScanStatus for every URL. Run `classifyAvailablePublications` to fill Publications and Classification from currently stored records at any phase. Select this function in the Asri Apps Script editor and click Run. Each run replaces both result tabs with the current snapshot, including refreshed evidence, merged members, and promoted DOIs. RunStatus records `Classification status = Snapshot`, the classification timestamp, and unfinished-source/enrichment counts. This action leaves PublicationData, ScanStatus, the pipeline phase, and its triggers intact.

On-demand classification waits up to 30 seconds for the write lock. If another invocation still holds it, retry after that invocation completes. An automatic continuation that encounters a busy lock schedules another one-shot continuation without changing phase or cursors. The default pipeline calls `classifyAndPublishPublications` after collection attempts and in-scope enrichment finish. Strict final classification refuses any pending enrichment and records `Classification status = Final` only after unfinished work completes. Blocked sources remain a coverage gap even for Final results. No permanent daily trigger is configured.

Member/author name cells use plain text, one name per line; no JSON brackets/quotes are written. `cleanPublicationNames` can migrate legacy PublicationData name cells without changing other columns or scan cursors. It waits up to 30 seconds for the publication lock, then reports an active operation instead of overwriting concurrent work. Normal future persistence also writes all stored names in the new format.

Optional provider keys belong in **Apps Script project properties**, never Sheet cells or source code: `OPENALEX_API_KEY`, `SEMANTIC_SCHOLAR_API_KEY`, `SCOPUS_API_KEY`. Enable a key only after documenting that its configured entitlement and quota behavior incur no charges. The adapters attempt keyless OpenAlex and Semantic Scholar requests; either can throttle, and an adapter's existence does not verify current provider pricing or access. Scopus author search needs an API key and access rights; if that access requires payment or cannot be verified as no-charge, leave the key unset and report blocked/partial coverage. Do not create paid subscriptions or bypass website challenges to complete a scan.

## Run Logs

[Logging guide](LOGGING.md) lists the single ASRI Scraper Logs workbook and its Runs, Debug, ScanStatusHistory and NewsletterDelivery tabs and debugging steps. `verifyPublicationLogging` checks both schemas and appends verification events without fetching publications or resetting collection. Logging uses the existing spreadsheet permission.

## Adding Crossref Searches

Runtime 0.3.0 generates one Crossref search for every member. Run `addCrossrefSources` once in the standalone editor after upload; it appends missing search states, preserves all original scan progress and publications, returns the pipeline to Collection, and schedules a one-shot continuation if none exists. Repeated setup does not duplicate sources or reset their cursors. Automatic pipeline invocations also reconcile these searches. Search completion remains Partial because matching-author affiliation/name metadata limits coverage. No API key or paid resource is used.

## Findings Newsletter Activation

Both classification actions now queue and send newly relevant publications from 2026 onward to `asri-recipient-1@example.invalid`; snapshot messages explicitly identify their processing state. The first message includes the unsent relevant backlog. Email delivery uses free MailApp and the NewsletterDelivery tab in ASRI Scraper Logs. Stored history and sent markers are preserved. The automatic flow enriches after collection, before final classification; broader date queries archive old scan checkpoints before restarting searches.

Both runtime and bound-menu manifests add `script.send_mail` and `userinfo.email`. The combined upload is already verified with the bound menu pinned to immutable runtime version **14**. Authorize the added permissions under Asri when choosing the intended action; do not upload again merely to activate mail. The mail sender checks the effective account and does not read the inbox. If mail authorization is unavailable, relevant articles remain Pending with `Newsletter = Needs authorization`. After authorizing, run `retryPendingPublicationNewsletter` to deliver a previously queued backlog without starting collection, enrichment, or classification. See [NEWSLETTER.md](NEWSLETTER.md) for quotas, interrupted-send recovery, design preview, and verification gaps. Future runtime changes still require upload verification, a new immutable version, and an updated menu binding.
