# Software requirements specification

Version: initial implementation baseline, 5 November 2026. Requirements describe intended acceptance; implementation and verification status are recorded separately in the traceability table and release evidence.

## Personas and use cases

| Persona | Need | User story | Acceptance criteria |
| --- | --- | --- | --- |
| Consumer | A safe, understandable handover route | As a consumer, I want to submit an unwanted device, so that a responsible organization can assess and collect it. | Valid request persists; invalid input is rejected; only the owner and authorized operators can inspect private details. |
| Collection operator | A manageable collection queue | As an operator, I want to accept assigned requests and record collection, so that custody is traceable. | Organization must be approved; unrelated operators cannot act; rejected work can return to the assignable queue. |
| Recycler | Accurate treatment records | As a recycler, I want to record measured outcomes, so that reuse and material recovery can be distinguished. | Only eligible assigned work can progress; outcome mass cannot exceed measured input; completion is recorded once. |
| Administrator | Controlled membership and operations | As an administrator, I want to review organizations and permissions, so that access follows responsibility. | Server enforces the role; application decisions and sensitive mutations are auditable. |
| Research stakeholder | Reproducible metrics | As a researcher, I want definitions and scoped operational data, so that I can interpret participation and outcomes responsibly. | Declared and measured weights are distinguished; no invented impact factors; private information is excluded from research summaries. |

## Functional requirements

| ID | Requirement | Acceptance |
| --- | --- | --- |
| FR-001 | Public product and education experience | Explain purpose, participation, process, and preparation; working navigation and calls to action. |
| FR-002 | Platform identity and account mapping | Hosted sign-in/out; automatic consumer profile; no application password store; anonymous writes rejected. |
| FR-003 | Profile management | User can update allowed display/contact fields; cannot change own role. |
| FR-004 | Role and object authorization | Consumer, collector, recycler, admin permissions are checked for every protected server operation. |
| FR-005 | Device submission | Supported category, condition, quantity, description, declared weight, district/address, delivery preference, and validation. |
| FR-006 | Submission history and cancellation | Owner can inspect history and cancel only an eligible active request; terminal states cannot be reopened arbitrarily. |
| FR-007 | Private image attachments | Server validates type, signature, size, ownership, and access; images do not become public object URLs. |
| FR-008 | Organization application and directory | Operators provide type, accepted categories, operating/location/contact details; only approved public profiles appear. |
| FR-009 | Assignment and handover | Administrator assigns eligible work to an approved organization; authorized operator accepts/rejects and records collection. |
| FR-010 | Processing workflow | Authorized recycler starts processing and records measured mass plus reuse/refurbishment/recycling/disposal outcomes. |
| FR-011 | Role-specific dashboards | Metrics and queues derive from permitted database records; zero-record states are explicit. |
| FR-012 | In-app notifications | Events create persistent user notifications; users can mark only their own as read. |
| FR-013 | Administration | Protect user roles, approvals, submission operations, audit access, and reporting server-side. |
| FR-014 | Educational content | Public library reads published, sourced guides on awareness, privacy, safety, reuse, and measurement; drafts remain administrator-only. |
| FR-015 | Impact methodology | Define scope and denominators; separate declared weight from measured treatment; no unsupported CO₂ factors. |
| FR-016 | Search, filtering, and bounded lists | Search/filter accepted fields; validate page limits; do not return unlimited sensitive records. |
| FR-017 | Audit trail | Record responsible actor, target, action, and time for sensitive state and permission changes. |
| FR-018 | Research-ready reporting | Expose only an authorized, privacy-conscious operational summary/export; advanced models remain outside core. |
| FR-019 | Configuration and reproducible deployment | Document runtime bindings, local migrations, identity trust boundary, admin bootstrap, and publication requirements. |
| FR-020 | Email and recovery | Account recovery is provider-managed; app email delivery is deferred until a real provider and templates are configured. |
| FR-021 | Device category management | Administrator can create stable category keys, edit labels, and disable/re-enable new use. Disabled keys cannot create new requests/facility applications; historical records remain readable and processable. |
| FR-022 | Editorial management | Administrator can create/edit sourced articles and publish/unpublish them. Built-in edits persist as database overrides; custom drafts remain private, slugs stay immutable, and changes are audited. |

## Non-functional requirements

| ID | Area | Requirement and evaluation |
| --- | --- | --- |
| NFR-001 | Security | Server authorization, bound SQL parameters, safe errors, validated uploads, same-origin mutations, least privilege; verify denial cases. |
| NFR-002 | Privacy | No public addresses, owner identifiers, email, or attachment URLs outside authorized scope; review API projections and export. |
| NFR-003 | Data integrity | Foreign keys, uniqueness, explicit state transitions, and atomic write groups; test rollback and invalid transitions. |
| NFR-004 | Reliability | Mutations fail with actionable errors; duplicate/terminal transitions do not silently create contradictory records. |
| NFR-005 | Performance | Bounded list results and indexed owner/status/organization queries. No latency or throughput target is declared achieved without measurement. |
| NFR-006 | Scalability | Stateless Worker handlers and managed storage; load, contention, and quota behavior require pre-release testing. |
| NFR-007 | Maintainability | Typed frontend/API boundaries, separated domain/schema/UI, migrations, documented decisions, focused tests. |
| NFR-008 | Usability | Clear pending/empty/error/success states; visible status labels and meaningful actions. |
| NFR-009 | Accessibility | Aim for WCAG 2.2 AA: semantic controls, labels, keyboard access, visible focus, readable contrast, responsive reflow. Formal conformance requires a separate audit. |
| NFR-010 | Availability | Provide reproducible build and deployment instructions; no operational SLA is claimed for the local project. |
| NFR-011 | Observability | Bounded structured errors and audit events; do not log secret values or complete private requests. |
| NFR-012 | Portability | Node-supported local setup, migrations, and standard SQL/TypeScript; local identity simulation must not enter production. |

