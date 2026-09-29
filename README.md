---
created: 2026-09-27
updated: 2026-09-29
---

# Asri Agent

Collects ASRI members' publications into a separate Google workbook, merges shared DOIs, and classifies explicit space relevance on demand and after collection.

Runtime and ownership: Google Apps Script and Drive under **asri-recipient-1@example.invalid**. This project reuses JobHunter's Apps Script foundation without its job data, email workflows, credentials, or production bindings.

- Asri Publications: results, stored metadata, classification evidence, and scan status.
- Asri Agent Sources: read-only catalog of 51 members and 252 URLs.
- Asri Agent Publication Scraper: standalone script owned by Asri; source uploaded through `clasp`.

The **Publications** tab contains nine requested fields: ASRI member name, Article title, Link, Date of publication, Full author list, Journal/Conference/Venue, DOI, Publication Type, and Is space related. A normalized DOI appears once; associated ASRI members share the first column. DOI-less records remain, with blank DOI. Dates retain the precision actually supplied by the provider.

`startFullPublicationPipeline` collects every catalog link without worker/relevance or publication-type filters, accepting publications dated 2026 or later. OpenAlex and Semantic Scholar use author-specific paginated APIs. Public website metadata is attempted for other platforms; login/CAPTCHA/unsupported layouts remain explicit coverage gaps. Crossref also provides one generated author search per member, with matching-name and matching-author Technion affiliation checks. Exact-DOI metadata enrichment runs automatically after scraping and before final classification for 2026 and later records. Search coverage remains partial. Classification reads stored titles/abstracts, ignores venues and topics, and defaults ambiguity to No.

The initial import uses one-shot Apps Script continuation triggers to resume within execution limits. Triggers stop on publication or a pipeline error. No permanent daily schedule is installed. **RunStatus** shows active Phase, the current sheet row, and the latest Jerusalem update time. Idle Phase and row show NA with no update timestamp; Pipeline phase retains the next workflow step. **ScanStatus** records successful provider coverage and blocked or partial sources. The final result can have incomplete source coverage; it must never be described as all publications verified when access gaps remain.

Reload the output workbook. **Asri Agent** offers **Run whole pipeline**, **Run collection only**, **Run enrichment only**, and **Run classification only**. A separate stage pauses the pipeline, saves current work and stops before the next stage. Choose Run whole pipeline to resume automatic collection, enrichment and classification. Commands queue after at least one minute and continue in bounded batches. RunStatus's Selected task/status identify your command; Phase identifies the worker currently running. Flow & Commands explains the controls.

Choose **Run classification only**, or run `classifyAvailablePublications` in the editor, to refresh results from stored metadata during collection or enrichment. Snapshot classification preserves collection cursors and Pipeline phase. Automatic final classification follows completed scraping and enrichment. Strict final classification refuses any unfinished in-scope enrichment. Missing abstracts and incomplete provider coverage remain explicit limitations.

Operating timestamps display local Jerusalem `dd/mm/yy HH:mm`; publication dates retain provider precision. The current menu pins verified runtime **0.8.8/library 29**. The latest live [approved-list reconciliation](docs/STATUS.md#approved-list-reconciliation--2026-09-29) has **27/27 approved titles marked Yes**, including the July journal article and an accurately typed C3IEL conference abstract. Snapshot and final classification queue newly relevant, unsent 2026+ **articles** for the [findings newsletter](docs/NEWSLETTER.md) to Asri itself; the conference abstract is excluded by that type rule. First-batch inbox receipt is verified, while rendered email-client QA remains open. The [efficiency refactor release](docs/STATUS.md#efficiency-refactor-release-and-git-state--2026-09-29) is deployed; live performance timing remains unverified.

Local checks: `npm run validate`. See [setup](docs/SETUP.md), [classification and collection requirements](docs/PRD.md), [architecture](docs/ARCHITECTURE.md), and [verified status](docs/STATUS.md).

All Drive artifacts are grouped in ASRI publication scraper. ASRI Scraper Logs stores Runs, Debug, ScanStatusHistory and NewsletterDelivery. Runs and Debug append timestamps, shared run IDs, outcomes, saved-page details, retries and errors. ScanStatusHistory preserves archived checkpoints; NewsletterDelivery preserves queued delivery and sent identities. See [logging and review](docs/LOGGING.md).
