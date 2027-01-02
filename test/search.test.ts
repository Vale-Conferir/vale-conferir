import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../src/api/app.ts";
import { createDb } from "../src/db.ts";
import type { PrismaClient } from "../src/generated/prisma/client.ts";
import { parsePurchase } from "../src/pncp/purchase.ts";
import { findMatches } from "../src/search/matches.ts";
import { SYNONYMS } from "../src/search/synonyms.ts";
import { normalize, readTerms } from "../src/search/terms.ts";
import { pncpRow } from "./fixtures.ts";

const db = createDb();
const app = createApp(db);
beforeEach(async () => {
  await db.purchase.deleteMany();
  await db.collection.deleteMany();
});
afterAll(() => db.$disconnect());

let next = 1;
async function save(objetoCompra: string, municipioNome = "Salvador", ufSigla = "BA", dataPublicacaoPncp = "2026-11-05T10:00:00") {
  const numeroControlePNCP = `00000000000100-1-${String(next++).padStart(6, "0")}/2026`;
  const unidadeOrgao = { nomeUnidade: "Unidade", municipioNome, ufSigla };
  const result = parsePurchase(pncpRow({ numeroControlePNCP, objetoCompra, unidadeOrgao, dataPublicacaoPncp }));
  if (!result.ok) throw new Error(result.error);
  await db.purchase.create({ data: result.purchase });
}

async function get(params: Record<string, string>) {
  const response = await app.request(`/purchases?${new URLSearchParams(params)}`);
  return { status: response.status, body: await response.json() };
}
const found = async (params: Record<string, string>) =>
  (await get(params)).body.purchases.map((purchase: { description: string }) => purchase.description).sort();

test("finds a word with or without accents, capitals and plural", async () => {
  await save("AQUISIÇÃO DE PNEUS NOVOS");
  await save("Câmaras frias");
  for (const q of ["pneu", "Pneus", "PNEU"]) expect(await found({ q })).toEqual(["AQUISIÇÃO DE PNEUS NOVOS"]);
  for (const q of ["camara", "câmaras"]) expect(await found({ q })).toEqual(["Câmaras frias"]);
});

test("looks at the beginning of words, and short words must match whole", async () => {
  await save("Móveis planejados");
  await save("Conservação de imóveis");
  await save("Recarga de gás");
  await save("Redução de gastos");
  expect(await found({ q: "móveis" })).toEqual(["Móveis planejados"]);
  expect(await found({ q: "gás" })).toEqual(["Recarga de gás"]);
});

test.each([
  ["material", "materiais"],
  ["hospital", "hospitais"],
  ["caminhão", "caminhões"],
  ["pão", "pães"],
  ["móvel", "móveis"],
  ["civil", "civis"],
  ["têxtil", "têxteis"],
  ["viagem", "viagens"],
  ["lençol", "lençóis"],
  ["gás", "gases"],
  ["setor", "setores"],
  ["veículo", "veículos"],
  ["cross", "cross"],
])("%s and %s are the same word", async (one, many) => {
  await save(`A ${one} x`);
  await save(`B ${many} x`);
  expect(await found({ q: many })).toContain(`B ${many} x`);
  expect(await found({ q: one })).toHaveLength(2);
  if (many !== "gases") expect(await found({ q: many })).toHaveLength(2);
});

test("cutting the plural does not reach another word", async () => {
  await save("Livros didáticos");
  await save("Um dos itens");
  await save("Sensores de presença");
  expect(await found({ q: "livres" })).toEqual([]);
  expect(await found({ q: "doses" })).toEqual([]);
  expect(await found({ q: "sem" })).toEqual([]);
});

test("every synonym in the list finds its purchases", async () => {
  for (const [word, others] of Object.entries(SYNONYMS)) {
    for (const other of others) {
      await db.purchase.deleteMany();
      await save(`Compra de ${other}`);
      expect(await found({ q: word }), `${word} → ${other}`).toHaveLength(1);
    }
  }
});

