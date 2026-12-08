# T-210 — Daily levels, statistics, shop, rewarded economy

**Статус:** assignment, implementation ещё не начат.  
**Control base:** `a039ad363dc74c7fc62a849381fbf095b1a018f2` (R-029, core T-212 accepted, M-CROSS-1 closed).  
**Worker branch:** `arena/b13eadef-cross`. **Control branch:** `arena/ff832f70-cross`.  
**Зависимости:** T-208/T-209 accepted, core T-212 accepted. T-211 не начинать до отдельного назначения после принятия T-210.

## Обязательный старт

1. Работай в текущей worker-ветке. Обычным fast-forward обнови её до `origin/arena/ff832f70-cross`, содержащего это задание. Worker HEAD `317eb2783646124f24f93d353173581c1d5b0622` является предком control base, поэтому ожидается обычный fast-forward. Не используй reset/rebase/force-push, не переключайся на `main` и не создавай unrelated branches.
2. Зафиксируй `BASE_SHA=$(git rev-parse HEAD)`. Если fast-forward невозможен — остановись и сообщи. PR #2 не мерджи в `main`; worker в control самостоятельно не мерджи.
3. Сначала запусти baseline `npm ci` и `npm run verify`, зафиксируй результаты. Затем сделай обычные implementation commits и отдельный финальный report/evidence commit. В completion message укажи `BASE_SHA`, implementation SHA и final report HEAD.
4. Не ослабляй и не удаляй существующие тесты. Если требование T-210 конфликтует с frozen P0 semantics — остановись и задай вопрос контролёру, а не меняй P0 молча.

## Цель

Добавить локальные retention/economy возможности поверх принятого P0:

- daily level из существующего production content по локальной календарной дате, offline;
- честную статистику на основе реальных событий;
- магазин hints/reviews/50-50 за coins с конфигурируемыми ценами, проверкой средств и идемпотентными транзакциями;
- rewarded hint/review и, если реализуется без изменения frozen reward semantics, optional x2 fresh win строго после confirmed callback.

Это не T-211: lives, regen, one-hand mode, free-hint timer, quests и rewarded life restore не добавлять. Daily reward calendar, payments, SKU, leaderboards, subscriptions и online competition не добавлять.

## Жёстко заморожено

- production content и stable IDs, `QuotePuzzleModel`, validator rules;
- campaign progression/unlock routes, completion/reward semantics и существующие saves;
- save schema version `1`: допускаются только обратно совместимые additive поля/defaults в существующем документе; старые saves должны загружаться без reset. Любая смена версии/ключевой миграции требует отдельного разрешения;
- tutorial/replay reward `0`, exact `Поздравляем!`, next-by-order, final no-next, all-completed replay;
- T-209 visual/audio/responsive/touch behavior и T-212 offline/platform hardening;
- честные ad boundaries: request/start/close/error/skip без confirmed reward не дают предмет или монеты; live playback этим заданием не доказывается;
- прямые SDK/localStorage из сцен в обход `PlatformManager`, `HelpService`, `EconomyService` и `StorageAdapter`.

## 1. Daily level

- Детерминированно выбирай daily puzzle из отсортированного production content по локальной дате устройства. Не добавляй authored content и не меняй существующие IDs.
- Используй явный date key локальной даты, а не UTC-дату. Инжектируй clock/date в модель для тестов. Один и тот же локальный день после refresh/offline должен давать тот же daily puzzle и state; смена локального дня должна давать новый state.
- Daily доступ не должен молча открывать campaign progression или менять unlock routes. Replay/completion semantics должны быть явно документированы; существующие campaign rewards/идемпотентность нельзя обходить.
- Храни claimed/completed state в existing crossword save document с bounded структурой. Повторный claim/completion callback одного дня не должен давать двойную награду.
- Не создавай daily reward calendar. Если отдельная награда за daily не определена текущей спецификацией, не выдумывай её: используй только явно задокументированные existing completion/daily semantics.
- UI entry должен быть реальным, без fake buttons, соответствовать принятому P0 стилю и иметь безопасные touch targets. Нет новых внешних assets/fonts/CDN.

## 2. Statistics from real events

- Покрой solved answers/words, mistakes, hints, reviews, levels и total/average time. Определения метрик должны быть явными: что считается solved answer и solved word, как округляется average time, когда начинается/заканчивается timer.
- Обновляй статистику из реальных model/repository events, а не из оценок UI. Не считай автотестовые/restore/replay события повторно, если это нарушает уже принятые semantics.
- Сохраняй counters в existing save document с additive defaults; reload, corrupt/quota/SecurityError fallback и cross-tab behavior не должны ломать профиль.
- UI статистики должен читать те же данные и не содержать hardcoded чисел. Не добавляй leaderboards или fake online comparison.

