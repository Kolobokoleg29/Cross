# REVIEW_LOG — контроль worker-задач воспроизведения

## 08.12.2026 — R-029 — T-212 accepted; M-CROSS-1 closed

**Worker correction:** base `3818d1ac0044aadb6ca94d9f9c99d67075ccfb76`, implementations `af09194573f7e9da3bb8d47d52a70e8b43d1dcea` + `eceed90f47081634f742fdb2709d24c1ca0ddb13`, final report/HEAD `317eb2783646124f24f93d353173581c1d5b0622`. Опубликован обычным push и принят в control merge `546409e9a376aaaaeabfd459c120b8f441bdf857`.

**Решение:** `accepted`. Блокер R-028 **B2/J2 закрыт**; **M-CROSS-1 принят** как T-201…T-209 + core T-212. T-210/T-211 не начаты; PR #2 в `main` не смержен.

**Независимо подтверждено:**

- production `dist-web` через `vite preview`: ответ главного JS `200` с `Vary: Origin`, warmed cache entry сохраняет Vary. Online warm → offline reload восстанавливает canvas/SW; реальные offline CTA и tutorial-close дают переходы, нажатие «А» меняет кадр и сохраняет `entries.q1[0].entered = "А"` в `web:cross:save:v1`; page/console/failed/HTTP errors = 0;
- negative control с исходным `cache.match(request)` в изолированном generated `dist-web/sw.js` дал ожидаемый FAIL exit 1 (offline canvas timeout). Регрессия действительно отличает исходный дефект;
- `npm ci` PASS; `npm run verify` PASS: **148/148 tests / 16 files**, validator 13/87/228 + 10 dev fixtures, все четыре builds и production isolation scan;
- Web/VK/OK/Yandex focused smoke PASS, ready count 1; local fallback сохранён. 20 transitions PASS, listeners/objects стабильны, errors 0; real session **300007 ms**, three puzzles, errors 0;
- T-209 regression PASS: five viewports, all 13 puzzles, 13 completions/120 coins, replay reward 0, real wheel 0→106→0, touch 44.26/44.11 CSS px, pointer/pagination/audio, errors 0;
- final bundle scan PASS, production audit 0, dev audit 5 без forced upgrades; `git diff --check` PASS. Frozen content/model/progression/save/economy/UI behavior не изменены correction diff.

**Границы:** native OS/device background и audible output не проверены; headless frame p95 200.1 ms не является target-device performance proof; live VK/OK/Yandex cabinets/native ads J13–J15 остаются BLOCKED. Exact browser localStorage-denial matrix не запускался; quota/SecurityError покрыты repository tests. Evidence: `docs/review/t212/controller-r029.json`, `docs/review/t212/controller-evidence/r029-*`.

**Следующее действие:** push control branch без merge PR #2; отдельно назначить T-210/T-211, затем hardening pass включая daily/lives.

## 08.12.2026 — R-028 — T-212 changes requested: offline cache on Vary-bearing host

**Worker:** base `2b777951be80b991b5115542ec24b4690ce9474e`, implementation `c4d9ac1dfd8086a0d298006fb82eb49e74d45765`, report/HEAD `3818d1ac0044aadb6ca94d9f9c99d67075ccfb76`.

**Решение:** `changes_requested`. Один блокирующий дефект **B2/J2**; T-212 не интегрирован, **M-CROSS-1 не принят**.

**Независимо подтверждено:**

- clean `npm ci`; `npm run verify` **PASS: 148/148 tests / 16 files**, validator **13 production puzzles / 87 answers / 228 symbols + 10 dev fixtures**, `build:all` и production scan всех четырёх dist;
- audit: production **0**, dev tree 5 advisories; Vite font/chunk warnings сохранены;
- Web/VK/OK/Yandex local smoke, production preview smoke, rewarded mock boundaries и SDK failure fallback; live cabinets J13–J15 остаются BLOCKED;
- 20 transitions без роста listeners/objects, errors 0; реальная session **300003 ms**, 3 puzzles, unexpected errors 0;
- T-209 regression на worker content: 5 viewports, 13/13 completions, 120 coins, real wheel **0 → 106 → 0**, touch/pagination/audio routing, errors 0;
- frozen `src/data`, `src/game`, `src/repositories`, `src/scenes` byte-identical относительно base.

**Блокер B2/J2:** worker offline test проходит только потому, что его static server не отправляет `Vary`. На документированном `npm run preview -- --mode web` Vite отправляет `Vary: Origin`; offline refresh получает `503` для главного JS и остаётся без canvas. URL при этом есть в `word-cross-web-shell-v1`, но `cache.match(request)` не находит ответ из-за Vary-контекста. Контрольный диагностический эксперимент с `ignoreVary` для static lookup дал PASS на том же сервере; он не является исправлением или приёмкой. Evidence: `docs/review/t212/controller-r028.json`, `docs/review/t212/controller-evidence/`.

**Следующее действие:** worker исправляет service-worker cache matching обычными commits, добавляет Vary-bearing production preview regression и offline gameplay entry, повторяет checks и публикует новый HEAD. После этого — **R-029**. T-210/T-211 не начаты.

## 07.12.2026 — R-027 — T-209 accepted after R-026 correction

**Worker correction:** `CORRECTION_BASE=bc1adb59fce04b50dcc11c29e29cc5dd9741056d`, `FIX_IMPLEMENTATION_SHA=4beaef27107f0361b829f1984faa9a3d6ac8f23b`, `FINAL_REPORT_HEAD=ff59fddf5f7105a2d969e6367ff3d8eface5b7d1`.

**Решение:** `T-209 = ACCEPTED`, интегрирован в control merge `7b495e226c114783447b44be826225f76493ccf1`. Оба блокера R-026 независимо воспроизведены до исправления и подтверждены исправленными на новом HEAD.

**Controller verification:**

- clean checkout correction HEAD: **140/140 tests**, validator **13 production puzzles / 87 answers + 10 dev fixtures**, `build:all` Yandex/VK/OK/Web PASS;
- production fixture-isolation scans PASS во всех четырёх distributions; `git diff --check` PASS; frozen model/validator/content/economy без изменений;
- реальный `page.mouse.wheel(0, 700)` на `culture-synonym-01`: body 1103 px, mask 1037 px, `scrollOffset` 0 → **106** (вычисленный максимум), обратно `wheel(0, -700)` → **0**;
- actual Phaser hit areas → CSS canvas transform: минимум critical target **44.262 CSS px** на 360×640 и **44.114 CSS px** на 390×844; DPR2 дал те же CSS-размеры;
- real pointer taps: Й/Ю, Delete, answer cells/pagers, Next, Hide/Show, 9-answer pagination до `a9`, 10-letter answer cell pager до последней клетки. По 45 Game zones в каждом touch profile — **0 overlaps / 0 out-of-canvas**;
- полный 13-puzzle browser regression: 13/13 completed, 120 coins, `levelsCompleted=13`; tutorial replay `nature-definition-01`, reward 0, exact `Поздравляем!`; final no-next/all-completed replay и audio/settings refresh сохранены; page/console/failed/external requests = 0.

