# T-208 / R-024 — worker report

## Revision and scope

- Branch: `arena/b13eadef-cross`
- Required base SHA for this R-024 correction: `ebd326aed9b1e710f2b064ffa0767d4862d105d4`
- R-024 implementation SHA: `841be5bf6eb69b1f2777544e92265371072d8922` (`Fix T-208 R-024 acceptance regressions`)
- Report snapshot HEAD: `841be5bf6eb69b1f2777544e92265371072d8922` (implementation revision reviewed before the report/evidence commit)
- The report/evidence commit is the final repository tip; its full SHA is included in the task completion response.
- Existing unrelated worktree changes were preserved and excluded: `.gitignore`, `CROSS_DRIVE_ANALYSIS.md`, `GDD_VK_OK_MINI.md`, `LEVEL1_VISUAL_MECHANICS.md`, `ROADMAP_PROJECT.md`, `SCENE_LEVEL_SPEC_DRAFT.md`.
- No `WORKER_BRIEF.md` changes. T-209, visual/audio work, shop, daily, stats, lives, and new mechanics remain out of scope.

## R-024 corrections

- **Home stale selection / Continue:** a saved attempt for the current progression puzzle takes priority over stale selection retained by the reused Home scene. Other resumable topic attempts are considered next; intentional selection remains available when there is no conflicting resumable attempt. Regression coverage exercises stale `tutorial_ru` selection versus an active order-1 attempt, asserting selection and `Продолжить`. Browser evidence covers tutorial replay → Fact → next/order 1 → enter and save a letter → Back → Home.
- **Fact heading:** Fact now renders the exact required heading `Поздравляем!`. Unit/source and browser assertions verify the exact Text object; browser checks each Fact result.
- **Next puzzle semantics:** `getNextPuzzle(id)` returns the immediate next puzzle in production content order regardless of completion state. It returns `null` for an unknown ID or the final production puzzle. Tests cover sequential completion, replay after later completions, tutorial replay when all 13 puzzles are complete, and no-next at the last puzzle. There is no need for a separate next-incomplete selector in the current flow.

## Verification

- `npm ci` — passed. npm reported **5 audit advisories** (2 moderate, 1 high, 2 critical); no audit-fix changes were made.
- `npm test` — passed: **13 files, 125 tests**.
- `npm run validate:levels` — passed: **13 production puzzles / 87 answers**, 10 DEV fixtures. Existing validator warning: `allow-unused-dev.json` has an unused DEV-only symbol.
- `npm run build:all` — passed for Yandex, VK, OK, and Web. Vite emitted the existing >500 kB chunk advisory (largest JS chunk ~1.65 MB minified).
- Production bundle-isolation scan — passed for `dist-yandex`, `dist-vk`, `dist-ok`, and `dist-web` (3 JavaScript bundles each): no DEV fixture IDs, fixture paths, or `devPuzzle` references found.
- `git diff --check` — passed.
- `LD_LIBRARY_PATH=/tmp/al2023/lib CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npm run test:e2e` — passed in headless Chromium at 390×844, 360×640, and 596×1280. It exercised all 13 sequential production puzzles, replay reward 0, immediate next after replay with all 13 completed, the new Home return/resume regression, exact Fact heading, locked direct access, settings persistence, and final no-next behavior. Final state: 13 completed, 120 coins, `levelsCompleted=13`. **0** page/console errors, failed requests, or external requests.
- The Playwright-compatible Chromium executable is an ephemeral sandbox binary at `/tmp/chromium`; system libraries were supplied via `/tmp/al2023/lib`. It is not committed or added to the project lockfile. A clean checkout needs a compatible browser before `test:e2e` can run.

## Evidence

Directory: `docs/review/t208/evidence/`

- New targeted Home regression: `home-return-resume-390x844.png`
- New all-completed replay / immediate-next Fact: `fact-replay-all-completed-next-order1-390x844.png`
- Updated Fact/replay/final screenshots: `fact-tutorial-390x844.png`, `fact-replay-zero-reward-390x844.png`, `fact-final-no-next-390x844.png`
- Updated sequential progression recording: `t208-progression-390x844.webm`
- Other viewport and state captures: `home-390x844.png`, `home-360x640.png`, `home-596x1280.png`, `tutorial-game-390x844.png`, `settings-modal-390x844.png`, `home-replay-selected-390x844.png`, `home-complete-390x844.png`

## Known gaps / non-blocking notes

- Native partner ad playback and physical devices were unavailable; existing T-207 callback-only boundaries remain unchanged.
- Playwright Chromium is not vendored or committed; the local binary and libraries used for this run are temporary sandbox resources.
- Production bundles retain Vite's large-chunk advisory. Broader code splitting is outside this task.
- npm audit's five advisories and the DEV-fixture validator warning are noted above; neither failed the required checks.
