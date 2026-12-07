# Активное задание T-203 — Pure QuotePuzzleModel + unit tests

**Статус:** ✅ accepted (R-012). Worker `8ad8dd5`, R-011 correction `fc02cb2`, control merge `885dc02`. T-203 закрыт; T-204 разблокирован, но ожидает отдельного назначения. Worker не начинает T-204+ без нового явного handoff.

## R-012 — accepted, действий по T-203 больше нет

Correction `fc02cb253170b501aa2a4479ce24754b35b3fb56` принят и интегрирован в control merge `885dc027ec49b23d7b65e95cdc0a09d2cae71c71`. Независимо подтверждены clean `npm ci`, **63/63 tests**, validator 11/11, `build:all`, четыре R-011 probes и **44 000** random serialize/restore + **6 475** review-consistency checks без расхождений. Evidence: `docs/review/t203-controller-r012.json`.

**Следующее действие:** ждать отдельного назначения T-204. Не изменять модель, не начинать UI/storage/platform/economy и не расширять scope самостоятельно.

## R-011 — обязательные исправления перед accepted

Контролёр независимо подтвердил clean `npm ci`, **59/59 tests**, validator 11/11 и все четыре builds, но обнаружил четыре blocking defects. Полный evidence: `docs/review/t203-controller-r011.json`.

1. **Serialize/restore валидной selection.** Завершённая модель производит `selectedAnswerId = "a1"`, `selectedLetterIndex = null`, `levelComplete = true`. `restore(serialize())` отклоняет этот собственный snapshot как `INVALID_SNAPSHOT`. Restore должен принимать `(knownAnswerId, null)`; неизвестные answer ids и невалидные integer indexes по-прежнему отклонять. Добавить round-trip тест полного завершения и выбора complete answer в незавершённом пазле.
2. **Review после change/revert.** Сейчас dedup сравнивает текущую signature с последней проверенной: review A → изменить A→B→A → review снова считается duplicate и не расходуется. Требуется отдельное использование после любого изменения поля с последнего review. Сохранить защиту от немедленного double-tap и корректное поведение после restore. Не полагаться только на равенство signature.
3. **Caret к следующему незавершённому ответу.** Если следующий незавершённый ответ полностью заполнен неверными буквами, empty-only поиск его пропускает. После завершения текущего ответа нужно выбрать следующий незавершённый ответ и первую подходящую editable/wrong позицию, даже если пустых ячеек нет. Добавить regression на этот случай.
4. **50/50 selector до применения.** `getFiftyFiftyDisabledLetters(answerId)` на свежей модели возвращает elimination set при `fiftyFiftyAppliedByAnswer = false`, позволяя получить эффект без применения и вычислить обязательные буквы. Селектор должен отражать applied state: до применения — пусто/недоступно, после применения — стабильный набор; либо заменить его эквивалентным безопасным API. Добавить before/after/repeated/restore tests.

**Fix base:** `8ad8dd5d2a16118580269af2c09e8b5d1791dcb6`, один обычный correction commit, без rebase/force-push. Можно синхронизировать control docs обычным merge при необходимости, но не переписывать историю. Повторить `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:all`, `git diff --check`. В отчёте указать fix SHA, changed files, targeted tests и подтвердить отсутствие `oncePerPuzzle()`, T-204+ и новых правил.

## Обязательный старт

1. После публикации R-010 fast-forward `arena/b13eadef-cross` на актуальный control HEAD, содержащий это задание и accepted T-202. Force-push запрещён.
2. Убедиться, что base содержит T-202 merge `3b509ae4875476c6d6568eadd61d03ae9cba4365` и control docs R-009/R-010.
3. Реализация — новым обычным commit от этого base. Локальные старые документы и `.gitignore` в commit не включать.

## Главное ограничение: никаких самодельных сканвордов

Указание владельца от 07.12.2026:

