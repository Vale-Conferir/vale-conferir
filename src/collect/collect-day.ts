import type { PrismaClient } from "../generated/prisma/client.ts";
import type { PncpClient } from "../pncp/client.ts";
import { parsePurchase, type PurchaseData } from "../pncp/purchase.ts";
import { savePurchases, type SaveResult } from "./save.ts";

export type DayResult = SaveResult & { read: number; rejected: number };

type Options = {
  onPage?: (page: number, totalPages: number) => void;
  onRejected?: (error: string) => void;
};

/**
 * Collects every electronic auction created or changed on PNCP on the given day (YYYY-MM-DD).
 * The day must be over: today's list still grows, and this would miss what comes later.
 *
 * Pages are read from the last to the first. A purchase that changes again during the run leaves this
 * day's list and pulls the following ones one position back. Going backwards, we may read one twice,
 * which is harmless. Going forwards, we would skip one.
 */
export async function collectDay(
  db: PrismaClient,
  pncp: PncpClient,
  day: string,
  { onPage, onRejected }: Options = {},
): Promise<DayResult> {
  const total: DayResult = { read: 0, created: 0, updated: 0, unchanged: 0, rejected: 0 };
  const { totalPages } = await pncp.getUpdatedPurchases(day, 1);

  for (let page = totalPages; page >= 1; page--) {
    const { rows } = await pncp.getUpdatedPurchases(day, page);
    const purchases: PurchaseData[] = [];
    for (const row of rows) {
      const parsed = parsePurchase(row);
      if (parsed.ok) purchases.push(parsed.purchase);
      else {
        total.rejected++;
        onRejected?.(`page ${page}, ${parsed.id}: ${parsed.error}`);
      }
    }

    const saved = await savePurchases(db, purchases);
    total.read += rows.length;
    total.created += saved.created;
    total.updated += saved.updated;
    total.unchanged += saved.unchanged;
    onPage?.(page, totalPages);
  }

  const finishedAt = new Date();
  const id = new Date(`${day}T00:00:00Z`);
  await db.collection.upsert({ where: { day: id }, create: { day: id, finishedAt }, update: { finishedAt } });
  return total;
}
