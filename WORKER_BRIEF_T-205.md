# Активное задание T-205 — Crossword progress repository, resume, transactions

**Статус:** 📌 assigned (R-015). T-201/T-202/T-203/T-204 accepted. Worker реализует только локальное сохранение/восстановление попытки и транзакционный слой; T-206+ не начинать.

## Обязательный старт

1. Fast-forward `arena/b13eadef-cross` на новый control HEAD, содержащий R-014/R-015 и T-204 merge `d77426febead5295ab0f106e410bac57d5c5e7f6`. Force-push запрещён.
2. Убедиться, что worker implementation `b04ed92392cc10b955f0975475cac0c0c1fe68cb` и report `2c67709fbbf458a8eedb6312c08ea71ee01690f3` уже являются ancestors. T-204 принят; новой реализации T-204 не требуется.
3. Реализация — новым обычным commit от control HEAD. Локальные старые документы, `.gitignore`, dist и несвязанные изменения не включать.

## Главное ограничение

**Не придумывать сканворды, перекрёстные сетки, пересечения слов, новые правила, production-контент, награды за рекламу или unlock-политику.** Источник истины для состояния попытки — accepted `QuotePuzzleModel`; для прогресса/экономики — один локальный cross-save документ.

`QuotePuzzleModel.js` остаётся frozen. UI не должен вычислять completion/reward самостоятельно. Если обнаружен model defect, остановиться и сообщить контролёру; исправлять его внутри T-205 нельзя.

## Цель

- Добавить `CrosswordProgressRepository` и `EconomyService` с `schemaVersion`, platform namespace, safe defaults, atomic document writes, quota handling и idempotent transactions.
- Автоматически сохранять точную попытку tutorial и восстанавливать её после refresh/back/re-entry через `model.serialize()`/`model.restore()`.
- Завершение фиксировать транзакционно: первый проход даёт награду ровно один раз, replay — без повторной награды; restart очищает только attempt.
- Сохранить accepted T-204 UI: никаких новых игровых кнопок/счётчиков, Fact/Win, hint/review/50-50 controls или production progression.

## Единый источник истины

Ключ:

```text
<platform>:cross:save:v1
```

`<platform>` — текущий namespace из `storageKeys.js`: `web`, `vk`, `ok` или `yandex`. Запись выполняется через существующий `StorageAdapter`, а не напрямую из сцены. `platform.saveData()`/cloud не использовать: это legacy cloud model. Cross-cloud sync не объявлять работающим.

Ориентировочная schema (поля можно расширять только безопасными storage/metadata полями):

```js
{
  schemaVersion: 1,
  coins: 0,
  inventory: { hints: 3, reviews: 1, fiftyFifty: 0 },
  unlocked: {},
  completed: {},
  currentPuzzleByTopic: {},
  attempts: {},
  lives: { count: 3, updatedAt: 0, mode: 'off' },
  daily: { lastClaimDate: null, streak: 0, claimedDates: [], freeHintAt: null },
  stats: { solvedWords: 0, mistakes: 0, hintsUsed: 0, reviewsUsed: 0, levelsCompleted: 0, totalTimeMs: 0 },
  settings: { sound: true, music: true, locale: 'ru', oneHand: false, fontSize: 'normal', reducedMotion: false },
  processedOperations: {}
}
```

- Новый профиль: **0 coins, 3 hints, 1 review, 0 fiftyFifty**. Наличие `game_economy=100` не переносится и не изменяется.
- Legacy `game_economy`, `game_progress`, daily/settings/purchases/Yandex saves не читать как cross state, не перезаписывать и не удалять.
- Attempt хранит полный JSON-safe результат accepted `QuotePuzzleModel.serialize()` (допустимо поле `snapshot` внутри `attempts[puzzleId]`) и `updatedAt`. Expected/unrevealed answers в save не попадают.
- `completed[puzzleId]` хранит как минимум `completedAt`, `bestMistakes`, `bestTimeMs`, `rewardClaimed`.
- `processedOperations` — ограниченный журнал idempotency keys. Нельзя evict запись, если после eviction та же бизнес-операция снова станет возможной; policy и лимит задокументировать.
- Настройки/lives/daily в T-205 только сохраняются как поля. Их UI, regen, расписание и reward flows не реализовывать.

## Repository / Economy contract

Точные имена методов можно уточнить, но поведение должно быть явным и тестируемым:

- `load()` / `getProfile()` — безопасная загрузка, defaults и migration/validation `schemaVersion`.
- `saveAttempt(puzzleId, snapshot, metadata?)` — сохранение одной попытки; debounce выполняет caller/service, а не model.
- `getAttempt(puzzleId)` / `clearAttempt(puzzleId)`.
- `restartAttempt(puzzleId)` — удаляет только attempt, сохраняя coins/inventory/unlocked/completed.
- `completePuzzle(...)` / `completeAttempt(...)` — одна атомарная операция: completion, best results, reward/idempotency, удаление attempt, stats.
- `flush()` — синхронно зафиксировать pending changes; `getSaveStatus()` или эквивалент — `saved/pending/memory-only/error` без падения UI.
- `EconomyService`: `reward`, `spend`, `buy`, `refund` и/или одна общая `transact`. Операции обязаны быть атомарными и принимать `operationId`.
- Повтор того же `operationId` возвращает прежний результат и не меняет баланс/инвентарь. Недостаток средств/ресурса не даёт отрицательный баланс и не требует записи.
- Награда и запись `rewardClaimed` выполняются в той же transaction, что completion. Double tap/повторный `levelComplete`/refresh/replay не дублируют награду.

### Storage failure policy

- Один логический commit = один сериализованный документ; не оставлять частично записанные multi-key состояния.
- Corrupt JSON/hash mismatch → сохранить bounded raw backup в отдельном namespaced ключе, загрузить safe default, продолжить offline без белого экрана.
- `QuotaExceededError`/`SecurityError` → продолжить с in-memory state, вернуть `memory-only`/warning, не бросать исключение в scene.
- Two-tab policy должна быть явной. Минимум: валидный JSON не повреждается, `storage` event обрабатывается/документируется, политика last-write-wins/merge честно описана и покрыта тестом. Не обещать cloud/CRDT.

## T-204 UI integration

В `CrosswordGameScene`:

1. `create()` создаёт model как раньше, затем пытается загрузить attempt для `tutorial_ru`:
   - подходящий незавершённый snapshot → `model.restore(snapshot)`;
   - completed replay или отсутствующий attempt → чистая новая попытка;
   - invalid snapshot → quarantine/clear этого attempt, safe fresh start, dev warning без expected answers.
2. Первый `renderFromModel()` уже показывает восстановленные entries/quote/selection/caret/mistakes/locks/50-50.
3. После model operations планировать autosave с debounce **200–500 ms**. Selection тоже сохранять, чтобы restore был точным. Не сохранять expected answers или клонировать model rules в UI.
4. `flush()` на Back, `pagehide`, `visibilitychange` (hidden) и shutdown. Listeners снимать при shutdown; повторные переходы не должны создавать duplicate saves/listeners.
5. При `levelComplete` выполнить completion transaction один раз и удалить/закрыть attempt. Повторный render не создаёт повторную награду. Не переходить в Fact/Win и не показывать fake Next/Claim.
6. Back остаётся рабочим даже при quota/corrupt storage. `notifyReadyCount = 1`, одна active scene.

Допустимо добавить DEV-only diagnostics статуса сохранения без expected answers. Не добавлять DOM text, fake counters, визуальные reward/hint/review/50-50 buttons или restart UI.

## Разрешённые изменения

- `src/repositories/CrosswordProgressRepository.js` и при необходимости небольшие чистые helpers.
- `src/game/EconomyService.js` и чистые progress/economy helpers.
- `src/repositories/StorageAdapter.js` — только обратносуместимое расширение для corruption/quota status/raw backup; legacy repositories не ломать.
- `src/scenes/CrosswordGameScene.js` — только persistence/resume integration.
- При необходимости `src/platform/index.js` exports без изменения SDK/cloud behavior.
- Новые Vitest tests, T-205 report/evidence docs.

## Запрещено

- Менять `QuotePuzzleModel.js`, content, validator, licenses или accepted T-204 rules.
- Storage/network/analytics/economy UI в model; `platform.saveData()` для cross state; cloud sync imitation.
- Читать/мигрировать/изменять legacy `game_economy` как cross coins; любые legacy writes.
- Hint/review/50-50 UI/acquisition, shop/inventory UI, rewarded/IAP, lives/daily logic, settings UI.
- Fact/Win, Next/unlock flow, production content pack, runtime loader четырёх modes, first-use tutorial cards.
- Legacy scenes/WordWheel/VictoryModal/старые repositories как источник нового профиля.
- Fake buttons/counters, expected answers в DOM/accessibility/save для unrevealed cells, новые scanword/intersection rules.

