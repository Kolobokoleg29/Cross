# R3. Композиция экранов, иерархия и состояния

Дата: 08.12.2026. Единицы: Unity design pixels для prefab (`measurements.csv`) и source pixels 1220×2712 для video. Эти системы **не смешиваются**. Машиночитаемые деревья: `screen-anatomy.json`, `game-anatomy.json`, `menu-anatomy.json`, `levels-anatomy.json`.

## 1. Общая оболочка

**Observed (prefab):** корневой экран содержит `ColoredBackground` (`Bg(Pic)` + голубой color/gradient overlay), затем `Content → Safe Area → Banner Area`. `SafeAreaResizer` и `BannerAreaResizer` показывают, что safe area и рекламная зона учитывались отдельно.

**Inferred for our product:** сохраняем светлый фон, центральную колонку и явные слои `background → panels → controls → modal/blocker`. Не копируем рекламную разметку Crostic: у нас banner/interstitial не входят в этот pass.

## 2. Home / Menu

Evidence: `reference/research/menu-tree.json`, `reference/research/levels-tree.json`, `menu-anatomy.json`, `levels-anatomy.json`; video t=70 для daily competition.

### Иерархия (observed prefab)

1. `ColoredBackground`.
2. `Content/Safe Area/Banner Area/Top Panel` — валюта/настройки/верхние badges.
3. `MainContainer/Body` — темы/дневные цели/дополнительные входы.
4. `Down Panel/PanelWithShopAndButtons` — shop, hints, no-ads.
5. `Down Panel/ButtonsConatiner/Start Button` — главный CTA; `Title=Start game`, `Description=Level 1`.
6. `LevelsPanel` существует отдельно; в сериализованном состоянии `active=false`. Внутри: `CompletedLevelsTitle`, `CompletedLevelsCount`, `BoxesPanel` 2×2.

### Композиция (observed design px)

- Start Button растянут по ширине родителя, высота `168`; Title `60`, Description `42`, icon `30×48`, pivot center.
- Верхние круглые controls обычно `108×108`, icon `72×72`; hit/visual background может быть больше icon.
- LevelsPanel `975×942`; grid `568×568`, два столбца; `LevelElement` `234×234`; spacing `234`; locked/unlocked/completed — три взаимоисключающих child groups.
- Locked: светлый blue-gray фон + white frame + lock icon; Unlocked: тёплый светлый фон + daily-unlocked icon; Completed: синий фон + checkmark.

### Состояния

| Элемент | Observed | Unknown / не переносим автоматически |
|---|---|---|
| Start | normal prefab; video t=70 содержит start/daily state | Точный pressed/disabled transition не измерен |
| Level tile | locked, unlocked, completed groups в prefab | Полная логика unlock/daily не восстановлена |
| Валюта/Hints/Shop/No Ads | отдельные кнопки/badges; `Add(Disabled from 7.4)` бывает inactive | Покупки/restore/leaderboards остаются OUT |
| Modal/utility | settings/statistics/shop trees и video | Daily quests, Expert Pass, quiz/classes не входят в polish |

**Design takeaway (inferred):** главный CTA должен быть визуально главным, показывать действие и контекст выбранного уровня; вторичные daily/stats/shop не должны конкурировать с ним.

## 3. Game

Evidence: `reference/research/game-tree.json`, `game-anatomy.json`, `measurements.csv`; video t=0/10/30/40/110/150/200/270/330; `comparison-game.jpg`.

### Иерархия (observed prefab)

1. Background.
2. Safe Area / Banner Area.
3. `GameTopPanel`:
   - left `HomeButton` (`home_icon`);
   - center `CoinsPanel` (`Coin`, value, inactive add);
   - right `SettingGameButton` (`SettingsButtonIcon`);
   - `CHEAT_BUTTON` присутствует, но `active=false`; **никогда не переносить**.
4. `MainWrapper/Content`:
   - `TitleContainer/Title`;
   - `Phrase/BG` + `ViewportForBig/Content` + `Word/WordLetter`;
   - quote letters: `LetterContainer`, `Shadow`, `QuestionIcon`, `Letter`, `WordNumberContainer`, checkmark;
   - `FakePhraseOffset` и `ScrollElement*Preset` для разных размеров/прокрутки.
