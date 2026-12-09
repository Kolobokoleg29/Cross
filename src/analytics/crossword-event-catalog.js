// src/analytics/crossword-event-catalog.js
// Версионированный каталог безопасной событийной аналитики «Кейворд».
// Здесь нет transport/SDK: только схема, allowlist параметров и once-семантика.

export const ANALYTICS_CATALOG_VERSION = 1;
export const ANALYTICS_APP_VERSION = '1.0.0';

export const ANALYTICS_LIMITS = Object.freeze({
    maxParamCount: 16,
    maxTokenLength: 64,
    maxEventIdLength: 80,
    maxIdempotencyKeyLength: 128,
    maxBufferedEvents: 200,
    maxIdempotencyEntries: 500,
});

const PLATFORM_VALUES = Object.freeze(['web', 'vk', 'ok', 'yandex']);
const MODE_VALUES = Object.freeze(['definition', 'synonym', 'antonym', 'compose', 'unknown']);

const stringParam = (description, { maxLength = ANALYTICS_LIMITS.maxTokenLength, required = true } = {}) => Object.freeze({
    type: 'string',
    token: true,
    maxLength,
    required,
    description,
});
const enumParam = (values, description, { required = true } = {}) => Object.freeze({
    type: 'enum',
    values: Object.freeze([...values]),
    required,
    description,
});
const integerParam = (description, { min = 0, max = 10000, required = true } = {}) => Object.freeze({
    type: 'integer',
    min,
    max,
    required,
    description,
});
const booleanParam = (description, { required = true } = {}) => Object.freeze({
    type: 'boolean',
    required,
    description,
});

const platformParam = () => enumParam(PLATFORM_VALUES, 'Платформа сборки, не пользовательский идентификатор.');
const puzzleIdParam = () => stringParam('Стабильный ID пазла из production-каталога.', { maxLength: 64 });
const modeParam = () => enumParam(MODE_VALUES, 'Режим crossword-пазла.');

export const ANALYTICS_PLATFORM_MAPPING = Object.freeze({
    web: Object.freeze({
        transport: 'memory', live: false, status: 'LOCAL_ONLY', customEvent: 'keyword:analytics',
    }),
    yandex: Object.freeze({ transport: 'deferred', live: false, status: 'DEFERRED' }),
    vk: Object.freeze({
        transport: 'none', live: false, status: 'BLOCKED', mockTransport: 'injectable',
    }),
    ok: Object.freeze({
        transport: 'none', live: false, status: 'BLOCKED', mockTransport: 'injectable',
    }),
});

