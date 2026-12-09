# Полный визуальный и asset-аудит «Кейворд»

Дата: 09.12.2026  
Baseline: `72eba5e` (`perf: lazy-load puzzle content and background music`)  
Эталон: Crostic 7.5.0 / versionCode 75046, разбор R1–R9 в `docs/polish/reference/`  
Текущий runtime: Phaser 3, logical width `610`, responsive height `1084–1356`

## 1. Что именно проверено

Аудит разделён на три независимых слоя:

1. **Как устроен эталон.** Unity prefab/RectTransform/Image/TextMeshPro metadata, serialized sprite borders/pivots, 20 stable video states, OCR и contact sheets. Факты, выводы и неизвестные уже разделены в R1–R9; точный CanvasScaler, TMP font family и production C#/CSV недоступны.
2. **Что реально находится в нашем runtime.** Allowlist, preload queue, scene source, Phaser display list, source/display dimensions, tint, text font/color, named zones и фактические screenshots.
3. **Что нарисовано кодом.** `Graphics` panels/circles/pills/scrollbars/toggles/modal layers, `Text` glyphs, masks и их состояния — отдельно от PNG.

### Runtime evidence

`scripts/visual-assets-audit.mjs` открыл production-like dev runtime в Chromium на пяти профилях:

| Профиль | Canvas | Режим | Что снято |
|---|---|---|---|
| 360×640 | 610×1084 | touch, compact | Home, Game, Fact replay |
| 390×844 | 610×1320 | touch, compact | Home initial/completed, Settings, Statistics, Shop, 4 Game variants, states, modal, Fact +reward |
| 430×932 | 610×1322 | touch, compact | Home, Game |
| 596×1280 | 610×1310 | touch/regression | Home, Game |
| 1440×1000 | 610×1084 | mouse/desktop | Home, Game, keyboard hidden |

Итого: **23 inventory states, 17 screenshots, 14 raster keys observed, 0 page/console/request errors**. Это не FPS/real-device тест.

Файлы:

- `runtime-inventory.json` — display list, texture keys, source/display sizes, tints, text styles/bounds, CSS sizes, hit zones;
- `contact-sheet.jpg` — общая карта снятых поверхностей;
- `*.png` — исходные screenshots;
- `findings.json` — краткий machine-readable список находок.

### Важная граница

Это аудит, а не пакет визуальных исправлений. Игровые файлы в этом проходе не менялись. Reference video — JPEG/stable states, поэтому пиксельные выводы по нему имеют допуск; serialized Unity metadata используется как более сильный источник для конструкции изображений.

---

## 2. Executive summary

### Что уже хорошо

- Архитектура в целом повторяет **правильный принцип эталона**: интерфейс собирается из панелей, отдельных icons/cells, текста и layout, а не из полноэкранных bitmap. Это позволяет адаптировать его без копирования атласа.
- Core loop визуально читается: quote/numbers → clue → answer rows → ЙЦУКЕН → help → Fact. Состояния correct/wrong/revealed/locked/caret различаются не только цветом: есть `!`, `✓`, `◆`, рамки, lock/question symbols.
- После BP-01/BP-07 основной текст уже не имеет прежних критически малых кеглей. На 360×640 quote symbol = **10.03 CSS px**, clue = **14.16**, help = **12.39**, Fact body = **14.16**; на 390×844 answer letter в снятом состоянии = **16.62 CSS px**.
- Named interactive zones в игровых состояниях имеют размер не менее 44 CSS px; на проверенных Game surfaces наложений зон нет. Fact CTA также остаётся ≥44 CSS px — старый ложный «CTA gap» не подтвердился.
- Фон, большинство panels, pagers, keyboard actions, toggles, modal blockers и scrollbars уже нарисованы кодом. Это правильное направление для собственной visual identity и замены reference pixels.

### Главные проблемы

| Приоритет | Находка | Где |
|---|---|---|
| **P0 / release-legal** | Все 18 runtime PNG по-прежнему имеют `source=reference/apk/...`, `licenseStatus=reference-only-unverified`; происхождение шести audio = UNKNOWN | `public/assets/crossword/manifest.json` |
| **P1** | Тёмный текст на синих keyboard action buttons: **2.78:1** | «Дальше», «Скрыть» |
| **P1** | Белый Lock на светлой locked cell почти исчезает; question fallback имеет **3.13:1** на cell fill | Answer cells |
| **P1** | Desktop «Показать» после скрытия клавиатуры уходит за нижнюю границу: text **7.4 CSS px**, zone **20.3 CSS px** outside | 1440×1000 |
| **P1** | Fact replay meta на 360 шире canvas: logical bounds `x=-2.5…612.5` при width `610` | Fact 360×640 |
| **P1** | Кнопка «Купить» перекрывает хвост первого offer label на **13.5 logical / 8.6 CSS px** | Shop 390×844 |
| **P1** | Последняя строка статистики выходит за panel на **14 logical / 9 CSS px** | Statistics 390×844 |
| **P1** | Toggle text contrast: white on green **3.41:1**, gray on off track **3.80:1** | Settings |
| **P1 / acceptance G3** | Несколько raster assets непропорционально растянуты: phrase panel до **2.85× aspect distortion**, CTA до **6.98×**, settings **0.22×** | Game/Home/Fact |
| **P2** | Review icon отсутствует, потому что `StatisticButtonIcon` не входит в preload; question/checkmark тоже не загружаются | Help и lock/list states |

