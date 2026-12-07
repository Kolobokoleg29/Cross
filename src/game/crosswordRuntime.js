export const PLATFORM_INIT_TIMEOUT_MS = 1800;

/** Resolve platform initialization quickly and degrade to an offline shell. */
export async function initializePlatformWithFallback(platform, timeoutMs = PLATFORM_INIT_TIMEOUT_MS) {
    let timer;
    try {
        const result = await Promise.race([
            Promise.resolve().then(() => platform.init()).then(() => ({ initialized: true })),
            new Promise((resolve) => {
                timer = setTimeout(() => resolve({ initialized: false, timedOut: true }), timeoutMs);
            }),
        ]);
        return result;
    } catch (error) {
        return { initialized: false, error };
    } finally {
        clearTimeout(timer);
    }
}

/** Create a one-shot ready callback; returning false means it was already sent. */
export function createReadyNotifier(notifyReady) {
    let notified = false;
    return () => {
        if (notified) return false;
        notified = true;
        notifyReady();
        return true;
    };
}

export function setShellDiagnostic(patch) {
    if (!import.meta.env?.DEV || typeof window === 'undefined') return;
    window.__WORD_CROSS_DIAGNOSTICS__ = {
        ...window.__WORD_CROSS_DIAGNOSTICS__,
        ...patch,
    };
}
