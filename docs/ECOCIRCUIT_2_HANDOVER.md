# EcoCircuit 2.0 development handover

20 November 2026 · Stabilization, traceability and owner access

Open a submission and look for **The recorded journey**. Each submission, including an existing bulk submission, has a batch identity and printable QR label. Add an individual device only when it needs its own label, private serial number, or checkpoint. The original submitted quantity remains the upper bound for separately identified devices.

## Using traceability

1. Open a request through **My submissions** or **All submissions**. The batch label, dated timeline, and available actions appear inside the detail dialog. Select the batch or an identified device under **Choose a QR label**, then use **Print batch label** or **Print device label**. Each label prints individually and omits private device names and serial numbers.
2. Follow the existing assignment workflow. Authorized staff can record transport, facility receipt, inspection, a processing decision, or a final destination when the batch reaches the corresponding stage. Each record identifies the responsible person, occurrence time, and entry time. Private JPEG, PNG, or WebP evidence can accompany a record, up to five images of 5 MiB each. Measured processing still uses the existing outcome form and mass-balance checks.
3. Open the printed QR URL with a QR reader, or open `/track` and enter its URL or 64-character token. A keyboard-emulating scanner can submit the same input. A device label shows batch-wide activity and activity attributed to that device.
4. The owner or an administrator can enable **public tracking**. A visitor with the link sees the batch code, category, quantity, status, and dated checkpoint labels. Addresses, device labels and serials, staff names, notes, and photographs stay within the authorized view. Disabling sharing applies to the batch and all its individual labels.

Labels carry the address of the EcoCircuit instance that printed them. A portable `127.0.0.1` URL opens on the computer running that instance. On a different phone, use its scanner to copy the code into the running instance's `/track` form. A shared hosted deployment needs its own reachable address and persistent dataset. Printing a local label does not publish anything online.

## Integration and access

The existing React/Vinext Worker serves the original nine views plus `/track` and `/track/[token]`. `TraceabilityPanel` extends the submission dialog. `TrackingPage` resolves the code, and `TraceTimeline` displays the appropriate public or private events. The QR encoder runs locally. Existing dashboard, navigation, and light/dark styles supply the visual system.

The same API adapter and identity boundary serve the new domain module. D1 stores identity, event and evidence metadata. The portable edition uses local R2-compatible storage for private evidence. The hosted edition can use an existing private R2 bucket or explicitly store private images in D1. Assignment and ownership checks govern access in either case. [Architecture](ECOCIRCUIT_2_ARCHITECTURE.md) · [API contract, payloads, pagination and errors](ECOCIRCUIT_2_API.md)

| Existing role | Access in this increment |
| --- | --- |
| `consumer` | A citizen can submit a batch, read their own journey, identify devices before collection and manage that batch's public sharing. |
| `collector` | A collection operator can handle assigned batches through an approved collection facility and enter transport records within the eligible stage. |
| `recycler` | A recycling operator can enter receipt, inspection, decision and destination records within the eligible stages and submit measured processing outcomes. |
| `admin` | An administrator can review facilities and roles, assign work, inspect private journeys, manage sharing and enter stage-appropriate records. |

The installation owner configures the portable account in the local console, then signs in with its email and password. Live and demo datasets use this owner. On the public-hosting build, the configured owner signs in with a server-verified password. Other visitors use **Join the network** to create member accounts and may apply for a facility listing. The owner reviews facility applications and operational role changes. The administrator role is fixed in the People panel. Organization representative, technician and facility-team manager permissions require future membership and delegation work. [Hosted accounts and deployment](VERCEL.md)

## Database, API and stabilization

Migrations `0000_nice_captain_britain.sql` and `0001_condemned_maverick.sql` establish the original eleven tables. `0002_traceability.sql` adds `trace_batches`, `tracked_devices`, `lifecycle_events` and `trace_evidence`. It backfills a private identity for each existing submission, keeps the original submission and processing rows, and creates identities atomically with future submissions. Existing audit entries retain their timestamps. A missing original submission audit can produce a marked historical registration using the saved submission date. Only staff-entered records carry inspection, destination or other new lifecycle facts. [Migration](../platform/drizzle/0002_traceability.sql)

