import { afterEach, describe, expect, it, vi } from 'vitest';
import { BasePlatformAdapter } from '../src/platform/adapters/BasePlatformAdapter.js';
import { OkAdapter } from '../src/platform/adapters/OkAdapter.js';
import { VkAdapter } from '../src/platform/adapters/VkAdapter.js';
import { PlatformManager } from '../src/platform/PlatformManager.js';
import { YandexManager } from '../src/managers/YandexManager.js';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('BasePlatformAdapter rewarded fallback', () => {
    it('never invokes reward without a confirmed native ad callback', () => {
        const reward = vi.fn();
        const close = vi.fn();
        const error = vi.fn();
        new BasePlatformAdapter().showRewardedVideo(reward, close, error);
        expect(reward).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledOnce();
        expect(error.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(close).toHaveBeenCalledOnce();
    });
});

describe('platform hardening: init idempotency, timeout cleanup and confirmed reward boundaries', () => {
    it('memoizes concurrent and repeated PlatformManager initialization, while allowing retry after rejection', async () => {
        const manager = new PlatformManager();
        const init = vi.fn().mockResolvedValue(true);
        manager.adapter = { init };
        await Promise.all([manager.init(), manager.init(), manager.init()]);
        await manager.init();
        expect(init).toHaveBeenCalledOnce();

        const failing = new PlatformManager();
        const rejectOnce = vi.fn().mockRejectedValueOnce(new Error('init reject')).mockResolvedValueOnce(true);
        failing.adapter = { init: rejectOnce };
        await expect(failing.init()).rejects.toThrow('init reject');
        await expect(failing.init()).resolves.toBe(true);
        expect(rejectOnce).toHaveBeenCalledTimes(2);
    });

    it('clears completed SDK timeout timers so normal calls leave no timer behind', async () => {
        vi.useFakeTimers();
        const adapter = new BasePlatformAdapter();
        await expect(adapter._withTimeout(Promise.resolve('ok'), 60000, 'timeout')).resolves.toBe('ok');
        expect(vi.getTimerCount()).toBe(0);
        vi.useRealTimers();
    });

    it('grants VK rewarded inventory only on confirmed result=true; false/reject/close grant nothing', async () => {
        vi.stubGlobal('window', { Phaser: { GAMES: [] } });
        for (const response of [{ result: true }, { result: false }, new Error('ad blocked')]) {
            const adapter = new VkAdapter();
            adapter.bridge = { send: vi.fn(() => response instanceof Error ? Promise.reject(response) : Promise.resolve(response)) };
            const reward = vi.fn(); const close = vi.fn(); const error = vi.fn();
            adapter.showRewardedVideo(reward, close, error);
            await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
            expect(reward).toHaveBeenCalledTimes(response?.result === true ? 1 : 0);
            expect(error).toHaveBeenCalledTimes(response?.result === true ? 0 : 1);
        }
    });

    it('grants OK rewarded once only after confirmed completion, never on skip/failure', () => {
        vi.stubGlobal('window', { Phaser: { GAMES: [] } });
        vi.useFakeTimers();
        const adapter = new OkAdapter();
        adapter.fapi = { UI: { loadAd: vi.fn(), showLoadedAd: vi.fn() } };
        const reward = vi.fn(); const close = vi.fn(); const error = vi.fn();
        adapter.showRewardedVideo(reward, close, error);
        adapter._handleApiCallback('loadAd', 'ok', 'ready');
        adapter._handleApiCallback('showLoadedAd', 'ok', 'complete');
        adapter._handleApiCallback('showLoadedAd', 'ok', 'complete');
        expect(reward).toHaveBeenCalledOnce(); expect(close).toHaveBeenCalledOnce(); expect(error).not.toHaveBeenCalled();

        adapter.showRewardedVideo(reward, close, error);
        adapter._handleApiCallback('loadAd', 'error', 'ad skipped');
        expect(reward).toHaveBeenCalledOnce(); expect(close).toHaveBeenCalledTimes(2); expect(error).toHaveBeenCalledOnce();
        vi.clearAllTimers(); vi.useRealTimers();
    });

    it('Yandex close and error do not grant reward; the confirmed onRewarded callback does once', () => {
        const manager = YandexManager.getInstance();
        const savedWindow = globalThis.window;
        vi.stubGlobal('window', { Phaser: { GAMES: [] } });
        const callbacks = [];
        manager.ysdk = { adv: { showRewardedVideo: ({ callbacks: cbs }) => callbacks.push(cbs) } };
        manager._adInProgress = false;
        const reward = vi.fn(); const close = vi.fn(); const error = vi.fn();
        manager.showRewardedVideo(reward, close, error);
        callbacks.at(-1).onClose();
        expect(reward).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledOnce();
        expect(manager._adInProgress).toBe(false);

        manager.showRewardedVideo(reward, close, error);
        callbacks.at(-1).onError(new Error('ad skipped'));
        expect(reward).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledTimes(2); expect(error).toHaveBeenCalledOnce();
        expect(manager._adInProgress).toBe(false);

        manager.showRewardedVideo(reward, close, error);
        callbacks.at(-1).onRewarded(); callbacks.at(-1).onRewarded(); callbacks.at(-1).onClose();
        expect(reward).toHaveBeenCalledOnce(); expect(close).toHaveBeenCalledTimes(3);
        manager.ysdk = null; manager._adInProgress = false;
        if (savedWindow === undefined) vi.unstubAllGlobals();
    });
});
