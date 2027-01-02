import type { Purchase, Results } from "./api.ts";
import { PERIODS, type Search } from "./search.ts";

const number = new Intl.NumberFormat("pt-BR");
const money = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

/** 01/01/2027, in Brasília time. */
export const formatDate = (value: string) => date.format(new Date(value));

/** "3568467" → { whole: "3.568.467", cents: "00" }. PNCP sends zero when there is no price. */
export function formatMoney(value: string | null) {
  if (!value || Number(value) === 0) return null;
  const [whole = "", cents = ""] = money.format(value as Intl.StringNumericLiteral).split(",");
  return { whole, cents };
}

/** The line that says how many purchases were found. */
export function heading({ q, city, state, period }: Search, { total, purchases }: Results): string {
  if (!q && !city && !state && !period) return "Compras mais recentes";
  if (total === 0) return "Nenhuma compra encontrada";
  const count = `${number.format(total)} ${total === 1 ? "compra" : "compras"}`;
  // The saved name has the right accents and capitals.
  const place = [city && (purchases[0]?.city ?? city), state].filter(Boolean).join(", ");
  const when = period && `${period === "365" ? "no" : "nos"} ${PERIODS[period].toLowerCase()}`;
  return [count, q && `com “${q}”`, place && `em ${place}`, when].filter(Boolean).join(" ");
}

/** The official words that were also searched, as in "alimentação escolar e PNAE". */
export function otherWords(terms: string[][]): string {
  const words = new Set(terms.flatMap(([, ...others]) => others));
  return new Intl.ListFormat("pt-BR").format(words);
}

const STOPPED: Record<string, string> = {
  Suspensa: "Compra suspensa",
  Revogada: "Compra revogada",
  Anulada: "Compra anulada",
};

/** Whether the purchase still takes proposals, and the line that says so. */
export function situation({ status, proposalsCloseAt }: Purchase, now = new Date()) {
  const stopped = STOPPED[status];
  if (stopped) return { open: false, text: stopped };
  if (!proposalsCloseAt) return { open: false, text: "Prazo não informado" };
  const open = new Date(proposalsCloseAt) > now;
  return { open, text: `${open ? "Recebe propostas até" : "Propostas encerradas em"} ${formatDate(proposalsCloseAt)}` };
}

const BEFORE = 70;

/** The description in pieces, starting near the first word found, so that it is never cut off. */
export function summary({ description, matches }: Pick<Purchase, "description" | "matches">) {
  // Some portals put their name first: "[Portal de Compras Públicas] - ".
  let from = /^\s*(\[[^\]]*\]\s*-\s*)?/.exec(description)![0].length;
  const first = matches.find(({ start }) => start >= from);
  const cut = first !== undefined && first.start - from > BEFORE;
  if (cut) {
    const space = description.indexOf(" ", first.start - BEFORE);
    from = space >= 0 && space < first.start ? space + 1 : first.start;
  }
  const pieces: { text: string; found: boolean }[] = cut ? [{ text: "… ", found: false }] : [];
  for (const { start, end } of matches) {
    if (start < from) continue;
    pieces.push({ text: description.slice(from, start), found: false }, { text: description.slice(start, end), found: true });
    from = end;
  }
  return [...pieces, { text: description.slice(from), found: false }].filter(({ text }) => text);
}

/** The official page: "10735145000194-1-000299/2026" → .../10735145000194/2026/299. */
export function officialPage(id: string): string {
  const [, cnpj, sequence, year] = /^(\w+)-\d+-0*(\d+)\/(\d+)$/.exec(id) ?? [];
  return cnpj ? `https://pncp.gov.br/app/editais/${cnpj}/${year}/${sequence}` : "https://pncp.gov.br/app/editais";
}
