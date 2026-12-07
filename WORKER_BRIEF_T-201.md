# WORKER_BRIEF T-201 — historical accepted assignment

Статус: **✅ accepted (R-004)**, worker commit `07a0b825b2f6448dcf7a5a3d319b2e72600c8b04`. Документ сохранён для audit trail. Текущее активное задание — `WORKER_BRIEF.md` (T-202).

## 1. Роль и границы

Ты — implementation worker. Контролёр:

- изучил референс и базовый проект;
- назначил scope;
- проверит diff, тесты, сборку и доказательства;
- примет задачу или вернёт список дефектов.

Не меняй `GAME_SPEC.md`, `TASKS.md`, `ACCEPTANCE.md`, `REFERENCE_ANALYSIS.md`, `PROJECT_AUDIT.md` под свою реализацию. Если требование мешает — остановись и опиши blocker в отчёте.

### Git

```bash
git fetch origin
git switch arena/b13eadef-cross 2>/dev/null || git switch -c arena/b13eadef-cross
git merge --ff-only origin/arena/ff832f70-cross
```

Если fast-forward невозможен, не переписывай историю самостоятельно — сообщи контролёру base/head SHA. Ветка должна содержать control HEAD с этим brief. Старт от `main` не принимается.

## 2. Обязательное чтение

1. `PROJECT_AUDIT.md` — фактическая база, reusable/quarantine modules, file boundaries.
2. `GAME_SPEC.md` §4–5 — архитектура и контракт контента.
3. `TASKS.md` T-201 — scope/критерии.
4. `ACCEPTANCE.md` §1–3 — стоп-условия и A1/A2/A10–A12.
5. `REFERENCE_ANALYSIS.md` §2, §7, §11 — tutorial, отсутствие production уровней, assets.
6. `reference/apk/tutorial-content-ru.json` — точный источник.

## 3. Цель T-201

Создать **content/test foundation** для новой игры:

- воспроизводимый test runner;
- строгий JSON contract;
- validator;
- точный tutorial fixture;
- dev fixtures четырёх режимов;
- whitelist/provenance assets;
- документация контентного риска.

**Никакого UI, сцен, экономики, сохранений и runtime-механики в этой задаче.**

## 4. Изменения

### 4.1 Test/tooling foundation

В `package.json`:

```json
{
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "validate:levels": "node scripts/validate-crossword-content.mjs"
  }
}
```

Сохрани существующие scripts/dependencies. Добавь совместимый с Vite 5 `vitest` в devDependencies. Если снимаешь `package-lock.json` с ignore — закоммить lockfile; это разрешено. Не меняй Phaser/Vite версии.

### 4.2 Validator

Создай `src/game/QuoteContentValidator.js` без Phaser/DOM/SDK/storage/import.meta.env.

Минимальный публичный API (имена можно уточнить, но CLI/tests должны быть понятными):

```text
validateContent(content, options) -> {ok, errors, warnings, stats, puzzles}
validatePuzzle(puzzle, options)   -> {ok, errors, warnings, stats}
buildSymbolMap(puzzle)            -> {codeToLetter, letterToCode} | throws ContentValidationError
autoSolvePuzzle(puzzle)           -> {completed, quote, errors}
getContentStats(content)          -> counts
```

`autoSolvePuzzle` на этом этапе не использует UI: он заполняет ожидаемые буквы, проверяет все quote symbols и completion. В T-203 появится настоящая модель; validator тогда должен переиспользовать её или сохранять эквивалентную проверку.

Проверки:

- `schemaVersion`, уникальные puzzle/answer IDs, обязательные поля;
- `answer` нормализуется uppercase, `Ё → Е`, `symbols.length === answer.length`;
- symbol codes — positive integers;
- `code ↔ letter` двусторонняя биекция после нормализации `Ё → Е`;
- quote symbol существует в map; answer codes встречаются в quote (кроме dev-only `allowUnusedSymbols`);
- `quoteCells` содержит только один вариант: `{symbol}` или `{fixed}` плюс optional `line`;
- `line` — integer, не убывает;
- mode/type только `definition | synonym | antonym | compose`; `standard` нормализуется в `definition` с warning;
- compose: `composeGroups` обязателен, multiset букв равен answer;
- locks: valid kind/index, double locks имеют двух соседей;
- production `fact.source` обязателен; tutorial source/completion точные;
- reward — non-negative integer; tutorial reward = 0;
- нет внешних runtime URLs/исполняемых полей/ответов в debug-полях;
- dev fixtures не попадают в production order;
- все пазлы проходят `autoSolvePuzzle`.

**Уточнение контролёра по tutorial и `Ё/Е`:**

- В tutorial используются все коды 1–8. `В=4` **встречается** в цитате: `ПРАВИЛА = П5 Р7 А3 В4 И6 Л2 А3`. Эта же буква есть в `ГЛАВА` и `ЛАВР`. Исключение/флаг для tutorial не нужен; symbol map и strict production rule не меняем.
- `Ё` не является запрещённым символом. Импорт/валидация нормализует `Ё → Е` до построения map. Тест должен проверить `ЁЖ → ЕЖ` и одинаковый код для `Е/Ё`; конфликт разных кодов для `Е` и `Ё` после нормализации отклоняется. Латиница/иные запрещённые символы по-прежнему отклоняются.

Ошибка должна иметь стабильную форму:

```js
{ path: 'puzzles[0].answers[1].symbols[2]', code: 'CODE_LETTER_CONFLICT', message: '...' }
```

CLI:

- печатает количество puzzles/answers/symbols по типам/темам;
- при успехе exit 0;
- при ошибке exit 1 и список ошибок;
- не требует браузера.

