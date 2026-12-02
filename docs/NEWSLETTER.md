---
created: 2026-09-27
updated: 2026-09-29
---

# ASRI Research Dispatch

Defines the newsletter's article selection, delivery history, email design, and activation checks.

The one-off 29 September retrospective to Asri and Dor is recorded in [STATUS.md](STATUS.md#one-off-june-onward-dispatch--sent-2026-09-29). It used direct Gmail delivery, left the automated ledger unchanged, and does not verify Dor inbox receipt.

## Monthly Schedule — 4 October 2026

The founder changed the service to one cycle each month, targeting email arrival by **08:00 Asia/Jerusalem on the 2nd**. The live Asri-owned `runScheduledFullPublicationPipeline` trigger is saved for the **1st, midnight–01:00 Israel time**. This allows at least 31 hours before the target. The former 13th trigger was removed and the former 27th trigger was changed to the 1st. One disabled legacy `runPublicationPipeline` trigger remains. Immediate failure notifications remain enabled. The first future cycle is **1 November 2026**, targeting **2 November at 08:00**. No pipeline or mail was started during the change. Completion and receipt by the target remain unverified; provider limits, operator stops, runtime errors and mail quota can delay delivery.

This is a live trigger configuration change; runtime remains 0.8.9/library 30. The historical installer `installTwiceMonthlyPublicationPipeline` and `publicationScheduleStatus` still contain the former 13th/27th configuration. Do not invoke that installer to restore this monthly schedule, or treat its configured dates as live trigger evidence. The historical twice-monthly sections below are superseded for current scheduling.

## Current Service — Installed 29 September 2026

Runtime **0.8.9/library 30** and the bound menu are deployed. Asri owns two monthly triggers, starting the full pipeline on the 13th and 27th at 18:00–19:00 Israel time for the following morning's report. Each issue goes to Asri Gmail in To, with Lee and Dor in Bcc. The 2026+ Yes article gate, unsent backlog, member-first author display, delivery ledger and three-recipient quota check are active. The first scheduled cycle is due 13 October 2026; neither its completion by 09:00 nor client receipt has been verified. The earlier Asri-only receipt below is historical evidence for the prior recipient setup.

## Historical Live Delivery Evidence — 27 September 2026

Classification-only run `0f09696b-770a-48c0-9411-c515ba2f87a4` completed at 20:49 with a 394-record snapshot and 122 relevant records. The unchanged 11-column ledger contains 20 Sent and 102 Pending entries after its first batch. Asri's inbox independently contains message `1a0e3fc51bbf7a46`, subject “ASRI | 20 new space-related publications | 27/09/26 20:49 | Snapshot”, sent to Asri itself; its plain-text body carries batch `02fd1c89-7b93-4fc8-8ff4-c188dc8b008c`. Receipt therefore verifies live delivery of that batch beyond MailApp success. Fourteen articles remain explicitly labeled as having incomplete author metadata. Later batches retain automatic one-shot delivery with the existing quota and duplicate controls. This does not establish mobile/Outlook rendering or delivery of every pending item. Historical activation gaps below precede this verified receipt.

## Requested Behavior

The founder requested a designed newsletter after a full scrape, enrichment, and classification cycle. Manual classification snapshots send newsletters too. MailApp sends from Asri's account with `asri-recipient-1@example.invalid` in To, and Lee (`asri-recipient-2@example.invalid`) and Dor (`asri-recipient-3@example.invalid`) in Bcc. Asri is the operational inbox for checks and debugging; the other recipients are service clients. Automatic enrichment follows scraping and precedes final classification for publications dated **2026 or later**.

The founder's latest correction requires **only articles classified as space related**. Both classification entrypoints select unsent publications dated 2026 or later with **Is space related = Yes** and canonical **Publication Type = article**. All associated ASRI members remain eligible, including inactive members. Shared provider-type normalization maps explicit article labels, including `journal-article`, `proceedings-article` and combined `Review; JournalArticle`, to `article`; review-only, conference-only, preprint and unknown types remain excluded. No article type is inferred from a title or venue. Retry delivery rechecks saved type metadata, so older non-article queues cannot bypass this rule; missing type metadata waits for the next classification refresh. Sent and uncertain-delivery history remain intact. This correction supersedes the earlier all-types newsletter policy. Collection and workbook result contracts remain unchanged.

An active member has **Is ASRI worker = 1 OR Is Post-relevant = 1** in the source Members sheet. Each shared publication appears once, assigned to the alphabetically first active associated member when one exists; otherwise, the alphabetically first associated member. Academic prefixes are ignored for alphabetical order; catalog display names are preserved. Missing membership is labeled explicitly. Groups sort alphabetically and entries within each group sort by title.

Each entry shows a numbered **"Article Title"** heading, followed by the author list and Journal / Conference on separate lines. The quoted title links to the publication URL. The assigned ASRI member appears first in the newsletter author display: an existing matching author is moved to the front, or the verified associated member is added when provider author metadata omits that name. Every other known author remains in provider order, with given names reduced to initials, e.g. `P. Gurfil`; middle initials, surname particles and hyphens are retained. This display order can differ from the publication's published byline. No `et al.` is inserted or displayed. A single-name author is preserved because no given/family boundary is known. Missing or known truncated author metadata is explicitly labeled **full author list not supplied**; it does not prevent inclusion. Known author names remain listed. Raw member and author cells remain unchanged. Publication date is shown below the citation at provider precision; missing venue, date or safe link is labeled. The newsletter also links to the full publication workbook. No Word document is produced.

A bounded read-only check of the existing 129-row Publications results found **33 Yes decisions**, all candidates under the earlier all-items rule. The earlier 13-article / 6-active-member selection was superseded. These counts are selection evidence, not proof of a sent issue or new collection.

The first email includes the eligible unsent backlog. Later updates include only newly relevant, unsent articles. Changes to sent metadata or member associations do not cause repeats. A snapshot can send an article before final classification, and the final run does not resend it. If no new eligible articles exist, no email is sent and RunStatus says `No new articles`.

For the 14th and 28th reporting dates, the scheduled full pipeline starts at about 18:00 Israel time on the preceding day. A completed prior cycle reopens every source scan after archiving its checkpoint; saved publications, manual review evidence, and Sent/Sending delivery history remain. Active operator work and an explicit stop are not displaced. Google trigger timing, provider throttling, quota deferrals and source errors can delay the result beyond 09:00.

## Flow

```mermaid
flowchart TD
  Scraper[Asri scraper: collect publications from 2026 onward] --> Metadata[Metadata: automatic enrichment in bounded batches]
  Metadata --> Final[Classifier: final decisions after processing finishes]
  Operator[Asri operator: classify available data] --> Snapshot[Classifier: manual snapshot of saved metadata]
  Final --> Select[Newsletter: select all new 2026+ Yes articles; compare identity history]
  Snapshot --> Select
  Select -->|Unsent key or provider identity| Queue[ASRI Scraper Logs: NewsletterDelivery queue]
  Select -->|No new relevant articles| Quiet[RunStatus: No new articles; no email]
  Queue -->|All items, with explicit metadata labels| Guard[Verify Asri execution account and remaining free mail quota]
  Guard -->|Quota available| Checkpoint[Persist Sending batch; flush before delivery]
  Guard -->|Quota exhausted| Later[One-shot newsletter retry after 24 hours]
  Later --> Guard
  Checkpoint --> Mail[Google MailApp: send HTML and plain text to Asri; Bcc Lee and Dor]
  Mail -->|Successful return and persisted receipt| Sent[NewsletterDelivery: Sent; suppress future duplicates]
  Mail -->|Exception or interrupted receipt| Review[RunStatus: Needs review; inspect inbox before retry]
```

## Design

The approachable layout uses Arial/sans-serif throughout, with a navy masthead, warm cream background, pale green summary and teal accents. White article blocks have generous padding, a two-pixel divider and a twelve-pixel gap. Each block starts with `ARTICLE 1 OF N`; numbering continues across member groups and restarts for each issue. Titles, authors, venues and dates occupy separate lines. The email uses presentation tables, inline styles and system fonts. It has no external images, scripts, tracking pixels, web fonts, or motion. Mobile padding adapts below 600px; long text wraps. Article links and the collection action have explicit labels. A numbered plain-text alternative contains every requested field.

The 27 September readability and article-only update is deployed as runtime **0.8.4/library 23** and passes all **177 checks**, including selection, queued retries, delivery and duplicate safeguards. Both illustrative previews are regenerated. Browser startup failed with a native module signature error; the fallback browser refused the local-file URL under its URL policy. Rendered desktop/mobile and real email-client verification remain open. All 20 runtime files and four bound-menu files match upload readback byte-for-byte. No new mail or classification was initiated by this deployment.

[Desktop preview](newsletter-preview.html) and [390px preview](newsletter-preview-mobile.html) use illustrative articles, clearly marked in their titles and issue identifier. Regenerate both with `node tests/newsletter-preview.js`. These are generated examples of the production template, not real research findings or delivery evidence.

Visual verification is **not verified**: the browser connection failed, and the alternate browser rejected the local-file URL under its security policy. No screenshot or Gmail/Outlook rendering pass is claimed. Earlier Gmail receipt is verified above; the revised layout still needs actual inbox appearance, mobile rendering and keyboard/focus verification.

## Delivery Contract

`NewsletterDelivery` lives in ASRI Scraper Logs. Publication and current-state tabs retain their column contracts. The ledger is created there by initialization or lazily on the first classification. Its columns are publication key, identity aliases, delivery status, batch ID, updated time, title, ASRI members, publication date, journal/venue, link, and detail. Details preserve the originating snapshot/final, coverage, year scope, enrichment context, assigned active member, full author array, completeness flag and publication type. The existing 11-column ledger schema is unchanged. Operational timestamps use local `dd/mm/yy HH:mm`.

Identity aliases include the normalized publication key and exact provider platform/ID pairs. These suppress repeats when the same DOI appears under several members, metadata changes, or a DOI-less record later receives a DOI. Do not delete sent history. Pending metadata refreshes on a later classification, and pending papers that no longer meet relevance or date criteria are removed on the next classification; Sent history remains.

Missing author or grouping detail in legacy Pending rows is labeled in the message. Metadata gaps do not block sending or cause later repeats after a successful send. Later classifications refresh unsent metadata.

Each issue contains at most 20 articles and at most 75,000 UTF-8 bytes across its HTML and plain-text bodies. More articles use subsequent one-shot newsletter invocations. Oversized single articles stop with `Needs review`; full fields remain queued without truncation. Mail retries have their own handler, `retryPendingPublicationNewsletter`, and do not start collection or modify its checkpoint/cursors. Lock contention defers a newsletter retry by one minute.

Before MailApp is called, selected rows are persisted as `Sending` with a batch ID and flushed. Successful MailApp return advances them to `Sent`. A send exception or interruption leaves `Sending`, displays `Needs review`, and prevents automatic resending. This avoids automatic duplicates when delivery is uncertain; it is not an exactly-once delivery guarantee. MailApp success also does not prove inbox receipt or exclude a later bounce.

For uncertain delivery, inspect Asri's inbox/Sent folder using the subject, issue identifier, and batch ID. After verifying delivery, set every row of that batch to `Sent`. If delivery did not occur, set those rows to `Pending`, then run `retryPendingPublicationNewsletter` as Asri. Do not reset a batch merely because its original execution failed.

## Free Service and Permissions

Use Google's existing Apps Script MailApp only, with no paid provider or billing setup. Google's documented consumer allowance is currently 100 email recipients per day and a 200 KB body per message. Quotas vary by account and can change; the runtime checks `getRemainingDailyQuota()` for all three recipients before each issue and defers by 24 hours when fewer than three remain. Exceeding quotas raises an exception, rather than buying capacity. [Google quotas](https://developers.google.com/apps-script/guides/services/quotas), [MailApp API](https://developers.google.com/apps-script/reference/mail/mail-app).

Both runtime and bound-menu manifests add `script.send_mail` and `userinfo.email`. The former sends mail without inbox access; the latter verifies the effective execution user is exactly the Asri account. No Gmail read permission is added. Wrong execution accounts and absent authorization retain pending articles and display `Needs authorization`; no send occurs.

### Historical Activation Checkpoint — 27 September 2026

The earlier newsletter upload used immutable library version 8 and passed 100 tests. The final all-items newsletter, automatic 2026+ flow and concurrent full-name cell-limit correction pass **111 combined tests**. The coordinated runtime 0.6.0 upload completed at **16:39:35 Jerusalem on 27/09/26**; all 15 runtime/manifest files matched readback byte-for-byte. The bound menu upload completed at **16:40:07**; all four files matched readback and its manifest pins immutable runtime library **10**. See [STATUS.md](STATUS.md) for combined release evidence. The bound menu forwards `retryPendingPublicationNewsletter` so library-created retry triggers can invoke the shared mail worker from either project.

Activation requires Asri reauthorization for the added mail permissions if prompted. Run the intended classification action and inspect NewsletterDelivery, RunStatus, logs, and inbox receipt. No live job, classification, mail send, or new OAuth permission was invoked as a test of these changes. Authorization, delivery, and email-client rendering remain unverified.

## Interrupted Tab Initialization Recovery — 2026-09-27

A Google Sheets timeout left NewsletterDelivery present but entirely blank. Runtime 0.6.2 initializes headers on either a new or empty tab, preserving strict schema validation for every nonempty tab. Live recovery verified the empty tab before restoring its exact 11-column headers; there were no ledger records to overwrite. This release preserves newsletter selection, renderer, sent identity and quota behavior. The combined suite passes 116 tests; delivery and inbox receipt remain unverified.
