import { collectDay } from "./collect/collect-day.ts";
import { isValidDay, yesterday } from "./collect/day.ts";
import { createDb } from "./db.ts";
import { createPncpClient } from "./pncp/client.ts";

const day = process.argv[2] ?? yesterday();
if (!isValidDay(day) || day > yesterday()) {
  console.error("Usage: npm run collect -- YYYY-MM-DD (yesterday or earlier)");
  process.exit(1);
}

const db = createDb();
const pncp = createPncpClient({
  onRetry: (reason, waitMs) => console.log(`  PNCP: ${reason}. Trying again in ${waitMs / 1_000} s`),
});

const startedAt = Date.now();
try {
  console.log(`Collecting ${day}`);
  const result = await collectDay(db, pncp, day, {
    onPage: (page, totalPages) => console.log(`  page ${page} of ${totalPages} saved`),
    onRejected: (error) => console.error(`  row rejected: ${error}`),
  });
  console.table({ ...result, seconds: Math.round((Date.now() - startedAt) / 1_000) });
  if (result.rejected > 0) process.exitCode = 1;
} catch (error) {
  console.error("Collection stopped. Saved pages are safe, so it can run again.");
  console.error(error);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
