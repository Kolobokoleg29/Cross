# ACCEPTANCE — приёмка воспроизведения Crostic/Cross

Версия 2.0, 07.12.2026. Документ для независимой проверки worker commits. Отметки `PASS`, `FAIL`, `N/A`, `BLOCKED` ставит только контролёр после запуска/проверки. Основание: `REFERENCE_ANALYSIS.md`, `GAME_SPEC.md`, `TASKS.md` версии 2.0.

Старые критерии про «20 JSON-уровней из APK», 161 слово, 18 фраз, 10:51 ролик и пересечения слов недействительны.

## 1. Стоп-условия

Любое из условий блокирует этап:

- worker branch/commit отсутствует или не соответствует заявленному T-XXX;
- основной flow остаётся WordWheel/rebus/map или становится выдуманным пересекающимся кроссвордом вместо quote-decoding;
- игра требует сеть, SEVEREX API, Google Play или Qonversion для локального запуска;
- падает хотя бы одна активная platform build;
- награда/покупка/ресурс начисляются повторно при double tap, replay, refresh или повторном callback;
- rewarded закрыт/провален, но ресурс выдан; SDK compile считается доказательством live payment/ads;
- ответы/решения доступны в обычном UI, accessibility tree или production logs до решения;
- в Git/dist попали APK, MP4, RAR, `.so`, полный atlas bundle, секреты или чужие production SDK;
- игра не запускается при недоступном SDK/localStorage;
- сцены напрямую вызывают VK/OK/Yandex SDK в обход `PlatformManager`;
- tutorial не соответствует embedded источнику или validator не доказывает связь ответов с цитатой;
- authored контент называется «извлечённым из APK», а legal status assets скрыт;
- online leaderboard/соревнование/покупка имитируются fake success.

## 2. Протокол проверки

Для каждой задачи контролёр:

1. `git fetch origin`; затем явно получить worker ref, если локальный fetch refspec его не включает: `git fetch origin +refs/heads/arena/b13eadef-cross:refs/remotes/origin/arena/b13eadef-cross`. Зафиксировать worker SHA, base SHA, дату, T-XXX. Base должен содержать актуальные control docs (`PROJECT_AUDIT.md`, `WORKER_BRIEF.md`). Если branch/commit нет — `BLOCKED`, реализация не принимается.
2. Читает `git diff --stat`, полный diff критичных файлов, worker report, content/asset provenance.
3. С clean checkout/install: `npm ci` (или `npm install` при отсутствии lockfile), `npm test`, `npm run validate:levels`, `npm run build:all`.
4. Запускает dev preview на `0.0.0.0:3000`; проверяет viewport, Console, Network, offline и touch/mouse input.
5. Выполняет matrix ниже, autoplay всех пазлов и ручной tutorial.
6. Пишет `REVIEW_LOG.md`: result, passed/failed IDs, commands, screenshots/video, defects, next action. Только после `accepted` отмечает TASKS.

Отчёты worker о сборке без controller run — не доказательство. Live VK/OK/Yandex iframes требуют кабинетов/HTTPS; до этого соответствующие пункты `BLOCKED`, не `PASS` и не `FAIL`.

## 3. P0 acceptance matrix

### A. Контент, tutorial, symbol code

- [ ] A1. В runtime есть точный `tutorial_ru`: 4 Q/A, цитата `ПРАВИЛА ИГРЫ`, completion text; расхождений с `tutorial-content-ru.json` нет; tutorial reward = 0.
- [ ] A2. Tutorial + минимум 12 authored/licensed пазлов (T-206B): 4 definition, 3 synonym, 3 antonym, 2 compose, минимум 3 темы. Counts подтверждены отчётом.
- [ ] A3. `npm run validate:levels` проверяет unique IDs, answer/symbols length, code→letter consistency, quote references, compose multiset, lock geometry, fact/source.
- [ ] A4. Каждый пазл имеет model autoplay: правильные ответы → все quote cells раскрыты → completion. Недостаточно только загрузить JSON.
- [ ] A5. Одна и та же буква/код согласована во всех ответах и цитате; конфликт validator ловит.
- [ ] A6. `definition/synonym/antonym/compose` реально запускаются; `standard/unknown` нормализуется с log. Dev fixtures не загрязняют production без флага.
- [ ] A7. `Ё/Е` нормализуется до `Е` до построения map; `Е` и `Ё` не получают разные коды. Case, punctuation/fixed spaces обрабатываются последовательно. Compose groups содержат ровно буквы ответа.
- [ ] A8. Нет HTTP к `api.severex.io`, production endpoints референса, Google Play/Qonversion runtime dependencies.
- [ ] A9. Corrupt/missing one puzzle даёт recoverable error и не блокирует остальные; validator/CI это демонстрируют.
- [ ] A10. В runtime/dist нет Unity DLL, IL2CPP, APK, MP4, RAR, `.so`, полного atlas bundle. Content/source/license metadata присутствует.
- [ ] A11. Authored контент не выдаётся за извлечённый; факты/вопросы прошли редакторскую проверку, нет OCR garbage/случайных dictionary words.
- [ ] A12. `npm test` (Vitest) и `npm run validate:levels` работают без браузера/Phaser; validator проверяет обе стороны `code ↔ letter`, tutorial autoplay и invalid fixtures.
- [ ] A13. Tutorial проходит strict production validation без `allowUnusedSymbols`: все коды 1–8 встречаются в цитате, включая `В=4` в `ПРАВИЛА`. Dev-only `allowUnusedSymbols` не попадает в production content.

