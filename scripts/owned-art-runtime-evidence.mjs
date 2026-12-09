import fs from 'node:fs/promises';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs/polish/evidence/visual-audit/owned-art-runtime');
const baseUrl = process.env.ART_BASE_URL ?? 'http://127.0.0.1:3009';
const fallbackChromium = '/tmp/chromium';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(fallbackChromium) ? fallbackChromium : undefined);
const libraryPath = '/tmp/al2023/lib';
const env = existsSync(libraryPath)
  ? { ...process.env, LD_LIBRARY_PATH: `${libraryPath}:${process.env.LD_LIBRARY_PATH ?? ''}` }
  : process.env;
await fs.mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], env, ...(executablePath ? { executablePath } : {}) });
const errors = [];
const failedRequests = [];
const httpErrors = [];
const externalRequests = [];
const captures = [];
const textureUsage = {};
const runtimeKeys = Object.keys(JSON.parse(await fs.readFile(path.join(root, 'art-src/runtime-map.json'), 'utf8')));

function observe(page, label) {
  page.on('pageerror', (error) => errors.push(`${label}: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`${label}: ${message.text()}`); });
  page.on('requestfailed', (request) => failedRequests.push(`${label}: ${request.url()} ${request.failure()?.errorText ?? ''}`));
  page.on('response', (response) => { if (response.status() >= 400) httpErrors.push(`${label}: ${response.status()} ${response.url()}`); });
  page.on('request', (request) => {
    try { if (new URL(request.url()).origin !== new URL(baseUrl).origin) externalRequests.push(`${label}: ${request.url()}`); } catch { /* data/blob */ }
  });
}
async function waitScene(page, scene, timeout = 20000) {
  await page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === expected, scene, { timeout });
}
async function waitFade(page) {
  await page.waitForFunction(() => {
    const scene = window.__WORD_CROSS_GAME__?.scene.getScenes(true)[0];
    return !scene?.cameras?.main?.fadeEffect?.isRunning;
  });
  await page.waitForTimeout(80);
}
async function screenshot(page, name, state) {
  await waitFade(page);
  await page.screenshot({ path: path.join(outDir, name) });
  captures.push({ name, state });
}
async function captureTextures(page, sceneKey, label = sceneKey) {
  textureUsage[label] = await page.evaluate((key) => {
    const scene = window.__WORD_CROSS_GAME__?.scene.getScene(key);
    return [...new Set(scene.children.list.map((object) => object.texture?.key)
      .filter((key) => key && !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/iu.test(key)))].sort();
  }, sceneKey);
}
async function logicalTap(page, x, y) {
  const { rect, logical } = await page.evaluate(() => ({
    rect: document.querySelector('canvas').getBoundingClientRect(),
    logical: window.__WORD_CROSS_DIAGNOSTICS__?.logicalCanvas ?? [610, 1356],
  }));
  await page.mouse.click(rect.left + x * rect.width / logical[0], rect.top + y * rect.height / logical[1]);
}

for (const viewport of [
  { width: 390, height: 844, name: 'home-390x844.png' },
  { width: 360, height: 640, name: 'home-360x640.png' },
  { width: 1440, height: 1000, name: 'home-desktop-1440x1000.png' },
]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  observe(page, viewport.name);
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await waitScene(page, 'CrosswordHomeScene');
  await page.waitForFunction((keys) => keys.every((key) => window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordHomeScene')?.textures.exists(key)), runtimeKeys);
  await screenshot(page, viewport.name, 'Home with owned runtime icons/illustrations');
  if (viewport.width === 390) {
    await captureTextures(page, 'CrosswordHomeScene');
    await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').openSettings());
    await screenshot(page, 'settings-390x844.png', 'Settings modal on owned 9-slice buttons');
    await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').closeSettings());
    await logicalTap(page, 305, (await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.logicalCanvas[1])) - 76);
    await waitScene(page, 'CrosswordGameScene');
    await page.waitForFunction(() => window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordGameScene')?.model);
    const tutorialClose = await page.evaluate(() => {
      const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
      if (!scene.modeTutorialCard) return false;
      scene.closeModeTutorial();
      return true;
    });
    if (tutorialClose) await page.waitForTimeout(100);
    await screenshot(page, 'game-390x844.png', 'Game cells, keyboard, help icons and back icon');
    await captureTextures(page, 'CrosswordGameScene');
    const puzzle = content.puzzles.find(({ id }) => id === 'tutorial_ru');
    await page.evaluate((definition) => {
      const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
      if (scene.modeTutorialCard) scene.closeModeTutorial();
      for (const answer of definition.answers) {
        const letters = answer.answer.toUpperCase().replaceAll('Ё', 'Е');
        for (let index = 0; index < letters.length; index += 1) {
          const cell = scene.model.getState().entries[answer.id][index];
          if (cell.correct || cell.locked) continue;
          scene.model.selectAnswer(answer.id);
          scene.model.selectCell(answer.id, index);
          scene.model.inputLetter(letters[index]);
        }
      }
      const state = scene.model.getState();
      if (!state.levelComplete) throw new Error('Tutorial did not complete');
      scene.renderFromModel();
      scene.recordCompletion(state);
    }, puzzle);
    await waitScene(page, 'CrosswordFactScene');
    await page.waitForTimeout(600);
    await screenshot(page, 'fact-390x844.png', 'Fact with trophy illustration and owned CTA');
    await captureTextures(page, 'CrosswordFactScene');
  }
  await page.close();
}

// Open a later puzzle with double-question locks to exercise the question
// marker that is absent from the tutorial.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  observe(page, 'locked-game');
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await waitScene(page, 'CrosswordHomeScene');
  await page.evaluate((puzzles) => {
    const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
    for (const puzzle of puzzles.filter(({ order }) => order < 4)) {
      scene.repository.completePuzzle(puzzle.id, { reward: 0 });
    }
  }, content.puzzles);
  await page.reload({ waitUntil: 'networkidle' });
  await waitScene(page, 'CrosswordHomeScene');
  await page.evaluate(() => {
    const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
    scene.selectedPuzzleId = 'science-definition-02';
    scene.refreshHome();
    scene.openGame();
  });
  await waitScene(page, 'CrosswordGameScene');
  await page.waitForFunction(() => window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordGameScene')?.model);
  await page.evaluate(() => {
    const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
    if (scene.modeTutorialCard) scene.closeModeTutorial();
  });
  await page.waitForTimeout(100);
  await screenshot(page, 'game-locks-390x844.png', 'Question-lock markers from owned SVG');
  await captureTextures(page, 'CrosswordGameScene', 'CrosswordLockedGameScene');
  await page.close();
}

const requiredTextures = {
  CrosswordHomeScene: ['logo', 'Coin', 'settings_button_icon', 'daily_card', 'StatisticButtonIcon', 'shop', 'play', 'Button_Small'],
  CrosswordGameScene: ['BackButtonIcon', 'phrase_bg', 'cell_background', 'cell_frame', 'keyboard_button_M', 'Hint', 'StatisticButtonIcon', 'FiftyFifty'],
  // The tutorial has reward=0, so its Fact screen intentionally has no Coin.
  CrosswordFactScene: ['trophy', 'Button_Small', 'play'],
  CrosswordLockedGameScene: ['question_orange', 'cell_background', 'cell_frame'],
};
const missingTextures = Object.entries(requiredTextures).flatMap(([scene, keys]) => keys
  .filter((key) => !textureUsage[scene]?.includes(key))
  .map((key) => `${scene}: ${key}`));
const result = {
  generatedAt: new Date().toISOString(),
  baseUrl,
  result: errors.length || failedRequests.length || httpErrors.length || externalRequests.length || missingTextures.length ? 'FAIL' : 'PASS',
  runtimeAssetCount: runtimeKeys.length,
  captures,
  textureUsage,
  missingTextures,
  errors,
  failedRequests,
  httpErrors,
  externalRequests,
};
await fs.writeFile(path.join(outDir, 'runtime-check.json'), `${JSON.stringify(result, null, 2)}\n`);
await browser.close();
console.log(JSON.stringify(result, null, 2));
if (result.result !== 'PASS') process.exitCode = 1;
