/** A PNCP row with the fields we use. Values are invented. */
export function pncpRow(overrides: Record<string, unknown> = {}) {
  return {
    numeroControlePNCP: "00000000000100-1-000001/2026",
    anoCompra: 2026,
    sequencialCompra: 1,
    objetoCompra: "Material de teste",
    situacaoCompraNome: "Divulgada no PNCP",
    valorTotalEstimado: 1000.5,
    valorTotalHomologado: null,
    dataAberturaProposta: "2026-11-05T08:00:00",
    dataEncerramentoProposta: "2026-11-20T09:00:00",
    dataPublicacaoPncp: "2026-11-05T10:00:00",
    dataAtualizacaoGlobal: "2026-11-05T10:00:00",
    orgaoEntidade: { cnpj: "00000000000100", razaoSocial: "Órgão de teste" },
    unidadeOrgao: { nomeUnidade: "Unidade", municipioNome: "Salvador", ufSigla: "BA" },
    ...overrides,
  };
}
