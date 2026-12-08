# R6. Подтверждённые code/data conventions

Дата: 08.12.2026. Mapping: `schema-mapping.csv`. Источники: IL2CPP metadata/strings, MonoBehaviour/type-tree dumps, Unity RectTransform export, localization, TextAssets и локальный tutorial.

## 1. Что подтверждено

### Unity / code structure

- Root namespace/product code: `Com.Severex.Cross.Word.Puzzle.Logic`.
- Встречаются типы `QuestionData`, `LevelData`, `DefaultLevelData`, `ReactLevelData`, `ReactThemeLevel`, `ReactThemeWord`, `LevelPhraseRow`, `LevelPhraseView`, `LevelSymbolData`, `LevelSolutionWord`, `LevelTableWord`, `PersistLevel`, `LevelsBackup`, `LevelsReflection`.
- UI/component naming: `GameWindow`, `BonusLevelGameWindow`, `AnswerAndQuestionView`, `LevelChoicePanel`, `DailyLevelElement`, `HintAnimation`, `SafeAreaResizer`, `BannerAreaResizer`.
- Есть отдельный protobuf-related `LevelsReflection` и persist/model namespaces. Это **не даёт** права объявить нашу схему protobuf/CSV-схемой Crostic.
- Сериализованные поля показывают `Image.color/sprite/type/preserve_aspect/ppu_multiplier`, `TextMeshProUGUI.font_size/color/align_flags`, `RectTransform.anchorMin/anchorMax/pivot/sizeDelta`, `LayoutGroup/GridLayoutGroup`.
- Метод bodies, validation formulas, server request/response DTO и production content generation недоступны. IL2CPP strings — не исходный C#.

### Tutorial JSON

Подтверждённая структура `reference/apk/tutorial-content-ru.json`:

```json
{
  "completion": "string",
  "quote": "string",
  "questions": [
    { "clue": "string", "answer": "string" }
  ],
  "trailing": [{ "1": 1765966115 }]
}"
```

- Это плоский tutorial fixture: 4 пары `clue/answer`, одна строка quote, completion text.
- В нём **нет** `symbols`, `locks`, `quoteCells`, `mode`, `reward`, `fact`, `stable id`, `order` или production schema version.
- Значение `trailing` и числового ключа не установлено. Мы не используем его в runtime.
- Наш tutorial `source=reference/apk/tutorial-content-ru.json`; ответы/цитата нормализуются и symbol map строится нашей accepted content pipeline, а не извлекается из `trailing`.

### Localization

- `reference/apk/localization-ru.json` содержит 851 key/value запись; `localization-relevant.tsv` — выборка.
- Ключи semantic/snake_case: `tutorial_1`, `win_title`, `next_level`, `mistakes_one`, `completed_levels`, `classic_mode`, `relax_mode`.
- Плейсхолдеры `{0}`, `{1}` и переносы строк встречаются в values. Pluralization может требовать отдельных ключей (`mistakes_one`/`mistakes_many`) либо форматирования на клиенте.
- Localization не является источником ответов/уровней и не должна импортироваться целиком.

### Asset/TextAsset formats

- Sprite metadata содержит `m_Name`, texture/atlas association, rect/border/pivot/pixels-per-unit; это подтверждает R5.
- Spine `.atlas` использует текстовый формат `name.png`, `size:W,H`, `filter:Linear,Linear`, `bounds:x,y,w,h`, `offsets`, `rotate:90`. `.skel` может быть binary или JSON-like и содержит editor paths; такие пути не переносятся в продукт.
- `IAPProductCatalog` и performance TextAssets — служебные конфиги референса. Payments/IAP catalog не входят в scope.

## 2. Наша фактическая data convention

Текущий контракт `src/data/crossword-content.json`:

```text
root
  schemaVersion: 1
  puzzles[]
    id, schemaVersion, topicId, topicTitle, mode, title, order
    devOnly, source
    answers[]: id, type, clue, answer, symbols[], locks[]
    quoteCells[]: { symbol, line } | { fixed, line }
    fact: { title, text, source }
    completionText
    reward: { coins }
    livesMode
```

Дополнительные runtime/validator conventions:

- 13 пазлов: `tutorial_ru` + 12 production; stable IDs/order/reward не меняются в polish.
- Русские ответы нормализуются к uppercase; `Ё → Е` и другие validator rules принадлежат нашей модели, а не reference tutorial.
- `answers[].symbols` и `quoteCells[]` — явная числовая связь. `buildAnswerRowsViewModel` намеренно исключает expected answer до completion.
- `locks[].letterIndex/kind`, `composeGroups`, mode-specific tutorial и reward semantics — наши accepted extensions/контракты; их нельзя приписать референсу без новых доказательств.
- Validator отклоняет external URLs/executable fields, code-letter conflicts, compose multiset mismatch, invalid order и другие нарушения. Любой importer должен проходить этот же validator/autoplay.

## 3. Mapping reference → наш JSON

Полная таблица — `schema-mapping.csv`. Ключевые решения:

| Reference | Наш контракт | Статус |
|---|---|---|
| `tutorial.questions[].clue` | `answers[].clue` | observed source → прямой semantic mapping |
| `tutorial.questions[].answer` | `answers[].answer` с нашей normalization | observed source → mapping с normalization |
| `tutorial.quote` | Текст для authored reconstruction; runtime `quoteCells[]` | inferred: symbol codes в tutorial отсутствуют |
| `tutorial.completion` | `completionText` и tutorial fact text | observed source; конкретное разбиение — наше решение |
| `tutorial.trailing` | Нет runtime mapping | unknown semantics, quarantined |
| Нет поля mode/type в tutorial | `mode="definition"`, `answers[].type` | proposed default, не reference fact |
| Нет symbols/locks/fact/reward | Соответствующие наши поля | project-authored/proposed only |
| Localization keys | Тексты UI | semantic inspiration only; не массовый импорт |

## 4. CSV: честный статус

Production CSV, исходные разделители, заголовки, encoding, quote escaping, relation tables и import process **неизвестны**. Ни один найденный `.atlas` не является level CSV. Наличие слов `csv`/`CsvReader` в сторонних/Unity libraries не доказывает формат контента Crostic.

Поэтому:

1. Не создаётся «конвертер Crostic CSV».
2. `schema-mapping.csv` маркирует каждый mapping `observed`, `inferred`, `proposed` или `unknown`.
3. Если позже появится реальный production CSV, потребуется отдельная задача: sample inventory → schema/fixtures → dry-run diff → validator/autoplay → migration/rollback review.
4. Изменение текущего JSON contract без отдельной задачи запрещено.

## 5. Практический вывод для polish

Reference полезен для композиции, состояний и asset construction. Для игровых данных источником истины остаётся наш authored/validated pack. Любая попытка восстановить 30 уровней, production CSV, сервер или исходный C# выходит за пределы текущего этапа.