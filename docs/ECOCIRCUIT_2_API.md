# EcoCircuit 2.0 API contract

The existing `/api` entry point and response envelope remain in use. This document describes the implemented source contract in `lib/traceability.ts` and `lib/trace-contracts.ts`. Executed API/browser verification belongs in the final handover; the table is not itself a passing test result.

JSON success responses use `{ "data": ... }`. Errors use `{ "error": { "code": "...", "message": "...", "fields": { ... } } }`, with field feedback where available. Every listed response disables caching. Browser writes must originate from the application origin; the existing authenticated-user write throttle also applies. Domain writes repeat mutable role, assignment, approval and stage predicates inside the atomic database operation.

## New feature and endpoint table

All paths below include the `/api` prefix. `submissionId` remains the original existing submission identifier; that submission is the independently tracked batch.

| Feature | Method and path | Body/query | Server access and response |
| --- | --- | --- | --- |
| Private batch journey | `GET /api/submissions/:submissionId/trace` | Optional `deviceId`, `page`, `limit` | Existing submission authorization. Returns `PrivateTrace` with batch identity, private submission, optional individual identities, timeline, facilities and capability flags. |
| Public sharing | `PATCH /api/submissions/:submissionId/trace` | JSON `{publicEnabled: boolean}` | Batch owner or current administrator only. Defaults off. Returns the selected boolean; disabling also prevents public resolution of this batch's device tokens. |
| Optional individual identity | `POST /api/submissions/:submissionId/devices` | JSON `label`, optional `serialNumber` | Owner before collection, administrator for a non-cancelled batch, or eligible handling staff. Database count guard prevents adding more identities than submitted units. Returns the persisted identity, opaque token and private serial metadata; `201`. |
| Lifecycle fact | `POST /api/submissions/:submissionId/events` | JSON `kind`, `note`, optional `deviceId`, `facilityId`, `occurredAt` | Authorized staff/admin; current stage, assignment and facility checks apply. Device must belong to the batch. Returns persisted event ID/kind/times; `201`. Actor and recorded time are assigned on the server. |
| Evidence upload | `POST /api/trace/events/:eventId/evidence` | Raw JPEG/PNG/WebP body with matching `Content-Type` | Responsible event staff member or administrator, with current stage/assignment permission. Up to five evidence images per event, each at most 5 MiB. Returns private evidence URL and metadata; `201`. A failed metadata write removes the just-uploaded object. |
| Evidence retrieval | `GET /api/trace/evidence/:evidenceId` | None | Authenticated and authorized for the parent submission. Streams private image bytes with restrictive content headers. Sharing a batch publicly does not make this URL public. |
| QR/token resolution | `GET /api/track/:token` | Optional `page`, `limit` | Accepts only a 64-character lowercase hexadecimal batch/device token. Authorized users receive `PrivateTrace`; everyone else receives `PublicTrace` only while the batch explicitly permits public sharing. Otherwise returns `404`. |

The manual lifecycle event kinds are `transport`, `received`, `inspection`, `decision`, and `destination`. These supplement existing guarded assignment/processing transitions; recording a decision note neither changes a batch state nor manufactures a measured recovery outcome.

## Lifecycle write rules

| Event kind | Eligible batch state | Operational assignment |
| --- | --- | --- |
| `transport` | `assigned` or `collected` | Accepted collection assignment. |
| `received`, `inspection`, `decision` | `collected` or `processing` | Accepted recycling assignment. |
| `destination` | `completed` | Accepted/completed recycling assignment. |

Non-administrators must handle the appropriate stage through their own approved facility and matching current `collector`/`recycler` role. An administrator may record an event without attaching a facility; when a facility is supplied, it must be an approved assigned facility for that stage. Existing notes/evidence remain readable to authorized users after the write stage ends, while adding evidence requires current write permission.

`occurredAt` records the staff-supplied actual event time, normalized to an ISO timestamp, or defaults to server time when omitted. It cannot predate submission or be materially in the future. `recordedAt` always records the server write time. Notes are private text, not automatically verified inspection results.

## Private and public DTOs

`PrivateTrace` includes:

- `scope: "private"`; `batch` with original submission ID, human-readable code, opaque QR token, sharing flag and identity creation time.
- The existing authorized `Submission`; `devices` with ID, batch ID, label, private serial, creator/time and QR token; optional `selectedDeviceId`.
- Paginated events with private notes, responsible staff/facility display names, status snapshot, event/recorded time, provenance and authorized evidence links.
- Eligible facilities and `permissions` for sharing, device creation and event recording. These flags are UI guidance; writes independently enforce permissions.

`PublicTrace` is built from an explicit whitelist: `scope`, `batchCode`, current batch `status`, category, quantity, whether the token represents an individually tracked device, paginated events and pagination metadata. Its event rows contain only controlled `kind`/`label`, `occurredAt` and provenance. It excludes submission/device/account IDs, private titles/labels, addresses, contact details, personnel, serial numbers, notes, evidence IDs/URLs and object keys. The device result reflects that device's selected journey within its batch; it does not claim an independent measured processing outcome.

Recorded manual facts have `provenance: "recorded"`. Original persisted transition audit entries have `"audit"`. A legacy submission without its original creation audit can show a `"legacy"` registration entry from the existing submission timestamp, without inventing a responsible actor. The source distinguishes these; migration `0002` does not backfill fictional inspections or destinations.

Journey pagination accepts integer `page` from 1–10000 and `limit` from 1–50 (default 1/20). Optional device filtering retains applicable batch events and the selected device's records. Device identity lists are bounded by the existing submission quantity limit of 1000.

## Existing APIs and failures

Existing submission creation/detail/cancellation, assignment actions, processing, centers, profiles, administration, editorial/taxonomy, notifications, impact/dashboard and aggregate CSV routes remain available. Their existing payloads are not replaced with a new monolithic endpoint. A successful new submission now also acquires its private batch identity through the database trigger.

Typical failures are `401` when sign-in is required, `403` for forbidden roles or origin, `404` for hidden/missing resources and inactive public sharing, `409` for lifecycle/concurrency/count conflicts, `413` for oversized uploads, `415` for unsupported content type, `422` for invalid fields, `429` for the existing write throttle, and `503` when required storage bindings are unavailable. Read permission never implicitly authorizes a lifecycle write or upload.

Inventory adjustments, repair work orders, organization membership/isolation, map coordinates/geolocation, marketplace reservations and model-assisted classification do not yet have implemented endpoints in this increment. No payment or paid AI service is introduced.
