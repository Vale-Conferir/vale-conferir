import { z } from "zod";

/** PNCP sends local dates without a time zone. They are in Brasília time, UTC-3. */
const brasiliaDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/)
  .transform((value) => new Date(`${value}-03:00`))
  // Values such as year 9999 are valid text but break date handling later.
  .refine((date) => date.getUTCFullYear() >= 2000 && date.getUTCFullYear() <= 2100, "Implausible date");

/** PostgreSQL text cannot hold the NUL character. */
const text = z.string().transform((value) => value.replaceAll("\0", ""));

const money = z
  .number()
  .min(-1e15)
  .max(1e15) // Far above any real purchase, and it fits the database column.
  .nullish()
  .transform((value) => (value == null ? null : value.toFixed(4)));

const rowSchema = z.object({
  numeroControlePNCP: z.string().regex(/^[0-9A-Z/-]+$/),
  anoCompra: z.int32(),
  sequencialCompra: z.int32(),
  objetoCompra: text,
  situacaoCompraNome: text,
  valorTotalEstimado: money,
  valorTotalHomologado: money,
  dataAberturaProposta: brasiliaDate.nullish(),
  dataEncerramentoProposta: brasiliaDate.nullish(),
  dataPublicacaoPncp: brasiliaDate,
  dataAtualizacaoGlobal: brasiliaDate,
  orgaoEntidade: z.object({ cnpj: z.string().regex(/^[0-9A-Z]+$/), razaoSocial: text }),
  unidadeOrgao: z
    .object({
      nomeUnidade: text.nullish(),
      municipioNome: text.nullish(),
      ufSigla: z.string().regex(/^[A-Z]{2}$/).nullish(),
    })
    .nullish(),
});

const idSchema = z.object({ numeroControlePNCP: z.string() });

/** Turns a PNCP row into our own format. Returns an error message when the row is not usable. */
export function parsePurchase(row: unknown) {
  const result = rowSchema.safeParse(row);
  if (!result.success) {
    const id = idSchema.safeParse(row).data?.numeroControlePNCP ?? "no identifier";
    return { ok: false as const, id, error: z.prettifyError(result.error) };
  }
  const r = result.data;
  return {
    ok: true as const,
    purchase: {
      id: r.numeroControlePNCP,
      agencyCnpj: r.orgaoEntidade.cnpj,
      agencyName: r.orgaoEntidade.razaoSocial,
      year: r.anoCompra,
      sequence: r.sequencialCompra,
      unitName: r.unidadeOrgao?.nomeUnidade ?? null,
      city: r.unidadeOrgao?.municipioNome ?? null,
      state: r.unidadeOrgao?.ufSigla ?? null,
      description: r.objetoCompra,
      status: r.situacaoCompraNome,
      estimatedTotal: r.valorTotalEstimado,
      closedTotal: r.valorTotalHomologado,
      proposalsOpenAt: r.dataAberturaProposta ?? null,
      proposalsCloseAt: r.dataEncerramentoProposta ?? null,
      publishedAt: r.dataPublicacaoPncp,
      sourceUpdatedAt: r.dataAtualizacaoGlobal,
    },
  };
}

export type PurchaseData = Extract<ReturnType<typeof parsePurchase>, { ok: true }>["purchase"];
