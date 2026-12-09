# BP-07 — Long-content и overflow hardening

Дата: 09.12.2026. Baseline: `abdcd9a38f508ba43085aa3c7be321c3f9692347` (`arena/ff832f70-cross`). Final implementation commit: коммит, содержащий этот отчёт.

## Scope

Реализован только BP-07 из `docs/polish/POLISH_BACKLOG.md`:

- test-only synthetic fixtures: clue 344 символа, 6 semantic quote rows, answer 12 letters, long Fact/modal/Home title;
- expanded clue: measured preview, полный текст в masked scroll viewport, touch drag/wheel, scrollbar, `clue-expand` ≥44 CSS px;
- quote: перенос по word boundaries с сохранением semantic `line`, pager и named cells без потери/дублирования;
- answer: 10+ cells, adaptive cell pager, restored/keyboard-selected cell остаётся на видимой странице;
- Fact: body scroll внутри mask, scroll hint, фиксированная CTA; длинный synthetic body достигает финального маркера;
- modal/mode tutorial: общий measured layout, auto-fit title, body scroll вместо пяти строк, close/primary вне scroll area;
- long Home title: measured hero expansion, utilities/list/primary остаются без пересечений;
- добавлены full-text/name diagnostics только для presentation regression; production answers до completion не раскрываются.

## Before → after

Before-state снят на baseline `abdcd9a` в `docs/polish/evidence/bp07/before/`. Дополнительно используется существующий baseline `docs/polish/reference/current/fact-long-content-culture-synonym-01-390x844.png`.

| Проверка | Before | After |
|---|---|---|
| Expanded clue, 360×640 | 344 chars, body height 87 px, compact 3 lines; хвост недоступен | 344 chars доступны, `maxOffset=269`; wheel/touch drag до конца, toggle 336.39×70.82 CSS px |
| Expanded clue, 390×844 | body height 81 px; хвост недоступен | `maxOffset=192`; wheel/touch drag до конца, toggle 364.43×93.34 CSS px |
| Long modal, 360×640 | title height 198, body `maxLines=5` при 29 wrapped lines; 24 строки недоступны | title 328, body viewport 68, `maxOffset=1334`; финальный маркер достижим, close 320×75 logical / вне body |
| Long modal, 390×844 | title 198, body 5/29 lines | title 304, body viewport 104, `maxOffset=1222`; wheel/drag/bottom/close/input blocker PASS |
| Long quote | 6 semantic lines | 18/18 non-fixed cells ровно один раз; 3 страницы на 360×640, 2 на остальных profiles |
| Long answer, 12 cells | selected cell мог остаться на скрытой странице | selected index 11 виден и выбирается; cell pager 44.11×44.11 CSS px на 390×844 |
| Long Home title | title/status могли сблизиться или пересечься | 5 lines на 360×640, hero extra 144, 3 list rows; status gap 14.5 logical, overlaps 0 |
| Fact | длинный production body мог обрезаться на коротком viewport | `culture-synonym-01`: maxOffset 661.5/272.5/143.5/0/59 на 360/390/430/596/desktop; CTA fixed |

After matrix: **360×640, 390×844 DPR1/DPR2, 430×932, 596×1280, 1440×1000 — PASS**. DPR2 выполняет все geometry/input assertions; визуальные артефакты сохранены для DPR1 и Home DPR2 (software-GL screenshot timeout на повторных DPR2 captures).

## Production regression

- 13/13 puzzles, 87 answers, все 4 modes: model autoplay → completion → Fact PASS.
- Проверены `culture-synonym-01`, `history-synonym-01`, `science-definition-01`, все compose modes.
- Для `science-definition-01` последняя cell 10-letter answer реально нажата через pager; hit area 44.1×44.1 CSS px, selected index 9.
- До completion expected answers отсутствуют в rendered text/diagnostics. Page/console/failed/external request errors: **0**.
- Production pack, IDs/order, clues, answers, symbol map, rewards, progression, validator/game rules и save schema не менялись.

## Verification

- `npm run verify`: **PASS**.
- Unit/integration: **227/227 tests, 24 files**, включая 6 новых BP-07 stress tests и 62 focused layout/UI/Home tests.
- Production validation: **13 puzzles / 87 answers / 228 symbols**; 10 dev fixtures, всего 23 valid puzzles.
- Web/VK/OK/Yandex production builds: **PASS**.
- Production scan: **PASS**, failures 0. Synthetic fixtures/markers не попали в `dist-*`.
- Browser evidence runner: **PASS**, 20 checks (6 stress profiles + science pager + 13 production puzzle flows).
- Focused browser interactions: real pointer taps, wheel, touch drag, physical Cyrillic/Latin mapping, modal keyboard/pointer suppression, close cleanup.

Лог полного verify: `docs/polish/evidence/bp07/verify.log`.

Воспроизведение browser evidence (нужен Vite dev server, поскольку diagnostics доступны в DEV):

```bash
LD_LIBRARY_PATH=/tmp/al2023/lib BP07_BASE_URL=http://127.0.0.1:3018 \
  node scripts/polish-bp07-browser-evidence.mjs
```

## Evidence

- `before/`: baseline expanded clue/modal screenshots + `before-metrics.json`.
- `browser-matrix.json`: profiles, per-surface metrics, 13 production results, checks/errors.
- `home-long-title-*.png`, `quote-long-*.png`, `answer-long-*.png`, `modal-long-*.png`, `fact-long-*.png`.
- `production-all-13-final-fact-390x844.png`.
- `verify.log`: tests, validator, all builds, production scan.
- `scripts/polish-bp07-browser-evidence.mjs`: воспроизводимый browser runner.

## Не изменено / remaining gaps

Frozen gameplay/content/progression/rewards/save/audio/offline/platform contracts не менялись. BP-04B asset provenance, BP-08 closed-Web go/no-go, payments, T-211/T-213 и deferred platform work не входят в scope. Live VK/OK analytics остаётся `BLOCKED`; реальные устройства/FPS/device-specific behavior не заявляются. Worker evidence не заменяет независимый controller review.