**Evidence:** `docs/review/t209/controller-r027.json`, `docs/review/t209/controller-evidence/controller-r027-probes.json`, screenshots `controller-r027-*`; worker machine-readable evidence `docs/review/t209/evidence/t209-browser-results.json`. WebM recording was unavailable only in the controller harness; the same full suite passed with recording disabled.

**Границы:** human-audible output and native partner ad playback remain unverified. Known npm audit/validator/Vite warnings remain non-blocking. PR #2 targets `main`; integration follows `TASKS.md` through the controller branch and is not inferred from the PR.

**Следующее действие:** назначить **T-212 — P0 integration hardening** отдельным scope. T-210/T-211 не начаты.

Контрольная ветка: `arena/ff832f70-cross`. Worker-ветка: `arena/b13eadef-cross`. Основание: `05a674ea8441cba3c6e570588b17d2eb1e9c83cf`.

Формат записи: T-XXX, worker SHA, base SHA, результат проверки, команды, runtime/visual evidence, дефекты, следующее действие. Отчёты worker без независимо проверенного SHA не принимаются.

## 07.12.2026 — R-025 — T-208 accepted

**Correction implementation:** `841be5bf6eb69b1f2777544e92265371072d8922`. **Report/HEAD:** `a63f59fc79b041f17422ebfbbdacf69c37c27cc0`. **Correction base:** `ebd326aed9b1e710f2b064ffa0767d4862d105d4`.

**Решение:** `accepted`. Два обычных correction commits поверх R-024 report HEAD, без force-push/rebase. Frozen model/validator/content/EconomyService unchanged; T-209 не начат.

### Независимо подтверждено

- Clean checkout: `npm ci` PASS; `npm test` **125/125** в 13 files; validator 13/87; build:all Yandex/VK/OK/Web PASS; fixture isolation и diff-check PASS.
- Home: saved order-1 attempt overrides stale tutorial selection; Home selects `nature-definition-01`, показывает `Продолжить`; currentPuzzleByTopic.nature и attempt сохраняются.
- Fact: exact Text `Поздравляем!` присутствует, награда +10 фактическая.
- Replay: tutorial after later completions ведёт на immediate next `nature-definition-01`, reward 0/coins 10. При всех 13 completed replay tutorial также ведёт на order 1, reward 0/coins 120; final puzzle остаётся no-next.
- Targeted console/page errors = 0. Worker full 13-puzzle run/WebM приложен; controller не повторяет его в software renderer из-за ffmpeg/таймингов, но clean full checks и direct regression probes PASS.
- Evidence: `docs/review/t208/controller-r025.json`, `docs/review/t208/controller-evidence/`.

**Следующее действие:** T-209 остаётся отдельным назначением; реализация T-209 не начата.

## 07.12.2026 — R-024 — T-208 changes requested

**Worker implementation:** `691d117f8c2f061d2f298e5173fdb8b9587c270b`. **Report/HEAD:** `ebd326aed9b1e710f2b064ffa0767d4862d105d4`. **Base:** `40b0eef9bee783f4ea46c34260812f23fb758144`.

**Решение:** `changes_requested`. History обычный, два commits; frozen model/validator/content/EconomyService unchanged, T-209 не начат. Merge не выполнялся.

### Независимо подтверждено

- Clean checkout: `npm ci` PASS; `npm test` **122/122** в 13 files; validator 13/87; build:all Yandex/VK/OK/Web PASS; fixture isolation и diff-check PASS.
- Locked direct route не создаёт attempt; settings persistence и modal pointer-blocking прошли; production topic metadata и replay reward 0 подтверждены; Fact text bounds всех 13 пазлов в пределах canvas; targeted console/page errors = 0.
- Полный worker E2E в controller environment не принят как независимо повторённый: отсутствует Playwright ffmpeg binary, а software renderer даёт нестабильные scene-fade тайминги. Targeted probes выполнялись напрямую через production model/scene state.
- Evidence: `docs/review/t208/controller-r024.json`, `docs/review/t208/controller-evidence/`.

### Блокирующие замечания

1. **Home stale selection:** после tutorial → Fact/next → order 1 → Back Home остаётся `selectedPuzzleId=tutorial_ru`, CTA `Повторить`, хотя saved attempt/current — `nature-definition-01`. Continue для текущего пазла не показывается.
2. **Fact heading:** обязательный `Поздравляем!` отсутствует; отображается только `ПАЗЛ РЕШЁН!`.
3. **Replay next skip:** `getNextPuzzle()` ищет следующий unlocked+incomplete. После completion tutorial+order 1 replay tutorial ведёт на order 2 (`Следующая тема`), перескакивая order 1. По контракту next должен быть следующим по `order`, независимо от completion; no-next только у последнего.

**Следующее действие:** worker исправляет три defects обычными commits поверх report HEAD, добавляет targeted regressions, повторяет full checks и публикует новый HEAD. T-208 остаётся active correction; T-209+ запрещены.

## 07.12.2026 — R-022 — T-207 accepted and integrated

**Worker implementation:** `69b85c14283382714bcd52f4274570ca72b4ff4e`. **Report/HEAD:** `69de0794b03db9542bc78f77ae205f33e6b98a46`. **Base:** `08a6287058f280c596e5e408b24e6740128a58e3`. **Control merge:** `4b47244653217d648ada3be189af7dd01467a539`.

**Решение:** `accepted`. Четыре обычных commits поверх R-021 HEAD, без force-push/rebase. Frozen model/validator/content/EconomyService не изменены; T-208 не начинался до acceptance.

### Независимо подтверждено

- Clean checkout: `npm ci` PASS; `npm test` **116/116** в 11 files; validator 13/87; build:all Yandex/VK/OK/Web PASS; fixture isolation и diff-check PASS.
- 50/50: previously wrong `Ю` и correct `П` переопределяются в disabled `#718098`; input guard, entries и state после refresh сохраняются, повторного списания нет.
- Прямой probe `BasePlatformAdapter.showRewardedVideo`: reward=0, close=1, error=1.
- Review 1/2–4/5+/11–14: unit regression и production browser `5 ошибок`; consume ровно 1.
- Evidence: `docs/review/t207/controller-r022.json`, `docs/review/t207/controller-evidence/controller-r022.json` и screenshots.

