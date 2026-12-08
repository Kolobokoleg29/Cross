# T-212 — Automated integration and platform hardening

**Статус:** assignment, implementation ещё не начат.  
**Минимальный control base:** `4f029a2377d7f765b4c19f13dd35fe8614166529` или более поздний control HEAD, содержащий этот файл.  
**Функциональный baseline:** принятые T-201…T-209; T-209/R-027 integrated merge `7b495e226c114783447b44be826225f76493ccf1`.  
**Scope:** core T-212 для M-CROSS-1. Повторный hardening после T-210/T-211 будет отдельным проходом.  
**Worker branch:** `arena/b13eadef-cross`. **Control branch:** `arena/ff832f70-cross`.

## Обязательный старт

1. Работай в своей текущей worker-ветке. Обычным fast-forward обнови её до актуального `origin/arena/ff832f70-cross`, содержащего это задание. Не переключайся на `main`, не создавай unrelated branches, не используй reset/rebase/force-push.
2. Зафиксируй `BASE_SHA=$(git rev-parse HEAD)`. Если fast-forward невозможен или baseline T-209/R-027 отсутствует — остановись и сообщи. Не пытайся обойти это force-push.
3. PR #2 не является механизмом приёмки. Не мерджи его в `main` и не пытайся самостоятельно мерджить worker в control.
4. Сделай обычные implementation commits и отдельный финальный report/evidence commit. В completion message укажи `BASE_SHA`, implementation SHA и final report HEAD.
5. Сначала воспроизведи/зафиксируй текущее состояние проверок, затем исправляй только подтверждённые integration/platform defects. Не ослабляй и не удаляй существующие тесты ради зелёного результата.

## Цель

Довести принятый P0 **Home → Game → Fact/Win → Next/Home** до воспроизводимо проверяемого, offline-safe и platform-safe состояния. Нужны автоматические integration checks, честные failure paths, чистые production bundles, отсутствие утечек/legacy runtime dependencies и доказательства стабильности.

Это **не feature task**: daily, statistics, shop, lives, quests, payments, subscriptions, leaderboards и online competition не добавляются.

## Жёстко заморожено

Нельзя менять без отдельного явного разрешения:

- production content, stable IDs, puzzle model/validator rules;
- progression/routes, completion/reward semantics, economy transactions;
- save schema v1 и существующие saves;
- tutorial/replay reward `0`, inventory `3/1/0`, locks/50-50 guards;
- exact Fact heading `Поздравляем!`, next-by-order, final no-next, all-completed replay;
- T-209 visual/audio/responsive behavior, включая 44px touch targets и real wheel scrolling;
- honest ads boundaries: close/fail/unavailable/skip не дают награду; live partner playback этим заданием не доказывается;
- прямые SDK/localStorage вызовы из сцен в обход `PlatformManager`/`StorageAdapter`.

Если hardening требует изменения frozen semantics — остановись и опиши проблему контролёру.

## 1. Воспроизводимая automated verification

- Добавь один документированный локальный entrypoint для основных проверок, например `npm run verify`. Он должен запускать как минимум:
  - `npm test`;
  - `npm run validate:levels`;
  - `npm run build:all`;
  - production fixture/legacy/secret isolation scans.
- Отдельно проверь и задокументируй:
  - `npm ci`;
  - `npm run build:web`;
  - `npm run build:vk`;
  - `npm run build:ok`;
  - `npm run build:yandex`;
  - `npm run build:all`;
  - `git diff --check`.
- Если используешь CI workflow, он должен вызывать те же локальные команды. YAML без воспроизводимого локального запуска недостаточен.
- Чистый checkout/install не должен требовать ручных незакоммиченных файлов, sandbox-only paths или скрытых env values.
- Dev fixtures и T-212 test hooks не должны попадать в production progression/bundles.

## 2. Dependency risk assessment

- Сохрани фактические результаты `npm audit` и `npm audit --omit=dev`, желательно JSON, в evidence.
- Ориентир baseline T-209: 5 dev-tree advisories, production tree 0. Перепроверь это на своём HEAD, не копируй цифру без запуска.
- Зафиксируй package/version, путь зависимости, применимость к production и рекомендацию. Отдельно оцени безопасные patch/minor upgrades Vite/Vitest с regression tests.
- Не используй `npm audit fix --force`. Не делай major upgrade без необходимости и доказательств.
- Если безопасного исправления нет, оставь версии и документируй риск; это лучше непроверенного обновления.

## 3. Full functional integration

Добавь/укрепи автоматические integration checks, которые используют реальную модель, validator, repository и production content:

- tutorial и все production puzzles проходят model autoplay до completion;
- покрыты `definition`, `synonym`, `antonym`, `compose`;
- save/restore середины попытки, completion, unlock и reward claim;
- reward/double tap/replay/refresh/callback idempotency;
- hint, review, single/double/question locks и 50/50 state/persistence;
- T-209 regression: quote wrapping, все 87 answers доступны, selected-answer visibility, 9-answer pagination, 10-letter cell paging;
- Home resume/continue, exact `Поздравляем!`, final no-next и all-completed replay;
- corrupt/missing/invalid content даёт recoverable behavior и не блокирует остальные валидные puzzles;
- daily/lives не включать: T-210/T-211 ещё не приняты.

Unit/integration tests должны работать без браузера там, где это возможно. Browser tests дополняют, а не заменяют model/repository checks.

## 4. Web/VK/OK/Yandex platform smoke

Для каждого platform mode проверь boot и переход к playable Home/Game при:

