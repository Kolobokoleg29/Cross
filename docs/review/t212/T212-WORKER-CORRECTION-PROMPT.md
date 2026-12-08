# T-212 — correction prompt после R-028

Продолжай в worker-ветке `arena/b13eadef-cross` от текущего report HEAD:

- `CORRECTION_BASE=3818d1ac0044aadb6ca94d9f9c99d67075ccfb76`;
- implementation `c4d9ac1dfd8086a0d298006fb82eb49e74d45765`;
- base задачи `2b777951be80b991b5115542ec24b4690ce9474e`.

R-028: **changes_requested**, T-212 пока не интегрирован. Почти всё независимо воспроизвелось: 148/148 tests, validator 13/87, все сборки и isolation scans, четыре platform smoke, 20 transitions, реальная сессия 300003 ms и T-209 regression. Есть один блокирующий дефект **B2/J2**.

## Блокер: offline refresh на обычном Vite preview

Контролёр проверил чистый worker archive:

```bash
npm ci
npm run build:web
npm run preview -- --mode web --host 127.0.0.1 --port 3110 --strictPort
```

Затем: первая полная online-загрузка → дождаться service worker controller и полного cache warm → `context.setOffline(true)` → `page.reload()`.

**Факт:** online canvas есть, все observed static URLs присутствуют в `word-cross-web-shell-v1`, но offline reload остаётся без canvas:

- `/assets/index-97tC4nio.js` → `503` от service-worker fallback, затем `net::ERR_ABORTED`;
- `offlineCanvas: false`;
- `visualStateChanged: null`;
- page/console errors: `Failed to load resource: the server responded with a status of 503`.

Почему worker harness это не поймал: его `startStatic()` отдаёт ответы без `Vary`. `vite preview` отдаёт `Vary: Origin`; main module request при этом содержит `Origin`, а warm fetch попадает в cache с другим Vary-контекстом. В `public/sw.js` lookup `cache.match(request)` делает miss, хотя URL уже есть среди cache keys.

Контрольный эксперимент, **не исправление и не замена worker commit**: временная замена только в собранном `dist-web/sw.js` на `cache.match(request, { ignoreVary: true })` дала PASS на том же Vite preview, включая изменение экрана после CTA tap в offline. Evidence:

- `docs/review/t212/controller-evidence/controller-r028-offline-vite-preview-original.json` — исходный FAIL;
- `docs/review/t212/controller-evidence/controller-r028-ignore-vary-control-probe.json` — диагностический PASS;
- `docs/review/t212/controller-evidence/controller-r028-offline-repro.mjs` — probe;
- `docs/review/t212/controller-r028.json` — полный review.

Эти controller files находятся на control branch; для чтения без смены ветки можно использовать `git show origin/arena/ff832f70-cross:<path>`.

## Что исправить

1. Исправь статический service-worker cache lookup так, чтобы offline module load работал на хосте с обычным `Vary: Origin` (и другими безопасными для статики Vary-заголовками). Можно рассмотреть нормализованный URL lookup или `ignoreVary` для явно same-origin static assets, но выбери и обоснуй вариант. Не ослабляй запрет на cache SDK/API/ad/payment responses.
2. **Не чини только тестовый сервер.** Удаление `Vary` или проверка исключительно на header-less `startStatic()` дефект не закрывает.
3. Усиль `test:e2e:t212` offline section:
   - запускай production `dist-web` через `vite preview` (или сервер, который явно повторяет `Vary: Origin`);
   - проверь online warm → offline reload;
   - после offline reload не только наличие canvas, но и реальный переход в playable Game/visual state после CTA;
   - сохрани machine-readable evidence с HTTP/console/page errors = 0;
   - добавь regression, который на исходном `cache.match(request)` действительно FAIL.
4. Повтори:
   - `npm run verify`;
   - `npm run test:e2e:t212` focused sections, включая offline и session;
   - T-209 regression;
   - `git diff --check`.

Замороженные production content/model/progression/save schema/economy/reward semantics и T-209 UI/audio/touch behavior не меняй. T-210/T-211 не начинай. PR #2 в `main` не мерджи. Обычные commits, без force-push/rebase; отдельный report/evidence commit.

В финальном ответе укажи новый `CORRECTION_BASE`, implementation SHA, final report HEAD и точный результат Vary-bearing offline refresh + offline gameplay entry.