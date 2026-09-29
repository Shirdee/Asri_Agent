---
created: 2026-09-27
updated: 2026-09-29
---

# Asri Agent Decisions

Records confirmed founder choices and implementation decisions for publication collection.

## Twice-Monthly Service Delivery — 2026-09-29

The founder requested full-pipeline reports for the 14th and 28th of each month, ready by 09:00 Israel time. Start each cycle at about 18:00 Israel time on the 13th and 27th to allow overnight collection, enrichment and classification. A completed cycle archives its ScanStatus checkpoint and reopens source scans while retaining PublicationData and newsletter delivery history. An active operator task, operator stop or unresolved error takes precedence and prevents an overlapping scheduled cycle. Free provider limits or failed sources can delay completion past 09:00; the schedule is a target, not a delivery guarantee. Send each eligible newsletter issue from Asri's account with Asri Gmail in To and Lee (`asri-recipient-2@example.invalid`) and Dor (`asri-recipient-3@example.invalid`) in Bcc. Asri owns execution, checks and debugging; clients receive the research dispatch. Each issue consumes three recipient quota units.

## Newsletter Article Scope and Author Display — 2026-09-29

The founder clarified that the newsletter includes newly found **2026-onward articles classified as space related**. Keep the existing Yes, year, article-type and verified-membership gates, including queued overflow delivery and duplicate suppression. Display the assigned ASRI member first in each newsletter author list, preserving other known names and the stored provider byline. When that member is absent from provider author metadata, show the verified associated member first and retain the incomplete-author label where applicable. This is an email presentation change, not a publication metadata correction.

## Approved List Scope — 2026-09-29

The founder requested **fix all** for the 27 unique entries in the supplied approved list and explicitly clarified **include both approved entries** when asked about the July 2026 journal article and May 2026 C3IEL conference abstract. Include both in Publications with Yes. Keep the verified July publication date and the exact C3IEL `conference-abstract` type. The existing 2026+ publication scope has no upper month bound; the newsletter remains article-only and excludes the abstract. Repair date provenance and the three false-negative decisions with explicit manual evidence, and retain the earlier EGU abstracts as separate historical records. This decision does not authorize broad classifier relaxation, a processing run or mail delivery.

## Full Pipeline Resumption Authorized — 2026-09-27

The founder's **Run full pipeline** instruction releases the prior collection hold and selects the full saved workflow. Resume collection, enrichment and classification using existing cursors, canonical records, manual reviews and delivery history. The existing newsletter policy remains applicable; no paid access, quota purchase, data reset or extra schedule is authorized. The native workbook command accepted Pipeline as Queued at 23:11 Jerusalem; live readback verifies active collection at 23:13. The founder then requested that agent tracking stop once startup is verified and will reactivate the agent when needed. This stops tracking, not the automatic pipeline; no follow-up monitor is authorized. Earlier collection-hold statements below are historical.

## Current-Data Cleanup Authorized and Applied — 2026-09-27

The founder's **Cleanup** instruction supersedes the earlier instruction to wait before applying duplicate removal. Apply the deployed DOI/title/journal preference to existing stored data and migrate the visible classification/review snapshot without starting processing or mail. The completed migration merges 363 stored rows, leaving 8,294 canonical records and 268 current 2026+ results. Preserve all review text, associated members, author metadata, provenance, absorbed identity aliases, preferred-version completion state and existing delivery history. The deployed recheck reports zero further merges. This releases only the duplicate-cleanup hold; collection remains stopped. Earlier hold statements below are historical.

## Founder Manual Reviews — 2026-09-27

The founder requested reading the new Publications manual-review column and acting on its notes. Explicit `Yes space`/`No space` lines are authoritative classification corrections, with separate evidence and rule version. Other review text stays literal. Preserve annotations by publication identity when results reorder or versions merge; unresolved identity or contradictory classification notes must stop replacement. Add conservative title/abstract terms and only evidenced rendering equivalences, without fuzzy matching or venue-based classification. Targeted classification/link fixes are authorized; the earlier duplicate-removal hold remains active. The founder subsequently explicitly authorized deployment and a duplicate check. Release 0.8.6/library 25 is deployed; the read-only check proposes 363 removals without changing data. The removal hold is still active.

