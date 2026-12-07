# Бэклог worker — воспроизведение Crostic/Cross

Формат: **P0** — первый offline playable; **P1** — retention/монетизация; **P2** — online/growth. Статусы: 🔲 backlog · 📌 assigned · 🔄 worker · 🔍 review · ✅ accepted · ⛔ blocked.

**Источник требований:** `REFERENCE_ANALYSIS.md` + `GAME_SPEC.md` версии 2.0. Старые черновые утверждения о 20 JSON-уровнях, версии `1.75.4`, ролике `10:51` и пересекающемся кроссворде недействительны.

**Исполнитель:** worker, `arena/b13eadef-cross`. **Контролёр:** `arena/ff832f70-cross`. **Основной текущий статус:** T-201 ожидает публикации worker branch; реализация не считается начатой только потому, что задача описана.

## Правила работы

1. Контролёр назначает одну задачу. Worker реализует только её scope в `arena/b13eadef-cross`.
2. Worker коммитит с `T-XXX`, base SHA, списком изменений, командами/результатами, screenshots/video, known gaps и asset/license notes.
3. Контролёр читает diff, независимо запускает tests/build/runtime, пишет `REVIEW_LOG.md`: `accepted` или `changes_requested`.
4. До `accepted` зависимая задача не начинается. После `changes_requested` worker исправляет тот же T-XXX, не открывая следующий.
5. Merge/push в control branch выполняет контролёр. Worker не меняет контрольные критерии под свою реализацию.
6. Один отчёт «готово» без SHA, запуска и доказательств не принимается.
7. APK/MP4/RAR/`.so`/полные extracted assets не коммитятся. Только необходимые runtime assets с provenance.

## Текущее назначение

- **T-201 — assigned, ожидание worker branch/commit.**
- T-202+ — backlog до accepted T-201.
- **T-103 / T-104** остаются заблокированы HTTPS, кабинетами, юридическими данными и backend; не смешивать с игровым P0.
- Использование extracted assets в публичном релизе требует отдельного legal approval; прототип обязан держать их заменяемыми.

---

# P0 — первый playable

## T-201 — Evidence contract, tutorial fixture, content schema/validator

**Зависимости:** нет. **Приоритет:** P0. **Статус:** 📌 assigned/ожидание worker.

Сделать:

- [ ] Добавить `scripts/validate-crossword-content.mjs` и npm script `validate:levels`.
- [ ] Создать schema/loader для `src/data/crossword-content.json`; формат и правила — `GAME_SPEC.md` §5.
- [ ] Создать `src/data/crossword-content.json` с точным `tutorial_ru` из `reference/apk/tutorial-content-ru.json`: цитата `правила игры`, 4 Q/A, сообщение завершения.
- [ ] Реализовать явный числовой symbol map. Для tutorial использовать согласованную карту из `REFERENCE_ANALYSIS.md`; validator должен доказать `answers → quote`.
- [ ] Добавить test fixtures для 4 типов: definition, synonym, antonym, compose; минимум 2 кейса каждого типа, включая `ИНОВ + РДАГ = ВИНОГРАД` и `АБА + РЖУ = АБАЖУР`.
- [ ] Добавить `tests/content-validator.test.js`: duplicate IDs, unknown symbol, code→different letters, missing quote cells, invalid `Ё/Е`, compose multiset, invalid locks, autoplay all puzzles.
- [ ] Добавить `src/data/crossword-assets.js` и `public/assets/crossword/manifest.json`: whitelist источников из `reference/apk/selected-assets/`, SHA/provenance/license status; скопировать только реально нужные P0 assets.
- [ ] `docs/CONTENT_IMPORT.md`: что извлечено из APK, что отсутствует, authored content plan, количество пазлов/ответов/символов, известные ограничения.
- [ ] Удалить/исправить старые ссылки и скрипты, предполагающие `reference/apk/streaming-assets/levels/`; не создавать converter для несуществующих файлов.

**Критерии приёмки:**

