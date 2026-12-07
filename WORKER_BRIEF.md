# Активное задание T-207 — Hints, review, locks, 50/50 and acquisition paths

**Статус:** ✅ accepted/integrated (R-022). T-207 завершён; T-208 будет отдельным заданием и этой acceptance не начинается.
## ✅ R-022: accepted

Controller accepted R-021 corrections over `08a6287058f280c596e5e408b24e6740128a58e3`: 50/50 disabled keys now override prior wrong/correct states (including after refresh), `BasePlatformAdapter` never synthesizes a reward, and Russian review pluralization handles 1/2–4/5+/11–14. Independent clean-checkout result: 116/116 tests, validator 13/87, four builds, fixture isolation, browser regressions, and diff-check passed. Exact decision and controller evidence: `docs/review/t207/controller-r022.json`, `docs/review/t207/controller-evidence/controller-r022.json`.

---

## Обязательная коррекция R-021 (текущий приоритет)

R-021: **changes_requested**. Базовая реализация и 114 tests/builds приняты как проверенные, но T-207 не accepted. Исправить тот же scope, не начиная T-208:

1. **`CyrillicKeyboard` 50/50 visual state:** `disabledLetters` должны переопределять прежние `wrong`/`correct` key states. Сейчас при заранее введённой `Ю` в другом ответе после 50/50 клавиша остаётся красной `#ffe9e9` вместо disabled `#718098`; on-screen callback доходит до `enterLetter`, но модель его отклоняет. Исправить приоритет disabled над keyState и добавить regression test с prior wrong/correct excluded letter.
2. **`BasePlatformAdapter` fake reward:** базовый `showRewardedVideo` всё ещё вызывает reward callback без рекламы. Заменить на error/close only. Это прямое нарушение запрета fake rewarded/fallback. Добавить прямой test `BasePlatformAdapter` (Web override уже проверен).
3. **Review pluralization:** сейчас выводится `В этом уровне есть 5 ошибки`. Использовать корректные формы `1 ошибка`, `2–4 ошибки`, `5+ ошибок`, включая `11–14`. Добавить 5-error coverage.

После исправлений: новые обычные commits, push в `arena/b13eadef-cross`, обновить worker report/evidence с новыми SHA, повторить targeted browser 50/50 visual state, review 5 errors и direct fallback test, затем полный `npm ci`/tests/validator/build:all/diff-check. Не менять frozen model/content/validator и не начинать T-208.

---

## Обязательный старт

1. Fast-forward `arena/b13eadef-cross` на актуальный control HEAD, содержащий R-019 acceptance, R-020 и T-206B merge `fd5b0d06d758d28b00747b71be309b77b2b4ceff`. Force-push/rebase запрещены.
2. Убедиться, что accepted baseline доступен: exact tutorial, 12 production puzzles, four-mode runtime, first-use cards, T-205 repository/economy. Если найден дефект frozen model/save semantics — остановиться и сообщить контролёру, не чинить его внутри T-207.
3. Реализация — новым обычным commit от control HEAD. Не включать `.gitignore`, dist, локальные старые документы, media/native binaries или unrelated changes.

## Главное ограничение

**Не менять правила `QuotePuzzleModel`, контент, validator и T-205 contracts.** UI/services только вызывают уже принятые model operations и repository transactions. Не придумывать новые lock rules, цены, SKU, рекламу, progression или экономику. При нулевом inventory нельзя выдавать ресурс бесплатно, уходить в минус или показывать fake success.

## Цель

- Hint: списать ровно 1, открыть ровно одну правильную editable-клетку, обновить quote и save; последняя hint-буква корректно завершает puzzle.
- Review: списать ровно 1, показать clean/errors modal, отметить все текущие ошибки; повторный double tap не списывает дважды; после закрытия ошибки можно исправить.
- Locks: визуально различить `single`, `double`, `question`, `doubleQuestion`; реальные правила unlock только из model; locked cell/index нельзя редактировать; unlock persists.
- 50/50: применить к выбранному answer один раз, отключить только клавиши, не входящие в answer, сохранить обязательные буквы, persist и блокировать такие буквы также на physical keyboard.
- Inventory counters 3/1/0 видимы и совпадают с repository. При нуле hint/review/50-50 открывают acquisition modal без изменения model/inventory.
- Acquisition: только честный supported path. Rewarded — исключительно через `PlatformManager` и только после confirmed reward callback; close/fail/unavailable/duplicate callback не дают ресурс или дают его ровно один раз. Shop/prices/SKU не выдумывать; полноценный shop остаётся T-210.

