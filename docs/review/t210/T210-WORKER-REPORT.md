# T-210 worker report — offline daily, statistics and coin shop

**Branch:** `arena/b13eadef-cross`
**Base SHA:** `a22706dca23ab13f9f32908ceb93dd80c1e27d45`
**Implementation SHA:** `c1b80425a26bb79792743bb56b6a1331580b6b6b` (`Implement T-210 offline daily and economy features`)
**Review state:** worker handoff; not accepted.
**Scope:** T-210 only. No T-211, payments, daily reward calendar, online features, SKU, leaderboard or x2-win UI.

## Outcome

Implemented the offline daily puzzle, additive daily attempt/completion persistence, completion-time statistics, centralized coin shop and confirmed-callback rewarded hint/review boundary. The Home screen exposes daily, statistics and shop entry actions. Daily completion is separate from campaign progression and gives zero coins. Existing schema version 1 remains in place.

The implementation and unit/build verification pass. **Focused browser evidence is BLOCKED**: this sandbox has no Playwright browser executable; a temporary Chromium package was tried, but Chromium exits before launch because the OS library `libnspr4.so` is absent. The browser suite therefore produced no screenshots and no pointer/reload/browser pass is claimed. The exact failure is preserved in `evidence/browser-environment-block.json`. T-209 and T-212 browser probes share this missing runtime limitation. Live platform ads also remain BLOCKED without partner live environments.

## Product decisions

- **Daily selection:** calculate a device-local `YYYY-MM-DD` using an injectable date clock and timezone-offset function. Select `dateOrdinal % productionPuzzleCount` after sorting the frozen authored production pack by `order`; development-only fixtures are excluded. Refresh/offline on the same local date yields the same puzzle and date-scoped state. Local midnight switches to a new date key and state.
- **Daily replay/completion:** one record per local date; retain the 31 most recent date keys. A replay is allowed, but completion/statistics are counted only once. Daily completion gives no reward and never writes campaign completion/unlock state. No daily calendar or claim reward was added.
- **Statistics:** use model state at first completion, not UI estimates. Each completed answer ID is one solved word. Mistakes, hints and reviews are the model counters; 50/50 is not counted as a hint. The foreground timer starts after the mode tutorial, pauses for an in-game modal, hidden document and page leave, and resumes on return. Attempt time is persisted as sanitized metadata. The total sums first-completion active time; average is `Math.round(totalTimeMs / levelsCompleted)` in milliseconds, with zero when no levels are complete. Campaign `completed[puzzleId].bestTimeMs` continues to use frozen model `elapsedMs`; the new active clock only feeds the statistics total. Daily best time uses active time.
- **Shop prices:** hint **10** coins, review **10**, 50/50 **15**. The basic single-use aids share a low entry price; the stronger two-letter elimination aid has a modest premium. These are configurable local coin prices, not real-money products.
- **Rewarded grants:** hint/review only. A grant occurs once only after the confirmed rewarded callback. Close, error, unavailable, timeout, skip/failure, duplicate or late callback does not grant. A second same-action request while pending is rejected; timeout settles and releases the pending state. Live ad playback is not asserted.
- **Optional x2:** not implemented because it would require altering or wrapping frozen campaign reward behavior without a demonstrated eligible-fresh-completion boundary.

## Persistence and frozen behavior

- Save schema version remains **1**, using additive `dailyLevel.records` with local date keys, selected production ID, attempt snapshot, completion marker and best daily results. Invalid daily additions are normalized/discarded independently so older campaign data remains loadable. Daily storage is bounded to 31 records.
- Existing stats counters are updated only in repository completion transactions. Campaign statistics update on first campaign completion; replay completion is idempotent. Daily stats have a date-key completion guard. Inventory purchases continue to use the existing atomic repository transaction and operation journal.
- Daily help snapshots are routed to the date-scoped daily record rather than campaign attempt/unlock maps.
- No production content, stable IDs, `QuotePuzzleModel`, validator rules, progression routes, save schema version, campaign reward formula, tutorial/replay zero-reward rule, Fact heading/next order/final no-next behavior, or T-209 visual/audio/touch assets were changed. Existing campaign best-time semantics are explicitly retained. T-212 platform adapters/offline paths were not weakened. No direct SDK or localStorage call was added to scenes.

## Tests and verification

| Command / check | Result | Evidence |
|---|---:|---|
| Baseline `npm ci` | PASS (before implementation) | `evidence/baseline-npm-ci.log` / `.exit` |
| Baseline `npm run verify` | PASS (before implementation) | `evidence/baseline-npm-run-verify.log` / `.exit` |
| Final `npm ci` | PASS, 5 npm audit advisories reported (2 moderate, 1 high, 2 critical); no `audit fix` run | `evidence/t210-npm-ci.log` / `.exit` |
| Final `npm run verify` | PASS: 17 test files, 155 tests; content validator: 13 production puzzles / 87 answers; four platform builds; production isolation scan PASS | `evidence/t210-npm-verify.log` / `.exit` |
| Targeted daily/shop/help/repository tests | PASS (see final full suite) | `tests/t210-daily-shop.test.js`, `tests/help-service.test.js` |
| `git diff --check` | PASS | command run after implementation edits |
| Browser daily/statistics/shop at 360×640 and 390×844 | **BLOCKED** before startup; no screenshots, pointer-tap or reload browser claims | `evidence/browser-environment-block.json`; runner: `scripts/t210-browser-evidence.mjs` |
| T-209 and T-212 browser regressions | **BLOCKED** by same missing OS browser dependency; full unit/platform regression tests run in verify | see browser block JSON and full verify log |
| Live VK/OK/Yandex rewarded playback | **BLOCKED** pending live partner environment; mocked callbacks are not live verification | no live claim |

`npm ci` reported audit advisories. No dependency manifest/lockfile edits were made to resolve them, and no `npm audit fix --force` was run. Production builds emitted pre-existing unresolved font-path and chunk-size warnings; the build and isolation scan passed.

## Evidence index and handoff gaps

- `evidence/t210-feature-summary.json` — daily/date/idempotency, stats reconciliation, shop matrix and rewarded boundaries.
- `evidence/t210-npm-ci.log`, `t210-npm-ci.exit`, `t210-npm-verify.log`, `t210-npm-verify.exit` — final commands and exit codes.
- `evidence/browser-environment-block.json` — browser startup blocker; no synthetic or fabricated screenshots.
- `scripts/t210-browser-evidence.mjs` — Playwright pointer-tap, screenshot and reload-persistence runner, to rerun when Chromium and its OS libraries are available.
- `README.md` and `docs/T210-LOCAL-FEATURES.md` — user-facing and technical behavior.

**Controller review still needs** focused 360×640 / 390×844 real-pointer browser runs with screenshots, reload persistence and zero console/page/network errors, plus T-209/T-212 browser regressions and any desired live-platform verification. This handoff does not self-assign `accepted`.
