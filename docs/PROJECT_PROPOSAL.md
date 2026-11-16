# EcoCircuit — project proposal

## Problem and intended users

People and institutions need a practical, accountable route for unwanted electronics. Collection operators need understandable requests and handover records. Recyclers need an assigned queue and a way to record treatment outcomes. Administrators need control over access and applications. Researchers need well-defined operational data rather than unsupported environmental claims.

EcoCircuit connects these participants through a single application. Its tagline is **Closing the Loop. Building a Sustainable Future.** The first implementation targets a Bangladesh context through district-based discovery and documented operator review, while keeping the data model adaptable to other regions.

## Scope and value

The product joins a request to a responsible organization, an explicit collection state, and a recorded processing outcome. It supports device categories, condition and quantity, private location information, pickup/drop-off preference, images, notifications, and role-specific operations. Operational statistics come from persisted records; an empty database produces honest empty states.

The public education hub explains preparation, data privacy, reuse, battery safety, and measurement. Administrators manage device categories and sourced draft/published articles through durable database records, including overrides of baseline guides. This editorial/reference content is distinct from operational data. Organizations must not be invented or described as verified real-world partners.

## Delivery and feasibility

A modular monolith reduces deployment and maintenance overhead. The Sites-supported React/TypeScript application runs on Cloudflare Workers, with D1 relational storage and R2 object storage. Hosted identity is delegated to the platform. This avoids storing user passwords or building an unreviewed recovery/email system.

The repository began empty. The first delivery is an engineering foundation with a working core workflow and explicit gaps, not a claim of a field-tested national waste service. Deployment, live organizational onboarding, retention governance, and independent security review are release activities with their own evidence requirements.

## Evaluation

Evaluate authorization correctness, lifecycle validity, database integrity, outcome mass consistency, critical journey success, accessible interaction, and reproducible setup. Research questions can examine completion rates, turnaround times, category mix, and collection coverage. No user study, emissions saving, performance benchmark, or deployment success is claimed unless actually measured.

## Boundaries

EcoCircuit is not a government licensing service, hazardous-material transport service, data-erasure certification service, marketplace, or trained prediction model. Platform approval does not establish regulatory compliance. Environmental benefit estimation needs independent factors and a documented counterfactual before it is introduced.

See SRS.md for acceptance criteria, DEVELOPMENT_ROADMAP.md for delivery status, and TEST_RESULTS.md for executed evidence.
