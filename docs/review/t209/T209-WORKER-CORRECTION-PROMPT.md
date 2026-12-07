# T-209 / R-026 — correction request

Продолжай работу в существующей worker-ветке `arena/b13eadef-cross` поверх своего финального report HEAD:

```text
CORRECTION_BASE=bc1adb59fce04b50dcc11c29e29cc5dd9741056d
T209_IMPLEMENTATION=e6ae818423511bd711b7b60ca24aa7fb2721406e
CONTROL_REVIEW=docs/review/t209/controller-r026.json
```

Не делай reset, rebase, force-push и не переписывай уже отправленные commits. Добавь обычные correction commits и отдельный финальный report/evidence commit. Не мерджи worker-ветку в control и не начинай T-210/T-211/T-212.

T-209 на текущем HEAD **не принят**. Котировки, пагинация всех ответов, светлая тема, локальный шрифт, audio routing/settings, frozen gameplay/progression/economy и основная часть regression checks прошли. Нужно исправить два подтверждённых блокера.

## 1. Починить wheel-scroll длинного Fact/Q&A

Файл: `src/scenes/CrosswordFactScene.js`, строка 47.

Сейчас обработчик объявлен как:

```js
this.scrollZone.on('wheel', (_pointer, _objects, _dx, dy) => this.scrollBody(dy));
```

Phaser GameObject wheel передаёт `(pointer, deltaX, deltaY, deltaZ, event)`. Поэтому в `dy` попадает `deltaZ`, а реальный `page.mouse.wheel(0, 700)` над панелью оставляет `scrollOffset === 0`.

Обязательно:

- исправить обработчик на реальную сигнатуру, например `(_pointer, _dx, dy) => this.scrollBody(dy)`;
- сохранить drag-scroll, clamp, CTA и transition guards;
- добавить regression через **реальный wheel event path** (не только прямой вызов `scrollBody`), который проверяет `scrollOffset > 0` и достижимость конца длинного контента;
- отдельно проверить `culture-synonym-01`: body height 1103, mask height 1037, max offset 106.

## 2. Довести мобильные touch targets до приёмки

Устранение боковых полос само по себе недостаточно. Контроллер измерил реальные interactive hit areas после CSS-масштабирования canvas.

| Viewport | Control | Measured CSS size |
|---|---|---:|
| 360×640 | keyboard key | 25.4×22.4 px |
| 360×640 | tutorial answer cell | 19.5×37.2 px |
| 360×640 | answer pager | 43.7×43.7 px |
| 360×640 | help control | 99.1×42.5 px |
| 360×640 | hide keyboard | 51.9×24.8 px |
| 360×640 | Delete / Next | 69.6 / 75.5 × 26.0 px |
| 390×844 | keyboard key | 27.5×24.3 px |
| 390×844 | answer cell | 21.1×46.7 px |
| 390×844 | hide keyboard | 56.3×26.9 px |
| 390×844 | Delete / Next | 75.4 / 81.8 × 28.1 px |

Требуется:

- привести критичные keyboard/answer-cell/navigation/action hit areas к ориентиру задания **не менее 44×44 CSS px** на 360×640 и 390×844. Пересчитывай именно CSS hit area с учётом DPR/масштаба, а не отчитывайся логическими единицами;
- при необходимости перестроить раскладку клавиатуры/клеток, а не только увеличить нарисованную подложку. Не допускай horizontal clipping, наложения панелей, перекрытия hit zones с неверным срабатыванием, скрытия обязательных действий;
- проверить худшие случаи: крайние клавиши, длинные слова и 9 ответов с переходом на последнюю страницу;
- сохранить auto-reveal выбранного ответа, физическую клавиатуру, 50/50 guards, lock states, tutorial/replay reward `0` и все frozen content/model/save semantics;
- добавить автоматические layout-проверки и browser evidence с таблицей измеренных CSS размеров до/после. Прямыми pointer taps подтвердить ввод крайних букв, выбор клеток, пагинацию, Delete, Next, hide/show keyboard.

Если считаешь конкретный 44×44 target технически недостижимым без потери управляемости, остановись и явно опиши конфликт с размерами/вариантом раскладки. Не объявляй P0 исправленным только потому, что исчезли боковые полосы.

## Обязательные проверки

```bash
npm test
npm run validate:levels
npm run build:all
git diff --check
```

Также:

- production fixture-isolation scans для всех четырёх distributions;
- браузерный прогон 360×640, 390×844, 596×1280, desktop 1440×1000 и DPR2;
- полный Home → Game → Fact → Next, все 13 пазлов, 9-answer last page, longest quote, final no-next и all-completed replay;
- отдельный real-wheel regression для Fact;
- audio/settings/reduced-motion regressions;
- 0 page errors, console errors, failed requests и external requests.

Обнови `docs/review/t209/T209-WORKER-REPORT.md` и `docs/review/t209/evidence/t209-browser-results.json`. Добавь correction base, implementation SHA и final report HEAD, точные результаты команд, таблицу touch targets до/после и честные ограничения (human audibility/live ads не подтверждать, если их не было).

В completion message укажи:

```text
CORRECTION_BASE
FIX_IMPLEMENTATION_SHA
FINAL_REPORT_HEAD
REAL_WHEEL_RESULT
TOUCH_TARGET_RESULTS
TEST/BUILD/VALIDATOR_RESULTS
```

Контроллер будет принимать только новый HEAD после независимого повторения wheel- и CSS touch-target probes.