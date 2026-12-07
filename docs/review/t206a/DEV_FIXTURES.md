# T-206A development fixtures

The four-mode fixtures are reachable only from a Vite development build. Start the normal dev server, then open the game with one of these exact query examples:

- `?devPuzzle=dev-definition-01` or `dev-definition-02`
- `?devPuzzle=dev-synonym-01` or `dev-synonym-02`
- `?devPuzzle=dev-antonym-01` or `dev-antonym-02`
- `?devPuzzle=dev-compose-01` or `dev-compose-02`
- Other validation fixtures: `dev-allow-unused` and `dev-yo-normalization`

The flag is read from the current page URL. Navigate Home → game as usual; the game scene loads the requested ID. Without the flag, with an unknown ID, or in a production build, the exact embedded `tutorial_ru` remains the selected puzzle. Fixture attempts use their own puzzle IDs and a separate `dev` topic cursor; fixtures do not award production completion/rewards.

Do not add fixtures to the embedded production content registry. The loader dynamically imports the fixture registry only when `import.meta.env.DEV` is true and a non-empty `devPuzzle` query parameter was explicitly supplied.
