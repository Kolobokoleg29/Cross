# Активное задание T-206A — Runtime for four clue modes and embedded tutorial

**Статус:** 📌 assigned (R-017). T-201…T-205 accepted; T-205 интегрирован как R-016. Worker реализует только runtime четырёх режимов, embedded tutorial, first-use mode cards и явный dev-доступ к fixtures. T-206B/T-207+ не начинать.

## Обязательный старт

1. Fast-forward `arena/b13eadef-cross` на новый control HEAD, содержащий R-016/R-017 и T-205 merge `ccfa607fff50fdb28b860bff8b0bb5fa2887db72`. Force-push запрещён.
2. Убедиться, что `QuotePuzzleModel.js`, `crossword-content.json`, validator и T-205 save/economy semantics остаются принятыми. Если обнаружен их дефект — остановиться и сообщить контролёру, не исправлять внутри T-206A.
3. Реализация — новым обычным commit от control HEAD. Локальные старые документы, `.gitignore`, dist и несвязанные изменения не включать.

## Главное ограничение

**Не придумывать сканворды, пересечения, новые правила ввода, production-пазлы или progression.** Четыре режима меняют presentation/loader, но используют один accepted `QuotePuzzleModel`. Неизвестную механику не додумывать: задать вопрос контролёру.

## Цель

- Runtime loader/normalizer для `definition`, `synonym`, `antonym`, `compose`; `unknown`/`standard` безопасно нормализуются в `definition` с dev log.
- Точный embedded `tutorial_ru` остаётся production default.
- Type-specific clue presentation и first-use cards используют тексты референса; карточка показывается один раз на режим и не блокирует игру навсегда.
- Все 10 dev fixtures доступны только по явному dev flag, проходимы через существующий model/UI и не попадают в production progression/bundle.
- Compose использует обычную ЙЦУКЕН-клавиатуру, не drag-and-drop.

## 1. Runtime loader/normalizer

- Добавить чистый runtime loader, например `src/data/crossword-runtime-content.js` или эквивалент.
- Production path: `getPuzzleById('tutorial_ru')`; не копировать ответы/цитату в код сцены.
- Нормализовать `mode` пазла и `type` ответов: `standard` и неизвестные значения → `definition`, dev warning/log один раз на значение. Не мутировать исходный JSON. Сохранить `composeGroups`, `locks`, `quoteCells.line` и другой presentation metadata.
- Проверять загружаемый пазл существующим `QuoteContentValidator`; не ослаблять production validation. Для dev fixture передавать `allowDevFixtures: true` только под `import.meta.env.DEV`.
- Явный dev flag: например `?devPuzzle=dev-compose-01`. Точный формат worker документирует. В production query игнорируется, dev JSON/answers не должны попадать в production bundle/progression.
- Неизвестный/недоступный dev id: безопасный fallback на `tutorial_ru` с dev warning, без white screen. Dev attempts/saves keyed by puzzleId через T-205 repository; tutorial state не затирать.

## 2. Type-specific presentation

- `CluePanel`/view-model:
  - `definition`/`synonym`/`antonym` → `Вопрос:`;
  - `compose` → `Загадка:` и видимые `composeGroups`;
  - `standard`/unknown после нормализации выглядят как definition, без fallback-warning на каждом render.
- Добавить mode title/hint card view model без expected answer. Тексты брать из `reference/apk/localization-relevant.tsv`, не сочинять новые:

| Mode | Ключи |
|---|---|
| definition | `regular_title`, `regular_tip_1`, `regular_tip_2` |
| synonym | `synonyms_title`, `synonyms_tip_1`, `synonyms_tip_2` |
| antonym | `antonyms_title`, `antonyms_tip_1`, `antonyms_tip_2` |
| compose | `compose_3_title` / `compose_4_title`, `compose_4_tip_1`, `compose_3_tip_2` / `compose_4_tip_2` |

- Для compose 3+3 использовать `compose_3_title` и `compose_3_tip_2`; для 4+4 — `compose_4_title` и `compose_4_tip_2`. Для иной формы групп не выдумывать пример: показать `compose_4_tip_1`, heading `Загадка:` и сами groups.
- HTML `<b>` из локализации не выводить буквально: допустим plain text или styled spans. Слова/примеры не переписывать. Не добавлять внешние URL.
- Long clue expand/collapse, responsive layout и отсутствие expected answers в DOM/accessibility/save сохранить.

## 3. First-use tutorial cards

