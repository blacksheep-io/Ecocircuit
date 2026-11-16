# Known issues and delivery limits

Current review: **13 November 2026, Asia/Dhaka**. These are explicit verification/scope boundaries, not a claim that an unexecuted check failed. Current evidence in TEST_RESULTS.md supersedes the November 6 browser-transport interruption, which is retained only as history.

## Current release checkpoint

- The refined app's final React/React DOM/RSC 19.2.9 build, full TypeScript check, and configured full lint passed. The application suite passed 39/39 and the combined portable path/session/native-runtime/CLI suite passed 16/16 under Node.js 24.22.3 x64: 55 passing tests in total. The final portable run had zero failures/skips. Generic Node ESLint passed on ten portable/runtime-test files without errors or warnings.
- Current rendered browser review covered all nine views, and DOM overflow was checked at 360/390/430/768/1024/1366/1920 px. Sign-in, submission steps, profile changes, guide search/reading, dialog/menu Escape and focus behavior, chart controls, and isometric scene controls were exercised. The earlier closed browser connection is no longer the current blanket verification blocker.
- A Vite development virtual-module loading failure was observed through one in-app browser path. Rendered acceptance used the built local portable gateway. Do not claim development-browser hydration repaired merely because the source HTTP endpoint or built app works.
- The Development/Portable output folders, ZIP, runtime-closure audit, archive exclusion scan, and relocated extracted-copy acceptance remain pending at this documentation checkpoint. Authored tools and successful source/native tests do not prove delivered artifacts. The primary agent's final release report must record actual results and paths.

## Platform and security boundaries

- Native tests ran on Windows 10 IoT Enterprise LTSC 2021 x64, build 19044, using the selected Node.js 24.22.3 runtime. No Windows 11 machine, independent second physical PC, clean installation, 32-bit Windows, or native ARM64 acceptance is claimed. Workerd's upstream Windows 11 support baseline must remain distinct from the narrower observed Windows 10 result.
- A modern browser, writable extracted directory, and Microsoft Visual C++ v14 x64 runtime libraries are required. A missing prerequisite may require an administrator and network access to install. Do not equate a same-PC relocation test with a prerequisite-free clean-machine test.
- The broader post-React-patch dependency audit reported zero critical/high findings and remaining 16 moderate/3 low development-graph findings. The production-only audit reported zero, but that view omitted the compiled RSC development dependency; it was patched explicitly to 19.2.9. These counts are a bounded audit result, not a guarantee that every compiled/transitive component is vulnerability-free.
- Portable sign-in deliberately uses one local administrator, `admin@ecocircuit.local`, behind a loopback-only gateway. It is suitable for local inspection/demonstration, not public-network authentication. The production identity gateway is separate and is not bypassed by the portable wrapper. The source development integration still has its separate Seedy mock identity.
- Backups contain the complete selected dataset and may include addresses, photos, and session keys. Keep them private. Additive restore and lock guards reduce accidental replacement risk; they are not an encrypted-backup, external security, or disaster-recovery certification.
- Interrupted operation recovery refuses a live or unverified owner. Invalid/ambiguous lock metadata may require maintainer diagnosis; never remove a lock or terminate an unrelated PID just to make a launcher proceed.
- No hosted deployment, provider-authentication acceptance, production D1 migration, or live Cloudflare R2 service check is claimed. The active directive is local-only: no commit, push, publication, or deployment belongs to this release.

## Product scope

- Hosted account identity/recovery is provider-managed. Custom password storage, app-managed email verification, and reset-email delivery are not implemented. The offline portable edition uses the explicitly labelled local account instead.
- Notifications are in-app only; no transactional email provider is configured.
- Category creation/editing/enablement and article drafting/editing/publication are durable. Editorial revision history, diff/revert, multistage approval, scheduled publishing, and delegated editor roles remain future work. HTTPS source validation does not establish factual accuracy.
- An organization has one owner. Team membership, staff invitations, delegation, and multiple simultaneous operator roles need further policy/schema work.
- Embedded maps, distance ranking, pickup appointments, vehicle routing, capacity reservation, and logistics optimization are not implemented. External map-search links are optional network actions rather than a core dependency.
- Arbitrary request editing, account deletion, custody-record deletion, and terminal processing correction/reversal need controlled retention/accountability workflows. Do not edit database files as an ordinary UI repair.
- Administrative/organization lists are bounded snapshots. Full pagination of every resource and reporting beyond the existing aggregate windows need expansion.

## Data and research interpretation

- Fresh live data are not preloaded with fictional organizations, collections, or measured recovery. Separate demo initialization is explicit, labelled simulated, and exercises real APIs without mixing its totals into live data. Existing development data are not imported into portable storage.
- The isometric architecture is an educational illustration, not a real facility, geographic network, automated device diagnosis, or operational metric. Assessment is illustrated as a physical activity, not a separately implemented software status.
- Organization approval is platform review, not a licence, independent certification, or proof of legal compliance. Real onboarding requires external evidence.
- Device sanitization and hazardous handling occur outside this software. A collection record is not a data-erasure certificate. Image type/signature checks are not malware scanning or EXIF removal.
- Request weights are estimates; processing weights are operator records. No trained prediction model or generic carbon/energy/tree conversion is supplied. Recorded outcomes alone do not establish landfill diversion or a lifecycle environmental benefit.
- Instrument accuracy, downstream treatment evidence, missing-data policy, independent field evaluation, representative load/availability tests, formal WCAG conformance, retention governance, and external penetration/privacy/regulatory reviews remain outside current evidence.

See TEST_RESULTS.md for the current and historical scopes, PORTABLE_RELEASE_PLAN.md for the packaging/acceptance gate, and the primary agent's final report for the delivered artifact outcome.

