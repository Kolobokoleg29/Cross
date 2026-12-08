import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.resolve(root, process.argv[2] ?? 'docs/review/t212/evidence/bundle-isolation-results.json');
const distributions = ['dist-web', 'dist-vk', 'dist-ok', 'dist-yandex'];
const failures = [];
const builds = [];
const productionPuzzle = JSON.parse(await fs.readFile(path.join(root, 'src/data/crossword-content.json'), 'utf8'));
const fixtureFiles = await fs.readdir(path.join(root, 'tests/fixtures/crossword/valid'));
const fixtureIds = [];
for (const name of fixtureFiles.filter((file) => file.endsWith('.json'))) {
    const fixture = JSON.parse(await fs.readFile(path.join(root, 'tests/fixtures/crossword/valid', name), 'utf8'));
    if (fixture.devOnly === true && typeof fixture.id === 'string') fixtureIds.push(fixture.id);
}
const forbiddenBinary = /\.(?:apk|xapk|mp4|rar|so|dll|exe|wasm|data)$/iu;
const legacyRuntime = /(?:\bWordWheel\b|\bMapScene\b|\bBonusChestModal\b|\bVictoryModal\b|\bVictoryFX\b|\blevelWorker\.js\b|\bDailyRewardModal\b)/u;
const secretPatterns = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/u,
    /\b(?:ghp|github_pat|xox[baprs])_[A-Za-z0-9_-]{20,}\b/u,
    /https?:\/\/[^\s"'<>:]+:[^\s"'<>@]+@/u,
    /(?:client_secret|private_key|store_credentials)\s*[:=]\s*["'][^"']{8,}["']/iu,
];
const externalFontAudio = /https?:\/\/[^\s"'`]+\.(?:woff2?|ttf|otf|mp3|wav|ogg)(?:[?#][^\s"'`]*)?/iu;
const textExtensions = new Set(['.html', '.js', '.mjs', '.css', '.json', '.txt', '.svg']);

async function walk(directory) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) files.push(...await walk(full));
        else if (entry.isFile()) files.push(full);
    }
    return files;
}

for (const distName of distributions) {
    const dist = path.join(root, distName);
    let files;
    try { files = await walk(dist); }
    catch { failures.push(`${distName}: output directory missing`); continue; }
    const hasServiceWorker = files.some((file) => path.basename(file) === 'sw.js');
    if (distName === 'dist-web' && !hasServiceWorker) failures.push(`${distName}: Web service worker missing`);
    if (distName !== 'dist-web' && hasServiceWorker) failures.push(`${distName}: Web-only service worker leaked into platform build`);
    let totalBytes = 0;
    let imageBytes = 0;
    let audioBytes = 0;
    let initialJsCssBytes = 0;
    const listedFiles = [];
    for (const file of files) {
        const relative = path.relative(dist, file).split(path.sep).join('/');
        const ext = path.extname(file).toLowerCase();
        const stat = await fs.stat(file);
        totalBytes += stat.size;
        if (/\.(?:png|jpe?g|webp|svg|avif)$/iu.test(ext)) imageBytes += stat.size;
        if (/\.(?:wav|ogg|mp3|m4a|aac)$/iu.test(ext)) audioBytes += stat.size;
        if (ext === '.js' || ext === '.css') initialJsCssBytes += stat.size;
        listedFiles.push({ path: relative, bytes: stat.size });
        if (forbiddenBinary.test(relative)) failures.push(`${distName}: disallowed binary ${relative}`);
        if (/ui_3|atlas|sprite_04|dictionary|nouns_ru/i.test(relative)) failures.push(`${distName}: unexpected legacy/source asset ${relative}`);
        if (textExtensions.has(ext)) {
            const text = await fs.readFile(file, 'utf8');
            if (/\/home\/user|\/tmp\/|e2b\.app|sandbox/iu.test(text)) failures.push(`${distName}: sandbox/private path in ${relative}`);
            if (/severex|com\.severex\.cross\.word\.puzzle\.logic/iu.test(text)) failures.push(`${distName}: reference package/host in ${relative}`);
            if (legacyRuntime.test(text)) failures.push(`${distName}: legacy runtime symbol in ${relative}`);
            if (/crossword-dev-fixtures|devPuzzle|tests\/fixtures\/crossword/iu.test(text)) failures.push(`${distName}: fixture reference in ${relative}`);
            for (const id of fixtureIds) if (text.includes(id)) failures.push(`${distName}: fixture ID ${id} in ${relative}`);
            for (const pattern of secretPatterns) if (pattern.test(text)) failures.push(`${distName}: credential-like value (${pattern}) in ${relative}`);
            if (externalFontAudio.test(text)) failures.push(`${distName}: external font/audio dependency in ${relative}`);
        }
    }
    if (imageBytes > 15 * 1024 * 1024) failures.push(`${distName}: images exceed 15 MiB (${imageBytes})`);
    if (audioBytes > 5 * 1024 * 1024) failures.push(`${distName}: audio exceeds 5 MiB (${audioBytes})`);

    const manifest = JSON.parse(await fs.readFile(path.join(dist, '.vite/manifest.json'), 'utf8'));
    const entries = Object.entries(manifest);
    const entry = entries.find(([key, value]) => value.isEntry && (key === 'index.html' || value.src === 'src/main.js'))
        ?? entries.find(([, value]) => value.isEntry);
    const initialFiles = new Set();
    const visitChunk = (key) => {
        if (!key || initialFiles.has(key) || !manifest[key]) return;
        initialFiles.add(key);
        for (const imported of manifest[key].imports ?? []) visitChunk(imported);
    };
    if (entry) visitChunk(entry[0]);
    let initialGraphJsCssBytes = 0;
    const initialGraphFiles = [];
    for (const key of initialFiles) {
        const item = manifest[key];
        for (const relative of [item.file, ...(item.css ?? [])]) {
            if (!relative || !/\.(?:js|css)$/iu.test(relative)) continue;
            const bytes = (await fs.stat(path.join(dist, relative))).size;
            initialGraphJsCssBytes += bytes;
            initialGraphFiles.push({ path: relative, bytes });
        }
    }
    const result = {
        name: distName, fileCount: files.length, totalBytes, imageBytes, audioBytes,
        totalJsCssBytes: initialJsCssBytes, initialGraphJsCssBytes, initialGraphFiles,
        budgets: { imagesMaxBytes: 15 * 1024 * 1024, audioMaxBytes: 5 * 1024 * 1024,
            imagesPass: imageBytes <= 15 * 1024 * 1024, audioPass: audioBytes <= 5 * 1024 * 1024 },
        files: listedFiles.sort((a, b) => b.bytes - a.bytes),
    };
    builds.push(result);
}
const report = { generatedAt: new Date().toISOString(), result: failures.length ? 'FAIL' : 'PASS', fixtureIds, builds, failures };
await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ result: report.result, builds: builds.map(({ name, fileCount, totalBytes, imageBytes, audioBytes, initialGraphJsCssBytes }) => ({ name, fileCount, totalBytes, imageBytes, audioBytes, initialGraphJsCssBytes })), failures }, null, 2));
if (failures.length) process.exitCode = 1;
