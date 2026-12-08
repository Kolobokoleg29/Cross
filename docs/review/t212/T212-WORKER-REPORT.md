# T-212 — Worker implementation and evidence report

**Worker branch:** `arena/b13eadef-cross` (`pr_open`)
**BASE_SHA:** `2b777951be80b991b5115542ec24b4690ce9474e`
**Implementation commit:** `c4d9ac1dfd8086a0d298006fb82eb49e74d45765`
**Final report/evidence commit:** see completion message (separate commit after this implementation commit).
**Decision boundary:** this is worker evidence for controller review, not a declaration of acceptance.

## B2/J2 correction addendum

**Correction base:** `3818d1ac0044aadb6ca94d9f9c99d67075ccfb76`

**Correction implementation commits:** `af09194573f7e9da3bb8d47d52a70e8b43d1dcea` (worker cache lookup and Vite-preview regression) and `eceed90f47081634f742fdb2709d24c1ca0ddb13` (wait for the real Game scene render before capturing the CTA transition).

**Final report/evidence commit:** see completion message (committed separately after implementation).

**Controller R-028:** remains `changes_requested`; this addendum is not an acceptance claim.

The prior offline smoke in this report used a custom header-less static server and did not cover Vite preview's `Vary: Origin` response. That evidence is superseded for B2/J2 by the focused correction test. The worker now uses `cache.match(request, { ignoreVary: true })` only in the existing same-origin, in-scope, static-extension allowlist, which continues to exclude SDK/API/ad/payment/cloud paths. The T-212 harness's offline scenario serves the production `dist-web` build with `vite preview`; it verifies an app JavaScript response and its warmed cache entry carry `Vary: Origin`, warms online, reloads offline, taps the actual Home Game CTA, dismisses the first-puzzle tutorial, and asserts visible Home→Game/playable screen transitions. The correction run recorded zero page errors, console errors, failed requests, or HTTP errors. Machine result and screenshots: `evidence/web-offline-results.json`, `web-offline-refresh.png`, `web-offline-after-reload-game-cta.png`, and `web-offline-after-reload-playable.png`.

A negative control temporarily used the original `cache.match(request)` in generated `dist-web/sw.js` only. Against the same Vite preview `Vary: Origin` JS response, the online warm succeeded but offline reload timed out before a canvas appeared (exit 1). The tracked worker was not modified by that control and was restored before the passing run. Machine record: `evidence/web-offline-original-lookup-control.json`.

Correction verification status: `npm run verify` passed (148/148 tests, validator, all platform builds, production scan); focused T-212 Vite-preview offline correction passed; focused T-212 five-minute session passed at 300002 ms, completing the tutorial plus two production puzzles and recording zero page/console/failed-request/external-request errors; the synthetic visibility-change audio pause/resume check passed. T-209 regression passed in five viewport configurations with all 13 puzzles, paging/touch and real Fact-wheel checks, audio settings persistence, and zero page/console/failed-request/external-request errors. Headless audible output and native OS/device background remain unverified. No changes were made to frozen content/model/progression/save schema/economy/reward behavior or T-209 product UI/audio/touch behavior.

| Correction rerun | Result | Evidence / limitation |
|---|---|---|
| `npm run verify` | **PASS, exit 0** | 148/148 tests; production validator; all four production builds; production scan. |
| `LD_LIBRARY_PATH=/tmp/al2023/lib CHROMIUM_EXECUTABLE_PATH=/tmp/chrome-wrapper T212_ONLY=offline npm run test:e2e:t212` | **PASS, exit 0** | Vite preview `dist-web`; JS response `Vary: Origin`; online warm → offline reload → real Home Game CTA and tutorial continue → visible playable Game screen; all error arrays empty. `evidence/web-offline-results.json`. |
| Original-lookup negative control | **EXPECTED FAIL, exit 1** | Same preview response; only generated `dist-web/sw.js` temporarily used `cache.match(request)`. Offline reload timed out before canvas; worker restored before the passing run. `evidence/web-offline-original-lookup-control.json`. |
| T-209 browser regression | **PASS in machine evidence** | Five viewports; all 13 production puzzles; real Fact wheel reached offset 106 and returned to 0; independent sound/music settings persisted; page, console, failed-request, and external-request arrays empty. Tool's 300-second foreground wait elapsed before the still-running runner finished; its process later exited and wrote PASS JSON, which was checked before restoring generated T-209 artifacts. |
| `LD_LIBRARY_PATH=/tmp/al2023/lib CHROMIUM_EXECUTABLE_PATH=/tmp/chrome-wrapper T212_ONLY=session npm run test:e2e:t212` | **PASS, exit 0** | 300002 ms; session JSON `evidence/session-5-minute.json`; zero page, unexpected console, failed-request, and external-request errors. |
| `node --check scripts/t212-browser-evidence.mjs`; `git diff --check` | **PASS** | Final source/report diff checked before report/evidence commit. |