**Общий вывод:** композиционная база и responsive typography уже хорошие, но визуал ещё нельзя считать завершённым. Есть конкретные clipping/overlap defects, несколько слабых state/contrast решений и системная проблема с принудительным растяжением raster assets. До публичного релиза отдельно остаётся asset provenance gate.

---

## 3. Как построены изображения эталона

Это краткая выжимка R5 с акцентом на то, что важно для нашего рендера.

### 3.1. Не fullscreen pictures, а слои

В Unity UI строится как:

```text
ColoredBackground
  ├─ Bg(Pic), simple full-bleed background
  └─ ColorImage, blue overlay alpha ≈ 0.302
Content / Safe Area / Banner Area
  ├─ Top Panel
  ├─ MainWrapper / Content
  │   ├─ Title
  │   ├─ Phrase BG + viewport/content
  │   └─ WordLetter layers
  ├─ Keyboard
  └─ modal/blocker layers
```

`Image` назначается на `RectTransform`; поверх него лежат TMP text, отдельные icons, shadows и masks. Layout groups/anchors/safe area управляют композицией. Поэтому копирование одного screenshot или всего atlas не воспроизводит систему.

### 3.2. Simple и sliced используются по-разному

| Тип | Как применялся в эталоне | Что это значит для нас |
|---|---|---|
| Simple icon, часто `preserve_aspect=1` | Back, Coin, Hint, Lock, Question, StatisticButtonIcon | Нельзя независимо растягивать width/height; fit по большей стороне или собственный vector |
| Sliced panel/button, `Image.type=1` | `rounded_12/16`, `phrase_bg`, `Button Small`, keyboard caps, circles | Нужен 9-slice с serialized border либо собственный round rect; обычный `setDisplaySize` искажает border/radius |
| Cell layers | background, frame, selected frame, shadow, question/lock, number, checkmark | Состояния можно менять независимо; tint не должен заменять все state cues |
| TextMeshPro | отдельный слой поверх sprites | Текст не запечён в картинки; font identity/line metrics по metadata не восстанавливаются |
| Spine | `HintEffect`, `.atlas/.skel` | Animation pipeline, не игровой JSON; в текущий scope не переносится |

### 3.3. Ключевые serialized конструкции

| Роль | Source | Serialized border / режим | Наш правильный аналог |
|---|---:|---|---|
| Phrase panel | `phrase_bg` 192×144 | `87/71/87/72`, sliced | 9-slice или vector panel; не simple stretch |
| Small buttons | 96×84 | `48/0/48/0`, horizontal slice | 9-slice/vector pill с фиксированной вертикальной геометрией |
| Keyboard M | 36×36 | `18` all sides | Круглая/скруглённая cap без растяжения |
| Keyboard T | 72×75 | `25/25/25/28` | Отдельная scalable cap; odd source size не обязан копироваться |
| Cell base/frame | 66×72 | simple separate layers | Сохранять общую форму, но рисовать states независимо |
| Background | 1024×1024, no alpha | simple + overlay | Наш gradient + decorative shapes; чужой фон не нужен |

**Ключевое расхождение:** эталон знает разницу между simple и sliced. Наш runtime сейчас почти везде вызывает `setDisplaySize(width, height)`, то есть обрабатывает оба класса как simple stretch. Именно это является источником большинства деформаций.

---

## 4. Наши raster assets: происхождение, конструкция, фактическое применение

### 4.1. Inventory

В `public/` лежат **66 raster images**:

- **18 runtime crossword PNG**, суммарно **102 590 bytes**;
- **48 legacy UI images**, около **6.0 MB**, включая JPG backgrounds. Legacy scenes не зарегистрированы в `src/main.js`, а `vite.config.js` имеет `copyPublicDir: false`, поэтому они не входят в production dist. Для текущего Crossword UI они визуального влияния не имеют, но остаются source debt.

Runtime allowlist: `src/data/crossword-assets.js`.  
Production copy: только allowlisted images + fonts + audio через `copyRuntimePublicAssets()` в `vite.config.js`.  
Preload queue: только **14 из 18** ключей в `CrosswordPreloadScene.js:15`.

