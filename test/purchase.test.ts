import { expect, test } from "vitest";
import { isValidDay, yesterday } from "../src/collect/day.ts";
import { parsePurchase } from "../src/pncp/purchase.ts";
import { pncpRow } from "./fixtures.ts";

test("reads PNCP dates as Brasília time", () => {
  const parsed = parsePurchase(pncpRow());
  expect(parsed.ok && parsed.purchase.publishedAt.toISOString()).toBe("2026-11-05T13:00:00.000Z");
});

test("keeps a missing price as missing, not as zero", () => {
  const parsed = parsePurchase(pncpRow());
  expect(parsed.ok && parsed.purchase.closedTotal).toBeNull();
  expect(parsed.ok && parsed.purchase.estimatedTotal).toBe("1000.5000");
});

test("rejects a row without an identifier", () => {
  expect(parsePurchase(pncpRow({ numeroControlePNCP: undefined })).ok).toBe(false);
});

test("rejects what the database cannot hold, naming the purchase", () => {
  const parsed = parsePurchase(pncpRow({ valorTotalEstimado: 1e17 }));
  expect(parsed).toMatchObject({ ok: false, id: "00000000000100-1-000001/2026" });
});

test.each(["9999-12-31T23:59:59", "0000-01-01T00:00:00", "2026-13-01T00:00:00"])(
  "rejects the implausible date %s",
  (date) => {
    expect(parsePurchase(pncpRow({ dataEncerramentoProposta: date })).ok).toBe(false);
  },
);

test("accepts an agency whose CNPJ has letters", () => {
  const row = pncpRow({
    numeroControlePNCP: "12ABC34501DE35-1-000001/2026",
    orgaoEntidade: { cnpj: "12ABC34501DE35", razaoSocial: "Órgão de teste" },
  });
  expect(parsePurchase(row).ok).toBe(true);
});

test("removes the NUL character from texts", () => {
  const parsed = parsePurchase(pncpRow({ objetoCompra: "Mesa\0 escolar" }));
  expect(parsed.ok && parsed.purchase.description).toBe("Mesa escolar");
});

test("yesterday follows Brasília, not UTC", () => {
  expect(yesterday(new Date("2027-01-02T01:00:00Z"))).toBe("2026-12-31");
  expect(yesterday(new Date("2027-01-02T04:00:00Z"))).toBe("2027-01-01");
});

test("recognizes real days only", () => {
  expect(isValidDay("2026-12-31")).toBe(true);
  expect(isValidDay("2026-02-30")).toBe(false);
  expect(isValidDay("31/12/2026")).toBe(false);
});