## 3. Shop and inventory economy

- Вынеси цены hints/reviews/50-50 в один config module. Не оставляй magic numbers по сценам. Выбранные цены и product rationale зафиксируй в отчёте.
- Используй `EconomyService`/`CrosswordProgressRepository.transact()` или расширь их транзакционно. Операция покупки должна атомарно проверять funds, списывать coins и добавлять inventory.
- Недостаток средств не меняет ни coins, ни inventory. Повтор operation ID, double tap, refresh/retry и два быстрых клика не должны создавать двойную покупку или отрицательный баланс.
- Покупки сохраняются после reload. Ошибки storage/quota/SecurityError обрабатываются честно через существующий save status/fallback.
- Не добавляй IAP/SKU/payments и не имитируй успешную покупку за реальные деньги.

## 4. Rewarded hint/review and optional x2

- Используй существующие platform adapters/`HelpService.acquireRewarded()` или эквивалентный подтверждённый callback boundary. Сцены не вызывают SDK напрямую.
- Grant hint/review выполняется один раз только после confirmed rewarded callback. Close, error, unavailable, timeout, skip, повторный/late callback не дают награду.
- Повторный tap во время pending request блокируется; после завершения новый запрос возможен без сломанного состояния.
- Optional x2 fresh win: только если он не меняет frozen campaign reward semantics и реализован как отдельная явно обозначенная операция. Награда начисляется максимум один раз для eligible fresh completion после confirmed callback. Replay/already-completed/late/duplicate callback не удваивает награду. Если это нельзя доказать — не добавляй UI/кнопку и отметь x2 как not implemented.
- Live VK/OK/Yandex ad playback остаётся `BLOCKED` без live environment; mocks нельзя называть live verification.

## 5. Tests and evidence

Добавь deterministic unit/integration tests с injected clock и реальными production model/repository:

- daily same local date, refresh/offline, local midnight/date rollover, разные time zones/offset там, где поддерживается окружением;
- daily claimed/completed idempotency и невозможность обойти campaign unlock/reward semantics;
- stats соответствуют последовательности реальных событий: correct/wrong answers, hints/reviews, completion, replay, restore;
- shop price config, insufficient funds, exact balance, persistence, operation idempotency, double tap;
- rewarded requested/confirmed/close/error/unavailable/timeout/duplicate/late callback; grant exactly once only on confirmed;
- regression всех существующих P0 tests, включая 13 puzzles/87 answers, tutorial/replay reward 0, locks/50-50, final no-next, T-209 UI/wheel/touch;
- `npm ci`, `npm run verify`, all four builds and production isolation scans;
- focused T-212 offline and platform regressions, T-209 browser regression, `git diff --check`;
- targeted browser evidence для daily, statistics и shop на 360×640 и 390×844, с реальными pointer taps, reload persistence и console/page/network errors = 0. Live-only пункты остаются BLOCKED.

Создай:

- `docs/review/t210/T210-WORKER-REPORT.md`;
- `docs/review/t210/evidence/` с machine-readable JSON/logs и screenshots;
- отдельный summary по daily date/idempotency, stats event reconciliation, shop transaction matrix и rewarded callback boundaries.

В отчёте укажи `BASE_SHA`, implementation SHA, выбранные product decisions/цены, схему additive save fields, exact commands/results, known gaps и подтверждение unchanged frozen P0 semantics. Final report HEAD — в completion message.

## Docs

Обнови README и технические docs по фактическому поведению: daily date policy, statistics definitions, shop prices/transactions, rewarded boundaries, test commands. В `docs/STATUS.md` не выставляй самостоятельный `accepted`: это делает контролёр после независимой проверки.

## Запрещено

T-211 lives/regen/quests/free timer/one-hand, T-103 payments/SKU/leaderboards/invites, daily calendar/fake online, изменение production content/model/progression/frozen reward semantics, прямые SDK calls из сцен, fake ads/rewards, external CDN/assets, secrets, `npm audit fix --force`, major upgrades без отдельного review, отключение тестов, force-push/rebase и самостоятельная приёмка.

## Критерии передачи на controller review

1. `npm ci`, `npm run verify`, validator/build/isolation checks и `git diff --check` PASS.
2. Daily deterministic/offline, local-date rollover and claimed/completed idempotency доказаны.
3. Statistics сходятся с реальными событиями и сохраняются после reload.
4. Shop config/funds/persistence/idempotency доказаны; insufficient funds и double tap безопасны.
5. Rewarded grant только после confirmed callback, ровно один раз; fail/close/late/duplicate ничего не дают.
6. Frozen P0 content/model/progression/save/reward/T-209/T-212 behavior сохранён; T-211 не реализован.
7. Targeted browser daily/statistics/shop evidence и все обязательные regressions PASS; live-only ограничения указаны честно.
