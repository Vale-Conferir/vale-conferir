import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { findPurchases, type Purchase, type Results } from "../lib/api.ts";
import { firstDay, readSearch, searchPath, type Search } from "../lib/search.ts";
import { formatMoney, heading, officialPage, otherWords, situation, summary } from "../lib/text.ts";

const empty: Search = { q: "", city: "", state: "", period: "", page: 1 };
const results = (total: number, city?: string) =>
  ({ total, purchases: total && city ? [{ city }] : [] }) as unknown as Results;

afterEach(() => mock.restoreAll());

test("reads the address and leaves out what makes no sense", () => {
  assert.deepEqual(readSearch({ q: " merenda ", cidade: "Salvador", estado: "ba", periodo: "30", pagina: "2" }), {
    q: "merenda",
    city: "Salvador",
    state: "BA",
    period: "30",
    page: 2,
  });
  assert.deepEqual(readSearch({ q: ["a", "b"], estado: "ZZ", periodo: "toString", pagina: "-1" }), { ...empty, q: "a" });
  assert.equal(searchPath(empty), "/");
  assert.equal(searchPath({ ...empty, q: "pão & café", state: "MT", period: "7", page: 2 }), "/?q=p%C3%A3o+%26+caf%C3%A9&estado=MT&periodo=7&pagina=2");
});

test("a period ends today and follows Brasília time", () => {
  const lateNight = new Date("2027-01-02T02:30:00Z"); // Still January 1st in Brasília.
  assert.equal(firstDay("7", lateNight), "2026-12-26");
  assert.equal(firstDay("30", lateNight), "2026-12-03");
  assert.equal(firstDay("365", lateNight), "2026-01-02");
  assert.equal(firstDay("", lateNight), "");
});

test("writes prices without losing cents", () => {
  assert.deepEqual(formatMoney("3568467"), { whole: "3.568.467", cents: "00" });
  assert.deepEqual(formatMoney("9007199254740993.07"), { whole: "9.007.199.254.740.993", cents: "07" });
  assert.equal(formatMoney("0"), null);
  assert.equal(formatMoney(null), null);
});

test("says how many purchases were found", () => {
  assert.equal(heading(empty, results(502)), "Compras mais recentes");
  assert.equal(heading({ ...empty, q: "merenda" }, results(1)), "1 compra com “merenda”");
  assert.equal(heading({ ...empty, city: "salvador", state: "BA" }, results(1200, "Salvador")), "1.200 compras em Salvador, BA");
  assert.equal(heading({ ...empty, q: "merenda", period: "30" }, results(3)), "3 compras com “merenda” nos últimos 30 dias");
  assert.equal(heading({ ...empty, period: "365" }, results(428)), "428 compras no último ano");
  assert.equal(heading({ ...empty, q: "x" }, results(0)), "Nenhuma compra encontrada");
  assert.equal(otherWords([["merenda", "alimentação escolar", "PNAE"]]), "alimentação escolar e PNAE");
  assert.equal(otherWords([["pneu"]]), "");
});

test("says whether the purchase still takes proposals, in Brasília time", () => {
  const purchase = { status: "Divulgada no PNCP", proposalsCloseAt: "2027-01-15T02:00:00Z" } as Purchase;
  const at = (now: string, changes = {}) => situation({ ...purchase, ...changes }, new Date(now));
  assert.deepEqual(at("2027-01-01"), { open: true, text: "Recebe propostas até 14/01/2027" });
  assert.deepEqual(at("2027-02-01"), { open: false, text: "Propostas encerradas em 14/01/2027" });
  assert.deepEqual(at("2027-01-01", { status: "Suspensa" }), { open: false, text: "Compra suspensa" });
  assert.deepEqual(at("2027-01-01", { proposalsCloseAt: null }), { open: false, text: "Prazo não informado" });
});

test("starts the summary near the word found", () => {
  const read = (description: string, word: string) => {
    const start = description.indexOf(word);
    return summary({ description, matches: [{ start, end: start + word.length }] });
  };
  assert.deepEqual(read("[Portal X] - Compra de pneus novos", "pneus"), [
    { text: "Compra de ", found: false },
    { text: "pneus", found: true },
    { text: " novos", found: false },
  ]);
  const long = read(`${"palavra ".repeat(40)}pneus`, "pneus");
  assert.equal(long[0]?.text, "… ");
  assert.ok(long[1]!.text.startsWith("palavra") && long[1]!.text.length <= 70);
  assert.deepEqual(read(`${"x".repeat(200)} pneus`, "pneus").at(-1), { text: "pneus", found: true });
  assert.deepEqual(summary({ description: "Sem destaque", matches: [] }), [{ text: "Sem destaque", found: false }]);
});

test("points to the official page", () => {
  assert.equal(officialPage("10735145000194-1-000299/2026"), "https://pncp.gov.br/app/editais/10735145000194/2026/299");
});

test("a failure of the API becomes an answer", async () => {
  mock.method(console, "error", () => {});
  const answer = (respond: () => Promise<Response>) => {
    mock.method(globalThis, "fetch", respond);
    return findPurchases(empty);
  };
  const unavailable = { ok: false, reason: "unavailable" };
  assert.deepEqual(await answer(() => Promise.reject(new Error("down"))), unavailable);
  assert.deepEqual(await answer(async () => new Response("<html>", { status: 502 })), unavailable);
  assert.deepEqual(await answer(async () => Response.json({})), unavailable);
  assert.deepEqual(await answer(async () => Response.json(null)), unavailable);
  assert.deepEqual(await answer(async () => Response.json({ error: "invalid_parameter", parameter: "q" }, { status: 400 })), {
    ok: false,
    reason: "too-many-words",
  });
});
