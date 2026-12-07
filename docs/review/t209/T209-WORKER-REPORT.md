# T-209 — Worker implementation and verification report

## Revision / scope

- Branch: `arena/b13eadef-cross` (active; no control-branch merge performed).
- Required base / `BASE_SHA`: `0c2cfe2055d7931837a573ed07a82149115aa630`.
- Implementation commit / `IMPLEMENTATION_SHA`: `e6ae818` — `Implement T-209 responsive visual and audio polish`.
- Report/evidence snapshot reviewed against implementation HEAD `e6ae818`; the report/evidence commit is the final repository tip. Its full SHA is included in the completion response (a commit cannot contain its own final SHA).
- `WORKER_BRIEF.md` was not changed. Existing unrelated local work (`.gitignore` and the untracked project notes `CROSS_DRIVE_ANALYSIS.md`, `GDD_VK_OK_MINI.md`, `LEVEL1_VISUAL_MECHANICS.md`, `ROADMAP_PROJECT.md`, `SCENE_LEVEL_SPEC_DRAFT.md`) remains outside both commits.

## Implementation

- Switched the shared shell to a light token palette, responsive 610px logical portrait canvas, safe-area padding and responsive Game zones; reduced the excessive side letterboxing at 360×640.
- Reworked Home, Game, quote, answer-row, clue, keyboard, tutorial, Fact and modal presentation. Long quote lines wrap at word boundaries for display only; semantic quote cells, model data, answer order and production text are untouched. The selected answer automatically moves into the visible page. Answer rows now show 2 at a time with 44px+ navigation/touch targets; Home level list remains paginated and reachable.
- Added bundled DejaVu Sans regular/bold with its license and local/reference sprites with vector/text fallbacks. Sprite provenance in `public/assets/crossword/manifest.json` remains explicitly `reference-only-unverified`; no network/CDN assets were introduced.
- Added one game-scoped audio controller with independent `sound` and `music`, gesture-gated looping music, scene/visibility lifecycle handling, disposal and safe handling when WebAudio resume is rejected. Decorative scene transitions honor saved reduced-motion settings.
- Added focused layout/pagination/audio tests and `scripts/t209-browser-evidence.mjs`.

### Frozen behavior confirmation

Production content, quote text/cells, answer strings/order/IDs/rewards, `QuotePuzzleModel`, validator rules, save schema v1, completion and economy semantics, stable-ID loading, lock guards, progression/next semantics, tutorial/replay reward 0, 50/50 guards and transactional inventory, exact Fact heading `Поздравляем!`, final no-next/all-completed replay behavior and callback-only honest ads boundaries were not changed. No fake shop, daily, leaderboard, stats, lives or ad playback features were added.

## Verification

| Command / check | Result |
|---|---|
| `npm ci` | PASS. npm reported 5 existing dependency audit advisories: 2 moderate, 1 high, 2 critical; no audit fix was applied. |
| `npm test -- --reporter=dot` | PASS — 15 test files, 135/135 tests. Includes T-205…T-208 regression suites. |
| `npm run validate:levels` | PASS — 13 production puzzles / 87 answers, 10 DEV fixtures (23 total). Existing expected `UNUSED_DEV_SYMBOL` warning only for `allow-unused-dev.json`. |
| `npm run build:all` | PASS — Yandex, VK, OK, Web. Vite reports the existing >500 kB JS chunk advisory (~1.66 MB minified) and notes the inline font URLs for runtime resolution; font files are present in each distribution under `assets/fonts/`. |
| Production fixture-isolation scans | PASS — all 4 distributions, 3 JS bundles each; no fixture IDs, fixture paths, `crossword-dev-fixtures` or `devPuzzle` references. |
| `git diff --check` | PASS. |
| Browser evidence runner | PASS — headless Chromium, 66 recorded evidence entries, five viewport configurations, 0 page errors, console errors, failed requests or external requests. |

