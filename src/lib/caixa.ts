import type { Ordem, Pagamento } from "./oficina-store";
import { somarReais } from "./dinheiro";

const calendario = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const diaLocal = (data: string | Date = new Date()) => calendario.format(new Date(data));
export const formas = ["Pix", "Dinheiro", "Cartão"] as const;
export function extrato(ordens: Ordem[]) {
  return ordens.flatMap((ordem) => {
    const arq = ordem.estornos ?? [];
    const entradas = [...ordem.pagamentos, ...arq].map((p) => ({ ...p, ordem, estorno: false }));
    const saidas = arq.map((p) => ({
      ...p,
      ordem,
      data: p.quando,
      valor: -p.valor,
      estorno: true,
    }));
    return [...entradas, ...saidas];
  });
}
export function resumo(lancamentos: Pagamento[]) {
  const somar = (forma: Pagamento["forma"]) =>
    somarReais(lancamentos.filter((p) => p.forma === forma).map((p) => p.valor));
  return {
    Pix: somar("Pix"),
    Dinheiro: somar("Dinheiro"),
    Cartão: somar("Cartão"),
    movimentos: lancamentos.length,
  };
}

// Primeiro instante do dia civil em São Paulo, independente do fuso do navegador.
// Busca também o primeiro horário disponível em dias sem meia-noite local.
function inicioCivil(dia: string) {
  const utc = Date.parse(dia + "T00:00:00Z");
  let esquerda = utc - 12 * 3600000,
    direita = utc + 12 * 3600000;
  while (esquerda < direita) {
    const meio = Math.floor((esquerda + direita) / 2);
    if (diaLocal(new Date(meio)) < dia) esquerda = meio + 1;
    else direita = meio;
  }
  return new Date(esquerda);
}
export function intervaloMes(mes: string) {
  if (!/^\d{4}-(0[1-9]|1[012])$/.test(mes)) throw Error("Mês inválido.");
  const primeiro = mes + "-01";
  const seguinte = new Date(primeiro + "T00:00:00Z");
  seguinte.setUTCMonth(seguinte.getUTCMonth() + 1);
  const proximo = seguinte.toISOString().slice(0, 10);
  return { inicio: inicioCivil(primeiro), fim: inicioCivil(proximo), primeiro, proximo };
}