## 1. Architecture and transaction boundaries

- Добавить чистый service, например `src/game/HintService.js`/эквивалент, без Phaser/DOM. Он координирует inventory и model operation, но не дублирует model rules.
- Списание inventory и сохранение эффекта не должны расходиться при double tap, ошибке, refresh или completion. Допустимо additive расширение `CrosswordProgressRepository` (например, явные `consumeInventory`/`grantInventory` methods или одна transaction), но существующие T-205 methods, schema compatibility, operation journal и economy semantics должны остаться рабочими.
- Запрещены прямые `localStorage`, profile mutation из сцены, прямые SDK calls и бесплатный `buy` с нулевой ценой, замаскированный под rewarded. Reward grant должен быть отдельной идемпотентной операцией через repository transaction/journal.
- Model operation выполняется только при положительном inventory. Ошибки `NO_HINT_CANDIDATE`, `CELL_LOCKED`, `CELL_REVEALED`, `FIFTY_FIFTY_ALREADY_APPLIED`, `reviewDuplicate`, отсутствующий answer и т.п. не списывают ресурс.
- Operation + updated attempt должны сохраняться согласованно. На completion использовать существующий `recordCompletion`/T-205 path; reward/inventory не дублируются. Не менять `QuotePuzzleModel.serialize()`/`restore()`.

## 2. UI integration

- Добавить отдельные понятные help controls с counters: `Подсказка`, `Проверить уровень`, `50/50`. Controls не должны перекрывать clue, keyboard, status или Back на 360×640/390×844/desktop.
- Review modals используют reference texts:
  - clean title `Проверка завершена`, text `Все верно! Так держать!`;
  - errors title `Некоторые слова некорректны` и templates `mistakes_one`/`mistakes_many` из `reference/apk/localization-relevant.tsv`;
  - hint/review acquisition titles `Пополнить подсказки`/`Пополнить проверки` where relevant.
- Modal блокирует gameplay input, имеет явный close, не оставляет постоянную блокировку. Double tap не создаёт два списания/две награды.
- Locked cells: `AnswerRowsView` показывает distinct single/double/question/doubleQuestion states; question variants скрывают index, как принято model. Unlock visual/state берётся только из model state.
- 50/50: `CyrillicKeyboard` получает disabled letters из `getFiftyFiftyDisabledLetters(selectedAnswerId)`; `CrosswordGameScene.handlePhysicalKey`/entry path также отклоняет disabled letters. Disabled keys визуально отличимы и не вызывают model input.
- Hint/review/50-50 modals/effects не должны блокировать последующий input после close. Existing first-use cards, exact resume, lifecycle saves и production completion/replay остаются рабочими.
- Animations optional and lightweight; не начинать T-209. Reduced motion/accessibility можно учитывать без расширения scope.

## 3. Rewarded acquisition

- При inventory = 0 modal не вызывает model operation и показывает доступный честный acquisition path.
- Rewarded показывать только если `platform.capabilities.ads === true` и `PlatformManager.showRewardedVideo` доступен. Никаких прямых вызовов adapters/SDK из сцены.
- На каждый запрос создаётся один operation ID; кнопка блокируется на время запроса. Grant выполняется только в confirmed reward callback. Close/fail/error/unavailable оставляют inventory и model без изменений.
- Повторный callback с тем же operation ID не должен выдать второй ресурс. Следующий явно инициированный пользователем rewarded request получает новый operation ID.
- Web/локальный fallback не должен использовать `BasePlatformAdapter`/`WebAdapter` auto-reward как доказательство просмотра: при `ads: false` показывать честную недоступность. Не имитировать рекламу и не давать ресурс.
- Shop UI, prices, currencies, SKU и full rewarded shop не входят в T-207. Если поддержанный rewarded path недоступен, modal честно сообщает об этом и закрывается; бесплатной выдачи нет.
- Analytics events (`cross_hint_use`, `cross_review_use`, 50/50/rewarded where applicable) — только через `AnalyticsManager.logEvent`, offline-safe, без PII/expected answers.