- SDK script/network unavailable;
- SDK init reject и timeout;
- storage unavailable/quota/SecurityError, где применимо;
- rewarded ad fail, skip/close и confirmed reward callback;
- network/adblock failure: UI остаётся управляемым, нет fake reward и бесконечного spinner;
- dynamic SDK loading, корректный one-time ready/init и отсутствие прямых SDK calls из scenes;
- visibility/background: audio/timers безопасно pause/resume, без duplicate music/listeners;
- отсутствие обязательных SEVEREX/third-party gameplay requests.

Live VK/OK/Yandex iframe/cabinets/HTTPS без реального окружения остаются `BLOCKED` с owner/reason, не `PASS`. Mock/direct adapter success нельзя называть live playback или live platform verification.

## 5. Offline, bundle and leak hardening

- Проверь J2/B2: Web остаётся рабочим offline после первой загрузки и допускает offline refresh. Не подменяй это простым отключением внешних SDK при доступном app document.
- Если app-shell offline reload отсутствует, реализуй минимальный безопасный same-origin cache/service worker только для статических assets с явной версией/update policy. Не кэшируй SDK/API/ad responses, не добавляй fake cloud save и не оставляй неконтролируемый stale content.
- Удали активные legacy references или доказуемо исключи unused legacy из production graph. Проверь отсутствие WordWheel, старых Map/Game/Victory/Bonus flows в runtime. Не удаляй reference evidence и unrelated files только ради «чистоты».
- Проверь каждый `dist-*`:
  - нет APK, MP4, RAR, `.so`, Unity/IL2CPP binaries и giant source atlas;
  - нет secrets, private URLs, store credentials, reference package name;
  - нет `/home/user` и других sandbox-only paths;
  - нет production answers в page text/accessibility/console/logs;
  - нет внешних SEVEREX/CDN/font/audio dependencies;
  - dev fixture IDs, fixture paths и `devPuzzle` отсутствуют.
- Измерь initial JS/CSS/assets и итоговый размер каждой сборки. Подтверди бюджеты T-209: initial images ≤15 MB, audio ≤5 MB; отметь все крупные chunks честно.

## 6. Stability and performance evidence

### 20 transitions

Выполни реальные 20 переходов puzzle/scene flow, включая Home → Game → Fact/Win → Home/Next. Зафиксируй:

- scene/display-list objects и listener counts после warmup и после 20 переходов;
- JS heap, если доступен в Chromium;
- frame time samples, p95/max и заметные long frames;
- отсутствие monotonic unbounded growth после warmup. Шум измерений не скрывай, но объясни.

### 5-minute session

Проведи реальную по времени 5-минутную browser session: Home, минимум 3 puzzles, hint, review, locks, restart/background, возврат в игру. Daily/shop не добавляй. Сохрани console/page/network logs. Unexpected page/console errors и uncaught exceptions должны быть `0`; ожидаемые mocked SDK/network failures вынеси в отдельные результаты.

## 7. Docs

Обнови по фактическому результату:

- README: clean install, verify commands, local browser/evidence запуск и ограничения;
- `.env.example`: только реально поддерживаемые переменные, без secrets;
- relevant docs, включая `docs/STATUS.md` в технической части; итоговые `accepted/BLOCKED` статусы приёмки выставляет контролёр;
- publish/smoke screenshots и инструкцию, если она изменилась.

## 8. Evidence and report

Создай:

- `docs/review/t212/T212-WORKER-REPORT.md`;
- `docs/review/t212/evidence/` с machine-readable JSON/logs, screenshots и, если поддерживается окружением, video;
- отдельный performance JSON для 20 transitions;
- platform failure matrix для Web/VK/OK/Yandex;
- dependency audit JSON/summary;
- bundle/isolation scan results.

В отчёте укажи:

1. `BASE_SHA`, implementation SHA; final report HEAD — в completion message.
2. Что именно изменено и почему; список новых scripts/hooks/files.
3. Точные команды и фактические результаты. Текущий baseline T-209: 140/140 tests, 13 production puzzles/87 answers, 10 dev fixtures; на новом HEAD цифры могут вырасти, но не за счёт удаления coverage.
4. Worker evidence matrix по A–G и J1–J12. J13–J15 — `BLOCKED` с owner/reason, если live окружение по-прежнему недоступно. Это evidence, не самостоятельная controller acceptance.
5. Offline behavior: что именно кэшируется, как проверялся reload без сети и как обновляется cache.
6. Platform mock/live boundary, audio lifecycle и ready/init counts.
7. Bundle sizes, initial image/audio budgets, 20-transition и 5-minute results.
8. Подтверждение unchanged content/model/progression/save/economy/reward semantics.
9. Known gaps без скрытия. Human-audible output и native partner ads не объявляй проверенными без реального устройства/live окружения.

## Запрещено

T-210 daily/statistics/shop/SKU, T-211 lives/quests/free timers, T-103 payments/leaderboards/invites, fake online/success, изменение production content/model/save/economy semantics, внешние CDN/assets, секреты в Git/dist, `audit fix --force`, непроверенный major upgrade, отключение тестов/ошибок, force-push/rebase, unrelated refactor и самостоятельная приёмка.

## Критерии передачи на controller review

T-212 считается готовым к review только если одновременно:

1. clean `npm ci` и все обязательные test/validator/build commands проходят;
2. full functional integration и T-205…T-209 regressions проходят;
3. Web/VK/OK/Yandex failure paths не блокируют local play и не выдают fake rewards;
4. Web offline-after-first-load проверен честно; network/adblock failure не ломает UI;
5. 20 transitions не показывают unbounded listeners/objects/frame-time growth;
6. 5-minute session не имеет unexpected page/console errors;
7. все четыре dist чисты от fixtures, secrets, legacy binaries и sandbox/private references;
8. bundle/assets измерены, docs/README/.env обновлены;
9. evidence воспроизводимо и позволяет контролёру независимо повторить результат; live-only пункты честно остаются `BLOCKED`.
