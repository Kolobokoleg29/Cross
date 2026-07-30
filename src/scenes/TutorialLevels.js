export const TUTORIAL_LEVELS = [
    // Уровень 1: Чистый свайп (КОТ, ТОК, КТО)
    // 3 буквы в круге, 0 лишних
    {
        words: [
            { word: "КОТ", direction: "horizontal", startRow: 0, startCol: 0, revealedLetterPositions: [0] },
            { word: "ТОК", direction: "vertical",   startRow: 0, startCol: 2, revealedLetterPositions: [] },
            { word: "КТО", direction: "horizontal", startRow: 2, startCol: 2, revealedLetterPositions: [] }
        ],
        letterPool: ["К", "О", "Т"]
    },

    // Уровень 2: Учимся игнорировать лишнюю букву (РОТ, ТОР)
    // 4 буквы в круге (Р, О, Т + лишняя М)
    {
        words: [
            { word: "РОТ", direction: "horizontal", startRow: 0, startCol: 0, revealedLetterPositions: [0] },
            { word: "ТОР", direction: "vertical",   startRow: 0, startCol: 2, revealedLetterPositions: [] }
        ],
        letterPool: ["Р", "О", "Т", "М"]
    },

    // Уровень 3: Переход к 4-буквенному слову (СЛОН, СОН, НОС)
    // 4 буквы в круге (С, Л, О, Н)
    {
        words: [
            { word: "СЛОН", direction: "horizontal", startRow: 0, startCol: 0, revealedLetterPositions: [0] },
            { word: "СОН",  direction: "vertical",   startRow: 0, startCol: 0, revealedLetterPositions: [] },
            { word: "НОС",  direction: "horizontal", startRow: 2, startCol: 0, revealedLetterPositions: [] }
        ],
        letterPool: ["С", "Л", "О", "Н"]
    }
];