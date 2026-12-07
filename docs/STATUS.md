# 📊 Статус проекта — воспроизведение Crostic/Cross

**Дата обновления:** 07.12.2026 · **Ветка контролёра:** `arena/ff832f70-cross` · **Worker:** `arena/b13eadef-cross` · **Роль ассистента:** director/controller, без написания реализации

## Текущий этап

Реализацию выполняет worker; контролёр назначает scope, проверяет commits и runtime. **T-201…T-207 приняты и интегрированы**. Текущая задача — **T-208 / R-024 correction**: Home/progression, Fact/Win и честный coin loop. Найдены stale Home selection/Continue, отсутствующий заголовок `Поздравляем!` и replay next-level skip. T-209+ остаются заблокированы.

### Факты, изменившие план

- Референс: `com.severex.cross.word.puzzle.logic`, versionCode `75046`, Unity; XAPK прошёл `unzip -t`.
- Видео: 336.537 с, 1220×2712; старый таймлайн 10:51 не относится к этому файлу.
- Механика: числовой код связывает ответы на вопросы с буквами цитаты. Пересекающийся кроссворд не подтверждён.
- В пакете найден локальный tutorial и служебные данные, но нет production-каталога уровней, 161 слова или 18 фраз из старого черновика. Сетевой контент референса не воспроизводится.
- Для первого playable нужны authored/licensed 12+ пазлов и validator/autoplay. Это контентная задача, а не конвертер APK.

## Назначение worker

| Задача | Статус | Следующее действие |
|---|---|---|
| T-201: content schema, tutorial fixture, validator, asset manifest | ✅ accepted (R-004) | Worker commit `07a0b82`; 27/27 tests, 11 valid puzzles, build:all PASS |
| T-202: portrait shell/new scene graph | ✅ accepted (R-009) | Worker commit `520fad8`, merge `3b509ae`; high-DPI/restart-safe navigation PASS |
| T-203: pure QuotePuzzleModel | ✅ accepted (R-012) | Correction `fc02cb2`, merge `885dc02`; 63/63 tests, model fuzz/regressions PASS |
| T-204: quote UI, answers, ЙЦУКЕН/physical keyboard | ✅ accepted (R-014) | Worker `b04ed92`, report `2c67709`, merge `d77426f`; 76/76 tests, independent browser PASS |
| T-205: progress repository, resume, transactions | ✅ accepted (R-016) | Merge `ccfa607`; 92/92 tests, independent save/resume/economy PASS |
| T-206A: four-mode runtime/tutorial | ✅ accepted (R-017) | Merge `ee3dcff`; 100/100 tests, independent 63 browser assertions + video |
| T-206B: authored production content | ✅ accepted (R-019) | Merge `fd5b0d0`; 104/104 tests, 13/87 production, content audit 146/146 |
| T-207: hints/review/locks/50-50/acquisition | ✅ accepted (R-022) | Merge `4b47244`; 116/116 tests, targeted browser/base adapter/pluralization PASS |
| T-208: Home/progression/Fact/Win/coin loop | 🔄 changes_requested (R-024) | Worker fixes Home Continue, Fact heading и replay next; merge не выполнялся |
| T-209: visual/audio/responsive pass | 🔲 backlog | После accepted T-208 |
| T-210/T-211: daily/stats/shop/lives | 🔲 backlog | После P0 |
| T-103/T-104: платежи/публикация | ⛔ blocked | HTTPS, кабинеты, legal/backend, M-CROSS-1 |

**Последняя проверка T-208/R-024:** worker HEAD `ebd326aed9b1e710f2b064ffa0767d4862d105d4`; clean 122/122 tests, validator 13/87, build:all/bundle scans PASS. Независимые probes подтвердили три acceptance-blocking defects: stale Home selection/Continue, missing `Поздравляем!`, replay next-level skip. Evidence: `docs/review/t208/controller-r024.json`.

**Последняя принятая проверка T-207/R-022:** accepted: worker report HEAD `69de0794b03db9542bc78f77ae205f33e6b98a46`, integration merge `4b47244653217d648ada3be189af7dd01467a539`. Clean 116/116 tests, validator 13/87, build:all/bundle scans PASS; 50/50 prior wrong/correct keys, base adapter no-reward fallback, review pluralization и refresh независимо подтверждены. Evidence: `docs/review/t207/controller-r022.json`.

## Что сохраняем из прежней работы

- Phaser 3.90 + Vite 5, платформенный слой `src/platform/`.
- Web/Yandex/VK/OK сборки, динамические SDK, platform-prefixed saves.
- VK/OK/Web ad fallbacks; VK/OK purchases remain disabled until accepted server validation.
- Публикационные инструкции `docs/PUBLISH_VK_OK.md`.

## Новая последовательность

1. Исследовать APK/видео, зафиксировать механику и неопределённости. ✅
2. Исследовать базовый проект, отделить reusable platform layer от legacy game. ✅
3. Сформировать требования, worker backlog, acceptance и активное задание. ✅
4. Принять T-201: content schema, tutorial fixture, validator/asset manifest. ✅
5. Принять T-202 portrait shell (R-009), T-203 model (R-012), T-204 gameplay UI (R-014), T-205 save/economy (R-016), T-206A runtime (R-017), T-206B content (R-019) и T-207 helps (R-022). ✅ Выполнять последовательно T-208…T-209 до M-CROSS-1; затем retention/live platform checks, T-103/T-104.

## Блокеры и риски

| Риск | Влияние | Митигация |
|---|---|---|
| Dev dependency advisories (Vitest/Vite 5) | Локальный test/dev tooling risk | Production audit 0; не запускать `audit fix --force` в feature tasks; отдельная оценка в T-212 |
| В APK нет production уровней | Нечего автоматически конвертировать | Authored/licensed 12+ пазлов, validator и autoplay в T-201/T-206B |
| Права на extracted assets не подтверждены | Нельзя безопасно публиковать | Provenance manifest; own brand; asset replacement до релиза |
| Live VK/OK требуют HTTPS/кабинеты/legal | Нельзя проверить iframe, payments, модерацию | Сначала Web/offline P0; T-103/T-104 остаются BLOCKED |
| Референс использует Unity/сетевые API | Копирование клиента/backend не требуется | Phaser local-first; PlatformManager; no SEVEREX runtime dependency |

## Контрольные документы

- `PROJECT_AUDIT.md` — фактическое состояние базового проекта, reusable/quarantine, source-of-truth.
- `REFERENCE_ANALYSIS.md` — фактический разбор APK/MP4, evidence/unknowns.
- `GAME_SPEC.md` — механика, UX, контент, экономика, архитектура, P0/P1/P2.
- `TASKS.md` — новый worker backlog T-201…T-213 и legacy-задачи.
- `WORKER_BRIEF.md` — активное задание T-208 для сотрудника.
- `WORKER_BRIEF_T-207.md` — историческое принятое задание T-207.
- `WORKER_BRIEF_T-206B.md` — историческое принятое задание T-206B.
- `WORKER_BRIEF_T-206A.md` — историческое принятое задание T-206A.
- `WORKER_BRIEF_T-205.md` — историческое принятое задание T-205.
- `WORKER_BRIEF_T-204.md` — историческое принятое задание T-204.
- `WORKER_BRIEF_T-203.md` — историческое принятое задание T-203.
- `ACCEPTANCE.md` — матрица приёмки и stop-условия.
- `REVIEW_LOG.md` — журнал проверки worker commits.

Старый `docs/TASKS.md` сохраняет платформенный legacy backlog; новые игровые задачи находятся в корневом `TASKS.md`.