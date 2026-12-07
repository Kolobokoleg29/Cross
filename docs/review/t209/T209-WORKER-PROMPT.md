# T-209 — Visual / Audio / Responsive Polish

**Статус:** assignment, implementation ещё не начат.  
**Control base:** `b993304d707a0c6c8eeae7a1a92170a94e216853` или более поздний control HEAD, содержащий этот файл и `docs/review/t209/visual-comparison.md`.  
**Функциональный baseline:** принятые T-207/R-022 и T-208/R-025.  
**Референс:** локальные `reference/`, `reference/apk/selected-assets/`, `public/assets/crossword/`.  
**Обязательный анализ:** `docs/review/t209/visual-comparison.md`.

## Обязательный старт

1. Работай в своей текущей worker-ветке. Обнови её обычным fast-forward до control HEAD, содержащего это задание. Не переключайся на `main`, не создавай unrelated branches, не используй force-push/rebase.
2. Зафиксируй фактический `BASE_SHA=$(git rev-parse HEAD)`. Если обязательный анализ или baseline отсутствуют — остановись и сообщи, не восстанавливай их force-push.
3. Сделай отдельные обычные implementation commits и финальный report commit. В completion message укажи `BASE_SHA`, implementation SHA и final report HEAD.
4. Сначала воспроизведи три P0-дефекта из visual audit. Затем исправляй их. Не ограничивайся сменой цветов: tutorial-only screenshots не принимаются.

## Цель

Довести P0-путь **Home → Game → Fact/Win → Next/Home** до цельного визуального и звукового качества, близкого по языку к референсу, и корректно работающего на мобильных и desktop viewport. При этом функциональное поведение, контент, сохранения, прогрессия и экономика должны остаться прежними.

Визуальный ориентир — светлый sprite-based интерфейс референса, а не текущая тёмная панельная оболочка. Не требуется побайтовое копирование Unity UI; важны иерархия, читаемость, размеры, состояния и отсутствие layout-дефектов.

## Жёстко заморожено

Нельзя менять без отдельного явного разрешения:

- `src/data/crossword-content.json`, tutorial/production answers, `quoteCells`, `line`, `fixed`, `symbol`, `order`, `id`, `reward`;
- `QuotePuzzleModel`, `QuoteContentValidator`, completion/save/economy transaction semantics;
- stable-ID loading, lock/route guards, progression/current/next semantics;
- schema v1, старые saves, replay `0`, tutorial reward `0`, inventory `3/1/0`;
- exact Fact heading `Поздравляем!`, next-by-order, final no-next, all-completed replay;
- 50/50 on-screen/physical keyboard guards, transactional inventory consumption, idempotent confirmed rewards;
- честную обработку ads: close/failure/unavailable не дают награду; live partner ad playback этим заданием не доказывается.

Разрешены presentation/view-model helpers, responsive layout helpers, assets, audio wiring, scene/component refactor. Если кажется, что для UI нужно изменить frozen model/content/repository — остановись и опиши проблему вместо изменения.

## 1. Foundation и asset pass

- Ввести единые design tokens: светлый фон, поверхности, text/muted, primary, success, error, warning, selection, outlines, shadows, spacing, radii, typography.
- Подключить bundled Cyrillic-compatible font с normal/bold; системный fallback не должен ломать раскладку. Не использовать внешние font/CDN requests.
- Заменить системные emoji `⚙`, `🔒`, `◈` и разнородные символы на единые локальные icons/sprites. Текст может дублировать состояние для доступности.
- Использовать уже имеющиеся `public/assets/crossword/`: cell states, phrase panels/shadows, keyboard keys, buttons, Hint, FiftyFifty, Coin, Lock, home/settings/backspace и другие подходящие assets. При необходимости можно копировать недостающие из `reference/apk/selected-assets/` с записью источника.
- Preload всех реально используемых assets через crossword preload. Сохранить vector/text fallback при ошибке optional asset; не должно быть failed external requests или page/console errors.
- Унифицировать `drawPanel`, `drawButton`, icon button, pill, modal и state styles. Убрать дублирование почти одинаковых Graphics-стилей, где это безопасно.

## 2. Responsive system — P0

- Устранить текущий режим 360×640, где игровая область становится около 288 px шириной с полосами около 36 px по бокам.
- Использовать доступный viewport/container, safe area и разумные breakpoints; не полагаться только на пропорциональное уменьшение фиксированного холста 610×1356.
- Сохранить portrait layout, но перестраивать quote/answers/clue/help/keyboard/CTA по доступной высоте. Не допускать horizontal clipping, наложения панелей и недоступных controls.
- Критичные touch targets — ориентир **не менее 44×44 CSS px** на мобильном viewport. Учитывать DPR backing store и `configureCrosswordCamera`, не ломая input coordinates.
- Проверить как минимум:
  - 360×640;
  - 390×844;
  - 596×1280;
  - desktop portrait 1440×1000;
  - DPR 2.
