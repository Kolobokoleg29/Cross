# R8. Bounded polish backlog

Дата: 09.12.2026. Reference baseline: `7282f33`. Статус: **BP-01/02/03/04A/05A/05B/06/07 IMPLEMENTED; BP-04B И BP-08 НЕ АВТОРИЗОВАНЫ**. Источник задач: `reference/gap-analysis.md`; критерии: `ACCEPTANCE.md`.

## 1. Рамка и оценка

- Только P0/P1 для закрытого Web-теста: core gameplay, Fact, Home/menu, brand, asset provenance и событийная аналитика. P2/OUT не назначаются.
- Frozen: правила, symbol map, validator, 13 IDs/order, progression, campaign rewards, replay reward 0, tutorial source/content, locks/50-50 guards, save schema v1, Fact next/final behavior, audio/offline/platform contracts.
- Оценка: **10 рабочих задач, примерно 12–15 рабочих дней с integration/evidence, плюс независимый review**. Диапазон не включает ожидание VK/OK cabinets, legal approval, real-device QA, модерацию и public 30-puzzle pack.
- В закрытый Web-тест входят все P0/P1 ниже; live-аналитика, реальные VK/OK SDK, live ads, payments и device-specific claims остаются внешними `BLOCKED/UNVERIFIED`.

### Порядок и параллельность

```text
Layout lane:   BP-01 → BP-02 → BP-07 ─┐
Brand/assets:  BP-03 → BP-04A → BP-04B┤
Analytics:     BP-05A → BP-05B ───────┼→ BP-08 → independent controller review
Menu lane:     BP-06 (после BP-01) ───┘
```

`BP-04B` начинается после стабилизации размеров BP-01/02/06/07. Разные lanes можно готовить параллельно, но интеграция и BP-08 последовательны. Каждая задача — отдельный небольшой commit/PR внутри текущего branch; нельзя смешивать feature scope между задачами.

### Общий формат каждой задачи

1. До изменения снять missing before-state в `docs/polish/evidence/before-after/`.
2. Добавить focused unit/browser regression; production assertions не ослабляются.
3. Запустить targeted tests и `npm run verify`; результат записать в `docs/polish/evidence/`.
4. Сравнить after с baseline, перечислить intentionally changed и remaining gaps.
5. Worker evidence не заменяет независимый controller run.

## 2. Сводная таблица

| ID | Severity | Результат | Impact | Effort | Regression risk | Depends |
|---|---|---|---|---|---|---|
| BP-01 | P0 | Читаемые Game/Fact, контраст и корректные mode labels | L | M | M | — |
| BP-02 | P0 | Все critical zones ≥44 CSS px, без overlap | L | M | M | BP-01 |
| BP-03 | P0 | Единое название «Кейворд» во всех user-facing surfaces | M | S | S | — |
| BP-04A | P1 | Удалены неиспользуемые reference image keys | M | S | S | — |
| BP-04B | P0 | Собственные/лицензированные assets + provenance | L | L | M | BP-03, BP-04A, BP-06/07 |
| BP-05A | P0 | Безопасный versioned analytics catalog + idempotency core | L | M | M | — |
| BP-05B | P0 | Crossword funnel instrumentation + adapter/mocks | L | M | M | BP-05A |
| BP-06 | P1 | Понятный Home CTA/context и читаемая иерархия меню | M | S–M | S | BP-01 |
| BP-07 | P1 | Длинный clue/quote/answer/Fact/modal без потери текста | M | M | M | BP-01, BP-02, BP-06 |
| BP-08 | P0 | Полный closed-Web evidence package и go/no-go | L | L | L | BP-01…07 |

---

## BP-01 — Читаемость core gameplay и Fact

**Gap:** G-01, G-08. **Acceptance:** G1, G2, G3, G8. **Зависимости:** нет.

**Before:** `current/game-tutorial-360x640.png`, `game-*-390x844.png`, `fact-*-390x844.png`; `current/layout-derived-metrics.json` v2. Дополнительно снять Fact/quote на 430×932 и max-row `culture-synonym-01` на 360×640.

**Scope:**

- Ввести CSS-aware typography/contrast helpers или эквивалентные tokens в `crosswordShellLayout.js`; обычный informational text ≥4.5:1.
- Quote: numeric code ≥10 CSS px, revealed letter ≥16; header/secondary ≥12. Допустимы pagination/перенос/увеличение quote panel без изменения `quoteCells`.
- Clue: label/body/affordance; compact body ≥14 CSS px, help/secondary ≥12. Сохранить `Вопрос:`/`Загадка:` **с двоеточием**; compose groups остаются читаемыми.
- Answers: number ≥10, entered letter ≥16; state colors остаются различимыми не только цветом.
- Help: labels ≥12; disabled/pressed/normal различимы.
- Fact: body ≥14, title/meta/scroll hint не теряют информацию; scroll остаётся внутри mask и не перекрывает CTA.
- Не менять тексты пазлов, порядок ответов, symbol map, reveal rules, reward или Fact navigation.

