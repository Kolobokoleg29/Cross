# T-207 / R-020 Worker Report

## Revision and scope

- Branch: `arena/b13eadef-cross`
- Base/control SHA: `86473307e2c845e6c024cf62a32faa067ad66d69`
- Implementation SHA: `0d864c41ffcf4e2a59d6193f9139c7269c27c0ba`
- Final report content HEAD: `0d864c41ffcf4e2a59d6193f9139c7269c27c0ba` (implementation/evidence commit). This exact-SHA amendment is committed separately; the final branch HEAD including that report-only commit is included in the completion message.
- Scope: help actions, lock presentation, 50/50 input, repository-backed inventory and truthful acquisition only.

## Implementation

- Added `src/game/HelpService.js`, a Phaser/DOM-free coordinator for hint, review and 50/50. It checks repository inventory before calling the frozen model, rejects model errors/duplicate reviews without spending, rolls the model back if the inventory transaction cannot commit, and persists the changed snapshot in the same repository commit as consumption.
- Added additive `CrosswordProgressRepository.applyInventoryOperation()` and `grantInventory()` APIs. Consumption, non-complete attempt snapshot and operation journal update commit together; reward grants are journaled by operation ID. Existing save schema, operation journal, and T-205 completion/economy path remain in place.
- Added visible `3 / 1 / 0` inventory values and three controls; review clean/error modal texts match the Russian reference. Closed errors remain editable. Help controls reject rapid repeated taps; model duplicate-review and 50/50 guards remain authoritative.
- `CyrillicKeyboard` disables only model-provided 50/50 exclusions; `CrosswordGameScene.enterLetter()` applies the same guard for physical keyboard input. Required letters stay active.
- `AnswerRowsView` uses distinct palettes and glyphs for `single`, `double`, `question`, and `doubleQuestion`; question variants keep their symbol/index hidden. The view derives lock state only from model state.
- Web advertises `ads:false` and its adapter no longer auto-rewards. Yandex SDK absence no longer auto-rewards. The scene offers rewarded only when platform capability and native SDK/bridge are present, via `PlatformManager.showRewardedVideo`. Repository grant occurs only in the reward callback. A request stays locked through terminal close/error; duplicate reward callbacks are ignored. No shop, price, SKU, or IAP was introduced.
- Scene logs help actions only through `AnalyticsManager.logEvent`; the new service contains no Phaser/DOM dependency or direct storage/SDK access.

## Acquisition matrix

| Platform/path | Result |
| --- | --- |
| Web (`ads:false`) | Truthful unavailable modal; no ad invocation, model operation, or grant. `WebAdapter` cannot synthesize a reward. |
| Yandex | Request only when `ysdk` exists; only the SDK's confirmed reward callback grants; missing SDK reports unavailable. |
| VK | Request only when bridge exists; adapter's confirmed native `result === true` callback is the only grant path. |
| OK | Request only when FAPI exists; the adapter's rewarded completion callback is the only grant path. |
| Close, fail, error, unavailable, repeated callback | No grant; same operation ID can be applied once at most. |

Native platform SDKs were not available for live ad playback in this browser environment. Their callback contracts were tested through mocked `PlatformManager` callbacks; Web was exercised in-browser and remained unavailable.

## Verification

- `npm ci` — passed (80 packages installed; npm reported 5 dependency audit findings: 2 moderate, 1 high, 2 critical; no audit fix was applied).
- `npm test` — passed, 114 tests across 10 files (104 accepted tests plus 10 T-207 tests).
- `npm run validate:levels` — passed: 13 production puzzles, 87 answers, 228 symbols. Existing dev-only warning remains for `allow-unused-dev.json` (`UNUSED_DEV_SYMBOL`, code 3).
- `npm run build:all` — passed for Yandex, VK, OK, and Web. Vite reports existing >500 kB chunk-size warnings.
- Production bundle scan for `devPuzzle`, dev fixture names/IDs, and development registry references — clean for all four bundles.
- `git diff --check` — passed.

New coverage includes transactional consume/grant and reload, service hint/review/50/50 paths, unavailable/close/error/confirmed/duplicate/double rewarded callbacks, lock view-model kinds/question-index hiding, physical 50/50 guard, and disabled onscreen-key behavior.

## Fresh browser evidence

See [`evidence/runtime-evidence.json`](evidence/runtime-evidence.json) and the listed PNG/WebM artifacts under `docs/review/t207/evidence/`.

- 390×844: actual tutorial first-use card, clean review, error review and correction, hint with quote update, zero-inventory 50/50 acquisition, and reload/resume. The video covers the review-error → hint → reload/resume → unavailable-acquisition path.
- Rapid duplicate hint tap: two taps consumed one hint (3→2).
- 360×640 touch and 1440×900 desktop: layout fit and one onscreen key input verified. The desktop physical key path and 390×844 physical correction path were also exercised.
- Tutorial solved through all four answers, completed, returned Home and replayed fresh with no completed answers restored.
- All four lock kinds were rendered through the production model and `AnswerRowsView` in a temporary in-memory browser harness. Correct neighbors unlocked each according to model rules. The unlocked snapshot was saved through the repository API, the page was reloaded, and a fresh model restored all four unlocked states without errors. The accepted Home runtime intentionally exposes only the tutorial (which has no locks); no production content/tutorial/dev-fixture file was changed.
- Across the measured browser sessions: zero console errors, zero page errors, zero failed requests, zero external requests. Gameplay is canvas-rendered (`document.body.innerText` empty); saved profile inspection found no raw expected-answer strings.
- `fiftyFifty` starts at zero in the production tutorial, so the actual UI exercise verifies the no-free-resource/unavailable path. Successful 50/50 apply, exact disabled set, required-letter retention, and snapshot restoration are covered by model/service tests.

## Frozen scope confirmation and known gaps

- `QuotePuzzleModel.js`, `QuoteContentValidator.js`, production crossword content, accepted tutorial text, and T-205 schema/economy semantics were not changed.
- No fake Web/Yandex fallback reward remains. No T-208 or later work, progression UI, Fact/Win/Next flow, shop/SKU/IAP, or new mechanic was started.
- Browser rewarded completion on a live partner SDK was not possible here; mock callback tests cover reward, close, error, duplicate and distinct-request IDs.
- Existing build-size and dev-only validator warnings are documented above; no task-specific test/build failures remain.
