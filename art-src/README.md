# Собственные исходники графики

Это независимые SVG-исходники «Кейворда», а не экспорт Crostic. В каждом файле
фон отсутствует: прозрачность является свойством исходника. Не добавляйте
полноэкранный `<rect>` или `background` в SVG.

## Стиль

- сетка 64×64 для иконок, 160×120 для spot illustrations;
- не менее 4 единиц безопасного поля;
- округлые caps/joins, толстая читаемая силуэтная форма;
- основные цвета: `#285b94`, `#2d68b7`, `#244568`, `#2f8c70`, `#f4bd4f`, `#e69b38`;
- сначала проверять силуэт при 24–32 CSS px, затем добавлять одну деталь;
- не обводить reference pixels и не повторять уникальные детали чужих иллюстраций.

## Экспорт

```bash
npm run art:export
# При запущенном dev-сервере (по умолчанию http://127.0.0.1:3009):
npm run art:runtime-evidence
```

Скрипт растеризует SVG через Chromium canvas без заливки фона, экспортирует
PNG 128/256 для иконок и 320 px для иллюстраций, проверяет alpha=0 в углах и
создаёт контактный лист на белом, тёмном, синем и checkerboard-фонах.

- `art-export/` — собственные PNG с alpha, включая `art-export/runtime/`;
- `art-src/runtime-map.json` — соответствие runtime key → SVG source и ширина;
- `public/assets/crossword/` — 22 runtime PNG; `manifest.json` содержит
  `licenseStatus=project-created`, размеры, SHA-256 исходника и PNG;
- `docs/polish/evidence/visual-audit/owned-art-prototype/` — прозрачность и
  отсутствие бинарных совпадений с reference;
- `docs/polish/evidence/visual-audit/owned-art-runtime/` — браузерные
  скриншоты Home/Game/Fact и проверка загрузки всех runtime keys.

Широкие панели и кнопки используют 9-slice, а не растянутый обычный PNG.
