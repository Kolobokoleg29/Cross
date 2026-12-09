# Протокол playtest пилота

Дата: 09.12.2026. Статус: **инструмент готов; реальных player-метрик пока нет**.

Этот этап не подменяет живых игроков автоматическим autoplay. Текущий `browser-qa.json` подтверждает функциональность, а `playtest-report.json` должен появиться только после реальных прохождений.

## 1. Что собираем

Используем уже существующий безопасный каталог `src/analytics/crossword-event-catalog.js`:

- `puzzle_start`: новая/восстановленная попытка;
- `puzzle_complete`: активное время, ошибки, подсказки, проверки, награда;
- `puzzle_abandon`: выход до завершения и грубый progress bucket;
- `hint_use`, `review_use`, `fifty_fifty_use`: использование помощи.

В событиях **нет ответов, вопросов, цитат, save state, user ID и свободного текста**. Повторные ошибки на конкретном ответе фиксируются только наблюдателем по `answerId`, без записи действий конкретного человека.

## 2. Локальный сбор

Web analytics в проекте работает только локально (`keyword:analytics` + in-memory buffer), поэтому для playtest используется браузерная консоль.

1. Запустить `npm run dev -- --host 0.0.0.0`.
2. Открыть игру в браузере, открыть DevTools Console **до начала уровня**.
3. Выполнить:

```js
window.__pilotEvents = [];
window.addEventListener('keyword:analytics', (event) => {
    window.__pilotEvents.push(event.detail);
});
```

4. Пройти один или несколько уровней. Не перезагружать страницу: listener и буфер живут в текущей page session.
5. Экспортировать события:

```js
copy(JSON.stringify({
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    events: window.__pilotEvents,
}, null, 2));
```

6. Сохранить clipboard как `playtest-events-YYYY-MM-DD-session-NN.json`.
7. Повторить для других сессий/игроков. Объединять можно только массивы событий; не добавлять имена, email, user ID или комментарии в этот файл.
8. Сырые файлы с префиксом `playtest-events-*.json` исключены через `.gitignore`: в Git передаётся только агрегированный отчёт, не session-level export.

## 3. Анализ

```bash
npm run playtest:analyze -- --input playtest-events-2026-12-09-session-01.json
```

По умолчанию результат записывается в `docs/review/pilot-20/playtest-report.json`.

Полезные параметры:

```bash
# Другой путь и порог минимальной выборки
npm run playtest:analyze -- --input session.json --output /tmp/session-report.json --min-sample 10

# Синтетическая проверка агрегатора (никогда не является player evidence)
npm run playtest:analyze -- --input synthetic.json --output docs/review/pilot-20/playtest-report.synthetic.json
```

Синтетический вход помечается `"synthetic": true`; инструмент не даёт записать его в `playtest-report.json`. Небезопасные события с полями `answer`, `quote`, `clue`, `snapshot`, `url`, user/profile data отклоняются.

## 4. Метрики и пороги

Для каждого уровня:

- starts, resumed starts;
- completion/abandon rate **среди terminal attempts** (`complete + abandon`), чтобы restore не искажал знаменатель;
- median/p90 активного времени;
- mistakes per completion и per answer;
- hints/reviews/50-50 per completion;
- reward total;
- data-quality warnings, включая `terminal-events-exceed-starts`.

Стартовые флаги, не являющиеся статистическим доказательством:

| Флаг | Порог по умолчанию |
|---|---:|
| `high-abandon` | abandon rate > 35% |
| `low-completion` | completion rate < 60% |
| `high-mistakes` | > 0,75 ошибки на ответ |
| `high-hints` | > 1 подсказки на завершение |
| `high-fifty-fifty` | > 0,5 использования 50/50 на завершение |
| `block-time-outlier` | медиана уровня > 1,75 × медианы своего 10-уровневого блока |

При `terminalAttempts < 5` статус — `collect-more`, без вывода о сложности. Для первичной калибровки желательно собрать минимум **20–30 завершений на 10-уровневый блок** и отдельно отметить возраст/платформу/новый или вернувшийся игрок — без персональных идентификаторов.

## 5. Ручная редакторская проверка

После каждой сессии наблюдатель заполняет offline-таблицу:

| Поле | Что записывать |
|---|---|
| `puzzleId`, `answerId` | Только стабильные ID, без ответа/вопроса |
| `issueType` | `ambiguous-clue`, `rare-word`, `bad-lock`, `fact-dispute`, `ui-readability`, `other` |
| `observation` | Что произошло: пауза, неверный выбор, просьба объяснить |
| `severity` | `low`, `medium`, `high` |
| `proposedFix` | Уточнить вопрос, заменить слово, изменить lock, поправить факт |
| `humanDecision` | `pending`, `accepted`, `rejected` |

Сначала исправляются «нечестные» пики: неоднозначный вопрос, редкое слово, неудачный lock. Только потом меняется числовая кривая сложности.