| Operation | Endpoint |
| --- | --- |
| Read private journey or change sharing | `GET` or `PATCH /api/submissions/:id/trace` |
| Identify one unit in a batch | `POST /api/submissions/:id/devices` |
| Record a batch or device checkpoint | `POST /api/submissions/:id/events` |
| Attach or retrieve private evidence | `POST /api/trace/events/:id/evidence`, `GET /api/trace/evidence/:id` |
| Resolve a batch or device token | `GET /api/track/:token` |

Migration `0003_hosted_auth.sql` adds `hosted_accounts` and `hosted_sessions`, bringing the application schema to 17 tables. The first holds private member login emails, generated IDs and salted password verifiers. The second associates hashed session tokens with a member or owner and indexes expiry. The portable gateway keeps its own installation credential and sessions. Hosted routes `/join-network`, `/signin-with-chatgpt` and `/signout-with-chatgpt` serve account forms with GET and process them with POST. [Hosted authentication migration](../platform/drizzle/0003_hosted_auth.sql)

Migration `0004_hosted_files.sql` adds `hosted_file_chunks`, bringing the schema to 18 tables. A hosted Worker configured with `ECOCIRCUIT_FILE_STORE=d1` can persist private submission photos and lifecycle evidence in the same database. [Private file migration](../platform/drizzle/0004_hosted_files.sql)

The existing private submission, assignment, dashboard and image reads now exclude work a facility has declined unless its operator independently retains access. `POST /api/centers` enforces the three-pending-application cap at insertion. `POST /api/submissions/:id/images` records an upload audit only after its metadata write succeeds. Database checks protect future integer quantities and require a processing record to reference its batch's recycling assignment. The administration tabs support keyboard navigation, the profile form locks during save, and the homepage scroll control respects reduced motion.

## Run locally

For a development checkout, use the project's Node.js 24 runtime and npm. From the repository root in PowerShell, install the locked dependencies once, build the application, and apply migrations to the local Wrangler database. Preserve any existing `.dev.vars`.

```powershell
Set-Location platform
npm ci
if (-not (Test-Path -LiteralPath .dev.vars)) {
  Copy-Item -LiteralPath .dev.vars.example -Destination .dev.vars
}
npm run build
npm run db:migrate
npm run dev
```

Open the address printed by the server. For the compiled application with offline local sign-in, use the following commands from the repository root **after building**. The `--root` argument selects a separate local data directory. Reuse that directory to retain records and QR identities across restarts.

```powershell
New-Item -ItemType Directory -Path tmp/v2-local -Force | Out-Null
node tools/portable/cli.mjs start --root tmp/v2-local --app-root platform --port 4327
```

On first launch, enter an owner email and a 12–256 character password in the console. Sign in using those credentials in the browser. To stop the instance from a second terminal, run `node tools/portable/cli.mjs stop --root tmp/v2-local`. A fresh instance starts with an empty live dataset. For a demonstration, stop it and run `node tools/portable/cli.mjs init-demo --root tmp/v2-local --app-root platform`, authenticate, then run `node tools/portable/cli.mjs mode demo --root tmp/v2-local`. Restart using the same command. Demo records live in a separately identified dataset.

## Windows portable deployment and upgrades

Use a portable build produced from the current migration set. The earlier dark-mode edition predates migration `0002`. A portable build includes its own Node runtime and requires Windows x64, a modern browser, the Visual C++ v14 x64 Redistributable and a writable local directory. Extract the entire release to a short path such as `C:\EcoCircuit-Portable` (up to 80 characters for the extracted root). Launch `Start-EcoCircuit.bat`, complete owner setup in its console, and open the printed loopback address. Store the password privately. `Stop-EcoCircuit.bat` shuts down the same instance and retains data.

