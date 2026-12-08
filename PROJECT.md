# 🧩 Кейворд: кроссворды и цитаты — Паспорт проекта

> **Статус документа:** живой, обновляется контролёром проекта после каждого шага.
> **Владелец:** Пользователь (принимает решения) · **Контролёр:** AI-агент Arena (исследует, ставит задачи worker и проверяет) · **Реализация:** worker `arena/b13eadef-cross`.
>
> **07.12.2026:** роль ассистента изменена — он больше не пишет реализацию сам. Активный документ для исполнителя: `WORKER_BRIEF.md`; фактический аудит базы: `PROJECT_AUDIT.md`.

---

## 1. Что это за проект (факт по коду, 07.12.2026)

**Название продукта:** «Кейворд: кроссворды и цитаты»; короткое имя в игровых экранах — «Кейворд». Технический package identifier остаётся `rebus-game`.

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
Ты (владелец)                Я (контролёр)                       Worker
─────────────                ─────────────                       ──────
даёшь цель / решение      →  исследую, ТЗ, приоритеты         →  пишет код
принимаешь результат      ←  diff/tests/runtime review        ←  commit + отчёт
```

**Я беру на себя:**
- Исследовать референс, код, платформы и риски.
- Формировать ТЗ, backlog, acceptance criteria и конкретные assignments.
- Назначать одну задачу worker, проверять commit diff, запускать tests/build/runtime и принимать/возвращать.
- Вести `REVIEW_LOG.md`, `TASKS.md`, `docs/DECISIONS.md`, `docs/STATUS.md`.
- Не писать реализацию новой игры и не подменять worker.
- Напоминать о внешних блокерах: HTTPS, кабинеты VK/OK, legal/assets, backend payments.

**От тебя нужно только:** отвечать на мои вопросы и говорить «делаем / не делаем».

**Правила:**
1. Без твоего «да» не меняю цели/монетизацию/экономику на уровне продукта.
2. Каждое изменение — маленьким шагом worker + независимая проверка контролёра (`npm test`, validator, build, runtime).
3. Всё фиксирую в `docs/DECISIONS.md`, `docs/STATUS.md` и `REVIEW_LOG.md`.
4. Control branch: `arena/ff832f70-cross`. Worker branch: `arena/b13eadef-cross`. Публикация/merge — только после review и твоего подтверждения.

---

## 3. Решения владельца (07.12.2026)

1. **Цель:** публикация сейчас в **VK и OK** + **зарабатывать на игре**.
2. **Приоритет:** на усмотрение контролёра (контролёр выбрал: мультиплатформенность → монетизация → стабильность).
3. **Беспокойства:** владелец не знает — контролёр разбирается сам (аудит + разведка платформ выполнены, см. `docs/PLATFORMS.md`).
4. **Сроки:** без дедлайна, работаем по шагам с отчётами после каждого шага.

Шаг 1 (T-100), VK-адаптер (T-101) и OK-адаптер (T-102) реализованы ранее. После исследования референса приоритет изменён: сначала воспроизведение quote-decoding P0 по `GAME_SPEC.md`, затем M-CROSS-1, live-проверки и T-103/T-104. T-201 принят (R-004); текущее назначение: `WORKER_BRIEF.md` T-202.

---

## 4. Связанные документы
- `PROJECT_AUDIT.md` — фактический аудит базового проекта и решения интеграции
- `REFERENCE_ANALYSIS.md` — исследование APK/видео
- `GAME_SPEC.md` — ТЗ новой игры
- `TASKS.md` — backlog worker
- `WORKER_BRIEF.md` — активное задание T-202
- `WORKER_BRIEF_T-201.md` — принятое задание T-201
- `ACCEPTANCE.md` — критерии приёмки
- `REVIEW_LOG.md` — журнал review
- `docs/ROADMAP.md` — этапы и вехи
- `docs/TASKS.md` — platform/legacy backlog
- `docs/STATUS.md` — текущий статус, риски, блокеры
- `docs/DECISIONS.md` — журнал решений владельца
- `docs/PUBLISH_VK_OK.md` — публикация