> The task context date is 2026-12-07 UTC. The sandbox clock and generated browser evidence timestamps reported 2026-12-08 UTC; raw timestamps are retained as produced.

## Summary

T-212 implementation adds a deterministic local verification entrypoint, production-build isolation/size scanning, real-model/repository integration tests, platform adapter hardening, Web-only offline app-shell caching, and a Playwright evidence harness. Frozen production content and stable IDs, model/validator rules, progression routes, save schema v1, economy/reward semantics, and T-209 visual/audio layout code were not changed. T-210/T-211/T-103 features were not added.

All required clean-install/test/validator/platform-build/scan checks passed. The focused T-212 browser sections passed individually: four platform-mode local-play smokes, Web offline refresh, 20 real Game/Fact transitions, and a wall-clock five-minute session. A first unfiltered browser attempt exposed a harness false positive for the intentionally aborted navigation during refresh; that classification was corrected and the focused session rerun passed. The original single-command invocation is **not** represented as a confirmed exit-0 run. Native partner environments, audible output, OS/device backgrounding, editorial review, and performance on target hardware remain unverified or partial as shown below.

## Implementation changes

- Added `npm run verify` (`scripts/verify.mjs`) which runs, sequentially and fail-fast: `npm test`, `npm run validate:levels`, `npm run build:all`, `npm run scan:production`.
- Added `scripts/scan-production.mjs`: scans each `dist-*` for forbidden binaries, source/legacy assets and symbols, fixture IDs/references, credential-like text, private/sandbox paths, reference package strings, external font/audio URLs; records total file/JS/CSS/image/audio sizes and the initial JS/CSS manifest graph; enforces the existing 15 MiB image and 5 MiB audio budgets. The scan also requires the Web service worker only in `dist-web`.
- Added model/repository integration coverage for tutorial plus all 13 production puzzles and all four modes; model autoplay, mid-attempt save/restore, unlock, completion/reward idempotency, replay reward zero, help persistence, and profile totals. Existing validator, content pack, repository, UI, and lifecycle tests remain enabled.
- Hardened platform initialization memoization/retry and timeout cleanup; fixed Yandex rewarded-ad error recovery so a later request can proceed, while duplicate/late reward callbacks remain ignored.
- Added a versioned same-origin Web service worker. It caches only scoped static resources, never cross-origin SDK/API/ad responses; navigation is network-first with a cached-shell fallback and static resources are cache-first with background refresh. Worker installation claims clients; the registration helper re-sends the same-origin warm list after Phaser's asynchronous scene resources load. Vite copies `sw.js` only into the Web distribution.
- Added `scripts/t212-browser-evidence.mjs` for platform mocks, offline reload, 20 scene transitions, object/listener/heap/frame sampling, and the timed session. `T212_ONLY` allows focused execution (`platforms`, `offline`, `transitions`, `session`).
- Updated README, `.env.example`, and the technical status line. `.gitignore` and the unrelated untracked project-note documents were intentionally left unstaged and unmodified by the implementation commit.

## Exact command results