**Следующее действие:** назначить T-208/R-023 отдельно; T-209+ остаются заблокированы до accepted T-208.

## 07.12.2026 — R-021 — T-207 changes requested

**Worker implementation:** `0d864c41ffcf4e2a59d6193f9139c7269c27c0ba`. **Report/HEAD:** `08a6287058f280c596e5e408b24e6740128a58e3`. **Base:** `86473307e2c845e6c024cf62a32faa067ad66d69`.

**Решение:** `changes_requested`. Worker fast-forwarded base корректно, history обычный, 27 файлов в scope; model/validator/content/tutorial/EconomyService byte-identical, T-208 не начат. Merge не выполнялся.

### Независимо подтверждено

- Clean checkout report SHA: `npm ci` — **PASS**; `npm test` — **114/114 PASS** в 10 files; validator 13/87, build:all Yandex/VK/OK/Web — **PASS**; production bundle scans и `git diff --check` — **PASS**. Non-blocking warnings прежние.
- Independent Chromium 390×844: hint consume/reveal/save, rapid double-tap one consume, review errors/modal/correction/duplicate, 50/50 model exclusions/input guard/refresh restore, zero-inventory truthful unavailable acquisition. 360×640 и desktop controls/hint fit. Last-letter hint completion and fresh replay passed. Console/page/failed/external = 0.
- Девять дополнительных lock/service/repository probes **9/9 PASS**: single/double/question/doubleQuestion rules, question index hiding, save/reload/restore, zero-inventory no model call, rollback on commit failure, rewarded stale/close/error/duplicate cases.
- Evidence: `docs/review/t207/controller-r021.json`, `docs/review/t207/controller-evidence/`.

### Блокирующие замечания

1. **50/50 key visual state:** в `CyrillicKeyboard.render` model-provided `disabledLetters` не переопределяет ранее установленные `wrong`/`correct` states. После ввода `Ю` в другом ответе и применения 50/50 клавиша остаётся red wrong (`#ffe9e9`) вместо disabled (`#718098`); model guard ввод отклоняет, но визуальный контракт и disabled-key behavior нарушены. Требуется override disabled + component regression.
2. **Base fallback fake reward:** `BasePlatformAdapter.showRewardedVideo` по-прежнему вызывает `onRewardCallback` без показа. Прямой probe подтвердил reward call. Это противоречит явному T-207 запрету auto-reward для Base/Web fallback. Все четыре concrete adapters переопределяют метод, поэтому Web smoke зелёный, но fallback остаётся дефектным. Требуется error/close-only base и test.
3. **Review pluralization:** для пяти ошибок UI выводит `В этом уровне есть 5 ошибки`. Нужны `ошибка/ошибки/ошибок` по числу, включая 11–14, и regression для 5 ошибок.

**Следующее действие:** worker исправляет эти три дефекта новыми обычными commits на `arena/b13eadef-cross`, публикует новый HEAD и evidence. T-207 остаётся active correction; T-208+ запрещены до accepted.

## 07.12.2026 — R-020 — T-207 assigned

**Решение:** `T-207 = ASSIGNED` после accepted/integrated T-205/T-206A/T-206B. Активное задание переписано в `WORKER_BRIEF.md`; T-206B brief сохранён как `WORKER_BRIEF_T-206B.md`.

**Scope:** inventory-gated hint/review/50-50, все четыре lock variants и честные acquisition paths. Model/validator/content/T-205 save/economy semantics остаются frozen. Запрещены бесплатная выдача при нуле, negative inventory, fake web rewarded, reward до confirmed callback, прямые localStorage/SDK calls, новые lock rules, shop/SKU/prices и T-208+.

**Следующее действие:** worker fast-forward на control HEAD, содержащий R-019 acceptance/R-020 и merge `fd5b0d06d758d28b00747b71be309b77b2b4ceff`, без force-push. После публикации контролёр независимо проверит transactions/idempotency, hint/review/50-50, locks, mocked rewarded callbacks, refresh/resume/completion, responsive/browser/network/privacy и production/dev isolation. До accepted T-207 следующая задача не назначается.

## 07.12.2026 — R-019 — T-206B accepted and integrated

**Worker implementation:** `de006204c22efa719997c92e83bd6ad05477165e`. **Report/HEAD:** `1b7c5080edb15cf04f24232ea0bfb7633716fd9e`. **Base:** `b126288a045ad60eeb6054f78cde23c3de0aea29`. **Control merge:** `fd5b0d06d758d28b00747b71be309b77b2b4ceff`.

**Решение:** `accepted`. Worker history обычный fast-forward без force-push/rebase; published SHA совпали. T-207/T-208 и новые механики не начаты.

### Независимо подтверждено

- Полный diff: 9 файлов, 6106 insertions/61 deletions — только authored production content, content docs/tests и report/evidence. `QuotePuzzleModel.js`, `QuoteContentValidator.js`, T-206A runtime/UI, tutorial reference и T-205 persistence/economy byte-identical к base. `git diff --check` чистый; `.gitignore`, dist и unrelated files не затронуты.
- Detached clean checkout report SHA: `npm ci` — **PASS**; `npm test` — **104/104 PASS** в 9 files; `npm run validate:levels` — **PASS**, 13 production puzzles / 87 answers / 228 aggregate per-puzzle symbols; `npm run build:all` — **PASS** Yandex/VK/OK/Web. Ожидаемые warnings: 5 dev-tree advisories, `UNUSED_DEV_SYMBOL`, Vite large chunk.
- Independent content audit **146/146 PASS**: 12 новых пазлов, quotas 4/3/3/2, orders 1–12, nature/history/science/culture по 3; 4–9 answers; source/license/editorial metadata; quote/symbol resolution; compose multiset groups 3+3 и 4+4; 10 dev fixtures остаются `devOnly` и вне production. Exact tutorial deep-equals base, SHA-256 `5e2e10b1f8d8a4b7c9cbf20375a9b9b07a0612341c669d79951fe91b9dacc2d3`, order 0, reward 0.
- Validator/model autoplay независимо пройден для всех 13 production puzzles до `levelComplete`; serialize/restore проверен для каждого. Worker inventory 13/87 и 12 new/83 answers совпадает с raw JSON/decoded quotes.
- Редакторски проверены все 12 новых clues/answers, quotes/facts/synonyms/antonyms/compose groups/locks/source stamps. Факты — original general-knowledge summaries без неподтверждённых дат/чисел и атрибутированных цитат. Uniform 10-coin reward зафиксирован как authored choice, не reference economy.
- Production bundles Yandex/VK/OK/Web: 10 dev IDs и `devPuzzle` отсутствуют, новые static IDs присутствуют; runtime network loader не добавлен.
- Focused independent Chromium smoke **8/8 PASS**: production tutorial definition, first-use card, immediate ЙЦУКЕН input, refresh/card suppression/exact letter restore, raw-save privacy, DEV-only compose selector; console/page errors и external requests = 0. Полный R-017 browser/video matrix не повторялся для неизменённых UI/runtime.
- Evidence: `docs/review/t206b/controller-r019.json`, `docs/review/t206b/controller-evidence/content-audit.json`, `browser-smoke.json`.

