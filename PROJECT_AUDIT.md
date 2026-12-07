# PROJECT_AUDIT — база для управления разработкой

Дата: 07.12.2026. Контролёр: Arena Agent. Роль: **только управление, исследование, постановка задач и приёмка**. Реализацию выполняет worker в `arena/b13eadef-cross`.

Этот документ фиксирует фактическое состояние репозитория, от которого мы идём. Он дополняет `REFERENCE_ANALYSIS.md` (что за референс) и `GAME_SPEC.md` (что строим).

## 1. Baseline

| Параметр | Факт |
|---|---|
| Control branch | `arena/ff832f70-cross`, синхронизирована с `origin` на момент аудита |
| Base commit | `05a674ea8441cba3c6e570588b17d2eb1e9c83cf` |
| Worker branch | `arena/b13eadef-cross`; отсутствует локально и в `origin` на момент аудита |
| Стек | Phaser 3.90, Vite 5, vanilla JS/ESM, без TypeScript |
| Исходники | 62 файла в `src/` |
| Старая игра | Menu → Map → Game: пересекающийся кроссворд + `WordWheel`, комбо, бонусные слова, сундуки |
| Новый фундамент | `PlatformManager` + Yandex/VK/OK/Web adapters, динамические SDK, platform-prefixed storage |
| Сборка | `npm run build:all` успешно: yandex, vk, ok, web |
| Тесты | Нет `npm test`, test runner, test files, CI |
| Lockfile | `package-lock.json` в `.gitignore`; воспроизводимая установка не зафиксирована |
| Runtime evidence новой игры | Нет: воспроизведение ещё не реализовывалось |

**Вывод:** платформа и старая игра собираются, но это не реализация нового quote-decoding продукта. Принимать новый геймплей пока нечего.

## 2. Текущий граф запуска

`src/main.js` регистрирует:

```text
BootScene → PreloadScene → MenuScene → GameScene
                                  └→ MapScene
```

- Логический canvas: **720×1280** (`src/main.js:17-18`), не 610×1356.
- `BootScene` создаёт/инициализирует legacy repositories, `DailyQuestsManager`, cloud retry, platform SDK и `playerData`.
- `PreloadScene` загружает старые UI/аудио и 6 словарей, затем открывает `MenuScene`.
- `MenuScene` показывает старую игру, автоматически открывает `DailyRewardModal`, вызывает `platform.notifyReady()`.
- `GameScene` создаёт `CrosswordGrid` + `WordWheel`, генерирует уровни через worker/словари, показывает `VictoryModal`, `BonusChestModal`, quests, story, ads.
- Старые сцены больше не нужны в активном пользовательском пути, но удалять их на P0 не требуется.

### Рекомендуемый новый граф

```text
CrosswordBootScene
  → CrosswordPreloadScene
  → CrosswordHomeScene
  → CrosswordGameScene
  → CrosswordFactScene
  → CrosswordGameScene | CrosswordHomeScene
```

В `src/main.js` регистрируются только новые сцены. Старые файлы остаются как legacy до отдельной задачи очистки, но не импортируются в новый flow. `notifyReady()` вызывается один раз после первого готового Home.

## 3. Что переиспользуем

| Модуль | Как использовать | Ограничение |
|---|---|---|
| `src/platform/PlatformManager.js` | init, ads, share/invite, capabilities, gameplay boundaries | Не даёт cross-save API |
| `VkAdapter` / `OkAdapter` / `YandexAdapter` | Сохранить без дублирования SDK-логики | Live iframe ещё не проверен; purchases VK/OK disabled |
| `WebAdapter` | Локальный offline запуск и dev tests | Mock leaderboard/покупки/rewarded нельзя выдавать за production |
| `src/platform/storageKeys.js` | Platform namespace `web:*`, `vk:*`, `ok:*`, `yandex:*` | Legacy key migration требует аккуратности для новых ключей |
| `StorageAdapter` | Один cross-save документ, hash/sanity, memory fallback | Corrupt/quota/multi-tab требуют доработки/тестов |
| `AnalyticsManager` | `sendEvent` и platform-specific events | Не передавать ответы/цитаты/полный save |
| `SoundManager` | Базовая интеграция Phaser sound | Привязан к legacy `settings`; singleton scene требует адаптера |
| `logger.js` | `devLog` вместо production debug | Не логировать решения/ответы |
| `repositories/EventBus.js` | UI events | Обязательна отписка в shutdown |
| `reference/apk/selected-assets/` | Neutral prototype cells/panels/icons с provenance | Лицензия публичного использования не подтверждена |
| Existing audio | Временные SFX при необходимости | Старый фон/wood style не определяет новый UI |

## 4. Что выводим из активного пути

