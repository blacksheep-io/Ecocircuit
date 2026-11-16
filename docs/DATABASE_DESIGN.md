# Database design

The authoritative declaration is `platform/db/schema.ts`; generated SQL lives in `platform/drizzle/`. Local D1 and hosted D1 are separate databases. Migrations must be applied before serving API requests; request handlers do not create tables.

```mermaid
erDiagram
  USERS ||--o{ SUBMISSIONS : owns
  USERS ||--o{ CENTERS : operates
  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ AUDIT_LOGS : acts
  CENTERS ||--o{ ASSIGNMENTS : receives
  SUBMISSIONS ||--o{ ASSIGNMENTS : has
  SUBMISSIONS ||--o{ SUBMISSION_IMAGES : attaches
  SUBMISSIONS ||--o| PROCESSING_RECORDS : concludes
  ASSIGNMENTS ||--o| PROCESSING_RECORDS : records
  USERS ||--o{ PROCESSING_RECORDS : records
  USERS ||--o{ EDUCATIONAL_ARTICLES : creates
  USERS ||--o{ EDUCATIONAL_ARTICLES : updates
  USERS {
    text id PK
    text email
    text role
    text created_at
  }
  SUBMISSIONS {
    text id PK
    text user_id FK
    text category
    integer quantity
    real estimated_weight_kg
    text status
    integer version
  }
  CENTERS {
    text id PK
    text owner_id FK
    text kind
    text status
  }
  ASSIGNMENTS {
    text id PK
    text submission_id FK
    text center_id FK
    text stage
    text status
  }
  PROCESSING_RECORDS {
    text id PK
    text submission_id FK
    text assignment_id FK
    real measured_weight_kg
    real reused_kg
    real refurbished_kg
    real recycled_kg
    real disposed_kg
  }
  CATEGORIES {
    text id PK
    text name
    integer active
  }
  EDUCATIONAL_ARTICLES {
    text id PK
    text slug UK
    text title
    text body
    text sources
    integer published
    text created_by FK
    text updated_by FK
  }
```

## Entities and decisions

| Table | Purpose and important rules |
| --- | --- |
| `users` | Stable platform identity, profile, role, timestamps. Role CHECK limits values. Email is indexed, not the durable identity key. No password or recovery token is stored. |
| `categories` | Durable custom category definitions and built-in overrides, with stable key, display name, and active flag. The server merges these rows with eight built-in metadata definitions. Disablement blocks future requests/applications without deleting historical category keys. |
| `educational_articles` | Durable custom articles and overrides of seven built-in guides. Unique slug; creator/updater foreign keys; timestamps; reading time 1–60; publication boolean; JSON body/source arrays with bounded lengths. Unpublished overrides can hide a built-in guide from the public library. |
| `centers` | Collection and recycling organizations in one table, distinguished by kind. One owner can have multiple applications. Status is pending/approved/rejected. Capacity cannot be negative. |
| `submissions` | Request details, private address, declared weight, delivery preference, status, version, timestamps. Quantity is 1–1000; declared weight is positive. Owner and lifecycle queries are indexed. |
| `assignments` | Explicit collection/recycling stage, organization, creator, status, note, timestamps. Partial unique index prevents more than one pending/accepted assignment for the same request and stage. |
| `submission_images` | Private object key, MIME, size, request link, and slot 0–4. Unique request/slot and object key enforce a maximum five attachments. File bytes remain in R2. |
| `processing_records` | One terminal record per submission and assignment. Measured input, outcome masses, reused/refurbished device counts, responsible actor, note, time. |
| `notifications` | User-owned event messages and optional request reference; read status is separate from creation time. |
| `audit_logs` | Actor, action, entity identifier/type, bounded detail, timestamp. Operational history is retained rather than replaced by hard deletes. |
| `rate_limits` | Server-side request-window counters. Retention/cleanup should be reviewed before sustained deployment. |

Foreign keys use restrictive deletion so deleting an account or organization cannot silently erase custody or treatment records. The initial API favors state changes over destructive deletion. Cross-table rules, such as approved organization/category suitability and recovered device counts not exceeding submitted quantity, are enforced by the server in addition to SQL constraints.

## Normalization and deliberate tradeoffs

Users, requests, assignments, images, processing records, notifications, and audit events are separate entities. Collection and recycling profiles share attributes, so a kind discriminator avoids duplicate tables. Accepted category keys are stored as a validated JSON list on an organization; this is a deliberate small-domain convenience rather than a fully normalized many-to-many relation. If category-level facility analytics grows, migrate to a `center_categories` junction table.

Categories are stable reference keys rather than a submission foreign key. Untouched built-in metadata need not have a database row, so API lookup and guarded enablement checks enforce category meaning. Administrators can create categories, edit labels, or disable new use; historical requests retain their key and processing remains possible. Moving all reference definitions into a migration-managed registry would permit a future foreign key. The current design does not claim full third-normal-form purity across JSON category membership and metadata overlays.

Article paragraphs and source links are stored as validated JSON arrays within an editorial document aggregate. SQL checks valid JSON arrays and their cardinalities; the server checks text bounds, HTTPS sources, and credentials in URLs. The seven built-in guides are versioned source metadata. An edit stores an override under the built-in ID, preserving its immutable slug; a custom guide's ID is its slug. This is a current-state content store with audit events, not a revision-history or multistage editorial system.

## Integrity and mass balance

Processing weights use kilograms. All outcome masses are nonnegative, measured input is positive, and their sum must balance input within 0.01 kg at the API. SQL permits a difference below 0.011 kg to accommodate decimal floating-point representation. Reused and refurbished unit counts are nonnegative and their sum may not exceed the request quantity. Device counts and mass are separate measures.

The submission version supports guarded state transitions. A new random `mutation_token` on a successful compare-and-set update gates dependent audit, notification, assignment, and processing writes inside the same D1 batch. This prevents stale contenders from recording dependent side effects. Mutable organization approval and owner-role preconditions are repeated in guarded writes; administrative changes also guard active work and preservation of an administrator. The SQLite-backed suite exercises competing assignments and role/approval races; this is not a claim of production distributed-load verification.

Category enablement is repeated inside new-submission and facility-application writes, so deactivation between validation and persistence cannot create work using a disabled key. Row-limit checks on stored categories/articles are guarded in the insert. Editorial saves retain their creator and update the responsible updater/time; audit records identify create/update and draft/published state.

## Migration practice

Generate migrations with `npm run db:generate` from `platform/`, inspect SQL and Drizzle metadata, then apply each unapplied migration once to the correct local database. Never rewrite applied migration history or place demonstration users/centers in schema migrations. See DEPLOYMENT.md for commands and TEST_RESULTS.md for executed database checks.

`0000_nice_captain_britain.sql` contains the original core schema. The appended schema-only `0001_condemned_maverick.sql` adds educational articles and indexes; it does not rewrite the applied baseline or seed operational activity. Both were applied locally, and the migration helper subsequently reported no pending migrations.
