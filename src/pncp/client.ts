import { z } from "zod";

const BASE_URL = "https://pncp.gov.br/api/consulta/v1/contratacoes/atualizacao";
const ELECTRONIC_AUCTION = "6";
const PAGE_SIZE = "50"; // PNCP rejects 100.
const TIMEOUT_MS = 30_000;
/** PNCP blocks clients that call too fast. Measured on 2027-01-01: 0.7 s mostly works, not always. */
const PAUSE_MS = 1_000;
const MAX_RETRY_AFTER_MS = 120_000;
const RETRY_WAITS_MS = [3_000, 6_000, 12_000, 24_000, 48_000];

const pageSchema = z.object({
  data: z.array(z.unknown()),
  totalPaginas: z.number().int().nonnegative(),
});

export type PncpPage = { rows: unknown[]; totalPages: number };
export type PncpClient = { getUpdatedPurchases(day: string, page: number): Promise<PncpPage> };

type Options = {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (reason: string, waitMs: number) => void;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Reads PNCP one call at a time, waiting between calls and retrying temporary failures. */
export function createPncpClient(options: Options = {}): PncpClient {
  const { fetch: doFetch = fetch, sleep = defaultSleep, onRetry } = options;
  let isFirstCall = true;

  async function request(url: URL): Promise<PncpPage> {
    for (let attempt = 0; ; attempt++) {
      if (!isFirstCall) await sleep(PAUSE_MS);
      isFirstCall = false;

      let reason: string;
      let retryAfterMs = 0;
      try {
        const response = await doFetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (response.status === 204) return { rows: [], totalPages: 0 };
        if (response.ok) {
          const page = pageSchema.parse(await response.json());
          return { rows: page.data, totalPages: page.totalPaginas };
        }
        reason = `HTTP ${response.status}`;
        if (![408, 429].includes(response.status) && response.status < 500) {
          throw new PermanentError(`PNCP refused the request (${reason}): ${url}`);
        }
        retryAfterMs = Number(response.headers.get("retry-after")) * 1_000 || 0;
        if (retryAfterMs > MAX_RETRY_AFTER_MS) {
          throw new PermanentError(`PNCP asked to wait ${retryAfterMs / 1_000} s. Run again later.`);
        }
      } catch (error) {
        // A wrong request or an unexpected format will not fix itself.
        if (error instanceof PermanentError || error instanceof z.ZodError) throw error;
        reason = error instanceof Error ? error.message : String(error);
      }

      const wait = RETRY_WAITS_MS[attempt];
      if (wait === undefined) {
        throw new Error(`PNCP failed after ${attempt + 1} attempts (${reason}): ${url}`);
      }
      const waitMs = Math.max(wait, retryAfterMs);
      onRetry?.(reason, waitMs);
      await sleep(waitMs);
    }
  }

  return {
    getUpdatedPurchases(day, page) {
      const url = new URL(BASE_URL);
      const compactDay = day.replaceAll("-", "");
      url.search = new URLSearchParams({
        dataInicial: compactDay,
        dataFinal: compactDay,
        codigoModalidadeContratacao: ELECTRONIC_AUCTION,
        pagina: String(page),
        tamanhoPagina: PAGE_SIZE,
      }).toString();
      return request(url);
    },
  };
}

class PermanentError extends Error {}