test("synonyms work one way and accept the plural", async () => {
  await save("Notebooks");
  await save("Desktops");
  expect(await found({ q: "computadores" })).toEqual(["Desktops", "Notebooks"]);
  expect(await found({ q: "notebook" })).toEqual(["Notebooks"]);
});

test("a theme with two words is read as one", () => {
  const theme = [["ar-condicionado", "climatização"]];
  expect(readTerms("ar condicionado")).toEqual(theme);
  expect(readTerms("Ar-Condicionado")).toEqual(theme);
});

test("looking for building work does not bring labour", async () => {
  await save("Limpeza com dedicação de mão-de-obra");
  await save("Execução de obras na escola");
  expect(await found({ q: "obra" })).toEqual(["Execução de obras na escola"]);
  expect(await found({ q: "mão de obra" })).toEqual(["Limpeza com dedicação de mão-de-obra"]);
});

test("all the words typed must be there", async () => {
  await save("Medicamentos para a escola");
  await save("Medicamentos para o hospital");
  expect(await found({ q: "remédio para hospital" })).toEqual(["Medicamentos para o hospital"]);
});

test("filters by city and state", async () => {
  await save("Merenda 1", "São Paulo", "SP");
  await save("Merenda 2", "São Paulo do Potengi", "RN");
  await save("Merenda 3", "Santos", "SP");
  expect(await found({ q: "merenda", city: "sao paulo" })).toEqual(["Merenda 1"]);
  expect(await found({ state: "sp" })).toEqual(["Merenda 1", "Merenda 3"]);
  expect(await found({ city: "", state: "" })).toHaveLength(3);
});

test("shows the newest first, in pages", async () => {
  for (let day = 1; day <= 21; day++) {
    await save(`Dia ${day}`, "Salvador", "BA", `2026-11-${String(day).padStart(2, "0")}T10:00:00`);
  }
  const first = (await get({})).body;
  expect(first).toMatchObject({ total: 21, page: 1, pageSize: 20 });
  expect(first.purchases[0].description).toBe("Dia 21");
  expect((await get({ page: "2" })).body.purchases).toMatchObject([{ description: "Dia 1" }]);
});

test("says which words it looked for", async () => {
  expect((await get({ q: "merendas para ônibus" })).body.terms).toEqual([
    ["merenda", "alimentação escolar", "PNAE"],
    ["ônibus"],
  ]);
  expect(readTerms("mão de obra")).toEqual([["mão de obra"]]);
});

test.each([
  ["merenda", "Gêneros para a MERENDA escolar", ["MERENDA"]],
  ["merenda", "Itens da alimentação - escolar (merendas)", ["alimentação - escolar", "merendas"]],
  ["remédio", "🚑 Aquisição de Medicamentos", ["Medicamentos"]],
  ["pão", "Pa\u0303es e bolos", ["Pa\u0303es"]],
  ["café", "Cafe\u0301 em pó", ["Cafe\u0301"]],
  ["obra", "Mão de obra para obras", ["obras"]],
  ["mão", "Creme para mão e mão de obra", ["mão"]],
  ["mão de obra", "Com mão-de-obra, sem obra", ["mão-de-obra"]],
  ["computador", "Microcomputadores e NOTEBOOKS", ["Microcomputadores", "NOTEBOOKS"]],
  ["gás", "Gás, gastos", ["Gás"]],
  ["pneu câmara", "Câmaras e pneus", ["Câmaras", "pneus"]],
])("for %s, points to the words in: %s", (q, text, words) => {
  expect(findMatches(text, readTerms(q)).map(({ start, end }) => text.slice(start, end))).toEqual(words);
});

