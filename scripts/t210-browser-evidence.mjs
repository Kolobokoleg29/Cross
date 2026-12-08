import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDir = path.join(root, 'docs/review/t210/evidence');
const baseUrl = process.env.T210_BASE_URL ?? 'http://127.0.0.1:5173';
await fs.mkdir(evidenceDir, { recursive: true });
let launchOptions = { headless: true };
try {
    const { default: bundled } = await import('@sparticuz/chromium');
    launchOptions = { headless: true, args: bundled.args, executablePath: await bundled.executablePath() };
} catch {
    if (process.env.CHROMIUM_EXECUTABLE_PATH) launchOptions.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
}
const browser = await chromium.launch(launchOptions);
const report = { baseUrl, generatedAt: new Date().toISOString(), viewports: [], errors: { page: [], console: [], requests: [] } };
const waitScene = (page, scene) => page.waitForFunction((key) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === key, scene, { timeout: 20_000 });
const namedHit = async (page, name, sceneKey) => page.evaluate(({ name, sceneKey }) => {
    const game = window.__WORD_CROSS_GAME__;
    const scene = game?.scene?.getScene(sceneKey);
    const object = scene?.children?.list?.find((item) => item.type === 'Zone' && item.input && item.name === name);
    if (!object) return null;
    const b = object.getBounds(), c = game.canvas.getBoundingClientRect();
    return { x: c.left + (b.x + b.width / 2) * c.width / scene.scale.gameSize.width,
        y: c.top + (b.y + b.height / 2) * c.height / scene.scale.gameSize.height,
        width: b.width * c.width / scene.scale.gameSize.width, height: b.height * c.height / scene.scale.gameSize.height };
}, { name, sceneKey });
const tap = async (page, name, sceneKey) => {
    const hit = await namedHit(page, name, sceneKey);
    if (!hit) throw new Error(`Missing interactive target ${sceneKey}/${name}`);
    await page.mouse.click(hit.x, hit.y);
    await page.waitForTimeout(150);
    return hit;
};
for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const label = `${viewport.width}x${viewport.height}`;
    page.on('pageerror', (error) => report.errors.page.push(`${label}: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') report.errors.console.push(`${label}: ${message.text()}`); });
    page.on('requestfailed', (request) => report.errors.requests.push(`${label}: ${request.url()} ${request.failure()?.errorText ?? ''}`));
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await waitScene(page, 'CrosswordHomeScene');
    const dailyHit = await tap(page, 'home-daily', 'CrosswordHomeScene');
    await waitScene(page, 'CrosswordGameScene');
    const tut = await namedHit(page, 'mode-tutorial-close', 'CrosswordGameScene');
    if (tut) await tap(page, 'mode-tutorial-close', 'CrosswordGameScene');
    await page.waitForTimeout(500);
    const dailyState = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__);
    const dailyShot = `t210-daily-${label}.png`;
    await page.screenshot({ path: path.join(evidenceDir, dailyShot) });
    const backHit = await tap(page, 'game-back', 'CrosswordGameScene');
    await waitScene(page, 'CrosswordHomeScene');
    await tap(page, 'home-stats', 'CrosswordHomeScene');
    await page.waitForTimeout(120);
    const statsShot = `t210-statistics-${label}.png`;
    await page.screenshot({ path: path.join(evidenceDir, statsShot) });
    const statsClose = await tap(page, 'utility-close', 'CrosswordHomeScene');
    await tap(page, 'home-shop', 'CrosswordHomeScene');
    await page.waitForTimeout(120);
    const shopShot = `t210-shop-${label}.png`;
    await page.screenshot({ path: path.join(evidenceDir, shopShot) });
    const offerHit = await namedHit(page, 'shop-buy:hints', 'CrosswordHomeScene');
    if (!offerHit) throw new Error(`Shop purchase control missing at ${label}`);
    const persistenceBeforeReload = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((item) => item.includes('cross:save:v1'));
        if (!key) return null;
        const parsed = JSON.parse(localStorage.getItem(key));
        return { key, dailyLevel: parsed.dailyLevel, coins: parsed.coins, inventory: parsed.inventory };
    });
    if (!persistenceBeforeReload?.dailyLevel?.records) throw new Error(`Daily record was not persisted at ${label}`);
    await page.reload({ waitUntil: 'networkidle' });
    await waitScene(page, 'CrosswordHomeScene');
    const persistenceAfterReload = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((item) => item.includes('cross:save:v1'));
        const parsed = key ? JSON.parse(localStorage.getItem(key)) : null;
        return { key, dailyLevel: parsed?.dailyLevel, coins: parsed?.coins, inventory: parsed?.inventory };
    });
    if (JSON.stringify(persistenceBeforeReload.dailyLevel) !== JSON.stringify(persistenceAfterReload.dailyLevel)) {
        throw new Error(`Daily record changed across reload at ${label}`);
    }
    report.viewports.push({ viewport, dailyTarget: dailyHit, backTarget: backHit, statsCloseTarget: statsClose,
        dailyState, persistenceBeforeReload, persistenceAfterReload,
        screenshots: [dailyShot, statsShot, shopShot], requiredTargets: ['home-daily', 'home-stats', 'home-shop', 'shop-buy:hints'] });
    await context.close();
}
await browser.close();
report.passed = report.errors.page.length === 0 && report.errors.console.length === 0 && report.errors.requests.length === 0;
await fs.writeFile(path.join(evidenceDir, 't210-browser-results.json'), `${JSON.stringify(report, null, 2)}\n`);
if (!report.passed) throw new Error(`Browser errors detected: ${JSON.stringify(report.errors)}`);
console.log(JSON.stringify(report, null, 2));
