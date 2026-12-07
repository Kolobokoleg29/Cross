# Активное задание T-204 — Quote view, answer rows, Cyrillic keyboard

**Статус:** 📌 assigned (R-013). T-201/T-202/T-203 accepted. Worker реализует только игровой экран quote-decoding и тесты; T-205+ не начинать.

## Обязательный старт

1. Fast-forward `arena/b13eadef-cross` на новый control HEAD, содержащий R-013 и accepted T-203. Force-push запрещён.
2. Убедиться, что история содержит T-203 merge `885dc027ec49b23d7b65e95cdc0a09d2cae71c71` и R-012 acceptance. Worker-only implementation `fc02cb2` уже является ancestor control; лишних worker commits быть не должно.
3. Реализация — новым обычным commit от этого control HEAD. Локальные старые документы, `.gitignore`, dist и несвязанные файлы не включать.

## Главное ограничение

**Не придумывать сканворды, перекрёстные сетки, пересечения слов, новые правила, экономику или сохранения.** Ядро остаётся quote-decoding: ответы связаны с цитатой числовыми кодами. UI только вызывает операции принятой `QuotePuzzleModel` и отображает её состояние.

Неизвестную механику не додумывать: остановиться и задать вопрос контролёру. T-203 model API считается frozen; если обнаружен model defect, не исправлять его внутри T-204, а сообщить контролёру.

## Цель

Заменить reserved zones `CrosswordGameScene` на играбельный tutorial:

- quote panel с числовыми кодами и открывающимися буквами;
- answer rows с вопросами/индексами, клетками, caret и состояниями;
- clue panel;
- полная экранная ЙЦУКЕН-клавиатура и physical keyboard;
- синхронное обновление UI только по результатам `QuotePuzzleModel`.

Игрок должен пройти tutorial касаниями от первого выбора ответа до `levelComplete`. Награда, Fact/Win, сохранения, инвентарь и production progression в T-204 не входят.

## Разрешённые изменения

- `src/scenes/CrosswordGameScene.js`.
- Новые UI-компоненты, например `src/components/crossword/QuoteView.js`, `AnswerRowsView.js`, `CluePanel.js`, `CyrillicKeyboard.js`; имена можно уточнять.
- Чистые UI/view-model helpers в `src/game/` и их unit tests.
- `src/game/crosswordShellLayout.js`, `src/scenes/crosswordShellHelpers.js` — при необходимости layout/helper изменений без поломки T-202.
- `src/data/crossword-assets.js`, `CrosswordPreloadScene.js` — только для whitelist crossword assets и безопасного fallback, если это необходимо для T-204.
- Новые tests и T-204 evidence/report docs.

## Запрещено

- Менять `src/game/QuotePuzzleModel.js`, production content, validator или лицензионные статусы.
- Phaser/DOM/storage/platform imports в модели; T-204 не должен обходить pure-model boundary.
- Storage/repositories/economy/progress/saves, SDK/analytics/network, rewarded/shop/inventory, hint/review/50/50 controls и acquisition flows.
- Fact/Win scene, reward/coin loop, next level/unlock logic, production content pack, first-use mode tutorial cards и полноценный runtime loader четырёх режимов.
- Активировать `CrosswordFactScene`, legacy Boot/Preload/Menu/Game/Map, `WordWheel`, `VictoryModal`, `BonusChestModal`, wheel/wood assets или старые dictionary runtime.
- Fake buttons/counters, скрытые ответы в production DOM/accessibility tree, per-level hardcode ответов.
- Менять правила locks/hints/review/50-50 или добавлять собственные keyboard-lock правила.

## Контракт реализации

### 1. Источник данных и модель