## Обязательные тесты

1. Defaults: новый профиль 0/3/1/0; `game_economy=100` остаётся нетронутым, cross coins = 0.
2. Platform isolation: `web`, `vk`, `ok`, `yandex` используют разные `<platform>:cross:save:v1`; `platform.saveData()` не вызывается.
3. Save schema/attempt: JSON-safe `serialize()` snapshot не содержит expected answers; restore через model восстанавливает entries, quote, selection/caret, mistakes, locks, hints/reviews/50-50, completion.
4. Resume integration: scene до первого render восстанавливает attempt; completed replay стартует clean; invalid snapshot безопасно сбрасывается без white screen.
5. Autosave lifecycle: debounce 200–500 ms, Back/pagehide/visibility/shutdown flush; 5+ переходов не накапливают listeners/saves.
6. Completion/economy: первый проход начисляет reward ровно один раз; refresh/replay/double complete/double operation id не дублируют; `rewardClaimed` и best results сохраняются.
7. Restart: attempt очищается, coins/inventory/unlocked/completed сохраняются.
8. Transactions: reward/spend/buy/refund, insufficient funds/items, idempotency, no negative balance, processedOperations retention policy.
9. Corrupt JSON/hash mismatch: backup + safe default; quota/security exception: memory-only continuation, no throw.
10. Two tabs: documented policy, valid JSON, storage event/last-write-wins (или выбранный merge) test.
11. Static/import boundary: model по-прежнему без imports; scene не импортирует `localStorage`, legacy repos, SDK/cloud/analytics; T-204 model operations не дублируются.
12. Existing T-201…T-204 tests, validator, high-DPI, repeated navigation остаются зелёными.

## Команды worker

```bash
npm ci
npm test
npm run validate:levels
npm run build:all
git diff --check
```

## Browser evidence

- `npm run dev -- --host 0.0.0.0` на порту 3000 без console errors.
- Реальный Chromium touch/mouse на 390×844 DPR2:
  1. Home → Game, сделать mid-word ход; дождаться debounce, refresh; Home → Game; восстановить точные entries/quote/selection/mistakes/inventory.
  2. Ввести ход и сразу Back до debounce; повторный вход восстанавливает ход.
  3. Ввести ход и сразу `page.reload()`; `pagehide` flush восстанавливает ход.
  4. Завершить tutorial; completion/rewardClaimed записаны, attempt закрыт; refresh/replay не даёт вторую награду и не восстанавливает незавершённую попытку.
  5. Legacy sentinel `game_economy=100` остаётся неизменным; cross profile не получает эти монеты.
  6. Пять Home → Game → Home циклов без duplicate listeners/saves; `notifyReadyCount = 1`, одна active scene.
- Desktop physical keyboard + save/restore smoke.
- Responsive regression screenshots минимум 360×640, 390×844, 596×1280 и desktop; layout T-204 не изменился.
- Console/network log: 0 page/console errors, 0 SEVEREX/external runtime calls.
- Page text/accessibility tree и raw save не содержат unrevealed expected answers/полную закрытую цитату.
- Screenshots/video и machine-readable JSON приложить в `docs/review/t205/evidence/`.

## Отчёт worker

Task T-205, base/worker SHA, changed files, schema/API, transaction/idempotency semantics, corrupt/quota/two-tab policy, список model/repository operations, число tests и фактические результаты команд, fixtures, known gaps. Отдельно подтвердить:

- T-204 model/UI rules не изменены, `QuotePuzzleModel.js` не менялся;
- legacy saves не читаются/не изменяются как cross state, cloud sync не имитируется;
- hint/review/50-50/Fact/Win/shop/daily/T-206+ не начаты;
- `oncePerPuzzle()` отсутствует, scanword/intersection mechanics не добавлены;
- storage/economy остаются отделёнными от model/UI; expected answers не сохраняются;
- report/evidence docs, screenshots/video и console/network evidence приложены.

## Контролёрская приёмка

Контролёр независимо проверит ancestry/full diff, clean install/tests/validator/builds, schema/defaults/platform isolation, model boundary, transaction idempotency, corrupt/quota behavior, legacy sentinel, resume через реальный refresh/back/pagehide, completion/replay/restart, repeated navigation, storage/page text/accessibility и console/network. Только после `accepted` назначается T-206A.