- **Не придумывать сканворды, перекрестные сетки, пересечения слов или новые правила сверх задания.** Ядро остаётся quote-decoding puzzle по `GAME_SPEC.md` и подтверждённому референсу.
- При необходимости референсов по сканвордам/контенту можно использовать открытые интернет-источники, но только после отдельного запроса контролёру. Источник и условия использования фиксируются; общедоступность не считается автоматическим разрешением на копирование.
- Неизвестную или неоднозначную механику не додумывать: остановиться, задать вопрос и дождаться уточнения.
- Для T-203 интернет-поиск не требуется: правила уже описаны в `GAME_SPEC.md` §5–6 и `TASKS.md` T-203.

## Цель

Создать детерминированную модель `QuotePuzzleModel`, пригодную для Node и будущих Phaser/UI адаптеров. Она единолично владеет правилами ответов, цитаты, ввода, ошибок, замков, hint/review/50-50, завершения и сериализации. UI позже только вызывает операции и отображает результат.

## Разрешённые изменения

- Новый `src/game/QuotePuzzleModel.js`.
- Новый `tests/quote-puzzle-model.test.js`.
- При необходимости — небольшие model-only helpers рядом в `src/game/` и новые test fixtures внутри `tests/fixtures/`; production content не менять.
- T-203 report/evidence docs, если нужны.

## Запрещено

- Phaser, DOM, `window`, browser storage, platform adapters, SDK, repositories, timers/setInterval, analytics, network.
- Импорты `repositories/index.js`, legacy scenes/components/economy/progress.
- Интеграция модели в `CrosswordGameScene` — это T-204; сохранения — T-205; экономика/награды — T-205/T-208.
- Менять tutorial, validator, production puzzle content или license status без отдельного blocking defect.
- Добавлять пересечения слов, классические scanword/crossword grids, собственные lock/hint правила.
- Fake completion, fake rewards, скрытые ответы в debug/serialization.
- Начинать T-204/T-205/T-206 или менять их scope.

## Контракт модели

### Состояние

Реализовать по `GAME_SPEC.md` §6.1:

- puzzle definition и двусторонняя symbol map `код ↔ буква`;
- `entries[answerId][letterIndex]`: expected letter, entered letter, `revealed`, `locked`, `correct`;
- `selectedAnswerId`, `selectedLetterIndex`;
- `mistakes`, `hintsUsed`, `reviewsUsed`, `fiftyFiftyAppliedByAnswer`;
- `quoteCells`: revealed/locked/fixed state;
- `completedAnswers`, `levelComplete`, `elapsedMs`.

Конструктор/import path должен явно отклонять конфликт `один код → разные буквы` и `одна буква → разные коды`. Нормализация `Ё → Е` выполняется до построения map. Неверный/пустой ввод не должен молча менять состояние.

### Операции

Реализовать операции из `GAME_SPEC.md` §6.2:

```text
selectAnswer(answerId)
selectCell(answerId, letterIndex)
inputLetter(letter)
backspace()
revealSelectedCell() / revealCell(answerId, letterIndex)
review()
applyFiftyFifty(answerId)
serialize() / restore(snapshot)
```

Имя операции 50/50 — `applyFiftyFifty(answerId)`. В спецификации также встречается `oncePerPuzzle()`: не выдумывать его смысл. Если назначение этой строки нельзя однозначно вывести из `GAME_SPEC.md`/fixtures, зафиксировать вопрос контролёру до реализации спорного поведения.

Каждая операция возвращает общий предсказуемый result shape:

```text
{
  changedCells,
  changedQuoteCells,
  completedAnswers,
  levelComplete,
  errors,
  lockedCells
}
```

Допускаются дополнительные read-only diagnostics/селекторы, но они не должны содержать functions, Phaser refs, DOM refs или изменяемые внутренние ссылки. Snapshot/restore должен быть JSON-safe.

### Обязательная семантика

