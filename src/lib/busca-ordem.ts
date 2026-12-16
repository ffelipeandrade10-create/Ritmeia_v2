import type { Ordem } from "./oficina-store";

export const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();

export function numeroBusca(termo: string) {
  return /^(?:os[. #_-]*)?0*(\d+)$/i.exec(termo.trim())?.[1];
}
export function filtroDeBuscaOrdem(busca: string) {
  const termo = normalizar(busca);
  const numero = numeroBusca(termo),
    palavras = termo.split(/\s+/);
  const digitos = /^[+()\d\s.-]+$/.test(termo) ? termo.replace(/\D/g, "") : "";
  return (ordem: Ordem) => {
    if (!termo) return true;
    if (digitos && ordem.telefone?.replace(/\D/g, "").includes(digitos)) return true;
    if (numero && numeroBusca(ordem.numero) === numero) return true;
    const texto = normalizar(
      [
        ordem.cliente,
        ordem.numero,
        ordem.tipoMaquina,
        ordem.marca,
        ordem.modelo,
        ordem.serie,
        ordem.problema,
      ].join(" "),
    );
    return palavras.every((p) => texto.includes(p));
  };
}