**Non-goals:** изменение clue/quote/answer текста, symbol map, reveal/input/economy/save semantics, новые help-механики. Только presentation/layout.

**Expected after:** на 360/390/430 весь обязательный текст читаем; 5 visual quote rows либо помещаются, либо получают рабочий pager; ни одна строка не пересекает panel/CTA. `buildClueViewModel` labels не модифицируются через `replace(':', '')`.

**Файлы-кандидаты:** `src/game/crosswordShellLayout.js`, `src/game/crosswordUiViewModels.js`, `src/components/crossword/QuoteView.js`, `AnswerRowsView.js`, `CluePanel.js`, `CyrillicKeyboard.js`, `src/scenes/CrosswordGameScene.js`, `CrosswordFactScene.js`, `crosswordShellHelpers.js`.

**Evidence/tests:** `tests/crossword-presentation-layout.test.js`, `crossword-ui-view-models.test.js`, `crossword-ui-components.test.js`, `crossword-shell.test.js`; before/after screenshots, computed CSS font metrics, WCAG contrast report, DOM/diagnostic scan на отсутствие expected answers.

**Impact/effort/risk:** L/M/M. Главный риск — увеличение текста создаст overflow; закрывается BP-07, поэтому BP-01 нельзя принимать только по unit tests.

---

## BP-02 — Hit areas answer cells и clue toggle

**Gap:** G-02. **Acceptance:** G1, G3, G6, G8. **Зависимости:** BP-01.

**Before:** named `game-zones-360x640.json`, `game-zones-390x844.json`; не хватает 430/596 game zones, long answer 10 letters и expanded clue. Снять их **до** изменения.

**Scope:**

- Answer cell interactive width и height ≥44 CSS px на всех пяти profiles. Адаптивный cell pager на широком телефоне/планшете допустим; semantics выбора cell не меняется.
- Устранить overlap zones: для source width 25 текущий pitch 28, zone 31 → overlap 3 logical px. Hit areas не должны перекрывать друг друга или answer-row zone.
- Clue toggle получает target-sized zone; visual panel и hit area согласованы, не перекрывают quote/answers/help.
- Сохранить и не уменьшить keyboard, help, pager, Home и Fact targets. Fact CTA уже проходит через `drawButton` и не требует ложного исправления.

**Non-goals:** изменение model selection, locked/revealed guards, pagination data semantics, keyboard layout или save/resume. Только interactive geometry/pager presentation.

**Expected after:** diagnostics `answer-cell:q*:n`, `answer-cell-prev/next`, `clue-expand` имеют width/height ≥44 CSS px, intersection area = 0; tap по каждой клетке вызывает ровно одно `selectCell`, locked/revealed guards сохранены.

**Файлы-кандидаты:** `AnswerRowsView.js`, `CluePanel.js`, `crosswordShellLayout.js`, `crosswordSceneNavigation`, browser evidence scripts/tests.

**Evidence/tests:** zone matrix 360/390/430/596/1440, DPR2 на 390; real pointer taps по первой/последней/длинной answer cell; no double input, modal suppression, save/resume regression.

**Impact/effort/risk:** L/M/M. Дополнительный pager допустим, но он не должен менять selectedAnswerId/letterIndex model semantics.

---

## BP-03 — Название «Кейворд: кроссворды и цитаты»

**Gap:** G-03. **Acceptance:** G2, G6, G8. **Зависимости:** нет; новый logo передаётся BP-04B.

**Before:** `home-360x640.png`, `home-390x844.png`; current title/share/offline strings. Зафиксировать screenshot Boot/Preload, если он нужен для after comparison.

**Scope:**

- Полное название в `index.html` title, package description, share title/text, catalog metadata, README.
- Короткое «Кейворд» в Boot/Preload/Home. Не использовать старое `WORD CROSS`, `Word Cross`, «Экспедиция Ребусов», «Ребусы: Угадай слово» в пользовательских surfaces.
- Internal dev-log prefixes можно привести к нейтральному `[Keyword]`; исторические review logs и технический package/cache identifier не переписываются.
- Service worker cache поднять минимум до `word-cross-web-shell-v2` с прежним prefix, чтобы activation удалил v1; offline fallback text — русский с «Кейворд».
- Web и Yandex share strings обновить без изменения share behavior/API.

