# Executed verification

## Current local release review — 13 November 2026

All dates use Asia/Dhaka. This current section supersedes the November 6 closed-browser observation limit. The earlier record is retained below with its original dates and narrower scope; its former “final” labels do not describe the current release.

Current native environment: **Windows 10 IoT Enterprise LTSC 2021 x64, build 19044**, PowerShell, and selected **Node.js 24.22.3 win-x64**. React, React DOM, and React Server Components are pinned to **19.2.9**. No Windows 11 environment, second physical computer, clean installation, or universal Windows 10 compatibility is inferred.

### Application, source, and security gates

| Check | Executed result | Evidence scope |
| --- | --- | --- |
| Application API/domain/client suite | **39/39 passed** under Node 24.22.3 | `node --test tests/security.test.mjs tests/api-client.test.mjs` from `platform/`, corresponding to its `npm test` script. Includes 33 domain/API/database cases and six client transport cases. |
| Full TypeScript check | **Passed** | `npm run typecheck`; final post-refinement application state with React/DOM/RSC 19.2.9. |
| Full configured application lint | **Passed** | `npm run lint`; includes the current application/UI changes. No disabled type checks or weakened business assertions were used to obtain the pass. |
| Production app build | **Passed 12 November** after the final UI and React/DOM/RSC patch | `npm run build`; compiled Worker/client output. Later portable helper/documentation work requires its separate source/runtime acceptance and final packaging fingerprints. |
| Portable filesystem/session suite | **8/8 passed** under Node 24.22.3 | `node --test tests/portable-path-session.test.mjs` from the repository root; actual Windows junctions/hardlinks and delayed session-write interleaving. |
| Shared component server rendering | **10/10 assertions passed** | Separate labels/hints/required semantics, select names, nested file control, grouped controls, unique busy-dialog IDs, actual initial zero/0.001 values, loading status, and five-stage scene disclosure; no React warnings in the final check. |
| Scoped UI/motion/scene lint and CSS syntax | **Passed** | Targeted ESLint and a PostCSS parse were executed during refinement, in addition to the full configured app lint above. |
| Production-only dependency audit | **Zero reported findings** | A bounded audit view, not proof that the compiled graph is covered by production classification. |
| Broader post-patch dependency audit | **0 critical, 0 high; 16 moderate and 3 low development-graph findings remain** | The compiled RSC dependency had been classified as development-only; it was explicitly patched to 19.2.9 rather than relying on a clean production-only audit. Counts are a recorded audit result, not a timeless security guarantee. |

The app tests use the real handler/schema with isolated SQLite and an in-memory R2-compatible adapter. They cover authorization/ownership, validation, search/pagination, actual-record analytics, cancellation, assignment/processing, mass balance, images, notifications, throttling, concurrency, taxonomy, and draft/publication boundaries. The six API-client cases cover transport/error handling. The eight portable path/session cases cover canonical boundaries, data-root/nested junction rejection, hardlinked database protection, additive restored folders, selected-root aliases, durable logout ordering across restart, and recovery after a failed session write.

### Current browser and responsive evidence

The primary agent inspected the actual rendered application and exercised its controls. Current local previews were the development endpoint on port 5173 and the separately running built portable gateway on port 4317; these are local processes, not hosted deployments. A Vite virtual-module loading failure was observed in one in-app development-browser path. The built local gateway hydrated and supplied the rendered interaction evidence below; no repair of that particular dev transport is inferred from an HTTP 200 response.

