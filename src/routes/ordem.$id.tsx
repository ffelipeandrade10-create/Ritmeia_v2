import { multi } from "@/lib/empresa";
import { EmissaoManual } from "@/components/EmissaoManual";
import { NfsePreparation } from "@/components/NfsePreparation";
import { Recibo } from "@/components/Recibo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { HistoricoMaquina } from "@/components/HistoricoMaquina";
import { ComprovanteEntrada } from "@/components/ComprovanteEntrada";
import { CobrancaAssistida } from "@/components/CobrancaAssistida";
import { Fechamento } from "@/components/Fechamento";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/StatusBadge";
import {
  usarPeca,
  estornarPagamento,
  orcamentoVigente,
  adicionarItem,
  alterarStatus,
  aprovarOrcamento,
  dataCurta,
  dataHora,
  editarOrdem,
  excluirOrdem,
  moeda,
  pago,
  registrarPagamento,
  removerItem,
  saldo,
  total,
  useOrdem,
  type Status,
} from "@/lib/oficina-store";
import { useCliente } from "@/lib/clientes-store";
import { lerReais } from "@/lib/dinheiro";
import { linkWhatsApp } from "@/lib/whatsapp";

export const Route = createFileRoute("/ordem/$id")({
  head: () => ({
    meta: [
      { title: "Ordem de serviço — Ritmeia" },
      {
        name: "description",
        content:
          "Detalhes da ordem: status, histórico automático, peças, mão de obra e pagamentos.",
      },
      { property: "og:title", content: "Ordem de serviço — Ritmeia" },
      { property: "og:description", content: "Detalhes e histórico da ordem de serviço." },
    ],
  }),
  component: Detalhe,
});

const campo =
  "w-full rounded-xl border border-input bg-card px-3 py-3 text-base outline-none focus:border-accent";
const bloco = "min-w-0 rounded-lg border bg-card p-4 sm:p-5";