### B. Portrait app and scene flow

- [ ] B1. Logical 610×1356, `FIT`, centered, portrait; 360×640, 390×844, 596×1280, desktop tested.
- [ ] B2. First local non-SDK launch reaches Home/tutorial without indefinite loader; offline refresh works.
- [ ] B3. Flow: Boot/Preload → Home → Puzzle → Fact/Win → Next; Back safely returns and saves.
- [ ] B4. No active WordWheel, MapScene, wheel, old VictoryModal, BonusChest, old campaign visuals/logic.
- [ ] B5. Missing optional sprite/audio logs controlled fallback; no black screen. SDK/storage failure does not block local play.
- [ ] B6. Touch and mouse do not produce duplicate letters; desktop physical keyboard works and is disabled under modal.
- [ ] B7. No external analytics/API required for boot; Network log has no SEVEREX calls.
- [ ] B8. No placeholder/dead tabs: every visible button either works or is disabled with honest explanation.

### C. QuotePuzzleModel and answer/quote behavior

- [ ] C1. Model runs in Node without `window`, Phaser, DOM, localStorage or platform adapters.
- [ ] C2. Selecting an answer sets deterministic caret; quote/answer selection updates immediately.
- [ ] C3. Correct letter reveals all linked quote positions; wrong letter does not reveal any and marks error.
- [ ] C4. Editing wrong letter to correct clears error and updates quote; revealed/locked cell cannot be overwritten.
- [ ] C5. Caret advances to next editable empty letter, skips revealed/locked, ends deterministically; next answer selection works.
- [ ] C6. Backspace clears current editable; if empty, previous editable and focus moves back; no out-of-range access.
- [ ] C7. Answer complete only when every letter correct; puzzle complete only when all answers and quote cells complete.
- [ ] C8. No crossing-word occupancy or accidental gluing of adjacent answers is required.
- [ ] C9. Serialize/restore returns identical model state and completion result; snapshot has no functions/Phaser refs.
- [ ] C10. Repeated operations/double clicks cannot produce duplicate completion/reward events.
- [ ] C11. Quote layout handles long words/lines, punctuation/fixed spaces and 4–10 answers without phantom cells/clipping.
- [ ] C12. Model test suite covers tutorial, conflicts, wrong/correct, caret, hint, review, locks, 50/50 and restore.

### D. Keyboard and four clue presentations

- [ ] D1. Full Cyrillic ЙЦУКЕН input; no Latin-only keyboard on mobile.
- [ ] D2. Key normal/pressed/correct/wrong/disabled/locked states match current model; correction clears wrong key state where applicable.
- [ ] D3. Definition/synonym/antonym show `Вопрос:`; compose shows `Загадка:` and exact groups, e.g. `ИНОВ + РДАГ`.
- [ ] D4. Synonym answer is actually synonymous with clue; antonym actually opposite; compose multiset exact. Editor evidence present.
- [ ] D5. Compose uses the same letter keyboard/model, not drag-and-drop.
- [ ] D6. Tutorial/type cards can be completed/closed and do not reappear every launch or block input.
- [ ] D7. Long clues use adaptive size/expand/ellipsis and full text remains accessible; keyboard/actions remain usable.
- [ ] D8. Physical keyboard maps Russian and ЙЦУКЕН Latin equivalents; open modal suppresses game input.
- [ ] D9. No answers in DOM/page text/accessibility tree/console before solve; production logs don't leak content.

### E. Hints, review, locks, 50/50

