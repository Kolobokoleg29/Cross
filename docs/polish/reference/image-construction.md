# R5. Построение изображений и план собственной замены

Дата: 08.12.2026. Полный каталог 274 Sprite metadata rows: `asset-inventory.csv`; source PNG: локальный ignored extraction cache `reference/research/all-sprites/` (не добавляется в Git по правилу раздела 3 плана). Это **reference-only-unverified**. `used_in` в CSV описывает prefab референса, а не разрешает использование у нас.

## 1. Как изображения собраны в референсе

1. **UI — композиция, не полноэкранные картинки.** Sprite назначается на `Image` внутри RectTransform; поверх него лежат TMP text, icons, shadows, masks и layout groups.
2. **Alpha/pivot:** почти все значимые UI sprites — RGBA с alpha min 0; `Bg(Pic)` 1024×1024 без alpha. Базовый pivot обычно `(0.5, 0.5)`; pivot некоторых number containers отличается и должен учитываться при раскладке.
3. **Sliced sprites:** border берётся только из serialized `Sprite.border`, а не из имени `rounded_16`. Image type `1` (sliced), `preserve_aspect=0`; scale контролируется RectTransform/ppu multiplier.
4. **Простые иконки:** `type=0` (simple), нередко `preserve_aspect=1`; они не должны непропорционально растягиваться.
5. **Cells:** background, frame, selected frame, shadow, question/lock, number и checkmark — отдельные слои. Это позволяет менять состояния без перерисовки всей клетки.
6. **Atlases:** `MainAtlas`, `DailyQuest`, `Cross Promo Atlas` и standalone textures; `.atlas` TextAssets для Spine (`size`, `bounds`, `offsets`, `rotate`) относятся к animation pipeline, а не к нашему игровому JSON.
7. **Background:** `Bg(Pic)` + цветной overlay; не обязательно тащить исходный фон.

## 2. Значимые reference sprites

Размеры в source pixels; border порядок `left/bottom/right/top`.

| Роль | Sprite / source size | Border | Alpha | Конструкция / replacement rule |
|---|---|---|---|---|
| Background | `Bg(Pic)` 1024×1024 | 0 | нет | simple full-bleed + overlay; заменить собственным фоном/градиентом, не копировать изображение |
| Menu panel | `MenuBaseBackground` 108×108 | 54×54×54×54 | да | sliced rounded panel; собственный 9-slice или vector round rect |
| Main rounded panels | `rounded_12` 126×126; `rounded_16` 126×126 | 62 each | да | sliced; создать собственные corner radii/border, не переносить pixels |
| Circle | `Circle` 132×132 | 66 each | да | sliced circle/background; собственный vector circle |
| Phrase panel | `phrase_bg` 192×144 | 87/71/87/72 | да | sliced, 2 prefab use; own panel with clean corners |
| Phrase bottom | `phrase_bottom_shadow` 192×90 | 87/44/87/45 | да | separate shadow layer; can replace by own subtle shadow/vector |
| Cell base | `cell_background` 66×72 | 0 | да | simple layer + tint; own base, centered pivot |
| Cell frame | `cell_frame` 66×72 | 0 | да | simple overlay; own border shape |
| Selected frame | `cell_select_frame` 66×72 | 0 | да | simple overlay; own selection frame |
| Tutorial frame | `cell_frame_tutorial` 66×72 | 33/36/33/36 | да | serialized border; own tutorial accent if needed |
| Cell shadow | `cell_shadow` 90×96 | 0 | да | separate shadow; own shadow or graphics |
| Keyboard M | `keyboard_button_M` 36×36 | 18 all | да | sliced key cap; own scalable cap |
| Keyboard T | `keyboard_button_T` 72×75 | 25/25/25/28 | да | sliced special key cap; own cap; no need to preserve odd source size |
| Home | `home_icon` 66×66; `home` 96×96 | 0 | да | simple preserve-aspect icon; own home glyph |
| Back | `BackButtonIcon` 72×72 | 0 | да | simple icon; own back glyph |
| Settings | `settings_button_icon` 54×12; `SettingsButtonIcon` 72×72 in other export | 0 | да | metadata has variants; our runtime uses only one key, create one own icon |
| Play | `play_icon` 48×48 | 0 | да | simple; own play glyph |
| Coin | `Coin` variants 84/240 px | 0 | да | simple preserve aspect; own currency icon, no value copied |
| Hints | `Hint` variants 126/240, `hint_icon` 48×66 | 0 | да | simple; one own hint glyph |
| Review | `StatisticButtonIcon` 84×84 | 0 | да | simple; own review/check glyph |
| 50/50 | `FiftyFifty` 126×126 | 0 | да | simple; own text/vector badge |
| Lock | `Lock` 48×48, `Lock small` 72×72 | 0 | да | simple; own lock shape; double lock remains composition |
| Questions | `question` / `question_white` 30×45; `question_orange` 30×45 | 0 | да | simple tall glyph; own `?`/`??` shapes |
| Check | `checkmark` 48×36 | 0 | да | simple; own check glyph |
| Keyboard utility | `backspace_icon` 73×54; `delete_icon` 96×96; `hide_keyboard_icon` 57×58 | 0 | да | simple; choose one own consistent set |
| Small buttons | `Button Small` / Secondary 96×84 | 48/0/48/0 | да | horizontal 9-slice; own button background |

