#!/usr/bin/env node
/**
 * Offline playtest aggregator for sanitized `keyword:analytics` exports.
 * Usage: npm run playtest:analyze -- --input path/to/events.json [--output path] [--min-sample 5]
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzePlaytestEvents } from './lib/pilot-quality.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const valueOf = (flag) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : null;
};
if (!valueOf('--input')) {
    console.error('Usage: npm run playtest:analyze -- --input <events.json> [--output <report.json>] [--min-sample 5]');
    console.error('Input is a getAnalyticsEvents()/keyword:analytics export or { "synthetic": true, "events": [...] }.');
    process.exit(1);
}
const inputPath = path.resolve(root, valueOf('--input'));
const input = JSON.parse(await readFile(inputPath, 'utf8'));
const synthetic = !Array.isArray(input) && input?.synthetic === true;
const requestedOutput = valueOf('--output');
const defaultOutput = path.join(root, 'docs/review/pilot-20', synthetic ? 'playtest-report.synthetic.json' : 'playtest-report.json');
const outputPath = requestedOutput ? path.resolve(root, requestedOutput) : defaultOutput;
if (synthetic && /playtest-report\.json$/u.test(outputPath)) {
    console.error('Synthetic data must not overwrite the real playtest report. Choose a *.synthetic.json output path.');
    process.exit(1);
}
const minSample = Number(valueOf('--min-sample') ?? 5);
const content = JSON.parse(await readFile(path.join(root, 'src/data/crossword-content.json'), 'utf8'));
const report = analyzePlaytestEvents(input, {
    puzzles: content.puzzles,
    minSample: Number.isSafeInteger(minSample) && minSample > 0 ? minSample : 5,
});
await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
    result: report.result,
    dataset: report.dataset,
    inputEvents: report.dataQuality.inputEvents,
    acceptedEvents: report.dataQuality.acceptedEvents,
    rejectedEvents: report.dataQuality.rejectedEvents,
    completions: report.totals.completions,
    abandons: report.totals.abandons,
    puzzlesToReview: report.puzzles.filter(({ status }) => status === 'review').map(({ id }) => id),
    output: path.relative(root, outputPath),
}, null, 2));
if (report.result !== 'PASS') process.exitCode = 1;