- [ ] E1. New profile has documented 3 hints/1 review/0 fifty-fifty; counters visible and match repository.
- [ ] E2. Hint consumes exactly one, reveals exactly one correct editable cell, updates quote/save/counters; last reveal completes correctly.
- [ ] E3. Zero inventory never goes negative/free; repeated taps don't double spend; acquisition path is real.
- [ ] E4. Clean review consumes one and shows `Проверка завершена`/`Все верно! Так держать!`.
- [ ] E5. Error review consumes one, marks all incorrect positions; player can correct them.
- [ ] E6. Single lock opens only with adjacent correct letter; double requires both; question variants also hide index. Unlock persists.
- [ ] E7. Locked cell/index has distinct visual and cannot be edited. Wrong neighbor doesn't open lock.
- [ ] E8. 50/50 disables only non-answer keys, preserves every required letter, one application per answer, persists.
- [ ] E9. Hint/review/50-50 state restores after refresh; no regrant/duplicate consumption.
- [ ] E10. Rewarded close/fail/unavailable leaves inventory unchanged; confirmed callback grants once. Shop spend and coin balance use same transaction layer.

### F. Progression, fact/win, economy

- [ ] F1. New player starts tutorial/level 1. Later puzzles unlock only by completion; UI and direct index cannot bypass.
- [ ] F2. Completion shows `Поздравляем!`, reward, fact, Q/A review, correct CTA. Nonexistent next theme never appears.
- [ ] F3. First new puzzle grants configured reward (default 10); replay grants 0 unless separate documented rule.
- [ ] F4. Double Next/Claim/Win/restart cannot double reward or skip two puzzles.
- [ ] F5. Currency/hints/reviews match repository after win, spend, restore, scene transitions.
- [ ] F6. Completed/unlock/best results/rewardClaimed persist after refresh; fact can be reviewed without replaying.
- [ ] F7. Restart resets only attempt; currency/unlocks/completed/daily not wiped.
- [ ] F8. Shop prices come from config, funds/inventory checked transactionally; no OCR numbers hardcoded as economy.
- [ ] F9. Asset/license manifest complete; public release blocker clearly marked until owner approval.

### G. Save and lifecycle

- [ ] G1. Unfinished answers, quote, selection, mistakes, locks, 50/50, inventory, lives mode restore exactly.
- [ ] G2. Autosave after move and on `visibilitychange`, `pagehide`, back and modal close.
- [ ] G3. Cross save uses `<platform>:cross:save:v1` through `StorageAdapter`; Web/VK/OK/Yandex values do not overwrite each other.
- [ ] G4. Legacy `game_economy`, `game_progress`, daily/Yandex saves are not deleted, read or interpreted as quote progress; with legacy 100 coins a new cross profile still starts at 0.
- [ ] G5. Refresh after victory leaves completed puzzle, not a claimable in-progress attempt.
- [ ] G6. Corrupt JSON recovers safely; quota exception allows in-memory play. Two-tab behavior documented and JSON stays valid.
- [ ] G7. Background pauses audio/timers safely; lives/daily use elapsed timestamps, not `setInterval` count.
- [ ] G8. Repeated scene transitions remove listeners/timers/tweens; no monotonic leak in 20 transitions.
- [ ] G9. `platform.saveData()` is not presented as cross-cloud save. Cross-cloud sync is either implemented/accepted or explicitly absent; legacy cloud data is not overwritten with a cross payload.

## 4. P1 retention matrix

### H. Daily, stats, shop, rewarded

- [ ] H1. Daily puzzle is stable for local date and fully offline; date-change behavior documented.
- [ ] H2. Daily reward/claim, if exposed, happens once per local date; reopen/refresh/double tap/clock callback cannot duplicate.
- [ ] H3. Stats match actual event history: answers, mistakes, hints, reviews, completed levels, time; no hardcoded values.
- [ ] H4. Shop inventory/funds/prices persist; insufficient funds blocked; transaction idempotent.
- [ ] H5. Rewarded x2 only for fresh eligible win, once, after confirmed result.
- [ ] H6. Existing platform ad tests still pass: Web fallback, VK `result === true`, OK confirmed callback; SDK unavailable fallback works.
- [ ] H7. No Ads entitlement doesn't disable voluntary rewarded; no unsupported SKU shown active.

### I. Lives, one-hand, free hint, quests

- [ ] I1. If enabled: 3 lives start, one per deduped erroneous answer; editing same answer can't burn all lives.
- [ ] I2. Zero lives blocks editing only; Home/settings/shop reachable; restore UI clear.
- [ ] I3. Regen uses timestamp, max 3, survives refresh/background; no duplicate from multiple timers.
- [ ] I4. One-hand mode preserves all actions and persists; no overlap at 360×640.
- [ ] I5. Free hint 24h eligibility uses timestamp; scene reopen cannot claim repeatedly.
- [ ] I6. Daily quests progress from real events; claim idempotent; reset doesn't wipe paid currency.
- [ ] I7. No paid life/pass SKU before accepted T-103.

## 5. Platform and non-functional release checklist

