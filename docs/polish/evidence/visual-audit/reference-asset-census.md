# Эталон Crostic: перепись картинок, иконок и code/engine-drawn графики

Дата: 09.12.2026  
Объект: Crostic 7.5.0 / versionCode 75046, package `com.severex.cross.word.puzzle.logic`  
Источники: локальный XAPK/APK, Unity `data.unity3d`, extracted Sprite/Texture2D objects, prefab trees, embedded assets, Spine TextAssets.  
Машиносчёт: `scripts/reference_visual_census.py`  
Машиночитаемый результат: `reference-asset-census.json`  
Полная разметка 274 спрайтов: `reference-sprites-by-group.csv`  
Контактные листы: `reference-groups/group-01.jpg` … `group-08.jpg`

## 1. Короткий ответ

**У эталона 274 Unity Sprite-объекта. В них по нашей функциональной разметке 135 иконок/эмблем/символов и 139 остальных изображений — панелей, фонов, карточек, иллюстраций и эффектов.**

Кроме спрайтов есть:

- **79 Texture2D-объектов**, включая 5 packed atlases и 3 font atlas;
- **2 отдельные embedded Fact-картинки** для tutorial;
- **23 Spine-файла**: 13 skeleton + 10 atlas, то есть runtime-анимации, а не PNG-кадры;
- **998 raw raster resources внутри base APK**, но это преимущественно ресурсы рекламных SDK и density-варианты Android, а не игровой UI Crostic;
- code/engine-composed visuals: цветные прямоугольники, TMP text, gradients, masks/layout и Spine. Это не дополнительные PNG-файлы.

По exact SHA-256:

| Набор | Файлов / объектов | Уникальных pixel payloads |
|---|---:|---:|
| 274 Sprite | 274 | **265** |
| 79 Texture2D | 79 | **78** |
| 2 embedded Fact PNG | 2 | **2** |
| Объединение трёх наборов выше | 355 | **339** |
| Raw raster resources внутри APK | 998 | **948** |
| Raw APK + 274 Sprite + 79 Texture2D после дедупликации | 1 351 | **1 285** |

**Нельзя складывать все числа в одну «картинку» без пояснений:** атласы содержат спрайты, `selected-assets` и `research/sprites` являются подмножествами, а PNG в workspace многократно дублируются. 1 285 — это уникальные бинарные pixel payloads во всём APK/Unity-наборе, включая рекламу, а не количество игровых иллюстраций.

## 2. Сколько файлов реально лежит в `reference/`

В workspace сейчас **1 647 файлов**, среди них:

- **813 PNG**;
- **518 JPG**;
- 1 MP4;
- APK/XAPK, Unity bundles/exports, JSON/CSV/TXT/MD, Spine и native libraries.

Это **не 1 331 уникальная картинка игры**:

- 518 JPG — кадры/контактные листы исследования видео: 412 в `reference/video`, 67 в `reference/frames`, 34 в `reference/frames-full`, 5 в `reference/contact-sheets`;
- 274 PNG в `reference/research/all-sprites` — полный набор по одной на каждый Sprite object;
- 267 PNG в `reference/apk/unity-export/Sprite` — имена совпадают только с 267 уникальными display names, поэтому одноимённые объекты не представлены полностью;
- 79 PNG в `reference/apk/unity-export/Texture2D` и ещё 79 в `reference/apk/textures` — две копии одного набора;
- 80 PNG в `reference/apk/selected-assets` — выбранное подмножество, не новые assets;
- 9 PNG в `reference/research/sprites` — аналитическое подмножество;
- 2 Fact PNG существуют в `assets/` и `base-assets/` копиях.

Именно поэтому счёт по `find *.png` даёт неправильный ответ о количестве artwork.

## 3. Все 274 Sprite по функциональным группам

Группы ниже — **наша классификация по назначению**, а не официальные папки Unity. «Иконка/эмблема» означает небольшой pictogram, control symbol, rank badge или status marker. Большие карточки, кубки, панели, фоны и промоиллюстрации в иконки не включены. Пограничные случаи можно проверить в CSV.

