import type { PurchaseData } from "../pncp/purchase.ts";

/** The fields worth a line in the history. Everything else is only updated. */
const TRACKED_FIELDS = [
  "status",
  "estimatedTotal",
  "closedTotal",
  "proposalsOpenAt",
  "proposalsCloseAt",
] as const;

type Tracked = Pick<PurchaseData, (typeof TRACKED_FIELDS)[number]>;
export type Change = { field: string; oldValue: string | null; newValue: string | null };

/** Lists what changed between the saved version and the new one. */
export function findChanges(saved: Tracked, incoming: Tracked): Change[] {
  return TRACKED_FIELDS.flatMap((field) => {
    const oldValue = toText(saved[field]);
    const newValue = toText(incoming[field]);
    return oldValue === newValue ? [] : [{ field, oldValue, newValue }];
  });
}

function toText(value: string | Date | null): string | null {
  return value instanceof Date ? value.toISOString() : value;
}
