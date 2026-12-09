import { describe, expect, it } from 'vitest';
import productionContent from '../src/data/crossword-content.json';
import pilotSource from '../content-src/pilot-20.json';
import rightsRegistry from '../content-src/pilot-rights-registry.json';
import { analyzePlaytestEvents, auditPilotContent, auditPilotLocks, validateRightsRegistry } from '../scripts/lib/pilot-quality.mjs';

const puzzle = {
    id: 'pilot-test-01', order: 13, mode: 'definition', topicId: 'nature',
    answers: [{ id: 'a1', answer: 'ЛЕС' }, { id: 'a2', answer: 'РЕКА' }],
};
const start = (id = 'pilot-test-01', resumed = false) => ({
    name: 'puzzle_start',
    params: { puzzle_id: id, topic_id: 'nature', mode: 'definition', daily: false, resumed },
});
const complete = (id = 'pilot-test-01', duration_sec = 40, mistakes = 2, hints_used = 1) => ({
    name: 'puzzle_complete',
    params: { puzzle_id: id, mode: 'definition', daily: false, duration_sec, mistakes, hints_used, reviews_used: 0, reward: 10 },
});
const abandon = (id = 'pilot-test-01', duration_sec = 20) => ({
    name: 'puzzle_abandon',
    params: { puzzle_id: id, mode: 'definition', daily: false, progress_bucket: '26_50', duration_sec },
});

describe('pilot rights and editorial audit', () => {
    it('accepts the real pilot registry while keeping human approval explicitly pending', () => {
        const result = auditPilotContent({ source: pilotSource, compiled: productionContent, registry: rightsRegistry });
        expect(result.ok, JSON.stringify(result.errors, null, 2)).toBe(true);
        expect(result.stats).toMatchObject({
            puzzles: 20,
            answers: 121,
            uniqueAnswers: 121,
            uniqueQuotes: 20,
            humanApproval: { pending: 20, approved: 0 },
        });
        expect(result.warnings.some(({ code }) => code === 'HUMAN_REVIEW_PENDING')).toBe(true);
        expect(result.warnings.filter(({ code }) => code === 'HUMAN_REVIEW_PENDING')).toHaveLength(20);
    });

    it('rejects duplicate answers and clues that reveal their answer', () => {
        const source = JSON.parse(JSON.stringify(pilotSource));
        source.puzzles[1].answers[0].answer = source.puzzles[0].answers[0].answer;
        source.puzzles[1].answers[0].clue = `Прямая подсказка: ${source.puzzles[0].answers[0].answer}.`;
        const result = auditPilotContent({ source, compiled: productionContent, registry: rightsRegistry });
        expect(result.ok).toBe(false);
        expect(result.errors.map(({ code }) => code)).toEqual(expect.arrayContaining(['DUPLICATE_ANSWER', 'CLUE_CONTAINS_ANSWER']));
    });

    it('requires URL, evidence, attribution and human approval for external rights', () => {
        const registry = {
            schemaVersion: 1,
            sources: [{ id: 'external', kind: 'licensed-external', rightsBasis: 'A claimed external license.', commercialUse: 'allowed-by-license' }],
            puzzles: Object.fromEntries(pilotSource.puzzles.map(({ id }) => [id, {
                sourceId: 'external', quoteSourceId: 'external', questionSourceId: 'external', factSourceId: 'external',
                editorialStatus: 'agent-reviewed', humanApproval: 'pending',
            }])),
        };
        const result = validateRightsRegistry(registry, pilotSource.puzzles.map(({ id }) => id));
        expect(result.ok).toBe(false);
        expect(result.errors.map(({ code }) => code)).toEqual(expect.arrayContaining([
            'RIGHTS_EXTERNAL_URL', 'RIGHTS_EVIDENCE', 'RIGHTS_ATTRIBUTION', 'RIGHTS_EXTERNAL_NOT_APPROVED',
        ]));
    });
});

describe('pilot lock progression', () => {
    it('keeps every level startable and completable with the intended lock bands', () => {
        const result = auditPilotLocks({
            compiled: productionContent,
            puzzleIds: pilotSource.puzzles.map(({ id }) => id),
        });
        expect(result.ok, JSON.stringify(result.errors, null, 2)).toBe(true);
        expect(result.stats).toEqual({
            puzzles: 20,
            locks: 24,
            maxSolvePasses: 2,
            allStartable: true,
            allComplete: true,
        });
        expect(result.puzzles.filter(({ order }) => order <= 28).every(({ lockCount }) => lockCount === 1)).toBe(true);
        expect(result.puzzles.filter(({ order }) => order >= 29).every(({ lockCount }) => lockCount === 2)).toBe(true);
        expect(result.puzzles.filter(({ order }) => order >= 25 && order <= 28).every(({ solvePasses }) => solvePasses === 2)).toBe(true);
        expect(result.puzzles.every(({ fullyEditableAnswers }) => fullyEditableAnswers >= 3)).toBe(true);
    });
});

describe('pilot playtest aggregation', () => {
    it('computes terminal completion/abandon rates, time, mistakes, and help usage', () => {
        const events = [
            start(), start(), start(),
            complete('pilot-test-01', 30, 1, 0),
            complete('pilot-test-01', 50, 3, 3),
            abandon('pilot-test-01', 15),
            { name: 'hint_use', params: { puzzle_id: 'pilot-test-01', mode: 'definition', remaining_bucket: '3_5' } },
            { name: 'hint_use', params: { puzzle_id: 'pilot-test-01', mode: 'definition', remaining_bucket: '1_2' } },
        ];
        const report = analyzePlaytestEvents(events, {
            puzzles: [puzzle],
            minSample: 2,
            now: '2026-12-09T00:00:00.000Z',
        });
        expect(report.result).toBe('PASS');
        expect(report.dataset).toBe('player-events');
        expect(report.totals).toMatchObject({ starts: 3, completions: 2, abandons: 1, terminalAttempts: 3, completionRate: 0.667, abandonRate: 0.333 });
        expect(report.puzzles[0]).toMatchObject({
            starts: 3,
            completions: 2,
            abandons: 1,
            medianDurationSec: 40,
            p90DurationSec: 48,
            mistakesPerCompletion: 2,
            mistakesPerAnswer: 1,
            hintsPerCompletion: 1.5,
            hintEvents: 2,
            status: 'review',
        });
        expect(report.puzzles[0].anomalies).toEqual(expect.arrayContaining(['high-mistakes', 'high-hints']));
        expect(report.privacy).not.toMatch(/answer text|quote text/iu);
    });

    it('marks small samples as collect-more rather than declaring a difficulty verdict', () => {
        const report = analyzePlaytestEvents([start(), complete()], { puzzles: [puzzle], minSample: 5 });
        expect(report.puzzles[0]).toMatchObject({ status: 'collect-more', anomalies: ['insufficient-sample'] });
    });

    it('rejects unsafe answer/quote payloads instead of analyzing them', () => {
        const events = [start(), complete(), { name: 'puzzle_complete', params: { ...complete().params, answer: 'СЕКРЕТ' } }];
        const report = analyzePlaytestEvents({ synthetic: true, events }, { puzzles: [puzzle], minSample: 1 });
        expect(report.dataset).toBe('synthetic');
        expect(report.result).toBe('FAIL');
        expect(report.dataQuality.rejectedEvents).toBe(1);
        expect(report.dataQuality.errors[0].details.some(({ reason }) => reason === 'forbidden_key')).toBe(true);
        expect(report.notes[0]).toContain('SYNTHETIC DATA');
    });
});
