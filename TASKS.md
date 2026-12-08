# Бэклог worker — воспроизведение Crostic/Cross

Формат: **P0** — первый offline playable; **P1** — retention/монетизация; **P2** — online/growth. Статусы: 🔲 backlog · 📋 готово к назначению · 📌 assigned · 🔄 worker · 🔍 review · ✅ accepted · ⛔ blocked.

**Источник требований:** `REFERENCE_ANALYSIS.md` + `GAME_SPEC.md` версии 2.0. Старые черновые утверждения о 20 JSON-уровнях, версии `1.75.4`, ролике `10:51` и пересекающемся кроссворде недействительны.

**Исполнитель:** worker, `arena/b13eadef-cross`. **Контролёр:** `arena/ff832f70-cross`. **Роль:** контролёр не пишет реализацию и не принимает код без commit/проверки. Текущая готовность и точки интеграции — в `PROJECT_AUDIT.md`; активное задание — в `WORKER_BRIEF.md`.

**База для worker:** создать/обновить `arena/b13eadef-cross` от последнего `origin/arena/ff832f70-cross`, который содержит `PROJECT_AUDIT.md` и `WORKER_BRIEF.md`. Нельзя стартовать от `main` напрямую: там нет платформенного слоя и материалов/спецификаций.

## Правила работы

1. Контролёр назначает одну задачу. Worker реализует только её scope в `arena/b13eadef-cross`.
2. Worker коммитит с `T-XXX`, base SHA, списком изменений, командами/результатами, screenshots/video, known gaps и asset/license notes.
3. Контролёр читает diff, независимо запускает tests/build/runtime, пишет `REVIEW_LOG.md`: `accepted` или `changes_requested`.
4. До `accepted` зависимая задача не начинается. После `changes_requested` worker исправляет тот же T-XXX, не открывая следующий.
5. Merge/push в control branch выполняет контролёр. Worker не меняет контрольные критерии под свою реализацию.
6. Один отчёт «готово» без SHA, запуска и доказательств не принимается.
7. APK/MP4/RAR/`.so`/полные extracted assets не коммитятся. Только необходимые runtime assets с provenance.

## Текущее назначение