- [ ] J1. `npm test`, `npm run validate:levels`, `build:web`, `build:vk`, `build:ok`, `build:yandex`, `build:all` succeed from clean install.
- [ ] J2. Web works offline after first load; no SEVEREX/third-party gameplay network dependency.
- [ ] J3. Web/Yandex/VK/OK adapters initialize correctly; SDK failure/reject/timeout falls back without blocking game.
- [ ] J4. VK rewarded only on `result === true`; OK rewarded only on confirmed callback; Web harness verifies reward/skip.
- [ ] J5. `LoadingAPI.ready`/VK init/FAPI init called once where applicable; platform warnings checked.
- [ ] J6. Audio pauses/resumes on visibility; no autoplay warnings.
- [ ] J7. No console errors/exceptions during 5-minute session: Home, 3 puzzles, hint, review, locks, shop/daily if enabled, restart/background.
- [ ] J8. 20 puzzle transitions: listeners/objects/frame time stable; performance notes recorded.
- [ ] J9. Initial image/audio budgets respected; production assets optimized; no giant source atlas.
- [ ] J10. User-facing Russian grammatical, no placeholder keys/TODO/Lorem/debug overlay.
- [ ] J11. Network/adblock failure leaves UI usable; no fake reward or infinite spinner.
- [ ] J12. Dist has no secret, private URL, `/home/user`, APK/MP4/RAR/`.so`, reference package name or store credentials.
- [ ] J13. VK HTTPS iframe opens, storage/ads work; screenshot/log evidence. Until cabinet: `BLOCKED`.
- [ ] J14. OK HTTPS iframe/`mob=true` opens, FAPI/storage/ads work; screenshot/log evidence. Until cabinet: `BLOCKED`.
- [ ] J15. Yandex existing iframe still initializes and crossword flow works; evidence or `BLOCKED`.

## 6. Reference fidelity walkthrough

Worker/controller records screenshots/video showing:

1. Boot/Home and tutorial start.
2. Select answer; full clue visible; numeric quote codes visible.
3. Type correct letters; linked quote positions reveal. Type one wrong letter; error shown, quote does not reveal.
4. Finish all answers; fact/win appears; reward once.
5. Use hint; exactly one letter/quote update.
6. Use review; errors/clean branch; correct after review.
7. Demonstrate single/double/question lock open conditions.
8. Demonstrate 50/50 required letters remain.
9. Open shop/daily if enabled; repeat claim cannot duplicate.
10. Reload mid-puzzle; exact answers/quote/caret/locks/inventory restore.
11. Finish, replay, verify no duplicate coin; background/foreground and audio.
12. Block SDK/network/offline reload; tutorial remains playable.

Visual comparison uses actual reference frames, not old draft timeline:

- `reference/video/evidence-frames/t0000.jpg` / `t0010.jpg` — tutorial and hint guidance;
- `t0020.jpg` / `t0030.jpg` — tutorial completion;
- `t0040.jpg` — main quote/answer/keyboard composition;
- `t0075.jpg` — daily competition;
- `t0090.jpg` — shop;
- `t0100.jpg` — language overlay;
- `t0105.jpg` — leaderboard;
- `t0195.jpg` — fact/Q&A;
- `t0265.jpg` — special offer;
- `t0270.jpg` — later puzzle/answer layout.

For each comparison note what was intentionally changed: own brand, no banner ad, our content/economy, VK/OK platform UI.

## 7. Required evidence formats

Worker report:

```text
Task: T-XXX
Commit: <sha>
Base: <sha>
Changed: <short list>
Content counts: <tutorial + production puzzles by type/topic>
Checks run: <commands + actual result>
Autoplay report: <path/result>
Browser/device: <viewport, engine>
Screenshots/video: <paths>
Network/console: <evidence>
Known gaps: <list or none>
Unverified platform items: <list>
Asset/license notes: <new assets and source/status>
```

Controller review:

```text
Review: R-XXX / T-XXX
Commit: <sha>
Result: accepted | changes_requested | blocked
Passed: <acceptance IDs>
Failed: <IDs + reproduction>
Build/test evidence: <actual results>
Runtime evidence: <screens/video/logs>
Next action: <fix task or next T>
```

## 8. Milestone M-CROSS-1

M-CROSS-1 accepted only when:

- T-201…T-209 and core T-212 accepted;
- A–G pass; 50/50 may be P1 only if fully hidden and documented;
- J1–J12 pass; J13–J15 may remain `BLOCKED` with owner/reason;
- Tutorial and all 12+ authored puzzles pass validator/autoplay; all four modes demonstrated;
- Reference walkthrough steps 1–8, 10, 12 demonstrated; daily/shop steps if enabled;
- No open P0/P1-severity defects;
- Owner receives playable link/build, content/license status, known gaps and next monetization steps.

Only after M-CROSS-1 enable broad live monetization. VK/OK purchases remain disabled until T-103 accepted.