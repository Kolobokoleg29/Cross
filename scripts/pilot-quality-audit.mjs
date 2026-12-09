#!/usr/bin/env node
/** Offline rights/editorial lint for the pilot. Never imported by runtime. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditPilotContent, auditPilotLocks } from './lib/pilot-quality.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (relativePath) => JSON.parse(await readFile(path.join(root, relativePath), 'utf8'));
const [source, compiled, registry] = await Promise.all([
    readJson('content-src/pilot-20.json'),
    readJson('src/data/crossword-content.json'),
    readJson('content-src/pilot-rights-registry.json'),
]);
const audit = auditPilotContent({ source, compiled, registry });
const progression = auditPilotLocks({ compiled, puzzleIds: source.puzzles.map(({ id }) => id) });
const ok = audit.ok && progression.ok;
const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    packId: source.packId,
    result: ok ? 'PASS' : 'FAIL',
    rightsRegistry: 'content-src/pilot-rights-registry.json',
    stats: audit.stats,
    errors: audit.errors,
    warnings: audit.warnings,
    progression,
    puzzles: audit.puzzles,
};
const outDir = path.join(root, 'docs/review/pilot-20');
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, 'editorial-audit.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
    result: report.result,
    puzzles: audit.stats.puzzles,
    answers: audit.stats.answers,
    uniqueAnswers: audit.stats.uniqueAnswers,
    humanApproval: audit.stats.humanApproval,
    errors: audit.errors.length,
    warnings: audit.warnings.length,
    report: 'docs/review/pilot-20/editorial-audit.json',
}, null, 2));
if (!ok) {
    console.error(JSON.stringify({ editorial: audit.errors, progression: progression.errors }, null, 2));
    process.exitCode = 1;
}