| Key | Bytes | Source px | Preload | Где реально замечен / вызывается | Как построен и что с ним не так |
|---|---:|---:|---|---|---|
| `cell_background` | 615 | 66×72 | yes | Quote cells и Answer cells | Почти белая alpha-маска; tint задаёт fill. Display обычно 28×34…75×75 → aspect distortion около **1.09×**. Слоистость правильная, форма растягивается |
| `cell_frame` | 785 | 66×72 | yes | Только Quote cells; Answer cells рисуют border через Graphics | White/alpha frame + tint. Те же ~**1.09×** distortion. В Answer view raster frame не используется |
| `phrase_bg` | 4 249 | 192×144 | yes | Quote panel | В эталоне sliced `87/71/87/72`; у нас simple stretch до 570×150…238. Aspect distortion **1.80–2.85×**; border/radius не сохраняют толщину |
| `keyboard_button_M` | 544 | 36×36 | yes | Все буквы, кроме Й | Белая keycap-маска, tint по state; square→square, пропорции хорошие. Но raster path отключает vector stroke: состояние отличается в основном заливкой/текстом |
| `keyboard_button_T` | 1 283 | 72×75 | yes | Только буква **Й** | Другая исходная cap для одной буквы; display square, distortion **1.042×**. Визуально выделяет Й без очевидной semantic причины |
| `Hint` | 11 414 | 126×126 | yes | Help → Подсказка | Square→25×25, пропорции сохранены; отдельная иконка поверх code-drawn button |
| `checkmark` | 495 | 48×36 | **no** | Код Home completed проверяет texture, но она не загружена; runtime показывает text `✓` | Если просто добавить preload, display 22×22 даст aspect distortion **0.75×**. Сейчас это мёртвый payload + text fallback |
| `question` | 1 337 | 30×45 | **no** | Код AnswerRows lock fallback; runtime показывает text `?` | Сейчас не загружается. Display 15×15 дал бы **3×** distortion; fallback 12 CSS px и низкий contrast |
| `question_orange` | 788 | 30×45 | **no** | Double question; runtime `??` | Аналогично `question`; мёртвый payload в текущем preload |
| `Lock` | 717 | 42×48 | yes | Home locked rows, Answer single/double locks | White glyph. Home tint `#5b6d82` — нормально; Game **без tint** → white on `#e8edf3`, contrast около **1.13:1**. Aspect почти сохранён |
| `FiftyFifty` | 10 054 | 126×126 | yes | Help → 50/50 | Square→25×25, пропорции хорошие; отдельный icon layer |
| `Coin` | 13 895 | 84×84 | yes | Home balance; Fact first reward | Square→27/25, пропорции хорошие. Fact position фиксированная, не привязана к measured meta text |
| `Button_Small` | 5 125 | 96×84 | yes | Home CTA, Fact CTA, Shop buy | Reference sliced button, но у нас stretch: 96×84→550×69/75 или 145×69. Aspect distortion **1.84× / 6.33–6.98×**; radius/border деформируются |
| `Button_Small_Secondary` | 5 906 | 96×84 | yes | Settings/Statistics/Shop close | Stretch до 280–300×69/72, distortion **3.40–3.80×**. Исходник зелёный; tint white оставляет зелёным, хотя fallback в `drawButton` белый |
| `BackButtonIcon` | 1 421 | 35×48 | yes | Game top-left | Display 29×29: aspect distortion **1.37×**; стрелка шире исходной пропорции |
| `StatisticButtonIcon` | 1 165 | 52×52 | **no** | Предназначен для Help → Проверка, но не загружается | В runtime центральная help button остаётся без icon. Payload копируется в dist, но не доходит до сцены |
| `settings_button_icon` | 340 | 54×12 | yes | Home settings | Display 34×34: aspect ratio 4.5→1, distortion **0.222×**; вертикальное растяжение 2.833×. Нужен fit/vector, не square stretch |
| `logo` | 42 457 | 268×263 | yes | Home brand | Display 32×28, distortion **1.122×**; занимает 41% всех runtime image bytes. Bounding box пересекается с wordmark |

### 4.2. Preload/allowlist mismatch

Четыре allowlisted assets не preload-ятся:

```text
question, question_orange, checkmark, StatisticButtonIcon
```

Следствия:

- `question`/`question_orange`/`checkmark` всегда идут через text fallback (`?`, `??`, `✓`);
- `StatisticButtonIcon` не имеет fallback icon вообще — остаётся только текстовая подпись «Проверка · N»;
- все четыре файла всё равно копируются в каждую platform build, потому что allowlist определяет copy, а не preload;
- tests в `tests/crossword-polish-batch.test.js` фиксируют их наличие, но не проверяют фактическую отрисовку.

Это не обязательно ошибка для question/checkmark: собственный vector/text fallback может быть лучше старых PNG. Но тогда код и manifest следует привести к одному явному решению. Для Review сейчас решение неконсистентно: одна кнопка без иконки между двумя кнопками с иконками.

### 4.3. Provenance

`public/assets/crossword/manifest.json` по-прежнему содержит для всех 18 изображений:

```text
source: reference/apk/selected-assets/...
licenseStatus: reference-only-unverified
```

BP-04A удалил 16 неиспользуемых ключей, но **не заменил оставшиеся 18**. DejaVu fonts имеют лицензию; audio origin остаётся UNKNOWN. Следовательно, визуально маленькие файлы могут быть удобны, но release/legal gate G5 остаётся открытым.

---

## 5. Что нарисовано кодом

Ниже перечислены не только «есть Graphics», но и фактическая конструкция и место применения.

| Элемент | Как нарисован | Где применяется | Оценка |
|---|---|---|---|
| Общий фон | Вертикальный gradient `#f8fafc → #e8eff7`; два translucent circles: `#dce8f6` alpha .42 at (535,190) r220 и `#e0eee9` alpha .48 at (55,h×.76) r250; depth −10 | Boot, Preload, Home, Game, Fact | Собственный лёгкий фон, хорошо заменяет reference bitmap + overlay |
| Boot indicator | Gold track `#f6c65b` alpha .2, fixed 192×6; заполненная часть 66×6 | `CrosswordBootScene` | Не показывает реальный progress; это декоративный indeterminate cue, не должен читаться как точный процент |
| Preload progress | Track white alpha .12, blue fill `SHELL_COLORS.accent`, width `290×value` | `CrosswordPreloadScene` | Настоящий loader progress; визуально отличается от Boot, хотя экраны соседние |
| Shared panel | White rounded rect, radius обычно 20–28, outline `#d5dfeb`; optional shadow offset +6 | Hero, list rows, clue, answer rows, modals, Fact | Чистая собственная система, но много локальных вариаций radius/outline |
| Shared button | Vector shadow + accent/white rounded rect; raster sprite используется, если загружен; text separate; pressed offset 3 | Home CTA, Fact CTA, close buttons, Shop | Единая зона и fallback есть; normal/fallback appearance расходится, raster деформирован |
| Home brand | Text «Кейворд» #285b94, Coin + value, settings icon, large invisible settings zone | `CrosswordHomeScene.drawBrand()` | Coin/settings зоны удобные; wordmark/logo collision |
| Hero | White 550×104+ card, topic/title/status/instruction separate text; title fit/wrap | Home selected puzzle | Иерархия понятная; расширение под длинный title предусмотрено |
| Utility controls | Три code-drawn 168×target panels с text labels, без raster icons | ДЕНЬ / СТАТИСТИКА / МАГАЗИН | Не конкурируют с CTA; состояния pressed/disabled небогатые, но scope достаточный |
| Puzzle list | Code-drawn row cards, selected blue border, state text + `▶/✓/●/○/×` или Lock; pagination | Home list | Хорошо читаемые states; locked Lock tinted; page buttons ≥44 CSS |
| Home primary CTA | `drawButton` + contextual `Играть/Продолжить/Повторить · …`; text fit down to 16 CSS, context can drop | Home bottom | Контекст соответствует reference hierarchy; visual зависит от растянутого Button_Small |
| Settings modal | Dim overlay, white panel, three text labels, code toggles 92×36, white knob, ВКЛ/ВЫКЛ, close | Home Settings | Toggle geometry понятная, но оба text variants не проходят 4.5:1 |
| Statistics modal | White 540×530 panel, 7 text rows, close | Home Statistics | Данные доступны, но длинные строки не вписаны в panel |
| Shop modal | White 550×540 panel, offer labels + three raster buy buttons + balance + close | Home Shop | Первая строка физически пересекается с buy button |
| Game top bar | White circle r34 + BackButtonIcon; title; dark pill `#36445d` with gold `#f6d98d` label | Game | В отличие от reference, нет Home/Coin/Settings cluster; это осознанное упрощение, не rendering bug |
| Quote panel | `phrase_bg` raster panel; header «ФРАЗА»; cell base/frame rasters; numbers/revealed letters text; pager code | Game quote | Механика хорошо читается; panel/cells деформированы, pagination появляется по capacity |
| Clue panel | White rounded rect; mode label, clue text, compose text, expand/collapse affordance, mask + scrollbar | Game clue | `Вопрос:`/`Загадка:` и полный текст доступны; main body ≥14 CSS px в матрице |
| Answer rows | Code-drawn row cards; selected/complete fills; cell raster base + vector border; text letters/symbols; `!/✓/◆`; lock/question; pagers | Game answers | Сильная state layering; Lock/Question contrast и answer glyph metrics требуют внимания |
| Help controls | Three vector rounded buttons + Hint/Statistic/Fifty icons + text counters | Game help | Review icon отсутствует; labels 12+ CSS px; disabled state остаётся читаемым |
| Keyboard | White panel, 32 raster keycaps + text; bottom action pills; compact 5 rows / desktop 3 rows | Game input | Й использует другой sprite; key states в raster path теряют stroke; action text contrast низкий |
| Keyboard hidden state | Same panel + «Показать» button at `actions.y` | Desktop hidden keyboard | Noncompact `actions.y=h−2` центрирует кнопку на нижней кромке — clipping |
| Game modal/tutorial | Dim overlay, white panel, ScrollableTextRegion, accent vector buttons, blocker | Info/review/acquisition/tutorial | Слои и blocker присутствуют; long text рассчитан через BP-07 |
| Fact | Header/title/meta text; white body panel + geometry mask; scrollable Q/A/fact text; scroll hint; fixed raster CTA; optional Coin | Fact/Win | CTA не участвует в scroll; body доступен. Replay meta и fixed coin placement требуют fit |