**Non-goals:** новый logo design (BP-04B), catalog publication, platform cabinet setup.

**Файлы-кандидаты:** `index.html`, `package.json`, `README.md`, `CrosswordBootScene.js`, `CrosswordPreloadScene.js`, `CrosswordHomeScene.js`, `WebAdapter.js`, `YandexManager.js`, `public/sw.js`, `registerWebOffline.js`, при необходимости dev-log prefixes.

**Evidence/tests:** source/user-flow grep без исторических docs; title/share unit tests; offline v1→v2 activation and reload test; Web/VK/OK/Yandex builds.

**Impact/effort/risk:** M/S/S. Cache bump/offline regression обязателен.

---

## BP-04A — Удалить неиспользуемые reference image entries

**Gap:** часть G-04. **Acceptance:** G5, G6; подготовительная задача, сама по себе legal gate не закрывает. **Зависимости:** нет.

**Before:** `reference/image-construction.md`, `reference/runtime-asset-inventory.csv` (34 image keys, 16 candidates without direct use, 134 838 bytes).

**Scope:**

- Удалить неиспользуемые image keys/files/preload entries, прежде всего `cell_select_frame`, `cell_frame_tutorial`, `cell_shadow`, `phrase_bottom_shadow`, `hint_icon`, `checkmark_2`, `cross_icon`, `Border_r48_w3_0`, `home_icon`, `play_icon`, `home`, `question_white`, `delete_icon`, `keyboard_icon`, `backspace_icon`, `hide_keyboard_icon`.
- Перед удалением подтвердить dynamic/indirect use. `question`, `question_orange`, `checkmark`, `StatisticButtonIcon` не включены в удаление без отдельного решения, поскольку source-use/fallback semantics различаются.
- Обновить `CROSSWORD_ASSETS`, `OPTIONAL_ASSETS`, `public/assets/crossword/manifest.json`, Vite allowlist через единый source, offline warmup expectations.

**Файлы-кандидаты:** `src/data/crossword-assets.js`, `src/scenes/CrosswordPreloadScene.js`, `public/assets/crossword/manifest.json`, `vite.config.js`, unused files under `public/assets/crossword/`, offline evidence scripts/tests.

**Non-goals:** замена используемых assets и audio (BP-04B), изменение visual layout.

**Evidence/tests:** manifest key count/byte delta, source-use review, preload success, all scenes/states, offline warm cache, `npm run verify`.

**Impact/effort/risk:** M/S/S. Не удалять файл только по имени; dynamic key map и косвенные вызовы проверяются отдельно.

---

## BP-04B — Собственные assets/audio и provenance

**Gap:** G-04. **Acceptance:** G1, G3, G5, G6, G8. **Зависимости:** BP-03, BP-04A, стабильные размеры BP-01/02/06/07.

**Before:** `runtime-asset-inventory.csv`; baseline screenshots for all states; current image/audio bytes.

**Scope:**

- Все оставшиеся используемые reference PNG заменить собственными vector/graphics/PNG/SVG/WebP. Предпочитать существующие graphics/text fallbacks, если они сохраняют state readability; не копировать extracted pixels, atlas, shapes с трассировкой «под копию».
- Создать собственный простой logo/monogram для нового бренда; coin/help/lock/check/question/keyboard/button/home icons — единый собственный стиль, alpha/pivot/9-slice документированы.
- `question`, `question_orange`, `checkmark`, `StatisticButtonIcon` должны иметь читаемый собственный asset или явный vector/text fallback; baseline «не preload-ится» не считается визуальным требованием.
- Audio: предоставить license/source documents для 6 файлов либо заменить их; не изменять звуковую семантику/настройки. Оптимизация BGM/WAV допустима после listening check.
- Создать `docs/polish/evidence/asset-provenance.json`: key, file, author/source, license, original/created date, dimensions/duration, bytes, SHA-256, replacement notes.
- Убрать `reference-only-unverified` и `reference/...` из runtime manifest; усилить `scan-production` против reference source/status/hash. Reference evidence остаётся вне runtime.

**Файлы-кандидаты:** `src/data/crossword-assets.js`, `src/scenes/CrosswordPreloadScene.js`, crossword components/scenes with icon fallbacks, `public/assets/crossword/`, `public/assets/audio/`, `public/assets/fonts/`, `vite.config.js`, `scripts/scan-production.mjs`, own source files and provenance evidence.

**Non-goals:** pixel-perfect Crostic, Spine animations, full atlas import, paid stock с неизвестной лицензией, legal approval от имени владельца.

