---
created: 2026-09-27
updated: 2026-10-04
---

# Asri Agent Index

Routes readers to Asri Agent's rules, source, and current project truth.

```text
Asri_Agent/
├── src/                             # Apps Script foundation and publication pipeline
│   ├── 00_Constants.gs              # tab schemas and execution limits
│   ├── 01_Utils.gs                  # identity, validation, and literal-safe text
│   ├── 02_Config.gs                 # source intake, initialization, optional triggers
│   ├── 03_Adapters.gs               # JSON/RSS acquisition and pending HTML adapter
│   ├── 07_Storage.gs                # record upsert and run logs
│   ├── 09_Orchestrator.gs           # legacy generic scan
│   ├── 10_PublicationModel.gs       # DOI identity, members and metadata
│   ├── 11_PublicationAdapters.gs    # academic APIs and public metadata
│   ├── 12_SpaceClassification.gs    # title/abstract rules and evidence
│   ├── 13_PublicationRuntime.gs     # separate-workbook collection and continuations
│   ├── 14_RunLogging.gs             # append-only run history and source diagnostics
│   ├── 15_CrossrefDiscovery.gs      # member searches, identity checks and scan reconciliation
│   ├── 16_RunActivity.gs            # live phase, current row, update time and idle cleanup
│   ├── 17_PublicationNewsletter.gs  # findings email, durable delivery history and quota retries
│   ├── 18_CollectionRecovery.gs     # free Scholar access, identity extension and durable cooldowns
│   ├── 19_AuthorsOverflow.gs        # approved complete author chunks and explicit previews
│   ├── 20_TaskControl.gs            # shared cancellation and explicit task resumption
│   ├── 21_StageControl.gs           # durable selection, separate stages and pipeline pause
│   ├── 22_ExactAbstractRecovery.gs   # saved DOI abstracts and exact repository recovery
│   ├── 23_PublicationDeduplication.gs # exact-title DOI/journal preference and read-only preview
│   └── 24_InstitutionalSources.gs   # Technion CRIS OAI-PMH and ORCID public-works adapters
├── config/                          # public, evidenced member identity extensions
├── tests/                           # local tests with mocked Google services
├── menu/                            # workbook-bound manual tasks and execution status
│   ├── Menu.gs                      # command menu and continuation forwarding
│   ├── Running.gs                   # on-demand execution viewer
│   ├── appsscript.template.json     # library binding and menu permissions template
│   └── prepare.mjs                  # generates upload files with verified runtime version
├── docs/                            # scope, contracts, setup, and verified evidence
│   ├── INDEX.md                     # documentation router
│   ├── AGENT_CONTEXT.md             # future-agent handoff
│   ├── ARCHITECTURE.md              # scraper flow and Sheet contracts
│   ├── PRD.md                       # founder request and acceptance
│   ├── DECISIONS.md                 # confirmed and pending decisions
│   ├── SOURCES.md                   # Asri Drive catalog and mapping findings
│   ├── SETUP.md                     # CLI, live resources and resumption
│   ├── MANUAL_TASKS.md              # workbook menu and running-script checks
│   ├── COLLECTION_RECOVERY.md       # free provider recovery, preservation and open gates
│   ├── TESTING.md                   # local commands and live verification gaps
│   ├── LOGGING.md                   # Drive log files and debugging procedure
│   ├── NEWSLETTER.md                # findings email design, delivery contract and activation
│   └── STATUS.md                    # current evidence and next action
├── appsscript.json                  # V8 runtime and scraper permissions
├── package.json                     # dependency-free local test commands
├── .claspignore                     # script deployment allowlist
├── .gitignore                       # credentials and generated exclusions
├── AGENTS.md                        # local rules
├── README.md                        # overview and quick start
└── INDEX.md                         # this map
```

## Read by Need

Read [project rules](AGENTS.md) first, then choose the relevant route.

| Need | Start |
|---|---|
| overview | [README.md](README.md) |
| resume work | [docs/AGENT_CONTEXT.md](docs/AGENT_CONTEXT.md) |
| product scope | [docs/PRD.md](docs/PRD.md) |
| Asri account and publication catalog | [docs/SOURCES.md](docs/SOURCES.md) |
| implementation contracts | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| verified state and next action | [docs/STATUS.md](docs/STATUS.md) |
| Crossref member discovery | [src/15_CrossrefDiscovery.gs](src/15_CrossrefDiscovery.gs) |
| collection recovery and free provider evidence | [docs/COLLECTION_RECOVERY.md](docs/COLLECTION_RECOVERY.md) |
| saved-record abstract and repository recovery | [src/22_ExactAbstractRecovery.gs](src/22_ExactAbstractRecovery.gs) |
| publication adapters | [src/11_PublicationAdapters.gs](src/11_PublicationAdapters.gs) |
| Technion CRIS and ORCID collection | [src/24_InstitutionalSources.gs](src/24_InstitutionalSources.gs) |
| DOI and exact-title duplicate rules | [src/23_PublicationDeduplication.gs](src/23_PublicationDeduplication.gs) |
| live phase and working row | [src/16_RunActivity.gs](src/16_RunActivity.gs) |
| stop and resume ASRI tasks | [src/20_TaskControl.gs](src/20_TaskControl.gs) |
| publication pipeline | [src/13_PublicationRuntime.gs](src/13_PublicationRuntime.gs) |
| manual task menu and running-script viewer | [docs/MANUAL_TASKS.md](docs/MANUAL_TASKS.md) |
| whole pipeline and separate stages | [docs/MANUAL_TASKS.md](docs/MANUAL_TASKS.md) |
| selected-task controller | [src/21_StageControl.gs](src/21_StageControl.gs) |
| run history and debugging | [docs/LOGGING.md](docs/LOGGING.md) |
| findings newsletter and delivery setup | [docs/NEWSLETTER.md](docs/NEWSLETTER.md) |
| publication regressions | [tests/publications.test.js](tests/publications.test.js) |
| menu regressions | [tests/menu.test.js](tests/menu.test.js) |
| other documentation | [docs/INDEX.md](docs/INDEX.md) |

[Parent project collection](../INDEX.md).

Root holds entrypoints, rules, runtime configuration and conventional release history when present. Other documentation belongs under `docs/`; superseded evidence belongs under `docs/archive/` if an archive becomes necessary. STATUS currently retains explicitly labeled rollout history; no archive directory exists yet.

## Generated Dependencies

No generated dependencies are required. Run local checks directly with `npm run validate`. If tooling later creates `node_modules/`, treat it as generated output, not project source.
