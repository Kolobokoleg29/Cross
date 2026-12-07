# Активное задание T-208 — Home, progression, Fact/Win and coin loop

**Статус:** ✅ accepted/integrated (R-025). T-208 завершён; T-209 будет отдельным заданием и этой acceptance не начинается. после accepted/integrated T-201…T-207. Worker реализует только подключение контента к Home/progression, Fact/Win и честный coin loop. T-209 visual/audio pass, T-210 shop/daily/stats, T-211 lives/quests и T-212 release hardening не начинать.

## ✅ R-025: accepted

Controller verified all three R-024 corrections over `ebd326aed9b1e710f2b064ffa0767d4862d105d4`: Home now resumes the current saved attempt with `Продолжить`, Fact has the exact `Поздравляем!` heading, and replay routes to the immediate next puzzle by `order` without level skips. Clean checkout: 125/125 tests, validator 13/87, all four builds, fixture isolation and diff-check passed. Targeted browser probes passed with zero page/console errors. Decision/evidence: `docs/review/t208/controller-r025.json`.

---

## Обязательная коррекция R-024

R-024: **changes_requested**, merge не выполнялся. Base/report history, 122 tests, validator, builds и fixture isolation проверены. Исправить тот же T-208 scope тремя обычными commits поверх report HEAD `ebd326aed9b1e710f2b064ffa0767d4862d105d4`, без force-push/rebase:

1. **Home stale selection / Continue:** после tutorial → Fact/next → order 1 → Back Home выбирается старый `tutorial_ru` и показывается `Повторить`, хотя `current=nature-definition-01` и есть сохранённый attempt. Возвращаемая/текущая попытка должна иметь приоритет над устаревшим selection Home instance; добавить regression.
2. **Fact heading:** сейчас `ПАЗЛ РЕШЁН!`, обязательного заголовка `Поздравляем!` нет. Добавить точный заголовок и scene/browser assertion.
3. **Replay next skip:** `getNextPuzzle()` возвращает следующий unlocked+incomplete, поэтому после completion tutorial+order 1 replay tutorial ведёт на order 2 и перескакивает order 1. Нужен следующий по `order`, независимо от completion; no-next только у последнего. Отдельный next-incomplete selector — только под другим именем. Добавить replay-after-later-completion/all-completed replay tests.

Decision/evidence: `docs/review/t208/controller-r024.json`. После correction повторить targeted browser и полный `npm ci`/tests/validator/build:all/diff-check/fixture scans. T-209+ остаётся запрещён.

---

## Обязательный старт

1. Обычным fast-forward обновить `arena/b13eadef-cross` до control HEAD, содержащего это назначение. Force-push/rebase запрещены.
2. Зафиксировать base SHA от фактического `HEAD` и работать новыми обычными commits. Один implementation/report chain; в completion message указать base, implementation SHA и final report HEAD.
3. Не менять `QuotePuzzleModel`, `QuoteContentValidator`, production content/tutorial и семантику принятых T-205 completion/save/economy operations. Разрешены additive helpers/repository methods только для T-208; старые saves/schemaVersion 1 и публичные T-205 methods должны продолжать работать.
4. Не подключать production-пазлы через dev query/fallback. `devPuzzle` остаётся DEV-only, dev fixtures не попадают в production bundle.

## Цель

Собрать полный P0 путь: **Home → tutorial/level 1 → решение → атомарная награда → Fact/Win → следующий открытый пазл**, с сохранением unlock/completion/currency после refresh и replay без награды.

### 1. Progression model/catalog

- Добавить чистый `src/game/ProgressionModel.js` (или эквивалент без Phaser/DOM/storage) поверх `getOrderedPuzzles()`.
- Канон порядка — стабильный `order` production content: `tutorial_ru` order 0, затем orders 1–12. Тема — `topicId`/`topicTitle`, не новое выдуманное правило.
- `tutorial_ru` открыт всегда. Пазл order N открывается, когда завершены все предыдущие production-пазлы (непрерывный префикс). Нельзя полагаться только на клиентский список/`unlocked` при deep-link: проверка доступа обязательна при входе в Game.
- Pure API должен давать ordered topics/puzzles, lock/completed state, solved/total, current/first available, next after completion. Completion markers из repository — источник истины; допустимо синхронизировать `unlocked`, но нельзя доверять ему в обход completion.
- Неверный/несуществующий/заблокированный `puzzleId` не открывает puzzle: безопасный возврат на Home/текущий разрешённый экран. DEV fixtures — только по существующему DEV-only пути.

### 2. Production runtime loading

