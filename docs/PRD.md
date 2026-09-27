---
created: 2026-09-27
updated: 2026-09-27
---

# Asri Publication Requirements

Defines the founder's publication collection, DOI deduplication, output, and space-relevance requirements.

## Confirmed Scope

Asri Agent is a non-job scraper derived from JobHunter's Apps Script foundation. All runtime and storage belong to Asri's Google account. The founder supplied extraction requirements on September 27, 2026, and clarified that scraped data belongs in a **new workbook**, never the sources workbook.

Collect all mapped profile links for all 51 catalog members. No worker/relevance flag or publication-type restriction is applied. The active date scope is publication year 2026 or later. Metadata enrichment runs automatically after scraping and before final classification. Collect and store available bibliographic metadata before classification. Retain in-scope publications, including No classifications and missing DOIs. Previously collected history remains stored; earlier years and unknown dates are skipped in collection, classification, and visible results.

The founder also requested classification on demand and automatically when scraping finishes. On-demand runs classify currently stored metadata and fill the nine-column Publications tab plus Classification evidence, even before collection/enrichment finish. These results are explicitly labeled Snapshot and do not interrupt collection. Automatic final classification follows completed collection attempts and in-scope enrichment, replacing the snapshot with current decisions. An explicitly started manual job finishes its own enrichment before final classification. Incomplete enrichment markers are preserved until processed. Final results may still have incomplete source coverage.

The founder subsequently requested one manual command: **Start enrichment and classification**. After collection attempts finish, it enriches unfinished saved 2026 and later records in bounded background batches, then classifies and refreshes the results automatically. This job uses existing exact-DOI Crossref metadata and saved completion markers. The subsequent founder correction also makes enrichment part of the normal automatic flow. Flow & Commands must describe the command and its sequence.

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

Repeated DOI discoveries merge associated ASRI members and provenance. A DOI is not guessed from a fuzzy title search. DOI-less publications retain provider identity, and a later DOI can promote the same provider record without losing member associations.

## Space-Relevance Policy

Yes requires an explicit connection in the publication itself to:

- Space science: astronomy, astrophysics, cosmology, planetary or solar-system science, stars, galaxies, black holes, supernovae, exoplanets, and related observation or theory.
- Space systems: satellites, spacecraft, launch vehicles, orbital dynamics, rendezvous, attitude/orbit control, re-entry, mission design, debris, GNSS, and observation from space.
- Space/planetary environments: microgravity, weightlessness, space radiation, lunar/Martian environments, or another clearly space-specific environment.
- A general method whose main application, validation, or worked example explicitly uses a space system/environment.

Generic aerospace, plasma, radiation, atmospheric, combustion, scramjet, supersonic, propulsion, optics, materials, control, or AI terms are insufficient. Venue is insufficient. OpenAlex topics/concepts/keywords cannot establish Yes without title/abstract evidence. Ambiguous cases default to No.

The current implementation uses conservative, auditable title/abstract rules and records the evidence and rule version separately. It is not a semantic AI assessment; unusual terminology can produce false negatives. Missing abstracts default to No unless the title explicitly establishes the space subject. This limitation must remain visible until classification is independently evaluated on a representative labeled publication set.

## Acceptance and Limits

Preserve the original workbook, catalog values, stable member/source IDs, and source flags. Keep collected data and operational tabs only in the separate output workbook. Collection resumes through provider pagination without an item cap. Failures, retries, blocked access, and unverified website coverage remain visible per source. A published dataset with blocked sources is a partial collection, not verified exhaustive coverage.

The founder approved enabling Asri's Apps Script API for CLI upload. A recurring daily refresh, new paid providers, and sharing changes are not part of this implementation.

## Verification Status

The manual command is accepted as implemented when it validates saved records and finished collection attempts, queues one bounded job, enriches only unfinished active-year records, preserves history/markers, resumes retries, and automatically refreshes both result tabs. The default flow must enrich after scraping and before final classification for all explicitly dated 2026 or later records. Flow & Commands must show the same sequence and command label. Deployment, local regressions, and native menu/guide checks are recorded in [STATUS.md](STATUS.md). Live completion of that new job remains unverified.

Newsletter implementation must report only newly relevant unsent records from snapshots and final classification, retain sent identity history, disclose coverage/processing state, and obey free quotas. OAuth authorization, inbox receipt, triggered retry behavior and email-client rendering need live evidence before delivery acceptance. Classification accuracy requires independent labeled evaluation. These remaining checks do not change the implemented scope.

## Findings Newsletter

The founder requested an ARIA-designed newsletter to `asri-recipient-1@example.invalid` after processing completes, and confirmed that manual classification snapshots must send too. The latest correction requires **all new items in the newsletter**: every unsent 2026+ publication with **Is space related = Yes**, regardless of publication type or associated member flags. This supersedes the earlier article-only and active-member-only newsletter selection.

Sort groups by member and list shared publications once. Assign the alphabetically first active associated member when present (worker OR post-relevant flag 1), otherwise the alphabetically first associated member. Ignore academic prefixes for sorting; preserve display names. Format each citation as **"Article Title", all known shortened authors, Journal / Conference**, with a linked title and date beneath. Never insert or display `et al.`. Missing or truncated metadata must be labeled explicitly and must not exclude a new item. Preserve raw author/member cells. Newsletter only; no Word companion.

The first update includes the relevant unsent backlog; no new items means no email. Snapshot emails identify provisional processing, and final emails disclose incomplete coverage. Preserve sent history so final classification does not resend snapshot items. Use free MailApp with quota checks; see [NEWSLETTER.md](NEWSLETTER.md) for delivery, format and activation gaps.