- **T-201 — ✅ accepted** по R-004 (worker commit `07a0b825b2f6448dcf7a5a3d319b2e72600c8b04`) и интегрирован в control history по R-006. Это принятый foundation, не готовая игра.
- **T-202 — ✅ accepted (R-009).** Worker commit `520fad8833e5729e6e64a5b1bd3493ed78265d70` интегрирован в control merge commit `3b509ae4875476c6d6568eadd61d03ae9cba4365`. High-DPI и restart-safe navigation независимо подтверждены.
- **T-203 — ✅ accepted (R-012).** Worker commit `8ad8dd5d2a16118580269af2c09e8b5d1791dcb6`, R-011 correction `fc02cb253170b501aa2a4479ce24754b35b3fb56`; интегрирован в control merge `885dc027ec49b23d7b65e95cdc0a09d2cae71c71`. Чистая модель + 23 model tests, полный suite 63/63. Evidence: `docs/review/t203-controller-r012.json`.
- **T-204 — ✅ accepted (R-014).** Worker implementation `b04ed92392cc10b955f0975475cac0c0c1fe68cb`, report `2c67709fbbf458a8eedb6312c08ea71ee01690f3`; интегрирован в control merge `d77426febead5295ab0f106e410bac57d5c5e7f6`. QuoteView, AnswerRowsView, CluePanel и CyrillicKeyboard; independent browser touch/mouse tutorial, 76/76 tests. Evidence: `docs/review/t204-controller-r014.json`.
- **T-205 — ✅ accepted (R-016).** Worker implementation/evidence `59e1716148b695b46db51485f975281c02951fe2`, report/HEAD `b0107a2f6c02fb0a830b1ac6663c0fb73fbba3a3`; интегрирован в control merge `ccfa607fff50fdb28b860bff8b0bb5fa2887db72`. CrosswordProgressRepository, EconomyService, точный resume, lifecycle flush, completion/restart и corrupt/quota/two-tab policy независимо подтверждены; 92/92 tests. Evidence: `docs/review/t205-controller-r016.json`.
- **T-206A — ✅ accepted (R-017).** Worker implementation `02843a9e5a12f5ddc70e8cc1ee3abfa3e452cc3f`, report/HEAD `01af1a0702dfe148fc6981f99f5ec281c6313578`; интегрирован в control merge `ee3dcff7521c553f85e4406e4bc024b6bb6ecf18`. Четыре runtime modes, exact tutorial, dev-only fixtures, first-use persistence, compose keyboard, independent browser/video evidence подтверждены; 100/100 tests. Evidence: `docs/review/t206a/controller-r017.json`.
- **T-206B — ✅ accepted (R-019).** Worker implementation `de006204c22efa719997c92e83bd6ad05477165e`, report/HEAD `1b7c5080edb15cf04f24232ea0bfb7633716fd9e`; интегрирован в control merge `fd5b0d06d758d28b00747b71be309b77b2b4ceff`. Exact tutorial + 12 authored production puzzles, quotas 4/3/3/2, orders 1–12, four topics, 13/87 production answers, editorial review и independent 146/146 content audit/autoplay подтверждены; 104/104 tests. Evidence: `docs/review/t206b/controller-r019.json`.
- **Сканворды не выдумываем.** Запрещены классические перекрёстные сетки, пересечения слов и новые неподтверждённые правила. Открытые интернет-источники можно использовать как референс при необходимости, с фиксацией источника/условий использования; работяга не уходит в интернет-поиск без запроса контролёра.
- **T-207 — ✅ accepted (R-022).** Worker implementation `69b85c14283382714bcd52f4274570ca72b4ff4e`, report/HEAD `69de0794b03db9542bc78f77ae205f33e6b98a46`; интегрирован в control merge `4b47244653217d648ada3be189af7dd01467a539`. Исправления 50/50 disabled precedence, BasePlatformAdapter fake reward и review pluralization независимо проверены; 116/116 tests, validator 13/87, build:all и targeted browser PASS. Evidence: `docs/review/t207/controller-r022.json`.
- **T-208 — ✅ accepted (R-025).** R-024 correction implementation `841be5bf6eb69b1f2777544e92265371072d8922`, final report/HEAD `a63f59fc79b041f17422ebfbbdacf69c37c27cc0`. Home resume/Continue, exact `Поздравляем!` heading и immediate next-by-order независимо проверены; 125/125 tests, validator/build:all/fixture scans PASS. Evidence: `docs/review/t208/controller-r025.json`.
- **T-209 — ✅ accepted (R-027).** R-026 correction implementation `4beaef27107f0361b829f1984faa9a3d6ac8f23b`, final report/HEAD `ff59fddf5f7105a2d969e6367ff3d8eface5b7d1`; интегрирован control merge `7b495e226c114783447b44be826225f76493ccf1`. Реальные wheel до/от 106 px, 44+ CSS px targets на 360×640/390×844/DPR2, pointer taps, 9-answer/long-answer pagination независимо подтверждены; 140/140 tests, validator/build:all/fixture scans PASS. Evidence: `docs/review/t209/controller-r027.json`.
- **T-212 — ✅ accepted (R-029).** Correction base `3818d1ac0044aadb6ca94d9f9c99d67075ccfb76`, implementations `af09194573f7e9da3bb8d47d52a70e8b43d1dcea` + `eceed90f47081634f742fdb2709d24c1ca0ddb13`, final HEAD `317eb2783646124f24f93d353173581c1d5b0622`; integrated merge `546409e9a376aaaaeabfd459c120b8f441bdf857`. Vary-bearing offline refresh/offline gameplay и negative control независимо подтверждены; **M-CROSS-1 закрыт**. Evidence: `docs/review/t212/controller-r029.json`.
- **T-210 — 📌 assigned.** Daily levels, statistics, shop и rewarded economy. Control base `a039ad363dc74c7fc62a849381fbf095b1a018f2`; prompt: `docs/review/t210/T210-WORKER-PROMPT.md`. T-211 не начинать до отдельного назначения после принятия T-210.
- **T-103 / T-104** остаются заблокированы HTTPS, кабинетами, юридическими данными и backend; не смешивать с игровым P0.
- Использование extracted assets в публичном релизе требует отдельного legal approval; прототип обязан держать их заменяемыми.

---

# P0 — первый playable

## T-201 — Evidence contract, tutorial fixture, content schema/validator

**Зависимости:** control HEAD с аудитом. **Приоритет:** P0. **Статус:** ✅ accepted (R-004).

Сделать:

