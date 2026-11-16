# Theme verification

Verified 13 November 2026 (Asia/Dhaka). Browser and command results below were executed and supplied by the primary agent. This documentation review independently re-read the original stylesheet hash and the saved comparison/route/bootstrap evidence; it did not rerun the application or browser.

## Scope and light-theme baseline

This work adds a dark appearance and a persisted theme preference to the existing application. The existing light stylesheet is the baseline and is not to be rewritten for theming.

Baseline `platform/app/globals.css` SHA-256:

```text
8EC0FB9E0AA61FF5E69648E6BC2433E77340443B4D6CAC33562ED5F2C932E537
```

The final file was re-read with `Get-FileHash -Algorithm SHA256 platform/app/globals.css` and matches this value. Unchanged bytes establish stylesheet preservation. Computed-style/geometry comparisons and browser checks below provide additional, bounded evidence that the light appearance was retained; they are not a full pixel comparison.

The required initial preference is **light**. A dark operating-system preference alone must not change the first visit. Only an explicit saved `system` preference follows the operating system.

## Source coverage inventory

| View or surface | Existing implementation | Dark-theme checks |
| --- | --- | --- |
| Home | `components/marketing.tsx`, `components/ecosystem-scene.tsx` | Public header/mobile menu, hero headings, calls to action, article/category cards, statistics, footer, illustration captions and lifecycle controls. |
| Dashboard | `components/ecocircuit.tsx`, `components/marketing.tsx`, `components/data-views.tsx` | Metric cards, dark forest hero, tables, activity/category charts, chart controls, selected month, empty and skeleton states. |
| Submissions | `components/ecocircuit.tsx`, `components/data-views.tsx`, `components/forms.tsx` | Search/filter controls, table headers/rows/hover, secondary text, every status badge, pagination, new-request wizard, detail dialog and image links. |
| Collection network | `components/ecocircuit.tsx`, `components/forms.tsx` | Network banner, district/category filters, facility cards, contact/category/capacity details, empty state and organization application dialog. |
| Impact | `components/data-views.tsx` | Impact hero and measurement tag, metric cards, outcome tracks/legend, methodology panel, definitions, zero data and populated charts. |
| Learning | `components/ecocircuit.tsx`, `components/marketing.tsx` | Search/category filters, editorial cards and artwork, article-reader dialog, body paragraphs and source links. |
| Operations | `components/ecocircuit.tsx`, `components/forms.tsx` | Assignment summary/cards, status text, estimated-weight/address details, action controls, processing form, errors and role-restricted empty state. |
| Administration | `components/account-views.tsx`, `components/content-admin.tsx` | Tabs, user/organization/request tables, permission and approval controls, category/article editors, draft/published indicators, audit records and all dialogs. |
| Account settings | `components/account-views.tsx` | Editable profile fields, readonly identity/role fields, session notice, sign-out control and appearance preference controls. |
| Shared overlays | `components/ui.tsx`, `components/ecocircuit.tsx` | Native dialog surface/backdrop/header, progress steps, form validation, success/error notices, toast notifications, notification panel, focus rings, disabled/readonly controls. |
| Error/404/authentication | `app/error.tsx`, `app/not-found.tsx`, `components/ecocircuit.tsx` | Public shell and brand, headings, explanatory text, sign-in dialog, retry/home buttons and error notice inherit the theme outside normal navigation. Hosted provider-owned authentication pages are outside this application stylesheet. |

Most existing bespoke selectors use literal colors. Updating root variables alone does not cover all these surfaces. In particular, `input[readonly]` uses `!important`; modal, notice/error, toast/error, badge, mobile-navigation, table and chart selectors require deliberate coverage.

## Charts and architectural visuals

Current activity charts use CSS bars rather than SVG plot strokes. Inline styles set numeric heights, transforms and widths; theme colors live in CSS. Check request/collection bars, category tracks, outcome dots and fills, axes, grid lines, legends, period/measurement controls, selected month and empty states.

`CircuitArt` is rendered in both the home and dashboard heroes. Its decorative circuit SVG has literal fills/strokes. The architectural ecosystem primarily uses `.scene-*` CSS fills/strokes, with one literal arrow-marker fill. Preserve purposeful illustration contrast; do not apply a broad SVG fill rule that changes meaningful icons, markers or artwork indiscriminately.

Existing reduced-motion rules and print styles must remain effective. Dark root variables can affect print text even when print panels are forced white, so print output needs either screen-scoped dark overrides or explicit print restoration.

## Behavioral test plan

The pure preference module and its generated pre-paint bootstrap are tested separately from React/browser rendering:

