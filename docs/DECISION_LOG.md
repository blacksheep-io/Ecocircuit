# Decision log

Decisions date from 5 November 2026 and concern the first implementation from an empty workspace.

| ID | Decision | Reason and consequence |
| --- | --- | --- |
| ADR-001 | One application in `platform/`, documents at root | No existing stack to preserve; one service is practical for scope. |
| ADR-002 | Sites-supported Vinext/React/TypeScript Worker starter | Retains supported runtime/publication integration with a typed UI. |
| ADR-003 | D1/SQLite and Drizzle migrations | Real relational records/constraints; local tests execute actual SQL. |
| ADR-004 | Hosted ChatGPT identity and provider recovery | Avoid unreviewed password/session logic. Custom password registration is an explicit scope adaptation. |
| ADR-005 | Admin bootstrap only by `ECOCIRCUIT_ADMIN_EMAIL` | First visitor must not gain control; default is consumer. |
| ADR-006 | Shared organization table with kind discriminator | Shared profiles avoid duplication; assignment stage separates responsibilities. |
| ADR-007 | Reviewed organizations and guarded transitions | Access is server-side; approval does not imply regulatory certification. |
| ADR-008 | Terminal processing record with balanced measured outcomes | Separates declared mass from treatment and limits double counting. |
| ADR-009 | Private R2 images with authorized retrieval | Photographs follow submission scope and never become public bucket links. |
| ADR-010 | Zero operational seed records | Fictional centers/users/recovery totals would misrepresent the platform. |
| ADR-011 | Sourced articles; no generic carbon factors or fake AI | Useful preparation and transparent metrics are defensible. |
| ADR-012 | Publication pending commit/push authorization | Directive prohibits commits/pushes; Sites synchronization requires them. |
| ADR-013 | Fixed category domain initially, later superseded by ADR-015 | Initial validation used built-in keys. The next verified increment added durable administrator-managed taxonomy without rewriting historical request keys. |
| ADR-014 | Separate implementation from release evidence | Tests/builds/browser checks are reported only when run. No field study, benchmark, or compliance certification is fabricated. |
| ADR-015 | Merge built-in category metadata with durable D1 overrides/custom keys | Administrators can create labels and disable future use. Guarded enablement checks protect new writes while preserving historical requests and processing. |
| ADR-016 | Add durable sourced articles with draft/published visibility | Seven versioned baseline guides remain reference metadata. D1 custom guides/overrides provide actual content management; immutable slugs and audit events preserve identity. Full version history and multistage review remain separate work. |
| ADR-017 | Append an article-table migration and expand behavioral tests | Applied migration history stays immutable. The new schema and editor/API increment are covered by 33 API/database tests, including draft privacy and category-deactivation races; final build/browser evidence remains a separate gate. |

Append later decisions with tradeoffs and migration consequences; do not rewrite the original audit.
