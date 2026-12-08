# R7. Gap analysis: Crostic reference ↔ текущий «Кейворд»

Дата: 08.12.2026. Baseline: `7282f33` (`Accept T-210`). Evidence: `comparison-home.jpg`, `comparison-game.jpg`, `comparison-statistics.jpg`, `comparison-fact.jpg`; current screenshots `current/`; derived metrics `current/layout-derived-metrics.json`.

Сравнение ведётся по одинаковому игровому смыслу, не по pixel-perfect. В baseline уже приняты 161 tests, 13-puzzle validator/autoplay, offline и builds. Поэтому «механика сломана» без новых доказательств не заявляется.

## 1. Severity

- **P0:** блокирует обязательный gate закрытого Web-теста или legal/asset release gate.
- **P1:** заметная проблема core gameplay/меню с обходным путём; перед приёмкой исправить либо явно принять владельцу.
- **P2:** полезное, но не обязательное улучшение.
- **OUT:** отдельный этап/доступ/механика.

## 2. Что уже совпадает и сохраняется

| Совпадение | Evidence | Решение |
|---|---|---|
| Quote/codes → clue/answers → ЙЦУКЕН keyboard | reference game anatomy; наши `QuoteView`, `AnswerRowsView`, `CluePanel`, `CyrillicKeyboard` | Не менять механику/символьную связь |
| Верхняя панель Home/Settings, центральная игровая колонка, modal layers | reference GameTopPanel/Safe Area; наши scenes | Сохранить local-first architecture |
| Светлая сине-белая карточная стилистика | R4 palette; `SHELL_COLORS` | Уточнить типографику/контраст, не копировать atlas |
| Fact/Q&A/scroll/next/final/replay | video t=190/195; accepted T-208/T-209 | Сохранить behavior и reward 0 on replay |
| Locks/question/check states | reference layer trees; наши accepted model/UI states | Сохранить guards; усилить только presentation |
| Safe area, responsive height, touch-target helper | reference Safe Area; наши layout/DPR tests | Распространить helper на пропущенные controls |
| Fact CTA ≥44 CSS px | `drawButton` применяет `logicalTouchTarget`; `current/layout-derived-metrics.json` v2 | Сохранить helper; не включать ложный CTA-gap |
| Только Crossword scenes зарегистрированы | `src/main.js` | Legacy WordWheel/Map/Rebus не удалять ради косметики; удерживать вне flow/scan |
| Local assets/fonts/audio и offline app shell | accepted T-212 | Любая замена проходит offline regression |

## 3. Реальные gaps

### G-01 / P0 — Мелкий основной текст, numeric codes и вторичные подписи на mobile

**Before (derived from source, all 13 quote layouts):** при максимальных 5 visual quote rows numeric symbol занимает **6.49 CSS px at 360×640**, **7.03 at 390×844**, **7.75 at 430×932**. Compact clue: **8.85 / 9.59 CSS px**; clue expand label: **6.49 / 7.03**; help labels: **8.26 / 8.95**. Answer numeric symbols ещё меньше: **4.72 / 5.11 / 5.64 CSS px**; entered answer letters: **12.39 / 13.43 / 14.80**. Fact body: **11.80 / 12.78**, Fact scroll hint: **5.90 / 6.39**. Home selected title/secondary/list detail также опускаются до **11.80 / 8.26 / 8.26 at 360**. Мелкий answer symbol `#72849A` имеет contrast около 3.83:1 на белом, обычный `subtle #75869A` — 3.73:1.

**Impact:** числа — ядро decoding mechanic; clue/help/Fact/Home metadata нужны для понимания действия и состояния. На малом телефоне это не просто стилистика, а читаемость core loop.

**After:** выполнить BP-01: quote code ≥10 CSS px, clue/body/Fact body ≥14, revealed quote/answer letters ≥16, help/secondary ≥12, ordinary text contrast ≥4.5:1; all 13 quote layouts без наложений. Увеличивать panel/pagination при необходимости, не менять text/content/symbol map. Мелкий decorative footer может остаться только если не несёт обязательной информации.

