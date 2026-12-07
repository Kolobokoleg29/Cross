# 🌐 Платформы: Yandex vs VK vs OK — стратегия

> Дата: 07.12.2026 · Контролёр: AI-агент Arena
> Цель владельца: **публикация в VK и OK + заработок**. Yandex — сохранить как рабочую сборку, но не единственную.

## 1. Что было и что стало

**Было (на момент аудита):** игра жёстко привязана к **Яндекс Играм**:
- `index.html`: `<script src="https://yandex.ru/games/sdk/v2">` + Яндекс.Метрика `111028773` (грузились всегда).
- `src/managers/YandexManager.js` — единственный платформенный слой; 9 файлов, 79 обращений.

**Стало (07.12.2026):**
- `src/platform/PlatformManager.js` + адаптеры `YandexAdapter`, `VkAdapter`, `OkAdapter`, `WebAdapter`.
- Игровой код импортирует `platform` из `src/platform/index.js`; `YandexManager` остался только внутри Yandex-адаптера.
- `src/platform/sdkLoader.js` грузит только SDK текущей сборки; `index.html` очищен.
- `src/platform/storageKeys.js` изолирует сейвы (`yandex:*`, `vk:*`, `ok:*`, `web:*`) и мигрирует старые ключи.
- Сборки: `npm run build:yandex|build:vk|build:ok|build:web` (проверены 07.12.2026).

**Вывод:** геймплей (`GameScene`, `MapScene`, `levelgen`, воркер) платформо-независим. Платформенная логика сосредоточена в `src/platform/`.

## 2. Что требуют VK и OK (разведка 07.12.2026)

