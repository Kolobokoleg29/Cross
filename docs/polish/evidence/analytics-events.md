# Analytics events — BP-05A

Дата: 08.12.2026. Версия каталога: **1**. Статус: **BP-05A core implemented; BP-05B funnel instrumentation not included**.

## Граница и гарантии

- Исполняемый источник схемы: `src/analytics/crossword-event-catalog.js`; публичный API: `src/analytics/index.js`.
- Сцены и игровой код используют только `PlatformManager.trackEvent(name, params, options)` → adapter → `AnalyticsManager.trackEvent` → `AnalyticsTracker`. Прямые VK/OK/FAPI/Yandex SDK вызовы из crossword-сцен запрещены.
- `trackEvent` не возвращает transport promise и не ждёт сеть. Исключение/rejection транспорта перехватывается; gameplay, completion и reward от аналитики не зависят.
- `event_id` создаётся случайно **только в памяти**. Persistent user/profile/device identifier, cookies, `localStorage`, `sessionStorage`, IndexedDB и fingerprint не создаются.
- Разрешены только перечисленные ниже примитивные параметры. Неизвестные поля удаляются; запрещённые/невалидные поля делают событие непринятым. Вложенные объекты, массивы, `NaN`/Infinity, дробные целые и выход за диапазон не отправляются.
- Строковые значения — короткие ASCII tokens. Пробелы, кириллический текст ответа/вопроса/цитаты, URL/query/fragment, email, телефон, JWT/Bearer-подобные значения и управляющие конструкции отклоняются. `title`, `answer`, `clue`, `quote`, `save`, `snapshot`, `token`, `error`, `message` и PII-ключи запрещены на уровне denylist.
- Каждый envelope имеет `schema_version`, `event_id`, `name`, `occurred_at` и sanitized `params`. `event_id` находится в envelope, а не в пользовательском params allowlist.
- Legacy `AnalyticsManager.sendEvent/logEvent` сохранён для старого кода вне crossword funnel и также получил safe guards. Новые catalog events через него не добавляются.

## Platform mapping

| Platform | BP-05A transport | Live claim |
|---|---|---|
| Web/local | Inspectable in-memory buffer через `AnalyticsManager`/`PlatformManager`; network не требуется | `LOCAL_ONLY` |
| Yandex | Catalog transport отложен до BP-05B; существующий legacy `sendEvent` продолжает использовать уже установленную Метрику с guard | `DEFERRED_TO_BP_05B` для catalog transport |
| VK | Только безопасная adapter boundary; точный официальный analytics API не выдумывается | `BLOCKED` |
| OK | Только безопасная adapter boundary; точный официальный FAPI analytics API не выдумывается | `BLOCKED` |

Ни один mock не считается live success. Сторонняя analytics SDK не добавляется.

## Idempotency / once contract

`trackEvent(name, params, { idempotencyKey, eventId })` принимает безопасный operation/attempt key. Ключ и event ID живут только в памяти, ограничены по длине и не попадают в payload.

- Повтор **того же ключа и sanitized payload** возвращает первый `event_id`, `accepted: false`, `duplicate: true` и не вызывает transport.
- Тот же ключ с другим payload отклоняется как `idempotency_conflict`; второй payload не доставляется.
- Повтор явного `eventId` дедуплицируется аналогично.
- `session_start`/`session_end` имеют встроенный page-session guard: по одному событию каждого имени на tracker.
- Для `puzzle_start`, `puzzle_complete`, `puzzle_abandon`, help-событий, error/recovered BP-05B обязан передавать ключ, уникальный в пределах attempt/operation. Например: `attemptKey`, `attemptKey + ':complete'`, `attemptKey + ':hint:' + operationSeq`.
- Без operation key одинаковые `hint_use` считаются разными legitimate действиями. Это осознанно: tracker не должен silently терять повторные подсказки. Автоматический dedupe «по одинаковым params навсегда» запрещён.
- In-memory buffer и dedupe map ограничены (`200` событий / `500` ключей); eviction старейшей записи не меняет gameplay state.

## Catalog

