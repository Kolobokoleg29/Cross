# Импорт и проверка crossword-контента — T-201

## Источники и границы данных

- Runtime tutorial перенесён из `reference/apk/tutorial-content-ru.json`: четыре вопроса/ответа, фраза `ПРАВИЛА ИГРЫ` и embedded completion text.
- Явная карта символов и последовательность кодов фразы сверяются с `reference/apk/tutorial-symbol-audit.json` и `REFERENCE_ANALYSIS.md`.
- В локально исследованном XAPK не найден production-каталог уровней или полный серверный набор фактов. Четыре tutorial-ответа — единственный включённый reference-derived runtime puzzle.
- Production puzzles для будущего набора должны быть authored/licensed; не выдавать dev fixtures или тексты OCR за готовый production-контент.
- В `reference/apk/selected-assets/` находятся выбранные спрайты. Их лицензия для публичного релиза не подтверждена; в runtime manifest они помечены `reference-only-unverified`.

## Формат

`src/data/crossword-content.json` — versioned локальный JSON с `schemaVersion: 1` и массивом `puzzles`. У каждого пазла есть stable id, тема, режим, порядок, ответы с `symbols`, quote cells, fact/source и награда. Dev fixtures хранятся отдельно в `tests/fixtures/crossword/` и имеют `devOnly: true`; `allowUnusedSymbols` разрешён только для таких тестовых fixtures и только при явном флаге валидатора.

Нормализация перед проверкой: Unicode NFKC, uppercase, `Ё → Е`. Поэтому конфликт кодов проверяется уже по нормализованным буквам. Один код не может обозначать разные буквы, одна буква не может иметь разные коды; production answer codes должны встречаться в quote.

## Инструменты и команды

- `src/game/QuoteContentValidator.js` — чистый ESM validator/autosolver, без Phaser, DOM, SDK, storage и `import.meta.env`.
- `src/data/crossword-content.js` — JSON loader и helpers, исключающие `devOnly` из runtime списка.
- `scripts/validate-crossword-content.mjs` — Node CLI, проверяет production content и valid dev fixtures; выводит counts по режимам/темам и завершается с кодом 1 при ошибке.
- `npm test` — Vitest tests для валидного/невалидного контента, normalization, tutorial audit и assets.
- `npm run validate:levels` — ручная/CI проверка без браузера и Phaser.

## Текущие counts

| Набор | Пазлы | Ответы | Режимы |
|---|---:|---:|---|
| Runtime tutorial | 1 | 4 | definition |
| Валидные dev fixtures | 10 | 11 | 2 definition + 2 synonym + 2 antonym + 2 compose + 1 Ё/Е + 1 dev-only unused-code case (Ё/Е fixture содержит два ответа) |
| Invalid fixtures | 11 | — | конфликт карты, quote reference, Ё/Е после нормализации, compose, locks и другие ошибки |

Уникальных числовых кодов tutorial: 8. Runtime production content не включает ни один dev fixture.

## Asset whitelist / лицензия

`public/assets/crossword/manifest.json` содержит 26 небольших UI PNG-файлов (в сумме 77,234 байта на момент создания), SHA-256, исходный путь и статус `reference-only-unverified`. `src/data/crossword-assets.js` задаёт runtime allowlist; runtime paths не ведут в `reference/`. Логотипы, иллюстрации фактов, APK, видео, Unity bundles и native libraries не копировались.

Эти файлы предназначены только для внутреннего прототипа/проверки. Перед публичной публикацией заменить их собственными/лицензированными assets либо получить юридическое разрешение и обновить статусы manifest. SFX в T-201 не добавлялись.

## План контента после T-201

План control-документов: отдельный пакет минимум из 12 authored/licensed puzzles: 4 definition, 3 synonym, 3 antonym и 2 compose, минимум три темы. Это отдельная задача (T-206B), не часть T-201. Для каждого уровня потребуются редакторская и фактологическая проверка, source metadata, валидатор и autoplay.

## Known gaps

- Нет production-каталога 200 уровней/12+ authored puzzle pack, daily/event-контента или server catalog.
- `autoSolvePuzzle` проверяет разрешимость символов/цитаты; это content foundation, не финальная интерактивная игровая модель (она планируется в T-203).
- Не подключены UI, сцены, сохранение, экономика, platform APIs или runtime-события.
- Лицензия reference-derived PNG не подтверждена для публичного использования.