1. `npm test` и `npm run validate:levels` проходят без браузера/Phaser.
2. Tutorial полностью совпадает с embedded источником по вопросам/ответам/цитате; autoplay завершает его.
3. Validator ловит все перечисленные ошибки и не пропускает конфликт `code → letter`.
4. `compose` проверяет multiset, а не только длину.
5. В runtime content нет network URLs, Unity binaries, RAR, APK/MP4, `fact.source` отсутствует только у явно dev fixtures.
6. Asset manifest не ссылается на несуществующие файлы; initial assets не превышают бюджет.
7. Документация явно говорит: production уровней в XAPK нет, 12+ пазлов будут authored/licensed.

**Ожидаемый результат:** content foundation, без UI и без попытки клонировать сеть референса.

---

## T-202 — Portrait shell and new scene graph

**Зависимости:** accepted T-201. **Приоритет:** P0.

Сделать:

- [ ] Перевести игру на логический portrait canvas 610×1356, `FIT`, autoCenter, high-DPI, touch/mouse; ориентация не должна ломать state.
- [ ] Ввести `CrosswordBootScene`, `CrosswordHomeScene`, `CrosswordGameScene`, `CrosswordFactScene` (или эквиваленты).
- [ ] Boot/Preload: own brand, progress, offline-safe asset loading, audio unlock after gesture.
- [ ] Home показывает tutorial/play/continue и только реально доступные кнопки. Основной flow ведёт в настоящий пазл.
- [ ] Layout constants для topbar/quote/answers/clue/keyboard/actions, без разбросанных magic numbers.
- [ ] Старые Menu/Map/Game/WordWheel/VictoryModal/BonusChest не должны запускаться. Исключить их из активного preload и scene flow.
- [ ] Controlled fallback при отсутствующем optional asset/SDK; без бесконечного loader.

**Критерии приёмки:**

1. `npm run dev -- --host 0.0.0.0` на порту 3000 доходит до Home без console errors.
2. 360×640, 390×844, 596×1280 и desktop portrait не имеют clipping/overlap; desktop показывает portrait frame.
3. `npm run build:web`, `build:vk`, `build:ok`, `build:yandex`, `build:all` проходят.
4. При заблокированном SDK/сети Home и tutorial остаются доступны.
5. В player flow нет старого WordWheel/rebus/map/chests и внешних SEVEREX calls.

---

## T-203 — Pure QuotePuzzleModel + unit tests

**Зависимости:** accepted T-201/T-202 (можно параллелить UI после API freeze). **Приоритет:** P0.

Сделать:

- [ ] `src/game/QuotePuzzleModel.js` без Phaser/DOM/platform imports.
- [ ] Реализовать ответы, symbol map, quote cells, selection/caret, input/backspace, correct/wrong, reveal, locks, review, 50/50, completion, serialize/restore.
- [ ] Возвращать changed cells/quote/completed answers/errors из каждой операции; UI не дублирует правила.
- [ ] `single/double/question/doubleQuestion` locks по правилам соседних правильных букв.
- [ ] Revealed/locked cells защищены от перезаписи; unlock persists.
- [ ] Node tests через `node:test` или lightweight runner, одна команда `npm test`.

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

**Зависимости:** accepted T-203. **Приоритет:** P0.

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
6. 12+ production puzzles открываются без per-level hardcode; console без ошибок.
7. Ответы не видны в page text/accessibility tree до решения; debug only under dev flag.

---

## T-205 — Crossword progress repository, resume, transactions

**Зависимости:** accepted T-203; интерфейс согласуется с T-204. **Приоритет:** P0.

Сделать:

- [ ] `CrosswordProgressRepository` и `EconomyService` с `schemaVersion`, platform prefix, safe parse/defaults, atomic writes, quota handling.
- [ ] Сохранять coins/hints/reviews/50-50, completed/unlock/current puzzle, best results, attempts, daily/stats/settings/lives fields per spec.
- [ ] Autosave после хода с debounce, на `visibilitychange`, `pagehide`, back, restart, modal close.
- [ ] Resume точной попытки; completed replay starts clean and rewardClaimed respected.
- [ ] Единая transaction для reward/spend/buy/refund; double tap/animation не дублирует операцию.
- [ ] Legacy saves не затираются и не используются как crossword progress.
- [ ] Tests в Node без DOM/Phaser; corrupt/quota/two-tab behavior задокументировать.

