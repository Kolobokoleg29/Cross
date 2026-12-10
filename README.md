# Кейворд: кроссворды и цитаты

«Кейворд: кроссворды и цитаты» — a Phaser 3 puzzle game built with Vite. The active P0 flow is **Home → Game → Fact → Next/Home** and the same local-first gameplay is packaged for Web, VK, OK, and Yandex. Live partner-cabinet behavior is environment-dependent; platform mocks and browser emulation are not live-platform verification.

## Requirements and clean install

- Node.js 18+ and npm 9+
- A committed `package-lock.json`; no sandbox-only environment variables are required for install, tests, content validation, or builds.

```bash
npm ci
npm run verify
```

`npm run verify` runs, sequentially and fail-fast: `npm test`, `npm run validate:levels`, `npm run build:all`, and `npm run scan:production`. It does not suppress warnings or change test assertions. Run individual commands when diagnosing failures. Use `npm run test:watch` for test development.

## Development and platform builds

```bash
npm run dev                 # local Vite server; no partner cabinet required
npm run build:web
npm run build:vk
npm run build:ok
npm run build:yandex
npm run build:all
```

Build folders are `dist-web/`, `dist-vk/`, `dist-ok/`, and `dist-yandex/`. The build copies only the explicit runtime asset allowlist, not the historical `public/assets` tree. The production scan records file and bundle sizes, checks the image/audio budgets, and rejects development fixtures, legacy-flow symbols/assets, credentials-like patterns, source paths and reference package strings.

### Development reference UI lab

`http://localhost:3000/?uiLab=1` opens a development-only catalogue of 77 non-advertising sprites extracted from the supplied reference APK. Advertising images and the bottom banner area are excluded. The lab supports category filters, scrolling and per-asset source dimensions; it is not enabled in production builds and does not change the production asset allowlist. See `docs/review/reference-ui/README.md`.

`npm run test:e2e:t209` and `npm run test:e2e:t212` run browser evidence probes. They require Playwright and an installed Chromium; set `CHROMIUM_EXECUTABLE_PATH` only if Chromium is not at Playwright's default path. T-212 takes at least five minutes for its timed session; for focused reproduction set `T212_ONLY` to one of `platforms`, `offline`, `transitions`, or `session` before running the same command. The T-212 script writes JSON, logs and screenshots under `docs/review/t212/evidence/`. For a local live preview, bind Vite to `0.0.0.0`. E2E results include requested browser viewports, error/request logs and screenshots; a mocked SDK response is not a live-platform pass.

## Web offline behavior

The Web build registers a same-origin service worker when served from HTTPS or localhost. On first online visit it caches the app shell and warms same-origin JS/CSS/images/fonts/audio observed by the page. Subsequent app-shell navigation is network-first with a cached-shell fallback; static assets use cache-first with background refresh. Only static file extensions under the app scope are eligible. Cross-origin SDKs, API/cloud endpoints and ad/payment routes are not cached. The cache is versioned as `word-cross-web-shell-v2`; when the worker changes, activation removes older caches and the updated shell is fetched online before going offline again. Local save data remains governed by the existing version-1 repository; the worker does not simulate cloud saves.

## Content and platform boundary

Production content is maintained in `src/data/crossword-content.json`, validated with `npm run validate:levels`, and kept separate from the development fixtures under `tests/fixtures/`. The four adapters live in `src/platform/`. If a partner SDK is missing, rejects initialization, times out, or cannot show an ad, the local game remains playable and rewarded inventory is not granted without the partner's confirmed reward callback. Real VK/OK/Yandex iframe/cabinet flows require the corresponding HTTPS/live account environment and are not represented by local mocks.

The Web-only offline cache is an app-shell cache, not an online feature. The data checksum salt in `.env.example`/platform environment files is embedded in client code and is **not** a secret or encryption boundary. Never place credentials in `VITE_*` variables.

## T-210 local retention features

The Home screen exposes an offline daily level, saved statistics and a coin-only shop. Daily selection rotates deterministically through production puzzles sorted by authored `order`, using the device's local `YYYY-MM-DD`; the daily attempt/completion is stored separately from campaign completion and never unlocks campaign progression or grants campaign coins. Statistics count a level once on first completion (including a separate daily completion), use completed model answers as solved words, record mistake/help counters from the model, and time only visible active play; average time is rounded to the nearest millisecond. The coin shop prices are centralized in `src/game/crosswordShopConfig.js` (hint 10, review 10, 50/50 15) and purchases use the existing atomic operation journal. Rewarded hints/reviews are granted only by a confirmed platform callback; close, failure, unavailable and timeout do not grant inventory.

## Frozen P0 semantics

Do not edit authored production content/stable puzzle IDs, `QuotePuzzleModel`/validator rules, campaign progression routes, save schema v1, campaign rewards, tutorial/replay reward 0, locks/50-50 guards, Fact heading/next order/final no-next, or the accepted T-209 responsive/audio/touch behavior without a separately reviewed task. T-210 features are additive; T-211 lives/quests and T-103 payments remain out of scope.

## Documentation

- `docs/PLATFORMS.md` — platform architecture and integration boundaries.
- `docs/PUBLISH_VK_OK.md` — publishing context; live cabinet requirements remain external.
- `docs/review/t209/T209-WORKER-REPORT.md` — accepted T-209 implementation/evidence record.
- `docs/review/t212/T212-WORKER-REPORT.md` — T-212 worker evidence and controller handoff report.