- Missing, malformed or inaccessible storage falls back to light, including on a dark operating system.
- Explicit light/dark preferences override system appearance.
- Only an explicit system preference resolves from the media query.
- The bootstrap establishes the root theme before hydration and does not require a dependency or browser-only module import.
- Blocked browser APIs do not crash startup or mutate the persisted preference unexpectedly.

Provider behavior was then exercised in the browser as recorded below. A real change of the operating-system theme was not simulated; the explicit System choice was checked against the host's actual dark preference. Browser-enforced storage denial was not a separately reported interaction test; guarded initial-read failures are covered by the bootstrap tests.

## Executed evidence

| Area | Executed result and scope |
| --- | --- |
| Automated regression | **47/47 tests passed**: 39 existing application/API-client cases and eight new preference/bootstrap cases. Type checking, full lint, and the production build passed. |
| Original light stylesheet | SHA256 remains `8EC0FB9E0AA61FF5E69648E6BC2433E77340443B4D6CAC33562ED5F2C932E537`. |
| Light dashboard preservation | Eleven selected dashboard elements retained matching computed colors, backgrounds, borders, fonts, and geometry before/after. Saved snapshots: [before](../release-verification/theme/light-dashboard-before.json) and [after](../release-verification/theme/light-dashboard-after.json). This checks selected elements, not every pixel/state. |
| Light home preservation | Eleven settled home checks match exactly in [light-home-stable-comparison.json](../release-verification/theme/light-home-stable-comparison.json), including body/header, hero, illustration, mission, architecture section, category/global sections and CTA. This final stable comparison supersedes the earlier unsettled home comparison. |
| Initial bootstrap | Saved built HTML offsets place the bootstrap before the body: [bootstrap-order.json](../release-verification/theme/bootstrap-order.json). Saved dark preference survived reload. No universal timing or high-speed first-paint guarantee is inferred from this evidence. |
| Default and explicit preferences | A fresh guest origin remained **light** despite the actual OS preferring dark. Choosing System explicitly resolved to the actual OS dark appearance. Manual dark selection, immediate updates, and persistence/reload were exercised. |
| Cross-tab/state preservation | Cross-tab preference transitions updated appearance while retaining an unsaved submission-wizard draft. Theme changes did not recreate the wizard or lose the entered draft during that check. |
| Keyboard/focus | Appearance-menu keyboard navigation, focus movement, selection and Escape/trigger focus return were checked. |
| Dark route coverage | Home plus dashboard, submissions, centers, impact, learning, operations, administration and settings were inspected. The saved [dark route checks](../release-verification/theme/dark-route-checks.json) cover the eight non-home views at width 1366 with no detected unintended white surfaces; home was inspected separately. |
| Mobile route coverage | Eighteen route checks cover all nine views in both light and dark at width 390. Each recorded document width is 375: [mobile-route-checks.json](../release-verification/theme/mobile-route-checks.json). |
| Responsive widths | Dark responsive checks covered 360, 390, 430, 768, 1024, 1366 and 1920. An initial transient 360 capture was rechecked after settling: document width 345 at viewport 360. [responsive-checks.json](../release-verification/theme/responsive-checks.json) now records that settled result. The remaining saved widths also fit their viewports. This seven-width sample is separate from the all-route 390 checks. |
| Forms and overlays | Readonly settings fields, article reader/editor, dialogs and their controls were inspected in dark appearance. At viewport 360, the mobile submission dialog was 321px wide at x=11.9 and used the dark `rgba(16,28,23,.97)` surface. The 404 page inherited the appearance and exposed its theme control. |
| Print/source review | Dark overrides are screen-scoped. A print-only `html {color-scheme:light !important}` override now resets the bootstrap's inline native-control scheme; the theme control is hidden for print. This is source verification, not an executed printed-output comparison. |
| Final console/sample | A fresh separate final browser tab returned no error/warning console entries (`[]`). This is the checked final sample, not a claim covering every past interaction. |

These checks add theme evidence to the earlier product verification. They do not constitute formal WCAG certification, a complete contrast audit, a forced-500 error-page test, a full pixel diff, a simulated OS-theme-change test, or exhaustive browser/device coverage. Reduced-motion support and live OS-change listeners remain in the implementation; this report does not claim new browser simulation of those settings. No portable outputs were recreated for this theme-only work.

Final screenshots: [dark dashboard](../release-verification/theme/dark-dashboard-final.jpg) and [dark mobile submission dialog](../release-verification/theme/dark-mobile-dialog-final.jpg). The temporary QA tab was closed and the viewport restored. The working dashboard at `http://127.0.0.1:4317/dashboard` remains dark and its server was kept running; the separate baseline server on port 4318 was stopped safely. These actions were performed by the primary agent. No portable outputs or existing user datasets were replaced.
