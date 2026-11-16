# Release checkpoint

Started 12 November 2026; resumed checkpoint 13 November 2026 (Asia/Dhaka). Resume from this repository; do not recreate the application or reset its database.

## Current assignment

Finish the existing local product and lightweight interactive 3D architectural scene, then deliver exact Development/Portable/ZIP outputs. User expressly prohibits commit, push, publishing, deployment, environment overwrite, or deletion of real records. The working local preview must remain available. Packaging is authorized only after final app verification and the primary agent's explicit packaging go-ahead.

## Completed in this checkpoint

- Read the complete 12 November directive and the separately supplied mandatory portable-Windows section.
- Inspected existing source/configuration/runtime/migrations and test declarations. The primary agent reports 33 domain/API + six API-client + eight root portable path/session cases passing under selected Node 24.22.3 (47 total).
- Documented LOCAL_RELEASE_AUDIT.md, PORTABLE_RELEASE_PLAN.md, and README-PORTABLE-DRAFT.txt; evidence rows distinguish observed results from pending artifact acceptance.
- Verified the official Node 24.22.3 security-release ZIP checksum and license provenance, superseding the historical 24.13.1 cache. Inspected workerd's native imports without modifying binaries.
- Documented the Microsoft VC v14 x64 prerequisite, upstream Windows 11 policy, and the actual Windows 10 LTSC test scope. No broad-edition/physical-second-PC/clean-machine test is claimed.
- Authored `tools/release/package.mjs`, including root tests, exact built Worker/assets, a 25-package native-compatible Miniflare closure, runtime lockfile/audit metadata, Node/full LICENSE, native versions/notices/GNU texts, one-click launch/mode/backup helpers, guarded output paths, and verification fingerprints. Syntax checking passed under Node 24.22.3. Packaging has not executed.
- Runtime CLI now defines start/stop/status, explicit demo initialization, live/demo selection, backup, and non-destructive restore-as-new. QA owns complete runtime acceptance; this source contract is not a claim that every operation has passed integration tests.
- No release output, database change, environment copy, Git operation, or deployment performed by the documentation agent.

Root's current OS inspection through bundled Node reports Windows 10 IoT Enterprise LTSC 2021, release 10.0.19044, x64. Native observations concern that host; Windows 11, every Windows 10 edition, a clean installation, and a physical second PC are not inferred. Workerd's upstream support policy still names Windows 11.

Root's built port 4173 preview hydrated and passed five-stage scene/focus/tracing interactions, public pages at all seven widths without horizontal overflow, guide search/reader focus return, and chart selectors. The initial React/RSC 19.2.8 compiled-runtime advisory was addressed by upgrading to 19.2.9, followed by successful app gates. Broader audit currently has no critical/high findings and 16 moderate/3 low development/build findings; the copied runtime closure audit is still a separate release gate.

## Parallel work and ownership

Primary agent: whole-product integration, visible preview/browser QA, final commands, packaging authorization and execution. Backend/design agent: signature scene and UI/motion refinement. QA agent: `tools/portable` server, sessions, local identity, D1/R2 migrations, stop/status/mode and isolation checks. Documentation agent: source package builder, release docs and portable README draft. Do not edit another agent's owned files without coordination.

## Pending and exact next actions

1. QA completes the compiled portable runtime/demo/backup/restore/isolation tests; primary agent confirms exact final app/runtime gate results under Node 24.22.3.
2. After all source/docs changes settle, run read-only `--print-fingerprints` and create verification JSON with `verifiedAt`, matching `sourceSha256`/`buildSha256`, and exit codes 0 for tests/typecheck/lint/build/portableRuntime.
3. Primary agent explicitly authorizes `tools/release/package.mjs --output-dir <release-parent> --verification <report.json>`. Do not rerun into existing output names or overwrite them.
4. Audit the copied runtime package-lock separately. Extract ZIP into another directory and prove original-project independence, Start/Stop, restart persistence, offline workflow, isolation, and backup/restore; record actual OS and browser scope.
5. Reconcile final artifact paths, sizes, archive hash, README/prerequisites/notices, and remaining physical-second-PC/Windows-edition limits. Keep a working local preview available as requested.

## Runtime contract known so far

QA's `startPortable({root,appRoot,port:4317,dataset:'live',allowDemoInitialization:false})` returns URL, port, dataset, shutdown token, close function and closed promise. CLI: start/stop/status; `mode live|demo`; `init-demo`; `backup --dataset live|demo`; `restore --backup PATH --as-new --switch`, all with optional `--root`. Start opens the healthy browser URL unless `--no-browser`, and keeps its server console alive. Portable state starts under separate `data/live` and `data/demo` D1/R2/session keys; a restored dated directory can be selected without erasing the original. Stop authenticates its owned shutdown rather than killing arbitrary PIDs. Guest home and a clearly local fixed administrator do not require ChatGPT/network; hosted identity remains unchanged.

## Research details needed by packager

Selected cached Node ZIP: `tmp/release-cache/node-v24.22.3-win-x64.zip`. Expected/observed SHA256: `e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f`. Extracted verification binary: `tmp/release-cache/node-24.22.3/node-v24.22.3-win-x64/node.exe`. Full ZIP LICENSE accompanies node.exe. Cloudflare Apache/MIT and native GPL/LGPL texts are present in `tmp/release-cache/licenses/`; transitive package licenses/READMEs/native versions are collected from the installed closure. See LOCAL_RELEASE_AUDIT.md for primary sources.

No candidate release output has yet been created by this agent. The builder's input/source review is complete; final packaging authorization and extracted-copy evidence remain with the primary agent. Existing TEST_RESULTS.md is historical until its owner reconciles the newest results.
