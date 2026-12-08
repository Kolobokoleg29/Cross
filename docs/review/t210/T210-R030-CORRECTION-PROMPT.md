# T-210 / R-030 — коррекция Home utility controls

Работай в текущей worker-ветке `arena/b13eadef-cross` поверх опубликованного report HEAD `6025f05bdef6c403b0e8a63a33859d5e126af847`. Это коррекция T-210, не T-211. Не переходи на `main`, не мерджи PR #2 и не мерджи самостоятельно в control.

Контролёр проверил `npm ci`, `npm run verify` (**155/155**, validator **13/87**, четыре builds/isolation PASS), daily completion/replay isolation, T-209 full browser regression, T-212 offline/platform и 20 transitions. Эти части сейчас не требуют переделки. Блокируют приёмку только layout/hit targets трёх новых Home controls и недостаточно строгий browser runner.

## Обязательные исправления

1. **Устрани пересечение hit areas.** Сейчас `home-daily`, `home-stats`, `home-shop` имеют bounds `y=302..358`, а первая строка `home-level:tutorial_ru` — `y=327..403`. Реальный center tap дал:
   - 360×640: daily не открывается, statistics не открывается, shop не открывается;
   - 390×844: daily не открывается; statistics/shop открылись, но пересечение остаётся дефектом.
   Worker runner завершился timeout на `home-daily`. Размести controls так, чтобы на поддерживаемых logical heights 1084–1356 они не пересекались со списком, pager, hero, primary action и другими interactive targets. Не ограничивайся изменением z-order/depth поверх перекрывающего списка.

2. **Увеличь touch targets.** Сейчас зоны высотой 56 logical units дают только **33.049 CSS px при 360×640** и **35.803 CSS px при 390×844**. Все три controls должны иметь фактические interactive bounds не менее **44×44 CSS px** на 360×640, 390×844 и 390×844 DPR2. Используй существующие `logicalTouchTarget`/responsive conventions, а не фиксированные 56 units.

3. **Усиль `scripts/t210-browser-evidence.mjs`.** Новый runner должен падать на текущем дефекте, а не только искать Zone по имени. Для каждого viewport:
   - измерь фактические CSS bounds всех Home utility targets и потребуй ≥44 CSS px;
   - проверь отсутствие overlap с любыми другими interactive zones и выхода за canvas;
   - построй список hit-test/topmost targets в центре кнопки и докажи, что pointer получает именно нужный control, а не `home-level:*`;
   - реальными pointer taps открой daily, statistics и shop; закрой statistics/shop;
   - на 360×640 обязательно проверь, что все три controls реально открываются, а не только существуют;
   - выполни реальную покупку за монеты с последующей проверкой coins/inventory и reload persistence;
   - проверь daily state после reload, ноль page/console/failed-request/HTTP errors и сохрани screenshots/JSON.

4. **Добавь regression coverage**, которая не позволит вернуть fixed 56-unit targets или overlapping layout. Не ослабляй существующие T-206…T-212 тесты.

## Повторная проверка

- `npm ci`, `npm run verify`, `git diff --check`;
- focused T-210 browser runner на 360×640, 390×844 и 390×844 DPR2;
- T-209/T-212 regressions, затронутые Home layout;
- докажи daily/statistics/shop pointer opening, target sizes/no-overlap, shop transaction/reload persistence;
- обнови worker report и положи новые correction logs/JSON/screenshots отдельно от исходных handoff evidence.

Сохрани обычную историю: новые correction commits, без amend опубликованных commits, reset, rebase и force-push. Выполни обычный `git push origin arena/b13eadef-cross`. В финальном сообщении укажи `BASE_SHA=6025f05bdef6c403b0e8a63a33859d5e126af847`, correction implementation SHA и новый final report HEAD.

T-211 lives/regen/quests/free timer/one-hand, payments/SKU/leaderboards, daily calendar и live-ad claims не добавляй. Live VK/OK/Yandex playback остаётся `BLOCKED`, если нет live environment.