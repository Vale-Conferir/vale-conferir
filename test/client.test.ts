import { expect, test, vi } from "vitest";
import { createPncpClient } from "../src/pncp/client.ts";

const ok = () => Response.json({ data: [{ id: 1 }], totalPaginas: 3 });
const status = (code: number, headers = {}) => new Response(null, { status: code, headers });

function setup(...responses: Array<Response | Error>) {
  const fetch = vi.fn(async (_url: URL | RequestInfo) => {
    const next = responses.shift();
    if (!next) throw new Error("No more responses");
    if (next instanceof Error) throw next;
    return next;
  });
  const sleep = vi.fn(async (_ms: number) => {});
  return { client: createPncpClient({ fetch: fetch as typeof globalThis.fetch, sleep }), fetch, sleep };
}

test("asks for electronic auctions updated on the day", async () => {
  const { client, fetch } = setup(ok());
  expect(await client.getUpdatedPurchases("2026-12-31", 2)).toEqual({ rows: [{ id: 1 }], totalPages: 3 });
  const url = new URL(String(fetch.mock.calls[0]?.[0]));
  expect(Object.fromEntries(url.searchParams)).toEqual({
    dataInicial: "20261231",
    dataFinal: "20261231",
    codigoModalidadeContratacao: "6",
    pagina: "2",
    tamanhoPagina: "50",
  });
});

test("tries again after a block, a server error and a network error", async () => {
  const { client, fetch } = setup(status(429), status(408), status(500), new Error("network"), ok());
  await client.getUpdatedPurchases("2026-12-31", 1);
  expect(fetch).toHaveBeenCalledTimes(5);
});

test("waits at least as long as PNCP asks", async () => {
  const { client, sleep } = setup(status(429, { "retry-after": "20" }), ok());
  await client.getUpdatedPurchases("2026-12-31", 1);
  expect(sleep).toHaveBeenCalledWith(20_000);
});

test("stops when PNCP asks for a long wait", async () => {
  const { client, fetch } = setup(status(429, { "retry-after": "300" }), ok());
  await expect(client.getUpdatedPurchases("2026-12-31", 1)).rejects.toThrow("wait 300 s");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("gives up after six attempts instead of skipping the page", async () => {
  const { client, fetch } = setup(...Array.from({ length: 10 }, () => status(429)));
  await expect(client.getUpdatedPurchases("2026-12-31", 1)).rejects.toThrow("after 6 attempts");
  expect(fetch).toHaveBeenCalledTimes(6);
});

test("does not repeat a request that PNCP refused", async () => {
  const { client, fetch } = setup(status(400), ok());
  await expect(client.getUpdatedPurchases("2026-12-31", 1)).rejects.toThrow("HTTP 400");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("treats a day without purchases as empty", async () => {
  const { client } = setup(status(204));
  expect(await client.getUpdatedPurchases("2026-12-25", 1)).toEqual({ rows: [], totalPages: 0 });
});
