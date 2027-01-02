import type { PrismaClient } from "../generated/prisma/client.ts";
import { findMatches } from "./matches.ts";
import { normalize, patterns, readTerms } from "./terms.ts";

export const PAGE_SIZE = 20;

export type Search = {
  q?: string;
  city?: string;
  state?: string;
  /** First and last day of publication, as YYYY-MM-DD in Brasília time. Both are included. */
  from?: string;
  to?: string;
  page: number;
};

/** Finds saved purchases, the most recently published first. */
export async function searchPurchases(db: PrismaClient, { q, city, state, from, to, page }: Search) {
  const terms = q ? readTerms(q) : [];
  // When the most recent day was collected. Collecting an older day again does not change it.
  const collected = db.collection.findFirst({ orderBy: { day: "desc" } }).then((last) => last?.finishedAt ?? null);
  // Something was typed, but nothing in it can be searched.
  if (q && terms.length === 0) {
    return { total: 0, page, pageSize: PAGE_SIZE, terms, collectedAt: await collected, purchases: [] };
  }

  const where = {
    AND: terms.map((alternatives) => ({
      OR: alternatives.flatMap(patterns).map((text) => ({ searchText: { contains: text } })),
    })),
    ...(city && { citySearch: normalize(city) }),
    ...(state && { state }),
    publishedAt: {
      ...(from && { gte: new Date(`${from}T00:00:00-03:00`) }),
      ...(to && { lte: new Date(`${to}T23:59:59.999-03:00`) }),
    },
  };
  const [collectedAt, total, purchases] = await Promise.all([
    collected,
    db.purchase.count({ where }),
    db.purchase.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        description: true,
        agencyName: true,
        city: true,
        state: true,
        status: true,
        estimatedTotal: true,
        closedTotal: true,
        proposalsCloseAt: true,
        publishedAt: true,
      },
    }),
  ]);
  // "terms" and "matches" let the site say why each result is there.
  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    terms,
    collectedAt,
    purchases: purchases.map((purchase) => ({ ...purchase, matches: findMatches(purchase.description, terms) })),
  };
}
