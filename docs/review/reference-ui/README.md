# DEV UI Lab — референсные спрайты

Локальная витрина для проверки 77 неарекламных UI-элементов из приложенного APK.

- URL: `http://localhost:3000/?uiLab=1`
- Источник: `reference/apk/selected-assets/` (отслеживаемый whitelist).
- Реклама исключена: `Ads.png`, `AdsButtonIcon.png`, `ad_icon.png`; также не используются `AD.png`, `noads.png`, `no_video.png`.
- Нижняя баннерная область не переносится в игровой UI.
- Production allowlist (`src/data/crossword-assets.js` и `src/data/reference-assets.js`) не изменён.

Витрина доступна только при `import.meta.env.DEV`. Это ограничение намеренное: лицензия extracted assets — `reference-only-unverified`. Для публичного релиза нужен отдельный legal review и замена на собственные/лицензированные ресурсы.

## Управление

- Категории переключают набор карточек.
- Колесо мыши, перетаскивание, стрелки, PageUp/PageDown, Home/End прокручивают каталог.
- «В игру» возвращает на Home.
- На каждой карточке указаны исходное имя и размер PNG.

## Проверка

```bash
npx vitest run tests/reference-ui-lab.test.js
npm run dev
# открыть http://localhost:3000/?uiLab=1
```

Снимок витрины: `ui-lab-preview.png`.