| Command | Result | Factual detail / evidence |
|---|---|---|
| `npm ci` | **PASS, exit 0** | Clean lockfile install added 82 packages. npm also reported 5 development-tree advisories; see audit below. `evidence/npm-ci.log`, `.exit`. |
| `npm run verify` | **PASS, exit 0** | 16 test files / 148 tests passed; validator: 13 production puzzles, 87 answers, 228 unique symbols, 4 modes; 10 valid development fixtures, 23 valid puzzles total; `build:all` and production scan passed. `evidence/npm-run-verify.log`, `.exit`. |
| `npm run build:web` | **PASS, exit 0** | `evidence/npm-run-build-web.log`, `.exit`. |
| `npm run build:vk` | **PASS, exit 0** | `evidence/npm-run-build-vk.log`, `.exit`. |
| `npm run build:ok` | **PASS, exit 0** | `evidence/npm-run-build-ok.log`, `.exit`. |
| `npm run build:yandex` | **PASS, exit 0** | `evidence/npm-run-build-yandex.log`, `.exit`. |
| `npm run build:all` | **PASS, exit 0** | Also run separately after the clean verification run; `evidence/npm-run-build-all.log`, `.exit`. |
| `git diff --check` | **PASS, exit 0** | Captured before implementation commit; staged implementation diff also passed `git diff --cached --check`. Report/evidence commit was checked separately. |
| `npm audit --json` | **5 advisories; exit 1** | 2 moderate, 1 high, 2 critical; all are dev-tool dependency paths. Raw JSON: `evidence/npm-audit.json`. |
| `npm audit --omit=dev --json` | **0 advisories; exit 0** | Raw JSON: `evidence/npm-audit-production.json`. |
| `npm run test:e2e:t209` | **PASS, exit 0** | Frozen T-209 regression probe: 5 viewports, profile completed all 13 puzzles/120 coins, 9-answer pagination and 10-letter cell paging taps passed, Fact wheel reached 106 px and returned to top, page/console/request errors 0. Headless audible playback was not verified. Summary: `evidence/t209-regression-results.json`. Generated T-209 evidence files were restored immediately after the regression run to preserve the accepted T-209 artifact set. |
| T-212 focused browser `platforms` | **PASS, exit 0** | Web/VK/OK/Yandex each booted to playable Home and Game; one local ready notification each; answer leak scan found 0; page errors 0. Platform-specific mock/live boundary below. |
| T-212 focused browser `offline` | **PASS, exit 0** | Production `dist-web` served same-origin, online cache warmed, network disabled, offline refresh restored canvas and playable app shell. |
| T-212 focused browser `transitions` | **PASS, exit 0** | 20 real production-puzzle Game→Fact completions, 19 Fact→Game and 2 Fact→Home flows; full completion/replay profile checked. |
| T-212 focused browser `session` | **PASS, exit 0** | Wall-clock duration 300004 ms; three production puzzles completed; refresh restored attempt/help state; synthetic visibility change paused/resumed audio controller. Page errors 0, unexpected console errors 0, unexpected failed requests 0, external requests 0. |
| Original unfiltered `npm run test:e2e:t212` attempt | **NOT PASS** | The executor foreground call timed out while the process continued. Its first full-session output was marked FAIL because the deliberate `page.reload()` produced one `net::ERR_ABORTED` on the navigation request. The harness now classifies only that exact origin-navigation abort as expected. The corrected focused session command passed; this report does not claim a successful exit-0 for the original unfiltered invocation. Initial trace: `evidence/t212-browser-results-initial-full-attempt.json`. |

Raw outputs, exit files, screenshots, and machine summaries are under `docs/review/t212/evidence/`. The focused browser commands used the sandbox-provided Chromium executable and shared-library environment (`CHROMIUM_EXECUTABLE_PATH=/tmp/chromium`, `LD_LIBRARY_PATH=/tmp/al2023/lib`); these are not needed by `npm ci`, `npm test`, validation, or builds. README documents ordinary local Playwright/Chromium setup.

## Dependency risk assessment

The actual audit found 5 development-tree advisories and zero production-tree advisories. `npm explain` evidence and major-line version listings are saved under `evidence/npm-explain-audit-paths.log`, `npm-vite-5-versions.json`, and `npm-vitest-1-versions.json`.

| Package | Installed/path | Risk | Decision |
|---|---|---|---|
| `vite@5.4.21` | Direct dev dependency; also reached through Vitest/Vite Node | High advisory; dev-server/tooling only | No safe Vite 5 patch/minor was listed after 5.4.21. Audit proposes Vite 8.4.1, a major upgrade. Leave pinned; schedule a separately tested major upgrade. |
| `esbuild@0.21.5` | Transitive through Vite | Moderate; dev only | Remediation flows through a Vite major upgrade; no production path. |
| `vitest@1.6.1` | Direct dev dependency | Critical; test runner only | No newer Vitest 1.x was listed after 1.6.1. Audit proposes Vitest 5.1.2, a major upgrade. Leave pinned; schedule separately with full regressions. |
| `tinypool@0.8.4` | Transitive through Vitest | Critical; test runner only | Fix offered through the Vitest major upgrade. |
| `vite-node@1.6.1` | Transitive through Vitest | Moderate; test runner only | No production path; update with a tested Vitest major upgrade. |

No package update or `npm audit fix --force` was used. `npm ci` repeated npm's advisory notice; production-only audit remained at zero.

