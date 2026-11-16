# EcoCircuit

**Closing the Loop. Building a Sustainable Future.**

Current local release review: **13 November 2026, Asia/Dhaka**. EcoCircuit coordinates electronic-waste submissions, collection assignments, and measured processing outcomes for consumers, operators, recyclers, and administrators. Application source is in `platform/`; local runtime/release tools are in `tools/`; engineering evidence is in `docs/`.

The current app checks and rendered browser review supersede the November 6 browser-connection limitation. **Prepared release folders, the distributable ZIP, and relocated/extracted-copy acceptance remain pending at this documentation checkpoint.** Do not infer that an archive exists from its intended name or the commands below. The primary agent's final release report records the resulting paths, sizes, hashes, and acceptance outcome.

## Implemented product

- An editorial public website, interactive isometric electronics ecosystem, collection directory, sourced learning hub, and transparent impact methodology.
- Consumer/operator/admin roles, profile management, server-side authorization, and protected user-owned records.
- Three-step device submission, device/category selection, pickup/drop-off preferences, search/filter/history, eligible cancellation, and private JPEG/PNG/WebP attachments.
- Organization applications/review, assignment acceptance/rejection, collection, and immutable measured processing records with mass-balance validation.
- Actual-record dashboards, interactive time-range/measurement charts, in-app notifications, administrative permissions/audit history, and aggregate research CSV export.
- Durable category management and sourced article drafting, editing, publication, and unpublication.
- Accessible shared form labels/hints, guarded busy dialogs, focus handling, useful loading/empty/error states, and reduced-motion alternatives.

The lifecycle is `submitted → assigned → collected → processing → completed`, with eligible cancellation or rejection/reassignment. Declared device weights remain estimates; processing weights are operator records. No fictional partner or environmental conversion factor is supplied. The architectural scene is explicitly illustrative, not a real facility, live map, or operating statistic.

## Current verification

React, React DOM, and the compiled React Server Components dependency are pinned to **19.2.9**. The final app build, full TypeScript check, and full configured lint passed after the UI/refinement changes. The application suite passed **39/39**, and the final combined portable suite passed **16/16** (eight path/session plus eight native runtime/CLI cases), under the selected **Node.js 24.22.3 x64** runtime: **55 passing tests in total**, with zero failures/skips in the final portable run. Generic Node ESLint also passed on ten portable/runtime-test files without errors or warnings.

All nine views were checked for unintended DOM overflow at **360, 390, 430, 768, 1024, 1366, and 1920 px**. Rendered review covered public pages, dashboard, submission form/tables, administration, settings, and operations. Local sign-in, submission steps, profile save, guide search/reading, dialog Escape/focus return, mobile menu inertness/Escape/focus return, chart controls, and architectural scene controls were exercised.

Actual native testing used **Windows 10 IoT Enterprise LTSC 2021 x64, build 19044**. This is not Windows 11, every Windows 10 edition, a clean installation, or a second physical PC. A zero production-only dependency audit is not the whole security story: the compiled RSC package was in the development dependency graph and was patched explicitly. The broader post-patch audit reported zero critical/high findings, with 16 moderate and 3 low development-graph findings remaining. See [executed verification](docs/TEST_RESULTS.md) and [known limits](docs/KNOWN_ISSUES.md).

## Run the editable development application

Use the tested Node.js 24.22.3 x64 runtime and npm. Initial dependency installation requires access to the package registry. From this repository root in PowerShell:

```powershell
Set-Location platform
npm ci
npm run build
npm run db:migrate
if (-not (Test-Path -LiteralPath .dev.vars)) {
  Copy-Item -LiteralPath .dev.vars.example -Destination .dev.vars
}
npm run dev
```