## Allowed changes

- Новые services/components/view-models для hint/review/50-50/modals/transactions и их tests.
- `CrosswordGameScene`, `CyrillicKeyboard`, `AnswerRowsView`, `crosswordUiViewModels`, `crosswordShellLayout` и shell helpers — только для T-207 UI/input/state.
- `CrosswordProgressRepository`/`EconomyService` — только additive backward-compatible inventory transaction methods; все 104 accepted tests и T-205 idempotency/atomicity должны остаться зелёными.
- Content tests only if needed for regression; production content/validator rules не менять.
- `docs/review/t207/` — report and evidence.

## Запрещено

- Менять `QuotePuzzleModel.js`, `QuoteContentValidator.js`, `crossword-content.json`, tutorial/dev fixture data или accepted content inventory.
- Ослаблять T-205 save/economy semantics, direct localStorage/profile writes, negative inventory, duplicate operations, reward before confirmed callback, fake web rewarded.
- Новые lock/input rules, automatic free hints, unlimited inventory, debug buttons in production.
- Home/progression/unlock/Fact/Win/Next, full shop/daily/lives/settings, T-208/T-209/T-210/T-211.
- Runtime network loaders, external URLs, `oncePerPuzzle()`, scanword/drag-and-drop mechanics.

## Обязательные проверки

1. `npm ci`, `npm test` (104 existing + new), `npm run validate:levels`, `npm run build:all`, `git diff --check`.
2. Model/service tests:
   - hint exactly one inventory and one revealed editable cell; quote update; last-letter completion;
   - hint with no valid candidate does not consume;
   - review clean/errors, exact texts, all wrong cells remain marked/correctable, duplicate review/double tap does not consume twice;
   - 50/50 once per answer, exact disabled set, required letters preserved, physical-keyboard guard, restore;
   - single/double/question/doubleQuestion unlock conditions and persistence, wrong neighbor does not unlock;
   - inventory cannot become negative; refresh does not regrant/duplicate consumption.
3. Acquisition tests with mocked platform:
   - `ads: false` gives no reward and no fake success;
   - close/fail/unavailable/error gives nothing;
   - confirmed callback grants exactly one item;
   - repeated callback with same operation ID grants once; new user request has distinct operation ID;
   - double tap while request active creates one request/grant.
4. Browser evidence (fresh, not reused R-017):
   - 390×844: hint, review clean and error, 50/50, all four lock visuals/unlock and refresh persistence;
   - 360×640 and desktop: controls/modals fit, mouse/touch/physical keyboard work;
   - zero-inventory modal and unavailable/rewarded mock path;
   - tutorial first-use/resume/completion/replay regression;
   - console/page/external/failed requests = 0, raw save/privacy checks and no expected answers in DOM/accessibility before reveal;
   - screenshots and one short WebM covering hint/review/50-50/refresh persistence.
5. Production bundles for Yandex/VK/OK/Web: dev fixture IDs/records and `devPuzzle` absent; no new external runtime URL.

## Отчёт worker

В `docs/review/t207/` приложить:

- `T207-WORKER-REPORT.md`: base/worker SHA, changed files, service/transaction design, operation IDs/idempotency, acquisition platform matrix, tests/commands, known gaps;
- `evidence/runtime-evidence.json`: inventory/model/save before-after checks, hint/review/50-50/locks, rewarded callback cases;
- screenshots/video for required viewports and modals;
- explicit confirmation: model/content/validator unchanged, no fake rewarded, no T-208+ started.

## Контролёрская приёмка

Контролёр независимо проверит diff/frozen files, clean tests/validator/builds, transaction/idempotency semantics, hint/review/50-50, all lock variants, zero-inventory acquisition including mocked rewarded callbacks, refresh/resume/completion, browser console/network/privacy and responsive controls. Только после `accepted` назначается T-208.
