# T-205 Worker Report — Crossword progress repository, resume, transactions

**Task / assignment:** T-205 / R-015.
**Control base SHA:** `95f05ceb0c3ee7e8acb15ebbdbdc61c5ba377c25`.
**Worker implementation + evidence SHA:** `59e1716148b695b46db51485f975281c02951fe2`.
**Implementation commits:** `06195ef` (`T-205 add local progress and economy transactions`), `52156c8` (`T-205 report quarantine status accurately`), `59e1716` (final browser evidence).
**Report SHA:** the report is published in a separate ordinary commit after this implementation/evidence SHA; the publication SHA is included in the final handoff. The report's first-publication SHA will be recorded here by the follow-up metadata commit.

## Synchronization and ancestry

The worker branch `arena/b13eadef-cross` was fast-forwarded with `git merge --ff-only` from `2c67709` to the requested control HEAD `95f05ceb0c3ee7e8acb15ebbdbdc61c5ba377c25`. The control history includes T-204 integration merge `d77426febead5295ab0f106e410bac57d5c5e7f6` and the R-014 acceptance / R-015 assignment commit. T-204 implementation `b04ed92392cc10b955f0975475cac0c0c1fe68cb` and report `2c67709fbbf458a8eedb6312c08ea71ee01690f3` are ancestors of the control base.

## Changed files

Production:

- `src/repositories/CrosswordProgressRepository.js` — one-document profile repository, validation, attempt storage, completion and generic transactions, two-tab event policy.
- `src/game/EconomyService.js` — reward, spend, buy and refund facade.
- `src/repositories/StorageAdapter.js` — backward-compatible options for exact namespaced key, disabling legacy migration, corruption backup and save status. Existing repository defaults retain legacy behavior.
- `src/scenes/CrosswordGameScene.js` — model restore, 300 ms autosave, completion transaction and Back/pagehide/hidden-visibility/shutdown flush/cleanup.

Tests:

- `tests/crossword-progress-repository.test.js`
- `tests/crossword-scene-lifecycle.test.js`
- `tests/crossword-ui-view-models.test.js` (scope assertion now explicitly permits the new T-205 repository/service while continuing to prohibit legacy/storage/platform imports in T-204 views)

Browser evidence is committed under `docs/review/t205/evidence/`. Files include four requested viewport screenshots and WebM clips, completion and mid-word screenshots, desktop physical-keyboard restore recording, and machine-readable `browser-evidence.json`, `viewport-evidence.json`, `completion-replay-cycles.json`, `final-persistence-smoke.json`, and `desktop-browser-evidence.json`.

The unrelated pre-existing `.gitignore` modification and untracked root documents were not staged. No `dist*` build output was staged.

## Schema, key and API

- One logical cross-save document at `<platform>:cross:save:v1`, currently `web:cross:save:v1` in development. The adapter is constructed with the exact platform-qualified key and `migrateLegacy:false`; it does not call `platform.saveData()` or cloud sync.
- `schemaVersion: 1`, 32-bit StorageAdapter hash, and safe defaults: **0 coins, hints 3, reviews 1, fiftyFifty 0**. The document also has defaults for unlocked/completed/current puzzle/attempts/lives/daily/stats/settings and `processedOperations`.
- Attempt shape: `attempts[puzzleId] = { snapshot: QuotePuzzleModel.serialize(), updatedAt, metadata }`. Snapshot is validated against the accepted model's JSON-safe snapshot fields; attempt saves contain entered/revealed/locked state, quote flags, selection/caret, mistakes/review/hint/field counters, 50/50 flags, completion state and elapsed time. No definition or unrevealed expected answer text is copied into the document.
- `CrosswordProgressRepository`: `load`, `getProfile`, `saveAttempt`, `getAttempt`, `clearAttempt`, `restartAttempt`, `completePuzzle`, `transact`, `flush`, `getSaveStatus`, `handleStorageEvent`, `dispose`.
- `EconomyService`: `reward({operationId, amount})`, `spend({operationId, amount})`, `buy({operationId, item, quantity, unitPrice})`, `refund({operationId, item, quantity, amount})`.

Writes serialize the whole profile and perform one `StorageAdapter.save()` / one localStorage `setItem` per logical commit. Writes are synchronous. Scene input schedules the latest snapshot with a **300 ms** debounce; `flush()` does not repeat a commit already written. On a brand-new profile it writes defaults once when first flushed. Save status is `saved`, `memory-only` or `error`; there is no asynchronous repository `pending` state (the scene owns the debounce timer).

## Transaction and idempotency semantics

- `transact` commits candidate state only after validation. Insufficient coins/items return without a write; coins and inventory cannot become negative. Invalid/overflowing amounts fail without commit.
- Reusing an `operationId` returns the previously recorded result and does not repeat balance/inventory mutation.
- `processedOperations` has a **1,024-entry, no-eviction** cap. Once full, new generic operations fail closed with `operation-journal-full`; no idempotency key is discarded. Completion also uses permanent `completed[puzzleId].rewardClaimed` as its durable guard, so it can complete when the generic journal is full without evicting entries.
- `completePuzzle` atomically records completion/best mistakes/best time/reward claim, updates completion statistics and removes the attempt. Scene passes model `levelComplete`, mistakes and elapsed time; it does not compute those rules. The accepted tutorial definition specifies reward `0`, so the tutorial sets `rewardClaimed: true` and awards exactly **0 coins**. Replay/double render/double completion cannot claim again.
- `restartAttempt` removes only the puzzle attempt. It preserves coins, inventory, unlocked and completed maps.

## Corruption, quota and two-tab policy