### 5.1. Text как часть графики

Часть иконок реализована текстом, а не PNG:

- Home states: `▶`, `✓`, `●`, `○`, `×`;
- Answer state markers: `!`, `✓`, `◆`;
- Question locks: `?`, `??`;
- Pagers: `‹`, `›`;
- Keyboard letters and utility labels;
- Boot/Preload/Fact headings.

Это валидная code-drawn замена, но у неё есть условия: glyph должен поддерживаться DejaVu Sans, иметь достаточный contrast и не зависеть от случайного system fallback. Для `?`/`??` и Lock текущие условия хуже, чем для `✓`/`!/◆`.

---

## 6. Сравнение композиции с эталоном

### 6.1. Home / Menu

| Аспект | Crostic reference | Кейворд сейчас | Вывод |
|---|---|---|---|
| Top | Currency/settings/top badges, крупные controls | Brand + Coin + Settings | Близко по функции; settings hit area хороший |
| Main | Start game + Level context, отдельные levels panel 2×2 | Hero selected puzzle + contextual CTA + vertical list | Наш список удобнее для 13 текстовых уровней, но не повторяет tile grid; это осознанное отличие |
| Level states | Locked/unlocked/completed — отдельные groups, warm/blue fills, icons | Row fill + text state + marker/lock | Семантика полная; визуально менее illustrative, зато компактнее |
| Secondary | Shop, hints, no-ads, daily | Day/Statistics/Shop + inventory summary | Scope intentionally smaller; нет fake no-ads/daily features |
| CTA | Большая Start Button с title+description+icon | Одна строка `Играть · Обучение` / `Повторить · Уровень N` | Контекст сохранён; icon отсутствует, raster button деформирован |
| Palette | Blue-white с orange accents | Blue-white с blue CTA, gold coin/logo | Не pixel-copy; собственная гамма допустима, но accent hierarchy менее тёплая |

### 6.2. Game

| Аспект | Reference | Текущий | Вывод |
|---|---|---|---|
| Top panel | Home, CoinsPanel, Settings; height 132 U | Back circle, title, badge; no coin/settings | Функционально возврат есть; информационная плотность ниже |
| Quote | Phrase BG, viewport, separate WordLetter/shadow/check layers | Phrase BG, paged rows, base+frame+text, pager | Core semantics совпадает; у нас pagination вместо нескольких scroll presets |
| Cells | 66×72 U, letter font 52 U, separate number container/check | 66×72 source sprites + text numbers/letters/markers | Похоже по layer model; наши simple stretch и Lock contrast хуже |
| Keyboard | Sprite keycaps, utility/booster areas, bottom offset | 5-row compact / 3-row desktop, code actions, help above | Близко по идее; action contrast и hidden desktop state требуют fix |
| Background | Bitmap + color overlay | Code gradient + circles | Наш вариант легче и собственный; визуально спокойнее/менее textured |
| Accent | Orange #CF4300 / blue completed | Blue #2d68b7 / green success | Не копия; state colors нужно консолидировать в tokens |

### 6.3. Fact / modals

Reference содержит отдельный completion/fact state, Q/A, scroll и continuation. Наш Fact повторяет именно эту структуру: fixed heading, masked body, scroll hint, fixed CTA. Это одно из самых удачных соответствий. Расхождения в основном технические: replay meta clipping, fixed reward coin, stretched CTA.

Settings/Statistics/Shop intentionally не повторяют весь набор Crostic: language/privacy/support/no-ads/IAP не добавляются. Для closed-test scope это правильно.

---

## 7. Типографика и responsive measurements

### 7.1. Фактические размеры после текущего baseline

| Profile | Quote number | Clue body | Help label | Keyboard letter | Комментарий |
|---|---:|---:|---:|---:|---|
| 360×640 | 10.03 | 14.16 | 12.39 | 14.75 | Минимумы в основном выполнены; keyboard letter ниже желаемых 16 |
| 390×844 | 10.23 | 14.07 | 12.15 | 15.98 | Почти 16; answer letter в state = 16.62 |
| 430×932 | 10.57 | 14.10 | 12.69 | 17.62 | Хороший запас |
| 596×1280 | 10.75 | 14.66 | 12.70 | 24.43 | Текст крупный, layout остаётся compact |
| 1440×1000 | 10.15 | 18.45 | 12.91 | 23.06 | Desktop smoke; hidden keyboard defect отдельно |

