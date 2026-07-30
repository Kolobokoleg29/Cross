```markdown
# 🧩 Экспедиция Ребусов (Word Crossword Game)

Казуальная HTML5 словесная игра-кроссворд на **Phaser 3** и **Vite**, разработанная под платформу **Яндекс Игры**.

![Phaser 3](https://img.shields.io/badge/Phaser-v3.90.0-blue)
![Vite](https://img.shields.io/badge/Vite-v5.4-purple)
![Platform](https://img.shields.io/badge/Platform-Yandex%20Games-red)

---

## 🚀 Особенности Проекта

* **Бесконечная карта уровней (`MapScene`)**: Динамическая генерация и виртуализация узлов (Culling) — высокий FPS даже на мобильных устройствах.
* **Генерация уровней в Web Worker**: Расчет кроссвордов вынесен в фоновый поток (`levelWorker.js`), что исключает фризы основного потока.
* **Game Juice & Combo FX**: Система комбо (`x2`, `x3`, `x4+`), импакт-shake камеры, динамический pitch звуков и визуальные эффекты.
* **Облачная синхронизация**: Пополевое слияние сейвов (P0 Merge) между `localStorage` и `Yandex Cloud`.
* **Устойчивая монетизация**:
  * Interstitial реклама с кулдауном и пропуском в туториале.
  * Rewarded Video (Удвоение монет на экране победы, покупки подсказок).
  * Безопасные фоллбэки для AdBlock и офлайн-режима.
* **Оптимизированный Memory Management**: Безопасный `teardown`/`cleanup` на всех сценах и компонентах, предотвращающий утечки памяти.

---

## 🛠️ Архитектура и Структура Проекта

```text
tab/
├── public/
│   ├── assets/              # Графические и аудио ресурсы (UI, звуки, фоны)
│   ├── dictionary.json      # Базовый словарь
│   └── index.html           # Точка входа HTML (Yandex SDK script)
├── src/
│   ├── components/          # Модальные окна и UI-элементы (VictoryModal, SettingsModal, CrosswordGrid)
│   ├── controllers/         # Контроллеры ввода и воркера (InputController, LevelWorkerManager)
│   ├── data/                # Конфиги глав, туториалов и артефактов (campaign-chapters.js, TutorialLevels.js)
│   ├── fx/                  # Визуальные эффекты (VictoryFX)
│   ├── managers/            # Singleton-менеджеры (YandexManager, AnalyticsManager, DailyQuestsManager)
│   ├── scenes/              # Сцены Phaser (BootScene, PreloadScene, MenuScene, MapScene, GameScene)
│   ├── utils/               # Утилиты и атомарный сторадж (Storage.js, SoundManager.js, UIBuilder.js)
│   ├── workers/             # Фоновые процессы (levelWorker.js)
│   └── main.js              # Инициализация Phaser.Game
├── package.json
└── vite.config.js

```

---

## ⚙️ Установка и Запуск

### Требования

* **Node.js**: v18.0.0 или выше
* **npm**: v9.0.0 или выше

### 1. Установка зависимостей

```bash
npm install

```

### 2. Запуск в режиме разработки (Dev Server)

```bash
npm run dev

```

Игра запустится по адресу: `http://localhost:3000/`

*(В локальном режиме `YandexManager` автоматически включает Mock-режим с имитацией LocalStorage).*

### 3. Сборка для Продакшена (Production Build)

```bash
npm run build

```

Итоговый бандл для загрузки в консоль Яндекс Игр будет в папке `/dist`.

---

## 💾 Паттерн Управления Состоянием (`Storage.commit`)

Для предотвращения рассинхрона данных (State Divergence) все изменения баланса монет, уровня и прогресса выполняются через **атомарные транзакции**:

```javascript
// Пример добавления монет
Storage.commit((draft) => {
    draft.coins += 50;
});

```

Любое изменение автоматически дублируется в `localStorage` и асинхронно отправляется в **Yandex Cloud**.

---

## 📊 Рекламная Сетка (Monetization Matrix)

| Тип рекламы | Место показа | Триггер / Условие |
| --- | --- | --- |
| **Interstitial** | `VictoryModal` -> `GameScene` | Пройден уровень + кулдаун 120 сек + Уровень > 3 |
| **Rewarded (x2)** | `VictoryModal` | Кнопка «Удвоить (+X 🪙)» |
| **Rewarded (Coins)** | `AdRewardModal` | Недостаточно монет при покупке подсказки |

---

## 🐞 Горячие клавиши (Debug Mode)

В режиме разработки (`localhost`) в `GameScene` доступна **Дебаг-панель**:

* **Нажмите `D**` — открыть/закрыть панель дебага.
* **Функции**: Авто-победа, выбор любого уровня, сброс прогресса, добавление монет.

---

## 📝 Чек-лист перед засылкой на Модерацию Яндекса

* [x] Проверен вызов `ysdk.features.LoadingAPI.ready()` на `PreloadScene`.
* [x] Иконка и описание соответствуют требованиям Яндекса.
* [x] Отсутствуют P0/P1 ошибки при сбоях сети / AdBlock.
* [x] Корректно отрабатывает пауза звуков при свертывании вкладки.
* [x] Объем `localStorage` сжат и зажат лимитами (`masterHistory.slice(-50)`).

```
