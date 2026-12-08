# T-210 local daily, statistics, shop and rewarded grants

## Daily puzzle policy

`DailyLevelService` uses the device's local calendar date (a `YYYY-MM-DD` key formed with the device timezone offset), then selects by that date's ordinal from production content sorted by authored puzzle order. The service accepts an injected clock and timezone-offset function. The record stores the selected stable production ID, a date-scoped model snapshot, active-time metadata and a completion marker in additive `dailyLevel.records` within the existing schema-v1 save. The newest 31 date records are retained. No daily coin reward is defined: completion gives zero coins and does not touch campaign completion/unlocks. A completed date may be replayed, but its statistics/completion are counted once. Campaign replay remains governed by existing campaign completion/reward idempotency.

## Statistics definitions

- **Levels completed:** first-time campaign completions plus first daily completion per local date; replays do not add totals.
- **Solved words/answers:** `QuotePuzzleModel`'s completed answer IDs at completion. In this content model one answer is one word; the home statistics view presents this as words.
- **Mistakes, hints and reviews:** model counters at the completion event; 50/50 is inventory use, not a hint counter.
- **Time:** elapsed foreground play time, starting after any first-time mode tutorial is dismissed, pausing while an in-game modal is open, the document is hidden, or the page is leaving, and resuming when visible/modal-closed. Attempts carry accumulated active milliseconds as sanitized metadata. The statistics total is the sum of first-completion times. The existing campaign `completed[puzzleId].bestTimeMs` remains sourced from the frozen model `elapsedMs`; the foreground timer feeds the additive statistics counter only. Daily best time records use daily foreground time. Average is `Math.round(totalTimeMs / levelsCompleted)` milliseconds; zero levels gives zero.
- Statistics come from the model snapshot/state and repository completion transaction, not UI estimates. An unfinished attempt does not increment completion statistics.

## Coin shop and ad boundary

The single config is `src/game/crosswordShopConfig.js`: one hint costs 10 coins, one review 10, and one 50/50 15. The two basic aids share a low entry price; the stronger two-letter elimination has a modest premium. These are local balance defaults, not paid SKUs. `ShopService` delegates to the existing atomic `EconomyService`/repository transaction, which checks exact funds, writes inventory and coins together, and journals operation IDs. Insufficient funds do not mutate the profile; duplicate operation IDs do not purchase twice. Rewards for hint/review advertisements are separate from the shop and require the platform's confirmed reward callback. Close/error/unavailable/timeout and late/duplicate callbacks do not grant inventory. Live platform ad playback has not been claimed by local tests.

## Verification

Focused unit coverage is in `tests/t210-daily-shop.test.js` and rewarded timeout coverage is in `tests/help-service.test.js`. Run `npm test -- --run tests/t210-daily-shop.test.js tests/help-service.test.js`, then the full `npm run verify`; browser probes are documented in the T-210 worker report/evidence directory.