Единицы reference (`U`) и наши CSS px не переводятся напрямую. Поэтому вывод не «у нас шрифт меньше/больше Crostic», а: **наши собственные readability targets в основном достигнуты**, за исключением keyboard labels на 360/390 и перечисленных contrast/overflow cases.

### 7.2. Что улучшилось относительно pre-polish baseline

Старый derived baseline `layout-derived-metrics.json` показывал, например, на 360×640:

| Элемент | Было | Сейчас, runtime |
|---|---:|---:|
| Quote numeric | 6.49 CSS px | **10.03** |
| Compact clue | 8.85 | **14.16** |
| Help label | 8.26 | **12.39** |
| Fact body | 11.80 | **14.16** |
| Home utility | 7.08 | **12.15** |
| Answer symbol | 4.72 | **10.03** |

Это подтверждает, что BP-01 дал реальный эффект. Повторно чинить уже исправленную типографику не нужно.

### 7.3. Contrast pairs, которые сейчас не проходят

| Pair | Где | Ratio | Требование / комментарий |
|---|---|---:|---|
| `#172538` on `#2d68b7` | «Дальше», «Скрыть» | **2.78:1** | Обычный 12–14 CSS px text, нужно ≥4.5 |
| white on `#3b9b7a` | Settings «ВКЛ» | **3.41:1** | 12 CSS px, нужно ≥4.5 |
| `#62758b` on `#e1e7ee` | Settings «ВЫКЛ» | **3.80:1** | 12 CSS px, нужно ≥4.5 |
| white Lock on `#e8edf3` | Locked Answer cell | **≈1.13:1** | Glyph практически не виден |
| `#76879a` on `#e8edf3` | Question fallback | **3.13:1** | 12 CSS px, нужно ≥4.5; на white тоже только 3.68 |
| `#718096` on `#f3f6f9` | Disabled pager | **3.70:1** | Крупный 22 CSS px disabled glyph; не блокер, но слабый visual cue |

Для сравнения: основной `#172538` на white = 15.46:1, `#53657b` = 5.97:1, white on accent = 5.56:1. То есть проблема не во всей палитре, а в нескольких конкретных назначениях.

---

## 8. Дефекты: точная геометрия и рекомендуемое исправление

### V-01 / P1 — скрытая desktop keyboard обрезана

На 1440×1000 после `toggleKeyboard(false)`:

- logical canvas: `610×1084`;
- `keyboard-show` zone: `x=230, y=1058, w=150, h=48` → bottom **1106**, на **22 logical / 20.3 CSS px** ниже canvas;
- visible part zone: y=976.0…1000 CSS при required 44.28 CSS px, то есть видно только около **24 CSS px**;
- text «Показать»: logical bottom 1092 → **8 logical / 7.4 CSS px** outside.

Причина: noncompact `createGameLayout()` задаёт `actions.y = h - 2`, а `CyrillicKeyboard.addButton()` центрирует кнопку по этой координате. Для compact используется `h - touchTarget/2`, поэтому там дефект не проявляется.

**Исправление:** noncompact hidden action центрировать на `h - target/2` или размещать внутри keyboard zone; добавить browser assertion `bounds.bottom <= canvas.height` и реальный click по «Показать».

### V-02 / P1 — Shop button закрывает offer text

На 390×844:

- label «Подсказка · 10 монет»: logical bounds `x=120…416`, `y=550…580`;
- buy button: center 475, width 145 → `x=402.5…547.5`;
- intersection: **13.5 logical / 8.64 CSS px** по X, по Y практически полное;
- button graphics/text добавляются после label и рисуются поверх него.

Вторая строка почти касается button (`x=120…403` против left 402.5), поэтому запас нужно исправлять системно, а не только для первого offer.

**Исправление:** ограничить label width до `buttonLeft - labelX - gap` (например 16–20 logical), затем fit/wrap; либо уменьшить/переместить buy button. Проверить 360/390/430 и длинные цены.

### V-03 / P1 — Statistics text выходит из panel

Panel: center 305, width 540 → right **575 logical**.

- «Общее игровое время…» заканчивается на **578**, на 3 logical за panel;
- «Среднее время уровня…» заканчивается на **589**, на **14 logical / 9.0 CSS px** за panel.

**Исправление:** `fitTextToWidth`/`ellipsize` для текущих данных не подходит как единственный ответ, если полное значение должно читаться; лучше width-aware font reduction до допустимого min + wrap, либо расширить panel/перенести value на отдельную строку. Проверка на 360 и больших counters.

### V-04 / P1 — Fact replay meta шире экрана

На 360×640 строка:

```text
Культура · Повторное прохождение · без награды
```

