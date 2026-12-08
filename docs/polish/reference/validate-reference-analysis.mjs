#!/usr/bin/env node
// Reproducible controller-style review of R1–R9. Evidence only; no runtime edits.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const checks = [];
const failures = [];
const warnings = [
    'Reference evidence is not a runtime/publication allowlist.',
    'Live VK/OK analytics, real devices, legal/store approval and moderation remain external BLOCKED/UNVERIFIED gates.',
    'This review validates the analysis/backlog, not the not-yet-authorized polish implementation.',
];

function check(id, condition, details) {
    checks.push({ id, pass: Boolean(condition), details });
    if (!condition) failures.push(`${id}: ${details}`);
}
function read(relativePath) { return fs.readFileSync(path.join(root, relativePath)); }
function json(relativePath) { return JSON.parse(read(relativePath).toString('utf8')); }
function exists(relativePath) { return fs.existsSync(path.join(root, relativePath)); }
function sha256(relativePath) { return crypto.createHash('sha256').update(read(relativePath)).digest('hex'); }
function jpegSize(buffer) {
    if (buffer[0] !== 0xff || buffer[1] !== 0xd8) throw new Error('not JPEG');
    let offset = 2;
    while (offset < buffer.length) {
        while (buffer[offset] === 0xff) offset += 1;
        const marker = buffer[offset++];
        if (marker === 0xd9 || marker === 0xda) break;
        const length = buffer.readUInt16BE(offset);
        if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
            return [buffer.readUInt16BE(offset + 5), buffer.readUInt16BE(offset + 3)];
        }
        offset += length;
    }
    throw new Error('JPEG SOF not found');
}
function csvRows(relativePath) {
    const text = read(relativePath).toString('utf8').trim();
    const lines = text.split(/\r?\n/);
    return { header: lines[0].split(','), count: lines.length - 1 };
}

const required = [
    'docs/polish/REFERENCE_STUDY_PLAN.md',
    'docs/polish/ACCEPTANCE.md',
    'docs/polish/POLISH_BACKLOG.md',
    'docs/polish/reference/unknowns-and-risks.md',
    'docs/polish/reference/source-inventory.md',
    'docs/polish/reference/source-inventory.json',
    'docs/polish/reference/timeline.md',
    'docs/polish/reference/frames-index.json',
    'docs/polish/reference/contact-sheet-5s.jpg',
    'docs/polish/reference/contact-sheet-10s.jpg',
    'docs/polish/reference/screen-anatomy.md',
    'docs/polish/reference/screen-anatomy.json',
    'docs/polish/reference/game-anatomy.json',
    'docs/polish/reference/menu-anatomy.json',
    'docs/polish/reference/levels-anatomy.json',
    'docs/polish/reference/visual-system.md',
    'docs/polish/reference/measurements.csv',
    'docs/polish/reference/game-styles.json',
    'docs/polish/reference/menu-styles.json',
    'docs/polish/reference/levels-styles.json',
    'docs/polish/reference/image-construction.md',
    'docs/polish/reference/asset-inventory.csv',
    'docs/polish/reference/runtime-asset-inventory.csv',
    'docs/polish/reference/code-data-conventions.md',
    'docs/polish/reference/schema-mapping.csv',
    'docs/polish/reference/gap-analysis.md',
    'docs/polish/reference/current/layout-derived-metrics.json',
    'docs/polish/reference/comparison-home.jpg',
    'docs/polish/reference/comparison-game.jpg',
    'docs/polish/reference/comparison-statistics.jpg',
    'docs/polish/reference/comparison-fact.jpg',
    'docs/polish/reference/reference-plan-review.md',
];
for (const file of required) check(`exists:${file}`, exists(file), 'required R1–R9/evidence artifact');

const inventory = json('docs/polish/reference/source-inventory.json');
check('R1:package-version', inventory.package?.versionName === '7.5.0' && inventory.package?.versionCode === 75046, JSON.stringify(inventory.package));
check('R1:missing-sources-explicit', inventory.available?.sourceCSharpProject === false && inventory.available?.productionCsv === false && inventory.available?.productionLevelCatalog === false, 'source C#/CSV/catalog explicitly unavailable');
for (const source of inventory.sources ?? []) {
    const actualBytes = fs.statSync(path.join(root, source.path)).size;
    check(`R1:size:${source.path}`, actualBytes === source.bytes, `${actualBytes} bytes`);
    check(`R1:sha256:${source.path}`, sha256(source.path) === source.sha256, source.sha256);
}

const frames = json('docs/polish/reference/frames-index.json');
check('R2:20-frames', frames.frames?.length === 20, `${frames.frames?.length ?? 0} frames`);
for (const frame of frames.frames ?? []) {
    const valid = Number.isFinite(frame.timestampSeconds) && frame.videoResolution?.join('x') === '1220x2712'
        && frame.evidenceResolution?.length === 2 && frame.state && frame.observation && frame.screenshot && frame.confidence === 'observed';
    check(`R2:frame-metadata:${frame.file}`, valid, JSON.stringify({ timestamp: frame.timestampSeconds, state: frame.state, confidence: frame.confidence }));
    const framePath = `docs/polish/reference/${frame.file}`;
    if (exists(framePath)) {
        const actual = jpegSize(read(framePath));
        check(`R2:frame-resolution:${frame.file}`, actual.join('x') === frame.evidenceResolution.join('x'), `${actual.join('x')} actual`);
    } else check(`R2:frame-exists:${frame.file}`, false, 'missing frame');
}