| Journey or layout | Observed result |
| --- | --- |
| Nine-view DOM overflow matrix | Home, centers, learning, impact, dashboard, submissions, operations, administration, and settings checked at **360/390/430/768/1024/1366/1920 px** without unintended horizontal overflow. This matrix is a DOM containment check, not a screenshot at every view/width pair or a formal accessibility audit. |
| Rendered composition | Public home/centers/learning/impact, dashboard, submission form/tables, administration, account settings, and operations were inspected. Existing forest/lime identity and operational workflows were preserved. |
| Local sign-in | The local development/portable inspection flows worked. The portable gateway uses its explicit offline administrator; this does not test a real hosted provider session. |
| Device submission | The three form steps and submission interaction worked against the application backend. Verification fixtures are synthetic evidence, not real collection activity. |
| Profile | Profile editing/saving worked. |
| Educational content | Guide search, opening/reading a guide, Escape dismissal, and focus return worked. |
| Responsive navigation | Mobile menu opening made background content inert; Escape closed it and restored focus. |
| Dialog behavior | Escape/focus-return behavior and the shared field/dialog refinements were exercised in the rendered UI. Saving guards remain server/form state rather than decorative success feedback. |
| Charts | Real time-range/measurement/month controls were exercised. Values come from records, with explicit empty states when no data exist. |
| Architectural ecosystem | Stage selection and explanatory updates, overview/focus controls, and optional connection tracing were exercised. The scene remains explicitly illustrative, with no facility or performance claim. |

Implemented reduced-motion fallbacks and accessible semantics are present, but the supplied current browser record does not establish a formal WCAG assessment, representative device frame-rate benchmark, or every operating-system motion-preference combination. No blanket zero-network-error/zero-console-warning claim is made for every environment. Handled negative validation responses are not silent success.

### Portable runtime and data evidence

The portable wrapper runs the actual compiled Worker/client app with local persistent D1/R2-compatible storage and a loopback-only local identity boundary. It does not copy the original development database or private environment into a fresh portable dataset.

| Check | Current executed result | Remaining boundary |
| --- | --- | --- |
| Native compiled application and assets | **Passed in the final combined suite** | Actual Miniflare/Workerd serving, client asset availability, anonymous/forged identity denial, local administrator sign-in, Host/Origin boundaries. This is not a relocated ZIP test. |
| Native lifecycle/images/sessions/restart | **Passed in the final combined suite** | Actual API collection/processing, rejected invalid mass, private image bytes, notification/record/session persistence, and logout across restart. Uses isolated synthetic fixtures. |
| Native migration ledger | **Passed in the final combined suite** | Once-only migration application, checksums, and transactional rollback of a deliberately failed test-copy migration. Source migrations are not modified by the test. |
| Stopped backup/restore and separate demo | **Passed in the final combined suite** | Additive restoration and local DB/R2/session integrity were exercised; explicit simulated demo remains separate from live. Existing originals are preserved. |
| Final combined portable suite | **16/16 passed; zero failures/skips, 13.86 seconds** | Executed from the repository root: `tmp/release-cache/node-24.22.3/node-v24.22.3-win-x64/node.exe --test tests/portable-runtime.test.mjs tests/portable-path-session.test.mjs`. Eight path/session plus eight native runtime/CLI cases; log: `tmp/portable-final-tests.log`. Together with 39 app cases, **55 tests passed**. |

The final eight native/runtime/CLI cases also exercised operation-lock exclusion/recovery/metadata-write failure, unrelated-listener shutdown safety without arbitrary PID termination, outbound network denial with zero observer requests, and CLI startup from an unrelated working directory with an empty PATH. A workerd restrictPeers error emitted by the deliberate outbound-denial case is expected test evidence, not an unhandled application failure. Generic Node ESLint passed on ten runtime/test files with zero errors/warnings. The running 4317 preview was visibly labelled SIMULATED DEMO, including its impact totals; its synthetic values are not real operating results. Source review identified and corrected overlapping session persistence, unsafe linked data paths, stale runtime-lock recovery, stopped-operation/startup concurrency, and stale dataset selection. Shared locks now cover stopped-only operations; authoritative selection is read under startup locking. Local admin identity is not accepted from caller-supplied identity headers. These controls do not establish a hardened public authentication service.

### Release artifact gate and unexecuted scopes

At this documentation checkpoint, **creation of the final Development/Portable folders and ZIP, archive exclusion scan, minimal runtime closure audit, relocated/extracted-copy launch, extracted data persistence/offline acceptance, and final sizes/hash/path record remain pending**. The source-native tests above cannot be relabelled as those artifact checks.

