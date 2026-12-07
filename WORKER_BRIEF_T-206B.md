# Активное задание T-206B — Authored production content pack

**Статус:** 📌 assigned (R-018) после accepted/integrated T-206A. Worker реализует только статический контентный пакет. T-207/T-208+, progression UI, новые механики и внешние runtime-загрузчики не начинать.

## Обязательный старт

1. Fast-forward `arena/b13eadef-cross` на control HEAD, содержащий R-017 acceptance, R-018 и T-206A merge `ee3dcff7521c553f85e4406e4bc024b6bb6ecf18`. Force-push запрещён.
2. Убедиться, что T-206A принят: четыре runtime modes, first-use cards, точный `tutorial_ru`, dev-only fixtures. Если найден дефект принятого model/validator/runtime — остановиться и сообщить контролёру, не исправлять в T-206B.
3. Реализация — новым обычным commit от control HEAD. Не включать локальные старые документы, `.gitignore`, dist, APK/MP4/RAR/native binaries и несвязанные изменения.

## Главное ограничение

**Не выдумывать сканворды, пересечения, drag-and-drop, новые правила ввода/экономики или «уровни из APK».** Все 12 новых пазлов используют уже принятый quote-code формат: ответы с буквенно-числовой картой открывают осмысленную цитату. Dev fixtures остаются тестовыми и не входят в production.

Контент должен быть **оригинальным project-authored**: не копировать чужие цитаты/факты/словарные статьи, не использовать OCR как источник и не добавлять внешние URL. Интернет-исследование для runtime не требуется; если без внешнего источника задача невозможна — остановиться и спросить контролёра, а не подставлять непроверенный текст.

## Цель

Добавить к точному `tutorial_ru` ещё **12 production puzzles**:

- 4 `definition`;
- 3 `synonym`;
- 3 `antonym`;
- 2 `compose`;
- минимум 3 темы; рекомендуемая раскладка — `nature`, `history`, `culture`, `science`, по 3 пазла;
- в каждом новом пазле 4–10 answers, осмысленные quote/fact/completion, stable id/order, source metadata и reward;
- tutorial остаётся order 0 и byte-equivalent по игровым данным; новые пазлы получают orders 1–12 без дублей.

## 1. Контент и editorial rules

Для каждого пазла:

- Уникальный stable `id`, `topicId`, `topicTitle`, `title`, `mode`, `order`, `schemaVersion: 1`, `devOnly: false`.
- `answers[]`: уникальные id, `type` совпадает с `mode`, ясный русский `clue`, `answer` только А–Я после `Ё → Е`, `symbols` той же длины, `locks` по принятой спецификации.
- `quoteCells[]`: только `symbol`, `fixed`, `line`; декодированная цитата должна быть осмысленной, без внешних URL и битых символов. Каждый код ответов обязан встречаться в цитате; `allowUnusedSymbols` в production запрещён.
- `fact.title`, `fact.text`, непустой `fact.source`; `completionText`; `reward.coins` — неотрицательное целое; `livesMode: "off"`.
- Source/license: существующее поле `source` и документация должны честно указывать `project-authored`, дату и отсутствие внешнего текста. Не выдумывать авторство реальных людей и не называть контент reference-derived.
- Reward — явное project-authored игровое решение, не «экономика референса». Значение должно быть одинаково обосновано в отчёте; не менять `EconomyService` или T-205 semantics.

### Mode-specific editorial requirements

- **definition:** вопрос однозначно ведёт к ответу, без тавтологических/битых формулировок.
- **synonym:** синоним корректен в указанном контексте; рядом в отчёте дать краткое editorial обоснование, если слово многозначно.
- **antonym:** пара действительно антонимична в одном значении; не использовать случайные словарные пары.
- **compose:** `composeGroups` — точный multiset букв ответа. Использовать понятные группы 3+3 и 4+4; для каждого compose-пазла первый ответ должен давать корректную first-use card. Рекомендуется один compose-пазл 3+3 и один 4+4.
- Locks использовать только существующие `single`/`double`/`question`/`doubleQuestion` по правилам T-203. Если locks не нужны, оставлять `locks: []`; не добавлять UI/hint mechanics.