- [x] Добавить тестовую инфраструктуру: `vitest` как devDependency (совместимый с Vite 5), `npm test`, `npm run test:watch`; в `package.json` добавить `"type": "module"`. Разрешено снять `package-lock.json` с ignore и закоммитить lockfile для воспроизводимости.
- [x] Добавить `scripts/validate-crossword-content.mjs` и npm script `validate:levels`; команды обязаны работать без браузера и Phaser.
- [x] Создать чистый `src/game/QuoteContentValidator.js`, schema/loader для `src/data/crossword-content.json`; формат/правила — `GAME_SPEC.md` §5 + `PROJECT_AUDIT.md` §6.
- [x] Создать `src/data/crossword-content.json` с точным `tutorial_ru` из `reference/apk/tutorial-content-ru.json`: цитата `правила игры`, 4 Q/A, сообщение завершения. Tutorial reward = 0 (наше решение), source = embedded tutorial.
- [x] Реализовать явный числовой symbol map. Для tutorial использовать карту из `REFERENCE_ANALYSIS.md`; validator должен доказать `answers ↔ quote`.
- [x] Добавить test fixtures для 4 типов: definition, synonym, antonym, compose; минимум 2 кейса каждого типа, включая `ИНОВ + РДАГ = ВИНОГРАД` и `АБА + РЖУ = АБАЖУР`. Fixtures лежат в `tests/fixtures/`, не в production progression.
- [x] Добавить `tests/content-validator.test.js`: duplicate IDs, unknown symbol, code→different letters, letter→different codes, missing quote cells, normalization `Ё/Е` и post-normalization conflict, compose multiset, invalid locks, autoplay all puzzles.
- [x] Добавить `src/data/crossword-assets.js` и `public/assets/crossword/manifest.json`: whitelist нейтральных UI-источников из `reference/apk/selected-assets/`, SHA/provenance/license status; скопировать только реально нужные P0 assets. Логотипы/фактовые иллюстрации референса не копировать.
- [x] `docs/CONTENT_IMPORT.md`: что извлечено из APK, что отсутствует, authored content plan, количество пазлов/ответов/символов, известные ограничения.
- [x] Удалить/исправить старые ссылки и скрипты, предполагающие `reference/apk/streaming-assets/levels/`; не создавать converter для несуществующих файлов.

**Критерии приёмки:**

1. `npm test` и `npm run validate:levels` проходят без браузера/Phaser, в том числе из clean install по инструкции worker.
2. Tutorial полностью совпадает с embedded источником по вопросам/ответам/цитате/завершению; autoplay завершает его; tutorial reward = 0.
3. Validator ловит все перечисленные ошибки и не пропускает конфликт `code → letter` или `letter → code`.
4. `compose` проверяет multiset, а не только длину.
5. В runtime content нет network URLs, Unity binaries, RAR, APK/MP4, `fact.source` отсутствует только у явно dev fixtures.
6. Asset manifest не ссылается на несуществующие файлы; initial assets не превышают бюджет; у каждого `licenseStatus: reference-only-unverified`.
7. Документация явно говорит: production уровней в XAPK нет, 12+ пазлов будут authored/licensed.
8. Нет изменений в `src/scenes`, `src/components`, `src/platform`, старой экономике или UI. Это foundation, не реализация игры.

**Уточнение:** tutorial использует все коды 1–8; `В=4` присутствует в `ПРАВИЛА`. Неиспользуемый код ответа в production отклоняется, dev-only исключение `allowUnusedSymbols` сохраняется только для явно dev fixtures. `Ё` нормализуется в `Е`; отдельные `Е/Ё` коды после нормализации считаются конфликтом.

**Ожидаемый результат:** content foundation, без UI и без попытки клонировать сеть референса.

---

## T-202 — Portrait shell and new scene graph

**Зависимости:** accepted T-201. **Приоритет:** P0. **Статус:** ✅ accepted (R-009).

Сделать:

- [x] Перевести игру на логический portrait canvas 610×1356, `FIT`, autoCenter, high-DPI, touch/mouse; ориентация не должна ломать state.
- [x] Ввести `CrosswordBootScene`, `CrosswordPreloadScene`, `CrosswordHomeScene`, `CrosswordGameScene`, `CrosswordFactScene`; зарегистрировать только их в `src/main.js`. Старые сцены не удалять, но не регистрировать/не импортировать в новый flow.
- [x] `CrosswordBootScene`: инициализация platform/audio с timeout и offline fallback; не создавать `DailyQuestsManager`, не запускать старую migration/daily UI. Платформенные адаптеры получают legacy repos только для совместимости, cross save вводится в T-205.
- [x] `CrosswordPreloadScene`: только whitelist новых crossword assets, без 6 dictionary JSON, WordWheel и старого UI. `notifyReady()` вызвать один раз после готовности Home.
- [x] Boot/Preload: собственное нейтральное название `Word Cross`, progress, offline-safe asset loading, audio unlock after gesture.
- [x] Home показывает tutorial/play и только реально доступные кнопки. Continue/inventory/settings counters до появления cross save (T-205/T-208) не показывать как работающие. Основной CTA не является заглушкой; до T-204 он открывает shell игровой сцены.
- [x] Layout constants для topbar/quote/answers/clue/keyboard/actions, без разбросанных magic numbers.
- [x] Старые Menu/Map/Game/WordWheel/VictoryModal/BonusChest не должны запускаться. Исключить их из активного preload и scene flow.
- [x] Controlled fallback при отсутствующем optional asset/SDK; без бесконечного loader.

