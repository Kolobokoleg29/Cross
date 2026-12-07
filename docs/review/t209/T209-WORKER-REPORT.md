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
