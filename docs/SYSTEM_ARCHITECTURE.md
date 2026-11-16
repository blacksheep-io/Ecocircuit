# System architecture

## Structure

EcoCircuit is a modular monolith. A React interface and server API ship together through the Sites-supported Vinext runtime. Worker request handlers use D1 prepared statements and transactional batches. R2 stores private submission photographs. There are no microservices, message brokers, external paid APIs, or embedded prediction services.

```mermaid
flowchart TB
  Browser[Responsive React interface] --> Dispatch[Sites access and hosted identity]
  Dispatch --> App[Vinext application on Cloudflare Workers]
  App --> API[Catch-all API route adapter]
  API --> Domain[Validation, role policy, object scope, lifecycle]
  Domain --> D1[(D1 relational database)]
  Domain --> R2[(Private R2 images)]
  Domain --> Notify[In-app notification records]
  Domain --> Audit[Audit records]
  Content[Seven versioned baseline guides] --> Editorial[Merged published library]
  D1 -->|Editorial overrides and custom guides| Editorial
  Editorial --> App
  App -->|Admin category and article editor| Domain
  Migrations[Drizzle schema and SQL migrations] --> D1
```

## Boundaries

- `platform/app/`: public and authenticated experience; route adapter in `app/api/`.
- `platform/lib/contracts.ts`: shared data types and domain enumerations.
- `platform/lib/api.ts`: portable request handler, validation, authorization, persistence, and workflow orchestration.
- `platform/db/schema.ts` and `platform/drizzle/`: schema declarations and generated schema-only migrations.
- `platform/content/articles.ts`: seven versioned baseline resources and source links; public `/api/articles` merges them with published database overrides/custom guides.
- `platform/components/content-admin.tsx`: category management and sourced draft/publish editor in the administrator Content tab; server APIs protect every write.
- `platform/worker/` and retained starter scripts: runtime and deployment integration.
- `docs/`: requirements, decisions, user guidance, methodology, and release evidence.

The source is small enough for one deployable service. Domain logic remains testable through an injected D1-compatible database interface, without requiring a live hosted account.

Category lookup merges eight built-in definitions with D1 labels/enablement/custom keys. UI forms request current enabled choices from the server rather than relying on a static enumeration. Disabled keys remain readable on historical records. Education and category metadata never contribute to operational impact totals. Publication controls current visibility; revision history and multistage editorial review are separate future capabilities.

## Identity and permission model

Sites dispatch supplies authenticated identity headers. Stable provider user ID is the database key; email is contact/display data. New users receive consumer privileges. The server, not a role selector in the interface, determines permissions. An explicitly configured `ECOCIRCUIT_ADMIN_EMAIL` permits administrator bootstrap. Organization applications remain pending until approved. Local loopback identity simulation belongs to the starter's development profile and must never be treated as production authentication.

## Workflow

```mermaid
stateDiagram-v2
  [*] --> submitted
  submitted --> assigned: administrator creates collection assignment
  assigned --> submitted: operator rejects assignment
  assigned --> collected: accepted collection is recorded
  collected --> processing: accepted recycling assignment starts
  processing --> completed: balanced processing record is saved
  submitted --> cancelled: owner cancels
  assigned --> cancelled: owner cancels before collection
  completed --> [*]
  cancelled --> [*]
```

Assignment status is separate from submission status. A request can have historical rejected/completed assignments while at most one active assignment exists per stage. Collection and recycling stages allow a separate collector and processor to participate.

## Collection-to-processing sequence

```mermaid
sequenceDiagram
  actor C as Consumer
  actor A as Administrator
  actor O as Collection operator
  actor R as Recycler
  participant API
  participant DB as D1
  C->>API: Submit valid device request
  API->>DB: Persist request, notification, audit
  A->>API: Assign approved collection center
  API->>DB: Guard current state and save assignment
  O->>API: Accept, then record collection
  A->>API: Assign approved recycler
  R->>API: Accept, start processing
  R->>API: Save measured input and outcome allocation
  API->>DB: Atomically complete and record outcomes
  C->>API: Read permitted history and dashboard
  API->>DB: Aggregate real records
```

## Operational limits

Hosted dispatch, database provisioning, R2 provisioning, and live access policy are deployment responsibilities. Local tests can establish application behavior but cannot establish provider availability or a production SLA. Source commits and pushes remain prohibited until the user explicitly authorizes them; this also prevents the Sites publication workflow.
