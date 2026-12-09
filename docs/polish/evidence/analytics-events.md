# Analytics events — BP-05A + BP-05B

Дата: 09.12.2026. Версия каталога: **1**. Статус: **BP-05A core и BP-05B funnel instrumentation implemented; live VK/OK analytics `BLOCKED`**.

## Граница и гарантии

- Исполняемый источник схемы: `src/analytics/crossword-event-catalog.js`; session/attempt orchestration: `src/analytics/crossword-funnel.js`; публичный API: `src/analytics/index.js`.
- Crossword Boot/Preload/Home/Game используют только `PlatformManager.trackEvent(name, params, options)` → adapter → `AnalyticsManager.trackEvent` → `AnalyticsTracker`. Прямые VK/OK/FAPI/Yandex SDK вызовы из crossword-сцен запрещены.
- `trackEvent` не возвращает transport promise и не ждёт сеть. Исключение/rejection транспорта перехватывается; gameplay, completion и reward от аналитики не зависят.
- `event_id`, attempt/operation keys создаются случайно/последовательно **только в памяти**. Persistent user/profile/device identifier, cookies, `localStorage`, `sessionStorage`, IndexedDB и fingerprint не создаются. Save schema v1 не меняется.
- Разрешены только перечисленные ниже примитивные параметры. Неизвестные поля удаляются; запрещённые/невалидные поля делают событие непринятым. Вложенные объекты, массивы, `NaN`/Infinity, дробные целые и выход за диапазон не отправляются.
- Строковые значения — короткие ASCII tokens. Пробелы, кириллический текст ответа/вопроса/цитаты, URL/query/fragment, email, телефон, JWT/Bearer-подобные значения и управляющие конструкции отклоняются. `title`, `answer`, `clue`, `quote`, `save`, `snapshot`, `token`, `error`, `message` и PII-ключи запрещены на уровне denylist.
- Каждый envelope имеет `schema_version`, `event_id`, `name`, `occurred_at` и sanitized `params`. `event_id` находится в envelope, а не в пользовательском params allowlist.
- Legacy `AnalyticsManager.sendEvent/logEvent` сохранён для старого кода вне crossword funnel и также получил safe guards. Активные `cross_hint_use`/`cross_review_use`/`cross_fifty_fifty_use` заменены catalog names; старые legacy scene calls вне active flow не переписывались.
- Fact является presentation завершения: `puzzle_complete` отправляется только после успешной transaction в Game и до перехода в Fact/Home. Отдельного недокументированного `fact_*` события нет.

## Platform mapping

| Platform | BP-05B transport | Live claim |
|---|---|---|
| Web/local | Inspectable in-memory buffer + `keyword:analytics` CustomEvent; network не требуется | `LOCAL_ONLY` |
| Yandex | Catalog transport не входит в BP-05B; существующий legacy `sendEvent` сохраняет уже установленную Метрику с guard | `DEFERRED`, catalog `live: false` |
| VK | `setAnalyticsTransport(mock)` за adapter boundary; официальный analytics API не выдумывается | `BLOCKED` |
| OK | `setAnalyticsTransport(mock)` за adapter boundary; официальный FAPI analytics API не выдумывается | `BLOCKED` |

`getAnalyticsTransportStatus()` для VK/OK всегда возвращает `live: false` и `status: BLOCKED`; injected transport помечается `transport: 'mock'`. Mock не считается live success. Сторонняя analytics SDK не добавляется.

## Funnel instrumentation

| Event | Runtime trigger | Once / idempotency |
|---|---|---|
| `session_start` | Home готова, `notifyReady()` выполнен; `entry: home` | `session:start` + page-session guard |
| `session_end` | `pagehide` или `visibilitychange → hidden`; duration из session clock; network не ожидается | `session:end` + page-session terminal guard |
| `puzzle_start` | После `restoreAttemptIfAvailable()` и фактической инициализации model; `resumed` отражает успешный restore | `attemptKey:start`; повторный restore того же active attempt не создаёт второй start |
| `puzzle_complete` | Только после `completePuzzle/completeDaily` с `ok: true`; reward — фактически начисленный | `attemptKey:complete`; `completionRecorded` + analytics terminal guard |
| `puzzle_abandon` | Back/Home, pagehide, shutdown до completion; после успешной completion не отправляется | `attemptKey:abandon`, максимум один на attempt |
| `hint_use` | Успешный `HelpService.perform('hint')` | in-memory `nextCrosswordAttemptOperation(attemptKey, 'help')` |
| `review_use` | Успешный `HelpService.perform('review')` | тот же monotone operation allocator, отдельный key на каждый успех |
| `fifty_fifty_use` | Успешный `HelpService.perform('fiftyFifty')` | тот же monotone operation allocator, отдельный key на каждый успех |
| `game_error` | Controlled platform init failure, asset load/preload failure, invalid saved snapshot, runtime content load failure | `attempt/scope + area + code + fingerprint` |
| `game_recovered` | Реальное controlled recovery: offline continue, vector fallback, restore, content fallback | Тот же fingerprint, отдельный recovery operation key |

Coarse buckets: `remaining_bucket`/`wrong_count_bucket` = `0/1_2/3_5/6_plus`; `progress_bucket` вычисляется только из completed answer count / total answers (`0/1_25/26_50/51_75/76_99/100`). Raw save state, wrong letters, clue/quote/answer text и error messages не передаются.

## Idempotency / once contract