## Use-case flow

```mermaid
flowchart LR
  Consumer --> Submit[Submit device]
  Consumer --> Track[Track or cancel eligible request]
  Operator --> Apply[Apply as an organization]
  Admin --> Review[Review organization]
  Admin --> Assign[Assign eligible request]
  Admin --> Content[Manage categories and sourced draft/published guides]
  Collector --> Accept[Accept or reject assignment]
  Collector --> Collect[Record collection]
  Recycler --> Process[Record processing outcomes]
  Process --> Metrics[Scoped operational metrics]
```

## Traceability

| Requirements | Product area | Implementation location | Verification evidence |
| --- | --- | --- | --- |
| FR-001, 014 | Public experience and education | `platform/app/`, `platform/content/articles.ts`, `platform/lib/api.ts` | TC-026, TC-030–032; browser navigation/reflow and attribution review. See TEST_RESULTS.md. |
| FR-002–004 | Account and permissions | `platform/app/chatgpt-auth.ts`, `platform/lib/api.ts`, `platform/app/api/` | TC-001, TC-002, TC-004, TC-009, TC-023–025. |
| FR-005–007 | Submissions and attachments | `platform/lib/api.ts`, `platform/db/schema.ts` | TC-004–006, TC-008, TC-012, TC-014. |
| FR-008–010 | Organization, assignment, processing | `platform/lib/api.ts`, `platform/db/schema.ts` | TC-010–013, TC-017, TC-020–023. |
| FR-011–013, 016–018 | Dashboards, notifications, administration | `platform/lib/api.ts`, `platform/app/` | TC-002, TC-006–007, TC-009, TC-013, TC-015–016, TC-018. |
| FR-015 | Measurement | `docs/IMPACT_METHODOLOGY.md`, dashboard queries | Query and metric-definition review. See TEST_RESULTS.md. |
| FR-019 | Setup and release | `platform/.openai/`, migration and runtime scripts, DEPLOYMENT.md | Reproducible install/build/local database checks. See TEST_RESULTS.md. |
| FR-020 | Provider recovery and app email | Hosted identity provider; no app mailer | Provider recovery outside this implementation; application email deferred. |
| FR-021–022 | Taxonomy and editorial controls | `platform/components/content-admin.tsx`, `platform/lib/api.ts`, `platform/db/schema.ts`, `platform/drizzle/0001_condemned_maverick.sql` | TC-026–033; component lint passed; final content-editor browser evidence is recorded separately. |

This table intentionally points to evidence rather than marking unexecuted tests as passed. TEST_RESULTS.md is authoritative for actual check results; DEVELOPMENT_ROADMAP.md records remaining scope.

## Automated test case index

All current cases are in `platform/tests/security.test.mjs`. IDs below map to exact test titles and remain separate from their pass/fail result.

| ID | Test title |
| --- | --- |
| TC-001 | anonymous and forged-header requests cannot submit or access an account |
| TC-002 | new identity receives consumer role and cannot read administration |
| TC-003 | cross-origin browser writes fail before creating a submission |
| TC-004 | submission privacy survives direct ID access and filtered listing |
| TC-005 | invalid values produce validation errors without persisted operational data |
| TC-006 | SQL-like search is treated as data and pagination is bounded |
| TC-007 | dashboard starts at zero and counts only the current consumer's records |
| TC-008 | malformed JSON is a consistent bounded client error |
| TC-009 | admin bootstrap requires allowlisted identity and consumers cannot grant roles |
| TC-010 | pending facilities are not presented as public approved centers |
| TC-011 | assignment actions enforce facility ownership and valid collection transitions |
| TC-012 | owner cancellation closes an active assignment and prevents later collection |
| TC-013 | processing enforces mass and units, persists once, and drives measured analytics |
| TC-014 | private images reject MIME disguises, excessive size/count, and cross-user retrieval |
| TC-015 | notification acknowledgement cannot change another user's notification |
| TC-016 | write throttling is persisted per identity and does not block another account |
| TC-017 | assignment rejection reopens the submission without duplicate active work |
| TC-018 | public impact contains aggregates without consumer pickup data |
| TC-019 | database constraints protect record integrity even below request validation |
| TC-020 | competing assignment requests produce one active assignment and one conflict |
| TC-021 | facility suspension cannot race with creation of active work |
| TC-022 | stale facility approval cannot create work after suspension commits |
| TC-023 | operator demotion cannot race with creation of active work |
| TC-024 | concurrent administrator demotions preserve one administrator |
| TC-025 | public discovery redacts facility account identifiers |
| TC-026 | builtin taxonomy and sourced articles are metadata without operational seeds |
| TC-027 | taxonomy and editorial writes require a server-authorized administrator |
| TC-028 | disabled categories reject new submissions and preserve historical requests |
| TC-029 | custom enabled taxonomy is accepted by submission and facility validation |
| TC-030 | article drafts remain private until publication and can be unpublished |
| TC-031 | builtin editorial overrides preserve identity and slug while managing publication |
| TC-032 | article validation rejects unsafe source schemes, credentials, and malformed text |
| TC-033 | category deactivation racing submission validation cannot create disabled-category work |

TC-003, TC-027, and TC-030–032 support NFR-001; TC-019 and TC-033 support NFR-003; all API cases contribute to NFR-004. Browser-only accessibility/usability evidence is recorded independently and is not replaced by this index.
