# 📊 Статус проекта — воспроизведение Crostic/Cross

**Дата обновления:** 08.12.2026 · **Ветка контролёра:** `arena/ff832f70-cross` · **Worker:** `arena/b13eadef-cross` · **Роль ассистента:** director/controller, без написания реализации

## Текущий этап

Реализацию выполняет worker; контролёр назначает scope, проверяет commits и runtime. **T-201…T-209 приняты и интегрированы**. T-209/R-027 завершён: visual/audio/responsive polish, реальный Fact wheel и mobile touch targets. **T-212 core P0 integration/platform hardening принят (R-029)**; B2/J2 Vary-bearing offline correction независимо подтверждён. **M-CROSS-1 закрыт**. **T-210 daily/statistics/shop/rewarded economy принят (R-030)**; T-211 остаётся в backlog до отдельного назначения.

**Новый этап 08.12.2026 — подготовка bounded polish:** решения владельца, обязательные R1–R9 reference-артефакты и критерии закрытого Web-теста зафиксированы в `docs/polish/REFERENCE_STUDY_PLAN.md` и `docs/polish/ACCEPTANCE.md`. Сейчас разрешены только анализ Crostic и формирование backlog; gameplay-код, контент и runtime-ассеты не меняются. Название: «Кейворд: кроссворды и цитаты»; VK/OK параллельно; 13 пазлов на закрытый тест, 30 на публичный релиз; платформенная аналитика; mobile-first. Live cabinets/real-device QA/legal approval остаются внешними `BLOCKED/UNVERIFIED`.

**Research/plan stage завершён 08.12.2026:** R1–R9 заполнены, `POLISH_BACKLOG.md` содержит 10 bounded задач; controller-style validation `203/203 PASS` (`docs/polish/evidence/reference-plan-review.json`). Выявлены P0 readability/hit-area/brand/provenance/analytics gaps и P1 Home/long-content gaps. Это не разрешение на реализацию: gameplay остаётся заморожен, extracted PNG/atlas caches не добавляются в Git. Следующий шаг — отдельный owner/controller-approved implementation batch.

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
| T-208: Home/progression/Fact/Win/coin loop | ✅ accepted (R-025) | Report `a63f59f`, control merge `b993304`; 125/125 tests, Home resume/Fact/replay regressions PASS |
| T-209: visual/audio/responsive pass | ✅ accepted (R-027) | Report `ff59fdd`, control merge `7b495e226c114783447b44be826225f76493ccf1`; 140/140 tests, real wheel/44px touch/pointer/build PASS |
| T-212: integration/platform hardening | ✅ accepted (R-029), M-CROSS-1 | Correction `317eb27`, merge `546409e`; 148/148 tests, Vary offline/gameplay, 20 transitions, 300007 ms session PASS |
| T-210: daily/statistics/shop/rewarded economy | ✅ accepted (R-030) | Final HEAD `c4b86fd`, merge `9244306`; 161/161 tests, local daily/idempotency/statistics/atomic shop/rewarded boundaries, 44px Home controls and full T-209/T-212 regressions PASS |
| T-211: lives/one-hand/free timer/daily quests | 🔲 backlog | Назначать отдельно после accepted T-210; не начинать без нового prompt |
| T-103/T-104: платежи/публикация | ⛔ blocked | HTTPS, кабинеты, legal/backend, M-CROSS-1 |

**Последняя проверка T-209/R-027:** correction implementation `4beaef27107f0361b829f1984faa9a3d6ac8f23b`, final report/HEAD `ff59fddf5f7105a2d969e6367ff3d8eface5b7d1`, integration merge `7b495e226c114783447b44be826225f76493ccf1`. Clean 140/140 tests, validator 13/87, build:all/bundle scans PASS. Реальный wheel на длинном Fact достиг max 106 px и вернулся в 0; critical touch targets — 44.26/44.11 CSS px на 360×640/390×844, включая DPR2; pointer taps/pagination и полный 13-puzzle flow подтверждены. Evidence: `docs/review/t209/controller-r027.json`.

**Последняя проверка T-212/R-029:** correction base `3818d1ac0044aadb6ca94d9f9c99d67075ccfb76`, implementations `af09194573f7e9da3bb8d47d52a70e8b43d1dcea` + `eceed90f47081634f742fdb2709d24c1ca0ddb13`, final HEAD `317eb2783646124f24f93d353173581c1d5b0622`, integration merge `546409e9a376aaaaeabfd459c120b8f441bdf857`. `npm ci`/`npm run verify`: **148/148 tests**, validator 13/87/228, all builds/isolation PASS. Production audit 0 / dev 5. Web/VK/OK/Yandex smoke, 20 transitions, **300007 ms** session и T-209 regression независимо пройдены. **B2/J2 закрыт:** production `dist-web` через Vite preview (`Vary: Origin`) восстанавливается offline; реальный CTA/tutorial и ввод/сохранение буквы подтверждены, errors 0. Negative control с исходным `cache.match(request)` ожидаемо FAIL. Evidence: `docs/review/t212/controller-r029.json`, `docs/review/t212/controller-evidence/r029-*`.

**Последняя проверка T-210/R-030:** original implementation `c1b80425a26bb79792743bb56b6a1331580b6b6b`, layout correction `97905b512b9e1d774bcb89671ed380ad8cf176fd`, T-209 runner follow-up `cc374c823de3f1454685e90d15702e2c510a13f6`, final report HEAD `c4b86fd3dc13a2aaac4cd11739c75f935dcc16cc`, integration merge `9244306`. Final и post-merge `npm run verify`: **161/161 tests**, validator **13/87/228**, all builds/isolation PASS. Daily local-date/offline/idempotency, statistics, atomic shop transactions, confirmed-callback-only rewarded grants и campaign isolation независимо подтверждены. Home utility targets теперь **44.262/44.114 CSS px**, real pointer/persistence PASS на 360×640, 390×844 и DPR2. Полный T-209 с обновлённым named-target runner, T-212 offline/platforms и 20 transitions PASS. Production audit 0 / dev 5. Evidence: `docs/review/t210/controller-r030.json`, `docs/review/t210/control-evidence/final/`, `docs/review/t210/control-evidence/correction/`. Live cabinets/native ads, audible output, OS/device background и target-device performance остаются BLOCKED/unverified.

**Последняя проверка T-208/R-025:** correction implementation `841be5bf6eb69b1f2777544e92265371072d8922`, report/HEAD `a63f59fc79b041f17422ebfbbdacf69c37c27cc0`. Clean 125/125 tests, validator 13/87, build:all/bundle scans PASS. Home resume/Continue, exact `Поздравляем!` и immediate next-by-order после replay независимо подтверждены; page/console errors = 0. Evidence: `docs/review/t208/controller-r025.json`.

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
5. Принять T-201…T-209, **T-212 core P0 integration/platform hardening (R-029)** и **T-210 daily/statistics/shop/rewarded economy (R-030)**. ✅ **M-CROSS-1 закрыт.** Далее отдельное назначение T-211, затем retention/hardening pass включая daily/lives и live platform checks T-103/T-104.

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