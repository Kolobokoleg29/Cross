# T-210 test-only follow-up — T-209 replay taps

- Branch: `arena/b13eadef-cross`
- Base HEAD: `d6c63a483d60f081e217f0a38b96b3b7aa4b10cd`
- Implementation SHA: `cc374c823de3f1454685e90d15702e2c510a13f6`
- Report/evidence HEAD: see final completion message.
- Scope: test runner only. No production source changed; no T-211 work.

## Change

Replaced the two fixed Home-list taps at logical y=365 in `scripts/t209-browser-evidence.mjs` with the named production row hit target:

```js
await tapNamed(page, 'home-level:tutorial_ru', 'CrosswordHomeScene');
```

At the all-completed replay scenario, the subsequent primary action (`h - 76`) and `waitPuzzle(page, 'tutorial_ru')` are unchanged. Existing assertions for tutorial/replay reward 0, exact “Поздравляем!”, next-by-order, final no-next, screenshot capture and other progression/touch checks remain in the script.

A scan confirmed there are no remaining `clickLogical(page, 305, 365)` Home-list taps. Other fixed-coordinate Home taps were reviewed: `h - 76` remains the Home primary action; `h - 60` remains the Fact next action; the centered Settings close remains inside its existing dialog. No additional list coordinates were changed.

## Verification

- `node --check scripts/t209-browser-evidence.mjs` — PASS.
- Fixed-coordinate / named-target scan — PASS: exactly two named tutorial row taps, zero `y=365` Home-list taps.
- `npm ci` — PASS; npm reports five audit advisories (2 moderate, 1 high, 2 critical); no audit fix run. Logs: `t209-runner-followup-evidence/npm-ci.log` and `.exit`.
- `npm run verify` — PASS: 17 test files, 161 tests; validator, four builds and production isolation scans passed. Logs: `t209-runner-followup-evidence/npm-verify.log` and `.exit`.
- `git diff --check` — PASS; exit code in `t209-runner-followup-evidence/git-diff-check.exit`.
- T-209 browser runner was **not run in this worker**; the controller will rerun the full T-209 scenario in its browser environment. No new browser PASS or screenshots are claimed here.

The controller has separately confirmed the T-210 product correction results, including 161/161 tests, T-210 browser checks at 360×640, 390×844 and DPR2, and T-212 offline/platform/20-transition checks. This test-only update does not replace that independent result or claim a new T-209 browser result.
