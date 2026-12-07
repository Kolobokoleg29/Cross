# 📊 Статус проекта — воспроизведение Crostic/Cross

**Дата обновления:** 07.12.2026 · **Ветка контролёра:** `arena/ff832f70-cross` · **Worker:** `arena/b13eadef-cross` · **Роль ассистента:** director/controller, без написания реализации

## Текущий этап

Управление подготовлено. Reference APK/video и базовый проект изучены; готовы `PROJECT_AUDIT.md`, `GAME_SPEC.md`, `TASKS.md`, `ACCEPTANCE.md`, `WORKER_BRIEF.md`, `REVIEW_LOG.md`. Реализацию выполняет worker; контролёр назначает scope, проверяет commits и runtime. **T-201 принят** по R-004 и интегрирован по R-006. **T-202 находится на review:** shell работает, но R-007 вернул его на исправление фактического high-DPI режима. T-203+ заблокированы до повторной приёмки T-202.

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
| T-202: portrait shell/new scene graph | 🔄 changes_requested (R-007) | Worker commit `a844d10`; исправить реальный high-DPI backing store, затем повторить runtime/build review |
| T-203–T-209: P0 playable | 🔲 backlog | Назначаются последовательно после accepted предыдущей |
| T-210/T-211: daily/stats/shop/lives | 🔲 backlog | После P0 |
| T-103/T-104: платежи/публикация | ⛔ blocked | HTTPS, кабинеты, legal/backend, M-CROSS-1 |

**Последняя проверка:** T-202 worker commit `a844d10508dcba02265575070bec18b58e5af6d2`: clean tests/build PASS, independent Chromium Home/Game/Back PASS, `notifyReadyCount = 1`, Console/third-party requests отсутствуют. Однако при DPR2 canvas backing store остаётся 610×1356 — high-DPI не реализован. Результат R-007: `changes_requested`.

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
5. Принять T-202 portrait shell после исправления high-DPI (R-007), затем последовательно T-203…T-209 до M-CROSS-1; затем retention/live platform checks, T-103/T-104.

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
- `WORKER_BRIEF.md` — активное задание T-202 для сотрудника.
- `WORKER_BRIEF_T-201.md` — историческое принятое задание T-201.
- `ACCEPTANCE.md` — матрица приёмки и stop-условия.
- `REVIEW_LOG.md` — журнал проверки worker commits.

Старый `docs/TASKS.md` сохраняет платформенный legacy backlog; новые игровые задачи находятся в корневом `TASKS.md`.