**Критерии приёмки:**

1. `npm run dev -- --host 0.0.0.0` на порту 3000 доходит до Home без console errors.
2. 360×640, 390×844, 596×1280 и desktop portrait не имеют clipping/overlap; desktop показывает portrait frame.
3. `npm run build:web`, `build:vk`, `build:ok`, `build:yandex`, `build:all` проходят.
4. При заблокированном SDK/сети Home остаётся доступен; игровой CTA не требует SDK. Полная играбельность tutorial проверяется в T-204/T-206A, а не в этой задаче.
5. В player flow нет старого WordWheel/rebus/map/chests и внешних SEVEREX calls.

---

## T-203 — Pure QuotePuzzleModel + unit tests

**Зависимости:** accepted T-201/T-202 (можно параллелить UI после API freeze). **Приоритет:** P0. **Статус:** ✅ accepted (R-012). Worker `8ad8dd5`, correction `fc02cb2`, control merge `885dc02`. Все R-011 defects закрыты; tests 63/63, validator 11/11, builds all pass.

**Ограничение:** не придумывать сканворды, перекрёстные сетки, пересечения слов или неподтверждённые правила. Ядро — quote-decoding по спецификации. Открытые интернет-источники разрешены как референс/основа собственных материалов только с фиксацией источника и условий использования; при неоднозначности — вопрос контролёру, не импровизация. Подробности: `GAME_SPEC.md` §6.0.

Сделать:

- [x] `src/game/QuotePuzzleModel.js` без Phaser/DOM/platform imports.
- [x] Реализовать ответы, symbol map, quote cells, selection/caret, input/backspace, correct/wrong, reveal, locks, review, 50/50, completion, serialize/restore.
- [x] Возвращать changed cells/quote/completed answers/errors из каждой операции; UI не дублирует правила.
- [x] `single/double/question/doubleQuestion` locks по правилам соседних правильных букв.
- [x] Revealed/locked cells защищены от перезаписи; unlock persists.
- [x] Vitest tests (настроен в T-201), одна команда `npm test`; модель не импортирует `repositories/index.js`, Phaser, SDK, storage.

**Обязательные тесты:**

1. Tutorial: каждая правильная буква открывает все соответствующие quote positions; полный правильный ввод завершает пазл.
2. Один код не может означать разные буквы; conflicting fixture вызывает понятную ошибку.
3. Wrong input не открывает цитату, correct state появляется только после исправления.
4. Caret skip revealed/locked; backspace не выходит за границы; конец ответа переходит к следующему незавершённому.
5. Hint раскрывает одну букву, последняя hint-буква завершает ответ/пазл.
6. Review различает errors/clean и возвращает все wrong positions; clean не обвиняет игрока.
7. 50/50 не отключает обязательные буквы и не применяется дважды.
8. Single/double/question locks открываются только при правильных соседях; unlock survives restore.
9. Serialize/restore восстанавливает cells, quote, selection, mistakes, locks, 50/50; нет functions/Phaser refs.
10. Autoplay валидного fixture всегда достигает `levelComplete=true`.

---

## T-204 — Quote view, answer rows, Cyrillic keyboard

**Зависимости:** accepted T-203. **Приоритет:** P0. **Статус:** ✅ accepted (R-014). Worker `b04ed92`, report `2c67709`, control merge `d77426f`. Независимо подтверждены tutorial touch/mouse, wrong/correction/backspace/next/completion, physical keyboard, responsive viewports, 5+5 navigation cycles, one active scene, `notifyReadyCount = 1`, отсутствие ответов в page text/accessibility и 0 console/network/SEVEREX errors. Evidence: `docs/review/t204-controller-r014.json`.

Сделать:

- [ ] `QuoteView`: quoteCells с числами/буквами, fixed punctuation, revealed/locked states, адаптивные строки.
- [ ] `AnswerRowsView`: вопросы/ответы/индексы, selected answer/caret, wrong/correct/revealed/locked visual states.
- [ ] `CyrillicKeyboard`: полная ЙЦУКЕН, backspace, enter/next, hide, correct/wrong/disabled/locked states; touch без double events.
- [ ] Clue panel `Вопрос:`/`Загадка:`; compose groups; long clue expand/adaptive size.
- [ ] Physical keyboard mapping для desktop; input disabled when modal open.
- [ ] Подключить UI только к операциям модели; selected answer/letter и quote update синхронны.
- [ ] Sound hooks optional/no null crash. Использовать новые crossword assets, не wheel/wood.

**Критерии приёмки:**

1. Tutorial можно пройти касаниями: выбрать ответ, ввести буквы, увидеть открытие цитаты, завершить.
2. Wrong letter красная/с рамкой; после исправления не остаётся error state. Quote не открывается от wrong letter.
3. Backspace, tap filled cell, end-of-answer, next answer работают по модели.
4. Locked/revealed cells визуально отличимы и не редактируются.
5. Клавиши не перекрываются на 360×640; long clue не закрывает keyboard/actions.
6. Tutorial и dev fixtures открываются без per-level hardcode; production pack подключается после T-206B; console без ошибок.
7. Ответы не видны в page text/accessibility tree до решения; debug only under dev flag.

---

## T-205 — Crossword progress repository, resume, transactions

**Зависимости:** accepted T-203/T-204. **Приоритет:** P0. **Статус:** ✅ accepted (R-016). Worker implementation/evidence `59e1716148b695b46db51485f975281c02951fe2`, report/HEAD `b0107a2f6c02fb0a830b1ac6663c0fb73fbba3a3`; control merge `ccfa607fff50fdb28b860bff8b0bb5fa2887db72`. Активное задание следующего этапа: `WORKER_BRIEF.md`; архив T-205: `WORKER_BRIEF_T-205.md`. Evidence: `docs/review/t205-controller-r016.json`.

Сделать:

- [ ] `CrosswordProgressRepository` и `EconomyService` с `schemaVersion`, platform prefix, safe parse/defaults, atomic writes, quota handling.
- [ ] Единый источник истины: `cross:save:v1` в namespace платформы через существующий `StorageAdapter`. Внутри одного документа coins/inventory/progress/attempts; старый `EconomyRepository`/`game_economy` не читать и не менять.
- [ ] Сохранять coins (новый профиль = 0), hints/reviews/50-50, completed/unlock/current puzzle, best results, attempts, daily/stats/settings/lives fields per spec.
- [ ] `platform.saveData()` не считать сохранением cross state. Cloud sync cross state не имитировать; интеграция с Yandex/VK cloud выносится в T-212/T-103 после аудита conflict policy.
- [ ] Autosave после хода с debounce, на `visibilitychange`, `pagehide`, back, restart, modal close.
- [ ] Resume точной попытки; completed replay starts clean and rewardClaimed respected.
- [ ] Единая transaction для reward/spend/buy/refund; double tap/animation не дублирует операцию.
- [ ] Legacy saves не затираются и не используются как crossword progress.
- [ ] Vitest tests без DOM/Phaser; corrupt/quota/two-tab behavior задокументировать. Тест: при legacy `game_economy=100` новый cross profile всё равно начинает с 0 монет и не изменяет legacy ключ.

**Критерии приёмки:**

1. Refresh mid-word восстанавливает answers, quote, selection, mistakes, locks, 50/50 и inventory.
2. Finish → +reward ровно один раз; refresh/replay/double Next/double Claim не дублируют.
3. Restart сбрасывает attempt, но не валюту/unlock/completed.
4. Web key не смешивается с VK/OK/Yandex; legacy keys остаются на месте.
5. Corrupt JSON восстанавливается в safe default/backup; quota exception не роняет игру.
6. Balance/inventory одинаковы во всех сценах после spend/win/refresh.

---

## T-206A — Runtime for four clue modes and embedded tutorial

**Зависимости:** accepted T-201/T-204/T-205. **Приоритет:** P0. **Статус:** ✅ accepted (R-017), integrated merge `ee3dcff7521c553f85e4406e4bc024b6bb6ecf18`; evidence `docs/review/t206a/controller-r017.json`.

Сделать:

