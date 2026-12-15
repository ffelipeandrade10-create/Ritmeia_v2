import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { atrasada, dataHora, useOrdens, type Ordem } from "@/lib/oficina-store";

export const Route = createFileRoute("/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda — Ritmeia" },
      {
        name: "description",
        content: "Previsões de conclusão, máquinas prontas para retirada e serviços concluídos.",
      },
      { property: "og:title", content: "Agenda — Ritmeia" },
      { property: "og:description", content: "Agenda automática da oficina, sem cadastro manual." },
    ],
  }),
  component: Agenda,
});

type Evento = { id: string; quando: string; titulo: string; ordem: Ordem; tom: string };

function Agenda() {
  const ordens = useOrdens();

  const [historico, verHistorico] = useState(false);
  const eventos: Evento[] = [];
  for (const o of ordens) {
    if (historico !== (o.status === "Entregue")) continue;
    if (o.prazo && o.status !== "Pronta" && o.status !== "Entregue") {
      eventos.push({
        id: o.id + "-prazo",
        quando: o.prazo,
        titulo: atrasada(o) ? "Previsão vencida" : "Previsão de conclusão",
        ordem: o,
        tom: atrasada(o) ? "text-destructive" : "text-primary",
      });
    }
    if (o.concluidaEm && o.status === "Pronta") {
      eventos.push({
        id: o.id + "-pronta",
        quando: o.concluidaEm,
        titulo: "Pronta para retirada",
        ordem: o,
        tom: "text-accent",
      });
    }
    if (historico && o.entregueEm) {
      eventos.push({
        id: o.id + "-entrega",
        quando: o.entregueEm,
        titulo: "Máquina entregue",
        ordem: o,
        tom: "text-muted-foreground",
      });
    }
  }
  eventos.sort((a, b) => +new Date(a.quando) - +new Date(b.quando));

  if (historico) eventos.reverse();
  return (
    <AppShell title="Agenda" subtitle="Gerada automaticamente pelas ordens">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {["Prazos e retiradas", "Já entregues"].map((n, i) => (
            <button
              key={n}
              aria-pressed={historico === Boolean(i)}
              className="min-h-12 rounded-xl bg-card border font-semibold text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              onClick={() => verHistorico(Boolean(i))}
            >
              {n}
            </button>
          ))}
        </div>
        {eventos.map((e) => (
          <Link
            key={e.id}
            to="/ordem/$id"
            params={{ id: e.ordem.id }}
            className="block rounded-2xl border border-border bg-card p-4 shadow-[0_3px_14px_rgba(31,35,40,0.025)] transition-colors hover:border-accent/35 hover:bg-secondary/30 active:bg-secondary sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className={`text-sm font-bold ${e.tom}`}>{e.titulo}</p>
                <p className="truncate text-base font-semibold text-foreground">
                  {e.ordem.cliente} · {e.ordem.tipoMaquina}
                </p>
                <p className="text-xs text-muted-foreground">
                  {e.ordem.numero} ·{" "}
                  {e.id.endsWith("-prazo")
                    ? new Date(e.quando).toLocaleDateString("pt-BR")
                    : dataHora(e.quando)}
                </p>
              </div>
              <StatusBadge status={e.ordem.status} />
            </div>
          </Link>
        ))}
        {eventos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">
              {historico ? "Nenhuma entrega registrada." : "Agenda livre por enquanto."}
            </p>
            <p className="mt-1 text-xs">
              Prazos, retiradas e entregas aparecem aqui automaticamente conforme as ordens avançam.
            </p>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
