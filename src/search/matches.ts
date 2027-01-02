import { patterns } from "./terms.ts";

/** Where a found word starts and ends in the original text. */
export type Match = { start: number; end: number };

/** The text as the search sees it, and where each of its letters is in the original. */
function readText(text: string) {
  let plain = " ";
  const positions = [0];
  let position = 0;
  let last = " ";
  for (const char of text) {
    const letters = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, " ");
    for (const letter of letters) {
      if (letter === " " && last === " ") continue;
      plain += letter;
      last = letter;
      positions.push(position);
    }
    position += char.length;
  }
  return { plain: `${plain.trimEnd()} `, positions };
}

/** Finds the searched words in a text, in order, so the site can highlight them. */
export function findMatches(text: string, terms: string[][]): Match[] {
  const { plain, positions } = readText(text);
  const found = new Map<number, number>();
  for (const pattern of terms.flat().flatMap(patterns)) {
    const wanted = pattern.replace("maodeobra", "mao de obra");
    for (let at = plain.indexOf(wanted); at >= 0; at = plain.indexOf(wanted, at + 1)) {
      // "Mão de obra" (labour) is one thing, here as in the database: not "obra", and not "mão".
      if (wanted.startsWith(" obra") && plain.endsWith(" mao de", at)) continue;
      if (wanted === " mao " && plain.startsWith(" mao de obra", at)) continue;
      const wordEnd = plain.indexOf(" ", at + wanted.trimEnd().length);
      const start = positions[at + 1]!;
      let end = positions[wordEnd - 1]! + 1;
      // An accent can be a separate character after its letter.
      while (/\p{M}/u.test(text[end] ?? "")) end += 1;
      found.set(start, Math.max(found.get(start) ?? 0, end));
    }
  }
  const matches: Match[] = [];
  for (const [start, end] of [...found].sort(([a], [b]) => a - b)) {
    if (start >= (matches.at(-1)?.end ?? 0)) matches.push({ start, end });
  }
  return matches;
}