- Для обычного player flow загрузить `tutorial_ru` из `src/data/crossword-content.json` по id, без копирования ответов в UI-код.
- Создать `new QuotePuzzleModel(puzzle)` на попытку. При повторном входе в scene `create()` не должен оставлять старые listeners/game objects/state.
- Definition использовать только для `answers[].id`, `clue`, `symbols`, `composeGroups`, `mode`, `quoteCells[].line` и другого presentation metadata. Состояние ввода, правильность, quote reveal, locks, selection и completion брать из `model.getState()`.
- `line` для quote cells объединять по индексу из definition, поскольку model не дублирует presentation metadata.
- После каждой операции вызывать единый `renderFromModel()`/эквивалент. UI не решает самостоятельно, открылась ли буква/цитата/замок или завершён ли пазл.
- Допустимые player operations в T-204: `selectAnswer`, `selectCell`, `inputLetter`, `backspace`, `getState`. Не вызывать hint/review/50-50/restore ради обхода отсутствующих T-205/T-207 функций.
- `levelComplete` можно показать неблокирующим статусом в GameScene и остановить ввод. Не начислять награду, не переходить в FactScene и не делать fake Next.

### 2. QuoteView

- Закрытая symbol cell показывает числовой код; открытая — букву; fixed пробелы/знаки сохраняются.
- Группировать по `line`; при отсутствии `line` переносить адаптивно внутри quote zone. Не показывать всю цитату заранее.
- Длинные слова/строки не должны выходить за panel на 360×640 и 596×1280. Font size/wrap/scale должны быть детерминированными.
- Visual states revealed/locked/fixed различимы; locked не редактируется.

### 3. AnswerRowsView

- Показать все ответы tutorial без per-level hardcode, активный ответ и активную клетку/caret.
- Клетки показывают только введённые/раскрытые буквы; expected answer до решения не выводить.
- Маленькие числовые индексы соответствуют `symbols`; для `question`/`doubleQuestion` индекс скрывается по `lockKind`.
- Состояния normal/selected/caret/wrong/correct/revealed/locked визуально различимы. Ошибка дублируется рамкой/иконкой, не только красным.
- Tap по editable cell вызывает `selectCell`; tap по locked/revealed не меняет модель и не даёт перезаписать.
- Вопрос/краткая clue в строке не должен дублировать отдельную CluePanel до нечитаемости; длинный текст обрабатывает CluePanel.

### 4. CluePanel

- `definition`/`synonym`/`antonym`: заголовок `Вопрос:`; `compose`: `Загадка:` и `composeGroups` из definition.
- Длинная clue — 2–3 строки с раскрытием по tap; повторный tap сворачивает. Раскрытие не должно перекрывать keyboard/actions.
- Неизвестный/неподдержанный mode не должен silently ломаться; T-206A владеет нормализацией четырёх режимов. Для T-204 допустим безопасный fallback на `Вопрос:`/`clue` с dev warning.
- Dev fixtures для проверки UI допустимы только под `import.meta.env.DEV` (например, dev-only query/loader). Не добавлять их в production progression; полноценный mode runtime остаётся T-206A.

### 5. CyrillicKeyboard

- Полная ЙЦУКЕН-раскладка, backspace, enter/next, hide/show. Буквы `Е/Ё` нормализуются моделью; не создавать отдельную `Ё`-клетку.
- Visual states normal/pressed/correct/wrong/disabled/locked. `locked` в T-204 — только безопасный visual/API state для будущего T-207, без самодельных правил блокировки клавиш.
- Один tap = ровно один вызов `inputLetter`/`backspace`. Не подписываться одновременно на pointerdown и pointerup так, чтобы действие выполнялось дважды; Phaser synthetic mouse/touch не должен дублировать ввод.
- Key correct/wrong state можно выводить из публичных `entries` (`entered` + `correct`/`wrong`), не зная expected answer. Не запрашивать/не реконструировать скрытые ответы.
- Enter/next выбирает следующий незавершённый ответ по model `completedAnswers` и definition order; если такого нет, безопасно завершает ввод/ничего не делает. Не дублировать completion rules.
- Hide скрывает экранную клавиатуру и освобождает место/не перекрывает actions; повторное открытие доступно. Physical keyboard на desktop может продолжать работать при скрытой экранной клавиатуре.
- Input guard: при скрытой клавиатуре/открытом modal/неактивной сцене не выполнять player input. Modal infrastructure не строить; достаточно явного `setInputEnabled(false)` для будущего T-207.

### 6. Physical keyboard

