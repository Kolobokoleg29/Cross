# T-210 / R-030 — финальная коррекция T-209 harness

Работай в текущей worker-ветке `arena/b13eadef-cross` поверх опубликованного HEAD `d6c63a483d60f081e217f0a38b96b3b7aa4b10cd`. Product correction принята по функциональности; осталась test-only совместимость T-209 regression harness. T-211 не начинай.

Контролёр подтвердил:

- `npm ci`, `npm run verify`: **161/161**, validator **13/87**, все builds/isolation PASS;
- T-210 browser на 360×640, 390×844 и 390×844 DPR2: все Home utility controls реально нажимаются, topmost верный, overlap/clipping нет, targets ≥44 CSS px, daily input/persistence и shop purchase/reload PASS, errors пустые;
- T-212 offline, Web/VK/OK/Yandex smoke и 20 transitions PASS;
- daily completion/replay isolation и прежние T-210 unit checks PASS.

## Оставшаяся проблема

`scripts/t209-browser-evidence.mjs` в двух местах использует старую фиксированную координату первой строки Home:

- строка около 316: `await clickLogical(page, 305, 365);`
- строка около 436: `await clickLogical(page, 305, 365); await clickLogical(page, 305, h - 76); await waitPuzzle(page, 'tutorial_ru');`

После responsive layout строка tutorial находится на `y=440` при 390×844 и `y=450` при 360×640. Поэтому исходный harness падает на ожидании `tutorial_ru`. Это не product failure: контролёр заменил оба нажатия на named target и полный T-209 прошёл.

## Обязательное изменение

1. Замени оба fixed `y=365` нажатия на существующий named-target helper:

```js
await tapNamed(page, 'home-level:tutorial_ru', 'CrosswordHomeScene');
```

На строке около 436 сохрани последующие primary action и `waitPuzzle(page, 'tutorial_ru')`. Не удаляй и не ослабляй assertions replay reward `0`, next puzzle/order, exact `Поздравляем!`, screenshots, final no-next и остальные проверки. Не заменяй сценарий прямым вызовом `scene.openGame()` или подменой repository.

2. Проверь, нет ли других fixed Home-list coordinates, которые стали невалидны после `createHomeLayout`. Primary action (`h - 76`) и Fact next (`h - 60`) менять не требуется без новых evidence.

3. Обнови correction report/evidence: укажи test-only harness fix. Браузерный PASS не заявляй, если твой sandbox снова не смог запустить Chromium; контролёр повторит полный T-209 независимо.

4. Повтори `npm ci`/`npm run verify`, `git diff --check`; product source не меняй без необходимости. Сохрани обычную историю, без amend/reset/rebase/force-push, сделай обычный push `origin arena/b13eadef-cross` и укажи новый report HEAD.

T-211, payments/SKU/leaderboards, daily calendar и live-ad claims не добавляй. PR #2 не мерджи.