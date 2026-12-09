import { chromium } from 'playwright';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fallbackChromium = '/tmp/chromium';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(fallbackChromium) ? fallbackChromium : undefined);
const libraryPath = '/tmp/al2023/lib';
const env = existsSync(libraryPath)
  ? { ...process.env, LD_LIBRARY_PATH: `${libraryPath}:${process.env.LD_LIBRARY_PATH ?? ''}` }
  : process.env;
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], env, ...(executablePath ? { executablePath } : {}) });
const page = await browser.newPage();
const report = { schemaVersion: 1, method: 'SVG rasterized in Chromium canvas; no background fill', assets: [], runtimeAssets: [] };
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

async function verifyPng(buffer, width, height) {
  const payload = buffer.toString('base64');
  return page.evaluate(async ({ payload: png, width: expectedWidth, height: expectedHeight }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = expectedWidth;
    canvas.height = expectedHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, expectedWidth, expectedHeight).data;
    let transparent = 0;
    let nonTransparent = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] === 0) transparent += 1;
      if (pixels[index] > 0) nonTransparent += 1;
    }
    const corners = [0, expectedWidth - 1, (expectedHeight - 1) * expectedWidth, expectedHeight * expectedWidth - 1]
      .map((pixel) => pixels[pixel * 4 + 3]);
    if (corners.some((alpha) => alpha !== 0)) throw new Error(`Non-transparent corner: ${corners.join(', ')}`);
    if (!transparent || !nonTransparent) throw new Error('Image has no useful alpha/content');
    return { corners, transparentPixels: transparent, nonTransparentPixels: nonTransparent };
  }, { payload, width, height });
}

