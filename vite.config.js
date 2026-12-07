import { defineConfig, loadEnv } from 'vite';

const PLATFORM_OUT_DIRS = {
    yandex: 'dist-yandex',
    vk: 'dist-vk',
    ok: 'dist-ok',
    web: 'dist-web',
};

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const platform = env.VITE_PLATFORM || (mode === 'development' ? 'web' : 'yandex');

    return {
        base: './',
        build: {
            // Обычный `npm run build` сохраняет старое поведение — dist/.
            // Платформенные сборки раскладываются по отдельным каталогам.
            outDir: mode === 'production' ? 'dist' : (PLATFORM_OUT_DIRS[platform] || 'dist'),
            assetsDir: 'assets',
        },
        server: {
            host: '0.0.0.0',
            port: 3000,
            open: false,
            // Разрешаем запуск через Arena/iframe preview (HTTPS-хост прокси).
            allowedHosts: true,
        },
    };
});