**Expected after:** runtime/dist image allowlist не содержит extracted reference assets; missing optional asset даёт controlled fallback без black screen; offline bundle содержит только own/licensed files; visual states не регрессируют.

**Evidence/tests:** provenance manifest validation, per-file hashes/sizes, reference hash comparison, visual state matrix, missing-asset fault test, offline builds/scan, audio settings/visibility regression.

**Impact/effort/risk:** L/L/M. Если собственная лицензия не подтверждена, задача не закрывается: `BLOCKED`, а не переименование `licenseStatus`.

---

## BP-05A — Analytics catalog и безопасный tracker core

**Gap:** часть G-05. **Acceptance:** G6, G7, G8. **Зависимости:** нет; BP-05B использует этот контракт.

**Before:** текущий `AnalyticsManager.js`, `CrosswordGameScene.js` help events; существующие platform failure tests. Нового runtime evidence не требуется, но зафиксировать baseline events в local/Web/VK/OK mocks.

**Scope:**

- Создать versioned catalog в `src/analytics/crossword-event-catalog.js` (или эквивалент) и человекочитаемый `docs/polish/evidence/analytics-events.md`.
- Единый non-blocking `trackEvent(name, params)`/`PlatformManager.trackEvent` boundary; scenes не импортируют VK/OK/FAPI SDK.
- Sanitizer: allowlist params, ограничение типов/длины, запрет answers/quotes/clues/save/PII/URL query/tokens. `event_id` для idempotency может быть random in-memory; persistent user/profile identifier не создаётся.
- Boot/gameplay/offline не ждут analytics; failures не дают unhandled rejection и не блокируют completion/reward.
- Не добавлять стороннюю SDK.

**Файлы-кандидаты:** `src/analytics/` (new), `src/managers/AnalyticsManager.js`, `src/platform/PlatformManager.js`, `src/platform/adapters/BasePlatformAdapter.js`, analytics unit tests, `docs/polish/evidence/analytics-events.md`.

**Non-goals:** live VK/OK transport (BP-05B), новый event transport на каждый scene, persistent user ID, сторонняя analytics/SDK, изменение gameplay/economy.

**Proposed catalog (implementation may rename only before tests are fixed):**

| Event | Trigger / once semantics | Safe params |
|---|---|---|
| `session_start` | Один раз после готовности Home/platform init в текущей page session | `platform`, `entry`, `app_version` |
| `session_end` | Один раз на pagehide/visibility terminal path; no network wait | `duration_sec`, `levels_completed`, `reason` |
| `puzzle_start` | Один раз на фактический initialized puzzle attempt; restore не создаёт второй start | `puzzle_id`, `topic_id`, `mode`, `daily`, `resumed` |
| `puzzle_complete` | После успешного `completePuzzle/completeDaily`, ровно один раз на attempt/operation | `puzzle_id`, `mode`, `daily`, `duration_sec`, `mistakes`, `hints_used`, `reviews_used`, `reward` |
| `puzzle_abandon` | Back/Home/leave до completion, максимум один на attempt; после complete не отправляется | `puzzle_id`, `mode`, `daily`, `progress_bucket`, `duration_sec` |
| `hint_use` | Успешный hint; повтор click защищён operation/once guard | `puzzle_id`, `mode`, `remaining_bucket` |
| `review_use` | Успешный review | `puzzle_id`, `mode`, `wrong_count_bucket` |
| `fifty_fifty_use` | Успешный 50/50 | `puzzle_id`, `mode` |
| `game_error` | Controlled error/fallback once per error fingerprint/attempt | `code`, `area`, `recoverable`, `platform` |
| `game_recovered` | После реального recovery (restore fallback, asset fallback, retry success) | `code`, `area`, `action` |

Stable puzzle IDs безопасны; `title`, answer, clue, quote, fixed letters, raw error text, save snapshot запрещены. `progress_bucket`/`remaining_bucket` — coarse enums, не произвольный save state.

**Evidence/tests:** catalog schema test, sanitizer rejects PII/answer fixtures, idempotency unit tests, offline/analytics failure tests. `analytics-events.json` с local/Web payload.

**Impact/effort/risk:** L/M/M. Event transport failure не должен менять game state.

---

## BP-05B — Crossword instrumentation и VK/OK platform boundary

**Gap:** G-05. **Acceptance:** G6, G7, G8. **Зависимости:** BP-05A.

**Scope:**

