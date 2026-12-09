// Pure measurement/pagination helpers for long-form presentation. These
// functions never contain puzzle content and are safe to share with tests.

export function wrappedTextLines(textObject) {
    if (!textObject) return [''];
    try {
        const wrapped = textObject.getWrappedText?.();
        if (Array.isArray(wrapped) && wrapped.length) return wrapped.map((line) => String(line));
    } catch {
        // Lightweight scene doubles and pre-layout Phaser objects may not have
        // a canvas context yet. Explicit line breaks remain a safe fallback.
    }
    return String(textObject.text ?? '').split('\n');
}

export function measuredLineHeight(textObject, fallback = 20) {
    const lines = wrappedTextLines(textObject);
    const height = Number(textObject?.height);
    if (Number.isFinite(height) && height > 0 && lines.length > 0) return height / lines.length;
    return Math.max(1, Number(fallback) || 20);
}

export function lineCapacity(availableHeight, lineHeight, { minimum = 1 } = {}) {
    const line = Math.max(1, Number(lineHeight) || 1);
    const available = Math.max(0, Number(availableHeight) || 0);
    return Math.max(minimum, Math.floor(available / line));
}

export function pageCountFor(itemCount, pageSize) {
    const count = Math.max(0, Math.floor(Number(itemCount) || 0));
    const size = Math.max(1, Math.floor(Number(pageSize) || 1));
    return Math.max(1, Math.ceil(count / size));
}

export function clampPageIndex(page, totalPages) {
    const total = Math.max(1, Math.floor(Number(totalPages) || 1));
    return Math.min(total - 1, Math.max(0, Math.floor(Number(page) || 0)));
}

export function paginateItems(items, pageSize, requestedPage = 0) {
    const source = Array.isArray(items) ? items : [];
    const size = Math.max(1, Math.floor(Number(pageSize) || 1));
    const totalPages = pageCountFor(source.length, size);
    const page = clampPageIndex(requestedPage, totalPages);
    const start = page * size;
    return {
        page,
        pageSize: size,
        totalPages,
        start,
        end: Math.min(source.length, start + size),
        items: source.slice(start, start + size),
    };
}

export function maxScrollOffset(contentHeight, viewportHeight) {
    return Math.max(0, (Number(contentHeight) || 0) - Math.max(0, Number(viewportHeight) || 0));
}

export function clampScrollOffset(offset, maximum) {
    return Math.max(0, Math.min(Math.max(0, Number(maximum) || 0), Number(offset) || 0));
}

export function scrollMetrics(contentHeight, viewportHeight, requestedOffset = 0) {
    const maximum = maxScrollOffset(contentHeight, viewportHeight);
    const offset = clampScrollOffset(requestedOffset, maximum);
    return Object.freeze({
        contentHeight: Math.max(0, Number(contentHeight) || 0),
        viewportHeight: Math.max(0, Number(viewportHeight) || 0),
        maxOffset: maximum,
        offset,
        scrollable: maximum > 0.5,
        progress: maximum > 0 ? offset / maximum : 1,
    });
}

/**
 * Keep a selected cell/item on the active page. Used by answer-cell paging so
 * a restored or keyboard-selected letter is never left on a hidden page.
 */
export function pageForIndex(index, pageSize, totalPages = null) {
    const safeIndex = Math.max(0, Math.floor(Number(index) || 0));
    const size = Math.max(1, Math.floor(Number(pageSize) || 1));
    const page = Math.floor(safeIndex / size);
    return totalPages === null ? page : clampPageIndex(page, totalPages);
}