### Принятые границы и warnings

Новый production pack пока content-only и не подключён к Home/progression до T-208. T-207 help/locks/acquisition, T-208+ и full shop не начаты. Project-authored metadata не является внешней лицензией. Headless Chromium smoke only; physical devices/other engines не проверялись. Non-blocking: npm advisories, expected `UNUSED_DEV_SYMBOL`, Vite large chunks.

**Следующее действие:** T-206B закрыт и интегрирован. Назначен T-207 как R-020; worker fast-forward на control HEAD с R-019 acceptance/R-020 и merge `fd5b0d06d758d28b00747b71be309b77b2b4ceff`, без force-push.

## 07.12.2026 — R-018 — T-206B assigned

**Решение:** `T-206B = ASSIGNED` после accepted/integrated T-206A. Активное задание переписано в `WORKER_BRIEF.md`; T-206A brief сохранён как `WORKER_BRIEF_T-206A.md`.

**Scope:** 12 оригинальных project-authored production puzzles + точный tutorial: 4 definition, 3 synonym, 3 antonym, 2 compose, минимум 3 темы, 4–10 answers на пазл, quotes/facts/source metadata/rewards/stable order, editorial review и autoplay. Новые механики, progression UI, Fact/Win/Next/unlock, hint/review/shop, runtime network/generation и T-207+ исключены. Новые пазлы станут доступны через Home только в T-208.

**Следующее действие:** worker fast-forward на control HEAD, содержащий R-017 acceptance/R-018 и merge `ee3dcff7521c553f85e4406e4bc024b6bb6ecf18`, без force-push. После публикации контролёр проверит content quotas/editorial quality, validator/model autoplay всех 13 production puzzles, source/license records, dev/bundle isolation и tutorial regression. До accepted T-206B следующая задача не назначается.

## 07.12.2026 — R-017 — T-206A accepted and integrated

**Worker implementation/evidence:** `02843a9e5a12f5ddc70e8cc1ee3abfa3e452cc3f`. **Report/HEAD:** `01af1a0702dfe148fc6981f99f5ec281c6313578`. **Base:** `9e04ccd96a197e5b69a6156ee9e09fd65639901c`. **Control merge:** `ee3dcff7521c553f85e4406e4bc024b6bb6ecf18`.

### Независимо подтверждено

- Full diff/ancestry: 14 файлов, 605 insertions/10 deletions, только loader/normalizer, dev fixture registry, clue/card presentation, backward-compatible first-use flags, scene integration, tests и worker report/evidence. `QuotePuzzleModel.js`, `crossword-content.json`, `QuoteContentValidator.js`, licenses и T-205 save/economy semantics не изменены. T-206B/T-207/progression controls не начаты; `git diff --check` чистый.
- Detached clean checkout report SHA: `npm ci` — **PASS**; `npm test` — **100/100 PASS** в 8 files; `npm run validate:levels` — **PASS**, 1 production + 10 dev fixtures; `npm run build:all` — **PASS** Yandex/VK/OK/Web. Ожидаемые warnings: 5 dev-tree advisories, `UNUSED_DEV_SYMBOL`, Vite large chunk.
- Independent loader probes **3/3 PASS**: production default deep-equals exact `tutorial_ru` and is cloned; `standard`/unknown puzzle mode и answer type normalize to definition once per value with dev-only warning; metadata `locks`/`composeGroups`/`quoteCells.line` сохраняется, source не мутируется; unknown dev id безопасно возвращает exact tutorial.
- Все 10 fixtures прошли validator/model autoplay worker tests. Production bundle scans для всех 4 platforms: fixture IDs, compact compose records и `devPuzzle` отсутствуют; production registry остаётся `tutorial_ru`.
- Independent Chromium 158 targeted matrix **52/52 PASS**: production first-use card, input gate/close/immediate ЙЦУКЕН input, Back, persistence, exact refresh resume, DOM/accessibility/raw-save privacy; все 4 mode dev flows до `levelComplete`; per-mode independence and refresh suppression; dev topic cursor/completion isolation; 390×844, 360×640, desktop 1440×1000 layouts for all modes. Console/page errors, external requests and failed requests = 0.
- Отдельный production completion/replay scenario **11/11 PASS**: Back remains usable while card open; close → input → refresh → exact resume; tutorial completion with reward 0 recorded once; replay starts fresh and does not duplicate completion/reward/stats. Видео `production-first-use-resume-completion-replay.webm` (390×844, 41.72 s) и 18 screenshots приложены.
- Evidence: `docs/review/t206a/controller-r017.json`, `docs/review/t206a/controller-evidence/`. Worker browser limitation не считалась pass; недостающие browser checks независимо выполнены controller.

### Принятые границы и warnings

T-206A criteria выполнены. T-206B, production content pack, Fact/Win/Next/unlock, hint/review/50-50 UI, shop/IAP/rewarded, lives/daily/settings, cloud и fake controls не начаты. Non-blocking: headless Chromium only, physical devices/other engines не проверялись; tutorial reward=0; ожидаемые npm/validator/Vite warnings. Для compose поддерживаются reference examples 3+3/4+4, а иная форма использует generic tip without invented example.

**Следующее действие:** T-206A закрыт и интегрирован. Немедленно назначен T-206B как R-018; до accepted T-206B T-207+ не начинаются.

## 07.12.2026 — R-017 — T-206A assigned

**Решение:** `T-206A = ASSIGNED` после accepted/integrated T-205. Активное задание переписано в `WORKER_BRIEF.md`; T-205 brief сохранён как `WORKER_BRIEF_T-205.md`.

**Scope:** runtime loader/normalizer для `definition`/`synonym`/`antonym`/`compose`, точный embedded `tutorial_ru`, type-specific clue presentation, first-use cards с текстами референса, сохранение first-use flags через cross profile и явный dev-only доступ ко всем 10 fixtures. Production content pack, progression/unlock/Fact/Win, hint/review/50-50 UI, T-207+ и T-206B остаются вне scope.

**Следующее действие:** worker fast-forward на control HEAD, содержащий R-016/R-017 и merge `ccfa607fff50fdb28b860bff8b0bb5fa2887db72`, без force-push. После публикации контролёр проверит все 4 режима, dev-only isolation, first-use persistence, tutorial save/resume regression, compose keyboard, privacy и console/network. До accepted T-206A следующая задача не назначается.