`trackEvent(name, params, { idempotencyKey, eventId })` принимает безопасный operation/attempt key. Ключ и event ID живут только в памяти, ограничены по длине и не попадают в payload.

- Повтор **того же ключа и sanitized payload** возвращает первый `event_id`, `accepted: false`, `duplicate: true` и не вызывает transport.
- Тот же ключ с другим payload отклоняется как `idempotency_conflict`; второй payload не доставляется.
- Повтор явного `eventId` дедуплицируется аналогично.
- `session_start`/`session_end` имеют встроенный page-session guard: по одному событию каждого имени на tracker.
- Attempt registry живёт в памяти до terminal complete/abandon. Restore того же active attempt получает прежний `attemptKey`; после abandon новый заход считается новым attempt. После complete registry удаляется.
- Без operation key одинаковые `hint_use` считаются разными legitimate действиями. Автоматический dedupe «по одинаковым params навсегда» запрещён. Help allocator живёт на уровне page session, поэтому restore/пересоздание scene не переиспользует `help:1` и не теряет новый успешный hint.
- In-memory buffer и dedupe map ограничены (`200` событий / `500` ключей); eviction старейшей записи не меняет gameplay state.

## Catalog

| Event | Safe params (type, limit) |
|---|---|
| `session_start` | `platform`: `web/vk/ok/yandex`; `entry`: `direct/home/deeplink/share/notification/unknown`; `app_version`: token ≤24 |
| `session_end` | `duration_sec`: integer 0…604800; `levels_completed`: integer 0…10000; `reason`: `pagehide/visibility_hidden/shutdown/navigation/unknown` |
| `puzzle_start` | `puzzle_id`: token ≤64; `topic_id`: token ≤64; `mode`: `definition/synonym/antonym/compose/unknown`; `daily`: boolean; `resumed`: boolean |
| `puzzle_complete` | `puzzle_id`; `mode`; `daily`; `duration_sec` 0…604800; `mistakes` 0…10000; `hints_used` 0…10000; `reviews_used` 0…10000; `reward` 0…1000000 |
| `puzzle_abandon` | `puzzle_id`; `mode`; `daily`; `progress_bucket`: `0/1_25/26_50/51_75/76_99/100`; `duration_sec` 0…604800 |
| `hint_use` | `puzzle_id`; `mode`; `remaining_bucket`: `0/1_2/3_5/6_plus` |
| `review_use` | `puzzle_id`; `mode`; `wrong_count_bucket`: `0/1_2/3_5/6_plus` |
| `fifty_fifty_use` | `puzzle_id`; `mode` |
| `game_error` | `code`: token ≤64; `area`: `boot/platform/assets/storage/content/gameplay/analytics/unknown`; `recoverable`: boolean; `platform`: `web/vk/ok/yandex` |
| `game_recovered` | `code`: token ≤64; `area`: тот же enum; `action`: `retry/fallback/restore/reload/continue/unknown` |

Stable puzzle IDs безопасны; `title`, answer, clue, quote, fixed letters, raw error text, save snapshot и URL query запрещены.

## API examples

```js
import { platform } from './src/platform/index.js';
import { beginCrosswordAttempt, finishCrosswordAttempt } from './src/analytics/index.js';

const attempt = beginCrosswordAttempt({
    tracker: platform,
    puzzleId: 'nature-definition-01',
    topicId: 'nature',
    mode: 'definition',
    daily: false,
    resumed: false,
});

finishCrosswordAttempt({
    tracker: platform,
    attemptKey: attempt.attemptKey,
    attemptScope: attempt.attemptScope,
    outcome: 'complete',
    params: {
        puzzle_id: 'nature-definition-01',
        mode: 'definition',
        daily: false,
        duration_sec: 42,
        mistakes: 1,
        hints_used: 1,
        reviews_used: 0,
        reward: 20,
    },
});

// Повтор с тем же attemptKey + outcome вернёт первый event_id и не доставит
// второй envelope. VK/OK mock инжектируется только через adapter:
// adapter.setAnalyticsTransport(mock); // live остаётся BLOCKED
```

`AnalyticsManager.getAnalyticsEvents()` / `PlatformManager.getAnalyticsEvents()` возвращают копию in-memory событий для local/Web evidence и mock tests. `clearAnalyticsEvents()` очищает только память и dedupe map. `session_end.levels_completed` считается по подтверждённым gameplay transaction, а не по доступности analytics transport.

## Evidence и оставшиеся ограничения

- Before baseline (legacy events): `docs/polish/evidence/bp05a/before/legacy-events.json`.
- BP-05A core payload/negative/failure probes: сохранены в отчёте `docs/polish/evidence/bp05a/implementation-report.md`.
- BP-05B Web/local + VK/OK mock events, retry/offline/network abort: `docs/polish/evidence/analytics-events.json`.
- Browser smoke (Home → Game → hint → Fact → session_end): `docs/polish/evidence/bp05b/browser-smoke.json`; скрипт `scripts/polish-bp05b-browser-smoke.mjs`.
- Unit/integration: `tests/crossword-analytics.test.js`, `tests/crossword-funnel-instrumentation.test.js`, `tests/crossword-funnel-scene.test.js`, `tests/crossword-session-scenes.test.js`, `tests/platform-adapters.test.js`.
- Live VK/OK analytics остаётся `BLOCKED` до подтверждения официального documented API/кабинета. Network/offline/retry доказательства BP-05B не являются live-подтверждением.
- Yandex catalog transport, live cabinets, real-device QA и moderation не входят в BP-05B.