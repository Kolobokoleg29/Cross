# GAME_SPEC — ТЗ на воспроизведение Crostic/Cross

Версия 2.0, 07.12.2026. Контролёр: Arena Agent. Исполнитель: worker `arena/b13eadef-cross`. Основание: `REFERENCE_ANALYSIS.md` и проверенные материалы `reference/`.

Этот документ отделяет **факты референса** от **наших проектных решений**. Всё, что не доказано роликом/APK, должно быть конфигурируемым и не называться «точным повторением».

## 1. Цель

Превратить текущую «Экспедицию Ребусов» в портретную игру **декодирования цитаты**: игрок отвечает на вопросы, вводит слова, открывает буквы цитаты по числовому коду, решает пазл, читает интересный факт и переходит дальше.

Сохранить:

- Phaser 3 + Vite;
- существующий платформенный слой `src/platform/`;
- сборки `web`, `vk`, `ok`, `yandex`, `all`;
- offline-first запуск, platform-isolated saves;
- рабочий rewarded/interstitial flow через `PlatformManager`;
- путь к VK/OK монетизации.

Убрать из основного пользовательского пути WordWheel, колесо букв, старую карту/кампанию, сундуки и ребусную победу. Legacy может оставаться в репозитории, но не должен загружаться/показываться в новом flow.

### Не цель

- Подключение к `api.severex.io` или любому production API референса.
- Копирование Unity/IL2CPP/Google Play/Qonversion/mediation SDK.
- Утверждение, что в APK есть 20 готовых уровней. Их там нет.
- Поддельный online-лидерборд, fake rewarded или fake social success.
- Точное воспроизведение неизвестных серверных формул, цен и retention-настроек.

## 2. Факты, на которых строится механика

1. Ответ на вопрос — слово, вводимое экранной кириллической клавиатурой.
2. У букв ответа есть числовые индексы; эти индексы кодируют буквы общей цитаты.
3. Один символ цитаты ссылается на конкретную букву одного или нескольких ответов. Повторяющаяся буква должна быть согласована.
4. Завершённый пазл открывает интересный факт и список «Вопросы и ответы».
5. Есть четыре типа вопросов: definition, synonym, antonym, compose.
6. Есть подсказки, проверка ошибок, 50/50, замки букв/индексов, жизни, темы, ежедневные режимы, соревнование, магазин, quiz/classes/leaderboard/Expert Pass.

Пункты 1–5 — P0. Пункт 6 разбивается по этапам; online-функции не имитируются.

## 3. Проектные решения, которых нет в референсе

Эти решения нужны для автономной VK/OK-версии; их нельзя описывать как факты Crostic:

- Бренд: **«Кейворд: кроссворды и цитаты»**; короткое имя в игровых экранах — **«Кейворд»**.
- Дизайн-канва **610×1356** (половина 1220×2712) с Phaser `FIT`, autoCenter и portrait-only оболочкой. Это пропорции видео, а не известное внутреннее разрешение Unity Canvas.
- Авторский/лицензированный пакет: точный tutorial из APK + минимум 12 самостоятельных пазлов на P0. Полный контент референса недоступен локально.
- Стартовый инвентарь: 0 монет, 3 подсказки, 1 проверка, 0 × 50/50.
- Награда за первый новый уровень: `level.reward`, по умолчанию 10 монет; replay — 0. Это наш баланс, а не измеренная награда референса.
- Три жизни и восстановление 1/20 минут — только если включены в P1 через конфиг. В P0 уровень можно пройти без жизней.
- Ежедневный календарь, цена подсказки, бонусы и ad cooldown задаются нашей конфигурацией, а не числами из OCR.

## 4. Архитектура

### 4.1 Обязательные границы