## 07.12.2026 — R-016 — T-205 accepted and integrated

**Worker implementation/evidence:** `59e1716148b695b46db51485f975281c02951fe2`. **Report/HEAD:** `b0107a2f6c02fb0a830b1ac6663c0fb73fbba3a3`. **Base:** `95f05ceb0c3ee7e8acb15ebbdbdc61c5ba377c25`. **Control merge:** `ccfa607fff50fdb28b860bff8b0bb5fa2887db72`.

### Независимо подтверждено

- Ancestry/full diff: 32 files, разрешённые repository/economy/StorageAdapter/scene/tests/report/evidence. `git diff --check` чистый. `QuotePuzzleModel.js` byte-identical accepted T-203 и остаётся import-free; `oncePerPuzzle()`, T-206A и scanword mechanics отсутствуют.
- Detached clean checkout report SHA: `npm ci` — **PASS**; `npm test` — **92/92 PASS** в семи test files; `npm run validate:levels` — **PASS**, 11 valid puzzles; `npm run build:all` — **PASS** Yandex/VK/OK/Web.
- Storage boundary: точный `<platform>:cross:save:v1` через `StorageAdapter`, `migrateLegacy:false`; web/vk/ok/yandex isolation. Legacy `game_economy` sentinel `{"coins":100,"marker":"sentinel"}` остался byte-identical, cross coins = 0. Scene не обращается к localStorage/SDK/cloud/analytics напрямую.
- Repository/economy: defaults 0/3/1/0, schema/attempt validation, exact `serialize()`/`restore()`, atomic completion/best results/reward/stats/attempt removal, replay/double operation idempotency, restart только attempt, reward/spend/buy/refund без negative balance, 1024-entry non-evicting operation journal.
- Independent Chromium 390×844 DPR2: один debounce commit; exact refresh resume; один synchronous Back flush и один pagehide flush до 300 ms timer; exact resume в обоих случаях. Touch completion записал `rewardClaimed`, reward 0, `levelsCompleted=1`, закрыл attempt; repeated render/refresh/replay не дублировали reward/stats. Пять re-entry cycles: одна active scene, `notifyReadyCount=1`, без лишних writes.
- Desktop 1440×1000: physical Cyrillic `Г` save/restore exact, mouse navigation pass. Corrupt JSON: bounded backup + safe defaults + playable recovery + последующий valid commit. Simulated QuotaExceededError: `memory-only`, in-memory attempt сохранена, Back работает без page errors.
- Live two-tab: реальные последовательные `storage` events обновили actual repository в обе стороны; malformed event ignored; durable JSON валиден и содержит оба operation IDs. Simultaneous stale-write stress не заявляется; policy — documented last-write-wins без merge/CRDT/cloud.
- Normal browser runs: console/page/request errors = 0, external/SEVEREX requests = 0. Expected answers отсутствуют в page text/accessibility tree и unrevealed save. Все 24 worker artifacts (5 JSON, 9 PNG, 10 WebM) присутствуют и валидны; controller evidence — 12 artifacts, включая runtime JSON и screenshots.

### Принятые границы и warnings

T-205 criteria выполнены. Hint/review/50-50 UI, shop/acquisition, rewarded/IAP, lives/daily/settings, Fact/Win/Next/unlock, production content/mode loader и cross-cloud sync не начаты. Неблокирующие заметки: Chromium-only/headless; two-tab только sequential, quota/security simulated; tutorial reward = 0, nonzero economy покрыта transaction tests; 5 dev-tree advisories, ожидаемый `UNUSED_DEV_SYMBOL`, Vite large chunk. Evidence: `docs/review/t205-controller-r016.json`, `docs/review/t205/controller-evidence/`.

**Следующее действие:** T-205 закрыт и интегрирован. Немедленно назначен T-206A как R-017; worker не расширяет его до T-206B/T-207+.

## 07.12.2026 — R-015 — T-205 assigned

**Решение:** `T-205 = ASSIGNED` после accepted/integrated T-204. Активное задание переписано в `WORKER_BRIEF.md`; T-204 brief сохранён как `WORKER_BRIEF_T-204.md`. Worker fast-forward на control HEAD, содержащий R-014/R-015 и merge `d77426febead5295ab0f106e410bac57d5c5e7f6`, без force-push.

**Scope:** `CrosswordProgressRepository`, `EconomyService`, `<platform>:cross:save:v1` через существующий `StorageAdapter`, точный model snapshot resume, debounce/pagehide/back flush, completion/reward idempotency, restart attempt, corrupt/quota/two-tab policy и T-204 scene integration. Legacy saves/cloud/SDK/analytics, hint/review/50-50 UI, shop/Fact/Win/Next/unlock/daily/settings UI, production content и mode loader остаются вне scope.

**Следующее действие:** worker публикует обычный T-205 commit/report с schema/API, тестами, browser refresh/back/pagehide evidence, legacy sentinel, completion/replay/restart, console/network и screenshots/video. Контролёр независимо проверит всё перечисленное; только после accepted назначается T-206A.

## 07.12.2026 — R-014 — T-204 accepted and integrated

**Worker implementation:** `b04ed92392cc10b955f0975475cac0c0c1fe68cb`. **Report/HEAD:** `2c67709fbbf458a8eedb6312c08ea71ee01690f3`. **Base:** `b4282fd4db3e156185e78520054314e2d74627fc`. **Control merge:** `d77426febead5295ab0f106e410bac57d5c5e7f6`.

### Независимо подтверждено

- Ancestry/full diff: 22 files, только T-204 UI/components/view-model/tests/report/evidence. `git diff --check` чистый. `QuotePuzzleModel.js` byte-identical accepted T-203, imports отсутствуют; `oncePerPuzzle()` и T-205+ не добавлены. Dev fixture runtime/progression не появился.
- Detached clean checkout report SHA: `npm ci` — **PASS**; `npm test` — **76/76 PASS** в шести test files; `npm run validate:levels` — **PASS**, 11 valid puzzles; `npm run build:all` — **PASS** Yandex/VK/OK/Web.
- Independent Chromium: полный tutorial path на 390×844 DPR2 touch и mouse flows на 360×640, 596×1280, desktop 1440×1000. Wrong/correction/backspace/next/completion прошли; после completion ввод заблокирован. Touch probes дополнительно подтвердили Home → Game и one touch = one input на всех мобильных viewport.
- Visual/pixel checks: wrong key/cell красные с рамкой; после correction красные состояния исчезли. Quote не открывается от wrong letter, открывается после correction. Locked/revealed states покрыты model/component tests.
- 5/5 virtual и 5/5 physical Home → Game → Home cycles: fresh state, `fieldRevision = 1`, `uiInputCount = 1`, одна active scene. Physical Cyrillic/Enter работают при скрытой экранной клавиатуре, Escape возвращает клавиатуру. `notifyReadyCount = 1`; final active scene Home.
- Logical/backing: DPR2 `610×1356` / `1220×2712`, DPR1 `610×1356`; CSS mapping соответствует accepted T-202. Body/canvas text пустые, expected answers отсутствуют в accessibility tree. Console/page/request errors = 0, external/SEVEREX requests = 0.
- Все 12 worker artifacts присутствуют и имеют валидные PNG/WebM/JSON signatures. Два 390×844 worker screenshots независимо воспроизведены byte-identical. Controller evidence: 12 дополнительных artifacts, включая video, screenshots, wrong-state и runtime JSON.

