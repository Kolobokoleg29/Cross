// frequency-bands.mjs
// Делит словарь на "частотный" (узнаваемый с первого взгляда) и весь
// словарь целиком. Единый источник правды для offline-генератора,
// endless-генератора в браузере и рантайм-проверки бонусных слов —
// иначе критерий "частотное слово" разъедется между ними.

// Топ-5000 по частоте — это уже довольно щедрый список повседневной лексики
// (см. проверку: слово на ранге 5000 — "данном", ранг 1000 — "стоять",
// оба совершенно обычные). Ужесточайте/ослабляйте по ощущениям от плейтеста.
export const FREQUENT_RANK_CUTOFF = 5000;

export function splitByFrequency(dictionary, cutoff = FREQUENT_RANK_CUTOFF) {
    const sorted = dictionary.slice().sort((a, b) => b.freq - a.freq);
    const frequent = sorted.slice(0, cutoff);
    return { frequent, all: dictionary };
}
