export function sceneUsesReducedMotion(scene) {
    const repository = scene?.progressRepository ?? scene?.repository;
    return repository?.getSettings?.().reducedMotion === true;
}

/** Apply a short shell transition unless reduced motion is enabled. */
export function startCrosswordScene(scene, key, data) {
    const camera = scene?.cameras?.main;
    if (sceneUsesReducedMotion(scene) || typeof camera?.fadeOut !== 'function' || typeof camera?.once !== 'function') {
        if (data === undefined) scene.scene.start(key);
        else scene.scene.start(key, data);
        return false;
    }
    camera.once('camerafadeoutcomplete', () => {
        if (data === undefined) scene.scene.start(key);
        else scene.scene.start(key, data);
    });
    camera.fadeOut(150, 12, 18, 34);
    return true;
}

export function enterCrosswordScene(scene) {
    if (sceneUsesReducedMotion(scene)) return false;
    const camera = scene?.cameras?.main;
    if (typeof camera?.fadeIn !== 'function') return false;
    camera.fadeIn(150, 12, 18, 34);
    return true;
}
