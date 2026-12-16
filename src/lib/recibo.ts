import type { Ordem } from "./oficina-store";
import { somarReais } from "./dinheiro";

export function quitada(o: Pick<Ordem, "status" | "itens" | "pagamentos">) {
  if (o.status !== "Pronta" && o.status !== "Entregue") return false;
  const total = somarReais(o.itens.map((i) => i.valor));
  return (
    total > 0 &&
    o.pagamentos.length > 0 &&
    o.pagamentos.every((p) => p.valor > 0 && Number.isFinite(Date.parse(p.data))) &&
    somarReais(o.pagamentos.map((p) => p.valor)) === total
  );
}

export function formatarCnpj(texto: string) {
  const base = texto.toUpperCase().replace(/[./\s-]/g, "");
  if (!/^[0-9A-Z]{12}\d{2}$/.test(base) || /^(.)\1+$/.test(base)) return null;
  for (const n of [12, 13]) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += (base.charCodeAt(i) - 48) * (2 + ((n - 1 - i) % 8));
    const resto = soma % 11;
    if (Number(base[n]) !== (resto < 2 ? 0 : 11 - resto)) return null;
  }
  return base.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");
}

export function garantiaAtual(o: Ordem) {
  return [...o.historico].reverse().find((e) => e.garantia !== undefined)?.garantia;
}
export function textoGarantia(o: Ordem) {
  const g = garantiaAtual(o);
  return g
    ? "Garantia informada até " + g.ate.split("-").reverse().join("/") + " · " + g.cobertura
    : "";
}