For an existing dataset, stop the old application and run `Backup-EcoCircuit.bat`. Keep the backup and original installation until the upgrade is verified. Extract the new edition into a separate directory, then use its bundled CLI from that new directory to restore into a fresh dataset and select it.

```powershell
.\runtime\node\node.exe .\runtime\cli.mjs restore --root . --backup "FULL-PATH-PRINTED-BY-BACKUP" --as-new --switch
.\Start-EcoCircuit.bat
```

Startup applies missing migrations through the portable checksum ledger. Upgrading from the passwordless edition preserves the local account ID. The owner configures a fresh installation and signs in again. Check a known submission and its photographs after restoring, then open its new batch label. A backup is dataset-specific, so back up and restore live and demo separately when both matter. [Release procedure](PORTABLE_RELEASE_PLAN.md) · [Portable instructions](README-PORTABLE-DRAFT.txt)

## Public hosting

The target address is `https://ecocircuit-amber.vercel.app`. The Vercel project uses `hosting/vercel` and routes requests to the authenticated Worker entry point. The selected hosted configuration stores records and private images in D1. Production publication and sign-in at this address remain unverified as of this handover. [Account setup, publication and acceptance checks](VERCEL.md)

## Verification

On 21 November the production build, TypeScript check, lint, 85 application tests and 19 Windows portable tests passed. A separate integration test ran the compiled hosted Worker with real local D1 and exercised owner sign-in, member registration, facility approval and private multi-chunk image storage. Portable tests exercised local owner sign-in, migration checksums across Windows line endings, persisted D1 and R2 data, opt-in public tracking, private evidence retrieval after restart, backup and restore, and outbound request denial. An independent QR decoder recovered the original tracking URL from a rasterized application label.

The local tracking entry page opened in the in-app browser. Private form interactions, system print preview, physical printing and scanning, and a physical second PC remain unverified. The release workspace stores the separate relocated ZIP verification report under `release-verification/v2-extracted-acceptance.json`.

## Limits and next implementation phases

An individually identified device still belongs to its batch for assignment and measured processing. Staff can attach specific observations and destinations to a device. Independent routing, quantified material recovery per device, and structured repair outcomes require later domain records. Public sharing applies to all permitted checkpoint types for a batch together. The system stores image evidence only. The tracking form supports text input and external readers, while camera capture inside the browser remains a future option.

| Module | Remaining work |
| --- | --- |
| C · Recovered inventory | Connect measured processing to component/material lots, units, storage, availability, hazardous classifications, adjustments, nonnegative balances and destinations. |
| D · Repair and refurbishment | Add technician memberships, assigned repair orders, inspections, parts consumption, costs, quality checks and verified refurbishment outcomes. |
| E · Facility map | Collect verified coordinates and operating details, add interactive mapping and distance search, and retain district-based discovery when location is unavailable. |
| F · Organizations | Add verified organization profiles, scoped representatives, multi-line bulk manifests, scheduling, reports and exportable certificates for the relevant organization. |
| G · Advanced impact | Add time- and facility-filtered reports, recovered inventory quantities and exportable measured metrics. Establish the data and assumptions for each estimate before exposing it. |
| H · Circular marketplace | Connect approved inventory or refurbished units to reuse/donation listings, approval, images and quantity-safe requests and reservations. |
| I · Assistance | Add advisory category/pathway suggestions, duplicate and data-quality cues, human review and a documented fallback. |

Current analytics distinguish operator-measured processing mass and estimated submission weight. The existing API's legacy `collectedKg` value mirrors `processedKg`. Use `processedKg` for measured input mass. Independent collection weigh-ins require a separate measurement field. [Impact methodology](IMPACT_METHODOLOGY.md) · [Implementation plan](ECOCIRCUIT_2_PLAN.md)
