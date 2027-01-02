import type { PrismaClient } from "../generated/prisma/client.ts";
import { normalize, patterns, readTerms } from "./terms.ts";

export const PAGE_SIZE = 20;

export type Search = { q?: string; city?: string; state?: string; page: number };

/** Finds saved purchases, the most recently published first. */
export async function searchPurchases(db: PrismaClient, { q, city, state, page }: Search) {
  const terms = q ? readTerms(q) : [];
  // Something was typed, but nothing in it can be searched.
  if (q && terms.length === 0) return { total: 0, page, pageSize: PAGE_SIZE, terms, purchases: [] };

  const where = {
    AND: terms.map((alternatives) => ({
      OR: alternatives.flatMap(patterns).map((text) => ({ searchText: { contains: text } })),
    })),
    ...(city && { citySearch: normalize(city) }),
    ...(state && { state }),
  };
  const [total, purchases] = await Promise.all([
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
  // "terms" lets the site say why each result is there.
  return { total, page, pageSize: PAGE_SIZE, terms, purchases };
}
