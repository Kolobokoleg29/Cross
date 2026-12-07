# T-207 / R-020 Worker Report

## Revision and scope

- Branch: `arena/b13eadef-cross`
- Base/control SHA: `86473307e2c845e6c024cf62a32faa067ad66d69`
- Original implementation SHA: `0d864c41ffcf4e2a59d6193f9139c7269c27c0ba`
- R-021 implementation SHA: `69b85c14283382714bcd52f4274570ca72b4ff4e`
- Final report HEAD: the report/evidence commit after the three fix commits; exact SHA is included in the completion message.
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
- `npm test` — passed, 116 tests across 11 files (114 tests at the first T-207 pass plus the two R-021 regressions).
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

## R-021 acceptance remediation (base `08a6287058f280c596e5e408b24e6740128a58e3`)

Three focused fix commits were applied above the prior worker HEAD:

1. `a6cbb6e803b95604d5de80e37e7a2d1439354c2a` — disabled 50/50 key precedence and regression.
2. `bdaed0d1ef7a638bdfb3981ecbc1eb591b4ed662` — BasePlatformAdapter error/close-only fallback and probe test.
3. `69b85c14283382714bcd52f4274570ca72b4ff4e` — Russian review pluralization and count tests.

Changes:

1. The `disabledLetters` set now overrides both prior `wrong` and `correct` key marks. A component regression checks `В` (previously wrong) and `Г` (previously correct) for the exact disabled color `#718098` and confirms neither invokes its callback.
2. `BasePlatformAdapter.showRewardedVideo()` is error/close-only when no native implementation can confirm a view. A direct-probe unit test verifies reward is never called.
3. Review count wording now uses Russian 1 / 2–4 / 5+ plural rules with 11–14 exceptions. Unit cases cover 1, 2, 4, 5, 11, 12, 14 and 21; a fresh browser review with five marked errors displayed `5 ошибок`.

Targeted browser regression: at 390×844, entered `Ю` as a wrong q3 letter, selected q1, applied a test-seeded 50/50 through the repository API, and verified `Ю` rendered `#718098` while inventory moved from 1 to 0. After a full page reload the q3 wrong entry, q1 50/50 state and disabled color remained. The same browser session also captures the review-five-errors → 50/50 → reload flow in `evidence/r021-targeted.webm`. Targeted browser errors, failed requests and external requests were all zero.

The three fix commit SHAs are listed above; the final report HEAD is stated in the completion message.

## Frozen scope confirmation and known gaps

- `QuotePuzzleModel.js`, `QuoteContentValidator.js`, production crossword content, accepted tutorial text, and T-205 schema/economy semantics were not changed.
- No fake Web/Yandex fallback reward remains. No T-208 or later work, progression UI, Fact/Win/Next flow, shop/SKU/IAP, or new mechanic was started.
- Browser rewarded completion on a live partner SDK was not possible here; mock callback tests cover reward, close, error, duplicate and distinct-request IDs.
- Existing build-size and dev-only validator warnings are documented above; no task-specific test/build failures remain.
