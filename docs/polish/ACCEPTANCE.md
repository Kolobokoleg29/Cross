# Приёмка bounded polish: закрытый Web-тест

Дата: 08.12.2026. Применяется после reference-анализа и отдельного разрешения на реализацию. До этого документ описывает критерии, но не разрешает менять игру.

## 1. Границы

**In scope:** доказанные улучшения композиции, читаемости, состояний, адаптивности и меню core gameplay; замена extracted runtime-ассетов; название продукта; событийная модель платформенной аналитики; 13 существующих пазлов.

**Frozen:** правила ввода/раскрытия, symbol map, validator semantics, stable puzzle IDs/order, progression/unlock, campaign rewards, replay reward 0, tutorial source/content, locks/50-50 guards, save schema v1, Fact heading/next/final behavior, accepted touch/audio/offline contracts.

**Out of scope:** T-211, T-213, платежи/restore/leaderboards, fake online success, сервер Crostic, pixel-perfect, 30-puzzle public pack, live cabinet/real-device claims без доступа.

Любое необходимое отклонение от frozen behavior сначала выделяется в отдельную задачу и согласуется; скрытая смена механики под видом polish не принимается.

## 2. Целевая матрица

| Профиль | Viewport / проверка |
|---|---|
| Малый телефон | 360×640 CSS px, touch |
| Основной телефон | 390×844 CSS px, touch; дополнительно DPR2 |
| Широкий телефон | 430×932 CSS px, touch |
| Прежний tablet regression | 596×1280, чтобы не сломать принятый T-209/T-210 |
| Desktop smoke | 1440×1000, мышь и физическая клавиатура; не основной gameplay layout |
| Ориентация | Portrait; landscape не обязан поддерживать полноценную игру, но не должен давать белый экран |

Локальный Chromium/WebKit emulation подтверждает только браузерный движок и viewport, а не реальные Android/iOS, Safari OS integration, звук, память или термальный throttling. Такие пункты получают `BLOCKED/UNVERIFIED`, пока нет устройства/доступа.

## 3. Обязательные gates

### G0. Reference и scope

- [ ] R1–R9 заполнены; observed/inferred/unknown разделены, у каждого существенного вывода есть evidence.
- [ ] Описаны элементы/композиция уровней и меню, состояния, image construction и доступные code/data conventions.
- [ ] Отсутствие исходного C#/CSV не скрывается; неподтверждённые схемы помечены как proposed.
- [ ] Backlog содержит только ограниченные P0/P1-задачи закрытого теста; P2/OUT вынесены.
- [ ] Для каждой implementation-задачи есть before, expected after, acceptance IDs и regression checks.

### G1. Core gameplay presentation

- [ ] Home → tutorial/обычный пазл → Fact/Win → Next/Home проходит без тупиков и placeholder-навигации.
- [ ] Quote, ответы, clue, numeric codes, caret/selection, locks, keyboard и hint/review/50-50 визуально различимы во всех своих состояниях.
- [ ] Правильный ввод раскрывает связанные клетки; ошибочный не раскрывает; завершение и награда происходят один раз — поведение не изменено.
- [ ] Длинные clue/quote/answer/fact не обрезаются без доступа к полному тексту; scroll/expand не конфликтует с вводом.
- [ ] Все четыре режима имеют корректные подписи `Вопрос:`/`Загадка:` и уже принятую семантику.
- [ ] Модальные окна блокируют игровой ввод; Back/close/save/resume не оставляют невидимых интерактивных слоёв.
- [ ] Нет решений/ответов в UI, accessibility tree, DOM или production logs до решения.

### G2. Menu, название и базовый UX

- [ ] Home/меню содержит только работающие действия; недоступное действие честно disabled/объяснено.
- [ ] Полное название **«Кейворд: кроссворды и цитаты»** используется в title/catalog metadata; короткое **«Кейворд»** допустимо в тесной шапке.
- [ ] Старое рабочее название, legacy rebus/WordWheel/map-переходы, TODO, Lorem, placeholder keys и debug overlay отсутствуют в пользовательском flow.
- [ ] Settings/statistics/shop/daily, если присутствуют, сохраняют принятое поведение и не расширяют scope.
- [ ] Основные действия доступны touch и mouse; keyboard focus/ввод не приводит к двойным буквам или двойному completion.
- [ ] Тексты на русском грамматичны и не содержат OCR garbage/случайных словарных фраз.

### G3. Адаптивность и доступность

- [ ] Все пять профилей матрицы открываются без clipping, наложения CTA/клавиатуры/системных safe areas и без горизонтального скролла.
- [ ] Нет растяжения непропорциональных изображений; FIT/anchor/scale подтверждены скриншотами.
- [ ] Критические touch targets — не менее 44 CSS px, без перекрытия соседних hit areas; прежние 48 px не уменьшаются.
- [ ] Длинный контент проверен минимум на одном пазле с максимальной quote/clue длиной, а не только на tutorial.
- [ ] Ошибка/выбор/lock различимы формой/рамкой/иконкой, не только цветом.
- [ ] `prefers-reduced-motion` и audio visibility behavior не регрессируют.
- [ ] Desktop smoke: мышь и ЙЦУКЕН/Latin mapping работают; modal подавляет игровой ввод.

### G4. Контент и данные