### 4.3 Runtime tutorial content

Создай:

```text
src/data/crossword-content.json
src/data/crossword-content.js
```

`crossword-content.js` экспортирует загруженный JSON и простые helpers (`getPuzzleById`, `getOrderedPuzzles`, `getContentStats`), без Phaser.

В JSON:

- `schemaVersion: 1`;
- `tutorial_ru` из `reference/apk/tutorial-content-ru.json`;
- Q/A:
  - `Раздел книги` → `ГЛАВА`;
  - `Инструмент для разрезания дерева` → `ПИЛА`;
  - `Дерево, символ победы` → `ЛАВР`;
  - `Астерикс и Обеликс` → `ГАЛЛЫ`;
- quote cells: `ПРАВИЛА ИГРЫ`;
- symbol map:

```text
Г=1 Л=2 А=3 В=4 П=5 И=6 Р=7 Ы=8
```

  Проверка: `reference/apk/tutorial-symbol-audit.json` — `unusedAnswerCodes: []`, `quoteCodesMissingFromAnswers: []`.

- `completionText` точно равен `completion` источника;
- `fact.source = "embedded tutorial"`;
- `reward.coins = 0`;
- `mode = "definition"`, `topicId = "tutorial"`, `topicTitle = "Обучение"`;
- `order = 0`, `devOnly` отсутствует/false.

Не добавляй 12 production-пазлов в T-201: это отдельный T-206B.

### 4.4 Dev fixtures

Создай минимум 8 fixtures в `tests/fixtures/crossword/`:

- definition: 2 valid + invalid cases;
- synonym: 2 valid + invalid cases;
- antonym: 2 valid + invalid cases;
- compose: минимум `ИНОВ + РДАГ = ВИНОГРАД`, `АБА + РЖУ = АБАЖУР`;
- отдельные invalid fixtures: duplicate id, unknown symbol, code/letter conflict, missing quote symbol, post-normalization `Е/Ё` code conflict, compose multiset mismatch, invalid double lock; отдельный valid fixture `ЁЖ → ЕЖ`.

Можно переиспользовать один fixture в нескольких тестах, но покрытие всех правил обязательно.

### 4.5 Asset whitelist

Создай:

```text
src/data/crossword-assets.js
public/assets/crossword/manifest.json
public/assets/crossword/*.png
```

Скопируй только нейтральные P0 UI assets из `reference/apk/selected-assets/`: cell/frame/select/shadow, phrase bg/shadow, keyboard/backspace/hide, hint/review/question/lock/50-50/coin/basic buttons. Не копируй `logo`, `SplashLogo`, `tutorial_fact_*`, чужие иллюстрации, APK/MP4/RAR/`.so`.

Manifest:

```json
{
  "schemaVersion": 1,
  "assets": [
    {
      "key": "cell_background",
      "path": "assets/crossword/cell_background.png",
      "source": "reference/apk/selected-assets/cell_background.png",
      "sha256": "<sha256>",
      "licenseStatus": "reference-only-unverified"
    }
  ]
}
```

`path` — относительный URL для Phaser/Vite; `source` — provenance в репозитории. Добавь тест: каждый path существует в `public/`, hash совпадает, licenseStatus заполнен. Runtime manifest не должен ссылаться на `reference/`.

### 4.6 Документация

`docs/CONTENT_IMPORT.md`:

- что найдено в XAPK;
- чего нет: production levels/full facts/server catalog;
- точный tutorial source;
- схема/validator;
- counts tutorial/dev fixtures;
- план T-206B: 12 puzzles, 4/3/3/2, 3+ темы;
- asset/license status;
- known gaps.

## 5. Запрещено в T-201

- Менять `src/scenes`, `src/components`, `src/platform`, legacy repositories/economy.
- Создавать UI, WordWheel, пересекающийся grid, old `GameScene` modifications.
- Подключать `api.severex.io`, любой network runtime content.
- Создавать converter для несуществующих `reference/apk/streaming-assets/levels/`.
- Генерировать уровни из словаря.
- Добавлять APK/MP4/RAR/Unity/.so/полные extracted bundles.
- Использовать ответы в production logs/debug.
- Объявлять authored content извлечённым из APK.

## 6. Локальная проверка

```bash
npm install
npm test
npm run validate:levels
npm run build:all
```

Дополнительно:

```bash
git diff --check
git status --short
```

В отчёте приведи фактический вывод команд, не «всё работает».

## 7. Критерии, по которым контролёр примет

1. T-201 не содержит UI/игровых изменений.
2. Tutorial совпадает с embedded источником; validator/autoplay это доказывает.
3. Все invalid fixtures дают ожидаемые ошибки; valid fixtures проходят.
4. `npm test` и `npm run validate:levels` работают без браузера/Phaser.
5. Все четыре build цели проходят.
6. Assets существуют, hashes/provenance/license status корректны.
7. Нет reference binaries/network calls/production secrets/absolute `/home/user` paths.
8. `docs/CONTENT_IMPORT.md` честно фиксирует отсутствие production levels.
9. Worker report содержит commit SHA, base SHA, команды, counts, known gaps.

## 8. Формат отчёта worker

```text
Task: T-201
Commit: <sha>
Base: <control SHA>
Branch: arena/b13eadef-cross
Changed: <список>
Tests: <команды и фактический результат>
Validator stats: <tutorial + dev fixtures by type>
Assets: <count/license>
Build: <4 результата>
Known gaps: <list or none>
Questions/blockers: <list or none>
```

После публикации commit worker останавливается. Контролёр пишет `REVIEW_LOG.md`: `accepted` или `changes_requested`. До accepted следующая задача не начинается.