/** Measures foreground gameplay intervals; callers pause it for hidden pages and modal/tutorial boundaries. */
export class ActivePlayClock {
    constructor({ now = () => globalThis.performance?.now?.() ?? Date.now() } = {}) {
        if (typeof now !== 'function') throw new TypeError('ActivePlayClock requires a monotonic clock function.');
        this.now = now;
        this.accumulatedMs = 0;
        this.startedAt = null;
    }

    restore(milliseconds = 0) {
        if (!Number.isSafeInteger(milliseconds) || milliseconds < 0) throw new TypeError('Active time must be a non-negative safe integer.');
        this.accumulatedMs = milliseconds;
        this.startedAt = null;
    }

    resume() {
        if (this.startedAt === null) this.startedAt = this.now();
    }

    pause() {
        if (this.startedAt === null) return;
        this.accumulatedMs += Math.max(0, Math.floor(this.now() - this.startedAt));
        this.startedAt = null;
    }

    elapsedMs() {
        const running = this.startedAt === null ? 0 : Math.max(0, Math.floor(this.now() - this.startedAt));
        return this.accumulatedMs + running;
    }
}