## 3. Наш runtime: точный baseline

- `public/assets/crossword/manifest.json` содержит **34** image entries. У каждой `source=reference/apk/selected-assets/...`, `licenseStatus=reference-only-unverified`; SHA-256 всех 34 runtime PNG совпали с manifest.
- `runtime-asset-inventory.csv` фиксирует 42 runtime entries: 34 images, 6 audio, 2 DejaVu fonts; размеры, hashes, preload/direct-use и действие. Из 34 image keys **16 не имеют прямого source-use** и являются кандидатами на удаление; это не отменяет проверку косвенных ключей перед implementation. Суммарный размер 34 images: **134 838 bytes**.
- `src/data/crossword-assets.js` образует runtime allowlist; Vite копирует только allowlisted images + fonts + audio. Остальной `public/` в dist не публикуется.
- Preload фактически запрашивает подмножество manifest; `StatisticButtonIcon`, `question`, `question_orange`, `checkmark`, `cell_frame_tutorial`, `phrase_bottom_shadow`, `Border_r48_w3_0`, `cross_icon` и часть других ключей не входят в `OPTIONAL_ASSETS`. Их наличие в manifest **не доказывает**, что они видны в игре. `runtime-asset-inventory.csv` отдельно маркирует preloaded без direct-use: такие файлы не нужно заменять «на всякий случай» — сначала удалить.
- Audio: `bgm_theme.ogg` и пять WAV. Точных SHA-256 совпадений с indexed reference audio не найдено, но происхождение/лицензия в проекте не документированы: статус `UNKNOWN`, не «собственные».
- Fonts: DejaVuSans regular/bold с `DEJAVU-LICENSE.txt`; происхождение/лицензия документированы лучше, но должны попасть в итоговый provenance manifest.

## 4. Bounded replacement strategy

| Действие | Критерий |
|---|---|
| Удалить неиспользуемые ключи из runtime allowlist/manifest | Только после проверки source/test; не оставлять мёртвый reference bundle «на всякий случай» |
| Заменить используемые raster assets | Собственные PNG/SVG/WebP либо собственные Phaser/vector drawings; никаких extracted pixels/переименования |
| Сохранить размеры/anchors/hit areas | Visual size может отличаться, но layout, touch и state не должны регрессировать |
| Сохранить state layers | Base/frame/caret/lock/correct/wrong/check остаются различимыми; sprite tint не должен делать текст нечитаемым |
| Оптимизировать | Удалить full atlas, oversized unused images, binary bundles; размеры/hash записать в `asset-provenance.json` |
| Fallback | Missing optional image даёт контролируемый vector/text fallback без чёрного экрана |
| Audio | Подтвердить происхождение или заменить собственными/лицензированными SFX/music; loudness/длительность сохранить в разумных пределах |

**Запрещено:** копировать reference sprites в `public/`, называть их «собственными», использовать atlas целиком, сохранять `reference-only-unverified` в release candidate. Замена — отдельная implementation task BP-04, сейчас файлы не меняются.