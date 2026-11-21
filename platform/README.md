# EcoCircuit application

This directory contains the runnable EcoCircuit platform. The [project README](../README.md), [executed verification](../docs/TEST_RESULTS.md), and [known issues](../docs/KNOWN_ISSUES.md) describe the current product and its release limits.

## Local setup

Use Node.js 24 or newer. Run from this directory:

```powershell
npm ci
npm run build
npm run db:migrate
Copy-Item -LiteralPath .dev.vars.example -Destination .dev.vars
npm run dev
```

Inspect an existing `.dev.vars` before replacing it. Open the loopback URL printed by the server. The supplied example grants the starter's local Seedy identity administrator access. This is a loopback development identity, separate from hosted ChatGPT sign-in.

## Verification

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```

Tests use actual SQLite and an in-memory R2-compatible adapter. `npm start` previews the built Worker locally and does not simulate sign-in. It never publishes the application. The database helper uses local migration tracking and shares `.wrangler/state` with both preview modes.

## Source structure

- `app/` and `components/`: public pages, role-specific workspace, forms, analytics, and administration.
- `lib/api.ts`: validated resource APIs, role/object authorization, lifecycle guards, notifications, and audit records.
- `db/schema.ts` and `drizzle/`: normalized operational schema and append-only generated migrations.
- `content/articles.ts`: sourced baseline editorial content; published database entries and overrides are merged server-side.
- `worker/`: production Worker entry and baseline HTTP security headers.
- `.openai/hosting.json`: logical D1/R2 bindings; no Site is registered yet.
- `scripts/`: retained Sites runtime integration and the local migration helper.

Set `ECOCIRCUIT_ADMIN_EMAIL` in the server environment to designate the site owner. The API checks the gateway identity on every authenticated request, including for existing accounts. Other members start as consumers and can apply for a facility role. The People panel manages consumer, collector and recycler roles. Only the server configuration can designate the administrator. Keep the Worker behind a gateway that authenticates the caller and replaces incoming identity headers. [Deployment guide](../docs/DEPLOYMENT.md)

No source commit, push, or hosted publication is authorized by the master directive without explicit permission.
