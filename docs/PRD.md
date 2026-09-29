---
created: 2026-09-27
updated: 2026-09-29
---

# Asri Publication Requirements

Defines the founder's publication collection, DOI deduplication, output, and space-relevance requirements.

## Twice-Monthly Research Dispatch — Current Requirement

Run the full collection, enrichment and classification pipeline for reports on the 14th and 28th of each month, targeting delivery by 09:00 Israel time. Start on the preceding evenings to allow processing time. A completed cycle may archive and reopen source checkpoints; retain stored publications, review evidence and newsletter delivery history. Respect an active operator task, explicit stop or unresolved error. Select newly found, unsent **2026-onward articles classified Yes** for space relevance, including eligible backlog. Send from Asri's account to `asri-recipient-1@example.invalid`, with `asri-recipient-2@example.invalid` and `asri-recipient-3@example.invalid` in Bcc. Asri is the owner for checks and debugging; the other recipients are clients. Display the associated ASRI member first in each newsletter author list without changing the stored author order. At free-service limits, defer and report the delay; the 09:00 target is not a guaranteed completion time. See [NEWSLETTER.md](NEWSLETTER.md) for the delivery contract and [STATUS.md](STATUS.md) for live verification.

## Stage Controls — Current Requirement

Provide four explicit menu commands: **Run whole pipeline**, **Run collection only**, **Run enrichment only**, and **Run classification only**. A separate stage pauses the full pipeline, retains saved work and runs to its own completion without entering the next stage. The full pipeline resumes only on an explicit whole-pipeline request. Enrichment can operate on existing 2026+ publications while sources remain unfinished. Classification uses available stored metadata and labels its results Snapshot; the existing newsletter policy still applies.

Acceptance includes durable task selection, duplicate-start protection, busy-writer retries, cancellation after saving in-flight work, preserved cursors/metadata/delivery history, and separate requested-task versus active-phase displays. The earlier combined enrichment/classification command is no longer a visible menu option. Deployment was explicitly authorized.

## Confirmed Scope

Asri Agent is a non-job scraper derived from JobHunter's Apps Script foundation. All runtime and storage belong to Asri's Google account. The founder supplied extraction requirements on September 27, 2026, and clarified that scraped data belongs in a **new workbook**, never the sources workbook.

Collect all mapped profile links for all 51 catalog members. No worker/relevance flag or publication-type restriction is applied. The active date scope is publication year 2026 or later. Metadata enrichment runs automatically after scraping and before final classification. Collect and store available bibliographic metadata before classification. Retain in-scope publications, including No classifications and missing DOIs. Previously collected history remains stored; earlier years and unknown dates are skipped in collection, classification, and visible results.

The founder also requested classification on demand and automatically when scraping finishes. On-demand runs classify currently stored metadata and fill the nine-column Publications tab plus Classification evidence, even before collection/enrichment finish. These results are explicitly labeled Snapshot. The current Run classification only command pauses the pipeline, uses stored metadata and preserves collection progress. Automatic final classification follows completed collection attempts and in-scope enrichment, replacing the snapshot with current decisions. Separate enrichment stops before classification. Incomplete enrichment markers are preserved until processed. Final results may still have incomplete source coverage.

An earlier founder request introduced **Start enrichment and classification**. Before the separate-stage decision, this job was required to operate only on existing saved publications, independently of unfinished collection. It enriches unfinished saved 2026 and later records in bounded background batches, then refreshes classification and results. It does not acquire new publications or change source checkpoints. Results are Snapshot while collection remains unfinished, and Final when collection and enrichment finish. Exact provider metadata and saved completion markers remain authoritative. The current stage-controls requirement supersedes this combined menu shortcut. Enrichment remains part of the full automatic flow; Flow & Commands must describe the four current commands.