async function rasterize(svg, width) {
  const viewBox = svg.match(/viewBox="\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*"/i);
  if (!viewBox) throw new Error('SVG viewBox is required');
  const height = Math.max(1, Math.round(width * Number(viewBox[2]) / Number(viewBox[1])));
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}svg{display:block;width:${width}px;height:${height}px}</style>${svg}`);
  const buffer = await page.screenshot({ omitBackground: true });
  const verification = await verifyPng(buffer, width, height);
  return { buffer, width, height, ...verification };
}

async function exportDirectory(sourceDirectory, outputDirectory, widths) {
  const files = (await readdir(path.join(root, sourceDirectory))).filter((name) => name.endsWith('.svg')).sort();
  await mkdir(path.join(root, outputDirectory), { recursive: true });
  for (const file of files) {
    const svg = await readFile(path.join(root, sourceDirectory, file), 'utf8');
    const name = path.basename(file, '.svg');
    for (const width of widths) {
      const result = await rasterize(svg, width);
      const relative = `${outputDirectory}/${name}-${width}.png`;
      await writeFile(path.join(root, relative), result.buffer);
      report.assets.push({ source: `${sourceDirectory}/${file}`, output: relative, width: result.width, height: result.height,
        cornerAlpha: result.corners, transparentPixels: result.transparentPixels,
        nonTransparentPixels: result.nonTransparentPixels, status: 'TRANSPARENT_BACKGROUND_PASS' });
    }
  }
}

await exportDirectory('art-src/icons', 'art-export/icons', [128, 256]);
await exportDirectory('art-src/illustrations', 'art-export/illustrations', [320]);

// Replace the former reference-only runtime rasters with project-created,
// transparent PNGs while preserving the existing runtime keys and URL paths.
const runtimeMap = JSON.parse(await readFile(path.join(root, 'art-src/runtime-map.json'), 'utf8'));
const runtimeManifest = [];
await mkdir(path.join(root, 'art-export/runtime'), { recursive: true });
await mkdir(path.join(root, 'public/assets/crossword'), { recursive: true });
for (const [key, spec] of Object.entries(runtimeMap)) {
  if (!spec.source.startsWith('art-src/') || !spec.source.endsWith('.svg')) {
    throw new Error(`Runtime asset ${key} must come from an owned SVG source`);
  }
  const svg = await readFile(path.join(root, spec.source), 'utf8');
  if (/<image[\s>]|data:image|reference\//i.test(svg)) throw new Error(`Runtime SVG ${spec.source} contains an external/reference image`);
  const result = await rasterize(svg, spec.width);
  const sourceBytes = Buffer.from(svg);
  const publicRelative = `public/assets/crossword/${key}.png`;
  const exportRelative = `art-export/runtime/${key}.png`;
  await writeFile(path.join(root, publicRelative), result.buffer);
  await writeFile(path.join(root, exportRelative), result.buffer);
  const item = {
    key,
    path: `assets/crossword/${key}.png`,
    source: spec.source,
    sourceSha256: sha256(sourceBytes),
    sha256: sha256(result.buffer),
    licenseStatus: 'project-created',
    width: result.width,
    height: result.height,
    transparentBackground: true,
  };
  runtimeManifest.push(item);
  report.runtimeAssets.push({ key, source: spec.source, output: exportRelative, runtimePath: publicRelative,
    width: result.width, height: result.height, cornerAlpha: result.corners,
    transparentPixels: result.transparentPixels, nonTransparentPixels: result.nonTransparentPixels,
    status: 'TRANSPARENT_BACKGROUND_PASS' });
}
const manifest = { schemaVersion: 2, provenance: 'project-created-original-svg', generatedBy: 'scripts/export-owned-art.mjs', assets: runtimeManifest };
await writeFile(path.join(root, 'public/assets/crossword/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// An exact binary match would indicate that a generated file merely copied a
// reference raster. The artwork itself is drawn from the SVG sources above.
async function collectImages(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectImages(full));
    else if (entry.isFile() && /\.(?:png|jpe?g|webp)$/i.test(entry.name)) files.push(full);
  }
  return files;
}
const referenceRoot = path.join(root, 'reference');
const referenceAvailable = existsSync(referenceRoot);
const referenceImages = referenceAvailable ? await collectImages(referenceRoot) : [];
const referenceHashes = new Set();
for (const file of referenceImages) referenceHashes.add(sha256(await readFile(file)));
report.referenceBinaryCheck = { referenceAvailable, referenceImageCount: referenceImages.length, matches: [] };
for (const item of runtimeManifest) {
  if (referenceHashes.has(item.sha256)) report.referenceBinaryCheck.matches.push(item.key);
}
if (report.referenceBinaryCheck.matches.length) throw new Error(`Owned runtime assets match reference binaries: ${report.referenceBinaryCheck.matches.join(', ')}`);

// A single sheet proves that the same assets work on light, dark and checker backgrounds.
const cards = [];
for (const file of (await readdir(path.join(root, 'art-export/icons'))).filter((name) => name.endsWith('-128.png')).sort()) {
  const data = await readFile(path.join(root, 'art-export/icons', file), 'base64');
  const label = path.basename(file, '-128.png');
  cards.push({ label, src: `data:image/png;base64,${data}` });
}
for (const file of (await readdir(path.join(root, 'art-export/illustrations'))).filter((name) => name.endsWith('.png')).sort()) {
  const data = await readFile(path.join(root, 'art-export/illustrations', file), 'base64');
  cards.push({ label: path.basename(file, '.png'), src: `data:image/png;base64,${data}`, large: true });
}
const preview = (item, theme) => `<div class="preview ${theme}"><img src="${item.src}" class="${item.large ? 'large' : ''}"></div>`;
await page.setViewportSize({ width: 1100, height: Math.max(800, Math.ceil(cards.length / 2) * 220 + 100) });
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;background:#f3f6fa;font:14px Arial,sans-serif;color:#172538}
  header{padding:22px 28px}h1{margin:0 0 6px;font-size:25px}p{margin:0;color:#53657b}
  main{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:0 28px 28px}
  .card{background:white;border:1px solid #d5dfeb;border-radius:16px;padding:12px}
  .label{font-weight:700;margin:0 0 10px}.row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .preview{height:150px;display:flex;align-items:center;justify-content:center;border-radius:10px;overflow:hidden}
  .preview img{width:72px;height:72px;object-fit:contain}.preview img.large{width:128px;height:96px}
  .light{background:#fff}.dark{background:#172538}.blue{background:#dbe8f6}
  .checker{background-color:#fff;background-image:linear-gradient(45deg,#ccd5e0 25%,transparent 25%),linear-gradient(-45deg,#ccd5e0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ccd5e0 75%),linear-gradient(-45deg,transparent 75%,#ccd5e0 75%);background-size:18px 18px;background-position:0 0,0 9px,9px -9px,-9px 0}
  .themes{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px;font-size:11px;color:#62758b;text-align:center}
</style></head><body><header><h1>Собственные SVG-ассеты: проверка прозрачности</h1><p>Одинаковые PNG на белом, тёмном, синем и checkerboard-фонах. Слева направо: белый → тёмный → синий; нижний ряд — шахматка.</p></header><main>
  ${cards.map((item) => `<section class="card"><div class="label">${item.label}</div><div class="row">${preview(item, 'light')}${preview(item, 'dark')}${preview(item, 'blue')}</div><div class="row" style="margin-top:8px">${preview(item, 'checker')}${preview(item, 'checker')}${preview(item, 'checker')}</div></section>`).join('')}
</main></body></html>`);
const evidenceDirectory = path.join(root, 'docs/polish/evidence/visual-audit/owned-art-prototype');
await mkdir(evidenceDirectory, { recursive: true });
await page.screenshot({ path: path.join(evidenceDirectory, 'contact-sheet.png'), fullPage: true });
report.contactSheet = 'docs/polish/evidence/visual-audit/owned-art-prototype/contact-sheet.png';
await writeFile(path.join(evidenceDirectory, 'transparency-report.json'), `${JSON.stringify(report, null, 2)}\n`);
await writeFile(path.join(evidenceDirectory, 'runtime-integration-report.json'), `${JSON.stringify({ schemaVersion: 1, runtimeAssetCount: runtimeManifest.length, referenceBinaryCheck: report.referenceBinaryCheck, assets: report.runtimeAssets }, null, 2)}\n`);
await browser.close();
console.log(`Exported ${report.assets.length} prototype PNGs and ${runtimeManifest.length} runtime PNGs from original SVG sources; reference binary matches: ${report.referenceBinaryCheck.matches.length}.`);