## DOI and Exact-Title Duplicate Rules — 2026-09-27

The founder requires normalized DOI uniqueness, DOI-bearing preference for equal titles, and journal preference when both versions have DOIs. Match titles after case, Unicode and whitespace cleanup; do not use fuzzy similarity. Preserve members, metadata and provenance, including superseded keys/DOIs. Equal evidence uses a stable key tie-break. A university acquisition platform does not demote a record whose actual venue is a journal.

Implementation and deployment are authorized. **Applying cleanup to current workbook data is on hold**, following the subsequent founder instruction. Deployment and the read-only Maintenance preview start no processing, cleanup or mail. Wait for a new founder instruction before applying migration.

## Whole Pipeline and Separate Stages — 2026-09-27

The founder requested independent collection, enrichment and classification controls alongside the whole pipeline. When a stage is chosen while the pipeline is active, **pause the pipeline and run only that stage**. Save the in-flight request and existing progress before switching. Do not automatically resume the pipeline after a separate stage completes. An explicit Run whole pipeline command resumes saved progress. The founder explicitly authorized deployment after implementation and validation. Runtime 0.8.0/library 19 is deployed; [STATUS.md](STATUS.md) owns evidence and remaining live acceptance.

Use durable Script Properties for the selected task and row-specific RunStatus writes for its display. Keep Phase as the worker actually executing, Selected task as the requested mode, and Pipeline phase as the resumable full-flow checkpoint. Separate enrichment uses existing saved data and never classifies; separate classification takes a stored-data snapshot and retains the existing newsletter policy. This decision supersedes the combined saved-data shortcut and automatic pipeline resumption described in earlier sections.

## Founder Decisions — 2026-09-27

Project name Asri Agent; reuse JobHunter's Apps Script foundation for a non-job scraper. Runtime and storage belong entirely to Asri's Google account. Include documentation. Read sources from Asri Drive, preserving the original workbook and source mapping.

Collect every member's mapped publication links. Output nine specified bibliographic/space-relevance fields. Each DOI appears once, with all associated ASRI members listed together. Collect available data before classifying. Apply the explicit space policy and default ambiguity to No.

Scraped data belongs in a **new workbook**, separate from the sources workbook. Prefer CLI when possible. The founder approved enabling Asri's Apps Script API after the CLI reported it disabled.

