# Контрольный review R1–R9 и bounded backlog

Дата: 08.12.2026. Baseline: `7282f33`. Проверщик: controller/self-review по исходным artifacts; это не независимый worker review и не приёмка будущей реализации. Автоматический результат: `../evidence/reference-plan-review.json` — **203/203 PASS**.

## Вердикт

**PASS для завершения research/plan stage; NO-GO для автоматического начала implementation.** R1–R9 заполнены, обязательные артефакты доступны, ключевые числа можно повторно проверить. Реализация разрешается только отдельной задачей на основе `../POLISH_BACKLOG.md`.

| Критерий | Результат | Evidence / замечание |
|---|---|---|
| R1 package/version, hashes, unavailable sources | PASS | Manifest подтверждает 7.5.0/75046; 6 источников имеют size+SHA-256; C#/CSV/catalog явно отсутствуют |
| R2 timeline, 20 stable frames, normalized observations | PASS | Metadata: 336.537 s, 1220×2712, 8106 frames; каждая frame record содержит timestamp/state/resolution/path/confidence |
| R3 hierarchy/layers/states for required screens | PASS WITH UNKNOWNS | Game/Menu/Levels/Fact + settings/statistics/tutorial exports; method bodies/transitions не заявляются восстановленными |
| R4 units, palette, typography, safe-area/responsive | PASS WITH UNKNOWNS | 281 measurement rows; source pixels/video px/CSS px разделены; точный font/CanvasScaler unknown |
| R5 per-image construction and replacement plan | PASS WITH LEGAL GATE | 274 rows with sizes/alpha/borders/source; runtime 42 entries; extracted PNG caches intentionally ignored |
| R6 confirmed conventions and proposed mapping | PASS WITH UNKNOWNS | Нет утверждения о production CSV/C#; tutorial mapping отделён observed/inferred/proposed |
| R7 current comparison, severity, impact/effort | PASS WITH BEFORE GAPS | G-01…G-08, P0/P1/P2/OUT; derived metrics не выдаются за screenshots; missing before states listed |
| R8 bounded tasks, scope/non-goals/files/evidence/dependencies | PASS | 10 tasks BP-01…BP-08; each required field validated; deferred list explicit |
| R9 unknowns, contradictions, legal/provenance/live risks | PASS | UNKNOWN/BLOCKED/UNVERIFIED separated; no external gate claimed closed |
| No runtime/content/asset modifications | PASS | `git diff -- src public index.html package.json vite.config.js` empty at review time |

## Найденные и исправленные в ходе подготовки несоответствия

1. `source-inventory.json` использовал extractor error для `versionName`; исправлено на manifest-verified `7.5.0`.
2. Все 20 frame records имели одну evidence resolution, хотя 18 source frames 1220×2712 и 2 downscaled 540×960; добавлены `videoResolution` и `evidenceResolution` per frame.
3. Ранний runtime metrics v1 считал requested Fact CTA height 56 logical как actual hit zone. Проверено `drawButton`: `logicalTouchTarget` гарантирует ≥44 CSS px. Metrics v2 и G-02 исправлены, ложный CTA-gap удалён.
4. Часть runtime assets значится в manifest, но не preload-ится; `runtime-asset-inventory.csv` разделяет preload/direct use/action и не предлагает заменять мёртвые ключи вслепую.
5. В backlog не хватало явных scope/dependency/non-goal полей у нескольких задач; поля добавлены до review.

## Оставшиеся gaps до implementation

- BP-01: снять current Fact/quote 430×932 и max-row `culture-synonym-01` 360×640.
- BP-02: снять named game zones 430/596, 10-letter answer и expanded clue до правки hit areas.
- BP-03: зафиксировать Boot/Preload baseline.
- BP-07: зафиксировать expanded clue, longest modal и stress states.
- BP-04B: выбрать и документировать происхождение каждого собственного/лицензированного asset/audio; local license `UNKNOWN` не закрывается автоматически.
- Live VK/OK analytics, real devices и legal/store approval остаются внешними gates.

## Разрешённый следующий шаг

Владелец/контролёр выбирает малый implementation batch из BP-01, BP-02, BP-03, BP-04A (и при необходимости BP-05A) с явным commit scope. BP-04B зависит от стабильных размеров; BP-08 начинается только после интеграции P0/P1. T-211, T-213, payments/restore/leaderboards, 30 puzzles, production importer и pixel-perfect остаются OUT.