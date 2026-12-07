# T-202 runtime and implementation report

- **Task:** T-202 — Portrait shell and new scene graph
- **Base SHA:** `bec76ec9330fd4b4e9d1472ce775011232f834f2`
- **Worker branch:** `arena/b13eadef-cross`
- **Worker commit:** the commit containing this report (exact HEAD is provided with delivery)
- **Scope:** T-202 only. No T-203 model/gameplay, T-204 input UI, T-205 persistence/economy, or T-206 content work.

## Changes

- Replaced the active `src/main.js` flow with a 610×1356 Phaser configuration using `FIT`, `CENTER_BOTH`, device-pixel-ratio resolution capped at 2, and multi-pointer input. Removed the old session/analytics/eventBus wrapper and the old scene imports.
- Registered only `CrosswordBootScene`, `CrosswordPreloadScene`, `CrosswordHomeScene`, `CrosswordGameScene`, and `CrosswordFactScene`. Legacy scene/component files remain untouched and are not part of this active flow.
- Added timeout/offline handling for platform initialization, idempotent scene transitions, and a one-shot `notifyReady` callback issued when Home has rendered. Audio resume is gesture-based; there is no autoplay.
- Preload uses only the whitelisted `BackButtonIcon`; Home/Game vector styling remains usable if that optional image is missing. Home's tutorial card and primary CTA both navigate to the actual Game shell. Game's back control returns to Home; reserved areas are intentionally non-interactive. Fact is registered but unreachable from this flow.
- Added layout/runtime helpers and six shell tests; no changes to tutorial content, validator fixtures, platform adapters, economy, or existing legacy scenes.

## Files changed

- `src/main.js`, `index.html`
- `src/game/crosswordShellLayout.js`, `src/game/crosswordRuntime.js`
- `src/scenes/CrosswordBootScene.js`, `CrosswordPreloadScene.js`, `CrosswordHomeScene.js`, `CrosswordGameScene.js`, `CrosswordFactScene.js`, `crosswordShellHelpers.js`
- `tests/crossword-shell.test.js`
- `docs/review/t202/` runtime screenshots and evidence

## Screenshots

Actual Chromium runtime screenshots (PNG), with full viewport framing:

- Home: `home-360x640.png`, `home-390x844.png`, `home-596x1280.png`, `home-desktop-portrait.png`
- Game shell, including its working back affordance: `game-360x640.png`, `game-390x844.png`, `game-596x1280.png`, `game-desktop-portrait.png`
- Return-to-Home after back: `back-360x640.png`, `back-390x844.png`, `back-596x1280.png`, `back-desktop-portrait.png`
- Boot and Home under blocked Yandex SDK: `boot-sdk-blocked-390x844.png`, `home-sdk-blocked-390x844.png`

The desktop viewport was 1440×1000; Phaser displayed a centered 450×1000 portrait canvas without stretching. Other canvas CSS sizes were 288×640, 380×844, and 576×1280, respectively. `runtime-evidence.json` records the browser checks and request scope.

## Runtime, Console, and Network

- Chromium/Playwright check passed at all four requested viewports. Home → Game → Back → Home worked; repeated rapid touch/click calls left one active scene and did not duplicate the ready notification. The tutorial card also opened the Game shell.
- Web mode: no page exceptions or Console errors; no off-origin requests. Runtime fetched local Vite modules plus one local asset, `/assets/crossword/BackButtonIcon.png`. No dictionaries, WordWheel, old UI, or SEVEREX/reference hosts were requested.
- Offline platform scenario: Yandex SDK request `https://yandex.ru/games/sdk/v2` was intercepted/delayed by the test harness. Boot hit the configured 1.8 s timeout, continued to Home, and the dev diagnostic showed `platformInit: "timeout"` and `notifyReadyCount: 1`. No page exceptions or Console errors occurred; only the expected platform-timeout warning and one ready info log were emitted. No SEVEREX or other third-party requests were made.
- Dev-only `window.__WORD_CROSS_DIAGNOSTICS__` provides active scene, canvas, registered scenes, platform result, and ready count for review. It is not exposed in production.

## Commands and actual results

- `npm ci` — **pass**, 80 packages installed. npm reports 5 pre-existing dependency advisories (2 moderate, 1 high, 2 critical); no audit fix or dependency upgrade was attempted.
- `npm test` — **pass**, 2 files / 33 tests (27 validator + 6 shell).
- `npm run validate:levels` — **pass**, 1 production tutorial and 10 valid dev fixtures. Expected `UNUSED_DEV_SYMBOL` warning remains for `allow-unused-dev.json`.
- `npm run build:web` — **pass**.
- `npm run build:vk` — **pass**.
- `npm run build:ok` — **pass**.
- `npm run build:yandex` — **pass**.
- `npm run build:all` — **pass** for Yandex, VK, OK, and Web.
- `npm run dev -- --host 0.0.0.0` — **pass**, Vite served port 3000 and the runtime screenshots/checks above were captured.

Vite emits its existing bundle-size warning (>500 kB); builds still exit 0. The content validator emits the expected dev-fixture warning noted above.

## Known gaps / asset notes

- This is only the Home/Game shell. The Game scene intentionally has no answers, keyboard, puzzle completion, fact transition, progress, save, currency, or rewards. Those remain later assigned tasks.
- Home is offline-capable and the CTA does not depend on a platform SDK. No production puzzle pack was added.
- The one loaded image, `BackButtonIcon`, is from the T-201 whitelist and remains `reference-only-unverified`. Its license status was not changed. All other shell artwork is vector-rendered; replace/clear the reference-derived asset before public release unless licensed.
- Existing large-bundle warning and dependency advisories are not addressed in T-202.
