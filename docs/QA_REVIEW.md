# Independent security and workflow review

This review distinguishes design requirements from executed evidence. Test results are recorded in `TEST_RESULTS.md`; the presence of a checklist below is not a claim that it passed.

## Highest-risk boundaries

| Boundary | Required behavior | Evidence to collect |
| --- | --- | --- |
| Identity | Browser requests cannot choose another user's identity; missing identity cannot create records. | Anonymous write rejection; starter development header stripping; hosted proxy configuration review. |
| Roles | New accounts receive consumer access. A consumer cannot grant roles, approve centers, or read administrative lists. | Real SQLite-backed forbidden-operation tests and bootstrap allowlist tests. |
| Object ownership | Knowing a submission, notification, assignment, or image ID is insufficient to read or change it. | Cross-user IDOR tests and authorized-owner success tests. |
| Organization scope | Operators can work only on assignments belonging to their approved organization. | Other-organization assignment tests; inactive membership tests where supported. |
| Request origin | Cross-origin browser writes fail; safe reads do not mutate operational records. | Wrong-Origin and cross-site Fetch Metadata tests; same-origin success. |
| State transitions | Collection and processing follow the documented state machine; invalid or repeated transitions cannot duplicate completion or impact. | Submitted/assigned/collected/processing/completed and cancellation/rejection tests. |
| Measurement | Estimated submission weight is separate from recorded collected/processed weight. Mass cannot be negative, non-finite, or unbalanced. | Boundary-value processing tests and actual database aggregate checks. |
| Uploads | File extension and browser MIME alone are insufficient. Images are size/count limited and privately authorized on retrieval. | Disguised HTML/SVG, oversized body, magic-byte mismatch, and cross-user image tests. |
| Public data | Center discovery and public metrics expose neither pickup addresses nor contact details from consumer profiles. | Anonymous response inspection and table-oriented authorization review. |
| Error handling | Malformed JSON, unknown IDs, invalid filters, and SQL-like search strings produce bounded, consistent responses without database internals. | Input-failure and parameterized-search tests. |

## Environment observations

- Initial repository was empty; no inherited application behavior could be tested.
- Node.js 24.13.1 provides `node:sqlite`. A real in-memory SQLite database was created, inserted into, and queried successfully during QA environment verification. This is suitable for dependency-light D1 API tests, but does not replace Cloudflare deployment verification.
- The retained Sites starter's portable development plugin removes inbound `oai-authenticated-user-*` headers. Its Seedy identity simulation requires both a loopback hostname and loopback socket address. It is development-only and is not production authentication.
- The production Worker must remain behind the Sites dispatch identity boundary. Direct exposure of a Worker that trusts arbitrary identity headers would violate the security model. Hosted proxy behavior cannot be proved by a unit test of the application handler.

## Release evidence required

Execute API/database tests, type checking, lint, production build, and critical browser journeys. Record the exact commands and actual outcomes. Verify zero-state analytics, accessible form errors, mobile navigation, request persistence after reload, and administrative/operator workflows. Keep any unexecuted hosted checks and external-service integrations explicit in the known-issues record.

## Executed QA evidence — 5 November 2026

- `npm run db:generate`: passed after the restricted Windows process environment prevented Drizzle from reading the OS user profile. The reviewed local-only escalation generated `platform/drizzle/0000_nice_captain_britain.sql` and its Drizzle metadata.
- Generated SQL applied successfully to a real, in-memory SQLite database with foreign-key enforcement enabled: ten application tables.
- `npm test`: **25 passed, zero failed**, using the actual portable API handler, generated migrations, real SQLite, and an R2 test bucket. The final recorded run took about 257 ms; this is test execution duration, not an application performance benchmark.
- `node node_modules/eslint/bin/eslint.js lib/api.ts tests/security.test.mjs scripts/migrate-local.mjs`: passed with no warnings or errors.
- `npm run db:migrate`: passed against the local Miniflare D1 database, applying the initial migration with 25 SQL commands. Running it again passed with “No migrations to apply!” The helper preserves the build's database binding identity and uses Wrangler's `d1_migrations` ledger.
- An additional isolated native Miniflare D1 check passed for conditional audit/notification batches: a failed conditional UPDATE created zero side effects, while a successful UPDATE created both expected records. This verifies the `changes()` guard behavior in the actual local D1 runtime, beyond the SQLite adapter tests.

The suite covers identity spoof rejection, default-role and administrator bootstrap rules, server authorization, cross-user object privacy, cross-origin writes, malformed and invalid input, parameterized search, bounded pagination, zero and scoped analytics, facility approval visibility, assignment acceptance/rejection/cancellation/collection, measured processing and mass balance, duplicate completion prevention, private uploads and file limits, notification ownership, persisted per-account throttling, database constraints, and concurrent administrative workflows.

## Issues found and corrected

1. A targeted interleaving test demonstrated a time-of-check/time-of-use race: facility suspension could read zero active assignments, a concurrent assignment could succeed, and suspension could still reject the facility. Facility status and operator-role preconditions now participate in the atomic write. Suspension and role updates also repeat mutable preconditions in their conditional UPDATE and produce no audit or notification side effects when the update fails.
2. Complementary regression tests prove both suspension/assignment interleavings, demotion racing with work creation, and concurrent administrator demotions preserving one administrator. Competing assignment creation yields exactly one successful assignment and one conflict.
3. Public center discovery now redacts the account owner's stable identifier while preserving it for the owner and administrators.
4. The migration wrapper initially passed a Windows absolute path to Node's `--import`; it now uses a proper file URL and has been verified twice successfully.

No browser, hosted identity, production deployment, email-delivery, antivirus-scanning, or external-partner verification claim is made by these API tests. `collectedKg` is a compatibility alias of measured processed mass; it must not be described as an independently weighed collection total. Final browser/build evidence belongs in the overall test record.

## Taxonomy and editorial-management increment

Implemented administrator category creation/editing/enabling/disabling and sourced article drafting/editing/publishing/unpublishing. Default taxonomy and seven sourced guides remain versioned editorial metadata. Database overrides and custom entries are durable records; operational statistics remain unseeded. Disabling a category blocks new submissions and facility applications but preserves historical records and processing workflows.

The schema-only migration `0001_condemned_maverick.sql` adds the article table, referential constraints, publication/read-time/JSON checks, and indexes. Applied migration `0000` remains unchanged. The new migration applied successfully to local D1 with four commands, and another `npm run db:migrate` invocation reported no pending migrations.

The expanded `npm test` suite passes **33/33** tests. Added evidence covers administrator-only taxonomy/editorial writes, builtin metadata without seed rows, category deactivation and historical visibility, custom-category submission/facility validation, draft privacy, publication/unpublication, builtin guide overrides and immutable slugs, HTTPS-only source validation without embedded credentials, bounded text/array validation, and category-disable races producing no submission/audit/notification side effects. Full `npm run typecheck` and targeted backend/schema/test lint also passed for this increment. The final production build and browser checks must include these newer source changes.
