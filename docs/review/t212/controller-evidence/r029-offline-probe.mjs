import { chromium } from 'playwright';
import crypto from 'node:crypto';

const origin = process.argv[2];
const output = process.argv[3];
if (!origin || !output) throw new Error('Usage: r029-offline-probe.mjs ORIGIN OUTPUT');

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
const page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
const failedRequests = [];
const httpErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
page.on('requestfailed', (request) => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
page.on('response', (response) => { if (response.status() >= 400) httpErrors.push({ url: response.url(), status: response.status() }); });
const hash = async (locator) => crypto.createHash('sha256').update(await locator.screenshot()).digest('hex');
const logicalTap = async (x, y) => {
    const box = await page.locator('canvas').boundingBox();
    await page.mouse.click(box.x + box.width * x / 610, box.y + box.height * y / logicalHeight);
};
const viewport = page.viewportSize();
const logicalHeight = Math.max(1084, Math.min(1356, Math.round(610 * viewport.height / viewport.width)));
const readSave = () => page.evaluate(() => {
    const key = Object.keys(localStorage).find((item) => item.endsWith('cross:save:v1')) ?? null;
    const raw = key ? localStorage.getItem(key) : null;
    if (!raw) return { key, data: null };
    const { hash, ...data } = JSON.parse(raw);
    return { key, data };
});

await page.goto(origin, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForFunction(() => document.querySelector('canvas')?.width > 0, null, { timeout: 30000 });
await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30000 });
await page.waitForFunction(async () => {
    const eligible = performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => {
        try { const url = new URL(name); return url.origin === location.origin && /\.(?:js|mjs|css|html|png|jpe?g|webp|svg|ico|ttf|woff2?|wav|ogg)$/iu.test(url.pathname) && !url.pathname.endsWith('/sw.js'); }
        catch { return false; }
    });
    const keys = await (await caches.open('word-cross-web-shell-v1')).keys();
    const cached = new Set(keys.map((request) => new URL(request.url).pathname));
    return eligible.length >= 8 && eligible.every((url) => cached.has(new URL(url).pathname));
}, null, { timeout: 30000 });

const cache = await page.evaluate(async () => ({
    keys: await caches.keys(),
    urls: (await (await caches.open('word-cross-web-shell-v1')).keys()).map((request) => request.url),
}));
const jsPath = new URL(cache.urls.find((url) => /\.js$/u.test(new URL(url).pathname))).pathname;
const varyProbe = await fetch(`${origin}${jsPath}`, { headers: { Origin: origin } });
const vary = varyProbe.headers.get('vary');
const cachedJs = await page.evaluate(async (pathname) => {
    const cache = await caches.open('word-cross-web-shell-v1');
    const request = (await cache.keys()).find((item) => new URL(item.url).pathname === pathname);
    const response = request ? await cache.match(request, { ignoreVary: true }) : null;
    return { requestFound: Boolean(request), requestOrigin: request?.headers.get('origin') ?? null,
        responseVary: response?.headers.get('vary') ?? null };
}, jsPath);
const online = await page.evaluate(() => ({ canvas: Boolean(document.querySelector('canvas')),
    controller: Boolean(navigator.serviceWorker.controller) }));

await context.setOffline(true);
await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForFunction(() => document.querySelector('canvas')?.width > 0, null, { timeout: 30000 });
await page.waitForTimeout(2500);
const offlineHome = await page.evaluate(() => ({ canvas: Boolean(document.querySelector('canvas')),
    controller: Boolean(navigator.serviceWorker.controller) }));
const homeHash = await hash(page.locator('canvas'));

await logicalTap(305, logicalHeight - 78);
await page.waitForTimeout(2200);
const ctaHash = await hash(page.locator('canvas'));

const scale = logicalHeight / 1084;
const touchTarget = Math.ceil(44 * logicalHeight / viewport.height);
const cardHeight = Math.min(450, logicalHeight * 0.52);
const buttonHeight = Math.max(60, touchTarget);
const tutorialButtonY = logicalHeight * 0.52 + cardHeight / 2 - buttonHeight / 2 - 12;
await logicalTap(305, tutorialButtonY);
await page.waitForTimeout(900);
const playableHash = await hash(page.locator('canvas'));
const saveBeforeInput = await readSave();

const keyboardHeight = Math.round(522 * scale);
const keyTop = logicalHeight - keyboardHeight + Math.round(105 * scale);
const keyRowGap = Math.round(76 * scale);
const keyWidth = Math.max(touchTarget, 43);
const keyGap = 3;
const letters = 'ВАПРОЛД';
const totalWidth = letters.length * keyWidth + (letters.length - 1) * keyGap;
const keyStartX = 305 - totalWidth / 2 + keyWidth / 2;
const keyA = { x: keyStartX + keyWidth + keyGap, y: keyTop + 2 * keyRowGap };
await logicalTap(keyA.x, keyA.y);
await page.waitForTimeout(1000);
const inputHash = await hash(page.locator('canvas'));
const saveAfterInput = await readSave();
const entered = saveAfterInput.data?.attempts?.tutorial_ru?.snapshot?.entries?.q1?.[0]?.entered ?? null;

const visual = {
    homeHash, ctaHash, playableHash, inputHash,
    homeToCtaChanged: homeHash !== ctaHash,
    ctaToPlayableChanged: ctaHash !== playableHash,
    inputChanged: playableHash !== inputHash,
};
const result = {
    review: 'R-029', result: 'PASS', origin, server: 'vite preview --mode web serving production dist-web',
    varyProbe: { url: jsPath, status: varyProbe.status, vary }, cachedJs,
    online, offlineHome, visual,
    input: { key: 'А', keyPoint: keyA, savedEnteredLetter: entered,
        saveKey: saveAfterInput.key, saveChanged: JSON.stringify(saveBeforeInput.data) !== JSON.stringify(saveAfterInput.data) },
    errors: { pageErrors, consoleErrors, failedRequests, httpErrors },
};
if (!vary?.toLowerCase().split(',').map((item) => item.trim()).includes('origin')) result.result = 'FAIL';
if (!offlineHome.canvas || !offlineHome.controller) result.result = 'FAIL';
if (!visual.homeToCtaChanged || !visual.ctaToPlayableChanged || !visual.inputChanged) result.result = 'FAIL';
if (entered !== 'А' || !result.input.saveChanged) result.result = 'FAIL';
if (pageErrors.length || consoleErrors.length || failedRequests.length || httpErrors.length) result.result = 'FAIL';
console.log(JSON.stringify(result, null, 2));
const fs = await import('node:fs/promises');
await fs.writeFile(output, `${JSON.stringify(result, null, 2)}\n`);
await browser.close();
if (result.result !== 'PASS') process.exitCode = 1;