**Acceptance:** G1, G2, G3, G8. **Impact L / effort M / regression M.**

### G-02 / P0 — Часть critical hit areas меньше 44 CSS px / перекрывается

**Before (derived):** Compact clue toggle zone at 360 = **37.77 CSS px** high. В non-compact 430×932 answer cell zone width = **21.8–23.3 CSS px**; at 596×1280 = **30.3–32.2 CSS px**, хотя height/keyboard targets корректны. Для source cell width 25 и zone width 31 при center pitch 28 зоны соседних cells перекрываются на **3 logical px** (2.11 CSS px at 430). На desktop аналогичные zones = **28.6–30.4 CSS px**.

**Важная проверка:** Fact CTA запрашивает 56 logical, но `drawButton` увеличивает реальную zone до `logicalTouchTarget`: **44.26 / 44.11 / 44.41 / 54.71 CSS px** на 360/390/430/596. Поэтому CTA **не является gap**; исходный `layout-derived-metrics` v1 ошибочно считал requested height как фактическую zone и был исправлен.

**Impact:** обязательный 430×932 target и tablet regression получают маленькие/перекрывающиеся hit areas именно на клетках ответа; 360 clue toggle труден для точного касания.

**After:** BP-02: все critical zones ≥44 CSS px, no overlaps, named-zone diagnostics/browser checks на 360/390/430/596; content/pagination может меняться, semantics — нет. Не «чинить» уже проходящий Fact CTA.

**Acceptance:** G1, G3, G6, G8. **Impact L / effort M / regression M.**

### G-03 / P0 — Старый бренд в user-facing flow

**Before:** `<title>Word Cross</title>`; Boot/Preload/Home показывают `WORD CROSS`; Web share использует «Экспедиция Ребусов»; package description описывает «Ребусы: Угадай слово». Полное название владельца отсутствует. Legacy scenes при этом уже не зарегистрированы — это не gap навигации.

**After:** BP-03: короткое **«Кейворд»** в Boot/Preload/Home; полное **«Кейворд: кроссворды и цитаты»** в title/catalog metadata и share; service-worker fallback обновлён, cache version безопасно поднята. Исторические docs могут хранить старые названия, user flow — нет.

**Acceptance:** G2, G6, G8. **Impact M / effort S / regression S.**

### G-04 / P0 — Runtime images и audio не имеют publishable provenance

**Before:** 34/34 crossword image entries имеют `reference/apk/selected-assets` source и `reference-only-unverified`; 6 audio files не имеют документированного происхождения. DejaVu license присутствует. Некоторые manifest keys фактически не preload-ятся, но это не снимает legal gate.

**After:** BP-04: используемое подмножество заменено собственными/лицензированными assets или собственными vector/text drawings; неиспользуемые ключи удалены; audio provenance подтверждён или заменён. Manifest/dist не содержат reference source/status; есть `asset-provenance.json` с source/license/size/hash.

**Acceptance:** G1, G3, G5, G6, G8. **Impact L / effort L / regression M.**

### G-05 / P0 — Crossword analytics не покрывает воронку и не является VK/OK platform analytics

**Before:** в Crossword Game вызываются только `cross_hint_use`, `cross_review_use`, `cross_fifty_fifty_use`. Нет `puzzle_start/complete/abandon`, session start/end и error/recovery. `logLevelStart/Complete/Session*` относятся к legacy сценам, не зарегистрированным в `src/main.js`. `AnalyticsManager` при VK/OK лишь пишет devLog; `PlatformManager`/adapters не имеют analytics transport.

**After:** BP-05: versioned safe event catalog, crossword instrumentation with idempotency, `PlatformManager.trackEvent` boundary, local/Web inspection и VK/OK mocks. Payload не содержит ответов/цитат/clue/PII. Live VK/OK delivery остаётся `BLOCKED` без кабинетов/документированного доступа; boot/gameplay не ждут network.