| Legacy | Почему нельзя использовать как основу |
|---|---|
| `MenuScene` | Ребусный брендинг, daily modal, старый economy/progression |
| `MapScene` | Карта/главы/кампания, которых нет в подтверждённой механике референса |
| `GameScene` | `CrosswordGrid` + `WordWheel`, генерация из словаря, старая победа/комбо |
| `CrosswordGrid` | Пересечения слов, reveal whole word, не quote-code model |
| `WordWheel`, `InputController` | Другая механика ввода |
| `TutorialLevels` | Обучение WordWheel/кроссворду, не tutorial Crostic |
| `VictoryModal`, `BonusChestModal`, `StoryModal` | Старые rewards/chests/story flow |
| `campaign-chapters.js` | Контент/нарратив старой игры; не источник фактов для новых пазлов |
| `levelgen/*`, `levelWorker.js`, `LevelWorkerManager` | Runtime-генерация уровней запрещена новым ТЗ |
| `DailyRewardModal`, `DailyQuestsManager` | Старые daily/quests; новый P1 строится от cross events |
| `LeaderboardModal` | Web mock players и старая мета; online leaderboard не P0 |
| `ShopModal` | Старые IAP products/prices; новый P0 shop работает за cross coins, IAP позже |
| `public/assets/dictionary/*` | Только legacy/редакторский справочник, не runtime источник ответов |

Удаление этих файлов не входит в P0. Важно, чтобы они не попадали в активный scene graph, preload и пользовательский flow.

## 5. Критичные несоответствия baseline и нового ТЗ

### 5.1 Экономика

- `EconomyRepository` создаёт новый профиль со **100 монетами** и хранит `game_economy` (`src/repositories/EconomyRepository.js:8-11`).
- Новое ТЗ требует 0 монет для нового cross profile и запрещает трактовать legacy save как cross progress.
- **Решение:** новый `CrosswordProgressRepository` владеет всеми cross-данными, включая coins. Старый `economy` не импортируется новыми сценами.

### 5.2 Сохранения и cloud

- `platform.saveData()` экспортирует старую модель: coins, currentLevel, masterHistory, bonusWords, daily, settings, purchases, quests.
- В VK/Yandex cloud через `CloudRepository` попадёт именно эта модель; cross attempts/progress там нет.
- **Решение:** P0 — локальный cross-save через `StorageAdapter`; `platform.saveData()` не вызывать как «сохранение cross state». Не объявлять cross-cloud sync работающим.
- Cross-cloud sync требует отдельного расширения adapters/CloudRepository и conflict policy; назначить T-212/T-103 после P0.

### 5.3 Boot

- `BootScene` имеет полезную platform/timeout логику, но создаёт `DailyQuestsManager` и работает со старыми repositories.
- **Решение:** новый `CrosswordBootScene` повторяет только безопасную инициализацию; не запускает старую migration/daily UI и не создаёт daily quests.
- Legacy repositories можно передать адаптерам для совместимости, но новые сцены не читают их игровые значения.

### 5.4 Preload/assets

- Старый preload загружает 6 словарей и старый UI; `public/` занимает около 10.9 MB и Vite копирует его в каждый `dist-*`.
- Новая игра не должна зависеть от dictionary worker и старых изображений.
- **Решение:** отдельный `CrosswordPreloadScene` и whitelist `public/assets/crossword/`. Удаление старых public assets — только T-212 после grep.

### 5.5 Audio/settings

- `SoundManager` читает legacy `settings` и хранит ссылку на последнюю scene; event subscription singleton.
- Cross save содержит собственные settings (oneHand/fontSize/reducedMotion и звук).
- **Решение:** T-209 вводит adapter/event bridge к cross settings; не плодить независимые источники звука/настроек.

### 5.6 Platform honesty

- `WebAdapter.getLeaderboardEntries()` возвращает выдуманных игроков; `purchaseProduct()` — mock purchase; `showRewardedVideo()` сразу вызывает reward.
- Это допустимо как dev harness, но не как production online leaderboard, реальная покупка или подтверждённый рекламный просмотр.
- **Решение:** новые P0/P1 кнопки не используют mock leaderboard/IAP/rewarded, если `capabilities` не подтверждают реальную возможность. Web rewarded проверяется только как dev harness, явно отделённый от production UI.

### 5.7 Тестируемость

- В проекте нет тестов.
- Прямой Node import `src/repositories/index.js` падает из-за extensionless imports (`./EventBus`).
- Прямой Node import `src/platform/storageKeys.js` падает на `import.meta.env`.
- **Решение:** T-201 добавляет Vitest, совместимый с Vite 5, `"type": "module"`, `npm test`, `npm run validate:levels`. Чистые модель/validator не зависят от Vite/Phaser. Storage tests запускаются в Vitest с mock localStorage.

### 5.8 Размер и предупреждения

- Все 4 сборки успешны, но Vite предупреждает о chunk >500 KB; основной chunk около 1.6 MB (Phaser/legacy bundle).
- Это не блокер T-201, но T-212 обязан проверить, что старые сцены/словари не входят в активный runtime и initial assets укладываются в бюджет.