- [x] Runtime loader/normalizer для definition/synonym/antonym/compose; unknown/`standard` → definition with log.
- [x] Type-specific clue presentation and first-use tutorial cards с текстами референса; tutorial closes once and doesn't block input.
- [x] Подключить точный `tutorial_ru` из T-201; `compose` groups и `locks` проходят через модель/UI без hardcode.
- [x] Dev fixtures доступны только под явным dev flag и не попадают в production progression.
- [x] Не создавать production-пазлы в этой задаче: контентный пакет — отдельный T-206B.

**Критерии приёмки:**

1. Все 4 режима доступны и проходимы на явно включённых dev fixtures.
2. `npm run validate:levels` + model autoplay проходят для tutorial и dev fixtures.
3. Type меняет clue presentation, но не модель ввода; compose использует keyboard, не drag-and-drop.
4. Tutorial first-use only, закрывается и не переигрывается каждый запуск.
5. Нет пустых/битых вопросов, ответов в UI до решения, unsupported external URLs.

---

## T-206B — Authored/licensed production content pack

**Зависимости:** accepted T-201 и accepted/integrated T-206A. **Приоритет:** P0. **Статус:** ✅ accepted (R-019). Evidence: `docs/review/t206b/controller-r019.json`; архив задания: `WORKER_BRIEF_T-206B.md`.

Сделать:

- [ ] Добавить **12 authored/licensed production puzzles + tutorial**: 4 definition, 3 synonym, 3 antonym, 2 compose, минимум 3 темы.
- [ ] Для каждого пазла: 4–10 answers, quote, fact, source metadata, reward, stable order; compose groups exact; locks по спецификации.
- [ ] Редакторская проверка вопросов/фактов/синонимов/антонимов; без OCR garbage, случайных dictionary words, двусмысленностей и кодировочных ошибок.
- [ ] `docs/CONTENT_IMPORT.md` обновить фактическими counts/source/license status; autoplay report по всем пазлам.

**Критерии приёмки:**

1. Tutorial + 12 пазлов соответствуют квотам по типам/темам; production progression не содержит dev fixtures.
2. `npm run validate:levels` + model autoplay проходят для tutorial и всех 12+ пазлов.
3. Все факты/вопросы/синонимы/антонимы осмысленны; compose groups multiset-correct.
4. Контент честно помечен authored/licensed, не «извлечён из APK».
5. Нет ответов в UI до решения, внешних runtime URLs и битых символов.

---

## T-207 — Hints, review, locks, 50/50, acquisition paths

**Зависимости:** accepted T-205/T-206A/T-206B. **Приоритет:** P0. **Статус:** ✅ accepted (R-022). Evidence: `docs/review/t207/controller-r022.json`; historical assignment: `WORKER_BRIEF_T-207.md`.

Сделать:
- [ ] Hint inventory/reveal one/last-letter completion; counters and animations.
- [ ] Review inventory и точные модалки errors/clean; all wrong cells marked.
- [ ] Locks visuals/state/unlock rules/persistence, включая question variants.
- [ ] 50/50 state per answer, disabled wrong keys, no required letters removed, no duplicate apply.
- [ ] Acquisition modal при 0: shop или PlatformManager rewarded only if supported. No fake ad/no negative balance.
- [ ] Rewarded callback idempotent; close/fail/unavailable leaves inventory unchanged.
- [ ] Analytics events through AnalyticsManager, offline safe.

**Критерии приёмки:**

1. Hint списывает 1, раскрывает ровно 1 правильную editable-клетку, quote updates, save persists.
2. Review списывает 1; errors/clean ветки правильные; repeated double tap не списывает дважды.
3. Locks блокируют ввод и открываются только по правилам; refresh сохраняет unlock.
4. 50/50 не удаляет обязательные буквы, не применяется дважды, persists.
5. 0 inventory не даёт бесплатного использования и не уходит в минус.
6. Rewarded skip/fail/close не даёт ресурс; confirmed callback даёт ровно один.
7. После review ошибки можно исправить, после hint последней буквы пазл завершается корректно.

---

## T-208 — Home, progression, fact/win and coin loop

**Зависимости:** accepted T-204/T-205/T-206A/T-206B/T-207. **Приоритет:** P0. **Статус:** ✅ accepted (R-025).

Сделать:
- [ ] Home: тема, пазл, прогресс, play/continue, inventory, settings; список тем/пазлов с lock/completed states.
- [ ] Level 1/tutorial open; next unlock after previous completion; deep-link cannot bypass.
- [ ] Fact/Win: `Поздравляем!`, reward, fact, Q/A review, `Далее`/`Следующая тема` only if exists.
- [ ] Atomic reward via EconomyService; replay gives 0; all balances update across scenes.
- [ ] Safe back saves attempt; completed level not left as claimable attempt.
- [ ] Settings real sound/music/reduced motion; остальные tabs only if functional.

