import { afterAll, beforeEach, expect, test } from "vitest";
import { collectDay } from "../src/collect/collect-day.ts";
import { createDb } from "../src/db.ts";
import type { PrismaClient } from "../src/generated/prisma/client.ts";
import type { PncpClient } from "../src/pncp/client.ts";
import { pncpRow } from "./fixtures.ts";

const db = createDb();
beforeEach(async () => {
  await db.purchase.deleteMany();
  await db.collection.deleteMany();
});
afterAll(() => db.$disconnect());

const pages = (...rows: unknown[][]): PncpClient => ({
  getUpdatedPurchases: async (_day, page) => ({ rows: rows[page - 1] ?? [], totalPages: rows.length }),
});
const collect = (client: PncpClient) => collectDay(db, client, "2026-12-31");
const other = (n: number) => pncpRow({ numeroControlePNCP: `00000000000100-1-00000${n}/2026` });

test("running twice does not duplicate anything", async () => {
  const client = pages([pncpRow(), other(2)], [other(3)]);
  expect(await collect(client)).toMatchObject({ read: 3, created: 3, updated: 0, unchanged: 0 });
  expect(await collect(client)).toMatchObject({ read: 3, created: 0, updated: 0, unchanged: 3 });
  expect(await db.purchase.count()).toBe(3);
  expect(await db.purchaseChange.count()).toBe(0);
});

test("remembers a collected day, but not one that stopped halfway", async () => {
  const broken: PncpClient = {
    getUpdatedPurchases: async (_day, page) => {
      if (page === 1) return { rows: [pncpRow()], totalPages: 2 };
      throw new Error("PNCP is down");
    },
  };
  await expect(collect(broken)).rejects.toThrow("PNCP is down");
  expect(await db.collection.count()).toBe(0);

  await collect(pages([pncpRow()]));
  await collect(pages([pncpRow()]));
  expect(await db.collection.findMany()).toMatchObject([{ day: new Date("2026-12-31") }]);
});

test("updates a changed purchase and writes down what changed", async () => {
  await collect(pages([pncpRow()]));
  const changed = pncpRow({ valorTotalHomologado: 900, dataAtualizacaoGlobal: "2026-12-04T10:00:00" });
  expect(await collect(pages([changed]))).toMatchObject({ created: 0, updated: 1 });
  expect(await collect(pages([changed]))).toMatchObject({ updated: 0, unchanged: 1 });

  const saved = await db.purchase.findFirstOrThrow({ include: { changes: true } });
  expect(saved.closedTotal?.toNumber()).toBe(900);
  expect(saved.changes).toMatchObject([{ field: "closedTotal", oldValue: null, newValue: "900.0000" }]);
});

test("does not write history when only other fields changed", async () => {
  await collect(pages([pncpRow()]));
  await collect(pages([pncpRow({ objetoCompra: "Novo texto", dataAtualizacaoGlobal: "2026-12-04T10:00:00" })]));
  expect((await db.purchase.findFirstOrThrow()).description).toBe("Novo texto");
  expect(await db.purchaseChange.count()).toBe(0);
});

test("an older version never replaces a newer one", async () => {
  await collect(pages([pncpRow({ situacaoCompraNome: "Suspensa", dataAtualizacaoGlobal: "2026-12-04T10:00:00" })]));
  expect(await collect(pages([pncpRow()]))).toMatchObject({ updated: 0, unchanged: 1 });
  expect((await db.purchase.findFirstOrThrow()).status).toBe("Suspensa");
});

/** A database whose first reading waits until every run has read, so the runs really overlap. */
function overlapping(runs: number): PrismaClient[] {
  let waiting = 0;
  const { promise: everyoneRead, resolve } = Promise.withResolvers<void>();
  return Array.from({ length: runs }, () => {
    let first = true;
    return db.$extends({
      query: {
        purchase: {
          async findMany({ args, query }) {
            const result = await query(args);
            if (first) {
              first = false;
              if (++waiting === runs) resolve();
              await everyoneRead;
            }
            return result;
          },
        },
      },
    }) as unknown as PrismaClient;
  });
}

const version = (day: string, status: string) =>
  pages([pncpRow({ situacaoCompraNome: status, dataAtualizacaoGlobal: `2026-12-${day}T10:00:00` })]);

test("two runs at the same time record the same change once", async () => {
  await collect(pages([pncpRow()]));
  await Promise.all(overlapping(2).map((each) => collectDay(each, version("04", "Revogada"), "2026-12-31")));
  expect(await db.purchaseChange.count()).toBe(1);
});

test.each([["a saved purchase", true], ["a new purchase", false]])(
  "the newest version wins when two runs overlap on %s",
  async (_name, alreadySaved) => {
    for (const reversed of [false, true]) {
      await db.purchase.deleteMany();
      if (alreadySaved) await collect(pages([pncpRow()]));
      const versions = [version("04", "Suspensa"), version("05", "Revogada")];
      if (reversed) versions.reverse();
      const databases = overlapping(2);
      await Promise.all(versions.map((client, i) => collectDay(databases[i]!, client, "2026-12-31")));
      expect((await db.purchase.findFirstOrThrow()).status).toBe("Revogada");
    }
  },
);

test("keeps the pages already saved when a later one fails, and finishes on the next run", async () => {
  const working = pages([pncpRow()], [other(2)]);
  const failing: PncpClient = {
    getUpdatedPurchases: async (day, page) => {
      const result = await working.getUpdatedPurchases(day, page);
      if (page === 1 && (await db.purchase.count()) > 0) throw new Error("blocked");
      return result;
    },
  };
  await expect(collect(failing)).rejects.toThrow("blocked");
  expect(await db.purchase.count()).toBe(1);
  expect(await collect(working)).toMatchObject({ created: 1, unchanged: 1 });
});

test("does not skip a purchase when the list shrinks during the run", async () => {
  const list = [pncpRow(), other(2), other(3), other(4)];
  let calls = 0;
  const shrinking: PncpClient = {
    getUpdatedPurchases: async (_day, page) => {
      if (++calls === 3) list.shift(); // The first one changed again and left this day's list.
      return { rows: list.slice((page - 1) * 2, page * 2), totalPages: 2 };
    },
  };
  await collect(shrinking);
  const ids = (await db.purchase.findMany()).map((purchase) => purchase.id);
  expect(ids).toEqual(expect.arrayContaining([other(2), other(3), other(4)].map((row) => row.numeroControlePNCP)));
});

test("rejects a broken row and saves the others", async () => {
  expect(await collect(pages([pncpRow(), { broken: true }]))).toMatchObject({ created: 1, rejected: 1 });
});
