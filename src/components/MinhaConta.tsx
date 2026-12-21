import { Administracao } from "./Administracao";
import { diaLocal } from "@/lib/caixa";
import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { type Conta, trocarEmpresa } from "@/lib/empresa";
import { usuarioDaOficina } from "@/lib/oficina-store";
import { Building2, ChevronDown, Settings, X } from "lucide-react";
export function MinhaConta({ conta }: { conta: Conta }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sessao, renovar] = useState(0);
  const [nome, editar] = useState(""),
    [erro, avisar] = useState(""),
    [ocupado, bloquear] = useState(false);
  const atual = usuarioDaOficina();
  const empresa = conta.oficinas.find((o) => o.id === atual);
  const varias = conta.oficinas.length > 1;
  const campo = "min-h-12 w-full rounded-xl p-3 border bg-background";
  async function executar(acao: () => Promise<void>) {
    if (ocupado) return;
    bloquear(true);
    avisar("");
    try {
      await acao();
    } catch {
      avisar(
        "Não foi possível confirmar. Confira a conexão e reabra a tela antes de tentar novamente.",
      );
      bloquear(false);
    }
  }
  function mudar(id: string) {
    if (confirm("Trocar de oficina? Salve o que está preenchendo antes de continuar."))
      void executar(async () => trocarEmpresa(id));
  }
  return (
    <div className="min-w-0 print:hidden">
      <button
        className="flex gap-2 items-center max-w-full min-h-11 font-semibold text-sm text-foreground"
        aria-haspopup="dialog"
        aria-label={varias ? "Trocar de oficina · " + empresa?.nome : "Configurações da conta"}
        onClick={() => dialog.current?.showModal()}
      >
        {varias ? (
          <Building2 size={18} className="shrink-0" />
        ) : (
          <Settings size={18} className="shrink-0" />
        )}
        <span className="truncate">
          {empresa?.nome ?? "Minha oficina"}
          {empresa?.gestor && " · Gestor"}
        </span>
        {varias && <ChevronDown size={16} />}
      </button>
      <dialog
        ref={dialog}
        onClose={() => renovar((n) => n + 1)}
        aria-label="Minha conta"
        className="m-auto rounded-2xl bg-card text-foreground w-[min(92vw,30rem)] max-h-[88dvh] p-5 backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-xl">{varias ? "Trocar de oficina" : "Minha conta"}</h2>
          <button
            aria-label="Fechar janela"
            disabled={ocupado}
            onClick={() => dialog.current?.close()}
            className="size-11 grid place-items-center"
          >
            <X />
          </button>
        </div>
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            Versão do Ritmeia · {import.meta.env["VITE_RITMEIA_VERSAO"]}
          </p>
          {!varias && <p className="text-sm text-muted-foreground">{empresa?.nome}</p>}
          {varias &&
            conta.oficinas.map((o) => (
              <button
                key={o.id}
                className={campo + " text-left break-words disabled:bg-secondary"}
                disabled={ocupado || o.id === atual}
                onClick={() => mudar(o.id)}
              >
                {o.nome}
                {o.gestor && " · Gestor"} {o.id === atual ? " · Atual" : " →"}
              </button>
            ))}
          <Link to="/equipe" onClick={() => dialog.current?.close()} className="font-semibold py-2">
            Equipe e convites →
          </Link>
          <Link
            to="/financeiro"
            hash="copia"
            onClick={() => dialog.current?.close()}
            className="font-semibold py-2"
          >
            Baixar cópia desta oficina →
          </Link>
          {conta.admin && (
            <section className="rounded-xl p-4 bg-secondary">
              <h3 className="font-bold">Administração do Ritmeia</h3>
              <p>
                {conta.admin.contas} titulares · {conta.admin.oficinas} oficinas
              </p>
              <p>Exclusões solicitadas · {conta.admin.exclusoes}</p>
              <p>Última cópia · {conta.admin.ultimaCopia ?? "Pendente"}</p>
              {(!conta.admin.ultimaCopia ||
                conta.admin.ultimaCopia < diaLocal(new Date(Date.now() - 3 * 3600000))) && (
                <p role="alert" className="font-bold">
                  Cópia diária atrasada. Salve uma cópia protegida fora do sistema e confira o
                  arquivo.
                </p>
              )}
              <Administracao key={sessao} />
            </section>
          )}
          <details className="border-t">
            <summary className="font-semibold py-3 cursor-pointer">Opções avançadas</summary>{" "}
            <details>
              <summary className="py-3 font-bold cursor-pointer">Criar outra oficina</summary>
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!nome.trim() || ocupado) return;
                  if (
                    conta.oficinas.some(
                      (o) => o.nome.toLocaleLowerCase() === nome.trim().toLocaleLowerCase(),
                    )
                  )
                    return avisar("Essa oficina já aparece na lista.");
                  if (
                    !confirm(
                      "Abrir a nova oficina com os dados zerados? Salve antes as alterações desta tela.",
                    )
                  )
                    return;
                  void executar(async () => {
                    const r = await supabase.rpc("ritmeia_nova_oficina", { p_nome: nome.trim() });
                    if (r.error || !r.data) throw Error();
                    trocarEmpresa(r.data);
                  });
                }}
              >
                <label>
                  Nome da nova oficina
                  <input
                    value={nome}
                    onChange={(e) => editar(e.target.value)}
                    className={campo}
                    maxLength={100}
                    required
                  />
                </label>
                <button
                  className="rounded-xl p-3 font-bold bg-accent text-accent-foreground"
                  disabled={ocupado}
                >
                  Criar e abrir
                </button>
              </form>
            </details>
            {!conta.admin && (
              <details>
                <summary className="text-destructive cursor-pointer py-3">
                  Solicitar exclusão da conta
                </summary>
                <p className="text-sm">
                  O acesso a todas as suas oficinas será suspenso e os vínculos de equipe serão
                  removidos agora. A exclusão definitiva passa por revisão. Antes, baixe e confira
                  uma cópia de cada oficina.
                </p>
                <form
                  className="grid gap-2 mt-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const frase = String(new FormData(e.currentTarget).get("frase"));
                    if (frase !== "EXCLUIR MINHA CONTA")
                      return avisar("Confira a frase de confirmação.");
                    if (!confirm("Desativar a conta e remover os vínculos de todas as oficinas?"))
                      return;
                    void executar(async () => {
                      const r = await supabase.rpc("ritmeia_encerrar", { p_confirmacao: frase });
                      if (r.error) throw Error();
                      await supabase.auth.signOut({ scope: "local" });
                      window.location.replace("/login");
                    });
                  }}
                >
                  <label>
                    Digite EXCLUIR MINHA CONTA
                    <input name="frase" className={campo} required autoComplete="off" />
                  </label>
                  <button className="font-bold text-destructive min-h-12" disabled={ocupado}>
                    Desativar e solicitar exclusão
                  </button>
                </form>
              </details>
            )}
          </details>
          {erro && <p role="alert">{erro}</p>}
          <button className={campo} onClick={() => void supabase.auth.signOut({ scope: "local" })}>
            Sair da conta
          </button>
        </div>
      </dialog>
    </div>
  );
}
