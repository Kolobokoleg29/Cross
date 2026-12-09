import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CROSSWORD_ASSETS } from '../src/data/crossword-assets.js';
import { PRODUCT_FULL_NAME, PRODUCT_NAME, productInviteText, productShareText } from '../src/game/crosswordBrand.js';

const root = process.cwd();
const removedReferenceKeys = [
    'cell_select_frame', 'cell_frame_tutorial', 'cell_shadow', 'phrase_bottom_shadow',
    'hint_icon', 'checkmark_2', 'cross_icon', 'Border_r48_w3_0', 'home_icon',
    'play_icon', 'home', 'question_white', 'delete_icon', 'keyboard_icon',
    'backspace_icon', 'hide_keyboard_icon',
];
const userFacingFiles = [
    'index.html', 'package.json', 'public/sw.js', 'src/scenes/CrosswordBootScene.js',
    'src/scenes/CrosswordPreloadScene.js', 'src/scenes/CrosswordHomeScene.js',
    'src/platform/adapters/WebAdapter.js', 'src/managers/YandexManager.js',
];

describe('bounded polish BP-03/BP-04A', () => {
    it('uses the approved product name in title, share, invite, and offline surfaces', () => {
        expect(PRODUCT_NAME).toBe('Кейворд');
        expect(PRODUCT_FULL_NAME).toBe('Кейворд: кроссворды и цитаты');
        expect(productShareText(7)).toContain('«Кейворд: кроссворды и цитаты»');
        expect(productInviteText()).toContain('«Кейворд: кроссворды и цитаты»');
        expect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).toContain(`<title>${PRODUCT_FULL_NAME}</title>`);
        const worker = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
        expect(worker).toContain('word-cross-web-shell-v2');
        expect(worker).not.toContain('word-cross-web-shell-v1');
        for (const file of userFacingFiles) {
            const source = fs.readFileSync(path.join(root, file), 'utf8');
            expect(source, file).not.toMatch(/WORD CROSS|Word Cross|Экспедиция Ребусов|Ребусы: Угадай слово/u);
        }
    });

    it('removes exactly the approved unused reference keys and keeps runtime/manifest/files aligned', () => {
        const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/crossword/manifest.json'), 'utf8'));
        const manifestKeys = manifest.assets.map(({ key }) => key);
        expect(manifestKeys).toHaveLength(22);
        expect(Object.keys(CROSSWORD_ASSETS)).toHaveLength(22);
        expect(new Set(manifestKeys)).toEqual(new Set(Object.keys(CROSSWORD_ASSETS)));
        for (const key of removedReferenceKeys) {
            expect(CROSSWORD_ASSETS, key).not.toHaveProperty(key);
            expect(manifestKeys, key).not.toContain(key);
        }
        for (const key of ['question', 'question_orange', 'checkmark', 'StatisticButtonIcon', 'play', 'shop', 'daily_card', 'trophy']) {
            expect(CROSSWORD_ASSETS, key).toHaveProperty(key);
        }
        const actualFiles = fs.readdirSync(path.join(root, 'public/assets/crossword'))
            .filter((file) => file.endsWith('.png')).sort();
        expect(actualFiles).toEqual(Object.values(CROSSWORD_ASSETS).map((file) => path.basename(file)).sort());
        for (const asset of manifest.assets) {
            const file = path.join(root, 'public', asset.path);
            expect(fs.existsSync(file), asset.path).toBe(true);
            const hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
            expect(hash, asset.key).toBe(asset.sha256);
        }
    });
});
