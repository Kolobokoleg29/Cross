# T-202 R-007 high-DPI fix

- **Task:** T-202 fix requested by R-007
- **Fix base SHA:** `a844d10508dcba02265575070bec18b58e5af6d2`
- **Branch:** `arena/b13eadef-cross`
- **Worker fix commit:** the commit containing this report; exact HEAD is included in delivery.
- **Scope:** high-DPI backing store and its regression/runtime evidence only. No T-203 work.

## Implementation

Phaser 3.90 does not consume the former top-level `resolution` field to size its canvas backing store. The replacement installs a `ScaleManager.preBoot` wrapper: after Phaser parses the logical 610×1356 dimensions, `applyHighDpiBackingStore` scales `baseSize` and the renderer backing to a capped DPR of 2 *before renderer creation*. `gameSize` remains 610×1356. This avoids resizing a live renderer after scenes start.

At DPR>1 each Crossword camera uses the physical backing viewport and the DPR zoom, with its world top-left held at logical (0,0). DPR1 keeps Phaser's normal camera configuration unchanged. Phaser's scale refresh and pointer→camera transform preserve mapping to the original logical coordinates.

Regression coverage now verifies physical canvas dimensions, unchanged logical game size, pre-renderer preparation, camera zoom/viewport/world origin, and DPR clamping. The main-entry test verifies that the preBoot path actually invokes the backing-store setup.

## DPR2 runtime evidence

Chromium headless checks used `deviceScaleFactor: 2` and captured Home, Game, and Back at both requested environments:

### Mobile 390×844, DPR2

- `window.devicePixelRatio`: **2**
- backing store: **1220×2712**
- CSS canvas: **379.671875×844**, offset **(5, 0)**
- Phaser `gameSize`: **610×1356**
- camera viewport: **1220×2712**, zoom **2**, world view **(0,0)–(610,1356)**
- tapping the Play CTA arrived at pointer world **(305, 1161.99999)** for logical target **(305,1162)**; Game and Back completed.

### Desktop 1440×1000, DPR2

- `window.devicePixelRatio`: **2**
- backing store: **1220×2712**
- CSS canvas: **449.84375×1000**, offset **(495, 0)**
- Phaser `gameSize`: **610×1356**
- camera viewport: **1220×2712**, zoom **2**, world view **(0,0)–(610,1356)**
- Play click arrived at pointer world **(303.7499,1160.736)** for target **(305,1162)** (delta about **−1.25, −1.26** logical px); Game and Back completed.

No page exceptions or Console errors occurred. `notifyReadyCount` remained 1. Full machine-readable values are in `runtime-evidence.json`.

Screenshots:

- `dpr2-home-390x844-dpr2.png`, `dpr2-game-390x844-dpr2.png`, `dpr2-back-390x844-dpr2.png`
- `dpr2-home-desktop-1440x1000-dpr2.png`, `dpr2-game-desktop-1440x1000-dpr2.png`, `dpr2-back-desktop-1440x1000-dpr2.png`

The original DPR1 screenshot set was regenerated after this fix. Those four viewports retain logical/backing 610×1356, FIT sizing, Home/Game/Back behavior, one active scene, and no external requests.

## SDK timeout check repeated

Yandex mode was loaded with `https://yandex.ru/games/sdk/v2` intercepted by the browser harness and the response delayed beyond the 1.8 s boot timeout. Boot advanced to Home offline; diagnostics reported `platformInit: "timeout"`, Home, and `notifyReadyCount: 1`. There were zero page exceptions, Console errors, and SEVEREX requests; only the expected offline-timeout warning was present. Boot/Home captures are `boot-sdk-blocked-390x844.png` and `home-sdk-blocked-390x844.png`.

## Commands

- `npm ci` — **pass**, 80 packages installed; npm reports 5 existing dev-tree advisories (2 moderate, 1 high, 2 critical). No dependency update or audit fix was made.
- `npm test` — **pass**, 38/38 tests (27 content validator + 11 shell/DPI).
- `npm run validate:levels` — **pass**, 1 production tutorial + 10 valid dev fixtures; expected `UNUSED_DEV_SYMBOL` dev-fixture warning.
- `npm run build:all` — **pass** for Yandex, VK, OK, and Web. Existing Vite chunk-size warning (>500 kB) remains.
- `npm run dev -- --host 0.0.0.0` — **pass**; DPR1/DPR2 runtime checks ran against Vite.

## Remaining notes

- Puzzle input, completion, fact transition, progress/save/economy remain intentionally outside the shell (T-203+).
- Full offline reload after a prior online initialization remains unverified; do not treat it as accepted by this fix.
- Delayed live SDK behavior after the timeout and real platform-container checks remain for T-212.
- `BackButtonIcon` remains `reference-only-unverified`; replace or obtain approval before public release.