The founder also requested **Stop all tasks** in the menu. It cancels ASRI continuations and requests cooperative cancellation of active processing. Workers retain publications, enrichment markers, source checkpoints and delivery history. An in-flight request or email cannot be recalled; its current work and receipt are saved before stopping. Work remains stopped until an explicit stage or whole-pipeline start.

## Free-Resource Policy

On September 27, 2026, the founder required the entire Asri project to use free resources only. This is a continuing product constraint for every Asri component: collection, enrichment, classification, the workbook menu, execution monitoring, APIs, runtime/hosting, storage, logging, development tooling, and future work.

- Use resources that incur no charge for the configured project usage. Free tiers are acceptable only within verified no-charge limits and without automatic paid overages.
- Do not activate billing, add payment details, purchase subscriptions or credits, use paid AI models/providers, or adopt trials that convert to paid service.
- Before adding or enabling a resource, verify and document its current no-charge access, quotas, and behavior at the limit. An API key, institutional access, or a provider's name alone is not proof of free access. Do not obtain a paid entitlement for Asri.
- When a free quota or access limit is reached, stop, defer within that quota, or use a verified free fallback. Preserve collected data and make blocked/partial coverage visible. Never upgrade automatically or conceal the limitation.
- Keep the existing local title/abstract classifier unless a replacement satisfies this same zero-cost constraint. Quality improvements do not authorize paid inference.
- Configure execution monitoring only without billing or paid services. If inline status cannot work for free, retain the execution-dashboard links and unavailable-status message.

Acceptance requires every enabled integration to comply with this policy. Prior authorization to enable Apps Script APIs or configure a Cloud project does not authorize billing or spending. If a capability requires payment, report the limitation and keep the free path; only a later explicit founder decision can change this constraint.

## Deliverable

The separate Asri Publications workbook contains a Publications tab with exactly these columns:

| Column | Contract |
|---|---|
| ASRI member name | All catalog members associated with the publication, separated by semicolons |
| Article title | Provider title stored literally |
| Link | DOI resolver when available; otherwise provider publication link |
| Date of publication | Actual provider precision: YYYY, YYYY-MM, or YYYY-MM-DD; missing remains blank |
| Full author list | All available author names, without silent truncation; missing/truncated provider data is recorded in PublicationData |
| Journal/Conference/Venue | Publication metadata; never classification evidence on its own |
| DOI | Lowercase DOI without resolver/doi prefix; each nonblank DOI occurs once |
| Publication Type | Provider bibliographic type; Unknown when unavailable |
| Is space related | Yes or No, assigned from available title/abstract metadata after collection |

Repeated normalized DOI discoveries merge members and provenance. Exact matching titles after case/Unicode/whitespace cleanup retain the DOI-bearing record. With multiple DOIs, prefer the journal version over a university database, repository or conference version; equal-ranked versions use a stable key tie-break. Without any DOI, distinct provider identities remain separate. Retain absorbed identities and provenance to prevent reimport and repeat newsletter delivery. Never guess a DOI from a fuzzy title search. The founder authorized implementation and deployment, temporarily held current-data migration, then released that hold with **Cleanup**. Migration is complete: 8,294 stored records, 268 current results, and zero further merges in the deployed check. Collection remains held.

## Space-Relevance Policy

Yes requires an explicit connection in the publication itself to:

- Space science: astronomy, astrophysics, cosmology, planetary or solar-system science, stars, galaxies, black holes, supernovae, exoplanets, and related observation or theory.
- Space systems: satellites, spacecraft, launch vehicles, orbital dynamics, rendezvous, attitude/orbit control, re-entry, mission design, debris, GNSS, and observation from space.
- Space/planetary environments: microgravity, weightlessness, space radiation, lunar/Martian environments, or another clearly space-specific environment.
- A general method whose main application, validation, or worked example explicitly uses a space system/environment.

