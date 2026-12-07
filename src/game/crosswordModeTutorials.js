export const MODE_TUTORIAL_LOCALIZATION = Object.freeze({
    definition: Object.freeze({
        titleKey: 'regular_title',
        title: 'Определения: Слова и Вопросы',
        tipKeys: Object.freeze(['regular_tip_1', 'regular_tip_2']),
        tips: Object.freeze([
            'Разгадайте <b>Слово</b> ответив на <b>Вопрос.</b>',
            'Например, слово <b>Эра</b> является ответом на вопрос <b>Длительный и отдельный период истории.</b>',
        ]),
    }),
    synonym: Object.freeze({
        titleKey: 'synonyms_title',
        title: 'Синонимы: Найти похожее',
        tipKeys: Object.freeze(['synonyms_tip_1', 'synonyms_tip_2']),
        tips: Object.freeze([
            'Найдите ответ, который является <b>Синонимичным</b> со словами в <b>Вопросe</b>.',
            'Например, слово<b>Простой</b> является ответом к подсказке <b>Явный, Легкий, Очевидный</b>.',
        ]),
    }),
    antonym: Object.freeze({
        titleKey: 'antonyms_title',
        title: 'Антонимы: Думать иначе',
        tipKeys: Object.freeze(['antonyms_tip_1', 'antonyms_tip_2']),
        tips: Object.freeze([
            'Найдите ответ, который является <b>Антонимом</b> со словами в <b>Вопросе</b>.',
            'Например, слово <b>Свет</b> является ответом к подсказке <b>Темнота, Тень, Ночь</b>.',
        ]),
    }),
    compose: Object.freeze({
        title3Key: 'compose_3_title',
        title3: 'Составьте: Tри + Tри = Один',
        title4Key: 'compose_4_title',
        title4: 'Составьте: Четыре + Четыре = Один',
        tip1Key: 'compose_4_tip_1',
        tip1: 'Найдите ответ, который является <b>Составленным</b> из букв из <b>Вопросительных слов</b>.',
        tip3Key: 'compose_3_tip_2',
        tip3: 'Например, слово <b>Абажур</b> это ответ на загадку <b>АБА + РЖУ</b>.',
        tip4Key: 'compose_4_tip_2',
        tip4: 'Например, слово <b>Виноград</b> это ответ на загадку <b>ИНОВ + РДАГ</b>.',
    }),
});

function plainText(value) {
    return value.replace(/<\/?b>/gu, '');
}

export function buildModeTutorialViewModel(mode, composeGroups = []) {
    const safeMode = Object.hasOwn(MODE_TUTORIAL_LOCALIZATION, mode) ? mode : 'definition';
    if (safeMode !== 'compose') {
        const source = MODE_TUTORIAL_LOCALIZATION[safeMode];
        return {
            mode: safeMode,
            title: source.title,
            titleKey: source.titleKey,
            tips: source.tips.map(plainText),
            tipKeys: [...source.tipKeys],
            groups: [],
        };
    }

    const groups = Array.isArray(composeGroups) ? composeGroups.filter((group) => typeof group === 'string') : [];
    const lengths = groups.map((group) => [...group].length);
    const threeByThree = lengths.length === 2 && lengths.every((length) => length === 3);
    const fourByFour = lengths.length === 2 && lengths.every((length) => length === 4);
    const source = MODE_TUTORIAL_LOCALIZATION.compose;
    return {
        mode: 'compose',
        title: threeByThree ? source.title3 : source.title4,
        titleKey: threeByThree ? source.title3Key : source.title4Key,
        tips: [plainText(threeByThree ? source.tip3 : (fourByFour ? source.tip4 : source.tip1))],
        tipKeys: [threeByThree ? source.tip3Key : (fourByFour ? source.tip4Key : source.tip1Key)],
        groups,
        groupShape: threeByThree ? '3+3' : (fourByFour ? '4+4' : 'other'),
    };
}