export const CROSSWORD_EVENT_CATALOG = Object.freeze({
    session_start: Object.freeze({
        name: 'session_start',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'Один раз после готовности Home/platform init в текущей page session.',
        once: 'page_session',
        params: Object.freeze({
            platform: platformParam(),
            entry: enumParam(['direct', 'home', 'deeplink', 'share', 'notification', 'unknown'], 'Безопасная категория входа без URL/query.'),
            app_version: stringParam('Версия приложения, например 1.0.0.', { maxLength: 24 }),
        }),
    }),
    session_end: Object.freeze({
        name: 'session_end',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'Один раз на pagehide/visibility terminal path; network wait отсутствует.',
        once: 'page_session_terminal',
        params: Object.freeze({
            duration_sec: integerParam('Длительность page session в секундах.', { max: 604800 }),
            levels_completed: integerParam('Число завершённых уровней за page session.'),
            reason: enumParam(['pagehide', 'visibility_hidden', 'shutdown', 'navigation', 'unknown'], 'Причина завершения без URL/referrer.'),
        }),
    }),
    puzzle_start: Object.freeze({
        name: 'puzzle_start',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'Один раз на фактический initialized puzzle attempt; restore не создаёт второй start.',
        once: 'puzzle_attempt',
        params: Object.freeze({
            puzzle_id: puzzleIdParam(),
            topic_id: stringParam('Стабильный ID темы.', { maxLength: 64 }),
            mode: modeParam(),
            daily: booleanParam('Daily-пазл.'),
            resumed: booleanParam('Attempt восстановлен из save.'),
        }),
    }),
    puzzle_complete: Object.freeze({
        name: 'puzzle_complete',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'После успешного completePuzzle/completeDaily, ровно один раз на attempt/operation.',
        once: 'puzzle_attempt_completion',
        params: Object.freeze({
            puzzle_id: puzzleIdParam(),
            mode: modeParam(),
            daily: booleanParam('Daily-пазл.'),
            duration_sec: integerParam('Активное время attempt в секундах.', { max: 604800 }),
            mistakes: integerParam('Число ошибок в завершённом attempt.'),
            hints_used: integerParam('Число успешных hint в attempt.'),
            reviews_used: integerParam('Число успешных review в attempt.'),
            reward: integerParam('Фактически начисленная награда.', { max: 1000000 }),
        }),
    }),
    puzzle_abandon: Object.freeze({
        name: 'puzzle_abandon',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'Back/Home/leave до completion; максимум один раз на attempt и не после complete.',
        once: 'puzzle_attempt_terminal_alternative',
        params: Object.freeze({
            puzzle_id: puzzleIdParam(),
            mode: modeParam(),
            daily: booleanParam('Daily-пазл.'),
            progress_bucket: enumParam(['0', '1_25', '26_50', '51_75', '76_99', '100'], 'Грубый диапазон заполнения, не save state.'),
            duration_sec: integerParam('Активное время attempt в секундах.', { max: 604800 }),
        }),
    }),
    hint_use: Object.freeze({
        name: 'hint_use',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'Успешный hint; повторный click защищён operation/once guard.',
        once: 'successful_help_operation',
        params: Object.freeze({
            puzzle_id: puzzleIdParam(),
            mode: modeParam(),
            remaining_bucket: enumParam(['0', '1_2', '3_5', '6_plus'], 'Грубый остаток подсказок.'),
        }),
    }),
    review_use: Object.freeze({
        name: 'review_use',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'Успешный review.',
        once: 'successful_help_operation',
        params: Object.freeze({
            puzzle_id: puzzleIdParam(),
            mode: modeParam(),
            wrong_count_bucket: enumParam(['0', '1_2', '3_5', '6_plus'], 'Грубое число ошибок, не сами ошибки/ответы.'),
        }),
    }),
    fifty_fifty_use: Object.freeze({
        name: 'fifty_fifty_use',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'Успешный 50/50.',
        once: 'successful_help_operation',
        params: Object.freeze({
            puzzle_id: puzzleIdParam(),
            mode: modeParam(),
        }),
    }),
    game_error: Object.freeze({
        name: 'game_error',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'Controlled error/fallback; не чаще одного раза на error fingerprint/attempt.',
        once: 'error_fingerprint_attempt',
        params: Object.freeze({
            code: stringParam('Стабильный код ошибки, не raw error message.', { maxLength: 64 }),
            area: enumParam(['boot', 'platform', 'assets', 'storage', 'content', 'gameplay', 'analytics', 'unknown'], 'Подсистема ошибки.'),
            recoverable: booleanParam('Есть ли controlled fallback/recovery.'),
            platform: platformParam(),
        }),
    }),
    game_recovered: Object.freeze({
        name: 'game_recovered',
        version: ANALYTICS_CATALOG_VERSION,
        trigger: 'После реального recovery: restore fallback, asset fallback или retry success.',
        once: 'recovery_operation',
        params: Object.freeze({
            code: stringParam('Стабильный код исходной ошибки.', { maxLength: 64 }),
            area: enumParam(['boot', 'platform', 'assets', 'storage', 'content', 'gameplay', 'analytics', 'unknown'], 'Подсистема recovery.'),
            action: enumParam(['retry', 'fallback', 'restore', 'reload', 'continue', 'unknown'], 'Безопасное действие восстановления.'),
        }),
    }),
});

export const CROSSWORD_EVENT_NAMES = Object.freeze(Object.keys(CROSSWORD_EVENT_CATALOG));
export const ANALYTICS_EVENTS = CROSSWORD_EVENT_CATALOG;
export const EVENT_CATALOG = CROSSWORD_EVENT_CATALOG;

export function getAnalyticsEventDefinition(name) {
    if (typeof name !== 'string' || !Object.hasOwn(CROSSWORD_EVENT_CATALOG, name)) return null;
    return CROSSWORD_EVENT_CATALOG[name];
}

export function isAnalyticsEventName(name) {
    return getAnalyticsEventDefinition(name) !== null;
}