- Сцены не обращаются напрямую к `YaGames`, `VK Bridge`, `FAPI` или `localStorage`.
- Игровая модель — чистый JS без Phaser, DOM, SDK и сетевых вызовов.
- Контент загружается из локального versioned JSON; runtime-генерация ответов запрещена.
- Все сохранения идут через существующий `StorageAdapter`/репозиторий с platform prefix. Новый cross profile — отдельный агрегат `cross:save:v1`; старые `EconomyRepository`/`ProgressRepository`/`game_economy` не являются источником cross state и не изменяются.
- Новый профиль начинается с 0 монет, 3 hints, 1 review. Наличие 100 legacy-монет не переносится в cross profile.
- `platform.saveData()` сохраняет legacy cloud-модель и не считается сохранением cross state. P0 обязан честно сохранять cross state локально; cross-cloud sync добавляется только после отдельной conflict/merge политики.
- Ошибка SDK, сети, отдельного asset или storage не должна приводить к белому экрану.
- Единый transaction layer для валюты/инвентаря/наград. Запрещены независимые копии баланса в сценах.

### 4.2 Рекомендуемые модули

```text
src/
  data/crossword-content.json          # tutorial + authored puzzles
  data/crossword-economy.json          # наш конфиг цен/наград/лимитов
  data/crossword-assets.js             # whitelist extracted/original assets
  game/QuotePuzzleModel.js             # код, ответы, цитата, ввод, locks
  game/QuoteContentValidator.js        # проверка контента без Phaser
  game/HintService.js                  # hint/review/50-50
  game/ProgressionModel.js             # unlock/replay/reward
  game/EconomyService.js               # идемпотентные транзакции
  repositories/CrosswordProgressRepository.js
  scenes/CrosswordBootScene.js
  scenes/CrosswordHomeScene.js
  scenes/CrosswordGameScene.js
  scenes/CrosswordFactScene.js
  ui/QuoteView.js
  ui/AnswerRowsView.js
  ui/CyrillicKeyboard.js
  ui/CrosswordTopBar.js
  ui/CrosswordModals.js
scripts/
  validate-crossword-content.mjs
tests/
  quote-puzzle-model.test.js
  progression.test.js
  content-validator.test.js
```

Имена можно уточнять, но модель/UI/платформа/экономика должны оставаться разделёнными. Старые Boot/Preload/Menu/Game/Map не регистрируются в новом flow; безопасные идеи инициализации переносятся в `CrosswordBootScene`/`CrosswordPreloadScene`.

Тестовая инфраструктура: `vitest` (совместимый с Vite 5) как devDependency, `npm test` и `npm run test:watch`; `"type": "module"` в `package.json`. Модель и validator тестируются без браузера/Phaser. Детали baseline — `PROJECT_AUDIT.md`.

## 5. Контракт контента

### 5.1 Нормализованный пазл

```json
{
  "id": "tutorial_ru",
  "schemaVersion": 1,
  "topicId": "tutorial",
  "topicTitle": "Обучение",
  "mode": "definition",
  "title": "Первый пазл",
  "answers": [
    {
      "id": "a1",
      "type": "definition",
      "clue": "Раздел книги",
      "answer": "ГЛАВА",
      "symbols": [1, 2, 3, 4, 3],
      "locks": []
    }
  ],
  "quoteCells": [
    {"symbol": 5},
    {"symbol": 7},
    {"symbol": 3},
    {"fixed": " "}
  ],
  "fact": {
    "title": "Правила игры",
    "text": "Вы освоили правила игры! Поздравляем с решением вашего первого Кейворда!",
    "image": "tutorial_fact_mobile",
    "source": "embedded tutorial"
  },
  "completionText": "Вы освоили правила игры! Поздравляем с решением вашего первого Кейворда!",
  "reward": {"coins": 0},
  "livesMode": "off"
}
```

`quoteCells` в примере сокращены; production tutorial обязан содержать всю цитату `ПРАВИЛА ИГРЫ` и все четыре ответа с согласованными `symbols`.

### 5.2 Семантика

