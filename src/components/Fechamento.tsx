import { quitada } from "@/lib/recibo";
import { EmissaoManual } from "./EmissaoManual";
import { useState } from "react";
import { moeda, total, saldo, pago, type Ordem } from "@/lib/oficina-store";
import { linkWhatsApp } from "@/lib/whatsapp";
import { baixar, separar } from "@/lib/fechamento";
import { NfsePreparation } from "./NfsePreparation";

export function Fechamento({ ordem: o }: { ordem: Ordem }) {
  const [aberto, abrir] = useState(false);
  const [erro, avisar] = useState("");
  const { pecas } = separar(o);
  const pronto = quitada(o);
  const maquina = [o.tipoMaquina, o.marca, o.modelo].filter(Boolean).join(" ");
  const texto = [
    o.numero + " — " + maquina,
    o.status === "Entregue" ? "Máquina entregue." : "Máquina pronta para retirada.",
    ...o.itens.map((i) => i.descricao + " · " + moeda(i.valor)),
    "Total: " + moeda(total(o)),
    "Pago: " + moeda(pago(o)),
    "Saldo: " + moeda(saldo(o)),
  ].join("\n");
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 [overflow-wrap:anywhere]">
      {!pronto && (
        <>
          {" "}
          <h2 className="font-bold text-lg">
            {o.numero} · {maquina}
          </h2>
          <dl className="divide-y">
            {o.itens.map((i) => (
              <div key={i.id} className="flex justify-between gap-2 py-2">
                <dt>
                  {i.descricao}
                  <small className="block text-muted-foreground">{i.tipo}</small>
                </dt>
                <dd className="shrink-0 tabular-nums">{moeda(i.valor)}</dd>
              </div>
            ))}
            <div className="flex justify-between py-2 font-bold">
              <dt>Total da ordem</dt>
              <dd>{moeda(total(o))}</dd>
            </div>
          </dl>
        </>
      )}
      <div className="flex flex-col gap-2">
        <button
          aria-expanded={aberto}
          disabled={!total(o)}
          className="text-muted-foreground text-sm rounded-xl px-3 font-semibold disabled:opacity-50"
          onClick={() => abrir(!aberto)}
        >
          {aberto ? "Fechar prévia fiscal" : "Nota fiscal oficial e outras opções"}
        </button>
        {!pronto && (
          <a
            className="rounded-xl border px-2 py-3 text-center font-bold"
            target="_blank"
            rel="noreferrer"
            href={linkWhatsApp(o.telefone, texto)}
          >
            Enviar resumo pelo WhatsApp
          </a>
        )}
      </div>
      {aberto && (
        <div className="space-y-3">
          <EmissaoManual key={o.revisao} ordem={o} />
          {pecas > 0 && (
            <div className="rounded-xl border p-3 space-y-2">
              <h3 className="font-bold">Peças · {moeda(pecas)}</h3>
              <p className="text-sm">
                NF-e ou NFC-e conforme a venda. Emissão estadual indisponível. Confira o cadastro
                dos produtos e a tributação com o contador.
              </p>
              <button
                className="font-bold text-accent"
                onClick={async () => {
                  try {
                    const { planilha } = await import("@/lib/planilha");
                    baixar(
                      o.numero + "-pecas.xlsx",
                      new Blob([
                        new Uint8Array(
                          planilha({
                            Conferencia: [
                              ["Prévia sem valor fiscal", "Ordem", "Peça", "Valor (R$)"],
                              ...o.itens
                                .filter((i) => i.tipo === "Peça")
                                .map((i) => ["Conferir", o.numero, i.descricao, i.valor]),
                            ],
                          }),
                        ),
                      ]),
                    );
                  } catch {
                    avisar("Não foi possível baixar a lista de peças.");
                  }
                }}
              >
                Baixar lista de peças
              </button>
              {erro && <p role="alert">{erro}</p>}
            </div>
          )}
          <details className="rounded-xl border p-3">
            <summary className="font-bold cursor-pointer py-2">
              Histórico e rascunhos de teste
            </summary>
            <NfsePreparation ordem={o} />
          </details>
        </div>
      )}
    </section>
  );
}
