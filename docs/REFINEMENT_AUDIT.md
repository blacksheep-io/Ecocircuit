# Refinement audit

Audit date: 6 November 2026 (Asia/Dhaka). This is the read-only baseline review for the final refinement directive, performed before this agent edited application code. The audit remains a record of findings; completion evidence belongs in REFINEMENT_ROADMAP.md and the final verification record.

## Repository and working foundation

The existing product is a functioning full-stack application, not an empty starter. Preserve its Vinext/React/TypeScript Worker architecture, D1/SQLite schema and migrations, private R2 image boundary, platform identity integration, and guarded domain workflows. The repository has no commits; README, documentation, and `platform/` are untracked user-authorized work. No commit, push, reset, or destructive database operation is authorized by this refinement request.

The reviewed source includes all nine product views (`/`, `/dashboard`, `/submissions`, `/centers`, `/impact`, `/learn`, `/operations`, `/admin`, `/settings`), shared UI/forms, data views, content administration, API client/handler/contracts, identity adapter, schema/migrations, Worker configuration, and retained execution/migration helpers. No AGENTS.md was found in the workspace inventory.

The immediately preceding verification established 33 passing API/database tests, full type checking, warning-free lint, a production build, local migration idempotence, and successful built Worker HTTP/security-header checks. Tests use actual SQLite queries/migrations and a memory object adapter. Previous browser work completed a synthetic submission-to-processing journey, mass validation, taxonomy creation, draft/publication behavior, and selected desktop/mobile checks. Those results are baseline evidence; refinements and dependency changes require new checks.

The local database was deliberately left clean after exact synthetic-fixture cleanup: zero operational/custom-content override records, one local mock administrator, an intact migration ledger, eight built-in category definitions, and seven baseline guides. These reference definitions are not operational seed statistics. Preserve the current database and any newly entered user records; do not reset it for visual testing.

## Launch and preview

`npm run dev` starts the integrated Vinext frontend/API with local D1/R2 emulation. A separate backend/database daemon is not required by this architecture. `npm run build` produces the Worker, `npm start` previews that bundle, and `npm run db:migrate` applies only pending local migrations. Node.js 24 is the declared runtime.

Previously verified loopback ports were 5173 for development and 5174 for the built preview. Recheck the actual current process and HTTP response before presenting an active URL. The user-visible live preview is the first refinement priority, and the authorized development server should remain running for inspection.

At this resumed task's start, CUA transport remained closed after fresh-tab/reset attempts. The purpose-built preview-opening action also hung and was terminated. The primary agent is pursuing a visible native-browser fallback. These are tool-connection observations, not evidence that the application cannot run. Do not claim a visible preview, fresh screenshot, browser console pass, or responsive measurement until actually observed.

## Actionable source findings

| Priority | Finding and evidence | Improvement and acceptance |
| --- | --- | --- |
| P1 | `components/ecocircuit.tsx` ignores several rejected `Promise.allSettled` resources: impact, category/library reads, notifications, assignments, and administrator data can fail without a useful scoped error. | Preserve successful data, surface affected-resource failures, and provide a meaningful retry. Failure must not be presented as a valid empty directory/library or zero operational result. |
| P1 | Debounced submission search cancels its timer but does not cancel/ignore an already-running request. An earlier response can replace a later query's results. | Use AbortController or a request-generation guard; verify fast search/filter/page changes cannot display stale results or clear a newer loading state. |
| P1 | Shared `Modal` uses native `onCancel={onClose}`. A callback that refuses closure while saving does not cancel the browser's native Escape default. The title ID is also shared across instances, and descriptions are not explicitly associated. | Prevent native cancellation before applying the close policy, use unique title/description IDs, preserve keyboard focus and native dialog behavior, and test Escape during pending writes. |
| P2 | Form/UI bounds differ from API limits. For example, processing allows 1,000,000 kg in the UI while the API caps 100,000; submission UI begins at 0.01 kg while the API accepts 0.001. Form hints and aggregate errors are not explicitly linked to inputs. | Align meaningful field constraints, preserve server validation, associate hints/errors, and announce step/busy feedback. Avoid masking server errors or silently losing a saved request when optional photos fail. |
| P2 | The catch-all page takes only the first URL segment, so extra segments can display a known view. Client navigation changes history and view without a corresponding per-view title/main-focus update. Some public/management navigation lacks consistent current-state semantics. | Validate supported paths, handle invalid nested routes, synchronize title/focus on route/history navigation, and expose navigation state consistently. |
| P2 | Some resource-dependent actions have weak fallbacks. The preparation-guide button can resolve to `null` when the public library is unavailable/empty; category cards open a generic submission rather than carrying the selected choice. | Give every control an available outcome, including a clear fallback or unavailable state; carry category intent when a category-specific CTA starts a request. |
| P2 | Motion is largely a spinner, color transitions, sidebar translation, and chart-height transition. There is no coherent entrance/reveal/modal/step system; the chart transition changes layout height. | Add restrained transform/opacity motion tied to navigation, disclosure, validation, and actual data changes. Keep initial content useful, use reduced-motion alternatives, avoid invented counters or decorative loading delays. |
| P2 | Some CSS type sizes remain very small, and layout overrides accumulate across media blocks. Prior browser review covered 1440/390 rather than the complete requested matrix. | Inspect typography, cards, admin tables, navigation, and long modals at all seven requested widths. Change the existing design system coherently instead of replacing stable modules. |

Native dialog usage, visible focus styling, labelled principal search controls, accessible aggregate chart descriptions, table containers, server-side authorization, and reduced-motion CSS are useful existing decisions to preserve. This review is not a formal WCAG audit.

## Security and dependencies

The backend already validates request bodies, role/object scope, workflow state, image signatures/count/size, mass balance, current category enablement, and competing administrative writes. Preserve those controls while improving UI feedback. No credential, environment secret value, or private user record was printed during this audit.

The parallel QA assessment reported six production dependency advisories at the refinement baseline, including critical/high findings affecting the retained Next/Zod/sharp/source-map dependency graph. The observed manifest initially declared Next 16.3.4. The QA agent owns targeted remediation and lockfile consistency. This audit does not claim the findings resolved: record the actual post-update audit and rerun tests/types/lint/build before closing that work.

## Machine-specific path scan

A bounded `rg` scan searched operational source/config/helpers for drive-letter paths, personal-home paths, and the current user's name, excluding dependencies, built output, local state, lockfile bulk, and secret files. No personal absolute filesystem paths were found in application source or authored project documents. The filename-only generated-state scan found matches in:

- `.vinext/dev/lock.json` — local dev process state.
- `.sites-runtime/npm-production-tree.json` — generated package/runtime assessment output.
- `.sites-runtime/wrangler-migrations.json` — generated migration configuration computed from the checkout.

These files are ignored checkout-local state. Runtime helpers resolve paths from the selected project directory; deployment/source packaging must continue excluding this generated state. A generated absolute path is not a reason to rewrite portable source or expose its contents.

## Verification still required for this increment

Restore an actually visible live preview; inspect every product view; exercise affected forms/errors/navigation and reduced motion; verify 360, 390, 430, 768, 1024, 1366, and 1920px layouts; inspect console/network results; rerun security/dependency checks and production gates. Preserve honest zero states and database data. The primary agent is implementing these refinements; this audit is not the delivery endpoint.