// Ключи, которые не должны попасть в analytics payload даже при ошибке вызова.
// Проверка выполняется до allowlist, поэтому эти поля нельзя «разрешить» случайно.
const FORBIDDEN_PARAM_KEY = /(?:^|_)(?:answer|answers|clue|clues|quote|quotes|text|title|save|snapshot|state|history|entries|fixed|letters|token|secret|password|email|phone|url|uri|query|user|profile|player|device|advertising|idfa|gaid|ip|error|message|stack|cookie|session)(?:$|_)/iu;
const SAFE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/u;
const URL_OR_PII = /(?:https?:)?\/\/|[@?#=\s/\\%+]|^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\./iu;
const PHONE_LIKE = /^\+?\d[\d()\-]{6,}\d$/u;
const TOKEN_LIKE = /^(?=.{32,}$)(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9_.:-]+$/u;
const LONG_OPAQUE_TOKEN = /^(?=.{40,}$)[A-Za-z0-9_.:-]+$/u;
const HEX_TOKEN_LIKE = /^[a-f0-9]{32,}$/iu;

function invalid(param, reason) {
    return { param, reason };
}

function validateParamValue(spec, value) {
    if (spec.type === 'boolean') {
        return typeof value === 'boolean'
            ? { ok: true, value }
            : { ok: false, reason: 'type_boolean' };
    }

    if (spec.type === 'integer') {
        if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
            return { ok: false, reason: 'type_integer' };
        }
        if (value < spec.min || value > spec.max) {
            return { ok: false, reason: 'out_of_range' };
        }
        return { ok: true, value };
    }

    if (typeof value !== 'string') return { ok: false, reason: `type_${spec.type}` };

    if (spec.type === 'enum') {
        if (!spec.values.includes(value)) return { ok: false, reason: 'enum_value' };
        return { ok: true, value };
    }

    if (value.length === 0 || value.length > spec.maxLength) return { ok: false, reason: 'length' };
    if (!SAFE_TOKEN.test(value) || URL_OR_PII.test(value) || PHONE_LIKE.test(value)
        || TOKEN_LIKE.test(value) || LONG_OPAQUE_TOKEN.test(value) || HEX_TOKEN_LIKE.test(value)) {
        return { ok: false, reason: 'unsafe_string' };
    }
    return { ok: true, value };
}

export function inspectAnalyticsEvent(name, input = {}) {
    const definition = getAnalyticsEventDefinition(name);
    if (!definition) {
        return Object.freeze({
            valid: false,
            name,
            catalogVersion: ANALYTICS_CATALOG_VERSION,
            params: Object.freeze({}),
            errors: Object.freeze([invalid('event', 'unknown_event')]),
            dropped: Object.freeze([]),
        });
    }

    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        return Object.freeze({
            valid: false,
            name,
            catalogVersion: ANALYTICS_CATALOG_VERSION,
            params: Object.freeze({}),
            errors: Object.freeze([invalid('params', 'plain_object_required')]),
            dropped: Object.freeze([]),
        });
    }

    const params = {};
    const errors = [];
    const dropped = [];
    let inputKeys;
    try {
        inputKeys = Object.keys(input);
    } catch {
        inputKeys = [];
        errors.push(invalid('params', 'unreadable'));
    }

    if (inputKeys.length > ANALYTICS_LIMITS.maxParamCount) {
        errors.push(invalid('params', 'too_many_params'));
    }

    for (const key of inputKeys) {
        const normalizedKey = key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
        if (FORBIDDEN_PARAM_KEY.test(normalizedKey)) {
            errors.push(invalid(key, 'forbidden_key'));
            dropped.push(key);
            continue;
        }
        const spec = Object.hasOwn(definition.params, key) ? definition.params[key] : null;
        if (!spec) {
            dropped.push(key);
            continue;
        }
        let raw;
        try {
            raw = input[key];
        } catch {
            errors.push(invalid(key, 'unreadable'));
            dropped.push(key);
            continue;
        }
        const result = validateParamValue(spec, raw);
        if (!result.ok) {
            errors.push(invalid(key, result.reason));
            dropped.push(key);
            continue;
        }
        params[key] = result.value;
    }

    for (const [key, spec] of Object.entries(definition.params)) {
        if (spec.required && !Object.hasOwn(params, key)) {
            errors.push(invalid(key, 'required_missing'));
        }
    }

    return Object.freeze({
        valid: errors.length === 0,
        name,
        catalogVersion: ANALYTICS_CATALOG_VERSION,
        params: Object.freeze(params),
        errors: Object.freeze(errors),
        dropped: Object.freeze(dropped),
    });
}

export function sanitizeAnalyticsEvent(name, input = {}) {
    return inspectAnalyticsEvent(name, input);
}

export function sanitizeAnalyticsParams(name, input = {}) {
    return inspectAnalyticsEvent(name, input).params;
}

export const sanitizeEventParams = sanitizeAnalyticsParams;

export default CROSSWORD_EVENT_CATALOG;