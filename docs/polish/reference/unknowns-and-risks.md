# R9. Неизвестные, противоречия и риски

Дата: 08.12.2026. Baseline: `7282f33`. Этот документ отделяет **доказанные факты** от `inferred`/`unknown` и определяет, что действительно блокирует bounded polish. Наличие неизвестного само по себе не разрешает расширять scope.

## 1. Статус R1–R9

| ID | Артефакт | Статус | Главная граница |
|---|---|---|---|
| R1 | `source-inventory.md/json` | COMPLETE WITH EXPLICIT UNKNOWNS | Есть APK/video/extracted data; нет source project/CSV/prod catalog |
| R2 | `timeline.md`, `frames-index.json`, 20 frames, contact sheets | COMPLETE WITH EXPLICIT UNKNOWNS | Нет чистого Boot/Home; не все transient states изолированы |
| R3 | `screen-anatomy.md/json` + `game/menu/levels-anatomy.json` | COMPLETE WITH EXPLICIT UNKNOWNS | Prefab hierarchy observed; runtime logic/transitions not recovered |
| R4 | `visual-system.md`, `measurements.csv`, `game/menu/levels-styles.json` | COMPLETE WITH EXPLICIT UNKNOWNS | U/V/CSS units separated; exact font/CanvasScaler unknown |
| R5 | `image-construction.md`, `asset-inventory.csv`, `runtime-asset-inventory.csv` | COMPLETE WITH EXPLICIT UNKNOWNS | Construction observed; publication rights not proven |
| R6 | `code-data-conventions.md`, `schema-mapping.csv` | COMPLETE WITH EXPLICIT UNKNOWNS | Tutorial mapping observed/inferred; production schema/CSV unknown |
| R7 | `gap-analysis.md`, `current/`, `comparison-*.jpg` | COMPLETE WITH EXPLICIT UNKNOWNS | Several states derived from code; missing before-state must be captured pre-edit |
| R8 | `../POLISH_BACKLOG.md` | READY FOR OWNER REVIEW | Implementation not authorized |
| R9 | `unknowns-and-risks.md` | COMPLETE | External live/device/legal gates remain separate |

## 2. Что нельзя восстановить доступными материалами

| Unknown | Почему это неизвестно | Что делаем / не делаем |
|---|---|---|
| Исходный C#/Unity-проект, method bodies, validators, RNG, server formulas | IL2CPP/native metadata не является исходником; editable scenes/prefabs отсутствуют | Не заявляем reverse engineering; frozen behavior остаётся нашим accepted model |
| Production CSV, encoding, delimiter, escaping, relation tables, importer | В доступных TextAssets/Unity exports production CSV не найден | `schema-mapping.csv` = observed/inferred/proposed, не «схема Crostic»; converter OUT |
| Production level catalog, server responses, remote config semantics | Нет server/project/live capture | Не воспроизводим Crostic backend; 13 наших пазлов остаются источником истины |
| `tutorial.trailing` и числовой ключ `1` | Нет producer code/schema | Карантин; не влияет на runtime/content |
| Точный CanvasScaler, reference breakpoints, safe-area formula | Prefab показывает компоненты, но не полный runtime scaler | Используем наши measured breakpoints/tests, не называем их reference values |
| Точный TMP font family/license/line metrics | Есть font paths/IDs и TMP values, но font identity/license не подтверждены | Не копируем шрифт; DejaVu остаётся с лицензией |
| Точные pressed/wrong/disabled transitions, reveal timing, all lock variants | Stable 5/10-second frames не покрывают все промежуточные состояния | Не выдумываем reference animations; используем accepted guards + non-color cues |
| Чистый Boot/Home на видео | Запись начинается внутри tutorial | Home иерархия берётся из prefab; отсутствие кадра явно отмечено |
| Полный hint/review/50-50/rewarded flow | Не все состояния попали в запись | Сохраняем accepted local semantics; live ads отдельно BLOCKED |
| Legal rights на Crostic sprites, logo, audio, tutorial/text | Файлы/APK доступны, но договоры/лицензии отсутствуют | Reference-only evidence; runtime replacement required; legal approval external |
| Происхождение текущих 6 audio files | SHA не совпали с indexed reference audio, но это не доказывает authorship | `UNKNOWN`; document license or replace |
| Official VK/OK analytics methods, limits, cabinet behavior | Нет live cabinets и подтверждённой текущей документации | Adapter boundary/mocks; не выдумываем API, live `BLOCKED` |
| Реальные Android/iOS/Safari safe areas, audio, memory/thermal/FPS | Emulation не равна устройству | Closed Web local evidence only; real-device gate separate |
| Store/trademark clearance для названия | Решение владельца фиксирует имя, но не заменяет юридическую проверку | Название в scope; clearance перед публичным релизом |