**Критерии приёмки:**

1. New user: Home → tutorial/level 1 → solve → fact/win → reward → next.
2. Конец темы показывает корректный CTA; несуществующая next theme не создаёт dead button.
3. Locked puzzles cannot be entered through UI or manipulated index.
4. Refresh after win preserves completion/unlock/currency and doesn't show claim again.
5. Replay available only per design and gives no reward; restart does not wipe progress.
6. No old WordWheel/VictoryModal/bonus chest in flow.

---

## T-209 — Visual, audio and responsive fidelity pass

**Зависимости:** accepted T-208. **Приоритет:** P0. **Статус:** ✅ accepted (R-027). Worker correction `4beaef2`, final HEAD `ff59fdd`, control merge `7b495e226c114783447b44be826225f76493ccf1`. Wheel, touch targets, pointer input и responsive regressions независимо подтверждены. Evidence: `docs/review/t209/controller-r027.json`.

Сделать:
- [ ] Применить светлую reference-like палитру и выбранные cells/panels/buttons/icons; optimize assets.
- [ ] Собственные 6–10 SFX и optional music, independent toggles, visibility pause, no autoplay.
- [ ] Tweens for answer/word/quote reveal, modal/win/hint; reduced-motion.
- [ ] Safe-area/iOS bottom bar, one-hand not required until T-211.
- [ ] Screenshots/video at 360×640, 390×844, 596×1280, desktop; compare to actual reference frames.
- [ ] Listener/object cleanup after repeated transitions; bundle budget report.

**Критерии приёмки:**

1. Side-by-side явно показывает quote-decoding игру, а не старую ребусную/WordWheel и не выдуманный crossword grid.
2. Нет missing textures/fonts/audio, растянутых иллюстраций, clipped CTA/keyboard.
3. Sound starts after gesture, settings persist, background pauses audio.
4. 20 переходов подряд не дают unbounded listeners/objects/frame-time growth.
5. Initial images ≤15 MB, audio ≤5 MB; all builds pass.
6. Evidence includes actual viewport screenshots/video and console/network log.

---

# P1 — retention and monetization

## T-210 — Daily levels, statistics, shop, rewarded economy

**Статус:** 📌 **assigned**, control base `a039ad363dc74c7fc62a849381fbf095b1a018f2`; worker prompt `docs/review/t210/T210-WORKER-PROMPT.md`. Implementation не начат; T-211 остаётся в backlog до принятия T-210.

**Зависимости:** accepted T-208/T-209. **Приоритет:** P1.

Сделать:
- [ ] Daily level from local content by local date; claimed/completed state, offline.
- [ ] Daily reward calendar only if designed separately; do not claim it was observed in the video.
- [ ] Statistics from real events: solved answers/words, mistakes, hints, reviews, levels, total/average time.
- [ ] Shop hints/reviews/50-50 for coins with config prices, funds validation and idempotent transactions.
- [ ] Rewarded hint/review and optional x2 fresh win exactly once after confirmed callback.
- [ ] No ads/no IAP fake buttons; existing VK/OK/Yandex adapters preserved.

**Критерии:** daily same local date/offline, double claim impossible, stats match event history, insufficient funds blocked, purchases persist, rewarded fail gives nothing, no direct SDK calls from scenes.

## T-211 — Lives, one-hand mode, free hint timer, daily quests

**Зависимости:** accepted T-207/T-210. **Приоритет:** P1.

Сделать:
- [ ] Configurable 3 lives/1 per deduped erroneous answer/20 min regen, timestamp based; 0-life modal.
- [ ] One-hand keyboard/action layout, persistent and non-overlapping.
- [ ] Free hint 24h timestamp and inventory fallback.
- [ ] Local daily quests/stamps from real events, idempotent rewards/reset.
- [ ] Rewarded life restore after confirmed callback; no paid life SKU before T-103.

**Критерии:** repeated visibility/timer callbacks cannot duplicate lives/rewards; 0 lives doesn't block Home/settings; 24h boundary tested; quest claims idempotent; one-hand layout passes small viewport.

---

# P1/P2 — Platform and release

## T-212 — Automated integration and platform hardening

