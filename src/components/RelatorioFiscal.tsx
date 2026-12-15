import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { diaLocal, extrato } from "@/lib/caixa";
import { baixar, concluidas, separar } from "@/lib/fechamento";
import { usuarioDaOficina, total, type Ordem } from "@/lib/oficina-store";
import type { DocumentoFiscal } from "@/lib/nfse-store";

export function RelatorioFiscal({ ordens }: { ordens: Ordem[] }) {
  const [mes, escolher] = useState(() => diaLocal().slice(0, 7));
  const [msg, avisar] = useState("");
  const [ocupado, ocupar] = useState(false);
  async function gerar() {
    const dono = usuarioDaOficina();
    if (!dono || ocupado || !mes) return;
    ocupar(true);
    avisar("");
    try {
      const { planilha } = await import("@/lib/planilha");
      const docs: Pick<
        DocumentoFiscal,
        | "id"
        | "ordem_id"
        | "ambiente"
        | "status"
        | "numero_nfse"
        | "valor_servicos"
        | "emitido_em"
        | "criado_em"
        | "atualizado_em"
      >[] = [];
      let esperado: number | undefined;
      do {
        const { data, error, count } = await supabase
          .from("documentos_fiscais")
          .select(
            "id,ordem_id,ambiente,status,numero_nfse,valor_servicos,emitido_em,criado_em,atualizado_em",
            { count: "exact" },
          )
          .eq("user_id", dono)
          .order("id")
          .range(docs.length, docs.length + 249);
        if (!data || error || count === null || usuarioDaOficina() !== dono) throw Error();
        esperado ??= count;
        if (count !== esperado || (!data.length && docs.length < count)) throw Error();
        docs.push(...data);
      } while (docs.length < esperado);
      if (docs.length !== esperado || new Set(docs.map((d) => d.id)).size !== esperado)
        throw Error();
      const numero = new Map(ordens.map((o) => [o.id, o.numero]));
      const listar = (ambiente: string) => [
        [
          "Ordem",
          "Documento",
          "Situação atual",
          "Registro",
          "Emissão",
          "Atualização",
          "Serviços (R$)",
        ],
        ...docs
          .filter(
            (d) =>
              d.ambiente === ambiente &&
              [d.criado_em, d.emitido_em, d.atualizado_em].some(
                (data) => data && diaLocal(data).slice(0, 7) === mes,
              ),
          )
          .map((d) => [
            numero.get(d.ordem_id) || d.ordem_id,
            d.numero_nfse || d.id,
            d.status,
            diaLocal(d.criado_em),
            d.emitido_em ? diaLocal(d.emitido_em) : "",
            diaLocal(d.atualizado_em),
            Number(d.valor_servicos),
          ]),
      ];
      const fim = concluidas(ordens, mes);
      const movimentos = extrato(ordens).filter((p) => diaLocal(p.data).slice(0, 7) === mes);
      const arquivo = planilha({
        Conferência: [
          ["Mês", mes],
          [
            "Escopo",
            "Ordens concluídas, caixa e NFS-e registradas no Ritmeia. Não inclui NF-e ou NFC-e externas.",
          ],
          [
            "Critério",
            "NFS-e criadas, emitidas ou atualizadas no mês, com a situação atual. Confira cancelamentos no emissor.",
          ],
          ["Atenção", "Rascunhos e testes não são faturamento. Não some as abas entre si."],
        ],
        Ordens: [
          ["Data", "Ordem", "Serviços (R$)", "Peças (R$)", "Total (R$)"],
          ...fim.map((o) => [
            diaLocal(o.concluidaEm!),
            o.numero,
            separar(o).servicos,
            separar(o).pecas,
            total(o),
          ]),
        ],
        Caixa: [
          ["Data", "Ordem", "Movimento", "Forma", "Valor (R$)"],
          ...movimentos.map((p) => [
            diaLocal(p.data),
            p.ordem.numero,
            p.estorno ? "Estorno" : "Entrada",
            p.forma,
            p.valor,
          ]),
        ],
        "NFS-e produção": listar("producao"),
        "Testes sem valor fiscal": listar("homologacao"),
      });
      baixar("Ritmeia-conferencia-" + mes + ".xlsx", new Blob([new Uint8Array(arquivo)]));
      avisar("Confira o arquivo baixado antes de compartilhar.");
    } catch {
      avisar("Consulta incompleta. Atualize a tela e tente novamente.");
    } finally {
      ocupar(false);
    }
  }
  return (
    <details className="rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-bold">Relatório mensal para o contador</summary>
      <p className="my-3 text-sm">
        Ordens concluídas, peças, serviços e caixa carregados nesta conta. NFS-e de teste em aba
        separada. Confira também as notas externas. Planilha sem senha.
      </p>
      <label className="block text-sm">
        Mês do relatório
        <input
          className="block rounded-lg p-2 border max-w-full"
          type="month"
          value={mes}
          disabled={ocupado}
          onChange={(e) => {
            escolher(e.target.value);
            avisar("");
          }}
        />
      </label>
      <button
        disabled={ocupado || !mes}
        onClick={gerar}
        className="mt-3 rounded-xl bg-primary text-primary-foreground px-4 font-bold"
      >
        {ocupado ? "Conferindo…" : "Baixar relatório mensal"}
      </button>
      <p role="status">{msg}</p>
    </details>
  );
}
