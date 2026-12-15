/**
 * Lê um valor em reais digitado à mão. "1.250" e "1.250,00" valem mil duzentos e cinquenta;
 * "12.50" e "12,50" valem doze e cinquenta. Qualquer outro formato devolve NaN.
 */
export function lerReais(texto: string): number {
  const t = texto.trim().replace(/^R\$\s*/i, "");
  if (t.length > 24 || t.split(/[,.](?=\d{1,2}$)/)[0]!.replace(/\./g, "").length > 12) return NaN;
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d{1,2})?$/.test(t))
    return Number(t.replace(/\./g, "").replace(",", "."));
  if (/^\d+([.,]\d{1,2})?$/.test(t)) return Number(t.replace(",", "."));
  return NaN;
}

/** Soma em centavos inteiros para não sobrar resíduo de ponto flutuante. */
export const somarReais = (valores: number[]) =>
  valores.reduce((soma, v) => soma + Math.round(v * 100), 0) / 100;
