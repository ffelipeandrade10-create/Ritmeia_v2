import { Pendencias } from "@/components/Pendencias";
import { BuscaBalcao } from "@/components/BuscaBalcao";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Wrench,
  PackageCheck,
  ChevronRight,
  ClipboardList,
  CalendarDays,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { atrasada, dataCurta, useOrdens } from "@/lib/oficina-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ritmeia — Painel da oficina" },
      {
        name: "description",
        content:
          "Painel com máquinas em manutenção, aguardando diagnóstico, prontas para retirada e serviços atrasados.",
      },
      { property: "og:title", content: "Ritmeia — Painel da oficina" },
      {
        property: "og:description",
        content: "Controle de ordens de serviço para oficina de máquinas.",
      },
    ],
  }),
  component: Painel,
});

function Painel() {
  const ordens = useOrdens();
  const emManutencao = ordens.filter((o) => o.status === "Em manutenção");
  const prontas = ordens.filter((o) => o.status === "Pronta");
  const atrasadas = ordens.filter(atrasada);

  const ativas = ordens.filter((o) => o.status !== "Entregue");
  const hoje = new Date();
  const paraHoje = ativas.filter(
    (o) =>
      o.status !== "Pronta" && o.prazo && new Date(o.prazo).toDateString() === hoje.toDateString(),
  );
  const cards = [
    {
      label: "Em atraso",
      n: atrasadas.length,
      icon: AlertTriangle,
      etapa: "Atrasadas",
      cor: atrasadas.length ? "text-destructive bg-destructive/10" : "bg-secondary",
    },
    {
      label: "Prazo hoje",
      n: paraHoje.length,
      icon: CalendarDays,
      etapa: "Para hoje",
      cor: "bg-secondary",
    },
    {
      label: "Aguardando aprovação",
      n: ordens.filter((o) => o.status === "Aguardando aprovação").length,
      icon: ClipboardList,
      etapa: "Aguardando aprovação",
      cor: "bg-secondary",
    },
    {
      label: "Em manutenção",
      n: emManutencao.length,
      icon: Wrench,
      etapa: "Em manutenção",
      cor: "bg-secondary",
    },
    {
      label: prontas.length ? "Avisar para retirar" : "Para retirar",
      n: prontas.length,
      icon: PackageCheck,
      etapa: "Pronta",
      cor: "text-success bg-success/10",
    },
  ];
  const prioridade = ativas
    .sort(
      (a, b) =>
        (a.status === "Pronta" ? Infinity : Date.parse(a.prazo || "") || Infinity) -
        (b.status === "Pronta" ? Infinity : Date.parse(b.prazo || "") || Infinity),
    )
    .slice(0, 5);
  return (
    <AppShell
      title="Início"
      subtitle={hoje.toLocaleDateString("pt-BR", {
        weekday: "short",
        day: "numeric",
        month: "short",
      })}
    >
      <BuscaBalcao />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem] xl:gap-8 items-start mt-5">
        {ordens.length > 0 && (
          <aside className="xl:col-start-2 xl:row-start-1 min-w-0">
            <h2 className="text-lg font-bold mb-2">Hoje na oficina</h2>
            <div
              className="grid grid-cols-2 gap-x-5 max-[370px]:grid-cols-1 xl:grid-cols-1 border-y border-border"
              aria-label="Resumo da oficina"
            >
              {cards
                .filter((c) => c.n > 0 || ["Para hoje", "Pronta"].includes(c.etapa))
                .map((c) => (
                  <Link
                    key={c.etapa}
                    to="/ordens"
                    search={{ etapa: c.etapa }}
                    className="flex items-center gap-2 py-3 hover:bg-secondary xl:border-b xl:last:border-0"
                  >
                    <span className={"rounded-md p-1 shrink-0 " + c.cor}>
                      <c.icon size={17} />
                    </span>
                    <span className="text-sm font-semibold">{c.label}</span>
                    <strong className="ml-auto text-xl">{c.n}</strong>
                  </Link>
                ))}
            </div>
            <div className="mt-3 text-sm">
              <Pendencias />
            </div>
          </aside>
        )}
        <section
          className={
            "min-w-0 xl:row-start-1 xl:col-start-1 " + (!ordens.length ? "xl:col-span-2" : "")
          }
        >
          {!ordens.length && <Pendencias />}
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Na oficina ({ativas.length})</h2>
            <Link
              to="/ordens"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent hover:underline"
            >
              Buscar uma ordem <ChevronRight size={16} />
            </Link>
          </div>
          <div className="divide-y bg-card border rounded-lg overflow-hidden">
            {ativas.length === 0 ? (
              <div className="bg-card p-6 text-sm text-muted-foreground">
                <ClipboardList className="mb-3 h-9 w-9 text-muted-foreground/60" />
                <p className="font-semibold">Nenhuma máquina na oficina no momento.</p>
                <p className="mt-1 text-sm">Quando chegar uma máquina, toque em Nova entrada.</p>
              </div>
            ) : null}
            {prioridade.map((o) => (
              <Link
                key={o.id}
                to="/ordem/$id"
                params={{ id: o.id }}
                className="group block p-4 transition-colors hover:bg-secondary active:bg-secondary"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-foreground">{o.cliente}</p>
                    <p className="text-sm text-muted-foreground">
                      {o.tipoMaquina}
                      {o.marca ? ` · ${o.marca}` : ""} · {o.numero}
                    </p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                <p className="mt-1 break-words line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                  {o.problema}
                </p>
                {o.prazo ? (
                  <p
                    className={`mt-2 text-sm font-semibold ${atrasada(o) ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {atrasada(o) ? "Atrasada desde " : "Previsão: "}
                    {dataCurta(o.prazo)}
                  </p>
                ) : null}
              </Link>
            ))}
          </div>
          <details className="text-sm border-t mt-5 pt-2">
            <summary className="cursor-pointer font-bold text-accent py-2">
              Como fazer o primeiro atendimento?
            </summary>
            <ol className="list-decimal pl-5 space-y-2 mt-2 leading-relaxed">
              <li>
                Toque em <strong>Nova entrada</strong>. Informe o cliente, a máquina e o problema.
              </li>
              <li>
                Toque em <strong>Salvar entrada</strong>. A ordem de serviço (OS) ganha um número.
                Você já pode imprimir o comprovante.
              </li>
              <li>
                Em <strong>Ordens</strong>, busque pelo nome ou número. Atualize a etapa e inclua as
                peças e a mão de obra.
              </li>
              <li>
                Registre o pagamento depois de conferir o recebimento. Ao devolver a máquina, marque{" "}
                <strong>Entregue</strong>.
              </li>
            </ol>
          </details>
        </section>
      </div>
    </AppShell>
  );
}
