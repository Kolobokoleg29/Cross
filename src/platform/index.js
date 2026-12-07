// src/platform/index.js
export { PLATFORM, PLATFORMS, PLATFORM_CAPABILITIES, PLATFORM_TITLES } from './config.js';
export { platform, getPlatformManager, PlatformManager } from './PlatformManager.js';
export { loadPlatformSdk } from './sdkLoader.js';
export {
    getPlatformStorageKey,
    getLegacyStorageKey,
    readPlatformStorage,
    readStorageKey,
    writePlatformStorage,
    removePlatformStorage,
} from './storageKeys.js';