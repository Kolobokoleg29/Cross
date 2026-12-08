# BP-05A — implementation report

Дата: 08.12.2026. Branch: `arena/ff832f70-cross`. Runtime baseline: `b932963`.

## Scope result

Реализован только безопасный versioned analytics catalog и idempotency core. Funnel instrumentation, UI, gameplay, economy, save и live transports не изменялись.

- **Catalog:** `src/analytics/crossword-event-catalog.js` — `ANALYTICS_CATALOG_VERSION = 1`, 10 событий, safe params, trigger/once semantics, platform mapping. Публичный API: `src/analytics/index.js`.
- **Sanitizer:** allowlist по событию, строгие primitive types/ranges/lengths, token-only strings, запрет answers/clues/quotes/save/snapshot/fixed letters/PII/URL query/tokens/raw errors. Неизвестные benign fields отбрасываются; запрещённые/невалидные поля не дают событию уйти в transport.
- **Idempotency:** случайный in-memory `event_id`, explicit `idempotencyKey`/operation key, `trackEventOnce`/`once`, dedupe по caller-supplied `eventId`, conflict при reuse ключа с другим payload. `session_start`/`session_end` имеют page-session guard. Buffer/dedupe map ограничены 200/500 записями.
- **Boundary:** `PlatformManager.trackEvent` → adapter → `AnalyticsManager.trackEvent` → `AnalyticsTracker`; scenes не получают новых SDK imports. Sync throw и async rejection транспорта перехватываются, сетевой promise не возвращается в gameplay.
- **Web/local:** inspectable in-memory buffer через `AnalyticsManager`/`PlatformManager`. Network, persistent user/profile/device ID, cookies и storage writes отсутствуют.
- **Legacy:** `sendEvent/logEvent` сохранён для старого кода вне catalog, получил sanitization, безопасный platform override и guard отсутствующего `window`. Новые catalog events через legacy path не добавляются.
- **Live status:** VK/OK — `BLOCKED`; Yandex catalog transport — `DEFERRED_TO_BP_05B`; Web — `LOCAL_ONLY`. Mock не заявляется как live success.

## Catalog coverage

`session_start`, `session_end`, `puzzle_start`, `puzzle_complete`, `puzzle_abandon`, `hint_use`, `review_use`, `fifty_fifty_use`, `game_error`, `game_recovered`.

Человекочитаемый контракт: `docs/polish/evidence/analytics-events.md`. В нём описаны safe params, coarse buckets, operation-key strategy и запрещённые данные.

## Verification

| Gate | Result |
|---|---|
| `npm run verify` | **PASS** — 20 test files / **199 tests**, 13 production puzzles / 87 answers, 13 + 10 dev = 23 valid; Web/VK/OK/Yandex builds; production scan PASS |
| Focused analytics suite | **26/26 PASS** — schema sync, sanitizer PII/answer fixtures, idempotency, conflict, session guards, sync/async transport failures, platform boundary |
| Evidence probe | **PASS** — все 10 catalog events exercised; 11 local/Web events; 11 transport deliveries; forbidden payload absent; duplicate/conflict delivered once/zero; async rejection contained |
| Browser Web smoke | **PASS** — Home ready; `platform.trackEvent` accepted; retry duplicate with same `event_id`; buffer/delivery 1/1; async rejection contained; page/console errors **0** |
| Production scan | PASS; failures `[]`; no new external SDK/network transport |

Полный verify log: `docs/polish/evidence/bp05a/verify.log`.

## Evidence layout

```text
docs/polish/evidence/
  analytics-events.md                  # human-readable catalog/contract
  analytics-events.json                # local/Web payload, negative, idempotency, failure checks
  bp05a/
    implementation-report.md
    verify.log
    evidence-probe.log
    browser-smoke.json
    before/legacy-events.json          # Web/VK/OK/Yandex legacy baseline
```

Воспроизведение: `npx vite-node --mode web scripts/polish-bp05a-evidence.mjs` (лог: `bp05a/evidence-probe.log`). Полный production bundle scan обновлён в `docs/review/t212/evidence/bundle-isolation-results.json`.

## Intentionally changed / preserved

- Добавлены только analytics core, adapter/platform boundary, tests и evidence.
- `CrosswordGameScene` funnel calls, Boot/Home/Fact lifecycle, completion/reward transactions, restore/replay semantics, save schema v1, puzzle content, progression, offline cache и assets не менялись.
- Старые VK/OK/Yandex platform init/ad/payment/cloud boundaries не переписывались.
- BP-05B должен инструментировать funnel и передавать attempt/operation keys; BP-05A сам по себе не создаёт новые production funnel events.

## Remaining gaps

- BP-05B: session/funnel instrumentation, Web/VK/OK mock transport adapters, network abort/offline boot/retry/replay/double-tap integration.
- Live VK/OK analytics, live cabinet checks и real-device QA остаются `BLOCKED/UNVERIFIED`.
- BP-07 long-content, BP-04B asset/audio provenance и финальный BP-08 go/no-go остаются отдельными задачами.
- Worker evidence не заменяет независимый controller/owner review.