function Detalhe() {
  const { id } = Route.useParams();
  return <Ficha key={id} id={id} />;
}
function Ficha({ id }: { id: string }) {
  const [previa, mostrarPrevia] = useState(false);
  const [sucesso, confirmar] = useState("");
  const [erroEtapa, avisarEtapa] = useState("");
  useEffect(() => {
    if (sucesso) {
      const t = setTimeout(() => confirmar(""), 3500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [sucesso]);
  const navigate = useNavigate();
  const ordem = useOrdem(id);
  const cliente = useCliente(ordem?.clienteId ?? "");
  const [editando, setEditando] = useState(false);
  const [item, setItem] = useState({ descricao: "", tipo: "Peça", valor: "" });
  const [pgto, setPgto] = useState<{ valor: string; forma: string; revisao?: number }>({
    valor: "",
    forma: "Pix",
  });
  const [salvandoPagamento, setSalvandoPagamento] = useState(false);
  const [erroPagamento, setErroPagamento] = useState("");
  const [salvandoOrdem, setSalvandoOrdem] = useState(false);
  const [ultimoItem, lembrarItem] = useState("");
  const [erroOrdem, setErroOrdem] = useState("");

  async function executarAlteracao(acao: () => Promise<void>): Promise<boolean> {
    if (salvandoOrdem || salvandoPagamento) return false;
    setSalvandoOrdem(true);
    setErroOrdem("");
    confirmar("");
    try {
      await acao();
      return true;
    } catch (error) {
      setErroOrdem(error instanceof Error ? error.message : "Não foi possível salvar a alteração.");
      return false;
    } finally {
      setSalvandoOrdem(false);
    }
  }

  if (!ordem) {
    return (
      <AppShell title="Ordem não encontrada">
        <Link to="/ordens" className="font-semibold text-accent">
          Voltar para as ordens
        </Link>
      </AppShell>
    );
  }

  const telefone = cliente?.telefone ?? ordem.telefone;

  function mudarEtapa(nova: Status) {
    if (!ordem) return;
    const falta = saldo(ordem);
    const pergunta =
      nova === "Entregue"
        ? falta > 0
          ? `Atenção: ainda falta receber ${moeda(falta)}. Entregar a máquina mesmo assim?`
          : "Confirma que a máquina foi devolvida ao cliente?"
        : ordem.status === "Entregue"
          ? "Esta máquina consta como entregue. Desfazer a entrega?"
          : "";
    if (pergunta && !window.confirm(pergunta)) return;
    avisarEtapa("");
    confirmar("");
    setSalvandoOrdem(true);
    void alterarStatus(ordem.id, nova, ordem.revisao)
      .then(() => confirmar("Etapa atualizada."))
      .catch((e) => avisarEtapa(e instanceof Error ? e.message : "Não foi possível mudar a etapa."))
      .finally(() => setSalvandoOrdem(false));
  }

  function textoOrcamento() {
    if (!ordem) return "";
    const linhas = ordem.itens.map((i) => `- ${i.descricao}: ${moeda(i.valor)}`).join("\n");
    return `Olá, ${ordem.cliente}! Segue o orçamento da ${ordem.numero} (${ordem.tipoMaquina}):\n${linhas}\nTotal: ${moeda(total(ordem))}\nPodemos fazer o serviço?`;
  }

  return (
    <AppShell title={ordem.numero} subtitle={ordem.tipoMaquina}>
      <div className="mx-auto max-w-3xl xl:max-w-none">
        <div className="xl:grid xl:grid-cols-[minmax(0,4fr)_minmax(0,5fr)] xl:gap-6">
          <div className="min-w-0 space-y-4 mb-4">
            {sucesso && (
              <p
                role="status"
                className="fixed bottom-24 md:bottom-5 z-30 left-1/2 -translate-x-1/2 bg-primary text-white py-3 px-4 rounded-lg text-sm max-w-[85vw] w-max"
                onAnimationEnd={() => confirmar("")}
              >
                {sucesso}
              </p>
            )}
            <section className={bloco}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <StatusBadge status={ordem.status} />
                <span>Entrada em {dataHora(ordem.criadaEm)}</span>
              </div>
              <h2 className="mt-4 text-2xl font-bold tracking-tight">{ordem.cliente}</h2>
              <p className="font-semibold text-lg text-accent">
                {[ordem.tipoMaquina, ordem.marca, ordem.modelo].filter(Boolean).join(" ")}
              </p>
              <p className="mt-2 whitespace-pre-line leading-relaxed">{ordem.problema}</p>
              {ordem.prazo && (
                <p className="text-sm font-semibold mt-2">
                  Previsão de entrega · {dataCurta(ordem.prazo)}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3 border-y my-4 py-3">
                <a className="text-sm" href="#itens">
                  Total da ordem
                  <strong className="block text-lg">{moeda(total(ordem))}</strong>
                </a>
                <a className="text-sm" href="#pagamentos">
                  A receber
                  <strong
                    className={
                      "block text-lg " +
                      (saldo(ordem) > 0 ? "text-accent" : total(ordem) > 0 ? "text-success" : "")
                    }
                  >
                    {moeda(saldo(ordem))}
                  </strong>
                </a>
              </div>
              <div id="andamento" className="mt-3 grid gap-2">
                {ordem.status === "Aguardando aprovação" ? (
                  <a
                    href="#orcamento"
                    className="py-3 rounded-lg text-center font-bold bg-accent text-accent-foreground"
                  >
                    Conferir orçamento e resposta
                  </a>
                ) : (
                  <button
                    className="min-h-12 bg-accent text-accent-foreground font-bold rounded-lg"
                    disabled={salvandoOrdem || salvandoPagamento}
                    onClick={() =>
                      mudarEtapa(
                        ordem.status === "Pronta"
                          ? "Entregue"
                          : ordem.status === "Entregue" || ordem.status === "Em manutenção"
                            ? "Pronta"
                            : ordem.status === "Recebida"
                              ? "Em diagnóstico"
                              : "Em manutenção",
                      )
                    }
                  >
                    {ordem.status === "Pronta"
                      ? "Entregar máquina"
                      : ordem.status === "Entregue"
                        ? "Desfazer entrega"
                        : ordem.status === "Em manutenção"
                          ? "Marcar como pronta"
                          : ordem.status === "Recebida"
                            ? "Iniciar diagnóstico"
                            : "Iniciar manutenção"}
                  </button>
                )}
                {ordem.status !== "Entregue" && (
                  <details>
                    <summary className="py-3 text-sm font-semibold cursor-pointer">
                      Outras etapas
                    </summary>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          "Recebida",
                          "Em diagnóstico",
                          "Aguardando peças",
                          "Em manutenção",
                          "Pronta",
                        ] as const
                      )
                        .filter((v) => v !== ordem.status)
                        .map((v) => (
                          <button
                            key={v}
                            className="rounded-xl border px-3"
                            disabled={salvandoOrdem || salvandoPagamento}
                            onClick={() => mudarEtapa(v)}
                          >
                            {v}
                          </button>
                        ))}
                    </div>
                  </details>
                )}
                {erroEtapa && (
                  <p role="alert" className="text-destructive">
                    {erroEtapa}
                  </p>
                )}
              </div>
            </section>

            <nav
              aria-label="Ir para uma parte da ordem"
              className="grid grid-cols-2 gap-2 text-sm font-bold"
            >
              <a
                className="flex items-center justify-center rounded-lg bg-secondary min-h-12"
                href="#itens"
              >
                Peças e serviços
              </a>
              <a
                className="flex items-center justify-center rounded-lg bg-secondary min-h-12"
                href="#pagamentos"
              >
                Pagamentos
              </a>
              <a
                className="flex items-center justify-center min-h-11 text-accent"
                href="#documentos"
              >
                Documentos
              </a>
              <Link
                to="/ordens"
                className="flex items-center justify-center min-h-11 gap-1 text-accent"
              >
                <ArrowLeft size={15} />
                Todas as ordens
              </Link>
            </nav>
            <section className={bloco}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-bold">Dados da máquina</h2>
                <button
                  onClick={() => setEditando((v) => !v)}
                  className="text-sm font-semibold text-accent"
                >
                  {editando ? "Fechar" : "Editar"}
                </button>
              </div>
              {editando ? (
                <EditarForm
                  ordem={ordem}
                  onSalvar={async (dados, revisao) => {
                    if (await executarAlteracao(() => editarOrdem(ordem.id, dados, revisao)))
                      setEditando(false);
                  }}
                />
              ) : (
                <dl className="space-y-1 text-sm">
                  <Linha k="Telefone" v={ordem.telefone} />
                  <Linha
                    k="Máquina"
                    v={`${ordem.tipoMaquina} ${ordem.marca ?? ""} ${ordem.modelo ?? ""}`}
                  />
                  <Linha k="Nº de série" v={ordem.serie} />

                  <Linha k="Observações" v={ordem.observacoes} />
                  <Linha
                    k="Previsão"
                    v={ordem.prazo ? new Date(ordem.prazo).toLocaleDateString("pt-BR") : undefined}
                  />
                  <Linha
                    k="Concluída em"
                    v={ordem.concluidaEm ? dataHora(ordem.concluidaEm) : undefined}
                  />
                </dl>
              )}
              {ordem.clienteId && ordem.equipamentoId && (
                <Link
                  className="inline-flex items-center min-h-11 mr-3 text-sm font-bold text-accent"
                  to="/nova"
                  search={{ cliente: ordem.clienteId, maquina: ordem.equipamentoId }}
                >
                  Nova entrada desta máquina
                </Link>
              )}
              {ordem.clienteId ? (
                <Link
                  to="/cliente/$id"
                  params={{ id: ordem.clienteId }}
                  className="mb-3 inline-flex min-h-10 items-center rounded-xl bg-secondary px-3 text-xs font-bold text-accent"
                >
                  Abrir cadastro e histórico do cliente
                </Link>
              ) : null}
            </section>

            {erroOrdem ? (
              <div
                role="alert"
                className="fixed inset-x-4 bottom-24 z-30 mx-auto max-w-md rounded-xl border border-destructive bg-card p-3 text-sm text-destructive shadow-lg md:bottom-6"
              >
                <p>{erroOrdem}</p>
                <button
                  type="button"
                  className="min-h-11 font-bold"
                  onClick={() => setErroOrdem("")}
                >
                  Fechar aviso
                </button>
              </div>
            ) : null}
            {salvandoOrdem ? (
              <p role="status" className="text-sm text-muted-foreground">
                Salvando alteração...
              </p>
            ) : null}
          </div>
          <div className="min-w-0 space-y-4">
            <section id="itens" className={bloco}>
              <h2 className="mb-3 mt-1 font-extrabold tracking-tight">Peças e mão de obra</h2>
              <div className="space-y-2">
                {ordem.itens.map((i) => (
                  <div
                    key={i.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2"
                  >
                    <span className="truncate text-sm">
                      {i.descricao} <span className="text-muted-foreground">({i.tipo})</span>
                    </span>
                    <span className="text-sm font-semibold">{moeda(i.valor)}</span>
                    <button
                      disabled={ordem.status === "Entregue" || salvandoOrdem || salvandoPagamento}
                      onClick={() => {
                        if (
                          !window.confirm(
                            `Remover "${i.descricao}" (${moeda(i.valor)})?${i.pecaId ? " A peça voltará ao estoque." : ""}`,
                          )
                        )
                          return;
                        void executarAlteracao(() => removerItem(ordem.id, i.id, ordem.revisao));
                      }}
                      aria-label={"Remover " + i.descricao}
                      className="inline-flex items-center justify-center min-h-12 min-w-12"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </button>
                  </div>
                ))}
                {ordem.itens.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum item lançado.</p>
                ) : null}
              </div>

              {ordem.status !== "Entregue" && ordem.itens.at(-1)?.id === ultimoItem && (
                <button
                  className="my-2 text-accent font-semibold"
                  disabled={salvandoOrdem || salvandoPagamento}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Desfazer o último lançamento de " + moeda(ordem.itens.at(-1)!.valor) + "?",
                      )
                    )
                      return;
                    if (
                      await executarAlteracao(() =>
                        removerItem(ordem.id, ultimoItem, ordem.revisao),
                      )
                    ) {
                      lembrarItem("");
                      confirmar("Lançamento desfeito.");
                    }
                  }}
                >
                  Desfazer último item
                </button>
              )}
              {ordem.status !== "Entregue" && <PecaEstoque key={ordem.revisao} ordem={ordem} />}
              {ordem.status !== "Entregue" && (
                <div className="mt-4 space-y-2">
                  <label className="block font-semibold text-sm">
                    Descrição do item
                    <input
                      className={campo}
                      placeholder="Descrição"
                      value={item.descricao}
                      onChange={(e) => setItem((p) => ({ ...p, descricao: e.target.value }))}
                    />
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="block font-semibold text-sm">
                      Tipo de item
                      <select
                        className={campo}
                        value={item.tipo}
                        onChange={(e) => setItem((p) => ({ ...p, tipo: e.target.value }))}
                      >
                        <option>Peça</option>
                        <option>Mão de obra</option>
                      </select>
                    </label>
                    <label className="block font-semibold text-sm">
                      Preço (R$)
                      <input
                        className={campo}
                        inputMode="decimal"
                        placeholder="Valor R$"
                        value={item.valor}
                        onChange={(e) => setItem((p) => ({ ...p, valor: e.target.value }))}
                      />
                    </label>
                  </div>
                  <Conferencia texto={item.valor} />
                  <button
                    disabled={salvandoOrdem || salvandoPagamento}
                    onClick={async () => {
                      const valor = lerReais(item.valor);
                      if (
                        !item.descricao.trim() ||
                        !item.valor.trim() ||
                        !Number.isFinite(valor) ||
                        valor < 0
                      ) {
                        setErroOrdem("Informe uma descrição e um valor válido.");
                        return;
                      }
                      const ok = await executarAlteracao(async () => {
                        const salvo = await adicionarItem(
                          ordem.id,
                          {
                            descricao: item.descricao.trim(),
                            tipo: item.tipo as "Peça" | "Mão de obra",
                            valor,
                          },
                          ordem.revisao,
                        );
                        lembrarItem(salvo);
                      });
                      if (ok) {
                        confirmar("Item adicionado.");
                        setItem({ descricao: "", tipo: "Peça", valor: "" });
                      }
                    }}
                    className="w-full rounded-xl bg-primary py-3 font-bold text-primary-foreground"
                  >
                    Adicionar item
                  </button>
                </div>
              )}

              <div className="mt-4 space-y-1 border-t border-border pt-3 text-sm font-semibold">
                <div className="flex justify-between">
                  <span>Total</span>
                  <span>{moeda(total(ordem))}</span>
                </div>
                <div className={"flex justify-between " + (pago(ordem) > 0 ? "text-success" : "")}>
                  <span>Pago</span>
                  <span>{moeda(pago(ordem))}</span>
                </div>
                <div className={"flex justify-between " + (saldo(ordem) > 0 ? "text-accent" : "")}>
                  <span>Saldo pendente</span>
                  <span>{moeda(saldo(ordem))}</span>
                </div>
              </div>
              <div id="orcamento" />
              {ordem.itens.length > 0 && !["Pronta", "Entregue"].includes(ordem.status) ? (
                <div className="mt-4 grid gap-2">
                  <details className="rounded-lg border p-3">
                    <summary className="cursor-pointer font-semibold py-2">
                      Ver orçamento antes de enviar
                    </summary>
                    <p className="whitespace-pre-line break-words py-3">{textoOrcamento()}</p>
                    <a
                      href={linkWhatsApp(telefone, textoOrcamento())}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-12 items-center justify-center rounded-xl border border-input px-3 font-bold"
                    >
                      Enviar orçamento pelo WhatsApp
                    </a>
                  </details>
                  {!orcamentoVigente(ordem) ? (
                    <button
                      type="button"
                      disabled={salvandoOrdem || salvandoPagamento}
                      onClick={() => mudarEtapa("Aguardando aprovação")}
                      className="min-h-12 rounded-xl bg-secondary px-3 font-bold"
                    >
                      Já enviei: aguardar resposta
                    </button>
                  ) : null}
                  {orcamentoVigente(ordem) ? (
                    <button
                      type="button"
                      disabled={salvandoOrdem || salvandoPagamento}
                      onClick={() => {
                        if (!window.confirm(`O cliente aprovou ${moeda(total(ordem))}?`)) return;
                        void executarAlteracao(() => aprovarOrcamento(ordem.id, ordem.revisao));
                      }}
                      className="min-h-12 rounded-xl bg-accent px-3 font-bold text-accent-foreground"
                    >
                      Cliente aprovou o orçamento
                    </button>
                  ) : null}
                </div>
              ) : null}
            </section>

            {!["Pronta", "Entregue"].includes(ordem.status) &&
              ordem.itens.some((i) => i.tipo === "Mão de obra" && i.valor > 0) && (
                <details
                  className="rounded-xl border p-4 bg-card"
                  onToggle={(e) => mostrarPrevia(e.currentTarget.open)}
                >
                  <summary className="cursor-pointer font-semibold">
                    Nota fiscal de serviço (NFS-e)
                  </summary>
                  {previa && <NfsePreparation ordem={ordem} />}
                </details>
              )}
            <section id="pagamentos" className={bloco}>
              <h2 className="font-extrabold text-lg">Receber pagamento</h2>
              {erroPagamento ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {erroPagamento}
                </p>
              ) : null}
              {ordem.pagamentos.map((p) => (
                <div key={p.id} className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    {p.forma} · {dataHora(p.data)}
                  </span>
                  <span className="font-semibold">{moeda(p.valor)}</span>
                  <button
                    type="button"
                    disabled={salvandoOrdem || salvandoPagamento}
                    className="text-destructive font-semibold px-2"
                    onClick={async () => {
                      const motivo = window
                        .prompt(
                          "Motivo do estorno de " +
                            moeda(p.valor) +
                            " via " +
                            p.forma +
                            " (3 a 160 caracteres)",
                        )
                        ?.trim();
                      if (motivo === undefined) return;
                      if (motivo.length < 3 || motivo.length > 160) {
                        setErroPagamento("O motivo precisa ter de 3 a 160 caracteres.");
                        return;
                      }
                      if (
                        !window.confirm(
                          "Estornar " +
                            moeda(p.valor) +
                            " nesta ordem? O saldo será reaberto. Esta ação não devolve dinheiro no banco.",
                        )
                      )
                        return;
                      setErroPagamento("");

                      setSalvandoPagamento(true);
                      try {
                        await estornarPagamento(ordem.id, p.id, motivo);
                        confirmar("Estorno registrado.");
                      } catch (error) {
                        setErroPagamento(
                          error instanceof Error
                            ? error.message
                            : "Confira a ordem antes de repetir o estorno.",
                        );
                      } finally {
                        setSalvandoPagamento(false);
                      }
                    }}
                  >
                    Estornar
                  </button>
                </div>
              ))}
              {ordem.estornos?.map((e) => (
                <p key={e.id} className="text-sm break-words">
                  Estornado · {moeda(e.valor)} · {dataHora(e.quando)} · {e.motivo}
                </p>
              ))}
              {ordem.pagamentos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum pagamento registrado.</p>
              ) : null}
              <CobrancaAssistida ordem={ordem}>
                {saldo(ordem) > 0 && (
                  <button
                    type="button"
                    className="mt-2 text-accent font-bold text-sm"
                    onClick={() =>
                      setPgto((p) => ({
                        ...p,
                        revisao: ordem.revisao,
                        valor: saldo(ordem).toFixed(2).replace(".", ","),
                      }))
                    }
                  >
                    Preencher saldo de {moeda(saldo(ordem))}
                  </button>
                )}
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="block font-semibold text-sm">
                    Recebido (R$)
                    <input
                      className={campo}
                      inputMode="decimal"
                      placeholder="Valor R$"
                      value={pgto.valor}
                      onChange={(e) =>
                        setPgto((p) => ({ ...p, revisao: ordem.revisao, valor: e.target.value }))
                      }
                    />
                  </label>
                  <label className="block font-semibold text-sm">
                    Forma de pagamento
                    <select
                      className={campo}
                      value={pgto.forma}
                      onChange={(e) => setPgto((p) => ({ ...p, forma: e.target.value }))}
                    >
                      <option>Pix</option>
                      <option>Dinheiro</option>
                      <option>Cartão</option>
                    </select>
                  </label>
                </div>
                <Conferencia texto={pgto.valor} />
                <button
                  disabled={salvandoPagamento || salvandoOrdem}
                  onClick={async () => {
                    const valor = lerReais(pgto.valor);
                    setErroPagamento("");
                    if (pgto.valor && pgto.revisao !== ordem.revisao) {
                      setErroPagamento(
                        "A ordem mudou. Confira os pagamentos e digite o valor novamente.",
                      );
                      setPgto({ ...pgto, valor: "" });
                      return;
                    }
                    if (
                      !Number.isFinite(valor) ||
                      valor <= 0 ||
                      Math.round(valor * 100) > Math.round(saldo(ordem) * 100)
                    ) {
                      setErroPagamento(
                        "Informe um valor positivo que não ultrapasse o saldo pendente.",
                      );
                      return;
                    }
                    if (
                      !window.confirm(
                        "Você já recebeu " +
                          moeda(valor) +
                          " por " +
                          pgto.forma +
                          " na " +
                          ordem.numero +
                          "? Confira antes de confirmar.",
                      )
                    )
                      return;
                    setSalvandoPagamento(true);
                    try {
                      await registrarPagamento(
                        ordem.id,
                        valor,
                        pgto.forma as "Pix" | "Dinheiro" | "Cartão",
                        multi ? ordem.revisao : undefined,
                      );
                      confirmar("Pagamento registrado.");
                      setPgto({ valor: "", forma: pgto.forma });
                    } catch (error) {
                      setErroPagamento(
                        error instanceof Error ? error.message : "Falha ao registrar o pagamento.",
                      );
                    } finally {
                      setSalvandoPagamento(false);
                    }
                  }}
                  className="mt-2 w-full rounded-xl bg-accent py-3 font-bold text-accent-foreground disabled:opacity-50"
                >
                  {salvandoPagamento ? "Salvando..." : "Registrar pagamento"}
                </button>

                <p className="mt-2 text-xs text-muted-foreground">
                  Confirme o recebimento no banco ou maquininha antes de registrar. O Pix não tem
                  baixa automática nesta versão.
                </p>
              </CobrancaAssistida>
            </section>
          </div>
        </div>
        <div id="documentos" className="mt-6 space-y-4 border-t pt-5">
          <h2 className="font-bold text-xl">Documentos e histórico</h2>
          {["Pronta", "Entregue"].includes(ordem.status) && <EmissaoManual ordem={ordem} />}
          <HistoricoMaquina ordem={ordem} />
          <Recibo ordem={ordem} />
          {["Pronta", "Entregue"].includes(ordem.status) && <Fechamento ordem={ordem} />}
          <ComprovanteEntrada key={ordem.id} ordem={ordem} />

          <section className={bloco}>
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-accent">
              Linha do tempo
            </p>
            <h2 className="mb-3 mt-1 font-extrabold tracking-tight">Histórico automático</h2>
            <ol className="space-y-3">
              {[...ordem.historico].reverse().map((h, i) => (
                <li key={i} className="border-l-2 border-accent pl-3">
                  <p className="text-sm font-semibold text-foreground">{h.texto}</p>
                  <p className="text-xs text-muted-foreground">{dataHora(h.data)}</p>
                </li>
              ))}
            </ol>
          </section>
          <details className={bloco}>
            <summary className="font-semibold cursor-pointer">Opções de exclusão</summary>
            <p className="mb-3 text-xs text-muted-foreground">
              A exclusão é irreversível. Ordens com pagamentos não podem ser excluídas.
            </p>
            <button
              disabled={
                salvandoOrdem ||
                salvandoPagamento ||
                ordem.pagamentos.length > 0 ||
                !!ordem.estornos?.length
              }
              className="rounded-xl border border-destructive px-4 py-3 text-sm font-semibold text-destructive disabled:opacity-50"
              onClick={async () => {
                if (
                  !window.confirm("Excluir definitivamente esta ordem de serviço sem pagamentos?")
                )
                  return;
                if (await executarAlteracao(() => excluirOrdem(ordem.id))) {
                  navigate({ to: "/ordens" });
                }
              }}
            >
              Excluir ordem sem pagamentos
            </button>
          </details>
        </div>
      </div>
    </AppShell>
  );
}