### VK — мини-приложения / Direct Games (VK Bridge)
- Библиотека: **`@vkontakte/vk-bridge`** (npm, не CDN). Инициализация: `bridge.send('VKWebAppInit')`.
- Хранилище: `VKWebAppStorageSet/Get` (облако VK вместо Yandex Cloud).
- Реклама: `VKWebAppShowNativeAds` (interstitial + rewarded). Монетизация через **AppsCentrum Media Adv** (тип «VK Mini App / Direct Games»).
- Покупки: `VKWebAppShowOrderBox` (`type: 'item'`) + **обязательный серверный обработчик** биллинга (`get_item`, `order_status_change`, https://vk.com/dev/payments_callbacks). Без сервера платежи не заработают.
- Создание приложения: https://vk.com/apps?act=manage → заполнить название/описание/скриншоты → указать **HTTPS-адрес игры** (iframe). Widescreen-режим рекомендуется.
- Важно: монетизацию через покупки/рекламу могут подключить **только юрлица и ИП**.

### OK — Одноклассники (FAPI SDK)
- Библиотека: **`//api.ok.ru/js/fapi5.js`** + `FAPI.init({api_server, apiconnection, web_server, application_key, session_key, session_secret_key})`. После каждого перехода внутри iframe — повторный `FAPI.init`.
- Платформа приложения: **HTML (Mobile)** / `MOBILE_HTML`, запуск в iframe (`m.ok.ru/game/<id>`).
- Покупки: `FAPI.UI.showPayment` (валюта/предметы), подписки `showPaymentSubscription`. Реклама: `FAPI.UI.setBannersCount`, `isAdBlockEnabled`, видеореклама через OKSDK (`Ads.prepareMidroll/showMidroll`).
- Соцмеханики: `postMediatopic`, `showInvite`, `showNotification`, `showRatingDialog`, REST через `FAPI.Client.call`.
- Создание: каталог приложений ОК → получить **Application ID + публичный/секретный ключи** → модерация через Jira (`api-support@ok.ru`).
- Требования: играбельность на iPhone 5s / Nexus 5, современные браузеры, заглушка на неподдерживаемых.

### Сравнение
| Возможность | Yandex (сейчас) | VK (Bridge) | OK (FAPI) |
|---|---|---|---|
| Инициализация | `YaGames.init()` | `VKWebAppInit` | `FAPI.init(...)` |
| Готовность | `LoadingAPI.ready()` | `VKWebAppInit` resolved | `FAPI.init` callback |
| Геймплей-границы | `GameplayAPI.start/stop` | нет аналога (свои события) | нет аналога |
| Облако | `player.getData/setData` | `VKWebAppStorage*` | REST `FAPI.Client.call` |
| Interstitial | `adv.showFullscreenAdv` | `VKWebAppShowNativeAds` | OKSDK Ads / FAPI |
| Rewarded | `adv.showRewardedVideo` | `VKWebAppShowNativeAds` (rewarded) | OKSDK Ads |
| Покупки | `payments.purchase` | `VKWebAppShowOrderBox` + сервер | `FAPI.UI.showPayment` |
| Лидерборд | `leaderboards` | VK API (сервер) | REST |
| Аналитика | Метрика `ym()` | VK Bridge events / своя | своя / REST |

## 3. Стратегия контролёра (предлагается)

**Один код — три сборки.** Не плодить три копии игры.

1. **Абстракция:** `src/platform/` — интерфейс `IPlatformAdapter` (`init`, `ready`, `gameplayStart/Stop`, `showInterstitial`, `showRewarded`, `purchase`, `restorePurchases`, `loadCloud/saveCloud`, `setLeaderboardScore`, `share/invite`).
   Реализации: `YandexAdapter` (существующий YandexManager как есть), `VkAdapter`, `OkAdapter`, `WebAdapter` (нулевой, для localhost/GitHub Pages).
2. **Выбор платформы:** `VITE_PLATFORM=yandex|vk|ok|web` (по умолчанию `web` для локальной разработки). В `index.html` SDK грузится **динамически только в своей сборке** (сейчас Yandex SDK вшит безусловно — это надо убрать).
3. **Сборки:** `npm run build:vk`, `build:ok`, `build:yandex` → отдельные `dist-vk/`, `dist-ok/`, `dist-yandex/` (ZIP для загрузки в кабинеты). Изолированные ключи localStorage на платформу (чтобы сейвы не смешивались).
4. **Отказоустойчивость:** если SDK не загрузился — игра работает как `web` (не падает). Это критично для модерации и AdBlock.
5. **Монетизация по этапам:**
   - Этап A (без сервера): реклама (VK Native Ads / OK Ads) + rewarded за монеты. Даёт доход без бэкенда.
   - Этап B (с сервером): покупки VK (`ShowOrderBox` + callbacks) и OK (`showPayment`). Требует HTTPS-хостинг + сервер + статус юрлица/ИП для VK.
6. **Альтернатива — GamePush:** агрегатор, который публикует в VK Games и др. из одного SDK. Быстрее, но зависимость от посредника и его комиссии. Контролёр рекомендует **прямые SDK** (полный контроль, без посредника), GamePush — запасной вариант.

## 4. Что нужно от владельца (не блокер для старта, блокер для публикации)
- [ ] Создать приложения в кабинетах VK (`vk.com/apps`) и OK (каталог приложений) — получить ID/ключи. Контролёр подготовит инструкции пошагово.
- [ ] HTTPS-хостинг для игры (iframe-адрес) — VK/OK требуют HTTPS.
- [ ] Для покупок VK: сервер для биллинг-колбэков + статус юрлица/ИП.
- [ ] Скриншоты/иконка/описание для карточек VK/OK (можно сгенерировать из игры).

## 5. Порядок работ (статус на 07.12.2026)
1. ✅ **Шаг 1 (T-100):** `VITE_PLATFORM` + динамическая загрузка SDK + `WebAdapter` + изоляция ключей. Yandex-сборка не ломается.
2. ✅ **Шаг 2 (T-101):** `VkAdapter` (init, storage, ads) + сборка `dist-vk` + инструкция по созданию приложения в VK. Live-тест — после кабинета.
3. ✅ **Шаг 3 (T-102):** `OkAdapter` (init, ads) + сборка `dist-ok` + инструкции по созданию приложения в OK. Live-тест — после кабинета.
4. 🔲 **Шаг 4 (T-103):** покупки (VK сервер + OK showPayment) + лидерборды + соцмеханики. Требует HTTPS + сервер + юрлицо/ИП для VK.
5. 🔲 **Шаг 5 (T-104):** публикация, модерация, договоры на монетизацию, аналитика дохода.

Инструкция для владельца: `docs/PUBLISH_VK_OK.md`.
