import { CopiaProtegida } from "./CopiaProtegida";
import { useState, useEffect } from "react";
import { diaLocal, extrato, formas, resumo } from "@/lib/caixa";
import { moeda, total, pago, saldo, useOrdens, loadOrdens } from "@/lib/oficina-store";
import { useClientes, useEquipamentos } from "@/lib/clientes-store";
import { supabase } from "@/integrations/supabase/client";
import { somarReais } from "@/lib/dinheiro";
import { Download } from "lucide-react";
export function Caixa() {
  const ordens = useOrdens(),
    clientes = useClientes(),
    maquinas = useEquipamentos();
  const [dia, escolher] = useState(() => diaLocal());
  const [msg, avisar] = useState(""),
    [ocupado, ocupar] = useState(false);
  const [ultimo, guardar] = useState<{ detalhe: string; criado_em: string } | null>(null);
  const [versao, atualizar] = useState(0);
  const todos = extrato(ordens);
  const movimentos = todos.filter((p) => diaLocal(p.data) === dia);
  const valores = resumo(movimentos);
  useEffect(() => {
    let ativo = true;
    guardar(null);
    void supabase
      .from("piloto_eventos")
      .select("detalhe,criado_em")
      .eq("categoria", "caixa")
      .eq("tela", dia)
      .order("criado_em", { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (ativo) {
          if (error) avisar("Falha ao consultar o último fechamento.");
          else guardar(data?.[0] ?? null);
        }
      });
    return () => {
      ativo = false;
    };
  }, [dia, versao]);
  const igual = (() => {
    if (!ultimo) return false;
    try {
      const dados = JSON.parse(ultimo.detalhe);
      return Object.entries(valores).every(([k, v]) => dados?.[k] === v);
    } catch {
      return false;
    }
  })();
  const entradas = movimentos.filter((p) => !p.estorno);
  const devolucoes = movimentos.filter((p) => p.estorno);
  const liquido = somarReais(movimentos.map((p) => p.valor));
  async function fechar() {
    if (
      !window.confirm(
        `Fechar o dia ${dia.split("-").reverse().join("/")} em ${moeda(liquido)}? Conferiu Pix, dinheiro e cartão? Este registro guarda os totais do dia. O caixa pode ser atualizado depois.`,
      )
    )
      return;
    ocupar(true);
    avisar("");
    try {
      const r = await supabase.rpc("ritmeia_fechar", { p_dia: dia, p_valores: valores });
      if (r.error) {
        await loadOrdens();
        avisar("Fechamento não confirmado. Confira os valores atualizados e tente novamente.");
        return;
      }
      atualizar((v) => v + 1);
      avisar("Fechamento registrado.");
    } catch {
      avisar("Sem confirmação do fechamento. Confira a conexão.");
    } finally {
      ocupar(false);
    }
  }
  async function exportar() {
    ocupar(true);
    avisar("");
    try {
      const { planilha } = await import("@/lib/planilha");
      const bytes = planilha({
        Ordens: [
          [
            "Ordem",
            "Data",
            "Cliente",
            "Telefone",
            "Máquina",
            "Marca",
            "Modelo",
            "Série",
            "Problema",
            "Etapa",
            "Prazo",
            "Total",
            "Pago",
            "Saldo",
          ],
          ...ordens.map((o) => [
            o.numero,
            diaLocal(o.criadaEm),
            o.cliente,
            o.telefone,
            o.tipoMaquina,
            o.marca,
            o.modelo,
            o.serie,
            o.problema,
            o.status,
            o.prazo ? diaLocal(o.prazo) : "",
            total(o),
            pago(o),
            saldo(o),
          ]),
        ],
        Caixa: [
          ["Dia", "Ordem", "Forma", "Operação", "Valor", "Motivo"],
          ...todos.map((p) => [
            diaLocal(p.data),
            p.ordem.numero,
            p.forma,
            p.estorno ? "Estorno" : "Entrada",
            p.valor,
            p.estorno && "motivo" in p ? String(p.motivo) : "",
          ]),
        ],
        Clientes: [
          ["Nome", "Telefone", "E-mail"],
          ...clientes.map((c) => [c.nome, c.telefone, c.email]),
        ],
        Máquinas: [
          ["Cliente", "Tipo", "Marca", "Modelo", "Série"],
          ...maquinas.map((m) => [
            clientes.find((c) => c.id === m.clienteId)?.nome,
            m.tipo,
            m.marca,
            m.modelo,
            m.serie,
          ]),
        ],
        Itens: [
          ["Ordem", "Descrição", "Tipo", "Valor"],
          ...ordens.flatMap((o) => o.itens.map((i) => [o.numero, i.descricao, i.tipo, i.valor])),
        ],
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      a.download = "Ritmeia-" + diaLocal() + ".xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      avisar("Planilha preparada. Guarde em local privado.");
    } catch {
      avisar("Falha ao gerar a planilha.");
    } finally {
      ocupar(false);
    }
  }
  return (
    <section className="border bg-card rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="font-bold text-lg">Caixa do dia</h2>
        <input
          type="date"
          aria-label="Dia do caixa"
          className="border border-input px-2 rounded-lg"
          value={dia}
          disabled={ocupado}
          max={diaLocal()}
          onChange={(e) => {
            if (e.target.value) {
              escolher(e.target.value);
              avisar("");
            }
          }}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        {entradas.length} recebimento(s) · {moeda(somarReais(entradas.map((p) => p.valor)))}
        <br />
        {devolucoes.length} estorno(s) · {moeda(somarReais(devolucoes.map((p) => p.valor)))} ·
        horário de Brasília
      </p>
      <dl className="my-3 divide-y">
        {formas.map((f) => (
          <div key={f} className="py-2 flex justify-between">
            <dt>{f}</dt>
            <dd>{moeda(valores[f])}</dd>
          </div>
        ))}
        <div className="flex justify-between font-bold py-3">
          <dt>Total do dia</dt>
          <dd>{moeda(somarReais(movimentos.map((p) => p.valor)))}</dd>
        </div>
      </dl>
      {ultimo && (
        <p className="text-sm mb-2">
          {igual
            ? "Conferido em " +
              new Date(ultimo.criado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })
            : "Movimento alterado. Confira e feche novamente."}
        </p>
      )}
      <button
        disabled={ocupado || !!igual || dia > diaLocal()}
        onClick={fechar}
        className="bg-primary text-primary-foreground rounded-lg font-bold px-4 disabled:opacity-60"
      >
        {igual ? "Conferido" : "Fechar caixa"}
      </button>
      <CopiaProtegida />
      <details className="mt-3">
        <summary className="font-semibold py-2 cursor-pointer">Exportar para Excel</summary>
        <p className="text-sm">
          Todos os dias carregados nesta conta. Inclui clientes, máquinas, ordens, itens e caixa.
        </p>
        <button
          disabled={ocupado}
          onClick={exportar}
          className="flex gap-2 items-center font-bold text-accent"
        >
          <Download size={18} />
          Baixar planilha
        </button>
      </details>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
