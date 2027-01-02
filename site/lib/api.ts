import { firstDay, type Search } from "./search.ts";

export type Purchase = {
  id: string;
  description: string;
  agencyName: string;
  city: string | null;
  state: string | null;
  status: string;
  /** Money comes as text, so no cent is lost. */
  estimatedTotal: string | null;
  closedTotal: string | null;
  proposalsCloseAt: string | null;
  matches: { start: number; end: number }[];
};

export type Results = {
  total: number;
  page: number;
  pageSize: number;
  terms: string[][];
  collectedAt: string | null;
  purchases: Purchase[];
};

export type Answer = { ok: true; results: Results } | { ok: false; reason: "too-many-words" | "unavailable" };

/** Asks the API for purchases. A failure is an answer too, so the page never breaks. */
export async function findPurchases({ q, city, state, period, page }: Search): Promise<Answer> {
  const params = new URLSearchParams({ q, city, state, from: firstDay(period), page: String(page) });
  try {
    const response = await fetch(`${process.env.API_URL}/purchases?${params}`, {
      signal: AbortSignal.timeout(8_000),
      // A saved answer could show old purchases as if they were current.
      cache: "no-store",
    });
    const body = await response.json();
    if (response.ok && Array.isArray(body.purchases) && Array.isArray(body.terms) && body.pageSize > 0) {
      return { ok: true, results: body };
    }
    if (response.status === 400 && body.parameter === "q") return { ok: false, reason: "too-many-words" };
    throw new Error(`Unexpected answer from the API, status ${response.status}`);
  } catch (error) {
    console.error("Search failed:", error);
    return { ok: false, reason: "unavailable" };
  }
}
