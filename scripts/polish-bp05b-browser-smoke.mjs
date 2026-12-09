// scripts/polish-bp05b-browser-smoke.mjs
// BP-05B: Web browser smoke for session/start/help/complete/end funnel.
// Requires a running Vite server (default http://127.0.0.1:3000).

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(root, 'docs/polish/evidence/bp05b/browser-smoke.json');
const baseUrl = process.env.BP05B_BASE_URL ?? 'http://127.0.0.1:3000';
const errors = [];
const failedRequests = [];
const externalRequests = [];
const checks = {};

let launchOptions = { headless: true };
try {
    const { default: lambdaChromium } = await import('@sparticuz/chromium');
    launchOptions = {
        headless: true,
        args: lambdaChromium.args,
        executablePath: await lambdaChromium.executablePath(),
    };
} catch {
    if (process.env.CHROMIUM_EXECUTABLE_PATH) {
        launchOptions.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
    }
}
const browser = await chromium.launch(launchOptions);
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
page.on('requestfailed', (request) => failedRequests.push(`${request.url()} ${request.failure()?.errorText ?? ''}`));
page.on('request', (request) => {
    try {
        if (new URL(request.url()).origin !== new URL(baseUrl).origin) externalRequests.push(request.url());
    } catch { /* data/blob URLs are not external network dependencies */ }
});
await page.addInitScript(() => {
    window.__BP05B_ANALYTICS__ = [];
    window.addEventListener('keyword:analytics', (event) => {
        window.__BP05B_ANALYTICS__.push(event.detail);
    });
});

const clickLogical = async (x, y) => {
    const box = await page.locator('canvas').boundingBox();
    if (!box) throw new Error('Phaser canvas not visible');
    const logical = await page.evaluate(() => ({
        width: window.__WORD_CROSS_GAME__.scale.gameSize.width,
        height: window.__WORD_CROSS_GAME__.scale.gameSize.height,
    }));
    await page.mouse.click(
        box.x + (x / logical.width) * box.width,
        box.y + (y / logical.height) * box.height,
    );
};
const eventCount = (name) => page.evaluate(
    (eventName) => window.__BP05B_ANALYTICS__.filter((event) => event.name === eventName).length,
    name,
);
const waitForEvent = (name) => page.waitForFunction(
    (eventName) => window.__BP05B_ANALYTICS__.some((event) => event.name === eventName),
    name,
    { timeout: 12000 },
);

try {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForFunction(
        () => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordHomeScene',
        null,
        { timeout: 20000 },
    );
    await waitForEvent('session_start');
    checks.homeReady = true;

    const logical = await page.evaluate(() => ({
        width: window.__WORD_CROSS_GAME__.scale.gameSize.width,
        height: window.__WORD_CROSS_GAME__.scale.gameSize.height,
    }));
    await clickLogical(305, logical.height - 112);
    await page.waitForFunction(
        () => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordGameScene',
        null,
        { timeout: 12000 },
    );
    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.modeTutorialCard) scene.closeModeTutorial();
    });
    await waitForEvent('puzzle_start');
    checks.puzzleStarted = true;

    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.performHelp('hint');
    });
    await waitForEvent('hint_use');
    checks.helpTracked = true;

    const puzzle = content.puzzles.find(({ id }) => id === 'tutorial_ru');
    await page.evaluate((answers) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        for (let pass = 0; pass < 3; pass += 1) {
            let changed = false;
            for (const answer of answers) {
                scene.model.selectAnswer(answer.id);
                const normalized = answer.answer.toUpperCase().replaceAll('Ё', 'Е');
                for (let index = 0; index < normalized.length; index += 1) {
                    const cell = scene.model.getState().entries[answer.id][index];
                    if (cell.locked || cell.revealed || cell.correct) continue;
                    scene.model.selectCell(answer.id, index);
                    scene.model.inputLetter(normalized[index]);
                    changed = true;
                }
            }
            if (!changed) break;
        }
        scene.renderFromModel();
    }, puzzle.answers.map(({ id, answer }) => ({ id, answer })));
    await page.waitForFunction(
        () => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordFactScene',
        null,
        { timeout: 12000 },
    );
    await waitForEvent('puzzle_complete');
    checks.completionTracked = true;

    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await waitForEvent('session_end');
    checks.sessionEnded = true;

    const events = await page.evaluate(() => window.__BP05B_ANALYTICS__);
    const counts = Object.fromEntries([...new Set(events.map(({ name }) => name))].map((name) => [
        name,
        events.filter((event) => event.name === name).length,
    ]));
    const serialized = JSON.stringify(events);
    checks.oneStartPerAttempt = counts.puzzle_start === 1;
    checks.oneCompletePerAttempt = counts.puzzle_complete === 1;
    checks.noAbandonAfterComplete = !Object.hasOwn(counts, 'puzzle_abandon');
    checks.oneSessionStart = counts.session_start === 1;
    checks.oneSessionEnd = counts.session_end === 1;
    checks.privacy = !/"(?:answer|answers|clue|quote|save|snapshot|token|url|email|phone|title)"|https?:\/\//iu.test(serialized);
    checks.noExternalRequests = externalRequests.length === 0;
    checks.noBrowserErrors = errors.length === 0;

    const report = {
        result: Object.values(checks).every(Boolean) ? 'PASS' : 'FAIL',
        generatedAt: new Date().toISOString(),
        baseUrl,
        viewport: { width: 390, height: 844, deviceScaleFactor: 1 },
        checks,
        counts,
        events,
        errors,
        failedRequests,
        externalRequests,
    };
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify({
        result: report.result,
        output: path.relative(root, outputPath),
        checks,
        counts,
        errors,
        failedRequests,
        externalRequests,
    }, null, 2));
    if (report.result !== 'PASS') process.exitCode = 1;
} finally {
    await browser.close();
}