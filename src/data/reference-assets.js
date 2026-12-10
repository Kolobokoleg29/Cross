// Reference-frame captures used only by the compact gameplay shell.
// They live outside the project-created SVG asset allowlist so the owned-art
// manifest contract remains limited to assets with an SVG source.
export const REFERENCE_ASSETS = Object.freeze({
    ExitGameIcon: 'assets/reference-ui/ExitGameIcon.png',
    ReferenceBackIcon: 'assets/reference-ui/ReferenceBackIcon.png',
    ReferenceCoin: 'assets/reference-ui/ReferenceCoin.png',
    ReferenceHelpLeft: 'assets/reference-ui/ReferenceHelpLeft.png',
    ReferenceHelpRight: 'assets/reference-ui/ReferenceHelpRight.png',
    ReferenceHintMarker: 'assets/reference-ui/ReferenceHintMarker.png',
    ReferenceHelpButtonLeft: 'assets/reference-ui/ReferenceHelpButtonLeft.png',
    ReferenceHelpButtonRight: 'assets/reference-ui/ReferenceHelpButtonRight.png',
    ReferenceLockCell: 'assets/reference-ui/ReferenceLockCell.png',
    ReferenceQuestionLock: 'assets/reference-ui/ReferenceQuestionLock.png',
    ReferenceStatusBar: 'assets/reference-ui/ReferenceStatusBar.png',
    ReferenceFooter: 'assets/reference-ui/ReferenceFooter.png',
    backspace_icon: 'assets/reference-ui/backspace_icon.png',
    gameplay_background: 'assets/reference-ui/gameplay_background.png',
});

export function getReferenceAssetPath(key) {
    return REFERENCE_ASSETS[key] ?? null;
}
