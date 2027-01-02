/**
 * Everyday word → words that official texts use for the same thing. Approved by the author.
 * It works one way: "computador" also finds "notebook", but "notebook" does not find desktops.
 */
export const SYNONYMS: Record<string, string[]> = {
  merenda: ["alimentação escolar", "PNAE"],
  comida: [
    "merenda",
    "gêneros alimentícios",
    "alimento",
    "alimentação",
    "refeição",
    "refeições",
    "hortifruti",
  ],
  remédio: ["medicamento", "farmacológico"],
  dentista: ["odontológico", "odontologia"],
  carro: ["veículo", "automóvel", "automóveis"],
  gasolina: ["combustível", "combustíveis", "diesel", "etanol"],
  computador: ["microcomputador", "notebook", "desktop"],
  impressora: ["impressão"],
  asfalto: ["asfáltico", "pavimentação"],
  obra: ["reforma"],
  lixo: ["resíduos"],
  móveis: ["mobiliário"],
  uniforme: ["fardamento", "vestuário"],
  "ar-condicionado": ["climatização"],
  luz: ["iluminação", "luminária", "lâmpada"],
  papelaria: ["material de expediente", "materiais de expediente"],
  vigilante: ["vigilância armada", "segurança não armada"],
};
