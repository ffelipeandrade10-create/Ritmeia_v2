import { pessoaDaSessao } from "@/lib/empresa";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { usuarioDaOficina } from "@/lib/oficina-store";

export const Route = createFileRoute("/equipe")({
  component: () => (
    <AppShell title="Equipe">
      <Equipe />
    </AppShell>
  ),
});
type DB = Database["public"];
type Membro = DB["Tables"]["equipe_membros"]["Row"];
type Convite = DB["Tables"]["equipe_convites"]["Row"];
type Fila = DB["Functions"]["ritmeia_fila_tecnica"]["Returns"];
const bloco = "space-y-3 rounded-2xl border bg-card p-4 break-words";
const campo = "mt-1 block w-full rounded-xl border bg-background p-3";
const botao =
  "rounded-xl bg-primary text-primary-foreground px-4 py-3 font-semibold disabled:opacity-50";
const acao = "min-h-11 underline font-semibold disabled:opacity-50";
const perfil = (f: string) => (f === "tecnico" ? "Técnico" : "Consulta");
const estados = [
  "Em diagnóstico",
  "Aguardando aprovação",
  "Aguardando peças",
  "Em manutenção",
  "Pronta",
];

function Equipe() {
  const eu = usuarioDaOficina();
  const pessoa = pessoaDaSessao() || eu;
  const [recebido] = useState(() => {
    try {
      return sessionStorage.getItem("ritmeia-convite") || "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    if (recebido) document.getElementById("aceitar")?.scrollIntoView();
  }, [recebido]);
  const [versao, reler] = useState(0);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [convites, setConvites] = useState<Convite[]>([]);
  const [codigo, setCodigo] = useState("");
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState(false);
  const [ocupado, bloquear] = useState(false);
  const [selecao, selecionar] = useState("");
  const [inicio, paginar] = useState(0);
  const [fila, setFila] = useState<Fila | null>(null);
  const recarregar = () => reler((v) => v + 1);
  const oficina = membros.find((m) => m.membro === pessoa && m.dono === selecao);
  useEffect(() => {
    window.addEventListener("focus", recarregar);
    return () => window.removeEventListener("focus", recarregar);
  }, []);
  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setErro(false);
      setFila(null);
      try {
        const [ms, cs] = await Promise.all([
          supabase.from("equipe_membros").select("*").order("nome"),
          supabase.from("equipe_convites").select("id,dono,nome,funcao,expira").order("expira"),
        ]);
        if (!ativo) return;
        if (ms.error || cs.error) throw Error();
        setMembros(ms.data);
        setConvites(cs.data.filter((c) => Date.parse(c.expira) > Date.now()));
        if (!ms.data.some((m) => m.dono === selecao && m.membro === pessoa)) return;
        const res = await supabase.rpc("ritmeia_fila_tecnica", {
          p_dono: selecao,
          p_inicio: inicio,
        });
        if (res.error) throw Error();
        if (ativo) setFila(res.data);
      } catch {
        if (ativo) {
          setMembros([]);
          setConvites([]);
          setErro(true);
        }
      }
    }
    void carregar();
    return () => {
      ativo = false;
    };
  }, [versao, selecao, pessoa, inicio]);
  async function executar(fn: () => Promise<string>, falha: string) {
    if (ocupado) return;
    bloquear(true);
    setAviso("");
    setCodigo("");
    try {
      setAviso(await fn());
    } catch {
      setAviso(falha);
    } finally {
      bloquear(false);
      recarregar();
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Minha oficina</h2>
        <button className={acao} onClick={recarregar}>
          Atualizar
        </button>
      </div>
      <a
        href="#aceitar"
        className="inline-flex min-h-11 items-center font-bold text-accent underline"
      >
        Recebi um convite
      </a>
      <p role="status">{aviso}</p>
      {erro && <p role="alert">Falha ao consultar a equipe. Tente atualizar.</p>}
      <section className={bloco}>
        <h3 className="font-bold">Convidar para a equipe</h3>
        <ol className="list-decimal pl-5 space-y-1">
          <li>Entre na conta que guarda as ordens da oficina.</li>
          <li>Escolha o acesso e envie o link em conversa privada.</li>
          <li>
            A outra pessoa abre o link com a própria conta cadastrada e aceita o convite. A fila
            compartilhada aparece em Equipe.
          </li>
        </ol>
        <p className="text-sm">
          A consulta mostra número, tipo de máquina, prazo e andamento das ordens abertas. O técnico
          também vê o relato técnico e pode mudar o andamento. Só você registra a entrega e acessa
          clientes e valores da sua oficina.
        </p>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const dados = new FormData(form);
            void executar(async () => {
              const r = await supabase.rpc("ritmeia_convidar", {
                p_nome: String(dados.get("nome")).trim(),
                p_funcao: String(dados.get("funcao")),
              });
              if (r.error) throw Error();
              setCodigo(r.data);
              form.reset();
              return "Convite gerado.";
            }, "Não foi possível gerar o convite. Confira o nome e a conexão.");
          }}
        >
          <label className="block">
            Nome na equipe
            <input className={campo} required maxLength={60} name="nome" />
          </label>
          <label className="block">
            Permissão
            <select className={campo} name="funcao">
              <option value="consulta">Consulta • só visualizar</option>
              <option value="tecnico">Técnico • alterar etapas</option>
            </select>
          </label>
          <button disabled={ocupado} className={botao}>
            Gerar convite
          </button>
        </form>
        {codigo && (
          <div className="rounded-xl bg-secondary p-3">
            <p>
              Compartilhe em privado. O código aparece uma vez e vale por 30 minutos ou até o
              primeiro uso.
            </p>
            <button
              type="button"
              className={botao + " mr-2"}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    window.location.origin + "/login#convite=" + codigo,
                  );
                  setAviso("Link copiado. Compartilhe apenas com a pessoa convidada.");
                } catch {
                  setAviso("Copie o código abaixo manualmente.");
                }
              }}
            >
              Copiar link de convite
            </button>
            <code className="block select-all break-all py-2">{codigo}</code>
            <button
              type="button"
              className={botao + " mr-3"}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(codigo);
                  setAviso("Código copiado. Envie apenas para a pessoa convidada.");
                } catch {
                  setAviso("Selecione o código e copie manualmente.");
                }
              }}
            >
              Copiar código
            </button>
            <button className={acao} onClick={() => setCodigo("")}>
              Ocultar código
            </button>
          </div>
        )}
        {convites.map((c) => (
          <div key={c.id} className="border-t pt-2">
            {c.nome} · {perfil(c.funcao)} · até {new Date(c.expira).toLocaleString("pt-BR")}{" "}
            <button
              className={acao}
              disabled={ocupado}
              onClick={() =>
                void executar(async () => {
                  const r = await supabase
                    .from("equipe_convites")
                    .delete({ count: "exact" })
                    .eq("id", c.id);
                  if (r.error || r.count !== 1) throw Error();
                  return "Convite cancelado.";
                }, "Verifique se o convite já foi aceito.")
              }
            >
              Cancelar convite
            </button>
          </div>
        ))}
      </section>
      {membros.map((m) => (
        <section key={m.dono + m.membro} className={bloco}>
          <h3 className="font-semibold">
            {m.dono === eu ? "Minha equipe" : "Oficina " + m.dono.slice(0, 8)} · {m.nome} ·{" "}
            {perfil(m.funcao)}
          </h3>
          {m.membro === pessoa && (
            <button
              className={botao}
              onClick={() => {
                setFila(null);
                paginar(0);
                selecionar(m.dono);
                recarregar();
              }}
            >
              Ver fila
            </button>
          )}
          <button
            className={acao + " block"}
            disabled={ocupado}
            onClick={() => {
              if (
                !window.confirm(
                  "Encerrar este vínculo de equipe? Será preciso outro convite para voltar.",
                )
              )
                return;
              void executar(async () => {
                const r = await supabase
                  .from("equipe_membros")
                  .delete()
                  .eq("dono", m.dono)
                  .eq("membro", m.membro);
                if (r.error) throw Error();
                return "Vínculo encerrado.";
              }, "Não foi possível encerrar o vínculo.");
            }}
          >
            {m.dono === eu ? "Remover acesso" : "Sair da equipe"}
          </button>
        </section>
      ))}
      {oficina && (
        <section className={bloco}>
          <h3 className="font-bold">Fila da oficina {selecao.slice(0, 8)}</h3>
          {!fila
            ? "Consultando…"
            : !fila.length
              ? "Nenhuma ordem nesta página."
              : fila.map((o) => (
                  <div className="border-t py-3" key={o.id}>
                    <strong>
                      {o.numero} · {o.tipo_maquina}
                    </strong>
                    <p>
                      {o.status} ·{" "}
                      {o.prazo ? new Date(o.prazo).toLocaleDateString("pt-BR") : "Sem prazo"}
                    </p>
                    {o.problema && <p className="my-2">Problema relatado · {o.problema}</p>}
                    {oficina.funcao === "tecnico" && (
                      <form
                        key={o.revisao}
                        className="space-y-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const status = String(new FormData(e.currentTarget).get("status"));
                          void executar(async () => {
                            const r = await supabase.rpc("ritmeia_status_tecnico", {
                              p_ordem: o.id,
                              p_dono: selecao,
                              p_status: status,
                              p_revisao: o.revisao,
                            });
                            if (r.error) throw Error();
                            return o.numero + " atualizada.";
                          }, "Não foi possível confirmar a alteração. Confira a fila atualizada.");
                        }}
                      >
                        <select
                          aria-label={"Novo andamento de " + o.numero}
                          className={campo}
                          required
                          name="status"
                          defaultValue=""
                        >
                          <option disabled value="">
                            Novo andamento
                          </option>
                          {estados
                            .filter((s) => s !== o.status)
                            .map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                        </select>
                        <button className={botao} disabled={ocupado}>
                          Salvar andamento
                        </button>
                      </form>
                    )}
                  </div>
                ))}
          <div className="flex justify-between">
            {inicio > 0 && (
              <button className={acao} onClick={() => paginar(inicio - 50)}>
                Anterior
              </button>
            )}
            {fila?.length === 50 && (
              <button className={acao} onClick={() => paginar(inicio + 50)}>
                Próxima
              </button>
            )}
          </div>
        </section>
      )}
      <form
        id="aceitar"
        className={bloco}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const valor = String(new FormData(form).get("codigo")).trim();
          void executar(async () => {
            const r = await supabase.rpc("ritmeia_aceitar_convite", { p_codigo: valor });
            if (r.error) throw Error();
            form.reset();
            try {
              sessionStorage.removeItem("ritmeia-convite");
            } catch {
              /* optional */
            }
            return "Você entrou na equipe.";
          }, "Confira a conexão e o convite. O código deve ser válido e de uma oficina da qual você ainda não participa.");
        }}
      >
        <label className="block">
          Código recebido
          <input
            className={campo}
            required
            name="codigo"
            defaultValue={recebido}
            autoComplete="off"
            maxLength={48}
          />
        </label>
        <button disabled={ocupado} className={botao}>
          Aceitar convite
        </button>
      </form>
    </div>
  );
}