имеет logical bounds `x=-2.5, width=615`; canvas width=610. Края уходят за viewport примерно на **1.5 CSS px с каждой стороны**. Причина — `addText` без fit/wrap; размер шрифта округляется вверх через `logicalSizeForCss`, а строка не измеряется.

**Исправление:** max width 550–560 logical + `fitTextToWidth` min 12 CSS и затем wrap/сокращение второстепенной части. Не уменьшать ниже readability target.

### V-05 / P1 — Accent action text contrast

`CyrillicKeyboard.addButton()` всегда использует `SHELL_COLORS.text` для enabled label, но fill для «Дальше»/«Скрыть» — `SHELL_COLORS.accent`. Получается `#172538` on `#2d68b7` = 2.78:1.

**Исправление:** для accent buttons использовать `SHELL_COLORS.ink` (white, 5.56:1), для light «Удалить» оставить dark. Disabled state отдельно не ухудшать.

### V-06 / P1 — Lock/Question почти не читаются

- `drawLock()` добавляет `Lock` без `.setTint()`, хотя source glyph белый. Locked Answer cell fill = `#e8edf3`; contrast около 1.13:1.
- Home Lock, наоборот, tinted `#5b6d82`, поэтому там проблемы нет.
- Question fallback `#76879a` on `#e8edf3` = 3.13:1 at 12 CSS px.

**Исправление:** собственный tinted lock (`#53657b`/`#5b6d82`) + контрастная подложка/рамка; question glyph минимум 4.5:1. Если загружать PNG, сначала исправить aspect `30×45→15×15` на fit, например 10×15.

### V-07 / P1 — Settings toggle text contrast

- white on `#3b9b7a` = 3.41:1;
- `#62758b` on `#e1e7ee` = 3.80:1;
- font = 12 CSS px, поэтому large-text exception не применяется.

**Исправление:** затемнить green track/текст или использовать dark text на светлом track; off text затемнить минимум до ~`#53657b` при подходящем фоне. Knob и цвет должны оставаться дополнительными cues, не единственными.

### V-08 / P1 — Неправильная растровая геометрия

Подтверждено display-list измерениями:

| Asset | Distortion | Риск |
|---|---:|---|
| `phrase_bg` | aspect ×1.80–2.85 | Деформированные rounded corners/border |
| `Button_Small` | ×1.84–6.98 | Растянутая cap geometry; CTA особенно заметно |
| `Button_Small_Secondary` | ×3.40–3.80 | То же для close buttons |
| `settings_button_icon` | ×0.222 | 54×12 растянут в квадрат 34×34 |
| `BackButtonIcon` | ×1.37 | Стрелка шире исходных пропорций |
| `cell_background` / `cell_frame` | ×1.09 | Небольшая, но системная деформация каждой cell |
| `logo` | ×1.12 | Небольшая деформация brand mark |

**Исправление:** простые icons — fit с сохранением aspect; panels/buttons/keycaps — 9-slice с собственными borders или уже имеющиеся vector fallbacks. Acceptance G3 прямо запрещает non-proportional stretching.

### V-09 / P2 — Wordmark и logo пересекаются

На 390×844:

- text «Кейворд»: bounds `x=66…230`;
- logo 32×28 centered at 230: bounds `x=214…246`;
- overlap **16 logical / 10.2 CSS px**.

**Исправление:** поставить logo после measured text right + 8–12 logical gap либо слева от wordmark; не полагаться на фиксированный center 230.

### V-10 / P2 — Review icon отсутствует

`CrosswordGameScene.drawHelpControls()` задаёт `StatisticButtonIcon`, но `CrosswordPreloadScene.OPTIONAL_ASSETS` его не содержит. Runtime inventory подтверждает: Hint и FiftyFifty есть, StatisticButtonIcon отсутствует на всех 23 states.

**Исправление:** либо preload собственный review icon, либо явно нарисовать vector check/chart. Не оставлять одну из трёх одинаковых buttons визуально пустой.

### V-11 / P2 — Raster/fallback рисуют разные кнопки

- normal `Button_Small_Secondary`: source green + white tint → зелёная кнопка;
- fallback: white fill + outline;
- normal keyboard raster key: tinted cap без vector stroke;
- fallback keyboard key: fill + colored stroke.

При missing asset интерфейс не просто теряет decoration — он меняет visual language. Это допустимо как controlled fallback, но требует screenshot parity review.

### V-12 / P2 — Fixed Fact reward Coin

На 390×844 reward meta «Культура · +10 монет» имеет width 240, left=185; Coin center=112, right=124.5. Gap **60.5 logical** — coin выглядит отдельным badge, а не частью строки. Для других локализаций/длинных значений fixed x=112 может также стать рискованным.

**Исправление:** после измерения meta поставить Coin в `meta.left - 20…24`, а meta держать в max width; при replay Coin не создавать.

### V-13 / P2 — Keyboard labels 360/390 чуть ниже 16 CSS px