The packager requires final successful tests/typecheck/lint/build/portable-runtime evidence, matching source/build fingerprints, a checksum-verified official Node archive, required runtime/native license notices, and absent output targets. Documentation must be frozen before collecting those fingerprints. The primary agent's final release report records the actual artifact outcome separately.

Also outside the current evidence:

- Real hosted provider authentication, hosted production D1/R2, publication, source commit/push, and deployment. The active directive is local-only.
- A tested Windows 11 computer, clean Windows installation, independent physical second PC, or all Windows editions/architectures. Microsoft Visual C++ v14 x64 prerequisites still need to be present; no prerequisite-free machine claim is made.
- External penetration testing, formal WCAG conformance, representative load/availability benchmarks, encrypted-backup/disaster-recovery certification, regulatory/privacy certification, field operator pilots, or independently measured environmental benefits.

The dated historical record follows unchanged in substance. Its cleaned zero-state figures and then-open browser limitation apply to that earlier checkpoint, not to the current contents of every development or test dataset.

## Historical record — 5–6 November 2026

Validation window: 5–6 November 2026; final review: 6 November 2026 (Asia/Dhaka). Environment: Windows PowerShell, Node.js 24.13.1, npm 11.8.0. Results below come from the team's actual executions. Isolated API tests, local browser behavior, built Worker HTTP checks, and hosted behavior are separate evidence scopes.

### Commands and results

Commands run from `platform/` unless noted.

| Check | Actual outcome | Scope and remaining verification |
| --- | --- | --- |
| Locked dependency installation through the Sites installer | Passed | Installed the declared lockfile dependencies. Installation is not a vulnerability audit. |
| `npm test` | Passed: 33/33 tests, exit 0 | Rerun after the final focus-scheduling change. Actual handler with migration-created SQLite and an R2-compatible in-memory adapter; includes concurrency/content tests. |
| `npm run typecheck` | Passed, exit 0 | `tsc --noEmit` passed after the final focus-scheduling change. |
| `npm run lint` | Passed, exit 0: zero errors/warnings | Final full lint rerun completed successfully after the focus-scheduling change. The earlier CSV-link warning was resolved. |
| `npm run build` | Passed, exit 0 | Final production Worker build passed after content, sidebar, headers, and the `requestAnimationFrame` focus adjustment. |
| `npm run db:migrate` | Passed | Core `0000` and article `0001` migrations applied locally; later runs reported no pending migrations. |
| `npm run dev` and local HTTP readiness | Passed | Local server served `http://127.0.0.1:5173`; homepage returned HTTP 200. |
| Built Worker preview (`npm start`, port 5174) | Passed | Started after required sandbox escalation. Local production-bundle HTTP checks passed; this is not a hosted deployment. |
| Article catalog validation | Passed | Seven unique article slugs; nonempty titles/bodies/source lists and HTTPS source URLs. This is structural validation, not an independent editorial review. |

Final tests, type checking, lint, and build include the small final focus-scheduling change. The browser verification limit below concerns fresh post-cleanup inspection and automatic focus on opening, not an unimplemented core workflow.

### Automated behavior covered

The 33 named cases in `platform/tests/security.test.mjs` cover:

- Anonymous/forged-identity denial, default consumer role, allowlisted administrator bootstrap, and forbidden role escalation.
- Cross-origin writes, bounded malformed input, SQL-like search treated as data, pagination limits, and cross-user submission privacy.
- Zero-state and scoped dashboard accuracy, pending-organization visibility, assignment ownership and transition guards, cancellation, rejection/reassignment, and balanced measured processing recorded once.
- Private image MIME/signature/size/count checks and retrieval authorization; notification ownership; persisted per-user write throttling; public aggregate privacy; database foreign-key/role constraints.
- Competing assignments, facility suspension versus assignment creation, stale facility approval, operator demotion versus new work, concurrent administrator demotions, and redaction of public facility owner identifiers.
- Administrator-only taxonomy/editorial writes, metadata without operational seeds, disabled-category history preservation, custom categories, private drafts, publication/unpublication, built-in overrides, immutable slugs, bounded text, HTTPS sources without credentials, and category-deactivation races without orphan side effects.