The founder subsequently required **free resources only across the entire Asri project**, including both Apps Script projects, publication providers, classification, storage, logging, monitoring, and future additions. This is a standing constraint, not merely exclusion of paid providers from the initial scope. Follow [PRD.md's free-resource policy](PRD.md#free-resource-policy). No billing activation, payment details, paid subscriptions/credits, paid inference, or trials that later charge are authorized. Verify no-charge access before enabling optional keys or services; quota exhaustion must stop, defer, or use a verified free fallback. Existing Cloud/API setup approval remains subject to this constraint.

## Collection Recovery and Full-Author Overflow — 2026-09-27

The founder approved the prepared deployment and live recovery, including the proposed optional AuthorsOverflow tab with labeled previews, then explicitly authorized sheet updates. Keep original catalog values and stable IDs unchanged. Extend identity through evidenced optional Script Properties mapping. SerpAPI must verify the exact Asri Free entitlement before searches; quotas defer without billing. Store credentials only in Script Properties and the ignored private source file. Large author lists use immutable plain-text chunks with integrity checks and explicit existing-cell references/previews, preserving current column order and complete authors. Existing publication, source, completion and newsletter history remain protected.

## Recovery Hold, Free OpenAlex and Closeout — 2026-09-27

The founder explicitly approved an Asri-owned **free OpenAlex account with no billing or prepaid credits**, then instructed **Keep collection stopped**. The account/key approval permits the verified free setup; it does not override the collection hold. Runtime credentials belong in Script Properties, and private credential files remain Git-ignored. Free-limit requests defer; no payment method, purchase, upgrade or automatic paid fallback is authorized.

The founder subsequently requested **finish** and **PM documentation**. Close the current recovery pass and record its verified results, unresolved issues and owners. Do not mark the broader recovery goal complete: held source scans, missing identity/access evidence and unverified final repository repairs remain. Preserve the operator's selected task and all saved data. A new instruction to continue saved-data recovery does not itself resume source collection; collection or the whole pipeline requires an explicit founder selection. [STATUS.md](STATUS.md#pm-recovery-acceptance-and-handoff--2026-09-27) records PM acceptance; [COLLECTION_RECOVERY.md](COLLECTION_RECOVERY.md) records issue-level evidence and viable deferred alternatives.

## Implementation Decisions

Use separate Asri Publications storage and a standalone Asri script because Google's bound-script account redirect failed. Upload with a separately authenticated Asri clasp profile; preserve Shir's default profile and JobHunter.

Read all catalog rows regardless of disabled scaffold flags. Do not infer member selection from worker/post-relevance flags. Remove OpenAlex article-only filters; publication types remain unrestricted. Current processing includes publications from 2026 onward and automatically enriches after scraping, before final classification. Earlier exact-year/pause decisions are retained below as superseded history.

Use exact normalized DOI keys across sources. Retain DOI-less items and do not guess DOI from fuzzy title matching. Persist member IDs and source provenance. Provider metadata remains authoritative for dates/types; missing values and abbreviated/truncated authors remain disclosed.

Use author-specific OpenAlex and Semantic Scholar APIs and attempt public website metadata elsewhere only within verified no-charge access. Treat blocked or unverified coverage as a gap, not empty publication histories. Optional API keys stay in script properties and require verified no-charge entitlement and quota behavior before use. No paid provider or challenge bypass is authorized.

Use auditable conservative title/abstract rules for the first classifier. Venue/topics cannot establish Yes. This approach can miss unusual terminology; no semantic-model quality claim is made. Classification quality still needs a representative labeled evaluation.

Use one-shot Apps Script continuation triggers for the automatic collection/enrichment/classification pipeline and explicitly started saved-data jobs. They stop on completion or failure; no daily refresh or public deployment is configured. Newsletter retries use separate one-shot triggers under the subsequently requested communication workflow.

## Newsletter Article Gate and Readability — 2026-09-27

The founder requested only articles classified as space related and explicitly authorized deploying all prepared changes. Require 2026+ scope, Yes classification, verified membership and canonical `article` type for newsletter selection. Use the shared provider-type normalization, including explicit proceedings and combined article labels; retain non-article types. Check saved type metadata again on delivery retries. Missing type metadata waits for a future classification refresh, while Sent and Sending history remain protected. Use sans-serif headings, separated article blocks and continuous issue numbering in HTML and plain text. This supersedes the earlier all-types newsletter policy without changing scraper coverage or member flags. Runtime 0.8.4/library 23 and the pinned menu are uploaded and byte-verified.

## Newsletter Eligibility — Superseding Decision, 2026-09-27

The founder's later correction requires **only articles classified as space related** in the newsletter. Runtime 0.8.4/library 23 selects unsent 2026+ publications with **Is space related = Yes** and canonical **Publication Type = article**, and applies the same gate to queued retries. Inactive members remain eligible. Article normalization does not infer type from a title or venue; non-article and unknown types remain outside newsletter eligibility. Preserve Sent and uncertain-delivery history. The numbered sans-serif layout and eligibility repair are deployed with 177 checks and matching runtime/menu readback; email-client visual verification remains open. This supersedes the all-types newsletter policy in the historical decision below. [NEWSLETTER.md](NEWSLETTER.md) owns the current selection and delivery contract.

## Findings Newsletter — 2026-09-27

The founder requested email to Asri itself after the complete processing cycle, with title, ASRI members, date, journal/venue, and link for newly relevant articles. The founder explicitly corrected the initial proposal to require email from manual snapshots too. Use free Google MailApp, a fixed Asri recipient and effective-account guard. Persist a separate output-workbook queue/ledger with DOI and exact provider identity aliases. The founder's latest correction includes all new unsent 2026+ Yes publications, regardless of publication type or member flags; this supersedes earlier exclusions. The first issue includes existing unsent relevant records. Sent publications do not repeat after snapshots. Newsletter only: active flags (worker OR post-relevant 1) determine preferred grouping ownership, not eligibility. Shared items appear once under the first alphabetically active associated member, or first associated member when none is active. Use quoted linked titles, every known shortened author, journal/conference and date beneath. No et al.; missing/truncated metadata is labeled without excluding an item. Preserve raw cells. No-new runs stay quiet. Distinguish snapshots, final processing, enrichment policy and incomplete source coverage in the message. Defer exhausted quota without paid upgrades; ambiguous sends require inbox review. See [NEWSLETTER.md](NEWSLETTER.md).

The founder requested renaming the ChatGPT folder to **ASRI publication scraper**, consolidating project files there, and adding persistent run/debug files with logging code. The original XLSX was moved by metadata only. Separate log workbooks use the existing spreadsheet scope; history begins at the logging upload, with prior status preserved as explicitly labeled snapshots.

The founder subsequently requested run and debug logs in the same file. Keep one ASRI Scraper Logs workbook with Runs and Debug tabs, a single configured workbook ID, and shared run IDs. Preserve existing history. Retain the superseded debug workbook as an inactive Archive backup after verifying migration and live writes to the combined workbook.

## Crossref Member Source

The founder requested Crossref for every member. Generate one stable runtime source per Members ID without altering the original source workbook. Use only free public/polite API access. Because Crossref author queries are broad, require a matching full author name and that author's Technion affiliation; retain partial-coverage notes rather than treating name-only results as verified membership. Preserve existing publication data and original scan progress when reconciling the 51 new sources.

## Historical Exact-2026 Scope and Enrichment Pause — Superseded

The founder required immediate intervention in the live scraper: stop metadata enrichment and process only publications from 2026 until further notice. At that checkpoint the runtime used fixed `PUBLICATION_YEAR = '2026'` and `ENRICHMENT_ENABLED = false`. Earlier/future/undated publications are deferred. Existing PublicationData history, member associations, provenance, and enrichment markers remain intact; Publications and Classification contain only 2026 records. Collection transitions directly to classification. Crossref remains a discovery source under the same year filter. No automatic date rollover or enrichment restart is authorized.

## Manual Enrichment Followed by Classification — Original Decision

The founder subsequently requested a manual option and clarified: one command starts enrichment, then classifies automatically. **Start enrichment and classification** is the explicit exception to the automatic enrichment pause. It requires completed collection attempts, processes only unfinished saved 2026 records, preserves completed markers and history, and uses bounded one-shot continuations until classification completes or a genuine error stops the job. At that checkpoint the default enrichment flag remained false; the automatic-flow decision below supersedes it. Flow & Commands documents the same sequence and command label.


## Automatic Enrichment and Minimum Year — Superseding Decision

The founder corrected the flow: scrape, enrich automatically, then classify, for publications dated 2026 or later. This supersedes the exact-2026 restriction and enrichment pause above. Use `MIN_PUBLICATION_YEAR = '2026'` and `ENRICHMENT_ENABLED = true`. Keep provider query lower bounds and central scope checks aligned, with no upper year cap. The optional saved-data command remains available; it is no longer the only way to enrich. When the date query changes, archive old ScanStatus checkpoints before replaying sources from fresh cursors. Keep publication data, completed enrichment markers, source IDs and newsletter sent history. No live job is started merely as a test of the new defaults.
