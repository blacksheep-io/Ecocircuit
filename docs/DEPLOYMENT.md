# Setup and deployment

## Prerequisites

Use Node.js 24 (required by the SQLite-backed test setup), npm, Git, and portable Sites tooling. The runtime engine accepts `>=22.13.0`; the application lives in `platform/`. No Python runtime is required.

## Local setup

From the repository root:

```powershell
Set-Location platform
npm ci
npm run build
npm run db:migrate
Copy-Item -LiteralPath .dev.vars.example -Destination .dev.vars
npm run dev
```

The build generates `dist/server/wrangler.json`. `db:migrate` invokes Wrangler's local migration ledger, applying pending files from `drizzle/` without replaying applied files. A second call reported no pending migrations during verification. The helper explicitly targets local storage and never uses `--remote`. `.wrangler/state` is ignored local storage; Wrangler adds version subdirectories.

The checked-in SQL is sufficient for initial setup: `0000_nice_captain_britain.sql` defines the core data model and `0001_condemned_maverick.sql` adds managed educational articles. Both have been applied locally; a subsequent migration run reported no pending files. Run `npm run db:generate` only after a schema change, inspect the new migration, rebuild if bindings changed, and apply pending migrations with `db:migrate`. Do not manually replay applied files. If `.dev.vars` already contains your configuration, inspect it rather than overwriting it with the example.

Open the printed loopback URL, normally `http://localhost:5173`. The portable starter simulates sign-in only on loopback through `/signin-with-chatgpt?return_to=/`; sign-out is `/signout-with-chatgpt?return_to=/`. Its designated development identity is not production authentication.

`npm start` previews the built Worker with local D1/R2 state. It does not deploy or simulate portable development sign-in. Hosted provider behavior cannot be established from that preview alone.

## Configuration

| Name | Location | Purpose |
| --- | --- | --- |
| `d1: "DB"` | `platform/.openai/hosting.json` | Required relational storage binding. |
| `r2: "BUCKET"` | Hosting manifest | Private submission-image storage. |
| `ECOCIRCUIT_ADMIN_EMAIL` | Server runtime variables | Email identifying the single site owner. |
| `project_id` | Manifest after registration | Exact opaque Sites ID; never invent one. |

Keep variable files, local data, and keys untracked. Example files contain names without credentials. Configure hosted runtime values through Sites tools, never browser code or the manifest. The application requires no mail, maps, payments, or OpenAI API key.

Set `ECOCIRCUIT_ADMIN_EMAIL` to the owner identity supplied by the trusted gateway. The API compares emails after trimming whitespace and converting to lowercase. A matching identity can become administrator even when its account already exists. Its gateway account ID stays associated with the role if another account presents the same email. An empty setting disables administrator access.

To transfer ownership, update the server configuration and gateway credentials for the new owner, then restart or redeploy the affected runtime. The previous owner loses administrator access on their next authenticated request. When the new owner signs in, the API reconciles stored administrator roles. The People panel can change consumer and operator roles. Use the example identity from `.dev.vars.example` only in loopback development.

Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`. TEST_RESULTS.md records actual results and scope. A local build does not prove live deployment.

## Sites publication

The directive prohibits commits and pushes without explicit authorization. Sites publication requires a matching source commit/push, so this delivery must not silently synchronize or publish. Prepare and verify locally first; request authorization for the concrete synchronization/publication step if desired.

After authorization:

1. Reuse manifest `project_id` or create the Site once and persist the returned ID. New Sites start private.
2. Preserve starter integration, `DB`/`BUCKET`, and current audience. Configure admin email through runtime variables.
3. Use the Sites source helper to push the exact tested state and build/package that state. Pass credentials through memory/stdin, never shell arguments.
4. Save the matching version and deploy through the appropriate private operation. Local and hosted databases are separate; Sites applies production migrations.
5. Follow a nonterminal deployment to completion and report the literal URL only after success.

Review backup/recovery, retention, rate-counter cleanup, access, and operator evidence before inviting real users. No public URL, SLA, live partner, or production readiness is claimed by this local guide.