const anatomy = json('docs/polish/reference/screen-anatomy.json');
const screenNames = ['game', 'menu', 'levels', 'factWin', 'settings', 'statistics', 'tutorial'];
for (const name of screenNames) {
    const entry = anatomy.screens?.[name];
    check(`R3:screen:${name}`, Boolean(entry?.root && entry?.status), entry?.status ?? 'missing');
    if (entry?.source && exists(entry.source)) check(`R3:source:${name}`, true, entry.source);
    else check(`R3:source:${name}`, false, entry?.source ?? 'missing source');
}
const measurements = csvRows('docs/polish/reference/measurements.csv');
check('R4:measurements-rows', measurements.count >= 279, `${measurements.count} rows`);
const assetInventory = csvRows('docs/polish/reference/asset-inventory.csv');
check('R5:reference-asset-rows', assetInventory.count === 274, `${assetInventory.count} rows`);
const runtimeAssets = csvRows('docs/polish/reference/runtime-asset-inventory.csv');
check('R5:runtime-asset-rows', runtimeAssets.count === 42, `${runtimeAssets.count} rows (34 images + 6 audio + 2 fonts)`);
const schemaMapping = csvRows('docs/polish/reference/schema-mapping.csv');
check('R6:schema-mapping-rows', schemaMapping.count >= 30, `${schemaMapping.count} rows`);

const gap = read('docs/polish/reference/gap-analysis.md').toString('utf8');
for (let n = 1; n <= 8; n += 1) check(`R7:gap:G-0${n}`, gap.includes(`G-0${n}`), 'classified gap');
for (const severity of ['P0', 'P1', 'P2', 'OUT']) check(`R7:severity:${severity}`, gap.includes(severity), 'severity present');
const backlog = read('docs/polish/POLISH_BACKLOG.md').toString('utf8');
const taskIds = [...backlog.matchAll(/^## (BP-[0-9A-Z]+) —/gm)].map((match) => match[1]);
check('R8:task-count', taskIds.length === 10, taskIds.join(', '));
for (const id of taskIds) {
    const section = backlog.slice(backlog.indexOf(`## ${id} —`), backlog.indexOf('\n---', backlog.indexOf(`## ${id} —`)));
    for (const field of ['Gap:', 'Acceptance:', 'Зависимости:', 'Scope:', 'Non-goals:', 'Файлы-кандидаты:', 'Evidence']) {
        check(`R8:${id}:${field}`, section.includes(field), field);
    }
}
const unknowns = read('docs/polish/reference/unknowns-and-risks.md').toString('utf8');
for (const term of ['Production CSV', 'Противоречия', 'Risk register', 'External gates', 'non-goals']) check(`R9:${term}`, unknowns.includes(term), 'required risk/unknown section');

const metrics = json('docs/polish/reference/current/layout-derived-metrics.json');
check('R7:metrics-v2', metrics.schemaVersion === 2 && metrics.profiles?.length === 5, `schema=${metrics.schemaVersion}, profiles=${metrics.profiles?.length}`);
for (const profile of metrics.profiles ?? []) {
    check(`R7:fact-cta:${profile.name}`, profile.fact?.ctaZoneCssHeight >= 44, `${profile.fact?.ctaZoneCssHeight} CSS px`);
    if (profile.viewport[0] <= 430 && !profile.name.startsWith('1440')) {
        check(`R7:detected-small-quote-code:${profile.name}`, profile.quote?.symbolFontCss < 10, `${profile.quote?.symbolFontCss} CSS px`);
    }
}

// Frozen-scope check: no tracked runtime/source-file modifications.
const runtimeDiff = execFileSync('git', ['diff', '--name-only', '--', 'src', 'public', 'index.html', 'package.json', 'package-lock.json', 'vite.config.js'], { cwd: root, encoding: 'utf8' }).trim();
check('scope:no-runtime-diff', runtimeDiff === '', runtimeDiff || 'no tracked runtime changes');
const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    head,
    reviewType: 'controller-style automated evidence validation',
    result: failures.length ? 'FAIL' : 'PASS',
    summary: {
        checks: checks.length,
        passed: checks.filter((item) => item.pass).length,
        failed: failures.length,
        sourcesHashed: inventory.sources?.length ?? 0,
        frames: frames.frames?.length ?? 0,
        backlogTasks: taskIds.length,
    },
    failures,
    warnings,
    checks,
};
const output = path.join(root, 'docs/polish/evidence/reference-plan-review.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ result: report.result, summary: report.summary, failures }, null, 2));
if (failures.length) process.exitCode = 1;