## 3. Противоречия и их разрешение

| Противоречие | Авторитетный источник / решение |
|---|---|
| `manifest-report.json` содержит extractor errors вместо version/SDK | Использовать `AndroidManifest.pretty.xml`: version `7.5.0`, code `75046`, minSdk 29, targetSdk 36. Старый report не цитируется как факт по этим полям |
| Исторические заметки могли описывать ролик как 10:51 | Фактические metadata: 336.537 s, 1220×2712, 24.0865 fps, 8106 frames. R2 использует 336.537 s |
| Evidence frames имеют 1220×2712 и 540×960 | Исходные video coordinates всегда 1220×2712; `frames-index.json` отдельно хранит `videoResolution` и `evidenceResolution`. Нельзя переносить пиксели 540×960 в source-pixel rules |
| `layout-derived-metrics.json` v1 считал Fact CTA 56 logical как фактическую zone | v2 исправлено: `drawButton` применяет `logicalTouchTarget`; CTA ≥44 CSS px и не является gap. Requested и actual zone теперь разделены |
| Наличие `question`, `checkmark` и других keys в manifest создаёт впечатление, что они видны | Manifest не равен preload/use. `runtime-asset-inventory.csv` разделяет manifest, preload, direct use и fallback |
| `path_id` в `asset-inventory.csv` не уникален | Path ID scoped to Unity asset file; дубликаты не ошибка. Для identity использовать bundle/path_id/name/size/hash, а не один числовой ID |
| Название `rounded_16` выглядит как доказательство border 16 | Используется только serialized `Sprite.border`; 69 rows имеют borders, остальные не получают inferred 9-slice |
| Reference APK содержит много ad/analytics SDKs | Не переносим их endpoints/SDK/permissions в продукт; accepted architecture остаётся local-first + platform adapter |
| `completion` tutorial содержит слово «Кейворд» | Это не production schema/бренд-инструкция; название продукта отдельно подтверждено владельцем |
| Reference Start Button/daily/shop имеют функции, которых нет в нашем scope | Наличие в Crostic не создаёт задачу; reference hierarchy используется только как design evidence |

## 4. Risk register

