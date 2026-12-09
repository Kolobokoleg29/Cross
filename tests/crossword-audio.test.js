import { describe, expect, it, vi } from 'vitest';
import { CrosswordAudioController } from '../src/game/crosswordAudio.js';

function mockSound() {
    const music = { isPlaying: false, play: vi.fn(function play() { this.isPlaying = true; }), pause: vi.fn(function pause() { this.isPlaying = false; }), stop: vi.fn(), destroy: vi.fn() };
    return { music, context: { resume: vi.fn(() => Promise.resolve()) }, add: vi.fn(() => music), play: vi.fn(() => ({})) };
}

describe('T-209 audio routing/settings', () => {
    it('does not start music before a user gesture and keeps music independent of SFX', () => {
        const sound = mockSound(); const audio = new CrosswordAudioController({ sound, documentTarget: null });
        audio.setSettings({ sound: false, music: true });
        expect(sound.add).not.toHaveBeenCalled();
        audio.unlockFromGesture();
        expect(sound.add).toHaveBeenCalledTimes(1);
        expect(sound.music.isPlaying).toBe(true);
        expect(audio.play('select')).toBe(false);
        audio.setSettings({ sound: true, music: false });
        expect(sound.music.pause).toHaveBeenCalledTimes(1);
        expect(audio.play('success')).toBe(true);
        expect(sound.play).toHaveBeenCalledWith('word_success', { volume: 0.68 });
        audio.dispose();
    });

    it('loads BGM only after a gesture and only when music is enabled', () => {
        let ready;
        const loadMusic = vi.fn(() => false);
        const sound = mockSound();
        const audio = new CrosswordAudioController({ sound, documentTarget: null, loadMusic });
        audio.setSettings({ music: true });
        audio.unlockFromGesture();
        audio.unlockFromGesture();
        expect(loadMusic).toHaveBeenCalledTimes(1);
        expect(sound.add).not.toHaveBeenCalled();
        ready = loadMusic.mock.calls[0][0];
        ready();
        expect(sound.add).toHaveBeenCalledTimes(1);
        expect(sound.add).toHaveBeenCalledWith('bgm_theme', { loop: true, volume: 0.18 });
        expect(sound.music.isPlaying).toBe(true);

        const mutedSound = mockSound();
        const mutedLoad = vi.fn(() => false);
        const muted = new CrosswordAudioController({ sound: mutedSound, documentTarget: null, loadMusic: mutedLoad });
        muted.setSettings({ music: false });
        muted.unlockFromGesture();
        expect(mutedLoad).not.toHaveBeenCalled();
        audio.dispose();
        muted.dispose();
    });

    it('creates one looping music instance, resumes on visibility and does not duplicate listeners', () => {
        const listeners = new Map();
        const target = { addEventListener: vi.fn((key, fn) => listeners.set(key, fn)), removeEventListener: vi.fn((key) => listeners.delete(key)), hidden: false };
        const sound = mockSound(); const audio = new CrosswordAudioController({ sound, documentTarget: target });
        expect(target.addEventListener).toHaveBeenCalledTimes(1);
        audio.setSettings({ music: true }); audio.unlockFromGesture(); audio.unlockFromGesture();
        expect(sound.add).toHaveBeenCalledTimes(1);
        target.hidden = true; listeners.get('visibilitychange')();
        expect(sound.music.pause).toHaveBeenCalled();
        target.hidden = false; listeners.get('visibilitychange')();
        expect(sound.music.play).toHaveBeenCalledTimes(2);
        audio.dispose();
        expect(target.removeEventListener).toHaveBeenCalledTimes(1);
        expect(sound.music.stop).toHaveBeenCalledTimes(1);
    });

    it('routes each named event once and safely handles missing audio APIs', () => {
        const sound = mockSound(); const audio = new CrosswordAudioController({ sound, documentTarget: null });
        for (const event of ['select', 'success', 'error', 'victory', 'coin']) expect(audio.play(event)).toBe(true);
        expect(sound.play.mock.calls.map(([key]) => key)).toEqual(['tile_select', 'word_success', 'error', 'victory', 'coin']);
        expect(audio.play('unknown')).toBe(false);
        expect(new CrosswordAudioController({ sound: null, documentTarget: null }).play('select')).toBe(false);
    });
});
