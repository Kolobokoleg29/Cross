# Источники и права пилота

Рабочий реестр: `content-src/pilot-rights-registry.json`.
Проверка: `npm run audit:pilot`, автоматически входит в `npm run verify`.

## Текущий статус

- Источник: `project-original`, тип `project-authored`.
- Все 20 цитат, 121 вопрос, 20 фактов и completion text заявлены как original project text.
- Скопированные сетки, OCR, внешние цитаты, чужие базы вопросов и URL в runtime-контенте отсутствуют.
- Коммерческое основание: `allowed-by-project-authorship`.
- `editorialStatus` всех карточек: `agent-reviewed`.
- `humanApproval` всех карточек: **`pending`**. Агентская вычитка не приравнивается к человеческой или юридической приёмке.

Реестр offline-only: runtime `src/data/crossword-content.json` не получает review/license metadata. Для production у каждого пазла уже есть короткий source stamp; детальные сведения остаются в content-src.

## Политика для внешних цитат и вопросов

Разрешение использовать формат типовых сканвордов **не является лицензией** на чужие сетки, подборки или тексты. Для любого внешнего материала до добавления в production требуется:

1. Отдельный source record: стабильный `id`, `kind`, точный `url`.
2. `rightsBasis`: почему конкретный текст можно использовать.
3. `license` / `permission` и проверяемое `licenseEvidence` (локальный путь к документу, договору, скриншоту или архивной копии условий).
4. `attribution`: требуемая автором/лицензией атрибуция.
5. `commercialUse`: одно из `allowed-by-license`, `allowed-by-permission`, `public-domain`.
6. `verifiedAt`, ответственный человек, при необходимости `expiresAt`/территория/платформы.
7. Человеческий `humanApproval: approved` для каждой карточки, использующей внешний источник.

Автоматический аудит намеренно блокирует внешний источник без URL, evidence или attribution, а также любой `kind != project-authored`, пока human approval не равен `approved`.

## Минимальный шаблон внешнего source record

```json
{
  "id": "external-example-001",
  "kind": "licensed-external",
  "url": "https://example.org/exact-source",
  "rightsBasis": "Конкретное основание использования именно этого текста.",
  "commercialUse": "allowed-by-license",
  "license": "точное название и версия лицензии",
  "licenseEvidence": "docs/review/rights/external-example-001-license.pdf",
  "attribution": "точная строка атрибуции",
  "verifiedAt": "YYYY-MM-DD",
  "verifiedBy": "имя ответственного человека",
  "externalTextCopied": true
}
```

Этот шаблон — схема для будущей работы, **не источник и не разрешение**. До появления реального evidence внешний текст в production запрещён.

## Что нельзя делать

- Нельзя маркировать скопированный текст как `project-authored`.
- Нельзя использовать общий факт «сканворды разрешены» как замену лицензии на конкретную цитату.
- Нельзя переносить `agent-reviewed` в `human-approved` без реального решения человека.
- Нельзя добавлять URL, тексты лицензий, персональные данные или evidence в runtime payload.
