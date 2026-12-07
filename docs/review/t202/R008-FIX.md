# T-202 R-008 restart-safe navigation fix

- **Task:** T-202 fix requested by R-008
- **Fix base SHA:** `d55f9df2c4091029b96616cb9bf9b3df7e46ec9b`
- **Branch:** `arena/b13eadef-cross`
- **Worker fix commit:** the commit containing this report; exact HEAD is included in delivery.
- **Scope:** Phaser scene re-entry navigation guards only. No T-203 work; R-007 high-DPI files and behavior were not changed.

## Defect and implementation

Phaser reuses scene instances. Both scene constructors initially set `transitionStarted = false`, but after one navigation the flag stayed `true` when the instance re-entered. `create()` in `CrosswordHomeScene` and `CrosswordGameScene` now resets that guard on every entry. This preserves rapid-input protection within an entry while permitting future transitions after re-entry.

## Regression test proof

Added `tests/crossword-scene-lifecycle.test.js`. It invokes the actual `create()` and navigation methods on the same Home/Game scene prototype instances, while stubbing only rendering helpers.

- **Before fix on base d55f9df:** `npx vitest run tests/crossword-scene-lifecycle.test.js` failed both tests. Second Home→Game and second Game→Home attempted start were ignored; the spies saw one start instead of two.
- **After fix:** same command passed **2/2**. The test double-submits each input within an entry to assert one start, calls `create()` again on the same instance, then asserts the next navigation is accepted.
- The test is behavioral; it does not rely on a source-text-only assertion.

## Browser runtime evidence

Chromium headless; both required environments used DPR2.

- **390×844 mobile:** backing store **1220×2712**; CSS canvas **379.671875×844** at offset **(5,0)**; logical game size **610×1356**; camera viewport **1220×2712**, zoom **2**, `worldView=(0,0,610,1356)`.
- **1440×1000 desktop:** backing **1220×2712**; CSS canvas **449.84375×1000** at offset **(495,0)**; logical size **610×1356**; camera viewport/zoom/worldView match mobile.
- At each DPR2 viewport: **two complete cycles** Home→Game→Back→Home passed with rapid repeated CTA/back input. Tutorial card→Game→Back→Home passed twice. Each checkpoint had exactly one active scene; accumulated start events were Home **4** / Game **4** after the four accepted entries; repeated input did not create duplicates. `notifyReadyCount` stayed **1**.
- CTA pointer world coordinates: mobile `(305, 1161.99999)` vs target `(305,1162)`; desktop `(303.7499,1160.736)` vs `(305,1162)`. Both hit the intended CTA, then the back target returned to Home. No input offset blocked navigation.
- Console/page exceptions: **0**; web off-origin requests: **0**.

## Blocked/delayed Yandex SDK

Yandex SDK request `https://yandex.ru/games/sdk/v2` was intercepted and delayed beyond the 1.8 s Boot timeout. The game reached offline Home, and the shell CTA/back remained usable. Final state was one active `CrosswordHomeScene`, `platformInit="timeout"`, `notifyReadyCount=1`; page exceptions and Console errors **0**, SEVEREX requests **0**. The only Console message was the expected platform-timeout warning.

## Commands (actual results)

- `npm ci` — **pass**, 80 packages installed. npm reported 5 existing dependency advisories (2 moderate, 1 high, 2 critical); no dependency upgrades/audit fix were made.
- `npm test` — **pass**, 40/40 tests across 3 files.
- `npm run validate:levels` — **pass**, 1 production tutorial + 10 dev fixtures = 11 valid puzzles. Expected dev-only `UNUSED_DEV_SYMBOL` warning remains.
- `npm run build:all` — **pass** for Yandex, VK, OK, and Web. Existing Vite >500 kB bundle warning remains.
- `npm run dev -- --host 0.0.0.0` — **pass**, used for the repeated-cycle runtime checks.

Full numerical runtime details are in `runtime-evidence.json`. R-007 DPR2 screenshots are unchanged because this fix affects navigation state only.

## Boundaries

No high-DPI implementation/config, T-201 validator/content/assets, legacy platform/economy, or old scenes were changed in this fix. T-203 remains unstarted. Prior local docs and `.gitignore` are excluded from the implementation commit.