- Если платформа передаёт узкий/короткий контейнер, интерфейс должен оставаться управляемым; не скрывать обязательную навигацию или игровые действия.

## 3. Game / Quote / Answers / Keyboard — P0

### Quote

- Исправить `QuoteView` для фактических production `quoteCells`: semantic lines могут содержать 24–40+ элементов и не помещаются в одну строку.
- Делать visual wrap по словам/fixed spaces/punctuation; при отсутствии безопасной границы — по ограниченному числу cells. Сохранить исходный порядок, fixed values, symbols и reveal state.
- Не менять `buildQuoteRows` model semantics ради скрытия проблемы; можно добавить отдельный presentation wrapping helper.
- Проверить, что 2–6+ визуальных строк не перекрывают header, panel, answers или соседние controls.

### Answers

- Убрать безусловный `rows.slice(0, 4)`.
- Реализовать scroll или pagination для всех ответов; выбранный ответ должен автоматически становиться видимым после выбора/клавиатурного перехода.
- Показывать completed/current/selected/locked/revealed/wrong/correct состояния и общий прогресс, не требуя от пользователя угадывать скрытые строки.
- Длинные clues не должны ломать row height или перекрывать cells.

### Clue / help

- Убрать лишнее полное дублирование clue между answer row и `CluePanel`, если это улучшает компоновку. Mode label (`Вопрос`, `Загадка`, compose groups) сохранить.
- Hint/Review/50-50 сделать заметными instrument controls с icons и реальными counters, сохранив их guards и transactional behavior.
- Distinct lock visuals single/double/question/doubleQuestion не должны слиться.

### Keyboard

- Увеличить клавиши и вертикальный ритм; использовать near-square key sprites и pressed/disabled/correct/wrong/locked states.
- Увеличить touch zones и buttons `Удалить`, `Дальше`, `Скрыть`, сохранив physical keyboard behavior и запрет disabled 50/50 letters.
- Скрытая клавиатура должна оставлять понятный способ вернуть её и не блокировать desktop physical input.

## 4. Home

- Сохранить реальное play/continue/replay, выбор любого unlocked пазла, locked guard, `Решено N из 13`, coins, hints, reviews и settings.
- Сделать заметные brand/hero, selected puzzle card и primary CTA. Использовать `logo`, `MenuBaseBackground`, `start_game_icon`/`play_icon`, `Coin`, `settings_button_icon`, если они подходят по компоновке.
- Список пазлов сделать вторичной областью; все 13 должны быть доступны через scroll/pagination при нехватке места.
- Текущий saved attempt имеет приоритет над stale Home selection; label `Продолжить` определяется фактическим attempt.
- Completed puzzle показывает `Повторить` и запускает чистую попытку без reward farming.
- Не добавлять fake shop/daily/leaderboard/stats/lives buttons.

## 5. Fact / Win

- Сохранить exact `Поздравляем!`, puzzle/topic, фактическую reward, `fact.title`, `fact.text`, `completionText`, `Вопросы и ответы`.
- Построить понятную последовательность: **результат → разбор вопросов/ответов → интересный факт → CTA**. Допустима адаптация, если весь контент остаётся доступен.
- Использовать `Coin` и reward visual. Replay `0` должен выглядеть нейтрально, например «Повторное прохождение · без награды», а не как celebratory `+0`.
- Длинные fact/completion/clues всех 13 пазлов должны помещаться; разбор можно прокручивать.
- CTA labels и navigation остаются: `Далее`, `Следующая тема`, `К списку пазлов`; replay/next/double-tap semantics не меняются.
- Добавить сдержанную success/reward animation только при `reducedMotion=false`.

## 6. Feedback / Settings / Motion

- Сделать единый modal component для help/review/acquisition/settings/info:
  - различимые success/error/hint/review/ad icons;
  - primary/secondary action;
  - корректный word wrap и scroll для длинного текста;
  - крупные close/action targets;
  - блокировка underlying input и double-tap guard.
- Settings: понятные switch controls для `sound`, `music`, `reducedMotion`; значения сохраняются через существующий repository и работают после refresh.
- Unavailable ads по-прежнему честно сообщает о недоступности; нельзя показывать работающую покупку/магазин.
- Pressed/hover/selection/modal transitions должны быть короткими и не задерживать input. `reducedMotion=true` отключает/упрощает декоративные анимации.

