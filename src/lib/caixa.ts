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