Generic aerospace, plasma, radiation, atmospheric, combustion, scramjet, supersonic, propulsion, optics, materials, control, or AI terms are insufficient. Venue is insufficient. OpenAlex topics/concepts/keywords cannot establish Yes without title/abstract evidence. Ambiguous cases default to No.

The founder's manual-review column is an explicit exception: whole-line `Yes space` or `No space` overrides automatic classification and records manual evidence. Other notes do not establish relevance. Review text must follow publication identity across result reordering and supported merges; contradictions and unmatched annotations stop replacement. Reviewed terminology extends astronomy/orbital recognition while generic powered-descent or soft-landing guidance remains ambiguous without explicit space evidence or manual review. Current duplicate cleanup is complete and retains all founder review text. See [MANUAL_REVIEW_CHANGES.md](MANUAL_REVIEW_CHANGES.md) for applied corrections, deployed code and migration evidence.

The current implementation uses conservative, auditable title/abstract rules and records the evidence and rule version separately. It is not a semantic AI assessment; unusual terminology can produce false negatives. Missing abstracts default to No unless the title explicitly establishes the space subject. This limitation must remain visible until classification is independently evaluated on a representative labeled publication set.

## Acceptance and Limits

Preserve the original workbook, catalog values, stable member/source IDs, and source flags. Keep collected data and operational tabs only in the separate output workbook. Collection resumes through provider pagination without an item cap. Failures, retries, blocked access, and unverified website coverage remain visible per source. A published dataset with blocked sources is a partial collection, not verified exhaustive coverage.

The founder approved enabling Asri's Apps Script API for CLI upload. A recurring daily refresh, new paid providers, and sharing changes are not part of this implementation.

## Verification Status

The stage-control release is implemented and deployed when all four commands select one durable task, preserve saved data, pause older processing cooperatively, retry busy/transient work and enforce each stage boundary. Separate enrichment accepts unfinished collection and never classifies. Separate classification publishes a stored-data Snapshot. Full pipeline orders collection, enrichment and strict final classification for dated 2026+ records. Selected task/status must identify the request separately from Phase and Pipeline phase. The guide and pinned menu must match the runtime. [STATUS.md](STATUS.md) owns the acceptance matrix, deployment evidence, 168-test result and dated live startup observation. Real stage completion and switching remain open verification items.

Newsletter implementation must report only newly relevant unsent records from snapshots and final classification, retain sent identity history, disclose coverage/processing state, and obey free quotas. OAuth authorization, inbox receipt, triggered retry behavior and email-client rendering need live evidence before delivery acceptance. Classification accuracy requires independent labeled evaluation. These remaining checks do not change the implemented scope.

## Findings Newsletter

The founder requested an ARIA-designed newsletter to `asri-recipient-1@example.invalid` after processing completes, and confirmed that manual classification snapshots must send too. The latest correction requires **only articles classified as space related**: unsent 2026+ publications with **Is space related = Yes** and canonical **Publication Type = article**, regardless of associated member flags. Shared provider-type normalization establishes article eligibility; preprint, unknown and other non-article types do not qualify. Retry delivery enforces the same type gate. This supersedes the earlier all-types newsletter selection.

Sort groups by member and list shared publications once. Assign the alphabetically first active associated member when present (worker OR post-relevant flag 1), otherwise the alphabetically first associated member. Ignore academic prefixes for sorting; preserve display names. Use sans-serif type, clear article divisions and continuous numbering within each issue. Show the linked **"Article Title"**, all known shortened authors, Journal / Conference and date on separate lines. Never insert or display `et al.`. Missing or truncated metadata must be labeled explicitly and must not exclude a new item. Preserve raw author/member cells. Newsletter only; no Word companion.

The first update includes the relevant unsent backlog; no new items means no email. Snapshot emails identify provisional processing, and final emails disclose incomplete coverage. Preserve sent history so final classification does not resend snapshot items. Use free MailApp with quota checks; see [NEWSLETTER.md](NEWSLETTER.md) for delivery, format and activation gaps.
