# Архив задания T-202 — Portrait shell и новый scene graph

**Статус:** ✅ **accepted (R-009)**. Worker commit `520fad8833e5729e6e64a5b1bd3493ed78265d70` принят и интегрирован в control merge commit `3b509ae4875476c6d6568eadd61d03ae9cba4365`.

**T-203 разблокирован, но ещё не назначен. Не начинай T-203 без нового явного задания в `WORKER_BRIEF.md`.**

## Что делать worker сейчас

1. После публикации R-009 fast-forward `arena/b13eadef-cross` на актуальный control HEAD, содержащий accepted T-202 и R-009. Force-push запрещён.
2. Убедиться, что worker и control синхронизированы; implementation commits T-202 теперь входят в control history.
3. Остановиться и ждать отдельного назначения T-203. Не менять код, не создавать model/gameplay/save/economy заранее.

## Итог приёмки T-202

- R-007: настоящий high-DPI backing store `1220×2712` при DPR2, логический canvas `610×1356`, FIT/centering и pointer mapping подтверждены.
- R-008: restart-safe navigation guards; независимо пройдены два CTA-цикла, два tutorial-card цикла, rapid repeated input, одна активная сцена и `notifyReadyCount = 1`.
- Clean `npm ci`, `npm test` **40/40**, `npm run validate:levels` **11 valid puzzles**, `npm run build:all` — PASS для Yandex/VK/OK/Web.
- Delayed Yandex SDK доходит до offline Home без page/Console errors и SEVEREX requests.
- Evidence: `docs/review/t202-controller-r009.json`, `docs/review/t202-controller-r009-runtime.json`, `REVIEW_LOG.md` R-009.

## Исходное условие старта (выполнено)

T-201 принят и интегрирован, worker выполнил fast-forward на control HEAD `bec76ec9330fd4b4e9d1472ce775011232f834f2` без force-push. Для fix T-202 эта синхронизация больше не требуется; не переписывай уже опубликованную T-202 историю.

## Цель

Заменить активный legacy rebus flow отдельной портретной оболочкой `Word Cross` на Phaser. Это shell, а не игровой UI: quote/answer/keyboard, модель, прогресс, сохранения, экономика и четыре режима остаются в T-203…T-206A.

## Обязательный scope

### 1. Canvas и scene graph

- Логический canvas **610×1356**, `Phaser.Scale.FIT`, `CENTER_BOTH`, high-DPI и touch/mouse.
- Зарегистрировать в активном flow только:
  - `CrosswordBootScene`;
  - `CrosswordPreloadScene`;
  - `CrosswordHomeScene`;
  - `CrosswordGameScene`;
  - `CrosswordFactScene`.
- Старые `BootScene`, `PreloadScene`, `MenuScene`, `GameScene`, `MapScene` и старые компоненты **не удалять**, но не импортировать/не регистрировать в новом flow.
- Убрать из активного `src/main.js` старую session/analytics/eventBus-обвязку, если она тянет legacy gameplay. Глобальные audio resume listeners допустимы.
- Никаких `WordWheel`, map, old campaign, chests, old VictoryModal.

### 2. Boot/preload

- `CrosswordBootScene`: platform init с timeout/offline fallback, защита от повторного перехода, безопасная инициализация audio hooks. Не создавать `DailyQuestsManager`, не запускать legacy migration/daily UI.
- Platform adapters могут получить legacy repositories только для совместимости. Новый cross save/profile/экономика не создаются до T-205.
- `CrosswordPreloadScene`: загружать только нужные P0 assets через whitelist `src/data/crossword-assets.js`/manifest. Не загружать 6 dictionary JSON, WordWheel и старый UI.
- Показать нейтральный бренд `Word Cross` и честный progress. Optional asset failure — controlled warning/fallback, без вечного loader/чёрного экрана.
- `platform.notifyReady()` вызвать **ровно один раз**, после готовности Home, не из Preload.
- Audio unlock после пользовательского жеста; autoplay не требуется.

### 3. Home и Game shell

- Home содержит только реальные элементы: бренд, tutorial card (`Обучение`/`Первый пазл`), основная CTA `Играть`.
- Не показывать работающие-looking монеты, инвентарь, Continue, settings, shop, daily, leaderboard — соответствующие системы ещё не созданы.
- CTA открывает `CrosswordGameScene`; это реальный переход, не заглушка. До T-204 GameScene — аккуратный layout shell без ввода ответов и без fake completion.
- В GameScene: back в Home, заголовок tutorial/puzzle, зарезервированные layout zones; видимые действия должны работать, неработающие будущие controls не показывать.
- `CrosswordFactScene` зарегистрировать, но не имитировать завершение/доступ к нему. Переходы Fact/Next/reward — T-204/T-208.
- Вынести layout constants topbar/quote/answers/clue/keyboard/actions, не разбрасывать magic numbers.

### 4. Надёжность и визуальная проверка

- При blocked/failed SDK и network игра всё равно доходит до Home; CTA не требует SDK.
- Нет внешних SEVEREX/reference calls, консольных ошибок, бесконечных loader.
- Desktop показывает portrait frame без растяжения. Проверить 360×640, 390×844, 596×1280 и desktop portrait.
- Touch/mouse не должны вызывать двойные scene transitions. Навигация Home → Game → Back → Home должна повторяться минимум два цикла подряд на тех же scene instances; rapid repeated input не должен ни дублировать переходы, ни блокировать последующие.

## Разрешённые изменения

- `src/main.js`, `index.html` (title/theme only, если нужно);
- новые `src/scenes/Crossword*.js` и при необходимости `src/ui/crossword/` только для shell;
- новый layout/config module;
- `src/data/crossword-assets.js` только при необходимости интеграции whitelist, без смены license status;
- отдельные T-202 tests/scripts/docs, если нужно.

## Запрещено

- T-203 model, T-204 gameplay UI/keyboard/input, T-205 save/economy, T-206 runtime/content.
- Менять tutorial/validator/fixtures без отдельного blocking defect.
- Подключать старые scenes/assets/dictionaries, real-money/ads.
- Делать fake rewards, fake next puzzle, cloud success.
- Удалять legacy scenes/files.
- Запускать `npm audit fix --force` или большой dependency upgrade в рамках T-202.

## Проверки worker

```bash
npm ci
npm test
npm run validate:levels
npm run build:web
npm run build:vk
npm run build:ok
npm run build:yandex
npm run build:all
npm run dev -- --host 0.0.0.0
```

Runtime evidence:

1. Screenshots Boot/Home/Game shell/back для 360×640, 390×844, 596×1280, desktop portrait.
2. Console/Network: нет errors и SEVEREX calls; список загруженных local assets.
3. SDK/network blocked: Home всё равно доступен.
4. Доказательство одного `notifyReady()` после Home (dev log/counter/test harness).
5. Повторный touch/click не создаёт двойной transition.

## Отчёт worker

Task T-202, worker/base SHA, changed files, screenshots/video paths, runtime/console/network evidence, actual command results, known gaps, asset notes. Без SHA и независимых проверок контролёр не принимает.

## Контролёрская приёмка

Проверяются T-202 criteria и применимые B1/B2/B4/B5/B7/B8. B3/B6 gameplay части остаются для T-203/T-204/T-208. T-202 accepted только после clean install/test/build/runtime review. До accepted T-203 не начинается.
