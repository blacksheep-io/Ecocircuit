# EcoCircuit design and interaction system

Updated 12 November 2026, Asia/Dhaka. This document describes implemented source behavior. Browser observations and release checks belong in TEST_RESULTS.md; this document does not claim a formal accessibility or performance certification.

## Refinement baseline

The existing product already has a forest/lime editorial landing page, custom circuit-board device artwork, a persistent relational backend, role-specific workflows, administration, and database-derived metrics. These were retained. The interrupted November refinement left reusable motion exports connected to the application but without their CSS layout and interaction layer, and left shared field/dialog accessibility work unfinished. This increment completes those pieces and adds a separate educational architectural scene.

The scoped review covered `components/ui.tsx`, `motion.tsx`, `marketing.tsx`, `data-views.tsx`, form/modal callers, the application shell, the stylesheet, requirements/roadmap, and recorded verification. Fresh visual inspection is owned by the primary agent. The source changes described here do not replace APIs, database records, migrations, identity boundaries, or operational statistics.

## Foundations

| Role | Token/value | Use |
| --- | --- | --- |
| Primary forest | `--forest: #183e32` | Primary controls, navigation, dark narrative surfaces |
| Deep forest | `--forest-deep: #133329` | Strong emphasis |
| Lime | `--lime: #c4e88a` | Restrained highlights on dark surfaces, selected scene station |
| Warm paper | `--paper: #f8f9f5` | Page canvas |
| Main text | `--ink: #263b32` | Headings and essential prose |
| Secondary text | `--muted-ink: #68746c` | Supporting text |
| Boundary | `--line: #e2e7df` | Quiet panel/table borders |
| Soft green | `--soft-green: #edf2e8` | Grouped supporting surfaces |
| Spacing | `--space-1` through `--space-8`: 4, 8, 12, 16, 24, 32, 48, 64 px | Consistent rhythm for additions |
| Radius | control 7 px, panel 12 px, dialog 14 px | Differentiate controls and containers |
| Raised shadow | `--shadow-raised` | Restrained feedback on actionable cards |

The interface uses local system fonts: Segoe UI/Inter/system fallbacks. Editorial emphasis uses a local Georgia/Times serif; technical labels use Cascadia Code/SFMono/Consolas fallbacks. The application requires no remote font, image, CDN, WebGL library, or map service for the scene or core visual system.

The public canvas retains a 1440 px maximum and generous desktop side gutters. The workspace retains its 236 px sidebar and an independently scrollable main page. Core content remains semantically rendered HTML; layout does not depend on the motion wrapper.

## Reusable components

### Controls and records

Primary buttons carry the primary task; outlines support secondary actions; quiet buttons support navigation/dismissal; warm destructive buttons distinguish eligible cancellation or administrative revocation. Hover/press feedback is applied to actual controls, not every panel. Disabled controls do not move. Keyboard focus has an explicit visible outline.

Tables keep real HTML headers/cells and scroll horizontally inside `.table-scroll`, whose positioned containment prevents hidden header labels from increasing page width. Empty states explain the missing record and offer the relevant next action. They never manufacture operational activity to fill a chart or card.

### Fields

`FormField` generates stable IDs using React `useId`. A single native input/select/textarea receives an associated label, a separate hint through `aria-describedby`, and the component's required setting when the control has not explicitly supplied one. Select options and hint text are not folded into its accessible label. Existing IDs, explicit required values, and existing descriptions are preserved.

A single native file input inside an HTML upload wrapper is connected in the same way, retaining the overlay upload hit area. Groups containing several controls use a labelled group instead of an invalid outer label around nested checkbox labels. Custom components are not modified through guessed input props. Required stars are decorative; native required semantics carry the requirement.

### Dialogs and progress

`Modal` retains the native HTML dialog/top-layer behavior, unique heading/description IDs, initial focus to an intended form field (or the heading for reading), and focus return to a connected trigger when no other dialog has opened. `busy` disables the close button and guards Escape and backdrop dismissal. Escape always prevents the native default close first, so a parent saving guard cannot leave application state pointing at a closed native dialog. Mutating callers must pass `busy` during their request.

Opening animation does not postpone showing the dialog. Dismissal is immediate; no artificial timer delays close or navigation merely to play an exit. The native dialog provides focus containment and background inertness; the application separately handles its responsive navigation drawer.

`StepTrail` exposes the current submission step with `aria-current="step"`. `Loading`/`LoadingSkeleton` provide an actual loading status and decorative, inaccessible-to-assistive-technology placeholder shapes. Variants are `workspace`, `table`, and `metrics`; they contain no fictional values or progress percentages.

## Motion contracts