| # | Группа | Всего картинок | Из них иконок/эмблем | Остальных изображений |
|---:|---|---:|---:|---:|
| 1 | Игровая механика: клетки, фраза, клавиатура, подсказки | **34** | **24** | **10** |
| 2 | Иконки управления, навигации, настроек и статусов | **41** | **41** | **0** |
| 3 | Панели, фоны, рамки, кнопки и геометрические формы | **69** | **0** | **69** |
| 4 | Ранги, классы, медали, кубки и достижения | **50** | **40** | **10** |
| 5 | Магазин, валюта, реклама и предложения | **26** | **16** | **10** |
| 6 | Daily, задания, quiz, прогресс и награды | **31** | **12** | **19** |
| 7 | Бренд, промо и крупные иллюстрации | **10** | **1** | **9** |
| 8 | Свечения, лучи, частицы и декоративные эффекты | **13** | **1** | **12** |
|  | **Итого** | **274** | **135** | **139** |

### 3.1. Игровая механика — 34

24 иконки/символа и 10 базовых изображений:

- клетки: `cell_background`, `cell_frame`, `cell_select_frame`, `cell_shadow`, `cell_circle_shadow`, `cell_frame_tutorial`;
- фраза: `phrase_bg`, `phrase_bottom_shadow`;
- клавиатура: `keyboard_button_M`, `keyboard_button_T`, `keyboard_icon`, `backspace_icon`, `delete_icon`, `hide_keyboard_icon`, `keyboard_tooltip_arrow_0`;
- состояния/символы: `question`, `question_white`, `question_orange`, `checkmark`, `checkmark_2`, `Checkmark`, `Lock`, `Lock small`, `lb-edit`, `pensil_icon`;
- помощь: `Hint` в двух объектных вариантах, `Hint_d`, `Hint Sale`, `hint_icon`, `Fifty_in`, `FiftyFifty`, `bonus_hints_icon_0`, `bonus_hints_menu_icon_0`.

### 3.2. Управление и статусы — 41

Все 41 отнесены к иконкам/кнопочным символам:

- навигация: `BackButtonIcon`, `back_button_icon`, `HomeButtonIcon`, `home`, `home_icon`, `start_game_icon`, `exit_game_icon`, `restart_icon`;
- системные: `SettingsButtonIcon`, `settings_button_icon`, `StatisticButtonIcon`, `sound_icon`, `vibro_icon`, `language_icon`, `font_size_icon`, `privacy`, `terms`, `contact_support_icon`, `resore_purchases_icon`;
- действия: `play`, `Play`, `play_icon`, `Close Small`, `close_button`, `close_button_icon`, `cross_icon`, `vertical cross`, `share_icon`, `find_icon_0`;
- статусные: `Timer` ×2, `timer`, `timer_small`, `menu_timer_icon`, `menu_info_icon`, `сompleted_levels_icon`, `solved_words_icon`, `Add Token Button` ×2, `horizontal_triangle`, `tooltip_arrow`.

### 3.3. Панели и формы — 69

Это самый большой не-иконочный пласт:

- фоны: `Bg(Pic)`, `Background`, `MenuBaseBackground`, `Counter BG`, `white_main`, `pixel`;
- rounded/radius/border: `rounded_*`, `Radius *`, `Border_*`, `border_rounded_12`, `border_r40_w1_0`;
- circles/ellipses/rectangles: `Circle`, `circle126_main`, `circle_r*`, `double_circle`, `Ellipse 180`, `Rectangle*`, `Rectangle_1`, `circle_6`;
- кнопки/панели: `Button Small`, `Button Small Secondary`, `Button Small Shadow`, `Button Shadow`, `button`, `Round Button Background`, `Badge`, `Toggle`, `Toggle Bg`;
- shadows/masks/scroll: `shadow*`, `TutorShadow`, `UIMask`, `lb-mask`, `scroll_handle`, `scroll_shadow`, `Tail`.

Именно эти 69 изображений чаще всего используются как simple/sliced building blocks, а не как самостоятельные «иконки».

### 3.4. Ранги и достижения — 50

40 иконок/эмблем и 10 крупных изображений:

- 28 rank/class badges серий `J/I/H/G/F/E/D/C/B/A`, `candidate_*`, `expert`, `master`, `magister`, `senior_*`;
- `Medal_Gold_0`, `Medal_Silver_0`, `Medal_Bronze_0`, `medal`;
- `IQButtonIcon`, `theme_checkpoint`, `achieved_icon_class`, `classes_back_icon`, `classes_progress_icon`, `expert_pass_icon`, `expert_pass_icon_button_0`, `cup_expert_pass_icon_0`;
- 10 крупных: 6 trophy active/inactive, `Racing Challenge`, `classes_cup`, `IQ`, `IQ_BIG_Icon`.

### 3.5. Магазин, валюта и реклама — 26

16 иконок/символов и 10 крупных/фоновых изображений:

