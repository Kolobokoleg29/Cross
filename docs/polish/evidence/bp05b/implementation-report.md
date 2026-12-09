# BP-05B — Crossword funnel instrumentation

Дата: 09.12.2026. Baseline: `9b3d80a` (BP-05A), ветка `arena/ff832f70-cross`. Статус: **IMPLEMENTED / VERIFIED**, отдельный коммит создаётся после отчёта.

## Scope result

BP-05B закрывает инструментирование активного Crossword flow поверх безопасного BP-05A catalog/core. Live VK/OK analytics не включена и остаётся `BLOCKED`; mock transport не представлен как live success. BP-04B, BP-07, BP-08, payments, T-211/T-213 и UI redesign не изменялись.

| Event | Runtime integration | Once / failure guard |
|---|---|---|
| `session_start` | Home после `notifyReady()` | page-session + tracker guard |
| `session_end` | `pagehide` / first `visibilitychange → hidden` | one terminal event, transport not awaited |
| `puzzle_start` | Game после restore/model initialization, `resumed` | active attempt + `attemptKey:start` |
| `puzzle_complete` | только после успешной `completePuzzle/completeDaily` | `completionRecorded`, attempt terminal, `attemptKey:complete` |
| `puzzle_abandon` | Back/Home, pagehide, shutdown до completion | at most one; suppressed after successful completion |
| `hint_use` | успешный `HelpService.perform('hint')` | monotone in-memory help operation key |
| `review_use` | успешный review, coarse wrong-count bucket | отдельный help operation key |
| `fifty_fifty_use` | успешный 50/50 | отдельный help operation key |
| `game_error` | platform init, asset/preload, invalid save, content load | attempt + area + code + safe fingerprint |
| `game_recovered` | offline continue, vector fallback, restore, content fallback | recovery-specific key, только после реального fallback |

`levels_completed` для `session_end` увеличивается после подтверждённой gameplay transaction и не зависит от доступности analytics transport.

## Transport and privacy boundary

- Все crossword scenes используют `PlatformManager.trackEvent/trackEventOnce` → adapter → `AnalyticsManager` → `AnalyticsTracker`; прямых VK Bridge/FAPI/Metrika вызовов в Crossword scenes нет.
- Web/local: in-memory buffer + sanitized `keyword:analytics` CustomEvent, без network.
- VK/OK: inherited `setAnalyticsTransport(mock)` boundary. Статус всегда `live: false`, `status: BLOCKED`; injected transport помечен `transport: 'mock'`.
- Yandex catalog transport остаётся `DEFERRED`/вне BP-05B; существующий legacy `sendEvent` не расширялся.
- Payload остаётся allowlist-only. Event IDs, attempt keys, operation keys и dedupe maps живут только в памяти. Save schema, completion/reward transactions, persistent/user/device identifiers не менялись.
- Controlled error/recovery не передаёт raw error, save snapshot, answer/clue/quote text, URL/token/PII.

## Implementation files

- New: `src/analytics/crossword-funnel.js`, `src/analytics/platform-transports.js`.
- Updated: `src/analytics/index.js`, `src/analytics/crossword-event-catalog.js`, `src/managers/AnalyticsManager.js`, `src/platform/PlatformManager.js`, `src/platform/adapters/BasePlatformAdapter.js`, `src/platform/adapters/WebAdapter.js`.
- Scenes: `CrosswordBootScene.js`, `CrosswordPreloadScene.js`, `CrosswordHomeScene.js`, `CrosswordGameScene.js`.
- Tests: `tests/crossword-funnel-instrumentation.test.js`, `tests/crossword-funnel-scene.test.js`, `tests/crossword-session-scenes.test.js`, `tests/crossword-ui-view-models.test.js`.
- Evidence tools: `scripts/polish-bp05b-evidence.mjs`, `scripts/polish-bp05b-browser-smoke.mjs`.
- Contract/backlog: `docs/polish/evidence/analytics-events.md`, `docs/polish/POLISH_BACKLOG.md`.

## Verification

| Check | Result |
|---|---|
| Focused analytics/scene/platform tests | **PASS**, 74/74 |
| `npm test` (в составе `npm run verify`) | **PASS**, 219/219, 23 files |
| `npm run validate:levels` | **PASS**, 13 production puzzles / 87 answers; 23 valid including dev |
| `npm run build:all` | **PASS**, Web/VK/OK/Yandex |
| `npm run scan:production` | **PASS**, failures `[]` |
| `npm run verify` | **PASS** (`docs/polish/evidence/bp05b/verify.log`) |
| Web/VK/OK evidence script | **PASS**, all checks true (`docs/polish/evidence/analytics-events.json`) |
| Web browser smoke | **PASS**, 13/13 checks (`docs/polish/evidence/bp05b/browser-smoke.json`) |

Browser smoke покрыл Home → Game → hint → Fact → pagehide и подтвердил ровно один `session_start`, `puzzle_start`, `hint_use`, `puzzle_complete`, `session_end`, отсутствие `puzzle_abandon` после completion, отсутствие browser/page errors, failed/external requests и чувствительных payload fields.

Evidence script отдельно подтвердил:

- 11 событий на Web/local, 11 на VK mock, 11 на OK mock; все 10 catalog names exercised;
- Web CustomEvent count == memory buffer count;
- duplicate completion retry возвращает duplicate и не доставляется повторно;
- network abort/async rejection contained;
- offline boot остаётся local-only;
- answer/quote/URL/PII probes rejected;
- VK/OK live status остаётся `BLOCKED`.

## Deferred / blocked

- Exact live VK/OK analytics API и кабинета: `BLOCKED` до официального подтверждения; новые API names не выдумывались.
- Yandex catalog transport, real-device QA, moderation, public 30-puzzle pack, payments/restore/leaderboards, T-211/T-213 остаются вне scope.
- Следующий независимый backlog candidate: BP-07. Финальный BP-08 — только после интеграции оставшихся P0/P1.