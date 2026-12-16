import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { diaLocal } from "@/lib/caixa";
import {
  useOrdens,
  registrarGarantia,
  moeda,
  total,
  dataCurta,
  type Ordem,
} from "@/lib/oficina-store";
import { garantiaAtual, textoGarantia } from "@/lib/recibo";
export function HistoricoMaquina({ ordem: o }: { ordem: Ordem }) {
  const outras = useOrdens().filter(
    (a) => o.equipamentoId && o.equipamentoId === a.equipamentoId && a.id !== o.id,
  );
  const [erro, avisar] = useState(""),
    [ocupado, ocupar] = useState(false);
  const [base, abrir] = useState<Ordem | null>(null);
  const g = garantiaAtual(o);
  async function salvar(dados: FormData | null) {
    if (ocupado) return;
    ocupar(true);
    avisar("");
    try {
      await registrarGarantia(
        base ?? o,
        dados
          ? { ate: String(dados.get("ate")), cobertura: String(dados.get("cobertura")).trim() }
          : null,
      );
      abrir(null);
    } catch {
      avisar("Garantia não confirmada. Confira a conexão e se a ordem mudou em outro aparelho.");
    } finally {
      ocupar(false);
    }
  }
  return (
    <details className="rounded-xl border bg-card px-4">
      <summary className="cursor-pointer py-4 font-bold">
        Histórico da máquina e garantia ({outras.length})
        {g && (
          <span className="block mt-1 text-sm font-medium [overflow-wrap:anywhere]">
            {textoGarantia(o)}
          </span>
        )}
      </summary>
      <div className="space-y-3 pb-4">
        {["Pronta", "Entregue"].includes(o.status) &&
          (base ? (
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void salvar(new FormData(e.currentTarget));
              }}
            >
              <label>
                Garantia até
                <input
                  className="block p-2 border rounded-lg w-full"
                  type="date"
                  name="ate"
                  defaultValue={garantiaAtual(base)?.ate}
                  required
                />
              </label>
              <label>
                O que está coberto?
                <input
                  className="block p-2 border rounded-lg w-full"
                  name="cobertura"
                  maxLength={240}
                  defaultValue={garantiaAtual(base)?.cobertura}
                  required
                />
              </label>
              <button
                disabled={ocupado}
                className="bg-primary text-primary-foreground rounded-lg min-h-12"
              >
                Salvar garantia
              </button>
              <button
                disabled={ocupado}
                type="button"
                onClick={() => {
                  abrir(null);
                  avisar("");
                }}
              >
                Cancelar
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button className="min-h-12 rounded-lg border px-3" onClick={() => abrir(o)}>
                {g ? "Editar garantia" : "Anotar garantia"}
              </button>
              {g && (
                <button
                  disabled={ocupado}
                  onClick={() => {
                    if (confirm("Remover esta anotação do recibo? O histórico será mantido."))
                      void salvar(null);
                  }}
                >
                  Remover anotação
                </button>
              )}
            </div>
          ))}
        {erro && <p role="alert">{erro}</p>}
        {!outras.length && (
          <p className="text-sm">
            {o.equipamentoId
              ? "Nenhum outro atendimento vinculado."
              : "Esta ordem não tem uma máquina vinculada ao cadastro."}
          </p>
        )}
        {outras.map((a) => (
          <Link
            key={a.id}
            to="/ordem/$id"
            params={{ id: a.id }}
            className="block border-t py-3 break-words"
          >
            <strong>
              {a.numero} · {dataCurta(a.criadaEm)} · {a.status} · {moeda(total(a))}
            </strong>
            <p>{a.problema}</p>
            <p>{a.itens.map((i) => i.descricao).join(", ")}</p>
            {garantiaAtual(a) && (
              <p className="font-semibold">
                {textoGarantia(a)} {garantiaAtual(a)!.ate < diaLocal() ? "(data já passou)" : ""}
              </p>
            )}
          </Link>
        ))}
      </div>
    </details>
  );
}