| Export or class | Implemented behavior |
| --- | --- |
| `MotionScope({viewKey, children})` | Uses `display: contents`, preserving the existing application layout. Observes suitable below-fold groups once per mounted view; initial-viewport and focused content are not animated. |
| Scroll reveals | A bounded 380 ms opacity/12 px translation on intersection. Content is visible by default, including when JavaScript or observers fail. Keyboard focus cancels a reveal. |
| Header state | A passive scroll listener, batched through one animation frame, updates `data-ecocircuit-scrolled`; the sticky public header changes its boundary/depth without changing height. |
| `AnimatedNumber` | Renders the actual supplied number immediately on first mount. Only later changes interpolate for 250 ms. A screen-reader-only final value is separate from the decorative changing digits; no live region announces every frame. |
| Number formatting | Zero remains zero. Small nonzero masses retain useful precision; nonfinite values render an em dash rather than an invented zero. |
| `.chart-bar` | Changes scale from its bottom origin with a 250 ms transform transition. Real chart buttons, pressed states, time range, and exact-value detail remain usable independently of the animation. |
| Route snapshots | Feature-detected View Transition styles apply to the main content when the application invokes the native API. Unrelated chrome does not receive a full-page crossfade. Unsupported browsers navigate without this enhancement. |
| Buttons/cards | Short transform feedback, with hover movement limited to a fine pointer. No hover-only action is required. |

`prefers-reduced-motion` skips reveal/counter interpolation and removes route, dialog, skeleton, card, and scene animation. All content and control outcomes remain available. DOM additions are observed without rescanning the page for every changing numeric text node. There are no animation dependencies, continuously running scene loops on initial load, pointer-following cameras, or scroll-driven layout measurements on every frame.

## Signature architectural scene

`EcosystemScene({compact?: boolean})` is a separate, offline, inline-SVG/CSS educational experience. It preserves the existing landing hero and circuit artwork. Its five station controls select intake, collection, assessment, processing, or recorded outcomes, highlighting the corresponding isometric structure and updating a connected explanation. Native buttons expose their pressed state and control the explanatory panel.

The scene distinguishes software checkpoints from an illustrated physical assessment activity. It does not imply an implemented assessment status, an actual facility, an operating route, a certification, an environmental conversion factor, or measured activity. Visible labels and the SVG description identify it as a concept. Recovery explicitly includes residual disposal; circular routes describe possibilities rather than guaranteed recovery for every device.

`Focus stage` changes the SVG view box for a closer view without downloading assets or initializing a graphics engine. `Trace flow` is optional and starts off. Four short connection traces and the conceptual return path animate only after that user action, while the section is visible and the document is active. Reduced-motion users see a static trace. The underlying diagram and stage explanations remain useful without WebGL, animation support, or an internet connection.

## Responsive rules and verification boundaries

| Requested width | Source behavior designed for it |
| --- | --- |
| 360 px | One-column KPI fallback, stacked public narrative, native stage controls, contained tables, small-screen dialog padding |
| 390 / 430 px | Two-column KPI cards, hidden dashboard decorative artwork, stacked scene with two-column stage buttons and focus control |
| 768 px | Collapsed sidebar, two KPI columns, stacked architectural canvas/control panel, usable multi-column stage controls |
| 1024 px | Persistent desktop sidebar; intermediate workspace card/chart rules prevent cramped four-column metrics; scene adapts to its container |
| 1366 px | Full editorial composition and two-column scene with architectural canvas and contextual controls |
| 1920 px | Capped public/workspace content widths retain readable text and meaningful spacing |

Mobile tables use contained scrolling rather than removing columns. Closed navigation is hidden from accessibility exposure. Larger text inputs on small screens improve readability and avoid automatic input zoom on compatible mobile browsers. SVG station labels are decorative on small screens; readable native controls and the explanatory panel carry all essential content, and the focus control supports a closer diagram view.

These are implemented source policies, not claims of completed browser testing at all seven widths. The primary agent must record actual viewport observations, console/network findings, native focus checks, reduced-motion behavior, and fixes in TEST_RESULTS.md. Formal WCAG conformance, representative device performance, and external user testing require additional evidence.

## Checks executed for this increment

- `npm run typecheck`: passed after the shared semantics and scene were saved.
- Targeted ESLint on `components/ui.tsx`, `motion.tsx`, and `ecosystem-scene.tsx`: passed without output.
- PostCSS parse of the complete stylesheet: passed.
- React server-render assertions checked hint/label/required wiring, select label separation, initial zero and 0.001 metrics, loading status/decorative shapes, the scene's five controls and explicit illustration disclosure, and nonfinite-value handling. An observed SVG title warning was corrected to a single string before handoff.

No browser, native UI, server launch, operational seed, database edit, commit, push, publication, or deployment was performed by the agent responsible for this design increment. Final browser verification, full tests, production build, and the retained live preview are coordinated by the primary agent.