1. Выбор ответа ставит каретку на первую доступную незаполненную ячейку. Revealed/locked нельзя перезаписать или очистить.
2. `inputLetter` нормализует `Ё → Е`, пишет только в выбранную editable-ячейку и обновляет только этот ответ плюс связанные symbol positions цитаты. Пересечений слов нет.
3. Правильная буква открывает все соответствующие позиции цитаты; неправильная не открывает ничего и даёт error state. Исправление wrong → correct очищает ошибку и открывает цитату.
4. Повторный ввод в пользовательскую заполненную ячейку заменяет букву. Каретка детерминированно идёт к следующей editable пустой; в конце — к следующему незавершённому ответу.
5. Backspace очищает текущую editable; если она пуста — предыдущую editable и очищает её. Выхода за границы нет.
6. Ответ завершён только при всех правильных позициях. Пазл завершён только когда все ответы правильны и все quote symbols раскрыты. Начисление валюты моделью не выполняется.
7. `single`: открывается при правильной букве хотя бы в одной соседней editable-позиции; `double`: требуются правильные буквы с обеих сторон. `question`/`doubleQuestion` дополнительно скрывают индекс, но используют те же условия.
8. Unlock постоянен внутри attempt: открытый замок не закрывается при последующем изменении соседних букв. Состояние unlock входит в snapshot.
9. Hint раскрывает ровно одну правильную editable-букву и помечает её `revealed`; последняя hint-буква может завершить ответ/пазл.
10. Review проверяет весь пазл и различает clean/errors, возвращая все wrong positions. Clean не должен обвинять игрока.
11. 50/50 применяется к выбранному ответу не более одного раза, не отключает обязательные буквы и не меняет правильные буквы поля. Состояние входит в snapshot.
12. `serialize()`/`restore()` восстанавливают cells, quote, selection, mistakes, locks/unlocks, hints/reviews и 50/50. Restore не должен зависеть от Phaser, DOM, storage, текущих таймеров или внешних сервисов.

Если формулировка «соседняя» для single/double или семантика `oncePerPuzzle()` остаётся неоднозначной после чтения `GAME_SPEC.md`, `REFERENCE_ANALYSIS.md` и fixtures — не додумывать, задать вопрос контролёру.

## Обязательные тесты

Покрыть все 10 пунктов `TASKS.md` T-203, включая:

1. Tutorial: правильная буква открывает все связанные quote positions; полный правильный ввод завершает пазл.
2. Конфликт symbol map вызывает понятную ошибку.
3. Wrong input не открывает цитату; исправление на correct открывает.
4. Caret skip revealed/locked; backspace bounds; переход к следующему незавершённому ответу.
5. Hint одной буквы и завершение ответа/пазла последней hint-буквой.
6. Review errors/clean и все wrong positions.
7. 50/50: обязательные буквы сохраняются, повторное применение невозможно.
8. Все четыре lock kind, условия соседей и persistence unlock после restore.
9. Полный serialize/restore, включая selection/mistakes/locks/50-50; JSON-safe, без functions/Phaser refs.
10. Autoplay валидного fixture всегда достигает `levelComplete=true`.
11. Нормализация `Ё → Е` и повторный ввод/исправление без побочных открытий.
12. Проверка отсутствия forbidden imports в model test или отдельным статическим test/check.

## Команды worker

```bash
npm ci
npm test
npm run validate:levels
npm run build:all
```

Дополнительно:

- `git diff --check`;
- подтвердить, что `npm test` включает новый model suite;
- показать список imports `QuotePuzzleModel.js` и test file;
- не менять UI только ради тестов: если для model acceptance нужен UI, это отдельный blocking вопрос, а не расширение T-203.

## Отчёт worker

Task T-203, base/worker SHA, changed files, краткое описание API и result shape, число тестов и фактические результаты команд, какие fixtures использованы, известные неоднозначности/known gaps. Отдельно подтвердить: Phaser/DOM/storage/platform не импортированы, T-204+ не начат, сканвордная/пересекающаяся механика не добавлена.

## Контролёрская приёмка

Контролёр независимо проверит ancestry, полный diff, clean install, tests/validator/builds, запрещённые imports, 10 обязательных групп тестов, tutorial autoplay, lock/hint/review/50-50 edge cases и serialize/restore. Только после `accepted` можно назначать T-204.