- При первом входе в режим показывать карточку с title/tips из таблицы. Это mode-specific first-use, не новый onboarding с выдуманными шагами.
- У карточки есть явная кнопка `Понятно`. Пока она открыта, активен только её close; Back остаётся рабочим. После close обычный input сразу доступен. Нельзя оставлять постоянную блокировку ввода.
- Факт закрытия сохранять в cross profile, не в `QuotePuzzleModel` и не через прямой `localStorage`. Допустимо обратносуместимое поле вроде `modeTutorials: { definition: true, ... }` и методы repository.
- Закрытие одного режима не помечает остальные. Refresh/re-entry после close не показывает карточку повторно; refresh до close может показать её снова.
- Tutorial completion/replay T-205 не ломать: reward/attempt/completion остаются прежними. Dev fixtures не должны менять production tutorial completion или production progression.

## Разрешённые изменения

- Новый runtime loader/normalizer и его тесты.
- `src/data/crossword-content.js` — только безопасные exports/loader integration без изменения embedded tutorial.
- `CrosswordGameScene`, `CluePanel`, `crosswordUiViewModels` и новые UI/card components.
- `CrosswordProgressRepository` — только обратносуместимое хранение first-use flags; существующие T-205 contracts/idempotency не ослаблять.
- Новые tests и T-206A report/evidence docs.

## Запрещено

- Менять `QuotePuzzleModel.js`, model rules, `crossword-content.json`, validator rules, licenses, accepted T-203/T-204/T-205 behavior.
- Production puzzles, progression/unlock/Fact/Win/Next, hint/review/50-50 UI/acquisition, shop/IAP/rewarded, lives/daily/settings UI.
- Dev fixtures в production progression, per-level hardcode ответов, runtime-generated content, network loaders, external URLs.
- Scanword grids/intersections/new compose drag-and-drop rules.
- `oncePerPuzzle()`.

## Обязательные тесты

1. Loader: все 4 modes; `standard` и unknown → definition с log; source object не мутируется; invalid/unknown id safe fallback.
2. Все 10 valid dev fixtures проходят validator с `allowDevFixtures` только в DEV; model autoplay завершает каждый. Production `getOrderedPuzzles()`/`getContentStats()` их не включает.
3. Dev flag: разрешённый fixture открывается по документированному query; production build не содержит dev fixture ids/answer payload и игнорирует query.
4. Clue view models: labels `Вопрос:`/`Загадка:`, compose groups, exact mode card source mapping, long clue expansion, unknown fallback.
5. First-use: card once per mode; close enables input; refresh after close не повторяет; per-mode independence; persistence через repository.
6. Tutorial: exact `tutorial_ru`, save/resume/completion/replay T-205 unchanged; dev fixture не затирает tutorial attempt/completion.
7. Static boundaries: model import-free; no expected answers in UI/save before reveal; no direct localStorage/SDK/cloud/network in scene/card.
8. Existing 92 tests, validator, builds, high-DPI and repeated navigation remain green.

## Команды worker

```bash
npm ci
npm test
npm run validate:levels
npm run build:all
git diff --check
```

Дополнительно production build проверить на отсутствие dev fixture ids/answers. Не повторять полную T-204 video matrix без необходимости.

## Browser evidence

- Dev server без page/console errors и external/SEVEREX requests.
- Production tutorial: definition card first-use → close → input works → refresh no repeat; save/resume/completion T-205 not regressed.
- Каждый из 4 режимов открыть по documented dev flag, показать соответствующую card/clue/compose groups и пройти fixture через UI/model-backed flow до `levelComplete`.
- Screenshots минимум 390×844 для 4 modes, 360×640 и desktop для card/layout; один короткий WebM first-use/close/replay persistence достаточно.
- Page text/accessibility/raw save не содержат unrevealed expected answers. Evidence и machine-readable JSON приложить в `docs/review/t206a/evidence/`.

## Отчёт worker

Task T-206A, base/worker SHA, changed files, loader/normalization design, exact dev flag, mode card source keys and persistence, список model operations, tests/commands results, fixtures, known gaps. Отдельно подтвердить:

- `QuotePuzzleModel.js`, content и validator не изменены;
- production tutorial точен, dev fixtures не попадают в production bundle/progression;
- first-use cards не блокируют игру после close и сохраняются через repository;
- compose использует keyboard, новых правил нет;
- T-206B/T-207+/production progression не начаты;
- report/evidence приложены.

## Контролёрская приёмка

Контролёр независимо проверит ancestry/full diff, tests/validator/builds, loader/normalization, dev-only isolation, all four mode flows, first-use persistence, tutorial save/resume regression, compose input, page/save privacy and console/network. Полная T-204 responsive/video matrix повторно не требуется без изменений UI layout. Только после `accepted` назначается следующая задача.