function Conferencia({ texto }: { texto: string }) {
  if (!texto.trim()) return null;
  const valor = lerReais(texto);
  return (
    <p role="status" className="text-sm font-semibold">
      {Number.isFinite(valor) ? `Valor entendido: ${moeda(valor)}` : "Valor não reconhecido."}
    </p>
  );
}

function Linha({ k, v }: { k: string; v?: string | undefined }) {
  if (!v || !v.trim()) return null;
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium text-foreground">{v}</dd>
    </div>
  );
}

function EditarForm({
  ordem,
  onSalvar,
}: {
  ordem: import("@/lib/oficina-store").Ordem;
  onSalvar: (dados: Partial<import("@/lib/oficina-store").Ordem>, revisao: number) => Promise<void>;
}) {
  const [revisaoAberta] = useState(ordem.revisao);
  const mudou = ordem.revisao !== revisaoAberta;
  const [f, setF] = useState({
    cliente: ordem.cliente,
    telefone: ordem.telefone ?? "",
    marca: ordem.marca ?? "",
    modelo: ordem.modelo ?? "",
    problema: ordem.problema,
    observacoes: ordem.observacoes ?? "",
    prazo: ordem.prazo ? ordem.prazo.slice(0, 10) : "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  return (
    <div className="space-y-2">
      {mudou && (
        <p role="alert" className="rounded-xl border p-3 font-semibold">
          Esta ordem mudou durante a edição. Copie o que digitou e reabra a edição para conferir a
          versão atual.
        </p>
      )}
      {ordem.clienteId ? (
        <p className="rounded-xl bg-secondary/60 p-3 text-xs text-muted-foreground">
          Nome e telefone vêm do cadastro do cliente. Edite esses dados na ficha do cliente para
          reutilizá-los nas próximas ordens.
        </p>
      ) : (
        <>
          <label className="block font-semibold text-sm">
            Cliente
            <input
              className={campo}
              value={f.cliente}
              onChange={set("cliente")}
              placeholder="Cliente"
            />
          </label>
          <label className="block font-semibold text-sm">
            Telefone
            <input
              className={campo}
              value={f.telefone}
              onChange={set("telefone")}
              placeholder="Telefone"
            />
          </label>
        </>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="block font-semibold text-sm">
          Marca
          <input className={campo} value={f.marca} onChange={set("marca")} placeholder="Marca" />
        </label>
        <label className="block font-semibold text-sm">
          Modelo
          <input className={campo} value={f.modelo} onChange={set("modelo")} placeholder="Modelo" />
        </label>
      </div>
      <label className="block font-semibold text-sm">
        Problema relatado
        <textarea className={campo} rows={2} value={f.problema} onChange={set("problema")} />
      </label>
      <label className="block font-semibold text-sm">
        Observações
        <textarea
          className={campo}
          rows={2}
          value={f.observacoes}
          onChange={set("observacoes")}
          placeholder="Observações"
        />
      </label>
      <label className="block font-semibold text-sm">
        Prazo de conclusão
        <input className={campo} type="date" value={f.prazo} onChange={set("prazo")} />
      </label>
      <button
        disabled={mudou}
        onClick={() =>
          onSalvar(
            {
              ...(ordem.clienteId
                ? {}
                : { cliente: f.cliente.trim(), telefone: f.telefone.trim() || undefined }),
              marca: f.marca.trim() || undefined,
              modelo: f.modelo.trim() || undefined,
              problema: f.problema.trim(),
              observacoes: f.observacoes.trim() || undefined,
              prazo: f.prazo ? new Date(f.prazo + "T12:00:00").toISOString() : undefined,
            },
            revisaoAberta,
          )
        }
        className="w-full rounded-xl bg-primary py-3 font-bold text-primary-foreground"
      >
        Salvar alterações
      </button>
    </div>
  );
}

function PecaEstoque({ ordem }: { ordem: import("@/lib/oficina-store").Ordem }) {
  const [pecas, listar] = useState<{ id: string; nome: string; saldo: number }[]>([]);
  const [erro, avisar] = useState("");
  const [ocupado, aguarde] = useState(false);
  const [valor, digitar] = useState("");
  const [pedido, renovar] = useState(() => crypto.randomUUID());
  async function carregar() {
    avisar("");
    const lista: typeof pecas = [];
    for (let i = 0; ; i += 500) {
      const r = await supabase
        .from("pecas_estoque")
        .select("id,nome,saldo")
        .gt("saldo", 0)
        .order("nome")
        .range(i, i + 499);
      if (r.error) {
        avisar("Falha ao consultar o estoque. Feche e abra novamente.");
        return;
      }
      lista.push(...r.data);
      if (r.data.length < 500) break;
    }
    listar(lista);
  }
  return (
    <details
      className="mt-3 bg-secondary p-3 rounded-xl"
      onToggle={(e) => {
        if (e.currentTarget.open) void carregar();
      }}
    >
      <summary className="font-bold pt-2 cursor-pointer">Usar peça do estoque</summary>
      <p className="mb-2 text-sm">
        Retira uma unidade agora. Use a descrição manual abaixo para orçar sem retirar.
      </p>
      <form
        className="grid gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (ocupado) return;
          const p = String(new FormData(e.currentTarget).get("peca"));
          const v = lerReais(valor);
          if (!Number.isFinite(v)) {
            avisar("Confira o preço.");
            return;
          }
          aguarde(true);
          try {
            await usarPeca(ordem, p, v, pedido);
          } catch (err) {
            avisar(err instanceof Error ? err.message : "Confira o estoque.");
          } finally {
            aguarde(false);
          }
        }}
      >
        <label>
          Peça disponível
          <select
            required
            name="peca"
            className={campo}
            defaultValue=""
            onChange={() => renovar(crypto.randomUUID())}
          >
            <option value="">Selecione</option>
            {pecas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} · {p.saldo}
              </option>
            ))}
          </select>
        </label>
        <label>
          Preço de venda (R$)
          <input
            required
            className={campo}
            inputMode="decimal"
            value={valor}
            onChange={(e) => {
              digitar(e.target.value);
              renovar(crypto.randomUUID());
            }}
          />
        </label>
        <Conferencia texto={valor} />
        <button
          disabled={ocupado || !pecas.length}
          className="rounded-xl border bg-card font-semibold"
        >
          Adicionar e baixar 1 unidade
        </button>
        {erro && <p role="alert">{erro}</p>}
      </form>
    </details>
  );
}
