# REVIEW_LOG — контроль worker-задач воспроизведения

Контрольная ветка: `arena/ff832f70-cross`. Worker-ветка: `arena/b13eadef-cross`. Основание: `05a674ea8441cba3c6e570588b17d2eb1e9c83cf`.

Формат записи: T-XXX, worker SHA, base SHA, результат проверки, команды, runtime/visual evidence, дефекты, следующее действие. Отчёты worker без независимо проверенного SHA не принимаются.

## 07.12.2026 — R-007 — T-202 changes_requested: high-DPI не реализован

**Worker commit:** `a844d10508dcba02265575070bec18b58e5af6d2`. **Base:** `bec76ec9330fd4b4e9d1472ce775011232f834f2`. **Result:** `changes_requested`. T-202 не accepted; T-203 остаётся заблокированным.

### Подтверждено

- Один worker commit, scope соответствует T-202; `git diff --check` чистый.
- Clean `npm ci`, `npm test` **33/33**, `npm run validate:levels` **11 valid puzzles**, `npm run build:all` — **PASS** для Yandex/VK/OK/Web.
- Независимый controller runtime на Chromium: 360×640 DPR1, 390×844 DPR2, 596×1280 DPR1, desktop 1440×1000 DPR2. Home → Game → Back → Home проходит, активна одна сцена, Console errors = 0, third-party/SEVEREX requests = 0, `notifyReadyCount = 1`. Evidence: `docs/review/t202-controller-r007.json`.
- Worker screenshots/runtime evidence существуют; их DPR1-результаты согласуются с controller run.

### Blocking defect: high-DPI

В `src/main.js` задан top-level `resolution: Math.min(2, ...)`, но **Phaser 3.90 не использует это свойство как разрешение renderer/canvas**. В controller runtime при `devicePixelRatio = 2` диагностика пишет `resolution: 2`, однако фактический backing store остаётся:

```text
canvas.width  = 610
canvas.height = 1356
devicePixelRatio = 2
canvas CSS = 379.67 × 844 (390×844 viewport)
```

То есть диагностика показывает желаемое значение, а не реальное high-DPI разрешение. На DPR2 canvas растягивается браузером; требование T-202 high-DPI не выполнено. Это подтверждено также чтением Phaser 3.90: canvas backing dimensions берутся из ScaleManager `baseSize`, а top-level `resolution` не читается.

**Требуемое исправление:**

1. Реализовать фактическую high-DPI стратегию, сохраняя логические координаты 610×1356, FIT/centering и корректный input mapping. Недостаточно изменить diagnostics.
2. Добавить regression test или воспроизводимый runtime check, который отличает backing store от CSS size и падает на текущей реализации.
3. Повторить runtime evidence минимум для 390×844 DPR2 и desktop DPR2; показать реальные `canvas.width/height`, `canvas CSS size`, `devicePixelRatio`, отсутствие clipping/input offset.
4. Повторить `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:all` и Home/Game/Back/SDK-timeout сценарии.
5. Не начинать T-203 и не расширять scope. Worker продолжает от текущего T-202 HEAD обычным fix commit; rebase/force-push не требуется. После accepted контролёр отдельно интегрирует T-202 в control.

### Неблокирующие заметки

- Worker evidence подтверждает blocked Yandex SDK → Home. Полноценный offline reload после первого запуска отдельно не доказан; либо добавить честное evidence, либо оставить как known gap для T-212, не называя его проверенным.
- Delayed SDK, который загружается после 1.8 s timeout, может потребовать отдельной проверки `LoadingAPI.ready`; live platform проверка остаётся в T-212.
- Vite large-chunk warning и dev-dependency advisories не меняются в этом fix.

**Следующее действие:** worker публикует fix T-202; контролёр повторяет high-DPI runtime check и полный review.

## 07.12.2026 — R-006 — Accepted T-201 integrated for strict fast-forward

**Проблема:** worker корректно остановил старт T-202: `ec2fcef` (control assignment) и `07a0b82` (accepted T-201) разошлись от `bad9ebd`, поэтому `merge --ff-only` невозможен. Worker не сделал force-push и не начал T-202.