| Event | Trigger / once semantics | Safe params (type, limit) |
|---|---|---|
| `session_start` | После готовности Home/platform init; один раз на page session | `platform`: `web/vk/ok/yandex`; `entry`: `direct/home/deeplink/share/notification/unknown`; `app_version`: token ≤24 |
| `session_end` | `pagehide`/visibility terminal path; один раз на page session, без network wait | `duration_sec`: integer 0…604800; `levels_completed`: integer 0…10000; `reason`: `pagehide/visibility_hidden/shutdown/navigation/unknown` |
| `puzzle_start` | Фактический initialized attempt; restore не создаёт второй start; один раз на attempt | `puzzle_id`: token ≤64; `topic_id`: token ≤64; `mode`: `definition/synonym/antonym/compose/unknown`; `daily`: boolean; `resumed`: boolean |
| `puzzle_complete` | После успешной completion transaction; один раз на attempt/operation | `puzzle_id`; `mode`; `daily`; `duration_sec` 0…604800; `mistakes` 0…10000; `hints_used` 0…10000; `reviews_used` 0…10000; `reward` 0…1000000 |
| `puzzle_abandon` | Back/Home/leave до completion; максимум один на attempt, после complete не отправляется | `puzzle_id`; `mode`; `daily`; `progress_bucket`: `0/1_25/26_50/51_75/76_99/100`; `duration_sec` 0…604800 |
| `hint_use` | Успешный hint; один раз на successful operation | `puzzle_id`; `mode`; `remaining_bucket`: `0/1_2/3_5/6_plus` |
| `review_use` | Успешный review; один раз на successful operation | `puzzle_id`; `mode`; `wrong_count_bucket`: `0/1_2/3_5/6_plus` |
| `fifty_fifty_use` | Успешный 50/50; один раз на successful operation | `puzzle_id`; `mode` |
| `game_error` | Controlled error/fallback; один раз на fingerprint/attempt | `code`: token ≤64; `area`: `boot/platform/assets/storage/content/gameplay/analytics/unknown`; `recoverable`: boolean; `platform`: `web/vk/ok/yandex` |
| `game_recovered` | После фактического recovery; один раз на recovery operation | `code`: token ≤64; `area`: тот же enum; `action`: `retry/fallback/restore/reload/continue/unknown` |

Stable puzzle IDs безопасны; `title`, answer, clue, quote, fixed letters, raw error text, save snapshot и URL query запрещены. `progress_bucket`/`remaining_bucket`/`wrong_count_bucket` — coarse enums, не произвольный save state.

## API examples

```js
import { platform } from './src/platform/index.js';
import { createIdempotencyKey } from './src/analytics/index.js';

// BP-05B: ключ создаётся из attempt/operation, а не из текста пазла.
const operationKey = createIdempotencyKey('puzzle_complete', attemptId);
platform.trackEvent('puzzle_complete', {
    puzzle_id: 'nature-definition-01',
    mode: 'definition',
    daily: false,
    duration_sec: 42,
    mistakes: 1,
    hints_used: 1,
    reviews_used: 0,
    reward: 20,
}, { idempotencyKey: operationKey });

// Повтор после retry не создаст второе событие.
platform.trackEventOnce('puzzle_complete', sameSafeParams, operationKey);
```

`AnalyticsManager.getAnalyticsEvents()` / `PlatformManager.getAnalyticsEvents()` возвращают копию in-memory событий для local/Web evidence и mock tests. `clearAnalyticsEvents()` очищает только память и dedupe map.

## Evidence и оставшиеся ограничения

- Before baseline: `docs/polish/evidence/bp05a/before/legacy-events.json` (local/Web/VK/OK/Yandex mocks старого `AnalyticsManager`).
- After payload/negative/failure probes: `docs/polish/evidence/analytics-events.json`.
- Unit/integration: `tests/crossword-analytics.test.js`.
- BP-05A **не инструментирует** Boot/Home/Game/Fact funnel, не меняет gameplay/economy/save и не реализует live VK/OK/Yandex transport. Это scope BP-05B.
- Live VK/OK analytics остаётся `BLOCKED`; network/offline/retry доказательства BP-05A не являются live-подтверждением.