Use the actual loopback URL printed by the server, normally [http://127.0.0.1:5173](http://127.0.0.1:5173), and leave its terminal open. Do not overwrite an existing `.dev.vars`. This development integration offers the starter's loopback-only **Seedy** identity; the example administrator allowlist must be configured before its first application sign-in. Existing user roles are not silently elevated by later environment changes.

A Vite virtual-module loading failure was observed in one in-app development-browser path. Current rendered acceptance used the built local portable gateway, rather than claiming that development transport issue repaired. To run the exact compiled app with offline local sign-in directly from this source checkout, use a second terminal at the repository root after building/installing:

```powershell
node .\tools\portable\cli.mjs start --root . --app-root .\platform --port 4317
```

Stop that gateway from another terminal with:

```powershell
node .\tools\portable\cli.mjs stop --root .
```

The gateway creates its own `data/` tree. It does not import the development `.wrangler` database or private environment files. Keep all local servers on loopback. The current development and portable previews are separate processes; use each process's actual printed address. At the 13 November checkpoint, the port-4317 preview was explicitly labelled **SIMULATED DEMO**, including its impact totals; those values are not real environmental activity.

Checked-in SQL migrations already exist. Run `npm run db:generate` only after an intentional schema change, inspect the generated SQL, then apply local migrations. Migration ledgers prevent replay. Never reset the database as a generic troubleshooting step.

## Start a generated portable edition

This section applies **after** an accepted `EcoCircuit-Portable/` has been generated and fully extracted. It does not claim that packaging/extraction has already passed. The intended edition bundles Node.js 24.22.3 x64, the compiled app, local storage/runtime dependencies, launchers, and license notices. It requires a modern browser, a writable extracted folder, and the Microsoft Visual C++ v14 x64 Redistributable documented in its portable README. Upstream workerd's Windows 11 support baseline does not establish a local Windows 11 test.

From the extracted portable directory in PowerShell:

```powershell
.\runtime\node\node.exe .\runtime\cli.mjs start --root .
```

The launcher opens the real healthy loopback address only after startup succeeds; use its `READY` output, normally [http://127.0.0.1:4317](http://127.0.0.1:4317). Keep the server console open. The equivalent generated launcher is `Start-EcoCircuit.bat`. Stop safely with `Stop-EcoCircuit.bat`, Ctrl+C in the server console, or:

```powershell
.\runtime\node\node.exe .\runtime\cli.mjs stop --root .
.\runtime\node\node.exe .\runtime\cli.mjs status --root .
```

Portable sign-in uses the explicit offline **Local administrator** account, `admin@ecocircuit.local`. This is a local demonstration/inspection boundary, not a public-service authentication model. Hosted provider authentication remains a separate integration. Portable core use does not require a ChatGPT/Cloudflare account, external API, host Node/npm, or a separately installed database server.

## Live data, simulated demo, backup, and restore

Fresh normal records use `data/live`; the explicit simulated demonstration uses `data/demo`. A dated restore can select a separate `data/restored-live-*` or `restored-demo-*` folder through `data/selection.json`. Preserve the complete data tree, including SQLite sidecars, objects, and session state. Startup does not automatically reseed or erase a dataset.

Stop before changing datasets. From the generated portable directory:

```powershell
.\runtime\node\node.exe .\runtime\cli.mjs init-demo --root .
.\runtime\node\node.exe .\runtime\cli.mjs mode demo --root .
.\runtime\node\node.exe .\runtime\cli.mjs start --root .
```

After stopping, use `mode live --root .` to return to live data. Initialization exercises the real API workflows in a separately labelled simulated dataset; synthetic metrics never become live totals. Repeated initialization does not reset existing data.

Back up the selected dataset after stopping, then restore additively when needed:

```powershell
.\runtime\node\node.exe .\runtime\cli.mjs backup --root .
.\runtime\node\node.exe .\runtime\cli.mjs restore --root . --backup "FULL-BACKUP-PATH" --as-new --switch
```

Backup prints its actual path. Restore validates the checksum manifest and refuses to overwrite a populated target. The recommended `--as-new --switch` keeps the original folder and selects a dated restored copy. Shared operation locks serialize startup, dataset selection, backup, restore, and demo initialization. Normal stopped-command interrupts defer exit until safe cleanup; an interrupted owner can be inspected with `recover-lock --root .`, which refuses a live/unverified owner and never signals arbitrary processes or deletes dataset records. Do not manually erase database folders or merge live SQLite files.

Backups may contain addresses, images, local session keys, and other entered information; keep them private. Core assets/workflows are local. Article source links, external map searches, email/phone links, and installing a missing prerequisite may still use the network or another application.

## Verification and packaging gate

Application checks, from `platform/`:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```

Portable checks, from the repository root using the selected Node runtime:

```powershell
node --test tests/portable-path-session.test.mjs
node --test --test-concurrency=1 tests/portable-runtime.test.mjs
```

Do not run native runtime verification against `platform/dist` while rebuilding that directory. Portable runtime tests use isolated fixture data; they do not establish extracted-ZIP or second-PC acceptance.

Packaging is a separate maintainer gate. `tools/release/package.mjs` requires successful tests/typecheck/lint/build/portable-runtime exit-code evidence and matching **final source/build fingerprints**, a checksum-verified official Node archive, and required dependency/native notices. A stale verification report, changed source, missing prerequisite input, existing output target, or private build configuration must stop packaging. Do not manufacture a passing verification JSON or treat authored launchers as delivered artifacts. See the [portable release plan](docs/PORTABLE_RELEASE_PLAN.md); the final report must separately record the created folders/ZIP, sizes/hash, archive scan, runtime closure audit, relocated extraction, and its actual launch/persistence/offline checks.

## Architecture, measurements, and documentation

React/TypeScript run through Vinext and the Cloudflare Workers model. D1/SQLite stores normalized records and private R2-compatible storage holds photographs. The portable gateway preserves the compiled app/API contracts while providing local persistence and a loopback-only identity boundary. It strips caller-supplied identity headers. Protected APIs retain role/object authorization and transactional lifecycle guards.

Category IDs remain stable while labels change or new use is disabled. Seven baseline sourced guides/eight baseline categories are reference metadata, not operational seed records. Custom categories, articles, drafts, and published overrides are durable. Publication is a visibility control, not a full editorial version/approval system. Directory approval is platform review, not licensing or independent environmental certification. Read the [impact methodology](docs/IMPACT_METHODOLOGY.md) before interpreting any totals.

| Area | Reference |
| --- | --- |
| Product and requirements | [Baseline audit](docs/PROJECT_AUDIT.md), [proposal](docs/PROJECT_PROPOSAL.md), [SRS](docs/SRS.md) |
| Engineering and interface | [Architecture](docs/SYSTEM_ARCHITECTURE.md), [database](docs/DATABASE_DESIGN.md), [API](docs/API_DOCUMENTATION.md), [design system](docs/DESIGN_SYSTEM.md) |
| Operation and evidence | [User guide](docs/USER_GUIDE.md), [test results](docs/TEST_RESULTS.md), [security](docs/SECURITY.md), [known issues](docs/KNOWN_ISSUES.md) |
| Research and release | [Methodology](docs/IMPACT_METHODOLOGY.md), [release plan](docs/PORTABLE_RELEASE_PLAN.md), [roadmap](docs/DEVELOPMENT_ROADMAP.md), [decisions](docs/DECISION_LOG.md) |

No commit, push, publication, or hosting deployment is part of this local release. No production readiness, SLA, independent compliance certification, real collection partnership, or scientific environmental benefit is inferred from the local checks.