| Risk | Вероятность / impact | Mitigation / stop trigger |
|---|---|---|
| Typography fixes overflow quote/clue/modal | Высокая / высокий | BP-01 и BP-07 связаны; pagination/scroll, stress fixtures, screenshots. Stop if full text becomes inaccessible |
| Answer hit-area fix breaks paging/selection | Средняя / высокий | Named-zone overlap checks, first/last/long-cell taps, model semantics unchanged. Stop on double input or wrong cell |
| Reference assets accidentally remain in dist | Средняя / release-blocking | BP-04A/B, source/status/hash scan, provenance review. Stop on any `reference-only-unverified` or extracted hash |
| «Замена» оказывается переименованием/копией reference pixels | Средняя / legal high | Document author/source/license and creation method; reviewer compares hashes and visual provenance. Unknown license = BLOCKED |
| Removing unused assets breaks dynamic icon/state | Средняя / средний | Direct/indirect usage review and all-state browser test; fallback required |
| Audio replacement changes accepted audio behavior | Средняя / средний | Preserve keys/timing/settings/visibility; listening + regression tests |
| Analytics leaks answer/quote/PII or duplicates completion | Средняя / release-blocking | Param allowlist, sanitizer tests, idempotency, transaction-after-success. Stop on any sensitive payload or duplicate |
| Analytics network becomes boot/gameplay dependency | Низкая–средняя / высокий | Fire-and-forget/catch/timeout, offline tests, in-memory Web buffer. Stop on unhandled rejection/input delay |
| Invented VK/OK analytics API fails moderation/live | Средняя / высокий | No exact live call without official confirmation; mocks labeled. Live remains BLOCKED |
| Service-worker bump serves mixed old/new assets | Средняя / высокий | Version cache, clean old prefix, warm all allowlisted assets, online→offline reload. Stop on mixed shell or stale reference manifest |
| Scope expands to T-211/T-213/payments/30 levels | Средняя / высокий | R8 deferred list; any new mechanic requires separate owner-approved task |
| Baseline evidence missing for edited state | Средняя / средний | Capture before changing each state; derived metrics explicitly are not screenshot proof |
| Desktop/WebKit emulation is presented as real-device/Safari proof | Средняя / средний | Label engine/emulation, separate BLOCKED/UNVERIFIED device rows |
| Orientation/resize assumes static boot-time layout | Средняя / средний | Portrait is target; landscape only no-white-screen smoke. Full re-layout/orientation support is OUT unless separately assigned |
| Long-term maintenance: analysis scripts drift from runtime | Низкая / средний | Scripts retain baseline hash/method; regenerate during BP-08 and record commit/command |
| Historical docs confuse future worker about brand/scope | Средняя / средний | `docs/polish/*` and 08.12 decisions are authoritative for this stage; historical review logs are immutable evidence |

## 5. External gates, которые нельзя закрыть этим этапом

1. **Live VK/OK:** cabinets, app IDs/origins, official analytics/ads APIs, real SDK callbacks, moderation.
2. **Real devices:** Android/iOS actual Chrome/Safari, notch/gesture areas, audio focus, background/foreground, memory/thermal/FPS.
3. **Legal/store:** asset/audio licenses, tutorial/content rights, trademark/store clearance, privacy policy/consent as applicable.
4. **Public release:** 30-puzzle pack, content/legal QA, store materials, live-service checks and staged rollout.
5. **Monetization:** payment server/restore/leaderboards/live ads. Rewarded approval не отменяет confirmed-callback contract.

## 6. Что не блокирует подготовку, но блокирует соответствующую приёмку

- Before screenshots для 430 game, 596 answer cells, expanded clue и long modal — снять **до** первых runtime edits; иначе BP-01/02/07 evidence неполно.
- Exact own-asset production route — выбрать при BP-04B; provenance unknowns закрываются до BP-08 GO.
- Official analytics transport — не блокирует local/mock G7, но блокирует любой live-analytics claim.
- Любое расхождение между derived metrics и rendered browser zones — browser evidence имеет приоритет; metrics и gap analysis обновляются до implementation.

## 7. Явные non-goals как защита от ложных выводов

- Не восстанавливать production CSV/C#/сервер Crostic.
- Не добавлять функции только потому, что они видны в reference video/prefab.
- Не менять 13 puzzles, rewards, locks/50-50 guards, save schema, tutorial source или Fact next/final/replay behavior.
- Не копировать reference images/fonts/audio/atlases/endpoints/ad SDK.
- Не называть `observed` то, что получено OCR без проверки кадра; не называть `PASS` mock/live/device проверки.
- Не требовать pixel-perfect: результат оценивается по читаемости, работающим состояниям, bounded scope и closed-Web evidence.