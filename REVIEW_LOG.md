# REVIEW_LOG — контроль worker-задач воспроизведения

Контрольная ветка: `arena/ff832f70-cross`. Worker-ветка: `arena/b13eadef-cross`. Основание: `05a674ea8441cba3c6e570588b17d2eb1e9c83cf`.

Формат записи: T-XXX, worker SHA, base SHA, результат проверки, команды, runtime/visual evidence, дефекты, следующее действие. Отчёты worker без независимо проверенного SHA не принимаются.

## 07.12.2026 — R-003 — T-201 assigned

**Worker report:** исправил ошибочную посылку по `В=4`, подтвердил strict tutorial validation и правило `Ё → Е`; блокирующих вопросов не осталось. Локальные старые документы/`.gitignore` не входят в опубликованный коммит.

**Controller verification перед назначением:**

- `origin/arena/b13eadef-cross` = `30b49ceaded66c81b485123f1ea7d54db8a190da`;
- worker-only commits отсутствуют, реализация не начата;
- control branch на момент назначения ушла вперёд на docs-only commit `3a44a2b3be99f9a9f1c1c964caf387ad43f505e7`, содержащий ответы R-002;
- отклонений от control tree, кроме отсутствующих control-only docs, нет.

**Решение:** `T-201 = ASSIGNED`. Scope — только `WORKER_BRIEF.md`. До начала реализации worker синхронизирует `arena/b13eadef-cross` fast-forward с control HEAD, который содержит R-003/явное назначение. Несвязанные локальные docs/`.gitignore` в T-201 не коммитить. Если локальные изменения мешают fast-forward, остановиться и сообщить контролёру; не делать force-push и не подмешивать их в worker commit.

**Доказательства для review:** worker commit SHA, base SHA, изменённые файлы, `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:web`, known gaps/license notes. Контролёр отдельно проверяет, что T-201 не затронул legacy scenes/UI/platform/economy.

**Следующее действие:** worker публикует implementation commit T-201; контролёр переводит задачу в `review`, проверяет diff/tests/build и выносит `accepted` либо `changes_requested`. T-202 остаётся запрещён до `accepted`.

## 07.12.2026 — R-002 — Worker branch verified, уточнение validator contract

**Результат:** `arena/b13eadef-cross` опубликована; HEAD `30b49ceaded66c81b485123f1ea7d54db8a190da` совпадает с control HEAD. `git diff control...worker` пустой; T-201 не реализовывался. Это `ready_to_assign`, не `accepted`.

Техническая заметка: локальный `remote.origin.fetch` включает только `main` и control branch. Worker ref получен явно:

```bash
git fetch origin +refs/heads/arena/b13eadef-cross:refs/remotes/origin/arena/b13eadef-cross
```

### Вопрос worker: неиспользуемый код ответа

Предпосылка про tutorial оказалась ошибочной. Проверка `reference/apk/tutorial-content-ru.json`:

```text
ПРАВИЛА = П5 Р7 А3 В4 И6 Л2 А3
ИГРЫ    = И6 Г1 Р7 Ы8
```

`В=4` есть в цитате `ПРАВИЛА`; все коды ответов 1–8 используются. Машиночитаемая проверка: `reference/apk/tutorial-symbol-audit.json` (`unusedAnswerCodes: []`, `quoteCodesMissingFromAnswers: []`). Поэтому:

- strict production rule остаётся;
- tutorial не получает исключение;
- symbol map/контент не меняются;
- dev-only `allowUnusedSymbols` остаётся только для явно dev fixtures.

### Вопрос worker: `Ё/Е`

Это не противоречие: `Ё` не запрещён, но нормализуется в `Е` до построения symbol map. Требуются valid `ЁЖ → ЕЖ` и invalid post-normalization code conflict fixtures. Символы вне `А-Я` после нормализации отклоняются.

**Следующее действие:** выдать T-201 по обновлённому `WORKER_BRIEF.md`; реализация начинается только после явного назначения.

## 07.12.2026 — R-001 — Baseline audit и подготовка назначения

**Результат:** управление подготовлено; реализация не начата. Роль ассистента подтверждена владельцем: только controller/director.

Проверено по коду:

- `src/main.js`: старый граф `Boot → Preload → Menu/Game/Map`, canvas 720×1280.
- `GameScene`: `CrosswordGrid` + `WordWheel`, legacy generated levels; для новой механики требуется отдельный scene graph.
- `EconomyRepository`: 100 стартовых монет и ключ `game_economy`; отделено от нового cross profile.
- `CloudRepository`/`BasePlatformAdapter`: cloud payload содержит только legacy fields; `platform.saveData()` не сохраняет cross progress.
- `PreloadScene`: грузит старые UI/6 словарей; новый preload должен использовать whitelist.
- Тестов/CI нет; direct Node imports legacy modules не работают из-за extensionless imports и `import.meta.env`.
- `npm run build:all` успешен для Yandex/VK/OK/Web; предупреждение Vite о chunk >500 KB.
- Worker branch отсутствует; коммитов для review нет.

Действия контролёра:

- созданы `PROJECT_AUDIT.md` и `WORKER_BRIEF.md`;
- T-201 переведён в `готово к назначению`;
- T-206 разделён на runtime T-206A и content T-206B;
- уточнены test runner, `cross:save:v1`, двусторонняя symbol map, tutorial reward 0, cloud boundary;
- worker file boundaries и acceptance обновлены.

**Следующее действие:** передать `WORKER_BRIEF.md` сотруднику; получить branch/commit T-201. До commit статус остаётся `BLOCKED/NOT_STARTED`, не `accepted`.

## 07.12.2026 — R-000 / T-201 — blocked: worker branch отсутствует

**Результат:** `blocked`, не `accepted` и не `changes_requested`.

Проверено:

```text
git ls-remote --heads origin arena/b13eadef-cross
git branch --list arena/b13eadef-cross
```

На момент проверки вывод пустой: ветки нет ни в `origin`, ни локально. Worker commit, diff и отчёт о реализации отсутствуют, поэтому запускать review/test нечего.

**Следующее действие:** worker публикует ветку и первый commit по `TASKS.md` T-201. Контролёр затем выполняет протокол `ACCEPTANCE.md` §2. Зависимые T-202+ не назначаются до приёмки T-201.

## Исследование референса — завершено до назначения T-201

- XAPK: `unzip -t` успешно; package `com.severex.cross.word.puzzle.logic`, versionCode `75046`; manifest, split APK, Unity assets, TextAssets, localization, client classes и metadata исследованы.
- Видео: `reference/reference-gameplay.mp4`, 336.537 с, 1220×2712, 24.0865 fps; покадровый OCR/контактные листы/ключевые экраны исследованы.
- Главная механика: ответы на вопросы открывают цитату через числовой код. Пересекающийся кроссворд в референсе не подтверждён.
- Production уровни/сетевые URL не зашиты в пакет; найден локальный tutorial, 5 фактов, localization и client DTO. Контент для 12+ пазлов должен быть authored/licensed.
- Контрольные документы переписаны на фактическую основу: `REFERENCE_ANALYSIS.md`, `GAME_SPEC.md`, `TASKS.md`, `ACCEPTANCE.md`.

## Ранее завершённый platform sprint

T-100/T-101/T-102 реализованы контролёром до перевода в роль director/controller. Сообщалось об успешных `build:vk`, `build:ok`, `build:yandex`, `build:web`, `build:all`, Web/OK/VK rewarded callback и миграции ключей. Эти результаты не равны live-проверке VK/OK контейнеров; они остаются `BLOCKED` до HTTPS/кабинетов.