- Desktop: `KeyboardEvent.key` → uppercase Cyrillic; `Backspace` → model `backspace()`; `Enter` → next; `Escape` → hide/show или безопасное закрытие clue, без browser navigation.
- Игнорировать `Ctrl/Meta/Alt`, composition/input fields и auto-repeat, если он вызывает нежелательный повтор. Не перехватывать browser shortcuts.
- После scene shutdown/restart listeners снимаются; 20 переходов не должны накапливать listeners или двойной ввод.

### 7. Layout, assets, accessibility

- Сохранить logical 610×1356, FIT/high-DPI/camera/pointer mapping из accepted T-202. Не менять `crosswordDpi.js` без blocking defect.
- Проверить 360×640, 390×844, 596×1280 и desktop portrait: quote/answers/clue/keyboard/actions не перекрываются; long clue не закрывает keyboard/actions.
- Использовать vector fallback и/или whitelist `assets/crossword/*`, не wheel/wood. Reference-derived assets остаются `reference-only-unverified`; лицензионный статус не менять.
- Не создавать DOM text с ответами/цитатой, доступный в page text/accessibility tree. Phaser canvas text допустим; debug только под `import.meta.env.DEV` и без expected answers.
- `prefers-reduced-motion` учитывать, если добавляются tweens; в T-204 можно обойтись без анимаций.

## Обязательные тесты

1. Tutorial autoplay через UI/model adapter: выбрать ответы, ввести правильные буквы, открыть все quote positions, получить `levelComplete`, не используя hardcoded answers.
2. Wrong letter: quote не открывается, wrong cell/key получает frame/state; исправление очищает wrong state и открывает связанные quote cells.
3. Backspace, tap filled cell, end-of-answer и next answer соответствуют модели; locked/revealed нельзя перезаписать.
4. Question/doubleQuestion скрывают индекс; locked/revealed визуально различимы и не редактируются.
5. Keyboard layout содержит все ЙЦУКЕН-буквы, backspace/enter/hide; pointerdown+pointerup/synthetic mouse sequence не даёт двойного ввода.
6. Physical key mapping: Cyrillic, Backspace, Enter, Escape, ignored modifiers/composition, listener cleanup.
7. CluePanel: definition/synonym/antonym/compose labels, `composeGroups`, long clue expand/collapse, fallback для unknown mode.
8. Quote line grouping/fixed punctuation/adaptive layout; answer/cell view model не содержит expected answer до решения.
9. Static/import boundary: model по-прежнему без imports; UI не импортирует legacy scenes/WordWheel/repositories/economy/storage/platform analytics.
10. Существующие T-201/T-202/T-203 tests, high-DPI, repeated navigation и model regressions остаются зелёными.

## Команды worker

```bash
npm ci
npm test
npm run validate:levels
npm run build:all
git diff --check
```

Дополнительно:

- `npm run dev -- --host 0.0.0.0` на порту 3000 без console errors;
- реальный browser touch/mouse: Home → tutorial → ввод → wrong correction → backspace → next answer → completion;
- screenshots/video для 360×640, 390×844, 596×1280 и desktop portrait;
- console/network log: 0 page errors, 0 SEVEREX/external runtime calls;
- repeated Home → Game → Home не менее 5 циклов без duplicate listeners/input; `notifyReadyCount = 1`, одна active scene;
- проверка, что ответы не появляются в page text/accessibility tree до решения.

## Отчёт worker

Task T-204, base/worker SHA, changed files, краткое описание компонентов и data flow, список model operations, число tests и фактические результаты команд, какие fixtures использованы, known gaps. Отдельно подтвердить:

- UI не дублирует правила модели;
- T-203 model не изменён;
- storage/economy/platform/SDK/analytics/Fact/Win/T-205+ не начаты;
- `oncePerPuzzle()` не добавлен;
- сканвордная/пересекающаяся механика не добавлена;
- T-204 report/evidence docs приложены, screenshots/video и console/network evidence указаны.

## Контролёрская приёмка

Контролёр независимо проверит ancestry, полный diff, clean install, tests/validator/builds, pure-model boundary, tutorial touch/mouse playthrough, wrong/backspace/next/locked states, keyboard double-input, physical keyboard, responsive screenshots, repeated navigation, page text/accessibility and console/network. Только после `accepted` назначается T-205.
