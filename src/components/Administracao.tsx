import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Verificacao } from "@/components/Verificacao";

type Usuario = {
  id: string;
  nome: string | null;
  email: string;
  admin: boolean;
  criada: string;
  ultimo: string | null;
  confirmada: boolean;
  exclusao: boolean;
  suspensa: boolean;
  teste: boolean;
  revisao: boolean;
  oficinas: string[];
};
const acoes = {
  suspender: "Suspender acesso",
  reativar: "Reativar acesso",
  teste: "Marcar como teste",
  normal: "Remover marca de teste",
  abrir: "Abrir cadastros",
  fechar: "Fechar cadastros",
  revisar: "Encaminhar para revisão de exclusão",
  cancelar: "Cancelar revisão",
};
type Acao = keyof typeof acoes;
export type Painel = {
  usuarios: Usuario[];
  aberto: boolean;
  versao: number;
  falhas: number;
  historico: { seq: number; acao: Acao; email: string | null; instante: string }[];
};
const data = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "Sem registro";
const campo =
  "min-h-11 rounded-xl border bg-background px-3 py-2 font-semibold disabled:opacity-60";
function Reenviar({ email }: { email: string }) {
  const [chave, definir] = useState(""),
    [token, validar] = useState(""),
    [mensagem, avisar] = useState(""),
    [busy, aguarde] = useState(false);
  async function pedir() {
    if (busy) return;
    aguarde(true);
    try {
      if (!chave) {
        const { data, error } = await supabase.rpc("ritmeia_cadastro");
        if (error || !data?.captcha) throw Error();
        definir(data.captcha);
        avisar("");
        return;
      }
      if (!token || !confirm("Enviar um novo link de ativação para " + email + "?")) return;
      const { error } = await supabase.auth.resend({
        email,
        type: "signup",
        options: { captchaToken: token, emailRedirectTo: location.origin + "/login" },
      });
      if (error) throw error;
      avisar("Reenvio solicitado. A entrega depende do provedor.");
    } catch {
      avisar("Reenvio indisponível. Aguarde antes de tentar novamente.");
    } finally {
      aguarde(false);
      if (chave) {
        validar("");
        definir("");
      }
    }
  }
  return (
    <>
      {chave && <Verificacao chave={chave} confirmar={validar} />}
      <button className={campo} disabled={busy || (!!chave && !token)} onClick={() => void pedir()}>
        {chave ? "Enviar link" : "Reenviar confirmação"}
      </button>
      {mensagem && <p role="status">{mensagem}</p>}
    </>
  );
}
export function Administracao() {
  const [painel, definir] = useState<Painel | null>(null),
    [busy, aguarde] = useState(false),
    [msg, avisar] = useState(""),
    [busca, filtrar] = useState("");
  async function executar(acao: Acao | "listar", u?: Usuario) {
    if (busy) return;
    if (
      acao !== "listar" &&
      !confirm(
        acoes[acao] +
          (u ? " · " + u.email : " para todo o Ritmeia") +
          "?" +
          (acao === "suspender"
            ? " A pessoa perde acesso aos dados no Ritmeia. Outros membros mantêm seus próprios acessos."
            : acao === "revisar"
              ? " Os dados serão preservados até a revisão manual."
              : acao === "fechar"
                ? " As contas existentes continuam funcionando."
                : ""),
      )
    )
      return;
    aguarde(true);
    avisar("");
    try {
      const { data, error } = await supabase.rpc("ritmeia_painel", {
        p_id: u?.id ?? null,
        p_acao: acao,
        p_versao: painel?.versao ?? null,
      });
      if (error || !data) throw Error();
      definir(data);
      if (acao !== "listar") avisar("Alteração registrada.");
    } catch {
      definir(null);
      avisar("Não foi possível confirmar. Reabra a lista e confira o estado antes de repetir.");
    } finally {
      aguarde(false);
    }
  }
  const usuarios = painel?.usuarios ?? [];
  const visiveis = usuarios.filter((u) =>
    [u.nome, u.email, ...u.oficinas].join(" ").toLowerCase().includes(busca.trim().toLowerCase()),
  );
  const botao = (acao: Acao, u?: Usuario) => (
    <button className={campo} disabled={busy} onClick={() => void executar(acao, u)}>
      {acoes[acao]}
    </button>
  );
  return (
    <div className="mt-3 grid min-w-0 gap-3 text-sm">
      <button className={campo} disabled={busy} onClick={() => void executar("listar")}>
        {busy ? "Aguarde…" : painel ? "Atualizar lista" : "Gerenciar contas"}
      </button>
      {msg && <p role="status">{msg}</p>}
      {painel && (
        <>
          <p>
            {usuarios.length} cadastros · {usuarios.filter((u) => !u.confirmada).length} sem
            confirmação · {usuarios.filter((u) => u.suspensa).length} suspensos
          </p>
          <p>{painel.falhas} registros de erro ou falha nos últimos 7 dias</p>
          <details>
            <summary className="cursor-pointer py-2 font-bold">
              Cadastro público {painel.aberto ? "aberto" : "fechado"}
            </summary>
            {botao(painel.aberto ? "fechar" : "abrir")}
          </details>
          <input
            type="search"
            className="w-full min-w-0 rounded-xl border bg-background p-3 text-base"
            aria-label="Buscar contas"
            placeholder="Nome, e-mail ou oficina"
            value={busca}
            onChange={(e) => filtrar(e.target.value)}
          />
          {!visiveis.length && <p>Nenhuma conta encontrada.</p>}
          {visiveis.map((u) => (
            <details className="min-w-0 rounded-xl bg-card p-3 [overflow-wrap:anywhere]" key={u.id}>
              <summary className="cursor-pointer font-semibold">
                {u.nome || u.email}
                {u.admin ? " · Você" : ""}
                <span className="block font-normal">
                  {u.exclusao
                    ? "Exclusão solicitada"
                    : u.revisao
                      ? "Suspensa · Revisar exclusão"
                      : u.suspensa
                        ? "Suspensa"
                        : u.confirmada
                          ? "Confirmada"
                          : "Aguardando confirmação"}
                  {u.teste ? " · Teste" : ""}
                </span>
              </summary>
              <div className="mt-3 grid min-w-0 gap-2">
                {u.nome && <p>{u.email}</p>}
                <p>{u.oficinas.join(" · ") || "Sem oficina própria"}</p>
                <p>
                  Cadastro · {data(u.criada)}
                  <br />
                  Último login · {data(u.ultimo)}
                </p>
                {!u.admin && !u.exclusao && (
                  <>
                    {botao(u.teste ? "normal" : "teste", u)}
                    {!u.revisao && botao(u.suspensa ? "reativar" : "suspender", u)}
                    {u.suspensa && botao(u.revisao ? "cancelar" : "revisar", u)}
                    {!u.confirmada && !u.suspensa && <Reenviar email={u.email} />}
                  </>
                )}
              </div>
            </details>
          ))}
          <details>
            <summary className="cursor-pointer py-3 font-semibold">
              Últimas ações administrativas
            </summary>
            {painel.historico.map((h) => (
              <p key={h.seq} className="border-t py-2 break-all">
                {data(h.instante)} · {acoes[h.acao]} {h.email}
              </p>
            ))}
          </details>
          <button
            disabled={busy}
            className={campo}
            onClick={() => {
              definir(null);
              avisar("");
              filtrar("");
            }}
          >
            Ocultar lista
          </button>
        </>
      )}
    </div>
  );
}
