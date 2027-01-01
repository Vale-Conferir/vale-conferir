import type { PrismaClient, Purchase } from "../generated/prisma/client.ts";
import type { PurchaseData } from "../pncp/purchase.ts";
import { findChanges } from "./changes.ts";

export type SaveResult = { created: number; updated: number; unchanged: number };

/**
 * Saves purchases so that running it again changes nothing:
 * new ones are created, newer versions replace the saved one and leave a history, the rest is skipped.
 */
export async function savePurchases(db: PrismaClient, purchases: PurchaseData[]): Promise<SaveResult> {
  const incoming = newestById(purchases);
  const pending = new Map(incoming);
  let created = 0;
  let updated = 0;

  // Another run may save the same purchase between our reading and our writing. Whatever it got ahead
  // of us on stays pending and is compared again, so the newest version always wins.
  while (pending.size > 0) {
    const saved = await db.purchase.findMany({ where: { id: { in: [...pending.keys()] } } });
    const savedIds = new Set(saved.map((purchase) => purchase.id));

    const missing = [...pending.values()].filter((purchase) => !savedIds.has(purchase.id));
    if (missing.length > 0) {
      const { count } = await db.purchase.createMany({ data: missing, skipDuplicates: true });
      created += count;
      if (count === missing.length) for (const { id } of missing) pending.delete(id);
    }

    for (const current of saved) {
      const next = pending.get(current.id);
      if (!next) continue;
      if (next.sourceUpdatedAt <= current.sourceUpdatedAt) pending.delete(current.id);
      else if (await replace(db, current, next)) {
        updated++;
        pending.delete(current.id);
      }
    }
  }

  return { created, updated, unchanged: incoming.size - created - updated };
}

/** Saves the new version and its history together. Returns false if another run changed it first. */
function replace(db: PrismaClient, current: Purchase, next: PurchaseData): Promise<boolean> {
  const changes = findChanges(
    {
      ...current,
      estimatedTotal: current.estimatedTotal?.toFixed(4) ?? null,
      closedTotal: current.closedTotal?.toFixed(4) ?? null,
    },
    next,
  );
  return db.$transaction(async (tx) => {
    const { count } = await tx.purchase.updateMany({
      where: { id: current.id, sourceUpdatedAt: current.sourceUpdatedAt },
      data: next,
    });
    if (count === 0) return false;
    await tx.purchaseChange.createMany({
      data: changes.map((change) => ({
        ...change,
        purchaseId: current.id,
        sourceUpdatedAt: next.sourceUpdatedAt,
      })),
    });
    return true;
  });
}

function newestById(purchases: PurchaseData[]): Map<string, PurchaseData> {
  const byId = new Map<string, PurchaseData>();
  for (const purchase of purchases) {
    const other = byId.get(purchase.id);
    if (!other || purchase.sourceUpdatedAt > other.sourceUpdatedAt) byId.set(purchase.id, purchase);
  }
  return byId;
}