- `answer`: uppercase `А-Я`; `Ё` нормализуется в `Е` на импорте и при вводе. Дефисы/пробелы, если разрешены контентом, являются `fixed` и не требуют нажатия.
- `symbols[i]`: числовой код i-й буквы ответа. Одинаковый код обязан означать одинаковую букву во всём пазле.
- `quoteCells[].symbol`: код, который раскрывается после правильного ввода соответствующей буквы ответа.
- `quoteCells[].fixed`: пробел, знак препинания, тире или уже открытый символ.
- `quoteCells[].line`: необязательный 0-based номер строки; если не задан, UI может переносить по ширине. Значения line не должны убывать.
- `type`: `definition | synonym | antonym | compose`; `standard` при импорте нормализуется в `definition`.
- `composeGroups`: для compose, например `["ИНОВ", "РДАГ"]`; объединённый multiset букв обязан совпадать с ответом.
- `locks`: `{letterIndex, kind: "single|double|question|doubleQuestion"}`.
- `reward.coins`: неотрицательное целое; значение по умолчанию 10 берётся из нашего economy config. Для `tutorial_ru` явно 0.
- `completionText`: необязательная строка экрана завершения. Для tutorial обязана точно совпадать с `completion` из `tutorial-content-ru.json`.
- `fact.source`: происхождение/пометка `original`; нельзя выдавать выдуманный факт за проверенную цитату.

### 5.3 Обязательная валидация

CLI должен падать, если:

- id пазла/ответа/символа дублируется или отсутствует;
- ответ пуст, содержит запрещённые символы или не совпадает с длиной `symbols`;
- один код используется для разных букв, или одна буква получает разные коды;
- quote ссылается на неизвестный код, либо код ответа не имеет ни одного вхождения в quote (если это не разрешено явным `allowUnusedSymbols` для dev fixture);
- правильное заполнение не восстанавливает `fact`/цитату;
- compose-группы не совпадают с буквами ответа;
- double lock стоит на краю ответа, где невозможно выполнить «буквы с обеих сторон»;
- tutorial отличается от подтверждённого русского источника;
- production-пазл не имеет корректного `fact.source`;
- в runtime JSON попали внешние URL, исполняемые поля, ответы в открытых debug-полях или пустые вопросы.

Валидатор строит граф `код → буква → все вхождения в ответах/цитате` и проверяет двустороннюю согласованность. Для каждого пазла должен существовать автоматический autoplay: заполнить все ответы → все quote cells совпали → пазл завершён.

## 6. Чистая модель `QuotePuzzleModel`

### 6.0 Запрет на выдуманные сканворды

**Указание владельца от 07.12.2026:**

- Не придумывать сканворды, классические перекрёстные сетки, пересечения слов или дополнительные правила сверх этой спецификации. Игровая механика остаётся quote-decoding: ответы связаны с цитатой числовыми кодами, а не пересечениями.
- Открытые интернет-источники разрешено использовать как референс при необходимости, в том числе для подготовки собственного контента. Источник, дата обращения и условия использования фиксируются; общедоступность страницы не означает public domain. Копирование чужих пазлов/текстов без явного разрешения запрещено.
- Если правило не подтверждено `GAME_SPEC.md`, `REFERENCE_ANALYSIS.md`, tutorial или открытым референсом, worker не додумывает его, а задаёт вопрос контролёру.

### 6.1 Состояние

- puzzle definition и symbol map;
- `entries[answerId][letterIndex]`: expected letter, entered letter, `revealed`, `locked`, `correct`;
- `selectedAnswerId`, `selectedLetterIndex`;
- `mistakes`, `hintsUsed`, `reviewsUsed`, `fiftyFiftyAppliedByAnswer`;
- `quoteCells`: revealed/locked/fixed state;
- `completedAnswers`, `levelComplete`, `elapsedMs`.

### 6.2 Операции

```text
selectAnswer(answerId)
selectCell(answerId, letterIndex)
inputLetter(letter)
backspace()
revealSelectedCell() / revealCell(answerId, letterIndex)
review()
applyFiftyFifty(answerId)
oncePerPuzzle()
serialize() / restore(snapshot)
```

Результат операции возвращает `{changedCells, changedQuoteCells, completedAnswers, levelComplete, errors, lockedCells}`. UI не должен самостоятельно решать, открылась ли цитата или замок.

### 6.3 Точные правила ввода