- Инструментировать Crossword Boot/Home/Game/Fact lifecycle: session, start/complete/abandon, hint/review/50-50, controlled errors/recovery.
- `puzzle_complete` только после успешной transaction; double tap/replay/retry не дублирует событие. `restoreAttemptIfAvailable` помечает `resumed`, но не создаёт второй start.
- Заменить существующие `cross_hint_use` и подобные на catalog names; обратная совместимость не требуется, если tests/evidence обновлены. Старые legacy scene calls не трогать, если они не входят в active flow.
- Добавить `trackEvent` в `BasePlatformAdapter` и `PlatformManager`; Web/local использует inspectable in-memory buffer/CustomEvent без network. VK/OK adapters получают безопасный mockable transport boundary.
- Точное имя официального VK/OK analytics API **не выдумывать**. До подтверждения документацией/кабинетом production live transport остаётся disabled/`BLOCKED`; VK/OK mocks доказывают mapping и payload. Если официальный метод подтверждён, включается только за adapter с timeout/catch.

**Файлы-кандидаты:** `AnalyticsManager.js`, новый analytics module, `PlatformManager.js`, `BasePlatformAdapter.js`, `WebAdapter.js`, `VkAdapter.js`, `OkAdapter.js`, `CrosswordGameScene.js`, `CrosswordHomeScene.js`, `CrosswordFactScene.js`, `crosswordRuntime.js`, platform tests.

**Non-goals:** live cabinet setup, exact unverified VK/OK API calls, legacy scene rewrite, fake success, изменение completion/reward transactions.

**Evidence/tests:** `analytics-events.json` содержит Web/local и VK/OK mock events, duplicate/retry tests, network abort, offline boot, no PII/answers/quotes; live VK/OK status explicitly `BLOCKED`.

**Impact/effort/risk:** L/M/M. Нельзя превращать mock transport в fake live success.

---

## BP-06 — Home hierarchy и selected-puzzle CTA

**Gap:** G-06 plus Home readability from G-01. **Acceptance:** G1, G2, G3, G6. **Зависимости:** BP-01; CTA geometry сверяется с BP-02.

**Before:** `comparison-home.jpg`, Home screenshots 360/390/430/desktop; named Home zones already in `capture-report.json`.

**Scope:**

- Primary CTA: `Играть`/`Продолжить`/`Повторить` + контекст `Уровень N` (для tutorial — `Обучение`), если это помещается без обрезки. Полный title остаётся доступен в hero/selected state.
- Уточнить visual hierarchy: одна primary action; daily/statistics/shop вторичны. Не добавлять новые входы.
- Home secondary/list/metadata fonts ≥12/14 CSS px по смыслу; selected/completed/locked различаются формой/icon/text, не только цветом.
- Длинные titles не должны накладываться на status/CTA; list ellipsis допустим только при полном title в hero или accessible detail.
- Settings/statistics/shop modals сохраняют blocker, close и touch targets; no additional settings.

**Non-goals:** daily quests/stamps, Expert Pass, quiz/classes, leaderboard, payments, изменение unlock/progression.

**Файлы-кандидаты:** `CrosswordHomeScene.js`, `crosswordShellLayout.js`, `crosswordShellHelpers.js`, `ProgressionModel.js` только для read-only view model, tests.

**Evidence/tests:** Home before/after at all profiles, CTA label assertions, long-title fixture, modal input blocking, page/selection persistence, touch zones.

**Impact/effort/risk:** M/S–M/S. CTA не должен запускать locked puzzle или сбрасывать resume.

---

## BP-07 — Long-content и overflow hardening

**Gap:** G-07 plus overflow introduced by BP-01/02/06. **Acceptance:** G1, G3, G4, G6, G8. **Зависимости:** BP-01, BP-02, BP-06.

**Before:** `fact-long-content-culture-synonym-01-390x844.png`; `culture-synonym-01` (5 visual quote rows, clue 70), `science-definition-01` (answer 10), 390/430/596 screenshots. Снять expanded clue и longest modal before-state.

**Scope:**

- Synthetic test-only stress fixtures: clue 120+ chars, 5+ visual quote rows, answer 10+, long Fact and modal text, long Home title. Production pack/content не меняется.
- Expanded clue получает достаточную область/scroll/pager; compact maxLines 3 и noncompact 5 не считаются достаточными без измерения. Полный текст доступен, toggle ≥44 CSS px.
- Quote pagination/перенос сохраняет word boundaries and semantic `line`; ответ/цитата не обрезаются.
- Answer pagination поддерживает длинные слова и cell pager; selected cell остаётся видимым/выбираемым.
- Fact body продолжает scroll внутри mask, CTA fixed и target-sized. Modal body не обрезается пятью строками: auto-fit в разумных пределах либо scroll с close/primary вне scroll area.
- Проверить реальные 13 пазлов: `culture-synonym-01`, `history-synonym-01` (clue 70), `science-definition-01` (10 letters), all compose modes.

