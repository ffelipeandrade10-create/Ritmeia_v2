import type { Ordem } from "./oficina-store";

export const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();

export function filtroDeBuscaOrdem(busca: string) {
  const termo = normalizar(busca);
  const digitos = /^[+()\d\s.-]+$/.test(termo) ? termo.replace(/\D/g, "") : "";
  return (ordem: Ordem) => {
    if (!termo) return true;
    if (digitos && ordem.telefone?.replace(/\D/g, "").includes(digitos)) return true;
    return normalizar(
      [
        ordem.cliente,
        ordem.numero,
        ordem.tipoMaquina,
        ordem.marca,
        ordem.modelo,
        ordem.serie,
        ordem.problema,
      ].join(" "),
    ).includes(termo);
  };
}