1. При выборе ответа каретка становится на первую доступную незаполненную букву.
2. Введённая буква записывается в текущую editable-ячейку. Revealed/locked ячейки нельзя перезаписать.
3. Пересечения слов отсутствуют: обновляется только выбранный ответ и связанные с его буквой символы цитаты.
4. Если введённая буква правильная, соответствующие позиции цитаты открываются. Если неправильная, ответ/клавиша получают error state, цитата не открывается.
5. Каретка переходит к следующей editable пустой букве. В конце ответа выбирается следующий незавершённый ответ; если его нет — режим проверки завершения.
6. Повторный ввод по выбранной заполненной ячейке заменяет пользовательскую букву.
7. Backspace очищает текущую editable-ячейку; если она пуста, переходит к предыдущей editable и очищает её.
8. Правильный ответ считается завершённым только когда все позиции правильные. Ошибочный, но полностью заполненный ответ можно исправить; повторно сжигать ресурс за это нельзя.
9. Пазл завершён, когда все ответы правильные и все quote symbols раскрыты. Награда начисляется после этого атомарно, до анимации.
10. При restart сбрасывается только текущая попытка, не валюта/завершённые уровни/daily state.

### 6.4 Замки

- `single`: скрытая буква/код. Открывается, когда соседняя ячейка содержит правильную букву.
- `double`: требует правильные буквы с обеих сторон.
- `question`: скрывает ячейку и её числовой индекс; условие открытия — как у single.
- `doubleQuestion`: скрывает ячейку и индекс; требует правильные буквы с обеих сторон.
- Состояние unlock сохраняется в attempt. Открытый замок не закрывается при исправлении других букв.
- Если соседняя буква ошибочна, замок остаётся закрытым.
- Для доступности locked-ячейка имеет замок/рамку, а не только затемнение.

### 6.5 Hint / review / 50-50

- Hint раскрывает ровно одну правильную editable-букву выбранного ответа; если её нет — первую доступную в порядке контента. Отмечает `revealed`, не даёт права стереть букву.
- Последняя раскрытая буква завершает ответ и при необходимости весь пазл.
- Hint/50-50/review при нулевом инвентаре открывают acquisition modal; баланс не уходит в минус.
- Review потребляет 1 проверку и проверяет весь пазл:
  - ошибки: `Некоторые слова некорректны`, все неправильные позиции явно подсвечены;
  - чисто: `Проверка завершена`, `Все верно! Так держать!`.
- Повторный review после изменения поля — отдельное использование. Повторный клик/двойной tap не списывает дважды.
- 50/50 применяется к выбранному ответу один раз, отключает только клавиши, буквы которых точно не входят в ответ; сохраняет все обязательные буквы. Состояние переживает refresh.

## 7. UI/UX

### 7.1 Boot/Preload

- Наш логотип, индикатор загрузки, без SEVEREX/Crostic/Figgerit branding.
- Обязательные local assets загружаются до Home. Опциональная картинка/звук при ошибке дают fallback, а не блокируют вход.
- После первого пользовательского жеста разблокируется audio.
- Offline/SDK denied не показывают бесконечный loader.

### 7.2 Home / текущий пазл

P0 Home содержит только реально работающие элементы:

- верхняя панель: монеты, подсказки, проверки, настройки;
- текущая тема и название пазла;
- иллюстрация факта/темы;
- основная кнопка `Играть`/`Продолжить`;
- прогресс `решено N из M` по нашему пакету;
- магазин и статистика, если реализованы;
- leaderboard/daily competition — только в соответствующем P1/P2, без фиктивных кнопок успеха.

В ролике карта тем не показана, поэтому не нужно выдумывать обязательную карту с `20` узлами. Допустим компактный список тем/пазлов с locked/completed состояниями.

### 7.3 Игровой экран

Обязательные зоны:

