# Внедрение собственных SVG-ассетов

Дата: 2026-12-09. Реализован утверждённый вариант 1: оригинальные SVG-иконки и небольшие иллюстрации созданы в проекте, экспортированы в прозрачные PNG и подключены к runtime.

## Результат

- Заменены все **18** прежних reference-only runtime PNG.
- Добавлены собственные ключи `play`, `shop`, `daily_card`, `trophy`; всего в runtime allowlist **22** изображения.
- Использованы только SVG-источники из `art-src/`; генеративный растр не применялся, reference pixels не обводились.
- `public/assets/crossword/manifest.json`: `schemaVersion: 2`, `licenseStatus: project-created`, SHA-256 SVG и PNG, размеры и флаг прозрачности.
- Все PNG: RGBA, `alpha=0` во всех четырёх углах. Полный отчёт: `owned-art-prototype/runtime-integration-report.json`.
- Точных бинарных совпадений с **1 331** reference raster image: **0**.
- Home/Game/Fact проверены в Chromium; runtime errors, failed requests, HTTP errors и external requests: **0**.

## Карта runtime assets

| Runtime key | SVG source | PNG |
|---|---|---|
| `cell_background` | `art-src/runtime/cell-background.svg` | 132×144 |
| `cell_frame` | `art-src/runtime/cell-frame.svg` | 132×144 |
| `phrase_bg` | `art-src/runtime/phrase-bg.svg` | 384×288 |
| `keyboard_button_T` | `art-src/runtime/keyboard-key.svg` | 96×96 |
| `keyboard_button_M` | `art-src/runtime/keyboard-key.svg` | 96×96 |
| `Hint` | `art-src/icons/hint.svg` | 128×128 |
| `checkmark` | `art-src/icons/check.svg` | 128×128 |
| `question` | `art-src/runtime/question.svg` | 96×120 |
| `question_orange` | `art-src/runtime/question-orange.svg` | 96×120 |
| `Lock` | `art-src/icons/lock.svg` | 128×128 |
| `FiftyFifty` | `art-src/icons/fifty-fifty.svg` | 128×128 |
| `Coin` | `art-src/icons/coin.svg` | 128×128 |
| `Button_Small` | `art-src/runtime/button-primary.svg` | 192×168 |
| `Button_Small_Secondary` | `art-src/runtime/button-secondary.svg` | 192×168 |
| `BackButtonIcon` | `art-src/icons/back.svg` | 128×128 |
| `StatisticButtonIcon` | `art-src/icons/review.svg` | 128×128 |
| `settings_button_icon` | `art-src/icons/settings.svg` | 128×128 |
| `logo` | `art-src/runtime/logo.svg` | 128×128 |
| `play` | `art-src/icons/play.svg` | 128×128 |
| `shop` | `art-src/icons/shop.svg` | 128×128 |
| `daily_card` | `art-src/illustrations/daily-card.svg` | 320×240 |
| `trophy` | `art-src/illustrations/trophy.svg` | 320×240 |

## Runtime-интеграция

- `src/data/crossword-assets.js` и preload allowlist синхронизированы с manifest.
- Home: логотип, монета, настройки, daily/shop/statistics icons, lock/check markers, CTA play.
- Game: back, help/review/50-50, question locks, cells, phrase panel и keyboard keycaps.
- Fact: trophy, coin при ненулевой награде и CTA play.
- Для `phrase_bg`, `Button_Small*`, cells и keycaps используется 9-slice; скругления не растягиваются.
- Для многоцветных иконок убраны прежние runtime tint-вызовы, которые искажали собственные цвета SVG.

## Браузерная проверка

Результат: **PASS**. Каталог: `docs/polish/evidence/visual-audit/owned-art-runtime/`.

- `home-390x844.png` — Home with owned runtime icons/illustrations.
- `settings-390x844.png` — Settings modal on owned 9-slice buttons.
- `game-390x844.png` — Game cells, keyboard, help icons and back icon.
- `fact-390x844.png` — Fact with trophy illustration and owned CTA.
- `home-360x640.png` — Home with owned runtime icons/illustrations.
- `home-desktop-1440x1000.png` — Home with owned runtime icons/illustrations.
- `game-locks-390x844.png` — Question-lock markers from owned SVG.
- `home-production-web-390x844.png`, `game-production-web-390x844.png` — production `dist-web` smoke через Vite preview.

Проверены viewport 390×844, 360×640 и desktop 1440×1000. Отдельный сценарий открывает поздний пазл с `doubleQuestion` и подтверждает использование `question_orange`. Production `dist-web` smoke: **PASS**, ошибки/failed/external requests: **0** (`production-smoke.json`).

## Команды проверки

- `npm run art:export` — PASS; 22 prototype PNG + 22 runtime PNG, reference binary matches: 0.
- `npm test` — **232/232 tests, 25 files PASS**.
- `npm run verify` — PASS: tests, content validation, все 4 production builds и production scan.
- Production scan: images **84 206 bytes** при бюджете 15 MiB; failures: **0**.
