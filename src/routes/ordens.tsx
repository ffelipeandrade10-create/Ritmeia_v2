import { HistoricoRecibos } from "@/components/HistoricoRecibos";
import { multi } from "@/lib/empresa";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Search, Plus, ClipboardList, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { filtroDeBuscaOrdem } from "@/lib/busca-ordem";
import { StatusBadge } from "@/components/StatusBadge";
import { STATUSES, atrasada, dataCurta, moeda, saldo, useOrdens } from "@/lib/oficina-store";

export const Route = createFileRoute("/ordens")({
  validateSearch: (s: Record<string, unknown>): { etapa?: string } =>
    typeof s["etapa"] === "string" && etapas.includes(s["etapa"]) ? { etapa: s["etapa"] } : {},
  head: () => ({
    meta: [
      { title: "Ordens de serviço — Ritmeia" },
      {
        name: "description",
        content: "Pesquise, acompanhe e altere o status das ordens de serviço da oficina.",
      },
      { property: "og:title", content: "Ordens de serviço — Ritmeia" },
      { property: "og:description", content: "Lista completa das ordens de serviço da oficina." },
    ],
  }),
  component: Ordens,
});

const etapas: string[] = ["Todas", "Para hoje", "Atrasadas", ...STATUSES];
function Ordens() {
  const ordens = useOrdens();
  const [busca, setBusca] = useState("");
  const filtro = Route.useSearch().etapa ?? "Todas";
  const navegar = Route.useNavigate();
  function filtrar(etapa: string) {
    void navegar({ search: etapa === "Todas" ? {} : { etapa }, replace: true });
  }
  const encontra = filtroDeBuscaOrdem(busca);
  const hoje = new Date().toDateString();
  const lista = ordens.filter(
    (o) =>
      encontra(o) &&
      (filtro === "Todas" ||
        o.status === filtro ||
        (filtro === "Atrasadas" && atrasada(o)) ||
        (filtro === "Para hoje" &&
          o.status !== "Pronta" &&
          o.status !== "Entregue" &&
          o.prazo &&
          new Date(o.prazo).toDateString() === hoje)),
  );
  return (
    <AppShell title="Ordens de serviço">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight text-foreground">
            {lista.length} {lista.length === 1 ? "ordem encontrada" : "ordens encontradas"}
          </h2>
        </div>
        <Link
          to="/nova"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-accent px-3 text-xs font-extrabold text-accent-foreground sm:px-4 sm:text-sm"
        >
          <Plus className="h-4 w-4" /> Nova entrada
        </Link>
      </div>
      {multi && <HistoricoRecibos />}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Cliente, telefone, máquina, série ou OS"
          aria-label="Buscar ordens de serviço"
          className="w-full min-h-12 rounded-xl border border-input bg-card py-3 pl-11 pr-4 text-base outline-none focus:border-accent"
        />
      </div>

      <div className="mb-5 flex items-end flex-wrap gap-2">
        <label className="flex-1 text-sm font-bold">
          Mostrar ordens
          <select
            className="mt-1 min-h-12 w-full rounded-xl border border-input bg-card px-3 text-base font-medium"
            value={filtro}
            onChange={(e) => filtrar(e.target.value)}
          >
            {etapas.map((s) => (
              <option key={s} value={s}>
                {s === "Pronta" ? "Prontas para retirada" : s}
              </option>
            ))}
          </select>
        </label>
        {(busca || filtro !== "Todas") && (
          <button
            type="button"
            className="min-h-12 px-3 text-accent font-bold"
            onClick={() => {
              setBusca("");
              filtrar("Todas");
            }}
          >
            Limpar filtros
          </button>
        )}
      </div>
      <div className="space-y-3">
        {lista.map((o) => (
          <Link
            key={o.id}
            to="/ordem/$id"
            params={{ id: o.id }}
            className="group block rounded-2xl border border-border bg-card p-4 shadow-[0_3px_14px_rgba(17,29,43,0.025)] transition-colors hover:border-accent/40 hover:bg-secondary/30 active:bg-secondary sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-foreground">{o.cliente}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {o.numero} · {o.tipoMaquina}
                  {o.modelo ? ` ${o.modelo}` : ""}
                </p>
              </div>
              <StatusBadge status={o.status} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs font-semibold text-muted-foreground">
              <span>Entrada {dataCurta(o.criadaEm)}</span>
              {o.prazo ? (
                <span className={atrasada(o) ? "text-destructive" : ""}>
                  {atrasada(o) ? "Em atraso desde" : "Prazo"} {dataCurta(o.prazo)}
                </span>
              ) : null}
              <ChevronRight
                aria-hidden="true"
                className="ml-auto h-4 w-4 text-muted-foreground group-hover:text-accent"
              />
              {saldo(o) > 0 ? (
                <span className="text-destructive">Saldo {moeda(saldo(o))}</span>
              ) : null}
            </div>
          </Link>
        ))}
        {lista.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
            <ClipboardList className="mb-3 h-8 w-8 text-muted-foreground/60" />
            <span className="block font-semibold">Nenhuma ordem encontrada.</span>
            <span className="mt-1 block text-xs">
              Experimente outro filtro ou cadastre uma nova ordem.
            </span>
          </p>
        ) : null}
      </div>
    </AppShell>
  );
}
