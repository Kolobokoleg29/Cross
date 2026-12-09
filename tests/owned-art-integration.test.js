import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CROSSWORD_ASSETS } from '../src/data/crossword-assets.js';

const root = process.cwd();
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));

const replacedReferenceKeys = [
    'cell_background', 'cell_frame', 'phrase_bg', 'keyboard_button_T', 'keyboard_button_M',
    'Hint', 'checkmark', 'question', 'question_orange', 'Lock', 'FiftyFifty', 'Coin',
    'Button_Small', 'Button_Small_Secondary', 'BackButtonIcon', 'StatisticButtonIcon',
    'settings_button_icon', 'logo',
];

describe('project-created runtime art', () => {
    const manifest = readJson('public/assets/crossword/manifest.json');
    const runtimeMap = readJson('art-src/runtime-map.json');

    it('replaces all former reference-only runtime assets and adds the two illustrations', () => {
        expect(manifest.assets).toHaveLength(22);
        expect(Object.keys(runtimeMap)).toHaveLength(22);
        expect(new Set(manifest.assets.map(({ key }) => key))).toEqual(new Set(Object.keys(CROSSWORD_ASSETS)));
        for (const key of replacedReferenceKeys) {
            const asset = manifest.assets.find((item) => item.key === key);
            expect(asset, key).toBeDefined();
            expect(asset.licenseStatus, key).toBe('project-created');
            expect(asset.source, key).not.toMatch(/^reference\//u);
        }
        expect(manifest.assets.filter(({ key }) => ['daily_card', 'trophy'].includes(key))).toHaveLength(2);
    });

    it('uses deterministic owned SVG sources and valid transparent RGBA PNG runtime files', () => {
        for (const asset of manifest.assets) {
            const svgPath = path.join(root, asset.source);
            const runtimePath = path.join(root, 'public', asset.path);
            const svg = fs.readFileSync(svgPath, 'utf8');
            const png = fs.readFileSync(runtimePath);
            expect(svg, asset.key).not.toMatch(/<image[\s>]|data:image|(?:href|src)=["']https?:\/\//iu);
            expect(sha256(svg), `${asset.key} source hash`).toBe(asset.sourceSha256);
            expect(sha256(png), `${asset.key} runtime hash`).toBe(asset.sha256);
            expect(png.subarray(0, 8).toString('hex'), `${asset.key} PNG signature`).toBe('89504e470d0a1a0a');
            expect(png.readUInt32BE(16), `${asset.key} width`).toBe(asset.width);
            expect(png.readUInt32BE(20), `${asset.key} height`).toBe(asset.height);
            expect(png[25], `${asset.key} RGBA color type`).toBe(6);
            expect(asset.transparentBackground, `${asset.key} alpha flag`).toBe(true);
        }
    });

    it('does not copy any former reference runtime binary', () => {
        const referenceDirectory = path.join(root, 'reference/apk/selected-assets');
        const referenceHashes = new Set(fs.readdirSync(referenceDirectory)
            .filter((name) => name.endsWith('.png'))
            .map((name) => sha256(fs.readFileSync(path.join(referenceDirectory, name)))));
        for (const asset of manifest.assets) {
            const runtime = fs.readFileSync(path.join(root, 'public', asset.path));
            expect(referenceHashes.has(sha256(runtime)), asset.key).toBe(false);
        }
        const report = readJson('docs/polish/evidence/visual-audit/owned-art-prototype/runtime-integration-report.json');
        expect(report.runtimeAssetCount).toBe(22);
        expect(report.referenceBinaryCheck.matches).toEqual([]);
        expect(report.assets.every(({ status }) => status === 'TRANSPARENT_BACKGROUND_PASS')).toBe(true);
    });
});