**Non-goals:** новые puzzles, production CSV importer, content rewrite, изменение validator semantics.

**Файлы-кандидаты:** `QuoteView.js`, `AnswerRowsView.js`, `CluePanel.js`, `crosswordUiViewModels.js`, `CrosswordGameScene.showModal`, `CrosswordFactScene.js`, `ModeTutorialCard.js`, `CrosswordHomeScene.js`, tests/fixtures.

**Evidence/tests:** stress screenshot matrix, full-text accessibility/diagnostic checks без expected answers до completion, wheel/touch scroll, keyboard input while scrolling, modal blocker, all 13 validator/autoplay.

**Impact/effort/risk:** M/M/M. Stress fixtures остаются test/dev-only и не попадают в production scan/bundle.

---

## BP-08 — Closed Web verification and go/no-go

**Gap:** все P0/P1; финальный gate. **Acceptance:** G0–G8. **Зависимости:** BP-01…BP-07 integrated.

**Scope:**

- Запустить независимый `npm run verify`: unit tests, validate levels, Web/VK/OK/Yandex builds, production scan. Никакого skipped-as-pass.
- Model autoplay all 13, все четыре modes, completion/Fact/next/final/replay reward 0, save/resume/refresh/locks/hints/review/50-50/economy regression.
- Browser matrix: 360×640, 390×844 DPR1/DPR2, 430×932, 596×1280, 1440×1000 mouse/physical keyboard; portrait и landscape no-white-screen smoke.
- 5-minute scenario and 20 scene transitions: listeners/objects/memory/frame time/load/bundle/assets recorded. 3 puzzles minimum plus tutorial, help, settings, restart, background/foreground.
- Offline Web reload, VK/OK mock failures, analytics network abort. Live cabinets/ads/analytics/real-device Safari/Android/iOS = `BLOCKED/UNVERIFIED`.
- Before/after package, intentionally changed list, remaining gaps, asset provenance, analytics events, autoplay, browser/performance JSON. Незакрытые P0 = no-go; P1 require explicit owner acceptance.

**Файлы-кандидаты:** verification/browser/autoplay/performance harnesses, `scripts/verify.mjs`, `scripts/scan-production.mjs`, tests and `docs/polish/evidence/`. Gameplay code changes only through a reopened defect task, not hidden inside evidence task.

**Non-goals:** новые features/assets, live cabinet/device/legal checks, public 30-puzzle pack, pixel-perfect, исправление дефекта без отдельного scope/retest.

**Evidence paths:**

```text
docs/polish/evidence/
  verification.json
  browser-matrix.json
  autoplay.json
  analytics-events.json
  performance.json
  asset-provenance.json
  before-after/
  intentionally-changed.md
  remaining-gaps.md
```

**Impact/effort/risk:** L/L/L. Controller independently reruns key commands and runtime probes on worker commit; worker report alone is insufficient.

## 3. Deferred — не назначать в этот этап

| ID/тема | Статус | Почему |
|---|---|---|
| T-211 lives, daily tasks/stamps, one-hand mode, timed free hint | OUT | Отдельная retention-задача, gameplay expansion |
| T-213 Expert Pass, quiz/classes/online competitions | OUT | Новые механики/live-service |
| Payments, restore, leaderboards, fake online success | OUT/BLOCKED | Нет доступа/server validation |
| Live VK/OK analytics/ads cabinets, moderation | BLOCKED | Нужны cabinets/official confirmation; local/mocks не заменяют live |
| Public 30-puzzle pack, production CSV importer | OUT | 13 остаются для closed test; реального CSV нет |
| Pixel-perfect clone, C# reverse engineering, Crostic backend | OUT | Не требуется; материалы не позволяют достоверно восстановить |
| Новые языки, новые ad placements, broad content rewrite | OUT | Не входит в первый core/menu pass |
| Real-device Android/iOS/Safari performance/legal approval | UNVERIFIED | Отдельный внешний gate |

## 4. Go/no-go для закрытого Web-теста

**GO только если:** BP-01…BP-08 PASS, нет открытых P0, provenance не содержит reference-only runtime assets, all 13 autoplay/builds/offline/analytics failure tests pass, before/after evidence доступно, P1 либо закрыты, либо письменно приняты владельцем.

**NO-GO если:** любой frozen contract изменился, ответ/событие/награда дублируются, offline/platform build сломан, runtime asset остаётся reference-only, analytics требует network, stress content скрывает текст, либо фактический live success заявлен по mock.


