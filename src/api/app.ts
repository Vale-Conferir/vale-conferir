import { Hono } from "hono";
import { z } from "zod";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { searchPurchases } from "../search/search-purchases.ts";
import { MAX_TERMS, readTerms } from "../search/terms.ts";

/** An empty filter is the same as no filter. */
const text = z
  .string()
  .trim()
  .max(100)
  .transform((value) => value || undefined)
  .optional();

/** A real day, as YYYY-MM-DD, from 2000 to 2099. */
const date = text.pipe(z.iso.date().startsWith("20").optional());

const searchQuery = z.object({
  q: text.refine((value) => !value || readTerms(value).length <= MAX_TERMS),
  city: text,
  state: text.pipe(z.string().regex(/^[a-z]{2}$/i).toUpperCase().optional()),
  from: date,
  to: date,
  page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).default(1),
});

/** The API, with no server attached, so the same code runs locally, in tests and on Lambda. */
export function createApp(db: PrismaClient) {
  const app = new Hono();

  // Errors are codes. The site chooses the text that people read.
  app.get("/purchases", async (c) => {
    const query = searchQuery.safeParse(c.req.query());
    if (!query.success) {
      return c.json({ error: "invalid_parameter", parameter: query.error.issues[0]?.path[0] }, 400);
    }
    return c.json(await searchPurchases(db, query.data));
  });

  app.notFound((c) => c.json({ error: "not_found" }, 404));
  app.onError((error, c) => {
    console.error(error);
    return c.json({ error: "internal" }, 500);
  });
  return app;
}
