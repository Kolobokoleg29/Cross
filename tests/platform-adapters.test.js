import { describe, expect, it, vi } from 'vitest';
import { BasePlatformAdapter } from '../src/platform/adapters/BasePlatformAdapter.js';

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