test("the answer has the found words and the last collection", async () => {
  await save("Compra de pneus");
  expect((await get({})).body.collectedAt).toBeNull();
  const finished = (day: string, finishedAt: string) => ({ day: new Date(day), finishedAt: new Date(finishedAt) });
  await db.collection.createMany({
    data: [finished("2026-12-31", "2027-01-01T06:00:00Z"), finished("2026-12-01", "2027-01-05T06:00:00Z")],
  });
  const { body } = await get({ q: "pneu" });
  expect(body.purchases[0].matches).toEqual([{ start: 10, end: 15 }]);
  expect(body.collectedAt).toBe("2027-01-01T06:00:00.000Z");
  expect((await get({ q: "de" })).body.collectedAt).toBe(body.collectedAt);
  expect((await get({})).body.purchases[0].matches).toEqual([]);
});

test("filters by day of publication in Brasília time, including both days", async () => {
  await save("A", "Salvador", "BA", "2026-11-04T23:59:59");
  await save("B", "Salvador", "BA", "2026-11-05T00:00:00");
  await save("C", "Salvador", "BA", "2026-11-06T23:59:59");
  await save("D", "Salvador", "BA", "2026-11-07T00:00:00");
  expect(await found({ from: "2026-11-05", to: "2026-11-06" })).toEqual(["B", "C"]);
  expect(await found({ from: "2026-11-06" })).toEqual(["C", "D"]);
  expect(await found({ to: "2026-11-04" })).toEqual(["A"]);
  expect(await found({ from: "", to: "" })).toHaveLength(4);
  expect(await found({ from: "2026-11-07", to: "2026-11-05" })).toEqual([]);
});

test("a search with nothing to look for finds nothing", async () => {
  await save("Merenda");
  for (const q of ["de", "%", "'; --"]) expect((await get({ q })).body, q).toMatchObject({ total: 0, purchases: [] });
});

test("refuses invalid parameters", async () => {
  expect((await get({ from: "0000-01-01" })).status).toBe(400);
  const invalid = { from: "2026-02-30", to: "01/12/2026", state: "Bahia", page: "0", q: "a".repeat(101), city: "a".repeat(101) };
  for (const [parameter, value] of Object.entries(invalid)) {
    expect(await get({ [parameter]: value })).toEqual({ status: 400, body: { error: "invalid_parameter", parameter } });
  }
});

test("accepts up to 8 different terms and counts a repeated one once", async () => {
  await save("Merenda");
  expect(await found({ q: "merenda ".repeat(12) })).toEqual(["Merenda"]);
  expect((await get({ q: "um1 dois2 tres3 quatro4 cinco5 seis6 sete7 oito8" })).status).toBe(200);
  expect(await get({ q: "um1 dois2 tres3 quatro4 cinco5 seis6 sete7 oito8 nove9" })).toEqual({
    status: 400,
    body: { error: "invalid_parameter", parameter: "q" },
  });
});

test("purchases published at the same time keep one order", async () => {
  for (let i = 0; i < 21; i++) await save("Igual");
  const ids = async (page: string) => (await get({ page })).body.purchases.map((p: { id: string }) => p.id);
  const all = [...(await ids("1")), ...(await ids("2"))];
  expect(all).toEqual([...all].sort().reverse());
  expect(all).toHaveLength(21);
});

test("a changed purchase is found by its new text", async () => {
  await save("Pneus");
  await db.purchase.updateMany({ data: { description: "Cadeiras" } });
  expect(await found({ q: "cadeira" })).toEqual(["Cadeiras"]);
  expect(await found({ q: "pneu" })).toEqual([]);
});

test("a database failure does not show details", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fails = () => Promise.reject(new Error("secret"));
  const broken = { collection: { findFirst: fails }, purchase: { count: () => Promise.reject(new Error("secret")), findMany: async () => [] } };
  const response = await createApp(broken as unknown as PrismaClient).request("/purchases");
  expect([response.status, await response.json()]).toEqual([500, { error: "internal" }]);
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});

test("the code and the database prepare text the same way", async () => {
  const text = "  Mão-de-obra, AÇÃO & 1º lote: café\n(cafe\u0301) İstanbul – R$ 10,50 ñ ß 中文";
  const [row] = await db.$queryRaw<{ text: string }[]>`SELECT search_text(${text}) AS text`;
  expect(row?.text).toBe(normalize(text));
});