The browser run used `LD_LIBRARY_PATH=/tmp/al2023/lib CHROMIUM_EXECUTABLE_PATH=/tmp/chromium T209_BASE_URL=http://127.0.0.1:3004 npm run test:e2e:t209`. The temporary Chromium and system libraries are sandbox-only, not project dependencies. The generated JSON records base, implementation HEAD, viewport/backing/CSS dimensions, puzzle IDs, audio counts/toggles and error/request arrays.

Browser progression reached 13/13 completed, 120 coins and `levelsCompleted=13`. Replay evidence recorded `tutorial_ru`, reward 0, immediate next `nature-definition-01`, exact heading presence and scrollable long content. All 87 production answers were paginated/visited by layout tests; browser evidence specifically exercises the 9-answer puzzle and its last page, and confirms selected-answer auto-visibility.

## Browser evidence index

All files are in `docs/review/t209/evidence/`; detailed per-file states and viewport metadata are in `t209-browser-results.json`.

| Evidence group | Files / coverage |
|---|---|
| Responsive Home | `home-initial-*` for 360×640, 390×844, DPR2, 596×1280 and desktop 1440×1000; also resume, replay selection, completion and settings. |
| Game shell / responsive | `game-tutorial-*` at all requested viewports/DPR2; `game-keyboard-hidden-*`, acquisition unavailable, review feedback, wrong/correct word and revealed-help states. |
| Modes / production content | `game-mode-tutorial-*`; per-puzzle Game and lock-state screenshots covering all 13 production IDs. Longest quote: `game-longest-quote-culture-synonym-01-390x844.png`. |
| Answer pagination | `game-nine-answers-nature-synonym-01-390x844.png`, `game-nine-answers-last-page-390x844.png`; selected row moves into view. |
| Fact / completion | first completion, zero-reward replay, all-completed replay-to-next, final no-next and long-content Fact screenshots; viewport captures include 360×640, 390×844 DPR2, 596×1280 and desktop. |
| Recordings and machine-readable results | `t209-full-progression.webm`, `t209-audio-settings-probe.webm`, and `t209-browser-results.json`. |

Audio event map observed in browser diagnostics: `select → tile_select`, `success → word_success`, `error → error`, `victory → victory`, `coin → coin`; looping music uses `bgm_theme`. The audio-settings probe independently disabled sound and music and verified both stayed disabled after refresh. **Headless verification confirms Phaser routing/play calls, gesture gating and setting persistence, not human-audible output; audible playback is not verified.**

## Asset/source notes and known gaps

- DejaVu Sans is bundled locally with the included DejaVu/Bitstream Vera license notice.
- Sprite files sourced from the existing local APK reference set remain marked `reference-only-unverified`; their license status is not asserted. UI fallbacks remain available.
- No external fonts, images, audio, CDN calls or SDK assets were added. The browser run observed zero external requests.
- Physical-device audio/autoplay and human audibility cannot be confirmed in headless Chromium. Native ad playback remains outside this UI polish scope and existing honest callback boundaries are unchanged.
- Existing npm audit advisories and the production bundle-size warning remain noted; neither blocked required checks.

---

## R-026 correction addendum

### Revision identity

- `CORRECTION_BASE`: `bc1adb59fce04b50dcc11c29e29cc5dd9741056d`.
- `FIX_IMPLEMENTATION_SHA`: `4beaef27107f0361b829f1984faa9a3d6ac8f23b` (ordinary correction commits `5701b30` and `4beaef2`; no reset, rebase, amend, or control-branch merge).
- `FINAL_REPORT_HEAD`: the separate report/evidence commit is identified in the completion response. Its own SHA is intentionally not embedded in a file committed by that commit.
- This addendum supersedes the earlier browser evidence counts for the R-026 correction only; the preceding report remains the record of the earlier T-209 work.

### Corrections and measurements