1. **Top bar**: назад, тема, баланс/инвентарь, hint/review actions.
2. **Quote panel**: строки цитаты. Закрытая буква отображает числовой код; открытая — букву. Fixed пробелы/знаки сохраняются.
3. **Answer rows**: вопрос, клетки ответа и маленькие индексы. Активный ответ визуально выделен, активная буква имеет caret/рамку.
4. **Clue panel**: `Вопрос:` для definition/synonym/antonym; `Загадка:` для compose. Длинный текст — 2–3 строки с раскрытием по tap.
5. **Cyrillic keyboard**: ЙЦУКЕН, backspace, enter/next, hide keyboard. Состояния normal/pressed/correct/wrong/disabled/locked.
6. **Hint/review controls**: отдельные понятные кнопки со счётчиками; нулевой счётчик ведёт в магазин/rewarded, а не в бесплатное списание.
7. **Banner area** не резервируется для нашего UI. Реклама управляется только platform layer и не должна перекрывать клавиатуру.

### 7.4 Fact/complete

- Заголовок `Поздравляем!`, награда, тема/пазл, CTA `Далее` или `Продолжить`.
- Текст интересного факта и `Вопросы и ответы`.
- Для конца темы — `Следующая тема`, если следующая реально существует; иначе `К списку пазлов`.
- Replay не показывает повторную награду. Кнопка «Повторить» запускает чистую попытку без фарма.
- Win animation не должна дважды начислять валюту или перескакивать через два уровня.

### 7.5 Адаптивность/доступность

- Проверять 360×640, 390×844, 596×1280 и desktop portrait frame; canvas FIT, без растяжения.
- Touch target не менее 48 CSS px; safe-area учитывается вне игрового поля.
- Ошибка дублируется рамкой/иконкой, не только красным цветом.
- `prefers-reduced-motion` сокращает tween.
- На desktop: мышь + physical keyboard mapping ЙЦУКЕН/Latin equivalents. При открытом modal keyboard input отключён.
- Тексты не должны попадать под клавиатуру/CTA; длинные clues доступны полностью.

## 8. Контентный пакет

### P0 минимум

- `tutorial_ru`: точные 4 вопроса, цитата `правила игры`, сообщение из APK; награда tutorial = 0 (наше решение).
- 12 дополнительных пазлов, authored/licensed (T-206B):
  - 4 definition;
  - 3 synonym;
  - 3 antonym;
  - 2 compose;
  - минимум 3 темы; в каждой 4–10 ответов и осмысленная цитата/факт.
- Каждый пазл имеет source metadata, уникальный id, стабильный order, reward и schemaVersion.
- Все пазлы проходят validator и model autoplay. Простых fixtures недостаточно: production content должен быть играбелен offline.
- Вопросы/факты проходят редакторскую проверку: нет оскорблений, случайных словарных слов, битой кодировки и двусмысленных «синонимов/антонимов».

### P1

- Расширение до 40+ пазлов, отдельные daily/books/packs.
- Импорт внешних authored JSON, но не сервер референса.
- Daily выбирает локальный пазл по дате и работает offline.

### Запрещено

- Генерировать случайные ответы из `public/assets/dictionary` во время игры.
- Выдавать 12 authored пазлов за контент Crostic.
- Использовать OCR-цитаты как production-факты без ручной проверки.
- Тащить в Git полный extracted bundle. Только whitelist runtime assets.

## 9. Прогресс, сохранения, экономика

### 9.1 Save schema

```text
<platform>:cross:save:v1 = {
  schemaVersion: 1,
  coins: 0,
  inventory: {hints: 3, reviews: 1, fiftyFifty: 0},
  unlocked: {topicId: true},
  completed: {puzzleId: {completedAt, bestMistakes, rewardClaimed, bestTimeMs}},
  currentPuzzleByTopic: {topicId: puzzleId},
  attempts: {puzzleId: {cells, quote, locks, selected, mistakes, fiftyFifty, elapsedMs, updatedAt}},
  lives: {count, updatedAt, mode},
  daily: {lastClaimDate, streak, claimedDates, freeHintAt},
  stats: {solvedWords, mistakes, hintsUsed, reviewsUsed, levelsCompleted, totalTimeMs},
  settings: {sound, music, locale, oneHand, fontSize, reducedMotion},
  processedOperations: {operationId: result}
}
```

