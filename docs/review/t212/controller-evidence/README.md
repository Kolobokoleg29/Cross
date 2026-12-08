# R-029 controller evidence

Worker correction final HEAD: `317eb2783646124f24f93d353173581c1d5b0622` (base `3818d1ac0044aadb6ca94d9f9c99d67075ccfb76`; implementations `af09194573f7e9da3bb8d47d52a70e8b43d1dcea`, `eceed90f47081634f742fdb2709d24c1ca0ddb13`). R-029 **accepted** B2/J2 and core T-212; decision `../controller-r029.json`.

## Vary-bearing offline reproduction

```bash
npm ci
npm run build:web
npm run preview -- --mode web --host 127.0.0.1 --port 4320 --strictPort

LD_LIBRARY_PATH=/tmp/al2023/lib CHROMIUM_EXECUTABLE_PATH=/tmp/chromium \
node docs/review/t212/controller-evidence/r029-offline-probe.mjs \
  http://127.0.0.1:4320 \
  docs/review/t212/controller-evidence/r029-offline-vite-preview.json
```

The probe warms production `dist-web`, requires a `Vary: Origin` app-JS response, reloads offline, performs real offline Home CTA/tutorial/keyboard taps, verifies visual changes and the persisted entered letter, and records page/console/network/HTTP errors.

- `r029-offline-vite-preview.json`: independent PASS, including `entries.q1[0].entered = "А"` in `web:cross:save:v1` and zero browser errors.
- `r029-worker-offline-focused-results.json`: focused worker-harness PASS on the same corrected HEAD.
- `r029-offline-original-lookup-control.json`: independent negative control; only generated `dist-web/sw.js` used the original `cache.match(request)` and the regression exited 1 at offline canvas.
- `r029-npm-ci.log`, `r029-npm-run-verify.log`: clean install and full verification (148/148 tests, validator, all builds, isolation).
- `r029-platform-smoke-results.json`, `r029-platform-failure-matrix.json`: Web/VK/OK/Yandex local smoke.
- `r029-performance-20-transitions.json`: 20-flow stability and browser errors; frame times remain a headless/software-renderer limitation.
- `r029-session-5-minute.json`: real 300007 ms session.
- `r029-t209-regression-results.json`: five viewports, all 13 puzzles, wheel/touch/audio/replay checks.
- `r029-bundle-isolation-results.json`, `r029-npm-audit*.json`: final sizes/isolation and dependency assessment.

No live VK/OK/Yandex cabinet, native ad, audible-output or OS/device-background verification is claimed.

---

# R-028 controller evidence (historical)

Worker HEAD under review: `3818d1ac0044aadb6ca94d9f9c99d67075ccfb76`.

## Blocking offline reproduction

```bash
# From a clean checkout of the worker HEAD:
npm ci
npm run build:web
npm run preview -- --mode web --host 127.0.0.1 --port 3110 --strictPort

# In another shell, from the control checkout containing this evidence:
LD_LIBRARY_PATH=/tmp/al2023/lib CHROMIUM_EXECUTABLE_PATH=/tmp/chromium \
node docs/review/t212/controller-evidence/controller-r028-offline-repro.mjs \
  http://127.0.0.1:3110 /tmp/r028-offline-result.json
```

The probe performs a full online warm load, waits until all observed same-origin static resources are cached, disables the network, reloads, and then checks both canvas restoration and a visual transition after the CTA tap. Chromium environment variables are only needed in the sandbox; ordinary Playwright installations can omit them.

- `controller-r028-offline-vite-preview-original.json`: clean worker behavior — **FAIL**, offline canvas absent, main JS 503/aborted.
- `controller-r028-ignore-vary-control-probe.json`: controller-only diagnostic built-artifact experiment, **not worker source and not an accepted fix** — PASS after changing only the static lookup to account for Vary. This file isolates the root cause and must not be represented as the worker implementation.
- `controller-r028-web-offline-custom-server-results.json`: the worker-style header-less static server case passes; it does not exercise `Vary: Origin`.

## Other independent checks

- `controller-r028-verification-summary.json`: command results, budgets, audit, stability/session summary, blocker link.
- `controller-r028-platform-smoke-results.json`: focused Web/VK/OK/Yandex dev-mode smoke.
- `controller-r028-production-platform-smoke.json`: production preview smoke for all four distributions.
- `controller-r028-performance-20-transitions.json`: raw 20-transition measurements.
- `controller-r028-session-5-minute.json`: real 300003 ms session.
- `controller-r028-t209-regression-summary.json`: T-209 regression summary, wheel/touch/pagination/audio/profile evidence.

The R-028 diagnostic experiment was not merged into the worker branch. R-029 subsequently accepted the worker-authored correction, not the controller experiment.