## Integration and frozen behavior evidence

- `tests/crossword-p0-integration.test.js` uses the real production content, runtime loader, validator, `QuotePuzzleModel`, `HelpService`, and `CrosswordProgressRepository`; it model-autoplays all 13 puzzles (87 answers) across `definition`, `synonym`, `antonym`, and `compose`, persists/restores mid-attempt state, completes and unlocks in order, checks idempotent completion and zero-reward replay, and verifies hint/review/50-50 persistence and inventory.
- Existing repository/content/runtime tests cover corrupt JSON/hash mismatch, quota and `SecurityError` fallback, missing fixture fallback, invalid fixtures, and production/fixture separation. Existing accepted T-209 UI/model regressions cover quote wrapping, all answer pages, 9-answer pagination, 10-letter answer-cell paging, selected-answer visibility, and Fact wheel behavior; the T-209 browser regression rerun passed.
- T-212 browser stability flow completed all 13 authored production puzzles, returned to Home after final no-next state, then replayed. Profile: 13 completed, 120 coins. Tutorial and replay reward remained 0; new completions followed the existing reward policy. Content/model/validator/progression/save schema were not edited.
- Browser pre-solve text/accessibility/console checks found zero answer leaks in the four platform smoke modes. Since Phaser paints to canvas, the DOM/accessibility check does not OCR pixels; this limitation is explicit.

## Platform and network boundary

| Mode | Browser result | Simulated condition | Local play | Live status |
|---|---|---|---|---|
| Web | Boot/Home/Game pass; ready count 1 | No platform SDK required | Pass | No partner live check required |
| VK | Boot/Home/Game pass; init fallback timed out; ready count 1 | VK Bridge package present but native bridge absent in standalone browser | Pass | **BLOCKED** — no HTTPS cabinet/app owner environment |
| OK | Boot/Home/Game pass; ready count 1 | `fapi5.js` request aborted by harness (`blockedbyclient`) | Pass | **BLOCKED** — no HTTPS cabinet/app owner environment |
| Yandex | Boot/Home/Game pass; init fallback timed out; ready count 1 | App run inside a local iframe; fulfilled SDK shim whose `YaGames.init()` never resolves; analytics request aborted separately | Pass | **BLOCKED** — local shim is not the production iframe/account |

Storage quota/SecurityError behavior is covered by repository tests; the exact browser platform-localStorage-denial matrix was not run. VK/OK/Yandex rewarded close/fail/skip/confirmed boundaries are adapter mocks, not native ads; no live ad was invoked and no mock success is represented as live playback. Web/VK had no external browser requests; OK/Yandex requests in the browser were the intentionally intercepted SDK/analytics requests. Native platform ready APIs and host-origin policy remain blocked without cabinets.

## Offline, bundle, legacy, and isolation results

Web offline behavior was tested on the production Web distribution: online load, service-worker control, complete cache of the observed same-origin static-resource set, offline toggle, refresh, and canvas/playability check. The service worker caches only same-origin static extensions in scope; cross-origin SDKs and API/ad/payment routes are not intercepted. Cache name is `word-cross-web-shell-v1`; navigation is network-first with cached-shell fallback, static assets are cache-first with background refresh, and activation removes older `word-cross-web-shell-*` caches. This does not create cloud saves. Evidence: `evidence/web-offline-results.json`, three Web screenshots.

`npm run scan:production` returned `PASS` with zero findings for all four distributions. No forbidden binaries, fixture IDs/paths, legacy runtime symbols, credentials-like strings, private/sandbox paths, reference package strings, or external font/audio URLs were found. The worker scan does not claim that the generated app bundle hides its own gameplay data; the no-answer-leak criterion here is specifically page text/accessibility/console before solve.

| Distribution | Files | Total bytes (MiB) | Total JS/CSS bytes | Initial JS/CSS graph bytes | Images | Audio |
|---|---:|---:|---:|---:|---:|---:|
| `dist-web` | 49 | 6,943,965 (6.622 MiB) | 1,707,680 | 1,678,920 | 134,838 | 3,626,324 |
| `dist-vk` | 48 | 6,939,028 (6.618 MiB) | 1,702,743 | 1,677,761 | 134,838 | 3,626,324 |
| `dist-ok` | 48 | 6,939,681 (6.618 MiB) | 1,703,396 | 1,678,414 | 134,838 | 3,626,324 |
| `dist-yandex` | 48 | 6,940,224 (6.619 MiB) | 1,703,939 | 1,678,957 | 134,838 | 3,626,324 |

