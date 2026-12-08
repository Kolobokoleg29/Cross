# BP-06 — Home hierarchy и selected-puzzle CTA

Дата: 08.12.2026. Baseline: `e332e9db3d414ecc5f8bfb16c07b375c21253aa0`. Branch: `arena/ff832f70-cross`.

## Scope

Реализован только BP-06 из `docs/polish/POLISH_BACKLOG.md`:

- primary CTA получил контекст `· Обучение` / `· Уровень N`; при нехватке места предусмотрен возврат к короткому action без обрезки;
- Home переведён на CSS-aware typography, list title/detail разнесены по строкам;
- selected/completed/locked различаются рамкой, marker/icon, насыщенностью и текстом состояния, не только цветом;
- полный production title остаётся в hero; list ellipsis допустим только как fallback при полном title в hero;
- daily/statistics/shop визуально вторичны, новые входы и настройки не добавлялись;
- Settings/Statistics/Shop сохраняют blocker и close; исправлено пересечение Settings `reducedMotion` с close;
- `openGame()` дополнительно блокируется при открытой модалке; unlock/resume/replay semantics не менялись.

## Before → after

| Проверка | Before | After |
|---|---:|---:|
| CTA | `Играть` / `Продолжить` / `Повторить` | `Играть · Обучение`, `Продолжить · Обучение`, `Повторить · Обучение`, `Играть · Уровень 8` |
| Small visible Home fonts, 360×640 | 16 | **0** |
| Small visible Home fonts, 390×844 | 19 | **0** |
| Small visible Home fonts, long-title state | 19 | **0** |
| Settings zone overlap | `setting:reducedMotion` / close, 8.31×3.83 CSS px | **0** |
| Home zone undersized/overlaps, все profiles | 0 / 0 | **0 / 0** |
| Text overlaps после добавления bounds-проверки | не измерялись | **0** во всех 10 audit states |
| Modal blockers | 1 на Statistics/Shop/Settings | **1**, tap по underlying primary не меняет сцену |
| Long title | `nature-antonym-01` | hero: `Противоположности природы`; CTA: `Играть · Уровень 8` |
| Page/selection persistence | page 1 сохранялась | page 1 и выбор `history-antonym-01` сохраняются после refresh |

Browser matrix: 360×640, 390×844 DPR1/DPR2, 430×932, 596×1280, 1440×1000. Все named zones ≥44 CSS px, без пересечений. CTA font ≥16 CSS px, Home informational text ≥12 CSS px; list title ≥14 CSS px.

## Verification

- `npm run verify`: **PASS**.
- Unit/integration: **173/173**, 19 test files.
- Production validation: **13 puzzles / 87 answers**; 10 dev fixtures, всего 23 valid puzzles.
- Web/VK/OK/Yandex production builds: **PASS**.
- Production scan: **PASS**, failures 0.
- Focused browser probe: **PASS**, errors 0. Проверены initial/continue/replay/long-title, page/selection persistence, modal blockers, Settings/Shop/Statistics close/touch targets, DPR2.

Команда browser probe:

```bash
LD_LIBRARY_PATH=/tmp/al2023/lib CHROMIUM_EXECUTABLE_PATH=/tmp/chromium \
POLISH_PHASE=after node scripts/polish-bp6-browser-evidence.mjs
```

## Evidence

- `docs/polish/evidence/bp06/before/` и `after/`: screenshots, zone/font JSON, `summary.json`.
- `docs/polish/evidence/bp06/comparison.json`: машинное before/after сравнение.
- `docs/polish/evidence/bp06/verify.log`: полный `npm run verify`.
- `docs/polish/evidence/before-after/bp06/`: ключевые before/after screenshots.
- `scripts/polish-bp6-browser-evidence.mjs`: воспроизводимый browser runner.

## Не изменено / remaining gaps

Frozen gameplay, content, progression, rewards, save schema, Fact navigation, audio/offline/platform contracts не менялись. T-211/T-213, payments, leaderboards и live-platform claims не входили в scope.

Synthetic stress fixtures для очень длинных Home title/clue/quote/Fact/modal остаются задачей **BP-07**. Asset provenance — **BP-04B**, analytics — **BP-05A/BP-05B**, финальный closed-Web go/no-go — **BP-08**. Worker evidence не заменяет независимый controller review.