### Принятые границы и warnings

T-204 criteria выполнены. UI синхронизируется только через accepted model operations и presentation metadata; expected answers не извлекаются. Storage/economy/hints/Fact/Win/T-205+ не начаты. Неблокирующие заметки: headless/эмуляция вместо физических устройств и других browser engines; production packs/four-mode runtime позже; tutorial clues короткие, long-clue покрыт synthetic tests; 5 dev-tree advisories, ожидаемый `UNUSED_DEV_SYMBOL`, Vite large chunk. Evidence: `docs/review/t204-controller-r014.json`, `docs/review/t204/controller-evidence/`.

**Следующее действие:** T-204 закрыт и интегрирован. Немедленно назначен T-205 по постоянному workflow; worker не расширяет его до T-206+.

## 07.12.2026 — R-013 — T-204 assigned

**Решение:** `T-204 = ASSIGNED` после accepted/integrated T-203. Постоянное рабочее правило владельца: после завершения и приёмки задачи контролёр сразу готовит следующий рабочий handoff, не ожидая отдельного напоминания. T-203 закрыт; worker получает T-204.

**Scope:** QuoteView, AnswerRowsView, CluePanel, полная ЙЦУКЕН-клавиатура, physical keyboard, touch/mouse tutorial и синхронизация UI только через accepted `QuotePuzzleModel`. Saves/progress/economy, hint/review/50-50 acquisition, Fact/Win/rewards, production content и mode loader остаются T-205+; model API frozen.

**Старт worker:** strict fast-forward на control HEAD, содержащий R-013, без force-push; реализация новым обычным commit. Активное задание переписано в `WORKER_BRIEF.md`; T-203 brief сохранён как `WORKER_BRIEF_T-203.md`. Обязательные команды: clean `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:all`, `git diff --check`, browser runtime и screenshots/video.

**Следующее действие:** worker публикует T-204 commit и report с SHA/API/data flow/tests/imports/known gaps, screenshots/video и console/network evidence. Контролёр проверяет diff, clean install, model boundary, реальный tutorial touch/mouse, wrong/backspace/next/locks, keyboard double-input, physical keyboard, responsive layout, repeated navigation и отсутствие ответов в page text/accessibility tree. Только после accepted назначается T-205.

## 07.12.2026 — R-012 — T-203 accepted and integrated

**Original worker commit:** `8ad8dd5d2a16118580269af2c09e8b5d1791dcb6`. **R-011 correction:** `fc02cb253170b501aa2a4479ce24754b35b3fb56`. **Base correction:** `8ad8dd5d2a16118580269af2c09e8b5d1791dcb6`. **Result:** `accepted`. Worker history обычная, correction — прямой child; force-push/rebase не использовались. Код интегрирован в control merge commit `885dc027ec49b23d7b65e95cdc0a09d2cae71c71`.

### Независимо подтверждено

- Полный T-203 diff от `3cfc325` содержит только `src/game/QuotePuzzleModel.js` и `tests/quote-puzzle-model.test.js`; `git diff --check` чистый. Модель не имеет imports, `oncePerPuzzle()` отсутствует, T-204 не начат.
- Detached clean checkout точного correction SHA: `npm ci` — **PASS**; `npm test` — **63/63 PASS** в четырёх test files, включая 23 model tests; `npm run validate:levels` — **PASS**, 11 valid puzzles; `npm run build:all` — **PASS** Yandex/VK/OK/Web.
- Все четыре R-011 repro независимо закрыты: completed-selection restore, review change/revert включая restore, caret к полностью заполненному незавершённому ответу, 50/50 selector до/после применения и restore. Targeted probes — **4/4 PASS**.
- Дополнительный deterministic fuzz: **44 000** случайных serialize/restore проверок по tutorial и всем valid fixtures + **6 475** review-consistency проверок после restore; расхождений **0**.
- Модель остаётся чистой и детерминированной: symbol map, answers/quote, selection/caret, input/backspace, reveal, locks, review, 50/50, completion, JSON-safe snapshots. Phaser/DOM/storage/platform/repositories/economy/timers не добавлены; model-only `elapsedMs` сохраняется без запуска таймера.

### Принятые границы и warnings

R-011 закрыт полностью. Сканвордные сетки, пересечения слов, новые правила и `oncePerPuzzle()` не добавлялись. T-204 разблокирован, но **не назначен и не начат**. Неблокирующие предупреждения сохраняются: 5 dev-tree advisories, ожидаемый dev-only `UNUSED_DEV_SYMBOL`, Vite large chunk. Evidence: `docs/review/t203-controller-r012.json`.

**Следующее действие:** T-203 закрыт. Отдельно назначить T-204 после явного продолжения; до назначения worker не расширяет scope.

## 07.12.2026 — R-011 — T-203 changes_requested

**Worker commit:** `8ad8dd5d2a16118580269af2c09e8b5d1791dcb6`. **Base:** `3cfc32575bbdc740c470a6c1320fdf4c376cfb8c`. **Result:** `changes_requested`. T-203 не accepted; T-204+ остаётся заблокированным.

### Независимо подтверждено

- Base — прямой parent worker commit; diff содержит только `src/game/QuotePuzzleModel.js` и `tests/quote-puzzle-model.test.js`; `git diff --check` чистый.
- Detached clean checkout точного worker SHA: `npm ci` — **PASS**; `npm test` — **59/59 PASS** в четырёх test files; `npm run validate:levels` — **PASS**, 11 valid puzzles; `npm run build:all` — **PASS** для Yandex/VK/OK/Web.
- Модель не имеет imports; Phaser/DOM/storage/platform/repositories/timer/network не используются. `oncePerPuzzle()` отсутствует согласно уточнению; T-204 не начат.
- Warnings не изменились: 5 dev-tree advisories, ожидаемый dev-only `UNUSED_DEV_SYMBOL`, Vite large chunk.