**Действие контролёра:** в `arena/ff832f70-cross` создан merge commit `82cd7e48593454a1bde550bc24c18d0c075f5da5` с двумя parents: `ec2fcef` и `07a0b82`. Код T-201, который вошёл в control, ранее принят в R-004; это интеграция принятого commit, а не реализация контролёром. После merge worker HEAD `07a0b82` — ancestor control HEAD; worker-only commits отсутствуют.

**Следующее действие:** опубликовать R-006 control docs commit; worker fast-forward на итоговый control HEAD, содержащий R-006, и только затем начать T-202. Force-push по-прежнему запрещён. Если strict FF снова невозможен, остановиться и сообщить; не переписывать историю.

## 07.12.2026 — R-005 — T-202 assigned

**Решение:** `T-202 = ASSIGNED` после accepted T-201. Активное задание переписано в `WORKER_BRIEF.md`; T-201 brief сохранён как `WORKER_BRIEF_T-201.md`. Scope: только portrait shell/new scene graph. T-203+ остаются запрещены до accepted T-202.

**Обязательный старт:** worker fast-forward на control HEAD, который содержит R-004/R-005; без force-push; локальные старые документы/`.gitignore` не включать. Evidence: 4 viewport screenshots, Home/Game shell/back, blocked SDK/network, один `notifyReady()` после Home, Console/Network, tests/validator/build all.

## 07.12.2026 — R-004 — T-201 accepted

**Commit:** `07a0b825b2f6448dcf7a5a3d319b2e72600c8b04`. **Base:** `bad9ebddcdb3732eb5cb567e338fc858d28c2ce1`. **Result:** `accepted` (с неблокирующими заметками ниже).

Проверено независимо на clean detached checkout/clean `npm ci`:

- worker/base SHA совпадают с отчётом; worker commit один, `git diff --check` чистый;
- в diff только T-201 files; `src/scenes`, `src/components`, `src/platform`, legacy repositories/economy и активный UI не изменены;
- `npm test`: **27/27 PASS**;
- `npm run validate:levels`: **PASS**, production tutorial + 10 dev fixtures = 11 valid puzzles. Единственный warning — ожидаемый `UNUSED_DEV_SYMBOL` для явного dev-only `allowUnusedSymbols`;
- `npm run build:all`: **PASS** Yandex/VK/OK/Web. Vite warning о крупном legacy chunk (~1.6 MB) остаётся, но сборки успешны;
- tutorial сверен с `reference/apk/tutorial-content-ru.json`; strict map/quote/source/reward 0/completion подтверждены;
- compose fixtures содержат `ИНОВ + РДАГ` и `АБА + РЖУ`; multiset validation, `Ё → Е`, post-normalization conflict, обе стороны `code ↔ letter`, locks и invalid fixtures присутствуют;
- manifest: 26 PNG, 77,234 bytes; runtime/source files существуют, SHA-256 совпадают, все `licenseStatus = reference-only-unverified`;
- в runtime content нет network URLs/запрещённых binaries; `docs/CONTENT_IMPORT.md` явно фиксирует authored/licensed 12+ pack;
- `package-lock.json` действительно tracked, clean `npm ci` работает.

**Passed T-201 criteria:** 1–8. **Применимые matrix IDs:** A1, A3, A4 (tutorial/dev fixtures), A5, A7, A12, A13; validator-часть A6. A2/A11 и production runtime modes остаются за T-206A/T-206B.

### Неблокирующие заметки

1. `npm audit` сообщает 5 уязвимостей dev tree (2 critical, 1 high, 2 moderate), включая старый Vitest и baseline Vite 5. Проверка production-only tree `npm audit --omit=dev` — **0 vulnerabilities**. `npm test` запускает `vitest run`, `@vitest/ui` не установлен; UI server не стартует. Это локальный dev-tooling risk, не runtime vulnerability игры. Зафиксировать отдельную dependency risk assessment/upgrade в **T-212**, без `npm audit fix --force` внутри feature tasks.
2. Reference-derived PNG разрешены только для внутреннего прототипа. До публичного релиза — replacement/legal approval; это остаётся release blocker, а не blocker T-201.
3. Visual/runtime game acceptance не выполнялась: T-201 не имеет UI. Проверялись validator/CLI/tests/builds; сцена начинается в T-202.
4. `autoSolvePuzzle` — content-level solvability, не интерактивная модель; полноценная модель принимается в T-203.

**Следующее действие:** R-005, назначить T-202. До его accepted не переходить к T-203.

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