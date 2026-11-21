# EcoCircuit 2.0 architecture

This increment extends the existing modular monolith. React 19, TypeScript, Vinext, the Cloudflare Worker, D1/SQLite, Drizzle schema metadata, and private R2 objects remain in place. The existing nine views and light/dark design system remain the presentation foundation. The scope is stabilization and traceability; the broader resource-recovery and circular-economy modules remain subsequent work.

## Request and storage boundaries

- Existing page routes render the approved components. New traceability controls reuse the shared dialog, field, table, notice and button conventions rather than replacing the dashboard or navigation.
- The catch-all API route delegates to `lib/api.ts`; its traceability routes are handled by the separate `lib/traceability.ts` domain module. Trusted request identity, server authorization, bounded input validation, guarded state transitions and transactional writes remain mandatory. `lib/trace-contracts.ts` separates the private journey DTO from the deliberately smaller public DTO. Shared `api-errors.ts`, `request-body.ts` and `image-validation.ts` retain a consistent validation boundary without duplicating the entire API.
- D1 stores lifecycle facts and evidence metadata. R2 stores private image bytes. A public tracking token does not grant access to private evidence or replace normal role/ownership checks.
- The portable gateway runs the compiled Worker with separate persistent local D1/R2/session directories, binds to loopback, strips forged identity headers and supplies its explicit offline administrator. This local identity is intended for demonstration or local inspection, not public production authentication.

Existing submission states remain `submitted → assigned → collected → processing → completed`, with eligible cancellation and rejection/reassignment. Traceability records supplement these guarded transitions; recording an inspection note does not itself declare recycling complete or change measured environmental totals.

## Additive data model

There were eleven core/editorial tables before this increment. Migration `0002_traceability.sql` adds four, bringing the schema to fifteen:

| Table | Meaning and relationships |
| --- | --- |
| `trace_batches` | Exactly one identity per existing submission. `submission_id` is its primary key and restrictive foreign key. Unique human-readable `batch_code`, a unique 256-bit random token encoded as 64 lowercase hexadecimal characters, and explicit `public_enabled = 0` by default. |
| `tracked_devices` | Optional individual identities within a submission's quantity. References its batch and creator, retains a private label/serial number, and has its own opaque token. A bulk batch remains independently trackable without creating one row per physical device. |
| `lifecycle_events` | Staff-recorded transport, receiving, inspection, decision and destination facts. References the batch, optional device/facility, and a required responsible user; stores the submission status snapshot, private note and separate occurred/recorded timestamps. |
| `trace_evidence` | Private evidence metadata attached to a recorded event: slot, unique object key, JPEG/PNG/WebP MIME, byte count, uploader and timestamp. Each event has at most five slots and each object is at most 5 MiB. |

Foreign keys retain the existing `ON DELETE RESTRICT` policy. Submission/time and device indexes support journey reads; unique indexes protect tokens, batch codes, object keys and event slots. Database triggers additionally enforce cross-table token uniqueness, device counts within the submitted quantity, immutable device batch membership, matching event/device parents and future integer/count/processing-assignment integrity. Server validation and permissions remain necessary: database constraints alone do not authorize a user.

`0002` creates identity metadata for legacy submissions without rewriting their operational columns, adding fictional inspection events, assigning invented personnel or importing demo records. New submission identities are created in the same transaction by an `AFTER INSERT` trigger. Historical audit entries can be projected separately with their original actor/time and an explicit `audit` or `legacy` provenance; they must not be presented as newly recorded inspections. A quantity that was historically invalid is not silently repaired; the future-write guards apply going forward.

## Migration and data preservation

| Migration | Existing or new responsibility |
| --- | --- |
| `0000_nice_captain_britain.sql` | Original users, facilities, submissions, assignments, photographs, processing, notices, audit and throttling tables. Unchanged. |
| `0001_condemned_maverick.sql` | Durable editorial content and its checks/indexes. Unchanged. |
| `0002_traceability.sql` | Four traceability tables, identity backfill/automatic identity creation, indexes and future-write integrity triggers. |

Drizzle's table snapshot records the new table definitions; the custom trigger SQL is deliberately retained in `0002`, because the snapshot does not model triggers. Do not rewrite an applied migration or regenerate historical files to make a database error disappear.

Development uses the existing local Wrangler migration ledger through `npm run db:migrate`. Portable startup uses `tools/portable/migrations.mjs`, whose checksum ledger refuses changed applied files and commits each migration and its ledger entry in one D1 batch. It separates statements at explicit Drizzle `statement-breakpoint` comments, preserving a trigger's internal `BEGIN … END` body. Startup initializes only missing state; it does not reset datasets. Stop the portable app and back up the complete selected dataset before upgrading. Preserve database sidecars, images, session state and selection metadata together.

## Current authorization model

| Current role | Intended access boundary |
| --- | --- |
| `consumer` | Citizen submission owner and private record access. |
| `collector` | Authorized collection operator at an approved facility, scoped to assigned work. |
| `recycler` | Authorized recycling operator at an approved facility, scoped to assigned work and measured processing. |
| `admin` | Network oversight, facility/role administration, assignments, taxonomy/editorial controls and authorized operational records. |

No frontend visibility rule substitutes for these checks. Rejected assignment history must not preserve operational access to another person's pickup details. Public tracking is a separate opt-in projection, never the private detail DTO with a few fields hidden in the browser. Public results omit addresses, names/account identifiers, serials, free-text notes and evidence URLs. Disabling sharing must revoke the public projection for both a batch and its individual-device tokens.

Dedicated organization representatives, facility-team managers and technicians are not yet independent implemented roles. The current four-role check remains unchanged; adding those capabilities requires a deliberate membership/authorization migration rather than silently relabelling every operator or granting broad access.

## Evidence and remaining scope

The data work has executed eight dedicated SQLite tests, including preservation/backfill, automatic identity rollback, cross-parent/count constraints, token namespace, evidence bounds, processing integrity and migration-ledger replay. The schema and dedicated tests passed targeted ESLint; the portable test file passed `node --check` after replacing hardcoded migration counts. Native D1, integrated API, browser, build and release results are owned by the final verification report and are not inferred from these database checks.

This increment does not implement inventory/adjustment ledgers, repair orders or technician teams, a verified-coordinate map, organization membership/isolation and certificates, expanded environmental factors, marketplace reservations/payments, or AI assistance. Evidence support is image-based; document/PDF evidence, retention/deletion workflows and malware-scanning integrations require separate design. The existing core data and measured processing totals must continue to work while these later domains are added. See `ECOCIRCUIT_2_PLAN.md` and the final handover for the implemented slice and remaining tasks.
