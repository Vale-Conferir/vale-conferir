export const STATES =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

/** How many days each period has, today included. */
export const PERIODS = { "7": "Últimos 7 dias", "30": "Últimos 30 dias", "365": "Último ano" };
export type Period = keyof typeof PERIODS | "";

export type Search = { q: string; city: string; state: string; period: Period; page: number };

type Params = Record<string, string | string[] | undefined>;

/** Reads the search from the address. What makes no sense is left out. */
export function readSearch(params: Params): Search {
  const text = (name: string) => String([params[name] ?? ""].flat()[0] ?? "").trim().slice(0, 100);
  const state = text("estado").toUpperCase();
  const period = text("periodo");
  const page = text("pagina");
  return {
    q: text("q"),
    city: text("cidade"),
    state: STATES.includes(state) ? state : "",
    period: Object.hasOwn(PERIODS, period) ? (period as Period) : "",
    page: /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1,
  };
}

/** The address of a search, without the empty parts. */
export function searchPath({ q, city, state, period, page }: Search): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (city) params.set("cidade", city);
  if (state) params.set("estado", state);
  if (period) params.set("periodo", period);
  if (page > 1) params.set("pagina", String(page));
  return params.size > 0 ? `/?${params}` : "/";
}

/** The first day of a period, as YYYY-MM-DD in Brasília time. */
export function firstDay(period: Period, now = new Date()): string {
  if (!period) return "";
  // Brazil has had no daylight saving time since 2019, so every day has 24 hours.
  const first = new Date(now.getTime() - (Number(period) - 1) * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(first);
}
