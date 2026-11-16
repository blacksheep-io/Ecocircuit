# Theme implementation notes

Architecture review and final evidence update: 13 November 2026 (Asia/Dhaka). This document records the implemented dark-theme contract, completed command/browser checks, and their limits. The primary agent executed the application/browser verification; this documentation review inspected source and saved evidence.

## Existing architecture

`platform/app/layout.tsx` renders the document and wraps all application/error/not-found routes. Initially there was no active application theme provider. The implementation now imports the unchanged `globals.css`, dark-only `theme.css`, and new-control-only `theme-control.css`; it places a static bootstrap in the document head and wraps children in `ThemeProvider`. `lib/theme-preference.ts` supplies the shared parser/resolver/bootstrap contract. The active EcoCircuit client is `components/ecocircuit.tsx`, with theme controls in public navigation and the workspace sidebar label. Error/404 headers expose the same control.

The `next-themes` import in the starter Sonner component is not used by the active application. The active charts are custom components, so an unused starter chart's system-media rules should not drive the application's theme.

The source runs React/DOM/RSC 19.2.9 through Vinext. The installed `next/script` shim supports SSR `beforeInteractive` and head registration. Either that supported path or a static script at the start of the document head can apply the initial theme; confirm the final built HTML order. Applying a dark preference only in a client effect permits a light first paint.

Worker and framework CSP currently constrain objects, base URLs, and form destinations. They have no `script-src` restriction, so a static bootstrap does not require weakening the policy. The existing CSP is not a complete nonce-based script policy. A future strict policy must explicitly authorize both the bootstrap and framework streaming scripts.

## Preference contract

The user explicitly chose **LIGHT as the first-visit default**. This decision is resolved. A dark operating-system preference must not change a first visit, invalid saved value, or inaccessible saved preference. System appearance is an explicit optional choice, not the automatic default:

| Stored preference | Applied appearance | Respond to OS theme changes |
| --- | --- | --- |
| `light` | Light | No |
| `dark` | Dark | No |
| `system` | OS preference, light fallback | Yes |
| Missing, invalid, or inaccessible | Light | No |

The implemented key is `ecocircuit-theme`. Bootstrap and provider accept only `light`, `dark`, and `system`; key removal/clear resets to light. They preserve the preference separately from its resolved appearance. Keep the established light spacing, typography, layout, and responsive behavior.

The browser preference is independent of account roles, hosted identity, portable datasets, and the application database. Browser storage is origin-specific: changing the local port, browser profile, or computer can produce a new preference. Copying a portable database does not transfer browser preferences. [Browser storage behavior](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).

## Bootstrap and provider synchronization

