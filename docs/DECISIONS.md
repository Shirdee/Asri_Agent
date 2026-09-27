---
created: 2026-09-27
updated: 2026-09-27
---

# Asri Agent Decisions

Records confirmed founder choices and implementation decisions for publication collection.

## Founder Decisions — 2026-09-27

Project name Asri Agent; reuse JobHunter's Apps Script foundation for a non-job scraper. Runtime and storage belong entirely to Asri's Google account. Include documentation. Read sources from Asri Drive, preserving the original workbook and source mapping.

Collect every member's mapped publication links. Output nine specified bibliographic/space-relevance fields. Each DOI appears once, with all associated ASRI members listed together. Collect available data before classifying. Apply the explicit space policy and default ambiguity to No.

Scraped data belongs in a **new workbook**, separate from the sources workbook. Prefer CLI when possible. The founder approved enabling Asri's Apps Script API after the CLI reported it disabled.

The founder subsequently required **free resources only across the entire Asri project**, including both Apps Script projects, publication providers, classification, storage, logging, monitoring, and future additions. This is a standing constraint, not merely exclusion of paid providers from the initial scope. Follow [PRD.md's free-resource policy](PRD.md#free-resource-policy). No billing activation, payment details, paid subscriptions/credits, paid inference, or trials that later charge are authorized. Verify no-charge access before enabling optional keys or services; quota exhaustion must stop, defer, or use a verified free fallback. Existing Cloud/API setup approval remains subject to this constraint.

## Implementation Decisions

Use separate Asri Publications storage and a standalone Asri script because Google's bound-script account redirect failed. Upload with a separately authenticated Asri clasp profile; preserve Shir's default profile and JobHunter.

Read all catalog rows regardless of disabled scaffold flags. Do not infer member selection from worker/post-relevance flags. Remove OpenAlex article-only filters; publication types remain unrestricted. Current processing includes publications from 2026 onward and automatically enriches after scraping, before final classification. Earlier exact-year/pause decisions are retained below as superseded history.

Use exact normalized DOI keys across sources. Retain DOI-less items and do not guess DOI from fuzzy title matching. Persist member IDs and source provenance. Provider metadata remains authoritative for dates/types; missing values and abbreviated/truncated authors remain disclosed.

Use author-specific OpenAlex and Semantic Scholar APIs and attempt public website metadata elsewhere only within verified no-charge access. Treat blocked or unverified coverage as a gap, not empty publication histories. Optional API keys stay in script properties and require verified no-charge entitlement and quota behavior before use. No paid provider or challenge bypass is authorized.

Use auditable conservative title/abstract rules for the first classifier. Venue/topics cannot establish Yes. This approach can miss unusual terminology; no semantic-model quality claim is made. Classification quality still needs a representative labeled evaluation.

Use one-shot Apps Script continuation triggers for the automatic collection/enrichment/classification pipeline and explicitly started saved-data jobs. They stop on completion or failure; no daily refresh or public deployment is configured. Newsletter retries use separate one-shot triggers under the subsequently requested communication workflow.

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