Each image budget is below 15 MiB and audio budget below 5 MiB. Largest minified entry chunks are about 1.665–1.666 MB raw (about 395.6–396.1 kB gzip); Vite emits the existing >500 kB warning. Vite also warns that the DejaVu font URLs do not resolve during bundling; the explicit allowlist copy places both font files in each dist and the browser offline smoke passed. These warnings are not hidden or claimed fixed. Machine-readable sizes and sorted file lists: `evidence/bundle-isolation-results.json`.

Production npm dependencies are `phaser@3.90.0` and `@vkontakte/vk-bridge@3.1.0` (captured in `evidence/npm-production-dependencies.log`). No external CDN/gameplay asset was added. The Web smoke emitted zero external requests; platform SDK requests are dynamic, mode-specific and explicitly mocked in the relevant smoke tests.

## Stability and five-minute evidence

`evidence/performance-20-transitions.json` records all 20 real Game→Fact completions, all 20 per-flow scene samples, listeners, display-list objects, JS heap observations, and frame intervals. Listener counts remained constant across all 20 flows. The Fact scene display list was 12–13 objects per completion; Home went from 70 display objects after warmup to 62 after the all-completed/replay sequence, rather than increasing. The active Game scene is stopped while Fact is shown, so its display count is not sampled during Fact.

Heap was 23.7 MB at warmup and 44.6 MB after the full flow; per-flow samples ranged approximately 22.3–53.3 MB with several sharp drops consistent with garbage collection. This is noisy, non-forced-GC telemetry, not a heap-growth proof. Browser frame intervals were poor in this sandbox headless/software renderer: warmup p95/max 233.3 ms, post-flow p95/max 200 ms, and all 9/10 sampled intervals respectively exceeded 50 ms. This may reflect constrained software WebGL and screenshot/readback overhead; target-device performance is **not established**. No page, console, failed-network, or external-request errors were logged during the transition run.

The five-minute session was measured at 300004 ms and completed tutorial, `nature-definition-01`, and `history-definition-01`. It exercised hint, review, lock state, reload/resume, and Fact progression; restored state showed `hintsUsed=1`, `reviewsUsed=1`, inventory hints 2/reviews 0. A synthetic `visibilitychange` event drove the actual audio controller to `visible=false`/music paused and back to `visible=true`/music playing. This is a Playwright event simulation, not OS/device backgrounding. Page errors, unexpected console errors, unexpected failed requests, and external requests were all zero. Native audible output was not measured.

## Evidence matrix and remaining gaps

Full worker matrix: `evidence/worker-evidence-matrix.json`. Short status:

- **A–G:** code-level evidence is present; A11 editorial review is inherited and was not repeated; G7/native background and audible output are simulated/unit-level only. Controller should independently review model/repository semantics and the T-209 inherited UI.
- **J1–J4, J7, J9, J11–J12:** evidence passes for clean install, builds, offline behavior, local mocks, ad callback boundaries, session error counts, asset budgets and isolation.
- **J5:** partial; one local ready notification was counted, but exact native LoadingAPI/VK/FAPI readiness remains live-only.
- **J6:** partial synthetic visibility event + unit audio-controller test; OS/device lifecycle and audible sound blocked.
- **J8:** listeners/objects stable, but heap and frame-time evidence is noisy/poor in the constrained headless renderer; target-device performance remains open.
- **J10:** automated production validation passes and no new copy was added; no new human editorial review performed.
- **J13–J15:** **BLOCKED**. Owner: platform publishing owner/user to provide HTTPS VK/OK/Yandex cabinets, accounts and host containers. No live platform verification or native partner ads are claimed.

The initial unfiltered browser session false positive is retained as `evidence/t212-browser-results-initial-full-attempt.json`; the corrected session result and all successful focused-section JSON/logs/screenshots remain available. The consolidated `evidence/t212-browser-results.json` distinguishes focused section success from the unconfirmed unfiltered invocation. No video was recorded by the T-212 harness; screenshots and JSON/log evidence were produced.

## Handoff

Implementation is committed separately from this report/evidence. The current branch remains `arena/b13eadef-cross`; no branch switch, reset, rebase, force-push, PR merge, or controller acceptance action was performed. The report/evidence commit HEAD is provided in the completion message. Controller review is required, especially for J5/J6/J8/J10 and blocked J13–J15.
