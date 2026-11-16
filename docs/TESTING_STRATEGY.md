# Testing strategy

Prioritize behavior that protects people and records. Rendering a page is insufficient evidence that a collection platform works.

## Layers

1. Domain/API tests exercise the portable handler against a D1-compatible `node:sqlite` test adapter. Fresh databases apply the actual migration SQL. This catches schema constraints and real query behavior without inventing mock totals.
2. Permission tests exercise anonymous access, unrelated consumers, unrelated operators, pending organizations, and non-admin administrative calls.
3. Workflow tests create identities, apply/approve organizations, submit a device, assign/accept/collect, assign a recycler, process, and verify notifications and database-derived metrics.
4. Failure tests cover malformed JSON, excessive quantities, unsupported states, mass imbalance, duplicate terminal writes, file signature/MIME mismatch, ownership, and same-origin checks where implemented.
5. Static checks cover TypeScript and lint. Production build verifies the Worker bundle and retained Sites integration.
6. Browser checks cover representative consumer actions, form feedback, navigation, empty states, console/network failures, keyboard controls, and narrow-screen reflow. Manual or automated browser evidence must be recorded separately from server tests.
7. Editorial/taxonomy tests exercise administrator-only writes, dynamic category validation, retained historical keys, private drafts, public publication/unpublication, built-in overrides, immutable slugs, safe source schemes, bounded article text, and category-deactivation races.

## Critical matrix

| Test family | Positive scenario | Negative scenario |
| --- | --- | --- |
| AUTH | Trusted identity maps to consumer profile | Missing identity cannot mutate; profile cannot elevate role. |
| AUTHZ | Owner reads own request | Other consumer or unrelated operator cannot read private details or images. |
| ORG | Application reviewed by admin | Pending/rejected organization cannot receive valid work. |
| SUBMIT | Valid request survives a new read | Invalid quantity/category/weight rejected; malformed input is safe. |
| ASSIGN | Correct stage assigned to approved organization | Wrong stage, duplicate active assignment, unrelated operator denied. |
| COLLECT | Accepted assignment records handover | Cannot collect unaccepted or cancelled work. |
| PROCESS | Balanced measured outcome completes once | Negative/imbalanced mass, excessive device count, duplicate record rejected. |
| METRIC | Known fixture yields exact scoped totals | Estimated weights do not masquerade as measured processing. |
| NOTIFY | Own notification can be marked read | Another user's notification remains private. |
| ADMIN | Authorized review/role actions are audited | Consumer cannot inspect admin data or change roles. |
| UPLOAD | Supported bounded image retained privately | Invalid type/signature, oversize, excess count, private image access denied. |
| TAXONOMY | Custom enabled category works in new requests/applications | Disabled category rejects new writes while old records remain available; deactivation race creates no orphan side effects. |
| EDITORIAL | Draft becomes public only after administrator publication | Consumer write denied; drafts absent publicly; unsafe sources, malformed text, duplicate/changed slugs rejected. |

Fixtures used in automated tests are synthetic and isolated. They must not be loaded into a live dashboard as demonstration performance.

## Evidence policy

Only record a check as passed after its command exits successfully and assertions execute. Capture command, date, scope, result, and material warnings. A missing tool or blocked install is a verification limitation, not a pass. Do not hide failures with ignored exits or loosen assertions to fit broken behavior.

TEST_RESULTS.md records executed checks. KNOWN_ISSUES.md records gaps. Browser QA, production deployment, external provider behavior, load testing, penetration testing, and formal WCAG conformance are separate scopes; passing unit/API tests does not establish them.
