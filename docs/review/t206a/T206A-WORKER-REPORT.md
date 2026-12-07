# T-206A worker report — runtime for four clue modes

**Status:** implementation and automated checks complete; required interactive browser evidence remains incomplete because the available sandbox Chromium lacks runtime libraries. Do not treat the unrun browser scenarios as passes.

## Revision

- Branch: `arena/b13eadef-cross`
- Control/base SHA: `9e04ccd96a197e5b69a6156ee9e09fd65639901c`
- Implementation commit SHA: `02843a9` (`Implement T-206A four-mode runtime and tutorials`)
- Report and evidence: `docs/review/t206a/` (this report and `evidence/browser-evidence.json`)

## Implementation

- Added `src/data/crossword-runtime-content.js`. Production loads `getPuzzleById('tutorial_ru')`, clones content, normalizes puzzle `mode` and each answer `type`, then validates with the accepted validator. `standard` and unknown values map to `definition`; development warnings are emitted once per distinct value. Presentation metadata (`composeGroups`, locks, quote line data, etc.) remains intact. Default production lookup is the exact embedded tutorial; a missing or invalid dev ID falls back to that tutorial.
- Added a development-only, lazy fixture registry in `src/data/crossword-dev-fixtures.js`. `?devPuzzle=<fixture-id>` is the explicit query flag. Exact IDs and supported fixture classes are documented in `docs/review/t206a/DEV_FIXTURES.md`. Production compilation statically removes the development query branch and fixture registry.
- Added type presentation through the existing clue view model and `CluePanel`: definition/synonym/antonym use `Вопрос:`, compose uses `Загадка:` and displays its `composeGroups`. Compose uses the existing ordinary Cyrillic ЙЦУКЕН keyboard and accepted model only.
- Added first-use cards backed by exact source keys from `reference/apk/localization-relevant.tsv`: definition `regular_title`, `regular_tip_1`, `regular_tip_2`; synonym `synonyms_title`, `synonyms_tip_1`, `synonyms_tip_2`; antonym `antonyms_title`, `antonyms_tip_1`, `antonyms_tip_2`; compose `compose_3_title`/`compose_4_title`, `compose_4_tip_1`, and the matching `compose_3_tip_2`/`compose_4_tip_2`. Bold markup is stripped before Phaser text display; words/examples are otherwise unchanged. The card exposes `Понятно`, leaves Back clickable, gates input only while open, and immediately restores input when closed.
- Added optional, backward-compatible `modeTutorials` flags in the cross profile with per-mode `hasSeenModeTutorial` / `markModeTutorialSeen` methods. Older profiles load with an empty object. Development attempts retain fixture puzzle IDs and use a separate `dev` topic cursor; development fixture completion clears only its attempt and never records production completion/reward.

## Verification

- `npm ci` — pass. npm audit reports 5 advisories (2 moderate, 1 high, 2 critical); no forced dependency changes made.
- `npm test` — pass, 100 tests in 8 files.
- `npm run validate:levels` — pass: 1 production puzzle and all 10 development fixtures validate. Existing `allow-unused-dev` warning remains.
- `npm run build:all` — pass for Yandex, VK, OK, and Web. Existing >500 kB minified chunk warnings remain.
- Production asset inspection — pass for all four platform builds: no fixture IDs, no compact serialized fixture records, and no `devPuzzle` flag in production JavaScript assets. Source localization includes prescribed example terms and public dictionary assets contain general vocabulary; this scan concerns fixture identifiers/records in executable JS, not generic vocabulary strings.
- `git diff --check` — pass.
- Tests exercise all four mode view models, exact localization mappings, compose group forms, one-time persisted per-mode flags/backward compatibility, runtime normalization/fallback, and model autoplay to `levelComplete` for all 10 fixtures.
- Local Vite HTTP smoke returned 200 for the app, query URL, scene, loader, tutorial card, and dev fixture registry. This is not browser interaction evidence.

## Browser evidence gap

A scoped Playwright attempt was made. Playwright Core and npm-packaged headless Chromium were installed outside the repository, but Chromium exited before opening a page because this sandbox is missing `libnspr4.so` and `libnss3.so`. No screenshots/video or browser-driven flows were produced. Browser console/network, accessibility tree, and raw-storage inspection are therefore **not run**, not inferred from HTTP checks. The exact gap and route smoke are machine-recorded in `docs/review/t206a/evidence/browser-evidence.json`.

The required production tutorial close/refresh/resume scenario, four visual mode flows and dimensions (390×844, 360×640, desktop), and browser privacy/console/network checks still need browser-capable evidence before full R-017 acceptance.

## Scope confirmations

- `src/game/QuotePuzzleModel.js`, `src/data/crossword-content.json`, validator rules, and licenses were not modified.
- Production default remains the exact `tutorial_ru`; dev fixture IDs/records are absent from production JavaScript assets and do not enter production progression.
- Mode cards do not persist in the model; closing immediately enables input and saves the independent flag through the cross-profile repository.
- Compose uses only the existing keyboard/model behavior; no drag-and-drop or new input rules.
- No T-206B/T-207 work, production puzzles, progression/unlock, hint/review/shop/IAP/rewarded features, or unrelated local documents were started or staged.