- Fixed the Phaser GameObject wheel signature to consume `deltaY` from `(pointer, deltaX, deltaY, deltaZ, event)`. The browser used a real `page.mouse.wheel(0, 700)` on `culture-synonym-01`: body 1103px, mask 1037px, max offset 106px; forward wheel reached 106 and reverse wheel returned to 0.
- Reworked the compact mobile Game layout and actual interactive zones for keyboard keys, answer cells/paging, actions, Help controls and tutorial dismiss. The selected-answer visibility, physical keyboard, locks, guarded 50/50, replay reward 0 and frozen content/model/save behavior remain covered by tests/evidence.
- Pre-fix CSS figures below are **source-derived equivalents** of the old logical hit boxes under the tested 610px logical canvas scale; post-fix values are browser-measured CSS-pixel hit boxes after canvas scaling. DPR2 was measured independently (not inferred from DPR1).

| Target | Before 360×640 | After 360×640 | Before 390×844 | After 390×844 | After 390×844 DPR2 |
|---|---:|---:|---:|---:|---:|
| Keyboard key (43×38 logical) | 25.38×22.43 | 44.26×44.26 | 27.49×24.30 | 44.11×44.11 | 44.11×44.11 |
| Answer cell (minimum 31×44 logical) | 18.30×25.97 | 44.26×44.26 | 19.82×28.11 | 44.11×44.11 | 44.11×44.11 |
| Answer page control (74×74 logical) | 43.67×43.67 | 44.26×44.26 | 47.31×47.31 | 44.11×44.11 | 44.11×44.11 |
| Delete / Next action (118×44 logical) | 69.64×25.97 | 88.52×44.26 | 75.44×28.11 | 88.23×44.11 | 88.23×44.11 |
| Help action height (old 72 logical) | 42.49 | 44.26 | 46.03 | 44.11 | 44.11 |

Additional browser measurements: tutorial dismiss hit height 44.26 / 44.11 CSS px (360×640 / 390×844); Hide and Show keyboard action heights are 44.26 / 44.11; the Fact CTA is 351.64×44.11 at 390×844. The named-zone audit found **zero overlaps and zero out-of-canvas critical zones** in both mobile views and on the long-answer state. Pointer taps passed for both edge keys (Й, Ю), Delete, answer-cell selection and auto-advance, Next, forward/back paging to the ninth answer and last page, long-answer page-forward/back and final cell, and keyboard Hide/Show. All 45 critical interactive zones were checked in each primary touch profile; the long-answer scene checked 47.

The initially dim-looking 360×640 image was a capture during the tutorial-dismiss transition after the script closed the card programmatically. The evidence probe now dismisses the actual named button by pointer and waits 600ms before capture. The regenerated `r026-touch-layout-360x640.png` shows the stable, undimmed gameplay view; matching `r026-touch-layout-390x844.png`, `r026-long-answer-last-cells-390x844.png` and `r026-fact-wheel-bottom-culture-synonym-01-390x844.png` evidence are included.

### Final correction verification

| Check | Final result |
|---|---|
| `npm test -- --reporter=dot` | PASS — 15 files, 140/140 tests. |
| `npm run validate:levels` | PASS — 13 production puzzles, 10 dev fixtures, 23 total; existing expected `UNUSED_DEV_SYMBOL` warning only. |
| `npm run build:all` | PASS — Yandex, VK, OK, Web. Existing Vite font-runtime-resolution and >500kB chunk advisories remain non-blocking. |
| Fixture isolation | PASS — three JS bundles in each of Yandex/VK/OK/Web scanned; no dev fixture IDs, fixture paths, `crossword-dev-fixtures`, or `devPuzzle` markers. |
| `git diff --check` | PASS. |
| Browser suite | PASS — five required viewports (360×640, 390×844, 596×1280, 1440×1000, 390×844 DPR2), 71 screenshots, complete 13-puzzle Home→Game→Fact progression, all-completed replay, final no-next, settings/audio/reduced-motion probes; no page/console errors, failed requests, or external requests. |

Browser result JSON: `docs/review/t209/evidence/t209-browser-results.json` (baseSha is the correction base; implementationSha is `FIX_IMPLEMENTATION_SHA`). It records all 13 completed puzzles, 120 coins, tutorial replay reward 0, the 44px+ CSS target samples including DPR2, real pointer taps, the wheel measurements above, and empty error/request lists. Human-audible audio output remains unverifiable in headless Chromium, as stated in the earlier report.
