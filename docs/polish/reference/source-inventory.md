# R1. Инвентарь источников и границы доказательств

Дата: 08.12.2026. Машиночитаемая версия: `source-inventory.json`.
Статус: **COMPLETE WITH EXPLICIT UNKNOWNS**. Отдельный исходный C#/Unity-проект, production CSV и production-каталог уровней не найдены среди доступных материалов.

## 1. Идентичность референса

| Поле | Подтверждённое значение | Evidence |
|---|---|---|
| Package | `com.severex.cross.word.puzzle.logic` | `reference/apk/AndroidManifest.pretty.xml` |
| Приложение | Crostic | package/metadata, ранее проверенный XAPK |
| Version | `7.5.0` / versionCode `75046` | `AndroidManifest.pretty.xml`: `versionName="7.5.0"` |
| Платформа | Unity, `UnityPlayerActivity` | manifest, `data.unity3d` export |
| SDK | min 29, target 36 | `AndroidManifest.pretty.xml`; это авторитетнее ошибочного старого `manifest-report.json` |
| Видео | 1220×2712, 24.0865 fps, 8106 кадров, 336.537 с | `reference/video-metadata.json` |

## 2. Источники, размеры и SHA-256

Происхождение: пользовательский архив Google Drive `Cross`; XAPK собран из двух уже предоставленных частей. Это evidence-only материалы, а не runtime allowlist.

| Источник | Байт | SHA-256 | Роль |
|---|---:|---|---|
| `reference/com.severex.cross.word.puzzle.logic_75046.xapk` | 108242698 | `a9c9c6faafc49ef2c24e1bd2898a20af75b3f3147f9a414929eede27f99a8853` | Исходный контейнер |
| `reference/apk/com.severex.cross.word.puzzle.logic-75046.apk` | 85599786 | `3e1aa874eff5d6e9c1de67698b702605fddb8ab1d51bbbf62139f1075f7cb588` | Base APK, Unity data/metadata |
| `reference/apk/config.arm64_v8a-75046.apk` | 34285856 | `1137790813c617da23778ad37d435e51937bb1140336d377e6489c11249b0af1` | ARM64 split |
| `reference/apk/config.armeabi_v7a-75046.apk` | 32180566 | `7c7d6a2ec10d5bb73bf84591682df7180d53d84ad074a0418d9d3ca197acaa21` | ARMv7 split |
| `reference/reference-gameplay.mp4` | 181189419 | `afc33bc7c1b5db391072f73555cda56b43dba6103c07a8b72f4ad8ef6fd4554a` | Видео фактических состояний |
| `reference/apk/tutorial-content-ru.json` | 609 | `40eb189fed88d0e55716df8dea4ca91c15033cd4f5479de957b9bd153ce50ee8` | Единственный подтверждённый локальный RU tutorial fixture |

Полный список Unity-объектов и text assets находится в `source-inventory.json`, `reference/apk/unity-asset-inventory.json`, `reference/apk/textasset-inventory.json`.

## 3. Что действительно доступно

- Base/split APK и XAPK; manifest, IL2CPP metadata/strings, native libraries как evidence.
- Unity export `assets/bin/Data/data.unity3d`: 25 187 объектов; 7 241 MonoBehaviour, 3 166 RectTransform, 274 Sprite metadata row, 79 Texture2D, 17 AudioClip.
- `reference/research/game-tree.json`, `menu-tree.json`, `levels-tree.json` и derived anatomy/style exports.
- 29 TextAsset, включая Spine atlas/skel и служебные конфиги; 851 запись RU localization.
- `tutorial-content-ru.json`; `reference/apk/localization-ru.json`.
- Видео, 20 именованных stable-state frames, контактные листы 5/10 с, full-resolution OCR.
- Уже извлечённые PNG: 274 metadata rows; полный inventory в `asset-inventory.csv`.
- Наш текущий код, 13 пазлов, tests и accepted browser evidence на baseline `7282f33`.

## 4. Чего нет и что нельзя реконструировать

| Отсутствует | Следствие |
|---|---|
| Исходный C#/Unity-проект, сцены и prefabs в редактируемом виде | Нельзя утверждать восстановление method bodies, формул, RNG, validator, экономики или точного CanvasScaler |
| Production CSV / исходная таблица уровней | `schema-mapping.csv` — только proposed mapping, не «извлечённая схема Crostic» |
| Production level catalog / ответы сервера | Доступный tutorial нельзя выдавать за весь каталог; сетевой контент не воспроизводится |
| Лицензии/договоры на extracted assets и текущие audio | Право публикации не доказано; наличие файла в `reference/` не меняет provenance |
| Live VK/OK cabinets, реальные устройства, moderation/legal approval | Такие проверки остаются `BLOCKED/UNVERIFIED`, а не `PASS` |

## 5. Правила использования

1. `observed` — непосредственно видно в видео или сериализованном export; `inferred` — наша интерпретация; `unknown` — по доступным данным не восстанавливается.
2. Reference PNG/MP4/APK/atlas/native binaries не добавляются в runtime/dist. Evidence-кадры хранятся отдельно.
3. Имена классов `LevelData`, `QuestionData`, `ReactLevelData`, `PersistLevel` и поля из metadata доказывают только наличие типов/имён. Они не доказывают схему нашего JSON или production CSV.
4. Текущая механика остаётся замороженной. Reference-анализ не разрешает менять symbol map, validator, progression, save schema, rewards или tutorial source.
5. Старые документы `GAME_SPEC.md`/`TASKS.md`, где указан нейтральный бренд `Word Cross`, считаются историческими: решение владельца от 08.12.2026 задаёт **«Кейворд: кроссворды и цитаты»**.