Не генерировать production-ответы случайным выбором из `public/assets/dictionary`. Итоговый JSON должен быть статическим и редакторски проверенным. Offline authoring/checking scripts допустимы, но не должны становиться runtime-генератором.

## 2. Allowed changes

- `src/data/crossword-content.json` — точный tutorial + 12 новых production puzzles.
- Content tests: quota/id/order/topic, exact tutorial, all production autoplay, production/dev isolation, source/editorial invariants.
- `scripts/validate-crossword-content.mjs` и/или отдельный offline content-report script — только для более полного отчёта, без ослабления validator rules.
- `docs/CONTENT_IMPORT.md` — фактические counts, source/license status, editorial method, known gaps.
- `docs/review/t206b/` — worker report, content inventory, autoplay report и evidence.

## Запрещено

- Менять `QuotePuzzleModel.js`, `QuoteContentValidator.js` rules, T-206A runtime loader, first-use cards, `CrosswordProgressRepository`, save/economy semantics, UI или platform code.
- Добавлять dev fixtures в `crossword-content.json`, progression/unlocks/next puzzle navigation, Fact/Win/Next, hints/review/50-50 UI, shop/IAP/rewarded, lives/daily/settings.
- Делать новые production puzzles доступными через dev query. Их подключение к Home/progression — T-208 после accepted T-206B.
- Runtime network, external URLs, runtime-generated content, random dictionary answers, external quotes/OCR facts, `allowUnusedSymbols` в production, `oncePerPuzzle()`.
- Сканвордные сетки, пересечения слов, новые compose rules/drag-and-drop.

## Обязательные проверки

1. `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:all`, `git diff --check`.
2. Production validation: tutorial + 12 = 13 puzzles; by mode totals definition=5 (включая tutorial), synonym=3, antonym=3, compose=2; минимум 3 новых topic IDs. Отдельно подтвердить quotas 4/3/3/2 для новых пазлов.
3. Каждый новый пазл: 4–10 answers, stable unique order 1–12, valid source/fact/reward, no `allowUnusedSymbols`, devOnly=false.
4. Model autoplay **всех 13 production puzzles** до `levelComplete=true`; compose multiset/locks/resume не нарушены. Сохранить machine-readable autoplay report с id, mode, topic, answers, decoded quote, result.
5. `getOrderedPuzzles()`/`getContentStats()` включают 13 production puzzles и не включают 10 dev fixtures; production scene default остаётся `tutorial_ru`.
6. Production bundle scans: dev fixture IDs/records отсутствуют; новый production content является статическим локальным JSON, без network URLs.
7. Существующие 100 tests, validator, builds и T-205 save/economy tests остаются зелёными. Точный tutorial не изменился.
8. Editorial audit: таблица всех 12 пазлов с вопросами/ответами/цитатой/фактом/source; отдельно отметить проверку синонимов, антонимов, compose multiset и фактической корректности. Не скрывать сомнительные места — спорный контент переписать.

## Evidence и отчёт

В `docs/review/t206b/` приложить:

- `T206B-WORKER-REPORT.md`: base/worker SHA, changed files, counts, source/license/editorial policy, commands, known gaps;
- `content-inventory.json`: 12 новых id, mode/topic/order/answers/reward/source/quote;
- `autoplay-report.json`: все 13 production puzzles, validator + model completion;
- `editorial-review.md`: проверка каждого вопроса/факта/синонима/антонима/compose group;
- `evidence/browser-evidence.json`: production tutorial regression, console/network/privacy; для новых пазлов — model/validator evidence, поскольку их UI navigation принадлежит T-208.

Отдельно подтвердить:

- `QuotePuzzleModel.js`, validator rules, T-206A runtime/UI и T-205 save/economy semantics не изменены;
- tutorial точен, dev fixtures не в production content/progression/bundle;
- весь новый контент authored/project-owned, не «извлечён из APK», без внешних runtime URLs;
- T-207/T-208+ не начаты.

## Контролёрская приёмка

Контролёр независимо проверит diff/frozen files, clean install/tests/validator/builds, quotas/topics/counts, editorial artifacts, validator + model autoplay всех 13 пазлов, source/license records, dev isolation, production tutorial regression and console/network/privacy. Полная UI navigation новых пазлов не требуется до T-208. Только после `accepted` назначается следующая задача.