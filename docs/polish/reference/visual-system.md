# R4. Визуальная система и измерения

Дата: 08.12.2026. Полные сериализованные размеры: `measurements.csv`; стили: `game-styles.json`, `menu-styles.json`, `levels-styles.json`. Ниже `U` = Unity design px, `V` = video source px 1220×2712, `CSS` = наши CSS px. Значения `U → CSS` напрямую не переводятся.

## 1. Наблюдаемая палитра reference

Цвета ниже получены из serialized Image/TMP colors, а не из устного «примерно голубой».

| Роль | Reference value | Evidence |
|---|---|---|
| Основной тёмный текст | `#24395F` (`0.141/0.224/0.373`) | `game-styles.json` |
| Вторичный сине-серый текст | `#4B6584`, `#506481` | `game-styles.json`, `menu-styles.json` |
| Приглушённый blue/gray | `#82A2C8` (`0.51/0.635/0.784`) | icons/circles/text |
| Акцентный orange | `#CF4300`; level title также `#FF8C00` | `game-styles.json`, `levels-styles.json` |
| Completed blue | `#4F8FD9` | `levels-styles.json` |
| Locked tile bg | `#E7EFF9` | `levels-styles.json` |
| Unlocked tile bg | `#FFF4E8` | `levels-styles.json` |
| Background overlay | `#CFE7FF` с alpha `0.302` | `game-anatomy.json` ColorImage |
| Video dominant surfaces | `#FFFFFF`, около `#F0F9FE`, `#E2FFF2`, разделители около `#E5E5E5` | Pixel samples `reference/video/evidence-frames/t0040.jpg`; JPEG tolerance обязателен |

Наш текущий `SHELL_COLORS` уже находится в близкой светлой сине-белой гамме. **Gap не в отсутствии палитры, а в кегле, контрасте, состояниях и оригинальности assets.**

## 2. Типографика reference

**Observed:** TextMeshPro, `font_path [2,1350/1351]` в `resources.assets`; family по этим ID не восстанавливается. Auto-size преимущественно выключен; основные размеры `33–60 U`: body/answer около 33–48, title 45, top value 48, Start title 60, description 42. Выравнивание в основном center; часть clue/text использует left/top anchors.

**Unknown:** точное имя шрифта, font asset license, точные line-height и rasterization. Не копируем TMP font и не подгоняем продукт под дизайн-пиксели без responsive проверки.

**Proposed own typography (не reference fact):**

| Наш элемент | Минимум на mobile | Цель |
|---|---:|---|
| Clue/body | 14 CSS px | 16 CSS px для основного clue |
| Quote numeric code | 10 CSS px | 11–12 CSS px, tabular/monospace-like alignment |
| Revealed quote letter | 16 CSS px | 18–20 CSS px, если позволяет число строк |
| Answer letter | 16 CSS px | 18–20 CSS px |
| Help/secondary label | 12 CSS px | 14 CSS px |
| Home title/CTA | 18/16 CSS px | 20–24/18–20 CSS px |

Допускается увеличение панелей, перенос или pagination; gameplay/symbol map остаётся прежней.

## 3. Измерения и anchors

| Элемент | Observed reference | Источник |
|---|---|---|
| Game top panel | `132 U` height; controls `108 U`, icons `72 U` | `measurements.csv`, `game-anatomy.json` |
| Coin value | Coin `84 U`, value font `48 U` | `measurements.csv` |
| Title | height `60 U`, font `45 U` | `measurements.csv` |
| Phrase letter | `66×72 U`; letter font `52 U` | `measurements.csv` |
| Number container | `54×54 U`, center-bottom anchor/pivot около `0.5/1` | `measurements.csv` |
| Main content margins | `48 U` в horizontal layout; `MainWrapper/Content` stretch | `game-anatomy.json` |
| Start CTA | height `168 U`; title `60 U`, description `42 U` | `measurements.csv` |
| Levels panel/grid | panel `975×942 U`; grid `568×568 U`, cells/spacing `234 U`, 2 columns | `levels-anatomy.json` |
| Video game vertical zones | top/status около `y=40–90 V`; quote/answers около `300–600 V`; clue rows `690–1600 V`; keyboard `2050–2450 V` | OCR full-frame t=30/40/110 |

Video OCR-координаты описывают конкретный кадр, а не универсальную формулу layout. Prefab anchors/stretch важнее абсолютных Y при адаптации.

## 4. Responsive и overflow

**Observed:** `Safe Area`, `Banner Area`, `AspectRatioFitter`, `HorizontalLayoutGroup`, `GridLayoutGroup`, `Viewport/Content`, `FakePhraseOffset`, `ScrollElementBigPreset`. Это подтверждает компонентный подход: fixed central width + stretch/scroll, а не один bitmap на весь экран.

**Unknown:** точный `CanvasScaler`, reference breakpoints, правила переноса текста при другой aspect ratio. Поэтому наши breakpoints выводятся из текущих tests/контента, а не объявляются «как у Crostic».

**Proposed own rules:**

1. Сохранить logical width `610`, responsive height `1084–1356`; desktop остаётся centered smoke layout.
2. Portrait 360×640, 390×844, 430×932; 596×1280 regression; 1440×1000 mouse/keyboard smoke; landscape не белый экран.
3. Любая критическая hit area ≥44 CSS px; запрещены overlap и «44 px только в diagnostic, но не в zone».
4. Quote rows и answer rows получают pagination/перенос без изменения данных. Expanded clue не должен заходить в соседнюю панель.
5. Модальные окна блокируют input; body/Fact scroll остаётся внутри mask и не перекрывает CTA.
6. Состояния correct/wrong/lock/caret различаются не только цветом: рамка, icon, check/lock, насыщенность/форма.

## 5. Контраст текущего UI

Расчёт WCAG relative contrast по текущим токенам (до polish):

| Цвет текста | На белом | На близком фоне | Вывод |
|---|---:|---:|---|
| `#172538` | 15.46 | 14.26 на `#F3F6FA` | PASS |
| `#53657B` | 5.97 | 5.51 на `#F3F6FA` | PASS |
| `#75869A` (`subtle`) | 3.73 | 3.44 на `#F3F6FA` | Недостаточно для обычного текста |
| `#72849A` (answer symbol) | 3.83 | около 3.49 на `#F0F5FA` | Недостаточно для мелкого numeric code |
| `#276F59` | 5.99 | 5.53 на `#F3F6FA` | PASS |

**Proposed:** заменить обычный `subtle` минимум на `#5F7186` (5.01:1 на белом, 4.57:1 на `#F0F5FA`) или темнее. Это наше design decision; не приписывается Crostic. Крупные decorative labels могут сохранять более светлый тон, если они не несут обязательной информации.

## 6. Safe area / motion

- `env(safe-area-inset-*)` уже используется в `index.html`; reference prefab также содержит Safe Area. Проверка на реальных notch/browser UI остаётся device-gated.
- `prefers-reduced-motion` и audio visibility behavior — accepted regression gates, а не предмет нового дизайна.
- Reference Spine/HintEffect не является основанием добавлять анимации в bounded pass.