**Критерии приёмки:**

1. Refresh mid-word восстанавливает answers, quote, selection, mistakes, locks, 50/50 и inventory.
2. Finish → +reward ровно один раз; refresh/replay/double Next/double Claim не дублируют.
3. Restart сбрасывает attempt, но не валюту/unlock/completed.
4. Web key не смешивается с VK/OK/Yandex; legacy keys остаются на месте.
5. Corrupt JSON восстанавливается в safe default/backup; quota exception не роняет игру.
6. Balance/inventory одинаковы во всех сценах после spend/win/refresh.

---

## T-206 — Four clue modes, tutorial and authored content pack

**Зависимости:** accepted T-201/T-204. **Приоритет:** P0.

Сделать:

- [ ] Runtime loader/normalizer для definition/synonym/antonym/compose; unknown/`standard` → definition with log.
- [ ] Type-specific clue presentation and first-use tutorial cards с текстами референса; tutorial closes once and doesn't block input.
- [ ] Добавить **12 authored/licensed production puzzles + tutorial**: 4 definition, 3 synonym, 3 antonym, 2 compose, минимум 3 темы.
- [ ] Для каждого пазла: 4–10 answers, quote, fact, source metadata, reward, stable order; compose groups exact.
- [ ] Редакторская проверка вопросов/фактов/синонимов/антонимов; без OCR garbage, случайных dictionary words и кодировочных ошибок.
- [ ] Dev fixtures не попадают в production progression.
- [ ] `docs/CONTENT_IMPORT.md` обновить фактическими counts/source/license status; autoplay report по всем пазлам.

**Критерии приёмки:**

1. Все 4 режима доступны и проходимы в production или явно включённом dev fixture mode.
2. `npm run validate:levels` + model autoplay проходят для tutorial и всех 12+ пазлов.
3. Type меняет clue presentation, но не модель ввода; compose использует keyboard, не drag-and-drop.
4. Tutorial first-use only, закрывается и не переигрывается каждый запуск.
5. Нет пустых/битых вопросов, ответов в UI до решения, unsupported external URLs.
6. Контент честно помечен authored/licensed, не «извлечён из APK».

---

## T-207 — Hints, review, locks, 50/50, acquisition paths

**Зависимости:** accepted T-205/T-206. **Приоритет:** P0 для hint/review/locks; 50/50 можно выделить в P1 только если UI не показывается.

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

**Зависимости:** accepted T-204/T-205/T-207. **Приоритет:** P0.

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

**Зависимости:** accepted T-208. **Приоритет:** P0.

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

**Зависимости:** accepted T-209; repeat after T-210/T-211. **Приоритет:** P0 for M-CROSS-1, then P1.

Сделать:
- [ ] CI/script: `npm test`, `npm run validate:levels`, `npm run build:all`; clean install instructions.
- [ ] Integration: tutorial + all content autoplay, 4 types, save/restore, rewards, hint/review/locks/50-50, daily/lives if enabled.
- [ ] Web/VK/OK/Yandex boot smoke: SDK unavailable, init reject, ad fail/skip/reward, storage unavailable.
- [ ] Verify dynamic SDK loading, ready calls, audio pause, no third-party SEVEREX request, no secrets in dist.
- [ ] Remove active legacy references or split unused legacy from production bundle; update README/env/docs/STATUS/publish screenshots.
- [ ] Measure initial bundle and 20 transitions; record evidence.

**Критерии:** clean tests/builds pass; offline refresh works; 5-minute session no console errors; no APK/MP4/RAR/secret/path `/home/user` in dist; report includes actual pass/fail evidence.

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
- T-013: tutorial covered by T-206/T-207.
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