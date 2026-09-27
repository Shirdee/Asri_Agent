---
created: 2026-09-27
updated: 2026-09-27
---

# Asri Publication Sources

Records the original catalog, verified native source mapping, and publication adapter access findings.

## Account and Source

The founder requires the whole deployed project to use Google Apps Script and Drive under **Asri**, `asri-recipient-1@example.invalid`. The Google Drive plugin exposes a separate connection named Asri, and reads through that connection succeeded.

Working workbook: Asri Agent Sources, native Google Sheets file ID `REPLACE_WITH_ASRI_SOURCE_ID`, inside Asri Drive's ASRI publication scraper folder.

Original source: ASRI members publication sources.xlsx.

Original file ID: `REPLACE_WITH_GOOGLE_RESOURCE_11_ID`. MIME type: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. Google Sheets' **Save as Google Sheets** action created a separate native copy. The original content remains unchanged: 15,499 bytes, modified at `2026-09-27T09:36:03.000Z` before and after preparation.

Inspection and preparation date: September 27, 2026. Native metadata and cell readback establish the original catalog at `ASRI members!A1:J52`; the leading unnamed column from the earlier text export was an export index, not a workbook column.

## Native Mapping

| Tab | Sheet ID | Populated range | Role |
|---|---:|---|---|
| Members | 270901 | A1:G52 | 51 people with assigned IDs, trimmed names/departments, original flags, and row provenance |
| Sources | 270902 | A1:I253 | 252 profile URLs, one URL per row, mapped by host |
| ASRI members | 621000609 | A1:J52 | imported catalog, with values and original layout preserved |

`Members` headers: Member ID, Name, Department, Is ASRI worker, Is Post-relevant, Original Row, Mapping Note.

`Sources` begins with the existing runtime contract: Enabled, Source ID, Name, Type, URL. Additional columns are Member ID, Platform, Original Row, Mapping Note. The legacy scaffold reads five columns; the publication pipeline reads Member ID and Platform as well, without changing any source cells.

All `Enabled` cells are FALSE with native checkbox validation. Every Type is HTML because these are profile-page URLs; even OpenAlex entries are website links, not configured API URLs. These preparation flags remain unchanged. The founder now requests every link; the publication pipeline reads all rows regardless of the legacy Enabled flag.

Member IDs `asri-member-001` through `asri-member-051` were assigned once. Source IDs combine the stored member ID, platform slug, and per-platform sequence. Keep IDs when names or URLs change; do not regenerate them from future row positions or sorting. Four multi-URL entries remain associated with their member IDs and contribute separate source rows.

## Observed Columns and Coverage

The catalog includes `name`, `department`, `google scholar page`, `ResearchGate page`, `openalex`, `technion Cris`, `Semantic Scholar`, `scopus`, `Is ASRI worker`, and `Is Post-relevant`.

Coverage is counted by the actual URL host across source cells, rather than by column position, because some rows are shifted.

| Platform | People with a URL | URLs |
|---|---:|---:|
| Google Scholar | 38 | 38 |
| ResearchGate | 36 | 37 |
| OpenAlex | 50 | 52 |
| Technion CRIS | 26 | 26 |
| Semantic Scholar | 50 | 51 |
| Scopus | 48 | 48 |

Five entries have `Is ASRI worker = 1`; 14 have `Is Post-relevant = 1`. These counts describe the workbook. The founder requests all members and links; these flags do not filter the publication import.

## Mapping Findings

- The final five entries place publication links one column to the left of the matching source headers. The normalized Sources view maps them by host and records the original column in Mapping Note. The raw tab is unchanged.
- Four entries contain multiple URLs separated by semicolons or newlines. All 252 URLs were preserved as individual source rows.
- Names and departments were trimmed in Members. A URL in the department cell was treated as source evidence, leaving the normalized department blank rather than inventing a department.
- Some platform links are missing. A blank cell is missing coverage, not proof that a person has no publications.
- OpenAlex links are website URLs with author filters. The publication adapter extracts author IDs and uses paginated OpenAlex works APIs, removing article-only filters.
- The new publication modules implement academic fields, DOI deduplication, provider paging, and stable member association. The generic scaffold remains available separately.

## Runtime Access and Output

The founder clarified that scraped data must stay in a separate Asri Publications workbook. Source/raw tabs and IDs remain unchanged. No date/type or member flag filters apply.

Local API probes succeeded for OpenAlex and Semantic Scholar. Google Scholar returned a CAPTCHA page, CRIS and ResearchGate returned HTTP 403, and Scopus encountered redirects. First Apps Script readback shows collected Semantic Scholar publications, website HTTP 403, and OpenAlex HTTP 429. Access varies by execution environment; a successful local probe is not Apps Script coverage proof.

The original output ScanStatus contains all 252 profile source IDs and tracks pages, attempts, blocked/partial coverage, and errors. Optional API keys stay in script properties. No challenge or login/paywall bypass is implemented. A complete API bibliography for a linked author does not prove all publications across inaccessible platforms were found.

The earlier source mapping readback verified every mapped value, 252 unique source IDs and disabled checkboxes, and unchanged raw values. Google-rendered Members/Sources views were inspected at 100% zoom. Workbook time zone is Asia/Jerusalem and sharing remains private to Asri.

At the founder’s later request, the original XLSX was moved into ASRI publication scraper. Only its parent metadata changed; the existing file ID/content was preserved.

## Crossref for Every Member

The founder requested Crossref as a source for all members. The runtime now generates 51 additional searches from the Members tab, one per stable member ID, for 303 scan sources. These searches appear in the output ScanStatus; the original 252-row Sources catalog and raw workbook remain unchanged. Crossref is also retained for exact DOI enrichment.

The public REST API is free and needs no registration or paid token. Requests include Asri's contact email for the polite pool; throttling uses the existing bounded retry handling. See [Crossref access documentation](https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication/) and [official query/pagination documentation](https://github.com/CrossRef/rest-api-doc).

Author search is candidate discovery, not an author identity endpoint. A work is accepted only when a full catalog name or explicit catalog alias matches an author with Technion affiliation. Optional middle initials, case, accents and punctuation are normalized; initials alone do not match full given names. These conservative checks exclude missing affiliations and unlisted name variants, so Crossref coverage remains Partial even after all candidate pages finish.