### Blocking defects

1. **Собственный snapshot завершённой попытки не восстанавливается.** После полного ввода `КОТ` модель закономерно имеет `selectedAnswerId = "a1"`, `selectedLetterIndex = null`, `levelComplete = true`. `restore(serialize())` возвращает `INVALID_SNAPSHOT: Snapshot selection is invalid`, потому что restore допускает только `(null, null)` или `(answerId, integer editable index)`. Аналогичное состояние возникает при выборе уже завершённого ответа в незавершённом пазле. Нужно принять валидный `(knownAnswerId, null)` и добавить round-trip tests завершения и выбора complete answer.
2. **Review ошибочно остаётся duplicate после изменения поля.** Воспроизведение: review состояния A → `reviewsUsed = 1`; изменить A → B → A; повторный review возвращает `reviewDuplicate = true` и не увеличивает счётчик. Требование §6.5: review после изменения поля — отдельное использование. Нужно отслеживать изменение поля/монотонную revision с момента последнего review, а не только равенство текущей signature последней проверенной. Немедленный повторный клик без изменений по-прежнему не должен списываться дважды; защита должна сохраняться через serialize/restore.
3. **Caret пропускает следующий незавершённый ответ, если в нём нет пустых ячеек.** При `a1=А`, `a2=Б`: заполнить a2 неверной `В`, затем завершить a1 правильной `А`. a2 остаётся незавершённым, но selection остаётся `a1/null`, потому что `#moveCaretAfterInput()` ищет в следующем ответе только empty editable cell. Требуется выбирать следующий незавершённый ответ и детерминированную editable/wrong позицию, даже если пустых ячеек уже нет.
4. **Read-only 50/50 selector обходит состояние применения.** На свежей модели `fiftyFiftyAppliedByAnswer.a1 = false`, но `getFiftyFiftyDisabledLetters("a1")` уже возвращает 29 букв; дополнение множества раскрывает обязательные буквы. Селектор должен отражать текущее applied state: до применения — пусто/недоступно, после — стабильный набор; альтернативно предоставить эквивалентный безопасный API. Нужны before/after/repeated/restore tests.

### Требуемое исправление

Обычный fix commit от `8ad8dd5d2a16118580269af2c09e8b5d1791dcb6`, без rebase/force-push. Scope остаётся T-203 model/tests; `oncePerPuzzle()` не добавлять, T-204+ не начинать. Повторить `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:all`, `git diff --check` и targeted regression tests для всех четырёх находок. Полные repro/expected/evidence: `docs/review/t203-controller-r011.json`.

**Следующее действие:** worker публикует correction commit и report; контролёр повторяет focused R-011 checks и полный T-203 review. Только после accepted назначается T-204.

## 07.12.2026 — R-010 — T-203 assigned

**Решение:** `T-203 = ASSIGNED` после accepted T-202. Активное задание переписано в `WORKER_BRIEF.md`; архив T-202 сохранён как `WORKER_BRIEF_T-202.md`. Scope: только чистая `QuotePuzzleModel` и unit tests; UI/storage/economy/content runtime не входят.

**Указание владельца:** не придумывать сканворды, перекрёстные сетки, пересечения слов или новые механики. Открытые интернет-источники можно использовать как референс/основу собственных материалов при необходимости, фиксируя источник и условия использования. Это ограничение записано в `GAME_SPEC.md` §6.0, `TASKS.md` и `WORKER_BRIEF.md`. Неоднозначные правила не додумываются — worker задаёт вопрос контролёру.

**Старт worker:** fast-forward на control HEAD, содержащий R-010, без force-push; реализация новым обычным commit. Локальные старые документы/`.gitignore` не включать. Обязательные команды: clean `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:all`. Модель не должна импортировать Phaser/DOM/platform/storage/repositories; T-204+ не начинать.

**Следующее действие:** worker публикует T-203 commit и report с SHA/API/tests/imports/known gaps; контролёр независимо проверяет diff, pure-model boundary, 10 обязательных групп тестов, tutorial autoplay и builds. Только после accepted назначается T-204.

## 07.12.2026 — R-009 — T-202 accepted

**Worker commit:** `520fad8833e5729e6e64a5b1bd3493ed78265d70`. **Base:** `d55f9df2c4091029b96616cb9bf9b3df7e46ec9b`. **Result:** `accepted`. R-008 исправлен; R-007 high-DPI сохранён. T-202 принят и интегрирован в control merge commit `3b509ae4875476c6d6568eadd61d03ae9cba4365`. T-203 разблокирован, но ожидает отдельного назначения.

### Независимо подтверждено

- Worker HEAD совпал с опубликованным SHA; fix — один обычный commit, strict descendant `d55f9df`. Diff содержит только Home/Game guard reset, lifecycle test и T-202 evidence. High-DPI implementation, validator/content и T-203 файлы не изменены. `git diff --check` чистый.
- Clean isolated checkout точного worker SHA: `npm ci` — **PASS**; `npm test` — **40/40 PASS** в трёх test files; `npm run validate:levels` — **PASS**, 1 production tutorial + 10 dev fixtures = 11 valid puzzles; `npm run build:all` — **PASS** Yandex/VK/OK/Web.
- Regression proof: новый `tests/crossword-scene-lifecycle.test.js` скопирован на старый base `d55f9df` без scene fix — оба теста ожидаемо падают (`2 failed`, только один transition start вместо двух). На `520fad8` те же тесты проходят **2/2**, полный suite — **40/40**.
- Chromium DPR2, 390×844 touch и desktop 1440×1000 mouse: по **два** полных Home → Game → Back → Home цикла через CTA, затем tutorial card → Game → Back → Home дважды. Все переходы прошли; на каждом checkpoint активна одна сцена, Home guard после возврата снова `false`, `notifyReadyCount = 1`.
- Rapid repeated input: три быстрых CTA/back input в первом цикле не создали лишних scene transitions и не заблокировали последующие циклы.
- High-DPI regression: backing и WebGL drawing buffer `1220×2712`, logical `610×1356`, camera viewport `1220×2712`, zoom `2`, world view `(0,0,610,1356)`. Mobile CSS `379.671875×844`, offset `(5,0)`; desktop CSS `449.84375×1000`, offset `(495,0)`.
- Pointer mapping: mobile CTA world `(305,1161.99999)` и Back `(76.000003,83.999997)`; desktop CTA `(303.7499,1160.736)` и Back `(75.9375,82.716)`. Desktop отклонение от target около 1.3 logical px — CSS pixel quantization, навигация не смещена.
- Delayed Yandex SDK: offline Home, `platformInit = "timeout"`, preload complete, `notifyReadyCount = 1`, page/Console errors = 0, SEVEREX requests = 0. В headless SwiftShader DPR2 до Home около 9.5 s; это не live-device performance benchmark.
- Web external requests = 0; SDK timeout path содержит только ожидаемый задержанный Yandex SDK request. Evidence: `docs/review/t202-controller-r009.json`, `docs/review/t202-controller-r009-runtime.json`.