## 5. Первый implementation batch — BP-01/02/03/04A

Авторизация владельца: «давай ты сделай». Реализация выполнена напрямую на `arena/ff832f70-cross`, без отдельного worker и без расширения frozen gameplay.

- Runtime baseline: `ef8525962bf694d5d22199cb0ea4627e4c44e20b`.
- Итог: `npm run verify` **PASS** (18 test files / 165 tests, 13 production + 10 dev = 23 valid puzzles, все builds и production scan).
- BP-01 contrast: 33 pairs, minimum **4.67:1**, failures 0.
- BP-02 zone matrix: before **98 undersized / 80 overlap pairs**, after **0 / 0**; 54 editable-cell taps дали ровно один `selectCell`, pager tap не изменил selection.
- BP-03 offline v1→v2 activation/reload: **PASS**.
- BP-04A: runtime manifest **34 → 18 keys**, image bytes **134 838 → 102 590**; удалены ровно 16 approved unused keys/files.
- Полный отчёт: `evidence/bp01-bp04a-implementation-report.md`; screenshots/JSON: `evidence/before-after/`.
- BP-04B, BP-05A/B, BP-06, BP-07, BP-08 и deferred items не входят в этот batch и требуют отдельного решения.

## 6. BP-06 implementation batch — Home hierarchy и selected-puzzle CTA

Авторизация владельца: «давай делать то, что нам нужно» после завершения BP-01/02/03/04A. В scope входил только BP-06; BP-04B, BP-05A/B, BP-07, BP-08 и deferred items не расширялись.

- Runtime baseline: `e332e9db3d414ecc5f8bfb16c07b375c21253aa0`.
- CTA: `Играть`/`Продолжить`/`Повторить` + `Обучение` или `Уровень N`; короткий fallback без обрезки, resume/replay/unlock semantics сохранены.
- Home typography CSS-aware; list title/detail разнесены; selected/completed/locked различаются рамкой, marker/icon и текстом.
- Settings/Statistics/Shop сохраняют blocker/close/touch targets; пересечение `setting:reducedMotion` с close устранено.
- Browser matrix 360/390 DPR1/DPR2/430/596/1440: small fonts **0**, zone undersized/overlap **0/0**, text overlaps **0**, modal blockers **PASS**.
- `npm run verify`: **PASS** (19 test files / 173 tests, 13 production + 10 dev = 23 valid puzzles, все builds и production scan).
- Полный отчёт: `evidence/bp06/implementation-report.md`; before/after: `evidence/before-after/bp06/`.
- Следующие независимые кандидаты: **BP-05A** либо зависимые **BP-07 → BP-04B**; финальный **BP-08** только после интеграции всех P0/P1.

## 7. BP-05A implementation batch — analytics catalog и безопасный tracker core

Авторизация владельца: «Продолжай» после закрытия BP-06. В scope входил только BP-05A; funnel instrumentation, live transport, BP-04B/05B/07/08 и deferred items не расширялись.

- Runtime baseline: `b932963` на `arena/ff832f70-cross`.
- Добавлены versioned catalog (10 событий) и human-readable schema: `src/analytics/crossword-event-catalog.js`, `docs/polish/evidence/analytics-events.md`.
- Добавлены token-only sanitizer/allowlist, запрет ответов/вопросов/цитат/save/PII/URL/tokens, случайный in-memory `event_id`, bounded buffer/idempotency map и explicit operation/once guards.
- Единая non-blocking граница: `PlatformManager.trackEvent` → adapter → `AnalyticsManager.trackEvent`; sync throw/async rejection транспорта изолированы, network await отсутствует.
- Legacy `sendEvent/logEvent` сохранён для старого кода, получил sanitization и guard отсутствующего `window`; новые catalog events через legacy path не добавляются.
- Live VK/OK остаётся `BLOCKED`; Yandex catalog transport отложен до BP-05B. Web/local — inspectable in-memory buffer, без network и persistent identifiers.
- Before baseline (Web/VK/OK/Yandex mocks): `evidence/bp05a/before/legacy-events.json`; after payload/negative/failure: `evidence/analytics-events.json`.
- `npm run verify`: **PASS** — 20 test files / 199 tests, 13 production + 10 dev = 23 valid puzzles, Web/VK/OK/Yandex builds и production scan PASS. Лог: `evidence/bp05a/verify.log`.
- Focused analytics: 26 tests PASS; evidence script PASS; browser Web smoke PASS без page/console errors (`evidence/bp05a/browser-smoke.json`).
- BP-05B funnel instrumentation и live/mock VK/OK/Yandex transport остаются следующими отдельными задачами; mock success не заявляется как live analytics.

