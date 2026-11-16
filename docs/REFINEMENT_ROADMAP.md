# Refinement execution roadmap

Started 6 November 2026 (Asia/Dhaka). Scope: improve the existing product under the final refinement directive, keep it running, and verify the changed behavior. Historical completed checks remain in TEST_RESULTS.md until a new verification pass is recorded.

| Phase | Work and owner | Status / acceptance |
| --- | --- | --- |
| A — Baseline audit | Documentation agent: repository/runtime/domain review and source findings | Complete: REFINEMENT_AUDIT.md records the working foundation and actionable weaknesses. Existing data, migrations, identity, and authorization are preserved. |
| Live preview — first priority | Primary agent: verify/start integrated development server and expose a visible browser | In progress: prior CUA transport and preview-open actions failed; native visible-browser fallback is being pursued. Require a real successful HTTP URL and observed browser result, then keep the working dev server alive. |
| B — Design system | Primary agent: typography hierarchy, semantic tokens, component states, responsive spacing | Implement within current forest/lime/off-white identity. Inspect forms, cards, tables, navigation, and dialogs together. Avoid broad replacement or theme drift. |
| C/D — Whole-product UX | Primary agent: landing composition plus all authenticated/public views | Repair scoped load failures, fast-search races, modal cancel policy, field feedback, route/title/focus handling, and resource-dependent controls. Preserve the successful core journey. |
| E — Purposeful motion | Primary agent: route/section/step/modal/disclosure/data transitions | Prefer transforms and opacity, shared timings, bounded reveal behavior, reduced-motion alternatives, and real-data-only metrics. No added delay or unnecessary animation library. |
| F — Reliability/security | QA agent: targeted dependency remediation; primary agent: UI/API contract consistency | Six reported production advisories are under review, not declared fixed. Require a successful post-update audit plus the existing authorization/concurrency/content suite and consistent lockfile. |
| G — Responsive matrix | Primary agent with browser fallback | Measure all requested widths below, including open navigation, long modal forms, admin/editor tables, charts, and touch controls. Record actual failures/fixes and final observations. |
| H — Regression gates | QA and primary agents | Rerun meaningful tests, full typecheck/lint, production build, local database/API checks, and console/network inspection after changes. No disabled checks or fabricated results. |
| I — Live demonstration | Primary agent | Show the verified local preview, explain observed changes and exact remaining limits, preserve the running development server, and reconcile final documentation. Source commit/push/hosting remain subject to existing user authorization limits. |

## Responsive acceptance matrix

All rows start unverified for the new refinement increment. Previous 1440/390 evidence does not replace the requested complete matrix.

| Width | Main checks | Current refinement evidence |
| --- | --- | --- |
| 360px | Compact navigation, readable type, submission/editor modals, table containment | Pending browser measurement. |
| 390px | Repeat prior overflow regression, drawer focus/close, touch actions | Pending fresh refinement measurement. |
| 430px | Cards, toolbars, form rows, article reader | Pending browser measurement. |
| 768px | Tablet layout, dashboard/chart placement, long forms | Pending browser measurement. |
| 1024px | Sidebar breakpoint, content widths, admin tables | Pending browser measurement. |
| 1366px | Whole-product desktop composition and data views | Pending browser measurement. |
| 1920px | Content max-width, typography, purposeful whitespace, hero balance | Pending browser measurement. |

## Evidence and data discipline

- Keep API tests isolated. Preserve the current local database and any records entered during this task; never reset it to achieve an empty screenshot.
- If new synthetic browser fixtures are necessary, label them explicitly and remove only those exact fixtures when authorized by the testing workflow. Record cleanup boundaries and integrity checks.
- Metadata definitions and sourced guides are separate from measured operational activity. No fake partners, totals, certificates, emissions factors, or machine-learning results.
- A native-browser launch is not proof that all interactions passed. A successful build is not proof of responsive rendering. Record each evidence scope separately.
- Keep the development server running for the user's requested live inspection. End owned temporary QA processes only when they are no longer needed, without disrupting the working preview.

## Completion criteria for this increment

Visible live local preview; preserved domain/data/security behavior; meaningful controls and failure states; coherent responsive visual system; purposeful reduced-motion-safe transitions; all seven width checks or explicit observed limitations; successful relevant regression gates; actual console/network review; and a concise final implementation report. No feature is marked complete solely because this roadmap lists it.
