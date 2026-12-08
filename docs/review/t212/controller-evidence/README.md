# R-028 controller evidence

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

No controller experiment was merged into the worker branch. T-212 remains unintegrated pending R-028 correction.