Fixtures use invented test identities and are isolated in fresh test databases. The object adapter checks the application's R2 interaction contract; this does **not** claim live Cloudflare R2 service verification or a malware scan.

### Local browser evidence

Completed through CUA against the local portable development server:

| Journey/check | Observed outcome |
| --- | --- |
| Local mock sign-in | Signed in as the starter's Seedy development identity, with administrator access provided by ignored local `.dev.vars`. This is not a test of real hosted ChatGPT authentication. |
| Submission and collection | Submitted through all three form steps, applied for/approved a synthetic collection facility, assigned and accepted work, then recorded collection. |
| Recycler workflow | Applied for/approved a synthetic recycler, assigned/accepted work, started processing, and completed a balanced outcome. |
| Mass validation | 0.9 kg allocation against 1 kg input was rejected with visible validation. A balanced 0.8 kg material recovery + 0.2 kg disposal record completed successfully. |
| Dashboard and request detail | During the synthetic journey, dashboard totals were 1 request, 0 active requests, and 1 kg processed; detail displayed the immutable measured outcome. These were QA values, not real recovery results. |
| Category editor | A browser-created custom category appeared in new-submission choices. |
| Article editor and privacy | A custom draft was absent from the learning hub; publishing made it visible and searchable. |
| Responsive layout | Inspected widths 1440px and 390px. Corrected observed horizontal overflow; document/main width was 375px within the 390px viewport. Closed navigation was hidden. |
| Mobile navigation | Open navigation made background content inert. Escape closed it and returned focus to Open navigation. Automatic focus movement on opening remains unconfirmed. |
| Console/network observations | Initial snapshot contained no unexpected warnings/errors. The negative mass test intentionally produced a handled HTTP 422. No fresh final console sweep is claimed. |

Browser workflows used the local administrator, which can act across stages. Distinct consumer/operator permissions were tested by isolated API identities, not a hosted multi-account browser pilot.

### Built Worker HTTP checks and cleanup

Local production-bundle requests returned HTTP 200 for `/`, anonymous `/api/me` (`user:null`), `/api/categories`, `/api/articles`, and `/api/impact`. Observed headers were `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and partial CSP `object-src 'none'; base-uri 'self'; form-action 'self'`. This is not a full nonce-based script policy or hosted-proxy verification.

A guarded local SQLite cleanup removed exact browser fixtures: 1 submission, 2 facilities, 2 assignments, 1 processing record, 1 custom category, 1 custom article, 14 notifications, and 15 audit entries. Operational/custom override counts then returned to zero. The one local Seedy administrator and migration ledger were retained; eight source categories and seven baseline guides were unchanged. `foreign_key_check` returned no violations. Browser QA created no image objects.

Final native HTTP checks confirmed the cleaned state: 0 requests, 0 processed kg, 0 centers, 7 baseline guides, and 8 categories, all with successful responses. These results verify clean database-derived outputs without fictional activity.

### Remaining observation limit

The browser automation transport closed during resumed final review. Fresh tab acquisition and reset recovery also failed, and the CUA segment was closed with its completion summary. Consequently, no fresh final screenshot, post-cleanup browser reinspection, final console sweep, or automatic focus-on-opening result is claimed. Earlier observed workflows/layout checks remain valid; native HTTP verified the cleaned state, and final tests/typecheck/build include the small later focus-scheduling change.

### Unexecuted scopes and limits

- No Site registration, source commit/push, hosting deployment, hosted provider sign-in, production D1 migration, or live R2 service check was performed. The directive prohibits commits/pushes without authorization, and Sites publication requires them.
- No representative load benchmark, external penetration test, formal WCAG 2.2 AA audit, disaster-recovery test, device-sanitization certification, regulatory compliance audit, or real-world operator pilot was performed.
- Passing local tests does not establish a production SLA, scientific environmental benefit, or national adoption/recycling rate.

See QA_REVIEW.md for reviewed trust boundaries, SRS.md for named test-case traceability, and KNOWN_ISSUES.md for remaining functionality/governance work.



