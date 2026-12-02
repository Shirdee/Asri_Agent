---
created: 2026-09-27
updated: 2026-11-21
---

# Asri Agent Rules

Defines project boundaries and the reading routes needed to work safely on Asri Agent.

Read the [workspace instructions](../../AGENTS.md) first. Then read [INDEX.md](INDEX.md) and [docs/AGENT_CONTEXT.md](docs/AGENT_CONTEXT.md). Read other documentation only for the relevant task.

## Free Resources Only

The founder requires every Asri component and workflow to use free resources only. This covers the standalone scraper, bound menu, classification, APIs, hosting, storage, logging, local tooling, and future additions. Follow the [free-resource policy](docs/PRD.md#free-resource-policy) for all resource choices.

Do not activate billing, add payment details, purchase subscriptions or credits, enable paid models/providers, or use trials that later charge. Use a free tier or API key only after verifying that the configured access and quota behavior cannot create charges. At a free limit, stop, defer, or use a verified free fallback; never upgrade automatically. Record unavailable coverage and explain any feature that cannot be delivered for free. Existing API/Cloud setup authorization does not authorize spending.

## Local Context

- This is a publication scraper derived from JobHunter's Apps Script and Google Sheets foundation.
- Runtime and Drive ownership belong to Asri, `asri-recipient-1@example.invalid`, as explicitly directed by the founder. Use the Asri connector account for project Google operations.
- The native source workbook and mapping are verified; see [docs/SOURCES.md](docs/SOURCES.md). Preserve its raw `ASRI members` tab and assigned member/source IDs. The founder confirmed all-member/all-link collection, DOI merging, nine result columns, and conservative explicit-space classification; see PRD.
- Google Apps Script V8 is the scaffold runtime. Local verification uses Node's built-in test runner.
- Publication output lives in a separate workbook. Its PublicationData, ScanStatus, Classification, RunStatus, and nine-column Publications schemas are contracts; preserve their order. Sources is read-only.
- Keep source IDs stable. Publication updates must preserve member associations, provenance, and normalized DOI uniqueness.
- Do not bring JobHunter's data, personal profile, source catalog, job filters, email workflows, credentials, or deployment IDs into this project.
- Store extracted text literally in Sheets. Source flags remain disabled and unchanged; the publication pipeline intentionally reads all 252 rows under the founder's full-import request.
- Keep all deployment bindings and credentials out of source control.

## Truth and Checks

- Scope: [docs/PRD.md](docs/PRD.md).
- Contracts: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Decisions: [docs/DECISIONS.md](docs/DECISIONS.md).
- Evidence and next action: [docs/STATUS.md](docs/STATUS.md).
- Validate: `npm run validate`. No dependency installation is required.

Update relevant truth and navigation when behavior or structure changes. Keep unrelated founder work intact.
