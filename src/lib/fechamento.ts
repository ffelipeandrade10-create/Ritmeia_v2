import type { Ordem } from "./oficina-store";
import { somarReais } from "./dinheiro";
import { diaLocal } from "./caixa";

export function separar(o: Pick<Ordem, "itens">) {
  const soma = (tipo: string) =>
    somarReais(o.itens.filter((i) => i.tipo === tipo).map((i) => i.valor));
  return { servicos: soma("Mão de obra"), pecas: soma("Peça") };
}
export function concluidas(ordens: Ordem[], mes: string) {
  return ordens.filter(
    (o) =>
      ["Pronta", "Entregue"].includes(o.status) &&
      o.concluidaEm &&
      diaLocal(o.concluidaEm).slice(0, 7) === mes,
  );
}
export function baixar(nome: string, conteudo: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(conteudo);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