### Принятый scope и границы

T-202 criteria выполнены: portrait shell/new scene graph, high-DPI, Home/Game/Back, повторная навигация, offline SDK fallback и one-time ready. Применимые B1/B4/B7/B8 и shell-части B2/B5/B6 подтверждены. Gameplay model/input/save/Fact/Next остаются в T-203+ и в этот accepted scope не входят.

Неблокирующие known gaps сохраняются:

- live VK/OK/Yandex containers — T-212;
- полный offline reload после прежней успешной online SDK initialization отдельно не доказан — T-212, не называть проверенным;
- `BackButtonIcon` остаётся `reference-only-unverified` до замены или legal approval;
- пять dev-tree advisories и Vite chunk-size warning не изменились.

**Следующее действие:** T-202 закрыт. T-203 можно назначить отдельным обновлением `WORKER_BRIEF.md`; worker не начинает его без явного назначения. Перед новым назначением worker может fast-forward на control HEAD, содержащий accepted T-202 и R-009.

## 07.12.2026 — R-008 — T-202 changes_requested: high-DPI исправлен, повторная навигация заблокирована

**Worker commit:** `d55f9df2c4091029b96616cb9bf9b3df7e46ec9b`. **Fix base:** `a844d10508dcba02265575070bec18b58e5af6d2`. **T-202 base:** `bec76ec9330fd4b4e9d1472ce775011232f834f2`. **Result:** `changes_requested`. T-202 не accepted; T-203 остаётся заблокированным.

### R-007: независимо подтверждено исправление high-DPI

- `a844d105… → d55f9df2…` — один обычный fix commit, strict descendant; rebase/force-push не использовались. Полный T-202 диапазон: два commit, `git diff --check` чистый, local control docs/`.gitignore` в worker diff отсутствуют.
- Clean isolated checkout точного worker SHA: `npm ci` — **PASS**; `npm test` — **38/38 PASS**; `npm run validate:levels` — **PASS**, 1 production tutorial + 10 dev fixtures = 11 valid puzzles; `npm run build:all` — **PASS** Yandex/VK/OK/Web. Пять существующих dev-tree advisories и Vite chunk warning не изменились.
- Chromium, 390×844 DPR2: `canvas.width/height = 1220×2712`, WebGL drawing buffer `1220×2712`, CSS `379.671875×844`, offset `(5,0)`, логический `gameSize = 610×1356`, camera viewport `1220×2712`, zoom `2`, world view `(0,0)–(610,1356)`.
- Desktop 1440×1000 DPR2: backing/WebGL `1220×2712`, CSS `449.84375×1000`, offset `(495,0)`, та же логическая камера. CTA pointer world: mobile `(305,1161.99999)`, desktop `(303.7499,1160.736)`; целевая логическая точка `(305,1162)`, отклонение desktop около 1.3 px из-за CSS pixel quantization. Back target также попадает в `(76,84)` в пределах 2 logical px.
- Home → Game → Back → Home один цикл проходит, активна одна сцена, `notifyReadyCount = 1`, Console/page errors = 0, third-party/SEVEREX requests = 0. DPR1 390×844 regression проходит. Отдельно проверен production web build: фактический backing/WebGL buffer также `1220×2712`, CSS `379.671875×844`, внешних запросов нет.
- Delayed Yandex SDK: игра в итоге доходит до Home с `platformInit = "timeout"`, preload complete, `notifyReadyCount = 1`, без page/console errors и SEVEREX requests. В headless SwiftShader DPR2 это заняло около 10.1 s; это runtime fallback evidence, не benchmark реального устройства.
- Evidence: `docs/review/t202-controller-r008.json`, `docs/review/t202-controller-r008-runtime.json`.

**R-007 закрыт:** требовался настоящий high-DPI backing store при логических координатах 610×1356, FIT и корректном input mapping. Эта часть теперь подтверждена независимо.

### Новый blocking defect: после Back Home не открывает Game повторно

Расширенный runtime check выявил дефект, не покрытый одним циклом R-007. Phaser повторно использует scene instances, а `transitionStarted` инициализируется только в constructor и не сбрасывается при повторном `create()`:

- `src/scenes/CrosswordHomeScene.js`: `create()` строки 16–17 не сбрасывает флаг; `openGame()` строки 136–140 навсегда видит `true` после первого перехода.
- `src/scenes/CrosswordGameScene.js`: аналогично `create()` строки 13–14 и `returnHome()` строки 69–73. Даже если исправить только Home, следующий Back из Game останется заблокированным.

Фактические состояния Chromium 390×844 DPR2:

```text
initial Home:       active=Home, homeFlag=false, gameFlag=false
first Game:         active=Game, homeFlag=true,  gameFlag=false
returned Home:      active=Home, homeFlag=true,  gameFlag=true
second Play tap:    active=Home, homeFlag=true,  gameFlag=true  -> переход не произошёл
```

Tutorial card → Game → Back также не восстанавливает флаги. Rapid repeated input проверку не проходит, потому что повторный пользовательский переход после возврата игнорируется; защита от дублей не должна превращаться в постоянную блокировку навигации.

### Требуемое исправление

1. Сбрасывать `transitionStarted` при каждом входе в `create()` в `CrosswordHomeScene` и `CrosswordGameScene` либо применить эквивалентный restart-safe guard. Не менять механику/экономику/T-203.
2. Добавить regression coverage именно на повторный вход в те же scene instances; source-only assertion недостаточен.
3. Runtime evidence: минимум два полных цикла Home → Game → Back → Home через CTA, tutorial card → Game, rapid repeated input без дублей, `notifyReadyCount = 1`, одна активная сцена.
4. Повторить DPR2 390×844 и desktop 1440×1000: backing `1220×2712`, FIT/centering, camera/pointer mapping; сохранить исправленный R-007.
5. Повторить clean `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:all` и blocked Yandex SDK timeout.
6. Продолжать обычным fix commit от `d55f9df2c4091029b96616cb9bf9b3df7e46ec9b`; **без rebase/force-push и без начала T-203**. После accepted контролёр отдельно интегрирует T-202 в control; до этого merge в `main` запрещён.

**Следующее действие:** worker публикует fix повторной навигации; контролёр повторяет R-008 reentry и R-007 regression checks.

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