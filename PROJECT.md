# 🧩 Экспедиция Ребусов — Паспорт проекта

> **Статус документа:** живой, обновляется контролёром проекта после каждого шага.
> **Владелец:** Пользователь (принимает решения) · **Контролёр:** AI-агент Arena (ведёт задачи, код, проверки)

---

## 1. Что это за проект (факт по коду, 07.12.2026)

**Название в коде:** `rebus-game` / «Экспедиция Ребусов (Word Crossword Game)» / заголовок страницы `Slova Game`.

**Тип:** Казуальная HTML5 словесная игра-кроссворд на **Phaser 3.90 + Vite 5**.
**Целевые платформы (решение владельца 07.12.2026):** **VK (мини-приложения, VK Bridge) + OK (Одноклассники, FAPI SDK) + заработок**. Яндекс Игры — сохранить как рабочую сборку/референс. Детали: `docs/PLATFORMS.md`.

**Масштаб:** ~7 370 строк JS, 60+ файлов в `src/`, 1 коммит в истории (`05a674e 🔥 Релизная версия игры`).

### Игровой цикл (как задумано в коде)
1. **MenuScene** — главное меню, старт, `LoadingAPI.ready()`.
2. **MapScene** — бесконечная карта уровней с виртуализацией узлов, главы/акты, магазин, лидерборд, ежедневные награды/квесты, настройки.
3. **GameScene** — уровень: сетка кроссворда (`CrosswordGrid`) + колесо букв (`WordWheel`), комбо x2/x3/x4+, подсказки (обычная и прицельная), перемешивание.
4. **VictoryModal / BonusChestModal** — победа, сундук, удвоение монет за Rewarded Video.
5. Прогресс сохраняется локально (namespace по платформе) + в облако платформы (Yandex Cloud / VK Storage; у OK пока localStorage), аналитика — через `AnalyticsManager` (Яндекс.Метрика в Yandex-сборке).

### Архитектура (факт)
```
src/
  platform/      Платформенный слой: PlatformManager + адаптеры Yandex/VK/OK/Web,
                 sdkLoader (динамическая загрузка SDK), storageKeys (изоляция сейвов)
  scenes/        Boot, Preload, Menu, Game, Map + TutorialLevels
  components/    14 модалок/UI: Victory, Shop, Settings, DailyReward, DailyQuests,
                 Leaderboard, AdReward, SmartRewarded, Story, BonusChest, HeaderUI,
                 CrosswordGrid, WordWheel, DebugPanel
  managers/      YandexManager (Yandex-адаптер), AnalyticsManager,
                 DailyQuestsManager, DailyRewardManager
  repositories/  StorageAdapter (единственная реализация) + Economy, Progress,
                 Daily, Settings, Purchases, Quests, Cloud, CloudMeta, EventBus
  controllers/   InputController, LevelWorkerManager
  workers/       levelWorker.js (генерация уровней в фоне)
  levelgen/      difficulty, endless-generator, frequency-bands, grid-builder,
                 level-builder, word-tools, game-grid-metrics (.mjs)
  data/          campaign-chapters.js (главы/акты/артефакты/истории)
  fx/            VictoryFX
  utils/         SoundManager, UIBuilder, logger (devLog), safeImage
public/
  assets/UI/     ~45 PNG/JPG (кнопки, иконки, фоны) + дубли в out/
  assets/audio/  bgm_theme.ogg + 5 WAV эффектов
  assets/dictionary/  слова по длинам 3–8 букв + words_all_flat + by_category
  dictionary.json, nouns_ru.json
```

### Монетизация (заложена в коде)
| Тип | Где | Условие |
|---|---|---|
| Interstitial | Victory → Game | Уровень пройден + кулдаун 120 сек + уровень > 3 |
| Rewarded x2 | VictoryModal | Кнопка «Удвоить» |
| Rewarded Coins | AdRewardModal | Не хватает монет на подсказку |
| Покупки | ShopModal | `coin_pack_small/medium/large` = 100/300/1000 монет |

### Что уже исправлено аудитом (`CHANGELOG_AUDIT_FIXES.md`)
18 багов закрыто: 3 версии StorageAdapter → 1, двойные репозитории в BootScene,
миграция данных, бесплатные подсказки, ежедневная награда, таймаут рекламы 5→60 сек,
бейдж награды, consumePurchase, онлайн-синхронизация, падение Worker, SettingsModal,
прицельная подсказка, двойные клики, notifyReady x2, аналитика session_end, EventBus,
dailyClaimed, опечатка MenuScene + чистка логов + safeImage-заглушки.

---

## 2. Роль контролёра проекта (как мы работаем)

**Да, я могу быть контролёром.** Схема работы:

```
Ты (владелец)                Я (контролёр)
─────────────                ─────────────
даёшь цель / идею / ответ  →  разбираю → задачи → код → проверка → отчёт
принимаешь / отклоняешь      ←  показываю результат и риски
```

**Я беру на себя:**
- Формировать задачи из твоих идей (бэклог, приоритеты P0/P1/P2).
- Вносить правки в код, проверять сборку, вести журнал решений.
- Контролировать: что сделано, что в работе, что заблокировано, что дальше.
- Напоминать о рисках (модерация Яндекса, ассеты, платежи) и предлагать варианты.

**От тебя нужно только:** отвечать на мои вопросы и говорить «делаем / не делаем».

**Правила:**
1. Без твоего «да» не меняю геймплей/монетизацию/экономику.
2. Каждое изменение — маленьким шагом + проверка (`npm run build` + ручной сценарий).
3. Всё фиксирую в `docs/DECISIONS.md` и `docs/STATUS.md`.
4. Ветка работы: `arena/ff832f70-cross` (текущая). Публикация — только после твоего подтверждения.

---

## 3. Решения владельца (07.12.2026)

1. **Цель:** публикация сейчас в **VK и OK** + **зарабатывать на игре**.
2. **Приоритет:** на усмотрение контролёра (контролёр выбрал: мультиплатформенность → монетизация → стабильность).
3. **Беспокойства:** владелец не знает — контролёр разбирается сам (аудит + разведка платформ выполнены, см. `docs/PLATFORMS.md`).
4. **Сроки:** без дедлайна, работаем по шагам с отчётами после каждого шага.

Шаг 1 (T-100), VK-адаптер (T-101) и OK-адаптер (T-102) реализованы: `VITE_PLATFORM`, `src/platform/`, динамическая загрузка SDK, изоляция ключей, сборки `dist-yandex/vk/ok/web`. Следующий шаг — проверить Yandex-сборку в боевом сценарии и получить данные для публикации (HTTPS + кабинеты VK/OK). Затем — T-103 (платежи с серверной проверкой). Инструкция: `docs/PUBLISH_VK_OK.md`.

---

## 4. Связанные документы
- `docs/ROADMAP.md` — этапы и вехи
- `docs/TASKS.md` — бэклог задач с приоритетами
- `docs/STATUS.md` — текущий статус, риски, блокеры
- `docs/DECISIONS.md` — журнал решений владельца
- `CHANGELOG_AUDIT_FIXES.md` — что уже исправлено аудитом
- `README.md` — описание для GitHub/разработчиков
