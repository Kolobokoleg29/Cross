# 📝 Журнал решений — Экспедиция Ребусов

> Каждое решение владельца фиксируется здесь с датой. Без записи решение не считается принятым.

## 07.12.2026 — Старт управления проектом
- **Решение:** Контролёром проекта назначен AI-агент Arena. Владелец даёт цели/ответы, контролёр формирует задачи, вносит правки, проверяет и отчитывается.
- **Создано:** `PROJECT.md`, `docs/ROADMAP.md`, `docs/TASKS.md`, `docs/STATUS.md`, `docs/DECISIONS.md`.
- **Ожидается от владельца:** ответы на 4 вопроса (цель, приоритет, беспокойства, сроки).

## 07.12.2026 — Цель: публикация в VK и OK + заработок
- **Решение владельца:** Публикация сейчас на VK и OK, зарабатывать на игре.
- **Приоритет:** на усмотрение контролёра.
- **Беспокойства:** владелец не знает, контролёр разбирается сам.
- **Срок:** без дедлайна, по шагам.
- **Влияние:** переприоритизация бэклога — мультиплатформенность (VK Bridge + OK FAPI) и монетизация выходят на первый план. Yandex остаётся как референс/третья платформа, но не единственная. См. `docs/PLATFORMS.md`.
- **Статус:** принято.

## 07.12.2026 — Архитектура: один код, четыре сборки
- **Решение:** `VITE_PLATFORM=yandex|vk|ok|web`; `src/platform/PlatformManager` + адаптеры. Игровой код использует `platform`, а не `YandexManager` напрямую. SDK грузятся динамически только для своей платформы. Сейвы изолированы префиксами `yandex:`, `vk:`, `ok:`, `web:` с автоматической миграцией старых ключей.
- **Причина:** VK/OK требуют своих SDK; нельзя держать три копии игры или ломать Yandex.
- **Монетизация:** на первом этапе только реклама (без сервера). Покупки VK/OK отключены до серверной проверки платежей (T-103), чтобы не было небезопасной клиентской выдачи товаров.
- **Статус:** принято и реализовано (T-100/T-101/T-102). Сборки `dist-*` проверены; live-тесты ждут кабинетов/HTTPS.

## 07.12.2026 — Переход к воспроизведению Crostic/Cross

- **Роль:** ассистент — director/controller; реализацию выполняет worker в `arena/b13eadef-cross`. Ассистент исследует референс, формирует задания, проверяет commits и принимает/возвращает этапы.
- **Материалы:** Google Drive `Cross` изучен; XAPK и видео объединены и проверены. Подтверждены package `com.severex.cross.word.puzzle.logic`, versionCode `75046`, ролик 336.537 с.
- **Механика:** основной режим — вопросы/ответы → числовой код → цитата. Пересекающийся кроссворд в референсе не подтверждён. В APK нет production-каталога уровней; tutorial найден и извлечён.
- **Контентная стратегия:** tutorial переносим как проверяемый fixture; первый production pack — 12+ authored/licensed пазлов, 4 режима. Не имитируем сетевой backend референса.
- **Реализация:** Phaser 3 + Vite, local-first, portrait 610×1356, чистая `QuotePuzzleModel`, schema validator/autoplay, platform-prefixed saves и transactional economy. Старые WordWheel/Map/rebus сцены выводятся из основного flow.
- **Assets:** extracted sprites пригодны для прототипа после отбора/provenance; публичный релиз требует отдельного решения о правах/замене. APK/MP4/RAR/native binaries в Git и dist не включаются.
- **План:** `REFERENCE_ANALYSIS.md` → `GAME_SPEC.md` → `TASKS.md` (T-201…T-213) → независимая проверка по `ACCEPTANCE.md`. Назначен T-201, но worker branch на момент проверки отсутствует.
- **Статус:** принято для исполнения; worker-код ещё не принят.

## 07.12.2026 — Роль: только управление, реализация у worker

- **Решение владельца:** ассистент отвечает только за управление созданием. Нужно изучить проект-основу, подготовить назначения; далее работы назначаются сотруднику. Ассистент не пишет реализацию.
- **База:** `arena/b13eadef-cross` должна исходить из актуального `origin/arena/ff832f70-cross`, а не из `main`. На момент решения ветка worker отсутствует.
- **Аудит:** `PROJECT_AUDIT.md` фиксирует reusable platform layer и legacy карантин. Новые сцены `Crossword*` создаются отдельно; старые Menu/Map/Game/WordWheel не регистрируются.
- **Экономика/save:** cross profile живёт в `<platform>:cross:save:v1` через `StorageAdapter`; 0 стартовых монет; legacy `EconomyRepository`/`game_economy` (100 монет по умолчанию) не читается и не изменяется.
- **Cloud:** `platform.saveData()` не является cross save. Cross-cloud sync не имитируется; отдельная задача после P0.
- **Тесты:** T-201 вводит Vitest, `npm test`, `npm run validate:levels`; чистая модель/validator без Phaser/DOM.
- **Первое задание:** T-201 по `WORKER_BRIEF.md`; готово к назначению, ожидает worker branch/commit.
- **Статус:** принято.