## 6. Уточнение формата контента перед T-201

Эти уточнения обязательны, чтобы worker и контролёр одинаково понимали validator.

1. `QuoteContentValidator.js` — чистый ESM без Phaser/DOM/SDK/storage/import.meta.env.
2. `scripts/validate-crossword-content.mjs` импортирует validator и читает JSON через `fs`; он не использует Vite aliases.
3. Проверяется двусторонняя биекция внутри пазла после нормализации `Ё → Е`:
   - `code → letter`;
   - `letter → code`.
   Повтор одного кода для одной буквы разрешён (`ГЛАВА`: А = 3), разные буквы для одного кода — ошибка. `Е` и `Ё` считаются одной буквой.
4. `quoteCells` могут иметь `line` (0-based, неубывающий); `fixed` — пробел/знак; `symbol` — положительный integer.
5. Каждый symbol ответа должен встречаться в quote. Для dev fixture можно явно указать `allowUnusedSymbols: true`; production это запрещено. Tutorial не требует исключения: все коды 1–8 встречаются, включая `В=4` в `ПРАВИЛА`.
6. `composeGroups` обязателен только для compose; сравнение идёт по multiset букв, а не по порядку.
7. `double`/`doubleQuestion` lock не может стоять на краю без двух соседей.
8. Tutorial:
   - точные Q/A и quote из `tutorial-content-ru.json`;
   - `completionText` точно равен source `completion`;
   - явный symbol map из `REFERENCE_ANALYSIS.md`;
   - `reward.coins = 0` — наше продуктовое решение;
   - `fact.source = "embedded tutorial"`.
9. Production fact/source обязателен. Dev fixtures маркируются `devOnly: true` и не попадают в runtime progression.
10. Валидатор возвращает структурированные ошибки `{path, code, message}` и человекочитаемый CLI summary; exit code 1 при ошибке.

## 7. Точки интеграции по задачам

| Задача | Разрешённая зона изменений | Не трогать |
|---|---|---|
| T-201 | `package.json`, lockfile, `scripts/`, `tests/`, `src/game/QuoteContentValidator.js`, `src/data/crossword-*`, `public/assets/crossword/`, `docs/CONTENT_IMPORT.md` | Старые scenes/components/platform/economy |
| T-202 | `src/main.js`, новые `src/scenes/Crossword*`, `src/ui/CrosswordLayout.js` | Старая игровая логика, платформенные адаптеры |
| T-203 | `src/game/QuotePuzzleModel.js`, tests | UI/platform/storage |
| T-204 | `src/ui/*`, `CrosswordGameScene`, assets/audio hooks | Старые components, model rules |
| T-205 | `CrosswordProgressRepository`, `EconomyService`, при необходимости `StorageAdapter`, tests | Legacy economy values, cloud payload без отдельного решения |
| T-206A | Runtime mode loader/tutorial UI/tests | Production content pack |
| T-206B | `crossword-content.json`, content docs/reports | Engine/UI, кроме багфиксов по review |
| T-207 | Help services/UI/tests | Platform adapters без отдельного review |
| T-208 | Home/Fact/progression/transactions UI | Online/daily/IAP features |
| T-209 | New visual/audio/responsive only | Legacy scene behavior |
| T-212 | Integration tests, cleanup, docs, platform fixes | Новые P2 features |

Worker может предложить расширение зоны, но должен вынести его в отчёт и получить review контролёра.

## 8. Порядок назначения

```text
T-201 foundation/validator/tutorial fixture
  → T-202 portrait shell
  → T-203 pure model
  → T-204 game UI/input
  → T-205 save/economy
  → T-206A modes/tutorial runtime
  → T-207 helps/locks
  → T-208 progression/fact/reward
  → T-209 visual/audio/responsive
  → T-212 core release hardening
```

T-206B (12 authored puzzles) может идти параллельно после accepted T-201, если есть отдельный content worker. До этого UI проверяется на tutorial и dev fixtures, но не считается контентно готовым.

T-210/T-211 — только после P0. T-103/T-104/T-213 — после M-CROSS-1 и внешних условий.

## 9. Что считается готовностью управления

- [x] Reference APK/video изучены.
- [x] Базовый проект и platform layer изучены.
- [x] Установлены фактические ограничения: no tests, legacy economy=100, cloud only legacy, no new scenes.
- [x] Определены reusable/quarantine modules.
- [x] Уточнены test runner, content contract, source-of-truth и worker file boundaries.
- [ ] Worker branch создана от актуального control HEAD.
- [ ] Worker получил `WORKER_BRIEF.md` и начал T-201.
- [ ] Worker commit проверен контролёром и принят/возвращён.

До появления worker commit реализация остаётся **не начатой**, а не «почти готовой».