- [ ] Для закрытого теста остаётся ровно согласованный пакет: tutorial + 12 production пазлов, всего 13; 30 не требуются.
- [ ] Stable IDs/order/reward/tutorial source не изменены; расширение и перестановка контента вне scope.
- [ ] `npm run validate:levels` проходит; validator/autoplay покрывает все 13 пазлов.
- [ ] Все четыре режима запускаются; каждый пазл проходит model autoplay до completion/Fact.
- [ ] В runtime/dist нет внешних URL, executable fields, reference endpoints или ответов в debug-полях.
- [ ] Любой proposed schema/CSV mapping не меняет текущий JSON контракт без отдельной задачи, fixtures и migration review.

### G5. Ассеты, legal и бренд

- [ ] В runtime allowlist нет файлов, скопированных из `reference/apk`, `reference/research`, XAPK/APK или полного atlas bundle.
- [ ] Каждый runtime-ассет имеет собственное/лицензированное происхождение, размер, назначение и запись в manifest; `reference-only-unverified` не остаётся в release candidate.
- [ ] Замена сохраняет необходимые размеры/pivot/9-slice/alpha; отсутствующий optional asset имеет контролируемый fallback без чёрного экрана.
- [ ] Собственные изображения оптимизированы; полные atlas/APK/MP4/RAR/`.so` отсутствуют в Git/dist.
- [ ] Reference evidence хранится отдельно от runtime allowlist; сам факт наличия файла в `reference/` не означает права на публикацию.

### G6. Функциональная регрессия и builds

- [ ] `npm run verify` проходит без ослабления assertions: unit tests, content validation, Web/VK/OK/Yandex builds и production scan.
- [ ] Все ранее принятые model/repository/UI/audio/navigation tests остаются зелёными; количество тестов/пазлов не подменяется их запуском.
- [ ] Save/resume, refresh, replay, lock/50-50/hints/review и transactional economy проверены regression suite.
- [ ] Web offline reload работает; VK/OK/Yandex platform mocks не дают fake success.
- [ ] Web, VK и OK собираются параллельно из одной кодовой базы; Yandex build сохранён.
- [ ] Нет прямых вызовов VK/OK/Yandex SDK из сцен; platform behavior остаётся за `PlatformManager`.

### G7. Аналитика

- [ ] Есть версионированный каталог событий: имя, trigger, обязательные безопасные параметры, idempotency/once semantics, platform mapping.
- [ ] Минимум покрыты start/complete/abandon пазла, hint/review/50-50, ошибка/восстановление и session start/end — без персональных данных и текстов ответов.
- [ ] Одно пользовательское действие создаёт одно ожидаемое событие; retry/replay/double tap не дублируют воронку.
- [ ] Web/local и доступные VK/OK mocks показывают payload; boot/gameplay не требуют analytics network.
- [ ] Live-отправка VK/OK до появления кабинета/HTTPS помечена `BLOCKED`, а не `PASS`; сторонняя SDK не добавлена.

### G8. Stability, performance и evidence

- [ ] Нет page/console errors во время 5-минутного сценария: Home, tutorial, минимум 3 пазла, help, settings, restart, background/foreground.
- [ ] 20 последовательных переходов пазлов не показывают накопления listeners/objects, input lock или необратимого роста памяти; числа зафиксированы.
- [ ] FPS/frame time, initial load, bundle/assets sizes записаны до/после; нет воспроизводимого freeze при обычном вводе и открытии меню.
- [ ] Численный target-device FPS не заявляется по desktop emulation; реальная производительность Android/iOS остаётся отдельной проверкой.
- [ ] Есть before/after screenshots для P0/P1, JSON logs, список intentionally changed и список оставшихся gaps.
- [ ] Не появилось открытых P0-defects; все P1 либо исправлены, либо явно приняты владельцем с workaround.

## 4. Stop-условия

Этап останавливается при любом из условий:

- изменилась frozen gameplay/save/economy semantics без отдельной задачи;
- сломан хотя бы один platform build или offline startup;
- вознаграждение/событие/покупка дублируются;
- rewarded close/fail/unavailable выдаёт ресурс, live-action имитируется success;
- runtime/dist содержит extracted reference asset, binary/source bundle, secrets, reference package или production endpoint;
- игра требует сервер Crostic, внешнюю analytics или live SDK для локального запуска;
- reference-факты заменены догадками, а отсутствие CSV/исходников скрыто;
- polish расширяется на новые механики/30 пазлов без смены этапа.

## 5. Evidence package

Перед приёмкой подготавливаются:

```text
docs/polish/reference/          # R1–R9, кадры, измерения, gap analysis
docs/polish/POLISH_BACKLOG.md   # bounded задачи и статус
docs/polish/evidence/
  verification.json             # команды, exit codes, tests/content/build/scan
  browser-matrix.json           # viewport, DPR, engine, input, console/network
  autoplay.json                 # все 13 пазлов
  analytics-events.json         # local/mock payloads, без live claims
  performance.json              # load/frame-time/20 transitions/5-min session
  before-after/                 # сопоставимые screenshots
  asset-provenance.json         # каждый runtime asset и его происхождение
```

Итоговый статус каждой строки: `PASS`, `FAIL`, `BLOCKED` или `N/A` с причиной. Worker/local результат не заменяет независимый запуск. Live VK/OK, real-device QA, модерация и asset/legal approval остаются отдельными внешними gates.