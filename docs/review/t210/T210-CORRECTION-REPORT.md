# T-210 correction report — Home utilities and mobile touch geometry

- **Branch:** `arena/b13eadef-cross`
- **Correction base HEAD:** `6025f05bdef6c403b0e8a63a33859d5e126af847`
- **Correction implementation SHA:** `97905b512b9e1d774bcb89671ed380ad8cf176fd`
- **Correction report/evidence HEAD:** see completion message (report/evidence commits follow the implementation commit)
- **Scope:** T-210 UI correction only; no T-211 work.

## Defect and correction

R-030 identified that Home's three utility zones were fixed at `y=330`, height 56 logical units, overlapping the first campaign row beginning at y=365. At 360×640 this produced 33.049 CSS px target height; the Home-level zone was above them in input order and intercepted taps.

`createHomeLayout()` now derives positions and sizes from the actual CSS canvas geometry and `logicalTouchTarget()`. The utility row is placed below the hero, the campaign list starts after the full utility hit boxes, and row pitch/visible count/pager position are fitted between the hero and primary action for logical heights from 1084 to 1356. At short heights the list shows fewer rows and uses the existing pager; hit zones do not overlap the utility row, list, pager, or primary action. This is a geometry/layout change, not a z-order workaround.

Stats/shop close controls, shop purchase controls, Settings close/toggles, and Home utilities now use responsive logical target sizing. Regression tests assert the target calculation at 360×640, 390×844, and 390×844 DPR2; reject the old fixed-56 zone and fixed y=330; and check all generated Home zones for overlaps and out-of-canvas bounds at multiple logical heights. Browser instrumentation additionally audits the live Phaser interactive list and center hit-test ordering.

Calculated geometry in `correction-evidence/layout-target-metrics.json`:

| Viewport | Logical target | Calculated CSS hit height | Utilities top | List start | Pager | Primary top |
|---|---:|---:|---:|---:|---:|---:|
| 360×640 | 75 | 44.262 px | 324.5 | 450 | 880 | 968 |
| 390×844 | 69 | 44.115 px | 324.5 | 440 | 1135 | 1204 |
| 390×844 DPR2 | 69 | 44.115 CSS px | 324.5 | 440 | 1135 | 1204 |

The `createHomeLayout()` unit tests also cover logical heights 1160 and 1356, with hero separation, list-page count fitting, pager clearance and primary-action clearance.

## Browser runner update and environment blocker

`scripts/t210-browser-evidence.mjs` now attempts all three target profiles (360×640 DPR1, 390×844 DPR1, and 390×844 DPR2). It measures CSS bounds and enforces 44×44 px, checks named Phaser hit zones for topmost center hit-test, overlap and logical-canvas clipping, opens daily/statistics/shop with real pointer clicks, closes statistics and shop, seeds 50 local test coins through the repository, buys a hint with a real pointer click, verifies exact coin/inventory deltas, reload persistence and typed daily attempt persistence, and fails on page errors, console errors, failed requests or HTTP responses ≥400. It writes machine-readable JSON and screenshots when a browser is available.

**The browser runs could not start in this worker environment.** The temporary Chromium package (`@sparticuz/chromium@138.0.2`) launches `/tmp/chromium`, which exits before any page is created because `libnspr4.so` is absent. Playwright-managed Chromium is also not installed for T-212. Consequently there are no browser screenshots, real pointer results, HTTP-error measurements or successful browser evidence to claim. The correction runner wrote a failed startup result; it did not report a test pass. T-209 and T-212 browser attempts were blocked for the same runtime reason. The controller can rerun the corrected runner in the available control browser environment.

## Verification

- `npm ci` — PASS; log and exit code: `correction-evidence/npm-ci-final.log`, `.exit`. npm reported five audit advisories (2 moderate, 1 high, 2 critical); no audit fix was run.
- `npm run verify` — PASS; `correction-evidence/npm-verify-final.log`, `.exit`: 17 test files / 161 tests, content validator, four platform builds and production isolation scans all passed.
- Focused unit regressions — PASS within the final full suite: responsive/presentation layout, shell, scene lifecycle, daily/shop and help-service tests. T-212 storage/platform tests remain included in the full suite.
- `git diff --check` — PASS.
- Focused T-210 browser, T-209 browser and T-212 offline browser — **BLOCKED before page startup**, logs and exit codes in this correction-evidence directory.

Evidence is kept under `docs/review/t210/correction-evidence/`, separate from the original T-210 handoff logs. Existing unrelated dirty/untracked workspace changes were not staged. No PR was merged, no history was rewritten, and the worker does not self-assign `accepted`.