## Шаблон новой записи
```
## ДД.ММ.ГГГГ — Тема
- Решение: ...
- Причина: ...
- Влияние на задачи: T-XXX ...
- Статус: принято / отклонено / отложено
```

## 07.12.2026 — T-201 accepted, T-202 assigned

- **Review:** независимая проверка worker commit `07a0b825b2f6448dcf7a5a3d319b2e72600c8b04`: clean `npm ci`, 27/27 tests, validator 11 valid puzzles, `npm run build:all` PASS.
- **Решение:** T-201 `accepted` (R-004); это content foundation, не готовая игра. T-202 назначен (R-005), следующее задание — portrait shell/new scene graph.
- **Неблокирующие риски:** dev tree audit имеет 5 advisories, production-only audit 0; отдельная dependency assessment назначена в T-212. Reference assets остаются `reference-only-unverified` до legal approval/replacement.
- **Граница:** T-203+ не начинать до accepted T-202. Контролёр реализацию не пишет.

## 07.12.2026 — T-202 returned for high-DPI correction

- **Review:** worker commit `a844d10508dcba02265575070bec18b58e5af6d2` проходит tests/builds и базовые Chromium Home/Game/Back сценарии, но top-level Phaser `resolution` не меняет canvas backing store.
- **Решение:** `changes_requested` (R-007). На DPR2 фактический canvas остаётся 610×1356; диагностика `resolution: 2` не доказывает high-DPI. T-203+ не начинать.
- **Исправление:** worker продолжает от текущего T-202 HEAD обычным fix commit, без force-push; реализует реальный high-DPI backing store и DPR2 runtime regression evidence. После accepted контролёр отдельно интегрирует T-202.

## 08.12.2026 — Рамки подготовки polish после M-CROSS-1

- **VK/OK:** подготовка идёт параллельно; live-service доступ пока отсутствует.
- **Контент:** 13 пазлов для закрытого теста, 30 — для публичного релиза.
- **Ассеты:** extracted runtime-ассеты будут заменены на собственные/лицензированные; reference evidence не является runtime allowlist.
- **Монетизация:** разрешены rewarded, interstitial и banner; это не отменяет подтверждение rewarded callback и не разрешает fake ads/live-success.
- **Первый проход:** только core gameplay и меню. Gameplay заморожен на принятом publishable vertical slice.
- **Аналитика:** штатная аналитика VK/OK и единый безопасный каталог событий; без сторонней SDK и персональных данных.
- **Название:** «Кейворд: кроссворды и цитаты»; короткое «Кейворд» для тесных экранов.
- **Исходники:** доступны APK, видео и уже извлечённые ресурсы/данные; отдельного исходного C#/Unity-проекта и production CSV нет.
- **Устройства:** mobile-first Android/iOS, портрет 360×640–430×932 CSS px, актуальные Chrome/Safari; desktop smoke.
- **Приёмка:** первый проход принимается по критериям закрытого Web-теста, без pixel-perfect.
- **Порядок:** сначала заполнить R1–R9 и сформировать bounded backlog, затем отдельно согласовать реализацию. План: `docs/polish/REFERENCE_STUDY_PLAN.md`; критерии: `docs/polish/ACCEPTANCE.md`.
- **Статус:** принято; reference-анализ разрешён, реализация polish пока не разрешена.
- **Результат research/plan 08.12.2026:** R1–R9, gap analysis и bounded backlog подготовлены; controller-style validation `203/203 PASS`. Ревью: `docs/polish/reference/reference-plan-review.md`. Runtime/gameplay/content/assets не изменены; extracted PNG/atlas caches исключены из Git. Для реализации требуется отдельное назначение.

## 09.12.2026 — Собственная SVG-графика в runtime

- **Решение:** вариант 1 внедрён. Все 18 прежних reference-only runtime PNG заменены прозрачными PNG, сгенерированными из оригинальных SVG; дополнительно подключены `play`, `shop`, `daily_card` и `trophy`.
- **Provenance:** `public/assets/crossword/manifest.json` переведён на `schemaVersion: 2`, `licenseStatus: project-created`, SHA-256 исходников и runtime PNG. Источники находятся только в `art-src/`, генератор — `npm run art:export`.
- **Проверка:** SVG-холсты не содержат фонового прямоугольника или встроенных растровых изображений; все runtime PNG имеют RGBA и `alpha=0` в углах. Точных бинарных совпадений с 1 331 reference raster image не найдено.
- **Runtime:** иконки и иллюстрации используются на Home/Game/Fact; широкие панели и кнопки рендерятся через 9-slice, чтобы не растягивать скругления. Reference-каталог остаётся evidence и не входит в production allowlist/build.
- **Статус:** принято.
