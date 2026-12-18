// A escolha é por aba e por usuário. O banco sempre valida o vínculo.
export type Empresa = { id: string; nome: string; gestor?: boolean };
export type Conta = {
  oficinas: Empresa[];
  exclusao: boolean;
  admin?: null | {
    oficinas: number;
    contas: number;
    exclusoes: number;
    ultimaCopia: string | null;
  };
};
export const multi =
  import.meta.env["VITE_SUPABASE_URL"] === "https://nensbgjklbbaqdomtlan.supabase.co" ||
  import.meta.env["VITE_TESTE_EMPRESAS"] === "1";
let gestao = false;
export function comoGestor() {
  return gestao;
}
let nomeAtivo = "";
export function nomeDaEmpresa() {
  return nomeAtivo;
}
let titular = "",
  ativa = "";
export function oficinaDaRequisicao() {
  return ativa;
}
export function pessoaDaSessao() {
  return titular;
}
export function sairDaEmpresa() {
  gestao = false;
  titular = "";
  ativa = "";
  nomeAtivo = "";
}
export function iniciarEmpresa(id: string, conta: Conta) {
  if (conta.exclusao) throw Error("Conta desativada. A solicitação de exclusão está em análise.");
  if (!conta.oficinas?.some((o) => o.id === id))
    throw Error("Confirme o e-mail e entre novamente para acessar sua oficina.");
  let anterior: string | null = null;
  try {
    anterior = sessionStorage.getItem("ritmeia-empresa:" + id);
  } catch {
    /* primeira oficina */
  }
  titular = id;
  const escolhida = conta.oficinas.find((o) => o.id === anterior);
  if (
    !escolhida &&
    conta.oficinas.some((o) => o.gestor) &&
    !sessionStorage.getItem("ritmeia-convite")
  ) {
    ativa = "";
    gestao = false;
    return "";
  }
  ativa = escolhida?.id ?? id;
  gestao = !!escolhida?.gestor;
  nomeAtivo = conta.oficinas.find((o) => o.id === ativa)?.nome ?? "";
  return ativa;
}
export function trocarEmpresa(id: string) {
  if (!titular || !id) throw Error("Entre novamente.");
  sessionStorage.setItem("ritmeia-empresa:" + titular, id);
  window.location.replace("/");
}