**Статус:** ✅ **accepted (R-029)**, integrated merge `546409e9a376aaaaeabfd459c120b8f441bdf857`; **M-CROSS-1 закрыт**. Correction final HEAD `317eb2783646124f24f93d353173581c1d5b0622`: `ignoreVary` только для allowlisted same-origin static assets, production Vite-preview offline/gameplay regression и negative control. Evidence: `docs/review/t212/controller-r029.json`.

**Зависимости:** accepted T-209; repeat after T-210/T-211. **Приоритет:** P0 for M-CROSS-1, then P1.

Сделать:
- [x] CI/script: `npm test`, `npm run validate:levels`, `npm run build:all`; clean install (`npm ci` при закоммиченном lockfile, иначе `npm install`), instructions.
- [x] Dependency risk assessment: зафиксировать production/dev `npm audit`, не использовать `audit fix --force` без review; оценить безопасный upgrade Vite/Vitest с regression tests. T-201 baseline: dev tree 5 advisories, production tree 0; `@vitest/ui` не установлен.
- [x] Integration: tutorial + all content autoplay, 4 types, save/restore, rewards, hint/review/locks/50-50, daily/lives if enabled.
- [x] Web/VK/OK/Yandex boot smoke: SDK unavailable, init reject, ad fail/skip/reward; storage unavailable — repository quota/SecurityError tests (exact browser localStorage-denial matrix не запускался).
- [x] Verify dynamic SDK loading, ready calls, audio pause, no third-party SEVEREX request, no secrets in dist.
- [x] Remove active legacy references or split unused legacy from production bundle; update README/env/docs/STATUS/publish screenshots.
- [x] Measure initial bundle and 20 transitions; record evidence.

**Критерии:** clean tests/builds pass; offline refresh works; 5-minute session no console errors; no APK/MP4/RAR/secret/path `/home/user` in dist; report includes actual pass/fail evidence. ✅ R-029: 148/148 tests, all builds/scans, Vary offline + offline input/save, 20 transitions, 300007 ms session, T-209 regression and negative control PASS. Live-only пункты остаются BLOCKED; T-210/T-211 не входят в core acceptance.

## T-103 — VK/OK server payments, leaderboards, invites/share

**Статус:** ⛔ blocked до HTTPS, кабинетов, юридических данных, backend. **Приоритет:** P1/P2.

- VK `ShowOrderBox` + server `get_item`/`order_status_change`; OK `showPayment`; server verification, idempotency, restore.
- Real leaderboard only with real backend/platform data; no fake players.
- Invite/share through adapters, only after content flow stable.
- VK/OK purchases remain disabled until accepted.

## T-213 — Expert Pass, special offers, quiz/classes/daily competition online

**Зависимости:** accepted T-103, T-210/T-211, monetization design. **Приоритет:** P2.

- Expert Pass with real entitlement, hints/reviews/double points.
- Special offers with real product/eligibility/timer and server validation where needed.
- Quiz/classes/daily competition as actual modes; no fake online competition.
- Own brand/assets, privacy/ads disclosures, moderation package.

## T-104 — Publication VK/OK and monetization analytics

**Статус:** ⛔ blocked до M-CROSS-1, T-103 for purchases, HTTPS/cabinets/legal. **Приоритет:** release.

- App cards, icons/screenshots/age rating/privacy, upload and moderation.
- Enable ads first; purchases/subscription only after server verification.
- Revenue/retention dashboards, crash/event monitoring and payout configuration.

---

# Legacy tasks (не должны отвлекать от P0)

- T-002: legacy regression only if old flow still accessible; otherwise mark obsolete.
- T-005: old dictionary only as candidate source, never runtime answer source.
- T-006/T-007/T-008: preserve platform adapters, validate compatibility with new events/economy.
- T-010: remove `t.py`/`out/`/wheel assets only after grep proves no references; never remove reference evidence.
- T-011/T-012: old economy/map balance obsolete for main flow; use `GAME_SPEC.md`.
- T-013: tutorial covered by T-206A/T-207.
- T-014: MapScene culling obsolete for main flow.
- T-015: README/.env.example covered by T-212.

# Definition of controller acceptance

Контролёр принимает только результат, который:

1. Реализует quote-decoding механику, а не выдуманный crossword/старый wheel.
2. Отделяет evidence от authored/product decisions.
3. Проверен тестами, сборкой и реальным runtime, не только diff.
4. Не ломает PlatformManager, offline, saves и экономику.
5. Не содержит чужих production SDK/секретов/больших binaries в runtime.
6. Имеет commit, worker report, controller review, screenshots/video и явный next action.