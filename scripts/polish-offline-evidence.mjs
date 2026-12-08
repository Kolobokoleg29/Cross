#!/usr/bin/env node
// BP-03: verify the v1 → v2 cache migration and offline reload on production Web.
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 4181;
const origin = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--mode', 'web',
    '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (chunk) => { serverLog += chunk; });
child.stderr.on('data', (chunk) => { serverLog += chunk; });
let browser;
const failures = [];
try {
    const deadline = Date.now() + 30000;
    let ready = false;
    while (Date.now() < deadline) {
        if (child.exitCode !== null) throw new Error(`Preview exited: ${serverLog}`);
        try { const response = await fetch(origin); if (response.ok) { ready = true; break; } } catch { /* wait */ }
        await delay(200);
    }
    if (!ready) throw new Error(`Preview did not start: ${serverLog}`);
    let launchOptions = { headless: true };
    try {
        const { default: lambdaChromium } = await import('@sparticuz/chromium');
        launchOptions = { headless: true, args: lambdaChromium.args, executablePath: await lambdaChromium.executablePath() };
    } catch { if (process.env.CHROMIUM_EXECUTABLE_PATH) launchOptions.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH; }
    browser = await chromium.launch(launchOptions);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
    const page = await context.newPage();
    const runtimeErrors = [];
    page.on('pageerror', (error) => runtimeErrors.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') runtimeErrors.push(`console: ${message.text()}`); });
    page.on('requestfailed', (request) => runtimeErrors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`));
    await page.goto(origin, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction(() => document.querySelector('canvas')?.width > 0 && navigator.serviceWorker.controller, null, { timeout: 30000 });
    await page.evaluate(async () => {
        const legacy = await caches.open('word-cross-web-shell-v1');
        await legacy.put(new Request(new URL('./legacy-marker.js', location.href)), new Response('legacy'));
    });
    const cachesWithLegacy = await page.evaluate(() => caches.keys());
    await page.evaluate(async () => {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
    });
    await page.reload({ waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction(() => document.querySelector('canvas')?.width > 0 && navigator.serviceWorker.controller, null, { timeout: 30000 });
    await page.waitForFunction(async () => {
        const keys = await caches.keys();
        if (!keys.includes('word-cross-web-shell-v2') || keys.includes('word-cross-web-shell-v1')) return false;
        const cache = await caches.open('word-cross-web-shell-v2');
        const urls = (await cache.keys()).map((request) => new URL(request.url).pathname);
        return urls.some((url) => url.endsWith('.js')) && urls.some((url) => /\.(?:wav|ogg)$/u.test(url));
    }, null, { timeout: 30000 });
    const cachesAfterActivation = await page.evaluate(() => caches.keys());
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => document.querySelector('canvas')?.width > 0, null, { timeout: 30000 });
    await delay(5000);
    const offline = await page.evaluate(() => ({
        canvas: Boolean(document.querySelector('canvas')),
        controller: Boolean(navigator.serviceWorker.controller),
        title: document.title,
        canvasSize: (() => { const canvas = document.querySelector('canvas'); return canvas ? [canvas.width, canvas.height] : null; })(),
    }));
    await page.screenshot({ path: path.join(root, 'docs/polish/evidence/bp03-offline-home.png') });
    if (!cachesWithLegacy.includes('word-cross-web-shell-v1')) failures.push('Legacy cache fixture was not created');
    if (cachesAfterActivation.includes('word-cross-web-shell-v1')) failures.push('v1 cache survived activation');
    if (!cachesAfterActivation.includes('word-cross-web-shell-v2')) failures.push('v2 cache missing after activation');
    if (!offline.canvas || !offline.controller) failures.push('Offline reload did not render a controlled canvas');
    if (runtimeErrors.length) failures.push(`Offline runtime errors: ${runtimeErrors.join('; ')}`);
    const result = {
        schemaVersion: 1,
        task: 'BP-03',
        generatedAt: new Date().toISOString(),
        result: failures.length ? 'FAIL' : 'PASS',
        cachesWithLegacy,
        cachesAfterActivation,
        offline,
        screenshot: 'bp03-offline-home.png',
        failures,
    };
    const output = path.join(root, 'docs/polish/evidence/bp03-offline-cache.json');
    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.writeFile(output, `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify(result, null, 2));
    if (failures.length) process.exitCode = 1;
} catch (error) {
    console.error(error);
    process.exitCode = 1;
} finally {
    await browser?.close();
    child.kill('SIGTERM');
}
