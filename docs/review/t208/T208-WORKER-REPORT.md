# T-208 / R-023 — worker report

## Revision and scope

- Branch: `arena/b13eadef-cross`
- Required base SHA: `40b0eef9bee783f4ea46c34260812f23fb758144`
- Implementation SHA: `691d117f8c2f061d2f298e5173fdb8b9587c270b` (`Implement T-208 crossword progression flow`)
- Report snapshot HEAD (implementation revision reviewed before adding this report/evidence commit): `691d117f8c2f061d2f298e5173fdb8b9587c270b`
- The report/evidence commit is the final repository tip; its full SHA is included in the task completion response.
- Pre-existing unrelated worktree changes were preserved and excluded: `.gitignore`, `CROSS_DRIVE_ANALYSIS.md`, `GDD_VK_OK_MINI.md`, `LEVEL1_VISUAL_MECHANICS.md`, `ROADMAP_PROJECT.md`, `SCENE_LEVEL_SPEC_DRAFT.md`.

## Implemented

- Added a pure `ProgressionModel` based on `getOrderedPuzzles()`: tutorial availability, completed-prefix unlocks, lock/current/completed state, ordered topics and puzzles, solved totals, first available and next/no-next selectors. Unlock decisions are based on completion markers, not topic grouping.
- Runtime loader now resolves any embedded production puzzle ID in both DEV and production modes, retains validated DEV-only fixture loading, and keeps the tutorial fallback. The Game scene accepts explicit puzzle IDs and denies locked/unknown production routes before creating a puzzle model or attempt.
- Replaced the static Home shell with repository-backed coins, inventory counts, solved count, selected theme/puzzle, status rows, play/continue/replay action, and settings. Attempt metadata and `currentPuzzleByTopic` now use the production `topicId`; save schema remains version 1.
- Added additive repository settings access/save methods for sound, music, and reduced motion. Settings apply to available Phaser sound instances and scene fades; reduced-motion mode skips those transitions.
- Completion now records the definition reward via the existing repository completion operation before routing once to Fact. Replay is idempotent and reports zero reward. Fact shows real puzzle metadata, completion text, fact, clue/answer pairs and the correct next-topic/next-puzzle/list CTA.
- Added progression, runtime loader, settings/metadata and scene navigation tests; replaced the obsolete assertion that Fact must never be entered.
- Added Playwright browser evidence runner at `scripts/t208-browser-evidence.mjs`.

## Verification

- `npm ci` — passed. npm reported **5 audit advisories** (2 moderate, 1 high, 2 critical); no audit-fix changes were made.
- `npm test` — passed: **13 files, 122 tests**.
- `npm run validate:levels` — passed: **13 production puzzles / 87 answers**, 10 DEV fixtures. Existing validator warning: `allow-unused-dev.json` has an unused DEV-only symbol.
- `npm run build:all` — passed for Yandex, VK, OK, and Web. Vite emitted the existing large-chunk advisory (largest JS chunk ~1.65 MB minified).
- Fixture isolation scan — passed for `dist-yandex`, `dist-vk`, `dist-ok`, `dist-web`; no fixture IDs or fixture paths found.
- `git diff --check` — passed.
- `LD_LIBRARY_PATH=/tmp/al2023/lib npm run test:e2e` — passed in headless Chromium at 390×844, 360×640, and 596×1280. The run solved all 13 ordered production puzzles, checked tutorial first-run/replay reward 0, verified locked direct access creates no attempt, settings persistence, sequential CTA routes and final no-next CTA. Final repository state: 13 completed, 120 coins, `levelsCompleted=13`. **0** page errors, console errors, failed requests, or external requests.
- Browser evidence runner drove Home/settings/CTA with real canvas pointer input; puzzle answers were supplied through the active Game scene model from the page context so every production definition and completion path could be exercised consistently. Physical keyboard mapping remains covered by the existing unit/lifecycle tests.
- Chromium was supplied by a temporary, untracked `@sparticuz/chromium` install for this sandbox run (system libraries via `/tmp/al2023/lib`); it is not added to the project lockfile. On a clean checkout, install a Playwright-compatible browser before invoking `npm run test:e2e`.

## Evidence

Directory: `docs/review/t208/evidence/`

- `home-390x844.png`
- `home-360x640.png`
- `home-596x1280.png`
- `tutorial-game-390x844.png`
- `fact-tutorial-390x844.png`
- `fact-replay-zero-reward-390x844.png`
- `fact-final-no-next-390x844.png`
- `settings-modal-390x844.png`
- `home-replay-selected-390x844.png`
- `home-complete-390x844.png`
- `t208-progression-390x844.webm`

## Known gaps / non-blocking notes

- Playwright's Chromium binary is not vendored or committed; a compatible browser installation is required for `test:e2e` outside this sandbox.
- The four production bundles still emit Vite's >500 kB chunk advisory. This task did not include broader bundle splitting.
- npm audit's five advisories and the DEV-fixture validator warning are noted above; neither failed the required checks.