1. Before the page can paint, read and validate the saved preference inside a guarded storage access. The implemented bootstrap consults `matchMedia('(prefers-color-scheme: dark)')` only for an explicit saved `system` preference, with a light fallback when the API is unavailable. It applies resolved `data-theme`, selected `data-theme-preference`, the `dark` compatibility class, and matching native `color-scheme`.
2. Keep server markup and the first hydrated control markup deterministic. Restrict `suppressHydrationWarning` to the root element whose bootstrap-owned attributes intentionally differ. It is a narrow escape hatch; it does not repair arbitrary descendant mismatches. [React hydration guidance](https://react.dev/reference/react-dom/client/hydrateRoot).
3. The implemented client provider adopts the bootstrap's document snapshot rather than resetting page colors. It uses `useSyncExternalStore` with a stable `light:light` server/hydration snapshot and primitive string client snapshots. Browser APIs are read only in the client snapshot/subscription paths. [React external-store SSR contract](https://react.dev/reference/react/useSyncExternalStore).
4. A local theme change updates the in-memory store, document selector, and native `color-scheme` immediately. Persist the selected preference when available; catch reads, writes, and removal failures. Blocked storage must leave the control functional for the current page session. Do not promise persistence when the browser refuses it. [Storage exceptions](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).
5. Listen for OS preference changes. Re-resolve only when the selected preference is `system`; an explicit light/dark choice must remain stable. Remove listeners on cleanup and avoid duplicate subscriptions during development remounts.
6. Listen for relevant `storage` changes from other tabs, including key removal and `clear()`. Use the event's validated new value and do not write it back, avoiding echo loops. The initiating tab must update itself directly because it does not receive its own storage event. [Storage event behavior](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event).

Do not place user-supplied text in the bootstrap's executable content. A constant script can share tested resolution helpers or be derived from static, validated constants. Do not read private configuration, authentication state, or the database to choose colors.

## UI and visual scope

One provider supplies controls in both public and workspace shells. The implementation puts the public control inside the existing navigation, including its mobile menu, rather than adding another mobile-header action. The workspace control is absolutely positioned in the sidebar label's right-hand space. Its menu exposes Light/Dark/System as radio menu items, supports arrow/Home/End keys, restores trigger focus on selection/Escape, and closes on outside pointer or focus departure. A stable control footprint helps preserve the existing layout. Confirm placement and available space at all required widths in the browser.

Dark rules should be scoped to the applied document theme and cover surfaces, raised panels, borders, muted text, form fields/placeholders/autofill, semantic notices/badges, dialogs/backdrops, notifications, tables, charts, and the architectural scene. Many existing colors are literal hex values, so changing root variables alone will leave light patches. Do not invert device photographs or globally filter SVGs. Native controls, selected/hover/disabled/focus states, and chart legends need direct inspection.

Theme changes should not alter domain state, route, scroll position, form entries, open dialogs, selected chart range, or scene controls. Existing reduced-motion handling in `motion.tsx`, scene controls, route view transitions, and CSS must remain effective. The implementation adds a brief attribute-scoped color transition only for user changes and disables it for reduced motion. Print rules should remain legible on paper.

The dark stylesheet is screen-scoped, preserving light print colors. The source-review print edge is resolved: `theme-control.css` now adds print-only `html {color-scheme:light!important}` to override the bootstrap's inline native-control scheme, and hides the theme control. This establishes the source rule, not an executed printed-output comparison.

## Verification record

| Check | Evidence required | Result at audit |
| --- | --- | --- |
| Initial render | Built SSR places executable bootstrap before visible content | Saved HTML confirms bootstrap before body; saved dark survives reload. |
| Hydration | Control and page appearance stay synchronized | Browser preference/reload interactions passed; fresh final browser tab returned no error/warning console entries. |
| Preferences | Light/dark/system selection works; refresh persists when storage is permitted | Fresh origin defaults light on actual dark OS; explicit System resolves dark; manual persistence/reload checked. |
| Failure fallback | Missing/invalid storage and guarded initial access failures do not break startup | Eight preference/bootstrap tests passed; browser storage-denial interaction is not separately claimed. |
| Synchronization | Another tab changes appearance without destroying current work | Cross-tab transitions preserved an unsaved wizard draft. Actual OS-change simulation not performed. |
| Accessibility | Keyboard control, clear names/options, focus retained | Menu keyboard/focus/Escape checks passed; no formal WCAG or full contrast certification. |
| Motion | Reduced-motion support retained | Source retains reduced-motion behavior; no new browser preference simulation claimed. |
| Visual coverage | All nine views plus forms/dialogs/404 and responsive samples | Dark nine-view inspection, both themes on nine routes at width 390, and a seven-width dark sample completed with a documented settled 360 recheck. See THEME_VERIFICATION.md. |
| Regression | Meaningful theme tests plus application tests/typecheck/full lint/production build | Primary reports 47/47 tests and all command gates passed. |
| Portable | No output recreation for the user's theme-only request; preserve all existing state | Not part of this read-only review |

The existing final handover records an earlier verified release. Current theme results are recorded separately in [THEME_VERIFICATION.md](THEME_VERIFICATION.md), including command gates, browser checks, evidence paths and limits. Those commands/browser interactions were executed by the primary agent, not independently rerun in this audit. The existing light stylesheet's SHA256 remains `8EC0FB9E0AA61FF5E69648E6BC2433E77340443B4D6CAC33562ED5F2C932E537`, independently re-read during this source review. Eleven selected dashboard and eleven settled home computed-style/geometry comparisons additionally match; this is bounded evidence rather than a complete pixel diff.

For a meaningful light comparison, use the same route/data, viewport, zoom, browser, and expanded/closed UI state before/after. Compare shell/main rectangles, heading and panel bounds, controls, spacing, text wrapping, and horizontal page overflow, separately from the intentionally added theme-control footprint. Check public navigation near its desktop/mobile breakpoint and the workspace label's remaining text space. A screenshot alone cannot demonstrate that every interactive state retained its geometry.

## Read-only location/process observations

At this review, source remains in the root `platform/` directory. Root-level `EcoCircuit-Development`, `EcoCircuit-Portable`, and `EcoCircuit-Portable.zip` are absent, although the previous handover and final report name those locations. The recorded extracted copy still exists under `tmp/Portable acceptance Ω 20261113-053811/EcoCircuit-Portable`. These are location observations, not evidence of deletion or permission to reconstruct outputs.

The initial process listing showed tool/Codex Node executables, no bundled portable Node/workerd process, and no TCP entries at ports 4317, 4173, 5173, or 5174 during that check. The primary agent later reported starting a fresh separate theme-preview demo on port 4317; the earlier process observation is historical. No server was started, stopped, or modified by this audit. No dataset, session, environment, or packaging output was changed.
