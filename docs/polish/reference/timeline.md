# R2. Проверенный таймлайн референса

Дата: 08.12.2026. Источник: `reference/reference-gameplay.mp4`. Машиночитаемый индекс: `frames-index.json`; кадры: `frames/`. Контактные листы: `contact-sheet-5s.jpg`, `contact-sheet-10s.jpg`.

**Важно:** запись длится 336.537 с, а не 10:51. Ролик начинается уже внутри tutorial; чистый Boot/Home в видео не показан. Состав Home/Menu восстанавливается отдельно из prefab export, а не приписывается несуществующему кадру.

| Время | Кадр | Состояние и доказанное наблюдение | Confidence |
|---:|---|---|---|
| 0 c | `tutorial-intro-t0000.jpg` | Tutorial: числовые коды, четыре clue/answer, цитата и экранная ЙЦУКЕН-клавиатура; баланс монет вверху | observed |
| 10 c | `tutorial-guidance-t0010.jpg` | Tutorial guidance поверх игрового поля; видна связь вводимых букв и quote cells | observed |
| 20 c | `tutorial-complete-t0020.jpg` | Завершение tutorial, Q/A breakdown, CTA продолжения | observed |
| 30 c | `game-early-t0030.jpg` | Обычный уровень: компактная цитата, числовые ячейки, clue list, клавиатура | observed |
| 40 c | `game-core-t0040.jpg` | Основной игровой экран, частично введённые ответы; пригоден для hierarchy/color samples | observed |
| 50 c | `game-acquisition-t0050.jpg` | Игровой экран + предложение/пополнение ресурса; live-commerce не переносится в scope | observed |
| 60 c | `ad-interstitial-t0060.jpg` | Сторонняя interstitial-реклама, не игровой UI | observed, OUT |
| 70 c | `daily-competition-t0070.jpg` | «Соревнование дня», очки/награды, «Начать игру · уровень 3» | observed, OUT для первого pass |
| 80 c | `statistics-t0080.jpg` | Statistics: базовые/завершённые уровни, разгаданные слова, coins | observed; secondary scope |
| 90 c | `settings-t0090.jpg` | Settings: экран, звук, вибрация, язык, privacy/support-related actions | observed; secondary scope |
| 100 c | `language-t0100.jpg` | Language selection; текущий продукт остаётся RU-only без отдельной задачи | observed, OUT |
| 105 c | `leaderboard-t0105.jpg` | Leaderboard/внешний сервисный слой | observed, OUT |
| 110 c | `game-quote-t0110.jpg` | Поздний игровой state: quote codes, ответы, locks/question marks, clue list | observed |
| 150 c | `game-progress-t0150.jpg` | Прогресс внутри уровня, заполненные ответы | observed |
| 190 c | `fact-t0190.jpg` | Fact/Win: интересный факт, текст и Q/A, продолжение | observed |
| 195 c | `fact-qa-t0195.jpg` | Прокрутка Fact/Q&A; доступ к полному тексту | observed |
| 200 c | `game-second-level-t0200.jpg` | Следующий уровень; 17 ответов/числовых позиций, проверка плотной компоновки | observed |
| 265 c | `special-offer-t0265.jpg` | Special offer/remove ads; monetization evidence, не задача polish | observed, OUT |
| 270 c | `game-third-level-t0270.jpg` | Третий уровень, locks/hints/numbers | observed |
| 330 c | `game-late-t0330.jpg` | Поздний плотный уровень: quote и много answer rows | observed |

## Как читать кадры

- `frames/` содержит небольшие evidence copies смешанного исходного разрешения. Для точных source-pixel samples используются `reference/video/full-keyframes/` и `reference/video/evidence-frames/`.
- `frames1/fNNNN.jpg` соответствует `t=(NNNN−1)` секундам; соответствие проверено по совпадающим размерам/содержимому sampled frames. Это описано в `frames-index.json`.
- Положение OCR-текста используется как подсказка, но русский текст не принимается по низкому confidence без чтения кадра/контекста. OCR garbage в продукт не переносится.
- Кадры выбраны как стабильные состояния, а не как доказательство animation timing. Промежуточные нажатия, ошибки и переходы между соседними кадрами остаются `unknown`.

## Неподтверждённые состояния

Не реконструируются как «факт референса»: чистый Boot/Home, точный pressed state каждой клавиши, отдельный wrong-key animation, все lock variants, полный hint/review/50-50 flow, закрытие rewarded, save/resume, offline, landscape, accessibility settings. Их наличие/поведение в нашем backlog определяется принятой механикой и acceptance, а не выдумкой о Crostic.