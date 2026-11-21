# EcoCircuit

**Closing the Loop. Building a Sustainable Future.**

EcoCircuit is an electronic-waste lifecycle management application developed as a university Software Engineering project. It connects device submissions, collection assignments and measured processing outcomes for consumers, operators, recyclers and administrators.

The source uses React and TypeScript through Vinext, with Cloudflare Workers, D1/SQLite and R2-compatible private image storage. A separate local gateway runs the compiled application on loopback with local persistence.

## Features

- Device submissions with pickup/drop-off preferences, private photographs, history and eligible cancellation.
- Role-based dashboards, organization review, collection assignments and processing records with mass-balance validation.
- Category and learning-guide management, notifications, audit history and aggregate CSV export.
- Collection discovery, an illustrative electronics ecosystem and documented impact methodology.
- Printable batch and device QR labels, an auditable lifecycle timeline, private evidence and opt-in public tracking. Open a submission to manage its labels, or use **Track a device** to look up a code.

Declared device weights are estimates; processing weights come from operator records. The lifecycle is `submitted → assigned → collected → processing → completed`, with eligible cancellation or reassignment. Simulated demonstration data is explicitly separated from live records.

## Hosted application

The public application is live. The configured owner signs in with a password. Other participants can join as members and apply for facility review. [Open EcoCircuit](https://ecocircuit-amber.vercel.app/) · [Join the network](https://ecocircuit-amber.vercel.app/join-network)

[Open the private Sites edition](https://ecocircuit-blacksheep-io.srabonisheikh578.chatgpt.site). The private deployment requires ChatGPT sign-in and approved access. See the [hosting notes](docs/HOSTING.md) for production storage, verification and future publication.

The Vercel edition uses password sign-in for one configured owner. Other people can create a member account through **Join the network** and submit their facility for review. Its Worker supports private D1 image storage or a private R2 bucket. [Vercel deployment guide](docs/VERCEL.md) · [Traceability and owner access](docs/ECOCIRCUIT_2_HANDOVER.md)

## Run locally

Install Node.js 24 or later and npm. The existing local verification notes used Node.js **24.22.3 x64** on Windows. Initial dependency installation needs package-registry access.

From the repository root in PowerShell:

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

Open the loopback address printed by the server, normally `http://127.0.0.1:5173`. Configure the initial administrator allowlist in `.dev.vars` before the first application sign-in. The example uses the starter's local Seedy identity; it is not a production identity configuration. Preserve any existing `.dev.vars` and database.

The historical documentation records a development-browser virtual-module issue. To use the compiled application through the existing local gateway instead, stop the development server, return to the repository root and run:

```powershell
node .\tools\portable\cli.mjs start --root . --app-root .\platform --port 4317
```

Use the printed `READY` address. Stop from a second terminal at the repository root:

```powershell
node .\tools\portable\cli.mjs stop --root .
```

This gateway creates a separate `data/` tree. On first start, set an owner email and password in the console, then sign in at the loopback address. Each portable installation stores its own owner configuration. [Portable instructions](docs/README-PORTABLE-DRAFT.txt) · [Security notes](docs/SECURITY.md)

## Project layout

| Path | Contents |
| --- | --- |
| `platform/` | Application, database schema/migrations, package lock and application tests |
| `tools/portable/` | Local runtime, dataset selection, backup and additive restore |
| `tools/release/` | Release packaging tools |
| `tests/` | Portable path/session and native runtime tests |
| `docs/` | Requirements, architecture, operation and dated engineering evidence |

Dependencies, generated builds, local databases, uploaded images, environment files, session keys and release archives do not belong in the source repository. Back up local data before moving or restoring it; backups may contain personal information and session material.

## Development checks

From `platform/`:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```

From the repository root after installing dependencies and building:

```powershell
node --test tests/portable-path-session.test.mjs
node --test --test-concurrency=1 tests/portable-runtime.test.mjs
```

Do not rebuild `platform/dist` while native runtime verification is using it. Generate new SQL migrations only after intentional schema changes, inspect them, then apply them; do not reset the database as a troubleshooting shortcut.

## Documentation and status

- [Project proposal](docs/PROJECT_PROPOSAL.md), [requirements](docs/SRS.md) and [architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database design](docs/DATABASE_DESIGN.md), [API](docs/API_DOCUMENTATION.md) and [impact methodology](docs/IMPACT_METHODOLOGY.md)
- [Dated test results](docs/TEST_RESULTS.md), [release plan](docs/PORTABLE_RELEASE_PLAN.md) and [known issues](docs/KNOWN_ISSUES.md)
- [Historical local-release README](README.local.md)

Verification counts, screenshots, release paths and acceptance statements in the imported documents describe their dated local checkpoints. They do not establish a new test run, a downloadable GitHub release, a hosted deployment or production readiness. Packaging is a separate gate; consult the release plan before creating a distributable.
