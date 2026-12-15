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

function Agenda() {
  const ordens = useOrdens();
  const [historico, ver] = useState(false);
  const hoje = new Date().toDateString();
  const grupos = ["Atrasadas", "Hoje", "Próximas", "Retirar", "Sem prazo", "Já entregues"];
  const grupo = (o: Ordem) =>
    o.status === "Entregue"
      ? 5
      : o.status === "Pronta"
        ? 3
        : !o.prazo
          ? 4
          : atrasada(o)
            ? 0
            : new Date(o.prazo).toDateString() === hoje
              ? 1
              : 2;
  return (
    <AppShell title="Agenda" subtitle="Prazos e retiradas da oficina">
      <div className="grid grid-cols-2 gap-2 mb-4">
        {["Prazos e retiradas", "Já entregues"].map((n, i) => (
          <button
            key={n}
            aria-pressed={historico === Boolean(i)}
            className="min-h-12 rounded-xl bg-card border font-semibold text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            onClick={() => ver(Boolean(i))}
          >
            {n}
          </button>
        ))}
      </div>
      {grupos.map((nome, i) => {
        if (historico !== (i === 5)) return null;
        const lista = ordens
          .filter((o) => grupo(o) === i)
          .sort((a, b) =>
            i === 5
              ? (b.entregueEm || "").localeCompare(a.entregueEm || "")
              : (a.prazo || "").localeCompare(b.prazo || ""),
          );
        return (
          <section key={nome} className="mb-5 space-y-2">
            <h2 className={"font-bold " + (i === 0 && lista.length ? "text-destructive" : "")}>
              {nome} ({lista.length})
            </h2>
            {!lista.length && <p className="text-sm text-muted-foreground">Nenhuma ordem.</p>}
            {lista.map((o) => (
              <Link
                key={o.id}
                to="/ordem/$id"
                params={{ id: o.id }}
                className="flex flex-wrap justify-between items-center gap-2 bg-card border p-4 rounded-xl"
              >
                <div className="min-w-0 break-words">
                  <strong>
                    {o.cliente} · {o.tipoMaquina}
                  </strong>
                  <p className="text-sm">
                    {o.numero} ·{" "}
                    {i === 5
                      ? dataHora(o.entregueEm)
                      : i === 3
                        ? "Pronta para retirada"
                        : o.prazo
                          ? new Date(o.prazo).toLocaleDateString("pt-BR")
                          : "Defina o prazo na ordem"}
                  </p>
                </div>
                <StatusBadge status={o.status} />
              </Link>
            ))}
          </section>
        );
      })}
    </AppShell>
  );
}