## 8. BP-05B implementation batch — Crossword funnel instrumentation

Авторизация владельца: «Давай заниматься потихоньку этим» после закрытия BP-05A. В scope входил только BP-05B; live VK/OK transport, BP-04B/07/08 и deferred items не расширялись.

- Runtime baseline: `9b3d80a` на `arena/ff832f70-cross`.
- Инструментированы Boot/Preload/Home/Game lifecycle: `session_start/session_end`, `puzzle_start/complete/abandon`, `hint_use/review_use/fifty_fifty_use`, `game_error/game_recovered`. Fact использует уже подтверждённый completion; отдельное недокументированное событие не добавлено.
- `puzzle_start` отправляется после restore и содержит `resumed`; restore того же active attempt не создаёт второй start. `puzzle_complete` — только после успешной `completePuzzle/completeDaily`; double tap/replay/retry защищены attempt/operation keys и scene terminal guards. `puzzle_abandon` не отправляется после completion.
- Help events используют catalog names и coarse buckets; активные `cross_hint_use`/`cross_review_use`/`cross_fifty_fifty_use` удалены.
- Controlled recovery: platform init failure → offline continue; missing/timeout assets → vector/preload fallback; invalid save → restore/discard; runtime content failure → fallback Home. Raw error messages/save/answers/clues/quotes не передаются.
- Web/local: memory buffer + `keyword:analytics` CustomEvent. VK/OK: injectable mock transport за adapter boundary, `live: false`, `status: BLOCKED`; официальный API не выдумывается.
- Evidence: `evidence/analytics-events.json` содержит 11 Web/local, 11 VK mock и 11 OK mock событий, duplicate/retry, network abort, offline boot и negative sanitizer checks; все 10 catalog names exercised; человекочитаемый контракт обновлён в `evidence/analytics-events.md`.
- Focused analytics/scene/platform tests: **74/74 PASS**. `npm run verify`: **PASS** — 23 test files / 219 tests, 13 production + 10 dev = 23 valid puzzles, Web/VK/OK/Yandex builds и production scan PASS. Лог: `evidence/bp05b/verify.log`.
- Web browser smoke Home → Game → hint → Fact → session_end: **PASS**, 13/13 checks, один start/complete/session_end, no abandon after complete, no browser errors/external requests (`evidence/bp05b/browser-smoke.json`).
- Полный отчёт: `evidence/bp05b/implementation-report.md`. Следующий независимый кандидат: **BP-07**; финальный **BP-08** только после интеграции всех P0/P1. Worker evidence не заменяет независимый controller review.

## 9. BP-07 implementation batch — Long-content/overflow hardening

Авторизация владельца: «Давай заниматься потихоньку этим» после закрытия BP-05B. В scope входил только BP-07; BP-04B/08, payments, T-211/T-213 и deferred items не расширялись.

- Runtime baseline: `abdcd9a` на `arena/ff832f70-cross`.
- Добавлены test-only long-content fixtures: clue 344 символа, 6 semantic quote rows, answer 12 letters, long Fact/modal/Home title. Production JSON и validator semantics не менялись.
- Expanded clue получил measured preview, masked scroll viewport, touch drag/wheel/scrollbar; полный текст доступен, `clue-expand` ≥44 CSS px. Quote wrapping сохраняет word boundaries/semantic `line`; pager не теряет и не дублирует cells.
- Answer cell pager удерживает restored/keyboard-selected cell на видимой странице. Fact body скроллится внутри mask при фиксированной CTA; modal/mode-tutorial body скроллится вместо пяти строк, actions остаются снаружи. Long Home title измеряется и расширяет hero без пересечения utilities/list/primary.
- Browser matrix 360×640/390×844 DPR1+DPR2/430×932/596×1280/1440×1000: **PASS**, включая реальные pointer/wheel/touch/keyboard, modal blocker и 13/13 production puzzles (87 answers, 4 modes), no answer leak/errors.
- `npm run verify`: **PASS** — 24 test files / 227 tests, 13 production + 10 dev = 23 valid puzzles, Web/VK/OK/Yandex builds и production scan PASS. Лог: `evidence/bp07/verify.log`.
- Before/after: `evidence/bp07/before/`, `browser-matrix.json`, stress screenshots. Полный отчёт: `evidence/bp07/implementation-report.md`.
- BP-04B asset provenance и финальный BP-08 остаются отдельными задачами; live VK/OK analytics остаётся `BLOCKED`, real-device claims — `UNVERIFIED`. Worker evidence не заменяет независимый controller review.
