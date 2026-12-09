# Crossword content source, license and validation record

## Dataset boundary and provenance

- `src/data/crossword-content.json` is the versioned static production dataset. It contains the accepted embedded `tutorial_ru` followed by 12 original project-authored puzzles. Runtime content remains local JSON; no network content loader or URL-based answer source was added.
- The `tutorial_ru` puzzle is the sole reference-derived production entry and is retained exactly as accepted. It was imported from `reference/apk/tutorial-content-ru.json`; its quote and symbol map are checked against `reference/apk/tutorial-symbol-audit.json`.
- T-206B additions are original in-project editorial text authored on 2026-12-07. Their `source` and `fact.source` values record `project-authored; original project text; 2026-12-07; no external quotation or OCR`. The new puzzle copy contains no attributed quotations, OCR text, answers copied from dictionary articles or randomly selected from word assets, external URL, or third-party source excerpts. These are project-authored records, not a claim of third-party license or attribution.
- The new fact panels are short project-written summaries of general subject knowledge. They do not contain external excerpts or numerical/date claims requiring an external source. Editorial notes and the per-puzzle audit are in `docs/review/t206b/editorial-review.md`.
- Ten development fixtures remain under `tests/fixtures/crossword/valid/`, are `devOnly`, and are not entries in `crossword-content.json`. They are not production progression content.

## Production pack inventory

| Production content | Puzzles | Answers | Definition | Synonym | Antonym | Compose |
|---|---:|---:|---:|---:|---:|---:|
| Accepted tutorial | 1 | 4 | 1 | 0 | 0 | 0 |
| New project-authored pack | 12 | 83 | 4 | 3 | 3 | 2 |
| Total production | 13 | 87 | 5 | 3 | 3 | 2 |

New topic distribution is balanced at three puzzles each: `nature`, `history`, `science`, and `culture`. The tutorial remains order 0; the new stable orders are 1–12. Each new puzzle has 4–9 answers, `devOnly: false`, explicit `livesMode: "off"`, source/fact metadata, and an authored 10-coin reward record. The reward is a uniform content-pack authoring decision only; T-205 economy semantics and completion handling were not changed.

All new quote texts are locally authored short original lines or paired contrasts. Each quote is encoded by its own static symbol map. Every answer symbol occurs in its quote; production `allowUnusedSymbols` is absent. Both compose puzzles have exact case-insensitive letter multisets for every answer's `composeGroups`; their first answers use 3+3 and 4+4 groups respectively. Existing `single`, `double`, `question`, and `doubleQuestion` locks are used only at interior answer positions. No model or lock rules were added.

## Earlier import and asset record

- The locally researched XAPK did not provide a production level catalog or full server fact set. T-206B did not treat OCR, APK text, or development fixtures as production content sources.
- `public/assets/crossword/manifest.json` now records project-created runtime art only (`schemaVersion: 2`, `licenseStatus: project-created`). All 18 former reference-only runtime PNGs were replaced by transparent PNGs exported from original SVG sources in `art-src/`; `play`, `shop`, `daily_card`, and `trophy` were added. Source and runtime SHA-256 values are recorded per asset. Reference files remain evidence only and are not part of the runtime allowlist.

## Format and checks

`src/game/QuoteContentValidator.js` validates the existing content format. Text answers are normalized using Unicode NFKC, uppercase, and `Ё → Е`. A symbol code maps to one normalized letter and vice versa. Production answer codes must all occur in the quote, quote codes must map to an answer letter, and compose groups must match the answer multiset. Lock kinds and boundaries remain governed by the accepted validator/model.

- `npm test` includes production-pack quota, order, topic, source, tutorial fingerprint, dev-isolation, validator, model-autoplay and resume assertions.
- `npm run validate:levels` validates production content and dev fixtures separately and prints mode/topic counts.
- `npm run build:all` builds Yandex, VK, OK and Web targets.
- `docs/review/t206b/content-inventory.json` and `autoplay-report.json` are the machine-readable delivery inventories.

## Known gaps

- The 12-puzzle pack is an authored foundation, not a full commercial catalog or progression path. Production puzzle navigation remains out of scope until T-208.
- The fact panels are original summaries of general knowledge and have project-authored source records; no external citations were added because no external quotation or specialized claim was used.
- Runtime art is generated from project-created SVG sources. The earlier reference-only prototype rasters were replaced on 2026-12-09; the remaining reference catalog is evidence, not a production dependency.
