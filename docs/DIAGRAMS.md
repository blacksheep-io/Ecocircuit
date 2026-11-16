# Additional domain diagrams

SYSTEM_ARCHITECTURE.md contains architecture, lifecycle, and sequence diagrams. DATABASE_DESIGN.md contains the ER diagram. These views show user activity and data movement without introducing additional services.

## Submission activity

```mermaid
flowchart TD
  Start([Prepare device]) --> Privacy[Back up and remove personal data]
  Privacy --> Hazard{Damaged or hazardous battery?}
  Hazard -->|Yes| Specialist[Contact manufacturer or specialist before ordinary handover]
  Hazard -->|No| Form[Enter request and optional photographs]
  Specialist --> Assess[Agree a suitable route before proceeding]
  Assess --> Form
  Form --> Valid{Server validation passes?}
  Valid -->|No| Correct[Display field error]
  Correct --> Form
  Valid -->|Yes| Save[Persist submission and notification]
  Save --> Assignment[Administrator assigns approved organization]
  Assignment --> Accept{Operator accepts?}
  Accept -->|No| Assignment
  Accept -->|Yes| Collect[Record physical collection]
  Collect --> Recycle[Assign and accept recycling work]
  Recycle --> Process[Record measured processing outcomes]
  Process --> Balance{Mass and device counts valid?}
  Balance -->|No| Process
  Balance -->|Yes| End([Complete request and refresh metrics])
```

## Level-one data flow

```mermaid
flowchart LR
  Consumer[Consumer] -->|Request details and images| P1[Submission API]
  P1 -->|Validated request| Requests[(Submissions and images)]
  P1 -->|Private object bytes| Files[(R2)]
  Admin[Administrator] -->|Application review and assignment| P2[Operations API]
  Organizations[Collection and recycling operators] -->|Acceptance, custody, measured outcomes| P2
  P2 -->|Guarded state changes| Requests
  P2 -->|Assignments and treatment| Records[(Assignments and processing)]
  P1 -->|Event| Events[(Notifications and audit)]
  P2 -->|Event| Events
  Requests -->|Permitted records| P3[Analytics API]
  Records -->|Measured outcomes| P3
  P3 -->|Scoped summary| Consumer
  P3 -->|Operational summary and authorized export| Admin
  Events -->|Owned notifications| Consumer
```

The diagrams summarize implemented responsibilities. Specialist consultation, regulatory authorization, physical treatment, and downstream verification occur outside the software boundary; a diagram arrow does not establish that those real-world activities have occurred.