- Invalid JSON/hash is copied as a bounded raw backup (maximum 64,000 characters) under `<platform>:cross:save:v1:corrupt-backup`; the reader returns safe defaults and continues. A validly hashed but unsupported/invalid profile schema is likewise quarantined. Invalid individual model snapshots are cleared without throwing; the scene starts a fresh attempt and emits a development-only warning without answers.
- `QuotaExceededError` and `SecurityError` do not escape the adapter/repository; in-memory state remains usable and save status is `memory-only` (or `error` if serialization itself fails). A refresh cannot preserve memory-only data; this is surfaced as status, not disguised as durable storage.
- Two tabs use documented **last valid write wins**. A `storage` event for the exact key is hash/schema validated and the receiving tab adopts the last valid event delivered. There is no merge, lock, CRDT or cloud synchronization guarantee; simultaneous stale writes can overwrite one another. Unit coverage verifies acceptance of a valid event and rejection of wrong-key/malformed events.

## Model and data flow

`CrosswordGameScene.create()` constructs the accepted `QuotePuzzleModel` and the repository. If `completed[tutorial_ru].rewardClaimed` exists, any stale attempt is cleared and a clean replay starts. Otherwise an attempt snapshot is restored before the first render. `WRONG_LETTER` entries are valid saved state (the model reports them through `restore().errors`); only structural restore errors trigger clearing and fresh state.

The scene renders only from `model.getState()`. `selectAnswer`, `selectCell`, `inputLetter`, `backspace` and answer advance schedule attempt saves. `model.serialize()` is passed through the repository; `model.restore()` is used only for resume. Completion is triggered from accepted `state.levelComplete` and recorded once. Back flushes before navigation; `pagehide`, `visibilitychange` when hidden and Phaser shutdown also flush; shutdown removes browser and physical-key listeners and disposes the repository. Five scene re-entry tests assert listener cleanup and one write per flush.

No repository/economy import was added to the model. No UI hint/review/50-50, shop, rewards display, acquisition, Fact/Win, Next/unlock, daily/lives/settings logic or fake counter was added. No `platform.saveData()` or cloud call exists.

## Tests and required commands

Final post-implementation run:

- `npm ci` — exit 0; 80 packages installed. npm reported 5 dependency advisories (2 moderate, 1 high, 2 critical).
- `npm test` — exit 0; **7 test files, 92 tests passed** (model 23; progress/economy 11; scene lifecycle 9; view-models 7; content validator 27; shell 11; UI components 4). Corrupt/quota/security tests intentionally emit warning/error logs while asserting safe handling.
- `npm run validate:levels` — exit 0; production tutorial and 10 dev fixtures validated, **11 puzzles total**. Existing `UNUSED_DEV_SYMBOL` warning for `allow-unused-dev.json` remains.
- `npm run build:all` — exit 0 for Yandex, VK, OK and Web. Existing Vite warning reports the main minified chunk above 500 kB on each build.
- `git diff --check` — exit 0.

Coverage includes defaults plus untouched `game_economy=100`, platform key isolation, hash/JSON corruption, backup bounding, quota/security exceptions, idempotent reward/spend/buy/refund, insufficient funds/items, completion/reward once and replay, restart preservation, full serialize/restore including wrong cells/selection/caret/lock/50-50 state, 1,024-key retention, storage-event LWW, invalid/completed/wrong-letter scene restore, debounce and lifecycle listener cleanup.

## Chromium evidence

Headless Chromium **158.0.8127.0**, Playwright Core:

- 390×844 DPR2: mid-word autosave and exact serialized-model restore after refresh; immediate Back before debounce and immediate reload/pagehide each commit once and restore exact state. Touch-only completion stores `rewardClaimed`, closes the attempt, awards 0 coins, and replay remains fresh without duplicating stats/reward. Legacy sentinel `{coins:100, marker:"sentinel"}` remains unchanged and cross coins remain 0.
- Five Home → Game → Home cycles: no extra writes without model changes; one active scene; `notifyReadyCount=1`.
- Desktop 1440×1000 physical Cyrillic key via CDP: save/restore smoke passed. Desktop mouse smoke passed.
- Touch one-tap/one-letter smoke and screenshots/videos at 360×640 DPR2, 390×844 DPR2, 596×1280 DPR1 and 1440×1000 desktop. Backing/logical canvas is 1220×2712 / 610×1356 at DPR2 and 610×1356 / 610×1356 at DPR1.
- Expected tutorial answers are absent from initial body text, accessibility tree and the unrevealed saved attempt. No browser page/console errors, external requests or SEVEREX requests were observed.

See `docs/review/t205/evidence/` for complete PNG/WebM and JSON evidence. Responsive evidence is independently summarized in `viewport-evidence.json`; persistence lifecycle in `final-persistence-smoke.json`; completion/replay in `completion-replay-cycles.json`.

## Known gaps and non-scope

- Two-tab conflict handling is unit-tested with a storage-event fixture; no live simultaneous multi-tab stress/race test was run. Policy is last-write-wins, not merge.
- Quota/security behavior is simulated in unit tests; no browser profile with actual exhausted/private storage was used.
- Browser coverage is Chromium only; physical handset and platform-container SDK tests were not run. Yandex/VK/OK/Web were production-build tested, not live platform savedata tested.
- The tutorial’s authored reward is zero. No nonzero production reward balance/progression policy was invented; generic transaction primitives are tested independently.
- No save data/cloud sync integration for legacy `game_economy`, `game_progress`, daily/settings/purchases or Yandex saves; these remain untouched and are not used as cross state.

**Frozen `src/game/QuotePuzzleModel.js` is unchanged from control base.** Legacy saves/cloud and T-204 model/UI rules remain unchanged. `oncePerPuzzle()` is absent. No scanword grids, intersections or new model rules were added. **T-206A and later work was not started.**