**Acceptance:** G6, G7, G8. **Impact L / effort L / regression M.**

### G-06 / P1 — Home CTA/context можно сделать яснее по reference hierarchy

**Before:** Home уже имеет selected-puzzle hero, utilities, list, resume и primary CTA; функций достаточно. Однако главный CTA содержит только `Играть/Продолжить/Повторить`, а название/номер выбранного уровня находятся в другой карточке. Reference Start Button объединяет действие и `Level 1`, делая primary context непосредственным.

**After:** BP-06: primary CTA содержит действие + номер/краткий контекст выбранного пазла; полный title доступен без обрезки в hero; selected/completed/locked states различимы; daily/stats/shop/settings сохраняют accepted behavior и имеют рабочие close/blocker.

**Acceptance:** G2, G3, G6. **Impact M / effort S-M / regression S.**

### G-07 / P1 — Long-content robustness за пределами текущего max pack

**Before:** текущий pack укладывается в 2–5 quote rows, max clue 70 chars, max answer 10; Fact имеет scroll. Но generic clue expansion/modal max-lines/row shrinking рассчитаны не на все будущие размеры. Compact expanded clue при 360 потенциально выходит за panel bounds; `showModal` ограничивает body пятью строками.

**After:** BP-07 на synthetic stress fixtures: 120+ char clue, 5+ quote rows/10+ letter answer, длинный fact и modal text доступны полностью; expand/scroll не пересекаются с соседними panels/CTA. Текущие 13 пазлов и тексты не меняются.

**Acceptance:** G1, G3, G6, G8. **Impact M / effort M / regression M.**

### G-08 / P1 — Mode label теряет двоеточие

**Before:** `buildClueViewModel` возвращает `label: "Вопрос:" / "Загадка:"`, но `CluePanel` рендерит `view.label.replace(':', '')`. Фактически на всех режимах видно `Вопрос` или `Загадка` без знака, тогда как acceptance формулирует подписи `Вопрос:`/`Загадка:`.

**After:** BP-01 сохраняет label как есть, не удаляя punctuation; definition/synonym/antonym показывают `Вопрос:`, compose — `Загадка:`. Compose groups и fallback semantics не меняются.

**Acceptance:** G1, G2, G6. **Impact S / effort S / regression S.**

## 4. P2 / OUT

| Класс | Позиции | Причина |
|---|---|---|
| P2 | Более богатые фоны/декоративные анимации, дополнительные темы, более точные nonessential shadows/9-slice | Не блокирует закрытый Web test |
| P2 | Дополнительная статистика/косметика secondary screens | После core/menu P0/P1 |
| OUT | T-211 lives, daily tasks/stamps, one-hand mode, timed free hint | Отдельная retention-задача |
| OUT | T-213 Expert Pass, quiz/classes/online competitions | Новые механики/live services |
| OUT | Payments, restore, leaderboards, fake online success | Нет live access/server validation |
| OUT | Расширение 13 → 30 пазлов, production CSV importer | Публичный этап/нет исходного CSV |
| OUT | Pixel-perfect cloning, reverse engineering C#, Crostic backend | Не требуется и не обеспечено материалами |
| OUT | Новые banner/interstitial placements, live rewarded/live analytics | Разрешение на ads не равно задаче; live gates отсутствуют |
| OUT | Новые языки, смена tutorial/content/rewards/save schema | Frozen scope |

## 5. Before/after package

Для каждой implementation task создаются парные artifacts в `docs/polish/evidence/before-after/`. Уже доступны baseline Home/Game/Statistics/Fact. Для новых состояний (430 game, 596 answer cells, expanded clue, modal stress) baseline снимается **до** изменения соответствующего файла. `layout-derived-metrics.json` не заменяет screenshot: он доказывает размеры из кода, а screenshot подтверждает фактический рендер.