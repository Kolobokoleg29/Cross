# 🗺️ Дорожная карта — Кейворд: кроссворды и цитаты

> Обновляется контролёром после каждого решения владельца.

## Этап 0 — Аудит и стабилизация ✅ (выполнено до 07.12.2026)
- [x] Единая реализация StorageAdapter, singleton-репозитории
- [x] Фиксы экономики, ежедневной награды, рекламы, Worker, модалок
- [x] safeImage-заглушки вместо «битых» текстур
- [ ] **Прогнать `npm install && npm run build`** в чистой среде (в аудите сборка не выполнялась)
- [ ] Ручной regression-тест 4 сценариев из CHANGELOG (покупки, офлайн, награда, подсказка)

## Этап 1 — Мультиплатформенность: VK + OK + Yandex 🔄 (цель владельца 07.12.2026)
> Стратегия: один код — три сборки (`VITE_PLATFORM=yandex|vk|ok|web`). Детали: `docs/PLATFORMS.md`.
- [x] **Шаг 1:** `VITE_PLATFORM` + динамическая загрузка SDK (убрать безусловный Yandex SDK из `index.html`) + `WebAdapter` + изоляция ключей localStorage. ✅ 07.12.2026.
- [x] **Шаг 2:** `VkAdapter` (VK Bridge: init, storage, Native Ads) + `npm run build:vk` → `dist-vk/` + инструкция по созданию приложения в VK. ✅ Код готов; live-тест/модерация — после кабинета и HTTPS.
- [x] **Шаг 3:** `OkAdapter` (FAPI: init, ads) + `npm run build:ok` → `dist-ok/` + инструкции по созданию приложения в OK. ✅ Код готов; live-тест/модерация — после кабинета и HTTPS.
- [ ] **Шаг 4:** Покупки (VK `ShowOrderBox` + сервер колбэков, OK `showPayment`), лидерборды, соцмеханики.
- [ ] **Шаг 5:** Публикация в VK/OK, модерация, аналитика дохода.

## Этап 1c — Воспроизведение референса Crostic/Cross 🔄 (текущий)

> Основание: `REFERENCE_ANALYSIS.md`, `GAME_SPEC.md`, `TASKS.md`, `ACCEPTANCE.md`, `PROJECT_AUDIT.md`, `WORKER_BRIEF.md`. Worker реализует, контролёр только управляет и проверяет. Ветка worker: `arena/b13eadef-cross`.

- [x] Исследовать XAPK: manifest, Unity, assets, TextAssets, localization, IL2CPP strings, аудио/экономика.
- [x] Исследовать видео: 336.537 с, кадры/OCR, tutorial, 4 режима, hints/review/locks/50-50, daily/shop/win.
- [x] Зафиксировать: механика «ответы → числовой код → цитата»; production уровни в XAPK отсутствуют.
- [x] Исследовать проект-основу: platform adapters reusable, старые Menu/Map/Game/WordWheel в карантин; cross save/экономика отделены от legacy.
- [x] **T-201:** test foundation, tutorial fixture, content schema/validator, asset whitelist. ✅ R-004.
- [ ] **T-202:** portrait shell/new scene graph. 🔄 changes_requested R-007: high-DPI backing store.
- [ ] **T-203…T-209 (P0):** portrait shell, model, quote/keyboard UI, cross save/economy, runtime modes, helps, progression/fact/win, visual/audio pass.
- [ ] **T-206B:** 12+ authored/licensed пазлов (может идти параллельно после T-201).
- [ ] **T-210/T-211 (P1):** daily/statistics/shop, lives/one-hand/free hint/quests.
- [ ] **T-212:** automated integration, all platform builds, offline/SDK hardening, performance, release docs.
- [ ] После M-CROSS-1 вернуться к live VK/OK, T-103/T-104, legal/asset approval and monetization.

## Этап 1b — Готовность к модерации (Yandex + VK + OK) 🔲
- [ ] Проверить `LoadingAPI.ready()` / `VKWebAppInit` / `FAPI.init`, паузу звука при сворачивании, лимиты localStorage
- [ ] Проверить AdBlock/офлайн-фоллбэки рекламы и платежей (игра не падает без SDK)
- [ ] Добавить недостающие ассеты: `wheel_node.png`, `icon_badge.png`, `icon_hand.png` (сейчас заглушки)
- [ ] Проверить иконку, описание, возрастной рейтинг, скриншоты для карточек VK/OK/Yandex
- [ ] Тест на мобильном (720×1280, FIT, тач, iOS AudioContext)

## Этап 2 — Контент и баланс 🔲
- [ ] Аудит словаря: дубли, редкие/непонятные слова, слова по длинам 3–8
- [ ] Баланс сложности по главам (`campaign-chapters.js` + `levelgen/difficulty.mjs`)
- [ ] Туториал: проверить `TutorialLevels.js` на первых уровнях
- [ ] Ежедневные квесты/награды: баланс монет vs цен подсказок

## Этап 3 — Монетизация и аналитика 🔲
- [ ] Проверить товары `coin_pack_*` в консоли Яндекса, restorePurchases
- [ ] Проверить кулдаун Interstitial 120 сек, Rewarded x2, AdRewardModal
- [ ] Проверить события Метрики: level_start, levelCompleted, session_end, dailyClaimed
- [ ] A/B идеи: цены подсказок, размер наград (только после данных)

## Этап 4 — Рост и удержание 🔲 (по желанию владельца)
- [ ] Новые механики (по выбору владельца)
- [ ] Лидерборд, пуши/напоминания, сезонные события
- [ ] Оптимизация FPS на слабых устройствах (MapScene culling уже есть)

## Вехи
| Веха | Критерий готовности | Статус |
|---|---|---|
| M0 Стабильная сборка | `npm run build` без ошибок, игра запускается локально | 🔲 |
| M1 Модерация пройдена | Игра принята в Яндекс Играх | 🔲 |
| M2 Первые игроки | Аналитика показывает сессии/уровни | 🔲 |
| M3 Баланс v1.0 | Словарь и экономика проверены на живых данных | 🔲 |

> Контролёр: веха закрывается только после подтверждения владельца.
