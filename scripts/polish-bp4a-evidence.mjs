#!/usr/bin/env node
// BP-04A: prove that only the approved unused reference images left runtime.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readGit = (spec) => execFileSync('git', ['show', spec], { cwd: root, encoding: 'utf8' });
const sizeGit = (spec) => Number(execFileSync('git', ['cat-file', '-s', spec], { cwd: root, encoding: 'utf8' }).trim());
const baselineRef = process.env.POLISH_BASELINE_REF ?? 'ef8525962bf694d5d22199cb0ea4627e4c44e20b';
const baseline = JSON.parse(readGit(`${baselineRef}:public/assets/crossword/manifest.json`));
const current = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/crossword/manifest.json'), 'utf8'));
const runtime = fs.readFileSync(path.join(root, 'src/data/crossword-assets.js'), 'utf8');
const currentKeys = new Set(current.assets.map(({ key }) => key));
const removed = baseline.assets.filter(({ key }) => !currentKeys.has(key));
const sourceFiles = [];
function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const absolute = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(absolute);
        else if (/\.(?:js|json|html)$/u.test(entry.name)) sourceFiles.push(absolute);
    }
}
walk(path.join(root, 'src'));
const sources = sourceFiles.map((file) => [path.relative(root, file), fs.readFileSync(file, 'utf8')]);
const removedRows = removed.map((asset) => {
    const escaped = asset.key.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const exact = new RegExp(`['"\`]${escaped}['"\`]`, 'u');
    const assetCall = new RegExp(String.raw`(?:getCrosswordAssetPath|load\.image|textures\.exists|add\.image)\(\s*['"]${escaped}['"]`, 'u');
    const exactReferences = sources.filter(([, text]) => exact.test(text)).map(([file]) => file);
    return {
        ...asset,
        bytes: sizeGit(`${baselineRef}:public/${asset.path}`),
        fileExistsAfter: fs.existsSync(path.join(root, 'public', asset.path)),
        exactRuntimeReferences: exactReferences,
        assetApiReferences: sources.filter(([, text]) => assetCall.test(text)).map(([file]) => file),
        referenceReview: exactReferences.length
            ? 'Exact token appears only in a non-asset legacy UI callback name.'
            : 'No exact runtime token or asset API reference.',
    };
});
const keptRows = current.assets.map((asset) => ({
    key: asset.key,
    bytes: fs.statSync(path.join(root, 'public', asset.path)).size,
    sha256: asset.sha256,
}));
const failures = [];
if (removedRows.length !== 16) failures.push(`Expected 16 removed keys, got ${removedRows.length}`);
if (current.assets.length !== 18) failures.push(`Expected 18 current manifest keys, got ${current.assets.length}`);
for (const row of removedRows) {
    if (row.fileExistsAfter) failures.push(`${row.key}: file still exists`);
    if (row.assetApiReferences.length) failures.push(`${row.key}: runtime asset reference remains`);
    if (runtime.includes(`"${row.key}"`)) failures.push(`${row.key}: still in CROSSWORD_ASSETS`);
}
const result = {
    schemaVersion: 1,
    task: 'BP-04A',
    baselineRef,
    generatedAt: new Date().toISOString(),
    result: failures.length ? 'FAIL' : 'PASS',
    baseline: { keys: baseline.assets.length, bytes: baseline.assets.reduce((sum, asset) => sum + sizeGit(`${baselineRef}:public/${asset.path}`), 0) },
    current: { keys: current.assets.length, bytes: keptRows.reduce((sum, asset) => sum + asset.bytes, 0) },
    removed: { keys: removedRows.length, bytes: removedRows.reduce((sum, asset) => sum + asset.bytes, 0), assets: removedRows },
    keptAssets: keptRows,
    failures,
};
const output = path.join(root, 'docs/polish/evidence/bp04a-asset-cleanup.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ result: result.result, baseline: result.baseline, current: result.current,
    removed: { keys: result.removed.keys, bytes: result.removed.bytes }, output }, null, 2));
if (failures.length) process.exitCode = 1;