Keyboard letters = 14.75 at 360 and 15.98 at 390. Формально читаемо, но на основном телефоне это меньше принятого ориентира для answer letters и хуже соответствует крупным reference key labels. Можно поднять compact key text target до 16 CSS px; cap hit area уже ≥44.

### V-14 / P2 — Visual tokens фрагментированы

В runtime text встречаются 24 цвета. Одновременно используются:

- success: `#276754`, `#276f59`, `#276c54`, плюс `SHELL_COLORS.success=0x2f9b78`;
- accents: `#2d68b7`, `#245fae`, `#356aa7`, `#315f92`, `#285b94`, `#2869ae`, `#245fae`, `#5c86b8`, `#5c92d1`;
- muted: `#53657b`, `#5b6d82`, `#718096`, `#76879a`, `#405870`, `#354f6a`.

Это не всегда ошибка: часть shades нужна для states. Но без semantic aliases (`text/success/warning/accentHover/...`) новые правки будут усиливать разнобой. Reference, наоборот, имеет относительно компактный набор основных text/accent roles.

---

## 9. Что проверено и не требует исправления

- **Fact CTA:** zone ≥44 CSS px, fixed outside scroll, не обрезан; старый gap закрыт.
- **Touch targets:** на текущих inventory states нет named button zone <44 CSS px. Исключение — `modal-body-scroll` высотой 40.9 CSS px, но это scroll region, не button.
- **Game zone overlaps:** на проверенных Game surfaces пересечений named zones не обнаружено. В Home modal raw zones пересекаются с underlying list, но blocker/modal depths 999–1004 корректно определяют верхний input; это не визуальное наложение.
- **Correct/wrong/revealed:** state sheet подтверждает разные fills, borders, letters и `!/✓/◆`; 50/50 disabled keys различимы.
- **Question/double-question states:** фактический runtime показывает text fallback, а не отсутствующий blank glyph.
- **Long Fact content:** body выходит за canvas как scroll content, но ограничен geometry mask и имеет scroll metrics; это ожидаемое поведение, а не clipping. Полная доступность long content ранее проверялась BP-07.
- **Raster images outside canvas:** не обнаружены. Проблемой являются text/zone bounds и внутренняя деформация, а не случайно уехавшие за экран sprites.
- **Runtime errors:** 0 page errors, console errors, failed requests в audit run.

---

## 10. Приоритизированный план визуальных работ

### Wave 1 — сначала реальные defects

1. Починить desktop hidden keyboard и добавить bounds/click assertion.
2. Вписать Fact replay meta, Shop labels/buttons, Statistics lines.
3. Исправить accent/toggle/Lock/Question contrast.
4. Добавить собственную review icon/vector fallback.

### Wave 2 — asset geometry

1. Заменить simple stretching для `phrase_bg`, buttons, keycaps на 9-slice или vector.
2. Для Back/Settings/logo/Coin/Hint/Fifty/Lock использовать aspect-fit/vector.
3. Привести normal и fallback appearance к одному виду.
4. Решить судьбу `question`, `question_orange`, `checkmark`, `StatisticButtonIcon`: собственные assets или явные code-drawn replacements; убрать мёртвый preload/copy mismatch.

### Wave 3 — design-system consolidation

1. Ввести semantic color aliases и сократить 24 runtime text colors до обоснованного набора.
2. Зафиксировать typography tokens: 10/12/14/16/18/20/24 CSS px с документированными исключениями.
3. Унифицировать panel radius, stroke, shadows, button heights.
4. Повторно снять ту же matrix и сравнить before/after, не меняя game rules/progression/content.

### Отдельный release gate

Заменить 18 reference-only PNG и документировать/заменить audio. Это нельзя «закрыть» визуальным polish или удалением manifest labels: происхождение файлов должно быть реальным и проверяемым.

---

## 11. UNVERIFIED / границы доказательств

- Реальные Android/iOS, Safari OS integration, notch/gesture areas, звук, память и thermal/FPS не проверялись.
- Reference exact CanvasScaler, TMP family/license, production CSV/C# и server formulas недоступны; выводы ограничены serialized metadata и video.
- Проверены representative puzzles/modes/locks и state sheet, но не все 13 пазлов покадрово. BP-07 ранее отдельно проверял все 13 autoplay/long-content paths.
- Pressed/hover transitions описаны по source; полный timing/animation audit не выполнялся.
- Legacy UI assets инвентаризированы, но legacy screens не аудировались как продукт: они не зарегистрированы в текущем `src/main.js` и не попадают в runtime dist.

## Итог

У проекта уже есть хорошая собственная responsive-основа, правильно разделённые raster/code слои и заметно улучшенная после BP-01/BP-07 читаемость. До визуального «готово» остаются **8 конкретных P1 layout/contrast/asset-geometry defects**, системное исправление пропорций/9-slice и консолидация состояния assets. Для публичного релиза независимо обязателен **P0 provenance replacement**.