- shop: `shop_icon` ×2, `Shop`, `shop_coin_icon_0`, `shop_gift_0`, `shop_more_coins_0`, `shop_vertical_cross_0`;
- currency/life: `Coin` 84×84, `coin` 45×46, `Life`, `Unlim`;
- ads: `Ads`, `AD`, `ad_icon`, `no_ads_expert_pass_0`, `cross`;
- крупные: `Coin` 240×240, `Coins`, `Lives`, `Ad Sale`, `AdsButtonIcon`, `noads`, `icon Play (2)_0`, `Btn 58_3x`, `Btn 58 shadow_3x`, `Bank Background`.

### 3.6. Daily, задания, quiz, прогресс — 31

12 иконок/символов и 19 карточек/панелей/наград:

- daily status: `menu_icon_daily`, `menu_icon_daily_active`, `daily_locked_icon`, `daily_unlocked_icon`, `daily_unlock_icon`, `daily_quests_hat_0`;
- quiz: `quiz_select_icon`, `quiz_done_choose_icon`, `quiz_done_correct_icon`, `quiz_error_icon`, `quiz_progress_faile`;
- actions/progress: `Change Task`, `claime_icon_0`;
- крупные: `Daily Small` ×2, `Daily Large` ×2, `Quest Small_0`, `Quest Large_0`, `Bonus Task`, `Bonus Task Completed`, `Bonus Task Background`, `Change Task Background`, `Daily Time Completed`, `RewardTitle`, `Gift`, `education`, `progress_live`, `progressBarEnd`, `Progress Point`, `Progress Point Inner`.

### 3.7. Бренд и промо — 10

`SplashLogo`, `logo`, `map`, `border_map`, `Rate Us`, `like 1`, `tutorial_hand`, `image`, `bg_game_0`, `personal`.

Только `personal` 96×96 отнесён к иконкам; остальные — логотипы, карты, крупные промоизображения или иллюстрации.

### 3.8. Эффекты — 13

`Glow`, `Reward Glow`, `ray`, `ray_white`, `Ray`, `petal`, `Sharp`, `NegativeRounding`, `star`, `star_icon_0`, `star_icon_1`, `Loading Big` и статусный `Exclamation Mark`.

Только `Exclamation Mark` считаем иконкой. Остальные — glow/particles/decor.

## 4. Разрез по атласам

Это другой, технический разрез тех же 274 Sprite-объектов:

| Источник | Количество |
|---|---:|
| `MainAtlas` | **144** |
| Без atlas / standalone / другой bundle | **55** |
| `Classes` | **34** |
| `DailyQuest` | **28** |
| `Cross Promo Atlas` | **11** |
| `Atlas2` | **2** |
| **Итого** | **274** |

Атлас не равен функциональной группе: например, `DailyQuest` содержит также generic `Button Small`, `Coin`, `Checkmark`, `Play`, `Glow`.

## 5. Texture2D, Fact и Android resources

### 5.1. 79 Texture2D

- **5 packed atlases:** `MainAtlas`, `DailyQuest`, `Classes`, `Cross Promo Atlas`, `Atlas2`;
- **3 font/SDF atlases:** OpenSans SemiBold, Roboto Regular, TMP Placeholder Bold;
- **71 standalone/прочих texture object**, включая backgrounds, masks, UI pieces, Spine textures, confetti/firework/no-video/no-wifi и т. п.;
- 78 уникальных pixel payloads: `Rectangle.png` и `Rectangle_1.png` бинарно совпадают.

Шесть Texture2D pixel payloads также совпадают со Sprite exports: `Background`, `scroll_shadow`, `bg_game/bg_game_0`, `Tail`, `white_main`, `UISprite`. Поэтому 274 + 79 нельзя считать 353 уникальными картинками.

### 5.2. Embedded Fact

Две отдельные картинки:

- `tutorial_fact_mobile.png`;
- `tutorial_fact_table.png`.

Это tutorial Fact illustrations, не часть 274 Sprite metadata rows.

### 5.3. 998 raw raster resources в APK

| Подгруппа | Количество |
|---|---:|
| Embedded Fact images | **2** |
| Launcher/app-icon density variants (`app_icon`, `ic_launcher*`) | **28** |
| Остальные Android/SDK/ad resources | **968** |
| **Итого raw raster files** | **998** |

Отдельно в APK есть ещё 2 image-like resources: `assets/favicon.ico` и `res/raw/shape_corner.svg`; то есть всего **1 000 image-like resources**, включая ICO/SVG. В таблице выше — именно 998 common raster files (PNG/JPG/WebP/GIF/BMP).