- Атомарная запись, debounce 200–500 мс после хода, `visibilitychange`, `pagehide`, back, modal close.
- Restore точной попытки, включая quote/revealed/locks/50-50/current selection.
- Completed replay не получает reward повторно. После victory attempt не должен восстановиться как незавершённый.
- Legacy `game_economy`, `game_progress`, daily и Yandex saves не удаляются и не интерпретируются как crossword save.
- Cross settings являются источником истины для новой игры. В T-209 `SoundManager` подключается к ним через adapter/events; legacy `game_settings` не управляет cross settings напрямую.
- `processedOperations` хранит ограниченный журнал idempotency keys для rewarded/purchase/claim; записи старше retention можно удалять только если повтор операции невозможен по бизнес-правилам.
- `platform.saveData()` не является механизмом сохранения cross state. Cross-cloud sync не объявляется работающим, пока отдельно не реализован и не принят.
- Corrupt JSON: backup/default без белого экрана. Quota exception: in-memory продолжение + лог.
- Поведение двух вкладок задокументировать; JSON не должен повреждаться (version/write guard или предупреждение).

### 9.2 Экономика v1 — наша конфигурация

| Операция | Правило |
|---|---|
| Первый проход нового пазла | `reward.coins`, default 10 |
| Replay | 0 |
| Hint | Сначала inventory; при 0 — shop/rewarded |
| Review | Сначала inventory; при 0 — shop/rewarded |
| 50/50 | Inventory; при 0 — shop/rewarded |
| Shop | Цены/лимиты в `crossword-economy.json`; transaction проверяет funds и начисляет inventory |
| Rewarded | Только confirmed callback; close/fail/unavailable не дают награды |
| IAP | Существующие platform paths; VK/OK purchases disabled до T-103 |
| No Ads | Отдельный entitlement, не отключает добровольный rewarded |

Начальные цены должен предложить worker в конфиге и обосновать балансом первых 12 пазлов. В коде нельзя оставлять OCR-числа `319,00`, `44 100`, `44 999` как внутриигровые цены.

### 9.3 Жизни (P1)

- Если `livesMode: "on"`: 3 жизни, максимум 3, 1 жизнь за ошибочно завершённый ответ, dedup `attemptId + answerId`.
- Regen 1/20 минут по timestamp, не по количеству timer ticks.
- При 0 блокируется редактирование, но Home/настройки/магазин доступны.
- Restore за rewarded только после подтверждения. Точные значения референса неизвестны.

## 10. State machine

```text
Boot/Preload
  -> Home
  -> LoadingPuzzle
  -> Intro/Tutorial (first use)
  -> SelectingAnswer
  -> EnteringLetters
  -> Reviewing/Hint/FiftyFifty (modal)
  -> AnswerCompleted
  -> PuzzleCompleted (atomic reward)
  -> Fact/Win
  -> NextPuzzle | Home

Backgrounded -> save + pause audio
NoLives (P1) -> restore modal | Home
SDK/Storage/Asset failure -> fallback, never block core model
```

- Все input handlers отключаются при открытом modal.
- Переход между сценами снимает listeners/timers/tweens.
- Double click `next`, `claim`, `buy`, `win` не меняет состояние дважды.

## 11. Ассеты и звук

- Прототип может использовать whitelist из `reference/apk/selected-assets/`: cells, phrase backgrounds, keyboard, hint/review/lock/coins/buttons. Все пути централизуются в `crossword-assets.js`.
- Каждый файл получает provenance `{sourcePath,pathId,sha256,licenseStatus}`. Для публичного релиза `licenseStatus` должен быть `owned|licensed|approved`.
- Не использовать старые wood/wheel assets в новом UI.
- Не использовать Cross/Crostic/SEVEREX logo/name как наш бренд.
- Обязательные изображения оптимизируются; initial images ≤15 MB, audio ≤5 MB. Темы lazy-load.
- Для P0 достаточно собственных 6–10 коротких SFX: tap, correct, incorrect, word complete, hint, review, win, reward, button. Музыка отдельным toggle.
- Reference AudioClip не считать извлечёнными: в наличии только inventory; автоматическое декодирование не удалось. Использовать собственные звуки или отдельную задачу extraction.

