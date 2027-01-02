import { SYNONYMS } from "./synonyms.ts";

/** The most terms one search can have. Each one makes the database work more. */
export const MAX_TERMS = 8;

/** Words that say nothing about what is being bought. */
const IGNORED = new Set(
  "a o as os ao aos e em de do da dos das no na nos nas um uma para por pelo pela pelos pelas com".split(" "),
);

/** Same rules as the search_text function in the database. */
export function normalize(text: string): string {
  return ` ${text} `
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replaceAll(" mao de obra", " maodeobra");
}

/** Portuguese endings that change between singular and plural: [typed ending, endings to look for]. */
const ENDINGS: [RegExp, string[]][] = [
  [/ao$/, ["ao", "oes", "aes"]], // caminhão, pão
  [/oes$/, ["oes", "ao"]], // caminhões
  [/aes$/, ["aes", "ao"]], // pães
  [/(?<=[aou])l$/, ["l", "is"]], // material
  [/(?<=[aou])is$/, ["is", "l"]], // materiais
  [/el$/, ["el", "eis"]], // móvel
  [/il$/, ["il", "is", "eis"]], // civil, têxtil
  [/eis$/, ["eis", "el", "il"]], // móveis, têxteis
  [/is$/, ["is", "il"]], // civis
  [/m$/, ["m", "ns"]], // viagem
  [/ns$/, ["ns", "m", "n"]], // viagens
  [/(?<=[a-z]{2})(?<=[aeiou][rz])es$/, ["es", ""]], // computadores
  [/(?<=[a-z0-9]{3})(?<!s)s$/, ["s", ""]], // pneus
];

/** The text itself, then its other number: "materiais" → "materiais", "material". */
function forms(text: string): string[] {
  const rule = ENDINGS.find(([ending]) => ending.test(text));
  return rule ? rule[1].map((ending) => text.replace(rule[0], ending)) : [text];
}

/** Each word as typed, to show, and ready to compare. */
const readWords = (text: string) =>
  (text.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [])
    .map((shown) => ({ shown, word: normalize(shown).trim() }))
    .filter(({ word }) => word);

// "Mão de obra" has no synonyms, but must be read as one thing.
const topics = Object.entries({ ...SYNONYMS, "mão de obra": [] }).map(([name, synonyms]) => ({
  key: readWords(name).map(({ word }) => word),
  alternatives: [name, ...synonyms],
}));

/**
 * Splits what the person typed into terms, without repeating any. A purchase must have
 * all of them, and for each one any of its alternatives is enough.
 */
export function readTerms(query: string): string[][] {
  const typed = readWords(query);
  const terms = new Map<string, string[]>();
  for (let i = 0; i < typed.length; ) {
    const { shown, word } = typed[i]!;
    const topic = topics.find(({ key }) =>
      key.every((part, offset) => forms(typed[i + offset]?.word ?? "").includes(part)),
    );
    if (topic) terms.set(topic.key.join(" "), topic.alternatives);
    else if (!IGNORED.has(word)) terms.set(word, [shown]);
    i += topic?.key.length ?? 1;
  }
  return [...terms.values()];
}

/** The pieces of text to look for: the beginning of a word, or the whole word when it is short. */
export function patterns(alternative: string): string[] {
  const typed = normalize(alternative).trim();
  const all = forms(typed).flatMap((text) =>
    typed.length > 3 && text.length > 3 ? [` ${text}`] : [` ${text} `, ` ${text}s `, ` ${text}es `],
  );
  // " pneu" already finds " pneus".
  return all.filter((text) => !all.some((other) => other !== text && text.startsWith(other)));
}