## 7. Audio pass

Использовать уже имеющиеся локальные assets, если их качество подходит:

- `tile_select.wav` — выбор клетки/лёгкий UI;
- `word_success.wav` — корректно завершённый ответ;
- `error.wav` — wrong/review error;
- `victory.wav` — completion;
- `coin.wav` — первый coin reward;
- `bgm_theme.ogg` — необязательная фоновая музыка.

Требования:

- Загрузить audio в crossword flow; не полагаться на legacy `PreloadScene`.
- Запускать звук только по реальным игровым событиям, а не на каждом `renderFromModel()`.
- `sound` и `music` работают независимо; `sound=false` не глушит музыку, `music=false` не глушит SFX.
- Музыка начинается только после user gesture и разрешённой настройке; корректно pause/resume при visibility/scene lifecycle. Autoplay rejection не должен давать unhandled rejection/console error.
- Повторный ввод, refresh, replay и переходы не создают дублирующиеся music instances/listeners.
- Нет внешних audio requests. Если какой-то asset не подходит, зафиксировать это и использовать другой локальный/тихий fallback, не имитировать работающий звук.

## 8. Обязательные tests/evidence

### Автоматические проверки

- Добавить pure/layout tests для quote wrapping на **всех 13 пазлах**, включая `culture-synonym-01` и `nature-synonym-01`.
- Добавить tests для answer scroll/pagination/selected visibility; все 87 answers должны оставаться доступны.
- Добавить responsive/layout tests на отсутствие negative/outside bounds для критичных зон.
- Добавить audio routing/settings tests: independent sound/music, no duplicate playback, reduced motion.
- Сохранить и при необходимости обновить scene tests, не ослабляя T-205…T-208 behavior assertions.

Полный набор:

```bash
npm ci
npm test
npm run validate:levels
npm run build:all
git diff --check
```

Также production fixture-isolation scans. Все команды должны завершиться успешно; точное число тестов указать в отчёте.

### Browser / visual evidence

Сохранить в `docs/review/t209/evidence/`:

- Home initial, resume, replay, complete, settings — минимум 390×844;
- Home/Game/Fact на 360×640 и 596×1280;
- desktop portrait 1440×1000 и DPR2 probe;
- tutorial Game;
- `culture-synonym-01` — длинная цитата;
- `nature-synonym-01` — 9 ответов и доступность последних строк;
- compose mode и mode tutorial;
- lock kinds, wrong/correct/revealed/hint/50-50 states;
- keyboard hidden/physical input;
- help/review/acquisition modals, включая unavailable ads;
- Fact first completion, replay zero, final no-next, all-completed replay;
- WebM полного пути Home → Game → Fact → Next и отдельный responsive/audio settings probe;
- JSON с base/implementation/final HEAD, viewport, puzzleId, console/page/request errors и результатами audio toggles.

Page errors, uncaught exceptions, failed/external requests — `0`. Если headless browser не может подтвердить слышимый звук, это нужно честно указать; но routing, settings и отсутствие ошибок должны быть проверены.

## 9. Report

Создать `docs/review/t209/T209-WORKER-REPORT.md`:

- BASE_SHA, implementation SHA, final report HEAD;
- список изменённых зон и design decisions;
- как именно устранены три P0 из visual audit;
- точные команды и результаты;
- таблица viewport/puzzle/state evidence;
- audio event map и ограничения проверки;
- asset/source/license notes;
- подтверждение unchanged content/model/economy/schema;
- known gaps без скрытия; отдельно указать, что live partner ads не проверялись, если это остаётся правдой.

## Запрещено

T-210 shop/SKU/IAP/daily/statistics, T-211 lives/quests/free timers, T-212 release hardening/dependency upgrade; изменение production-контента ради UI; fake buttons/rewards; прямые SDK/localStorage из сцен; внешние assets/audio/fonts; force-push/rebase; unrelated refactor; скрытие ошибок через отключение тестов.

## Критерий приёмки controller

T-209 принимается только если одновременно:

1. устранены quote overflow, скрытые answers и 360×640 letterbox/мелкие targets;
2. все 13 production-пазлов визуально управляемы, а не только tutorial;
3. Home/Game/Fact/Settings/Modals образуют единый светлый responsive UI;
4. audio settings/event routing реально работают и не создают ошибок;
5. T-205…T-208 regression, tests, validator, fixture isolation и все четыре builds проходят;
6. evidence позволяет независимо проверить functional и visual результат.