В этих 998 файлах 948 уникальных pixel payloads. Это отдельный пласт: `mbridge`, `bigo`, `zmaticoo`, `exo`, `abc`, `applovin`, `moloco`, `monetization_ads`, density variants и т. д. Их не следует называть игровыми иконками Crostic. Ресурсы внутри `data.unity3d` в 998 не входят.

## 6. «Кодовые картинки»: что именно является runtime-рисованием

Доступного C#/Unity source project нет, поэтому количество procedural drawing methods восстановить нельзя. Но serialized prefabs позволяют посчитать engine-composed graphics в трёх главных деревьях: `GameWindow`, `MenuWindow`, `LevelsPanel`.

| Компонент | Game | Menu | Levels | Итого | Что это |
|---|---:|---:|---:|---:|---|
| Узлы | 220 | 240 | 49 | **509** | Вся serialized hierarchy |
| `Image` всего | 101 | 81 | 29 | **211** | Sprite или цветной прямоугольник |
| `Image` со sprite | 97 | 80 | 29 | **206** | Используют растровый Sprite |
| `Image` без sprite | 4 | 1 | 0 | **5** | Цветные прямоугольники без PNG |
| `TextMeshProUGUI` | 20 | 30 | 2 | **52** | Текст рендерится движком, не запечён в PNG |
| `TextMeshProUGUIWithAnimation` | 0 | 2 | 0 | **2** | Анимированный engine text |
| `RawImage` | 0 | 1 | 0 | **1** | Texture slot, не обязательно отдельный PNG |
| `SkeletonGraphic` | 2 | 0 | 0 | **2** | Spine runtime animation |
| `Gradient` | 1 | 1 | 0 | **2** | Программный/компонентный gradient |
| `NonDrawingGraphic` | 9 | 13 | 0 | **22** | Невидимые raycast areas, **не картинки** |

**Итог по code-drawn:** отдельных PNG/JPG, «нарисованных кодом», среди исходных файлов нет — это ожидаемо. В трёх главных prefab trees ближайшие к ним элементы: **5 solid-color Images, 54 TMP text components, 2 Gradients, 2 Spine views и 1 RawImage**. Они являются runtime/engine visuals, а не дополнительными файлами изображений. `NonDrawingGraphic` в визуальный счёт не включаются.

Отдельно существуют **23 Spine data files** (`.skel` + `.atlas`). Они создают анимации при воспроизведении, но не являются набором pre-rendered картинок. Точное количество generated meshes/particles/frames без запуска Unity profiler не определяется.

## 7. Сколько спрайтов реально задействовано

В `asset-inventory.csv` direct-use map:

- **44 из 274** Sprite metadata rows имеют `usage_count > 0`;
- на них приходится **150 documented placements**;
- **230** не имеют direct-use записи.

Это не значит, что 230 гарантированно мёртвые: доступны только часть prefab trees, а Unity может назначать sprites динамически. Но это значит, что **нельзя считать все 274 спрайта одновременно видимыми в игре**. Большая часть инвентаря — состояния, alternative art, promo/SDK-related content или assets других окон.

## 8. Связь с нашим текущим проектом

Наш runtime после BP-04A/BP-07 использует **18 PNG**, а не 274:

- 14 ключей реально preload-ятся;
- 4 (`question`, `question_orange`, `checkmark`, `StatisticButtonIcon`) есть в allowlist/manifest, но не preload-ятся;
- фон, панели, кнопки, cells, keyboard actions, toggles, scrollbars, masks и modal layers в основном строятся Phaser Graphics/Text.

Следовательно, правильная стратегия — не переносить 274 reference sprites, а сохранить небольшую собственную систему: group 03 заменить собственными vector/9-slice shapes, group 01/02 — небольшим собственным набором state icons, group 04–08 добавлять только при реальном продуктовом scope.

## 9. Ограничения

- Группы и пометка icon/emblem — наша классификация; спорные границы (например, большой badge против иллюстрации) зафиксированы в CSV.
- Editable C#/Unity project отсутствует, поэтому полный procedural drawing census и runtime-generated meshes/particles не проверены.
- Direct-use counts ограничены доступными prefab trees; динамические sprite assignments и server-driven content неизвестны.
- Лицензия всех 274 reference sprites остаётся `reference-only-unverified`; этот census не разрешает копирование в runtime.
- Для проверки всех файлов Google Drive не потребовался: исходный XAPK и производные уже присутствуют локально в `reference/`.