- Расширить `loadRuntimePuzzle({ puzzleId })`, чтобы production-режим мог загружать любой валидный non-dev puzzle из встроенного `crossword-content.json`, а не только tutorial. Внешние loaders/network URLs запрещены.
- Сохранить normalization modes и runtime validation. Неизвестный ID безопасно обрабатывается; locked access проверяется до создания attempt/model.
- Game scene должна получать выбранный puzzle через scene data/init либо эквивалентный явный route. Прямой `scene.start('CrosswordGameScene', { puzzleId: lockedId })` не может обойти lock.
- Убрать/обновить устаревшие T-204/T-208 guard tests, запрещающие Fact transition, не ослабляя проверки реального поведения.

### 3. Home

- Top bar: coins, hints, reviews, settings; все значения из repository. Никаких fake shop/daily/stats/leaderboard buttons.
- Текущая тема/пазл, рабочие `Играть`/`Продолжить` (attempt определяет continue), для completed — `Повторить` с нулевой наградой.
- Прогресс `Решено N из 13` по реальному completed из production content; tutorial входит в 13.
- Компактный список тем/пазлов с locked/completed/current states. Locked cards не запускают игру; completed доступны для replay; current CTA не является заглушкой.
- Выбор пазла из списка должен реально менять title/topic/current CTA и открываемый puzzle.
- Save metadata: production attempts/currentPuzzleByTopic должны отражать настоящий `topicId`, не записывать всё в tutorial. Старые saves читать без потери; dev остаётся `dev`.
- UI функциональный, без T-209 visual/audio polish. Все text/CTA должны помещаться на 360×640, 390×844, 596×1280 и desktop portrait.

### 4. Completion, reward and Fact/Win

- При `levelComplete` completion и первый reward фиксируются ровно один раз **одной accepted repository transaction**. Не делать отдельные `completePuzzle` + `EconomyService.reward`, дающие двойную награду.
- Reward берётся из puzzle definition: tutorial 0, новые puzzles по 10. Replay даёт 0. Баланс, `completed`, stats, attempt cleanup и processed operation согласованы.
- После completion не оставлять восстанавливаемый незавершённый attempt. Refresh на Fact/Win/Home не показывает claim повторно и не начисляет монеты повторно.
- Переход в `CrosswordFactScene` выполняется один раз. Double tap completion/next/replay не должен начислить дважды или перескочить два пазла.
- Fact/Win показывает `Поздравляем!`, тему/пазл, фактическую награду, `fact.title`/`fact.text`, `completionText` при наличии, и `Вопросы и ответы` с реальными clues/answers пройденного пазла.
- CTA:
  - обычный следующий пазл по `order`: `Далее`;
  - если следующий пазл относится к другой теме: `Следующая тема`;
  - если следующего пазла нет: `К списку пазлов`;
  - replay с Fact/Win/Home всегда чистая попытка без reward farming.
- Несуществующая next theme не должна создавать dead button. Back/Home безопасен и идемпотентен.
- При желании логировать `cross_puzzle_complete` через `AnalyticsManager` с puzzleId, durationSec, mistakes, hintsUsed, reviewsUsed, reward; без прямых SDK и без блокировки completion при ошибке analytics.

### 5. Settings

- Settings modal на Home: `sound`, `music`, `reducedMotion`, close; значения сохраняются в cross save через additive repository API, не legacy `game_settings` и не прямым localStorage.
- Toggles реальные: reduced motion применяется к T-208 transitions; sound/music применяются к доступному audio state/adapter. Новые SFX/music assets и полный SoundManager pass — T-209; не имитировать звук/музыку и не добавлять неработающие вкладки.
- Повторный вход/refresh сохраняет значения. Modal блокирует underlying input.

## Обязательные тесты/evidence

- Pure progression tests: initial lock state, every prefix unlock, topic grouping, next/no-next, all 13 reachable in order, replay 0.
- Repository/runtime tests: old save compatibility, actual topic metadata, production puzzle loading/unknown/locked ids, DEV isolation.
- Scene tests: continue/replay routing, single completion/reward, refresh/restore, next CTA, double click guards.
- Browser E2E: new context Home → tutorial → solve → Fact/Win → next unlocked; refresh after win preserves completion/unlock/coins and no second reward; replay 0; locked direct access blocked; settings persist; end-of-content CTA truthful.
- Responsive: 390×844, 360×640, 596×1280, desktop; screenshots + WebM. Console/page errors, failed and external requests = 0.
- Полные проверки: `npm ci`, `npm test`, `npm run validate:levels`, `npm run build:all`, `git diff --check`, production fixture-isolation scans.
- Report: `docs/review/t208/T208-WORKER-REPORT.md`; evidence in `docs/review/t208/evidence/` с base/implementation/final HEAD, точными командами, known gaps, asset/license notes.

## Запрещено

T-209 visual/audio pass, T-210 shop/SKU/IAP/daily/statistics, T-211 lives/quests/free timers, T-212 CI/dependency upgrade; новые механики/карта тем, изменение контента ради UI, fake rewards, прямые SDK/localStorage из сцен, force-push.