## 12. Платформы, аналитика, монетизация

### Платформы

- Все вызовы через `PlatformManager`: init, storage, rewarded, interstitial, purchases, share/leaderboard при наличии.
- Web fallback обязан работать без SDK. VK/OK live-container проверяется отдельно после HTTPS/cabinets.
- Никаких browser calls к localhost в VK/OK; только относительные/platform-approved URLs.
- VK/OK purchases disabled до T-103; не показывать активную кнопку без backend.

### Analytics

Через существующий `AnalyticsManager`, без падения offline:

```text
cross_puzzle_start {puzzleId, topicId, mode, attempt}
cross_answer_complete {puzzleId, answerId, type, mistakes, hinted}
cross_puzzle_complete {puzzleId, durationSec, mistakes, hintsUsed, reviewsUsed, reward}
cross_puzzle_fail {puzzleId, reason}
cross_hint_use {kind, source}
cross_review_use {result}
cross_shop_open {placement}
cross_purchase {itemId, currency, result}
cross_daily_claim {day, rewardType}
```

Не отправлять ответы, цитаты, персональные данные или полный save в аналитику.

### Реклама

- Rewarded hint/review/life/x2 — только по явному действию пользователя и после confirmed reward.
- Interstitial — только между пазлами; первый показ не раньше настраиваемого уровня, cooldown не менее 120 с, никогда поверх ввода.
- Частота/места в P1 задаются `crossword-economy.json`; это наш конфиг, не частота референса.
- При adblock/offline игра остаётся полностью playable, без вечного spinner.

## 13. Этапы поставки

```text
T-201 evidence/schema/tutorial/validator
  -> T-202 portrait shell
  -> T-203 QuotePuzzleModel + tests
  -> T-204 quote/answers/keyboard UI
  -> T-205 save/resume/economy transactions
  -> T-206A four modes + tutorial runtime
  -> T-206B authored content pack (можно параллельно после T-201)
  -> T-207 helps/locks
  -> T-208 Home/progression/fact/reward
  -> T-209 visual/audio/responsive
  -> T-210 daily/stats/shop (P1)
  -> T-211 lives/one-hand/free hint/quests (P1)
  -> T-212 platform regression/release hardening
T-213 Expert Pass/online features only after T-103 and backend decisions
```

Одна задача — один worker commit; контролёр проверяет diff и runtime, пишет `REVIEW_LOG.md`, затем назначает следующую. P0: T-201…T-209 + core T-212. P1 не должен блокировать первый offline playable.

## 14. Definition of Done

- Все P0 acceptance IDs в `ACCEPTANCE.md` имеют независимые доказательства.
- `npm test`, `npm run validate:levels`, `npm run build:all` проходят.
- Tutorial и все authored пазлы решаются автоматически и вручную; 4 режима реально доступны.
- В основном flow нет WordWheel/MapScene/rebus UI.
- Offline refresh, resume, lock/hint/review/reward/double tap проверены.
- Web/VK/OK/Yandex сборки не ломают PlatformManager; live VK/OK/Yandex iframe либо пройдены, либо явно `BLOCKED`.
- Нет APK/MP4/RAR/native SDK/секретов в Git/dist; нет production calls к референсу.
- Документация фиксирует authored content, неизвестные правила, asset/license status и known gaps.
- Worker не пишет «готово» без commit SHA, команд проверки, скриншотов/видео и отчёта.

## 15. Явные запреты

- Не создавать `convert-reference-levels.mjs`, читающий несуществующие `reference/apk/streaming-assets/levels/*.json`.
- Не требовать 161 слово/18 фраз из старого черновика: этих данных нет.
- Не вводить crossing-word occupancy как обязательную механику.
- Не называть `319,00` или OCR-числа подтверждённой внутриигровой экономикой.
- Не ставить `+10`, `3 lives`, `20 levels` как факты референса.
- Не копировать чужой бренд/медиа в публичный релиз без legal approval.
- Не подключаться к чужому API и не обходить авторизацию.
- Не оставлять старые сцены в активном flow и не имитировать online/rewarded/IAP успех.