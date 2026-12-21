// A escolha é por aba e por usuário. O banco sempre valida o vínculo.
export type Empresa = { id: string; nome: string; gestor?: boolean };
export type Conta = {
  oficinas: Empresa[];
  exclusao: boolean;
  semAcesso?: boolean;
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
let temporaria = "";
export function escolherNestaAba(id: string) {
  temporaria = id;
}
export function escolhaTemporaria() {
  return !!temporaria;
}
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
  temporaria = "";
  titular = "";
  ativa = "";
  nomeAtivo = "";
}
export function iniciarEmpresa(id: string, conta: Conta) {
  if (conta.exclusao) throw Error("Conta desativada. A solicitação de exclusão está em análise.");
  if (conta.semAcesso)
    throw Error(
      "Acesso indisponível. Confira a confirmação do e-mail ou fale com a administração do Ritmeia.",
    );
  if (!conta.oficinas?.some((o) => o.id === id))
    throw Error("Confirme o e-mail e entre novamente para acessar sua oficina.");
  if (titular && titular !== id) sairDaEmpresa();
  let convite = false;
  let anterior: string | null = null;
  try {
    convite = !!sessionStorage.getItem("ritmeia-convite");
    anterior = sessionStorage.getItem("ritmeia-empresa:" + id);
  } catch {
    /* primeira oficina */
  }
  titular = id;
  if (temporaria) anterior = temporaria;
  const escolhida = conta.oficinas.find((o) => o.id === anterior);
  if (!escolhida && conta.oficinas.some((o) => o.gestor) && !convite) {
    nomeAtivo = "";
    ativa = "";
    gestao = false;
    return "";
  }
  ativa = escolhida?.id ?? id;
  gestao = !!escolhida?.gestor;
  nomeAtivo = conta.oficinas.find((o) => o.id === ativa)?.nome ?? "";
  return ativa;
}
export function trocarEmpresa(id: string, semEspaco?: () => void) {
  if (!titular || !id) throw Error("Entre novamente.");
  try {
    sessionStorage.setItem("ritmeia-empresa:" + titular, id);
    if (sessionStorage.getItem("ritmeia-empresa:" + titular) !== id) throw Error();
  } catch {
    if (semEspaco) semEspaco();
    else
      window.alert(
        "O navegador não conseguiu guardar a escolha. Libere o armazenamento deste site ou abra o Ritmeia em outra aba e selecione a oficina.",
      );
    return;
  }
  window.location.replace("/");
}
