import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    REFERENCE_UI_LAB_ASSETS,
    REFERENCE_UI_LAB_EXCLUDED_AD_ASSETS,
    REFERENCE_UI_LAB_GROUPS,
} from '../src/data/reference-ui-lab.js';

const root = process.cwd();

describe('development reference UI catalogue', () => {
    it('covers every non-advertising sprite from the tracked selected-assets whitelist', () => {
        const selected = fs.readdirSync(path.join(root, 'reference/apk/selected-assets'))
            .filter((file) => file.endsWith('.png'))
            .map((file) => file.replace(/\.png$/u, ''))
            .sort();
        const excluded = new Set(REFERENCE_UI_LAB_EXCLUDED_AD_ASSETS.map((file) => file.replace(/\.png$/u, '')));
        const expected = selected.filter((name) => !excluded.has(name)).sort();
        expect(REFERENCE_UI_LAB_ASSETS).toHaveLength(77);
        expect(REFERENCE_UI_LAB_ASSETS.map(({ name }) => name).sort()).toEqual(expected);
        expect(new Set(REFERENCE_UI_LAB_ASSETS.map(({ key }) => key)).size).toBe(REFERENCE_UI_LAB_ASSETS.length);
    });

    it('keeps advertising out of the catalogue and groups all remaining assets exactly once', () => {
        const grouped = REFERENCE_UI_LAB_GROUPS.flatMap(({ files }) => files);
        expect(grouped).toHaveLength(REFERENCE_UI_LAB_ASSETS.length);
        expect(new Set(grouped).size).toBe(grouped.length);
        for (const adName of ['Ads', 'AdsButtonIcon', 'ad_icon', 'AD', 'noads', 'no_video']) {
            expect(grouped).not.toContain(adName);
        }
    });

    it('has a real local source file for every preview item and no production allowlist dependency', () => {
        for (const asset of REFERENCE_UI_LAB_ASSETS) {
            expect(asset.path, asset.name).toBe(`reference/apk/selected-assets/${asset.name}.png`);
            expect(fs.existsSync(path.join(root, asset.path)), asset.path).toBe(true);
            expect(fs.statSync(path.join(root, asset.path)).size, asset.path).toBeGreaterThan(0);
        }
        const productionAssets = fs.readFileSync(path.join(root, 'src/data/crossword-assets.js'), 'utf8');
        const referenceAssets = fs.readFileSync(path.join(root, 'src/data/reference-assets.js'), 'utf8');
        expect(productionAssets).not.toContain('reference-ui-lab');
        expect(referenceAssets).not.toContain('reference-ui-lab');
    });
});
