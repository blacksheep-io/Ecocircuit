# EcoCircuit 2.0 audit and implementation plan

Audit completed 17 November 2026 (Asia/Dhaka), before implementation. This increment expands the existing project in place. The approved light/dark visual system, dashboard, navigation, React/TypeScript/Vinext Worker runtime, D1/SQLite/Drizzle and private R2 storage remain the foundation.

## Audit findings

- Nine existing views share bespoke components and an accessible native-dialog abstraction. The unused starter UI library does not define the active design. Preserve the original `globals.css` and use additive styles for new controls.
- The API already enforces ownership, four current roles, approved operational facilities, guarded lifecycle transitions, and transactional dependent writes. Rejected historical assignments nevertheless retain private-record access; the pending facility cap and image audit have race gaps.
- The audit found eleven tables and two applied migrations. Foreign keys and unique indexes protected active assignments and terminal processing records. Direct database writes could still store fractional device counts or link a processing record to an unrelated assignment.
- There are no batch/device tracking, QR, inventory, repair, organization-team, marketplace, map-coordinate or advisory-model domains. Existing organization applications are facility profiles, not a complete organization portal.
- Baseline executed: 47 application tests and 16 native portable/path/session tests passed. Type checking and lint are separately recorded with the final checks.

## This coherent increment

1. Stabilize rejected-operator privacy, atomic pending-application limits, truthful image auditing, and future database writes. Improve existing keyboard/save/motion interactions without redesigning pages.
2. Add safe migration `0002` for independent batch identities, optional individually tracked devices, append-only staff lifecycle records and private image evidence. Backfill tracking identity metadata for existing submissions without changing operational records.
3. Generate real QR labels locally; resolve batch/device tokens to authorized private journeys or an explicit opt-in sanitized public projection. Integrate identity, recorded/audit timeline, evidence, sharing and label controls into submission details; add scan/paste lookup and tracking routes.
4. Verify migrations against existing data, roles and rejected access, public redaction, device bounds, event-stage rules, evidence ownership/signatures, and race-sensitive writes. Build and exercise the updated app locally in both themes.

## Following increments

- Resource recovery: normalized inventory, guarded adjustment ledger, repair orders, technician membership, replacement-part allocations and quality checks.
- Operational intelligence: verified facility coordinates/Leaflet integration, location fallback, organizational membership and isolation, bulk manifests/scheduling/certificates, measured environmental reports and explicit estimate methodology.
- Circular economy: approved refurbished/component listings, reuse/donation requests and stock-safe reservations without payments.
- Optional assistance: deterministic advisory fallback, duplicate/data-quality flags and a replaceable model boundary. No automatic safety decision or fabricated inspection.

No phase is complete merely because it is described here. Final executed evidence and remaining limitations are recorded in `ECOCIRCUIT_2_HANDOVER.md`. No deployment, destructive migration or paid service is part of this increment.
