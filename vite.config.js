import { defineConfig, loadEnv } from 'vite';
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { CROSSWORD_ASSETS } from './src/data/crossword-assets.js';
import { REFERENCE_ASSETS } from './src/data/reference-assets.js';

const RUNTIME_PUBLIC_FILES = Object.freeze([
    ...new Set([...Object.values(CROSSWORD_ASSETS), ...Object.values(REFERENCE_ASSETS)]),
    'assets/fonts/DejaVuSans.ttf',
    'assets/fonts/DejaVuSans-Bold.ttf',
    'assets/fonts/DEJAVU-LICENSE.txt',
    'assets/fonts/OpenSans-SemiBold.ttf',
    'assets/fonts/OpenSans-Bold.ttf',
    'assets/fonts/OPENSANS-LICENSE.txt',
    'assets/fonts/Roboto-Regular.ttf',
    'assets/fonts/ROBOTO-LICENSE.txt',
    'assets/audio/tile_select.wav',
    'assets/audio/word_success.wav',
    'assets/audio/error.wav',
    'assets/audio/victory.wav',
    'assets/audio/coin.wav',
    'assets/audio/bgm_theme.ogg',
]);

function copyRuntimePublicAssets(outDir, includeServiceWorker) {
    return {
        name: 'copy-allowlisted-word-cross-runtime-assets',
        apply: 'build',
        async closeBundle() {
            const publicRoot = path.resolve(process.cwd(), 'public');
            const outputRoot = path.resolve(process.cwd(), outDir);
            for (const relative of RUNTIME_PUBLIC_FILES) {
                const source = path.join(publicRoot, relative);
                const destination = path.join(outputRoot, relative);
                await mkdir(path.dirname(destination), { recursive: true });
                await copyFile(source, destination);
            }
            if (includeServiceWorker) await copyFile(path.join(publicRoot, 'sw.js'), path.join(outputRoot, 'sw.js'));
        },
    };
}

const PLATFORM_OUT_DIRS = {
    yandex: 'dist-yandex',
    vk: 'dist-vk',
    ok: 'dist-ok',
    web: 'dist-web',
};

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const platform = env.VITE_PLATFORM || (mode === 'development' ? 'web' : 'yandex');

    const adapterEntry = path.resolve(process.cwd(), `src/platform/adapters/index.${platform}.js`);

    return {
        base: './',
        resolve: {
            alias: [
                // Keep one platform adapter in each production graph while
                // preserving a Node-friendly fallback for utility scripts.
                { find: /^\.\/adapters\/index\.js$/u, replacement: adapterEntry },
            ],
        },
        build: {
            // Обычный `npm run build` сохраняет старое поведение — dist/.
            // Платформенные сборки раскладываются по отдельным каталогам.
            outDir: mode === 'production' ? 'dist' : (PLATFORM_OUT_DIRS[platform] || 'dist'),
            assetsDir: 'assets',
            manifest: true,
            // Don't publish the historical public/ tree wholesale. Only runtime assets below are copied.
            copyPublicDir: false,
        },
        plugins: [copyRuntimePublicAssets(mode === 'production' ? 'dist' : (PLATFORM_OUT_DIRS[platform] || 'dist'), platform === 'web')],
        server: {
            host: '0.0.0.0',
            port: 3000,
            open: false,
            // Разрешаем запуск через Arena/iframe preview (HTTPS-хост прокси).
            allowedHosts: true,
        },
    };
});
