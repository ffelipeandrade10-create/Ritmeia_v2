import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { MessageSquare, WifiOff } from "lucide-react";

function tela() {
  const rota = window.location.pathname.split("/")[1] || "inicio";
  return [
    "inicio",
    "ordem",
    "ordens",
    "nova",
    "agenda",
    "cliente",
    "clientes",
    "estoque",
    "equipe",
    "financeiro",
  ].includes(rota)
    ? rota
    : "outra";
}
export function Conexao() {
  const [offline, mudar] = useState(false);
  useEffect(() => {
    const rede = () => mudar(!navigator.onLine);
    rede();
    let ultima = 0;
    function registrar(detalhe: string) {
      if (!navigator.onLine || Date.now() - ultima < 60000) return;
      ultima = Date.now();
      void Promise.resolve(
        supabase.from("piloto_eventos").insert({ tela: tela(), categoria: "falha", detalhe }),
      ).catch(() => {});
    }
    const falha = () => registrar("Erro de execução");
    const rejeicao = () => registrar("Operação interrompida");
    window.addEventListener("error", falha);
    window.addEventListener("unhandledrejection", rejeicao);
    window.addEventListener("online", rede);
    window.addEventListener("offline", rede);
    return () => {
      window.removeEventListener("error", falha);
      window.removeEventListener("unhandledrejection", rejeicao);
      window.removeEventListener("online", rede);
      window.removeEventListener("offline", rede);
    };
  }, []);
  return offline ? (
    <div
      role="alert"
      className="fixed z-50 bottom-20 inset-x-2 md:bottom-3 md:left-auto md:max-w-sm bg-card text-foreground shadow-lg border-2 border-warning rounded-xl pointer-events-none print:hidden text-sm flex gap-2 items-center p-3"
    >
      <WifiOff size={20} />
      Sem internet. Mantenha a tela aberta e confira o salvamento ao reconectar.
    </div>
  ) : null;
}
export function Relatar() {
  const modal = useRef<HTMLDialogElement>(null);
  const [msg, avisar] = useState(""),
    [ocupado, enviar] = useState(false);
  return (
    <>
      <button
        className="flex gap-2 items-center font-semibold text-sm text-accent"
        onClick={() => {
          avisar("");
          modal.current?.showModal();
        }}
      >
        <MessageSquare size={17} />
        Relatar problema ou sugerir melhoria
      </button>
      <dialog
        ref={modal}
        className="m-auto w-[min(92vw,26rem)] bg-card text-foreground rounded-xl p-5 backdrop:bg-black/40"
      >
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              dados = new FormData(form);
            const detalhe = String(dados.get("texto")).trim();
            if (!detalhe || ocupado) return;
            enviar(true);
            try {
              const { error } = await supabase
                .from("piloto_eventos")
                .insert({ categoria: String(dados.get("tipo")), tela: tela(), detalhe });
              if (error) throw error;
              form.reset();
              avisar("Relato registrado para a revisão do piloto.");
            } catch {
              avisar("Não foi possível salvar. Tente novamente.");
            } finally {
              enviar(false);
            }
          }}
        >
          <h2 className="font-bold text-xl">Como foi usar o Ritmeia?</h2>
          <select name="tipo" aria-label="Tipo de relato" className="border rounded-lg px-2">
            <option value="erro">Encontrei um problema</option>
            <option value="sugestao">Tenho uma sugestão</option>
          </select>
          <label>
            O que aconteceu?
            <textarea
              className="mt-1 w-full border border-input p-2 rounded-lg"
              name="texto"
              required
              maxLength={600}
              rows={4}
            />
          </label>
          <p className="text-sm text-muted-foreground">
            Não inclua nomes, telefones, senhas ou dados de clientes.
          </p>
          {msg && <p role="status">{msg}</p>}
          <button
            disabled={ocupado}
            className="bg-primary text-primary-foreground font-bold rounded-lg"
          >
            Registrar relato
          </button>
          <button type="button" onClick={() => modal.current?.close()}>
            Fechar
          </button>
        </form>
      </dialog>
    </>
  );
}
