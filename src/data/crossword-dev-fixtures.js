// This module is dynamically imported only under import.meta.env.DEV.
// Keep development JSON outside the production content/progression registry.
const fixtureModules = import.meta.glob('../../tests/fixtures/crossword/valid/*.json', {
    eager: true,
    import: 'default',
});

const fixturesById = new Map(Object.values(fixtureModules)
    .filter((fixture) => fixture?.devOnly === true && typeof fixture.id === 'string')
    .map((fixture) => [fixture.id, fixture]));

export function getDevPuzzleById(id) {
    return fixturesById.get(id) ?? null;
}

export function getDevPuzzleIds() {
    return [...fixturesById.keys()].sort();
}