5. `Keyboard`:
   - `keyboardTooltip`, `Booster Panel Base`, `Special Ads`, `KeyboardLetterView`;
   - `KeyboardButtonsOffset` сохраняет место под системную/экранную клавиатуру.
6. `HintEffect` с Spine/HintAnimation — `active=false` в prefab.

### Композиция (observed design px)

- `GameTopPanel` height `132`; Home/Settings visual targets `108×108`, icons `72×72`; CoinsPanel height `96`, Coin `84`, value font `48`.
- `MainWrapper/Content` anchored stretch; `Title` height `60`, font `45`; `Phrase/BG` height расширяется на `7` относительно родителя; `phrase_bg` используется как scalable panel.
- `WordLetter` `66×72`; letter font `52`; numeric code font около `33–34` в prefab styles; number container `54×54`, shadow/check layers. Это design units, не наши CSS px.
- Quote/phrase имеет scroll/preset ветки; не все строки обязаны помещаться одним фиксированным размером.
- Keyboard key sprites имеют serialized borders; `keyboard_button_M` 36×36 border 18, `keyboard_button_T` 72×75 borders 25/25/25/28. Наличие border не означает, что любой sprite растягивается без проверки.

### Состояния

| Элемент | Observed | Unknown / правило для нашего pass |
|---|---|---|
| Quote cell | скрытая буква/номер, revealed letter, shadow/frame/check layers | Точная анимация reveal не восстанавливается; наша модель не меняется |
| Answer cell | normal, question/lock, complete/check слои | Wrong/pressed colors нельзя надёжно назначить по JPEG; используем наши accepted states + non-color cues |
| Keyboard | normal sprite, tooltip, hide/delete/enter-related elements | Pressed/disabled visual variants не считаются полностью подтверждёнными |
| Locks | `WordLetterLock`, `CircleLock`, `QuestionIcon`, double-lock related trees | Guards/locks semantics остаются замороженными |
| Hint/50-50/Review | booster panel и localization keys | Не расширяем acquisition/рекламу; сохраняем accepted behavior |
| Modal | Blocker/панели в secondary windows | Игровой ввод обязан блокироваться; невидимые слои недопустимы |

## 4. Fact / Win

Evidence: video t=190/195, `reference/research/win-tree.txt`, accepted current `current/fact-*`.

**Observed:** отдельный completion state с поздравлением, интересным фактом, вопросами/ответами, прокруткой и CTA продолжения. В reference нет основания менять наши accepted `Fact heading / next / final / replay reward 0`.

**Inferred for polish:** CTA всегда доступен вне scroll area; длинный факт и Q/A читаются без наложения на CTA; награда показывается один раз. Текущая реализация уже имеет отдельную scroll zone, mask и bottom CTA — это совпадение, а не gap.

## 5. Settings / Statistics / Tutorial

- Settings video t=90 и `settings-tree.txt`: набор toggles/actions; у нас остаются только принятые sound/music/reduced motion, без добавления language/privacy/support как новых функций.
- Statistics video t=80 и `statistics-tree.txt`: вторичный информационный экран; текущие локальные stats сохраняются.
- Tutorial video t=0/10/20 и `tutorial-tree.txt`: пошаговая подсказка поверх реального поля; наш tutorial source/content заморожен.

## 6. Критические переходы

| Переход | Reference evidence | Наш обязательный инвариант |
|---|---|---|
| Home → Game | Start/daily states + prefab | Только unlocked puzzle; resume/attempt без потери |
| Game → Fact/Win | t=190 | Completion и награда ровно один раз |
| Fact → Next/Home | t=190/195, next labels | Next by accepted order; final → Home; replay reward 0 |
| Game/Home → Settings/Stats/Shop | prefab/video | Modal блокирует underlying input; close восстанавливает state |
| Background/foreground | Не представлен в reference | Наш accepted save/audio/visibility contract важнее догадок |