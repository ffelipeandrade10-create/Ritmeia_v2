import { useState, useEffect } from "react";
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
  Boxes,
  UsersRound,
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
  const [simples, mudar] = useState(true);
  useEffect(() => {
    try {
      mudar(localStorage.getItem("ritmeia-painel") !== "completo");
    } catch {
      /* preferência opcional */
    }
  }, []);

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
        weekday: "long",
        day: "numeric",
        month: "long",
      })}
    >
      <section className="mb-4">
        <BuscaBalcao />
        <label className="inline-flex min-h-11 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            className="size-5 accent-current"
            checked={simples}
            onChange={(e) => {
              mudar(e.target.checked);
              try {
                localStorage.setItem("ritmeia-painel", e.target.checked ? "simples" : "completo");
              } catch {
                /* preferência opcional */
              }
            }}
          />
          Modo simples
        </label>
        <Pendencias />
        <div className="flex flex-wrap gap-x-5 mt-2 text-sm font-semibold md:hidden">
          <Link to="/estoque" className="inline-flex items-center min-h-11 gap-2">
            <Boxes size={18} />
            Estoque e custos
          </Link>
          <Link to="/equipe" className="inline-flex items-center min-h-11 gap-2">
            <UsersRound size={18} />
            Equipe
          </Link>
        </div>
        <details open={ordens.length === 0} className="text-sm border-l-2 border-accent pl-3 my-2">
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

      {ordens.length > 0 && (
        <>
          <h2 className="mb-3 font-bold text-lg">Hoje na oficina</h2>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5" aria-label="Resumo da oficina">
            {cards
              .filter((c) => !simples || c.n > 0 || ["Para hoje", "Pronta"].includes(c.etapa))
              .map((c) => (
                <Link
                  key={c.etapa}
                  to="/ordens"
                  search={{ etapa: c.etapa }}
                  className="block rounded-xl border bg-card p-3 hover:bg-secondary"
                >
                  <div className="flex items-center gap-2">
                    <span className={"rounded-xl p-2 " + c.cor}>
                      <c.icon size={18} />
                    </span>
                    <strong className="text-2xl">{c.n}</strong>
                    <ChevronRight
                      size={16}
                      className="ml-auto hidden lg:block text-muted-foreground"
                    />
                  </div>
                  <p className="sm:mt-2 text-sm font-semibold">{c.label}</p>
                </Link>
              ))}
          </div>
        </>
      )}
      <div className="mb-3 mt-8 flex items-center justify-between gap-3">
        <div>
          <h2 className="mt-1 text-lg font-extrabold tracking-tight text-foreground">
            Na oficina ({ativas.length})
          </h2>
        </div>
        <Link
          to="/ordens"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-bold text-accent hover:bg-secondary"
        >
          Ver todas <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="divide-y bg-card border rounded-lg overflow-hidden">
        {ativas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-7 text-sm text-muted-foreground">
            <ClipboardList className="mb-3 h-9 w-9 text-muted-foreground/60" />
            <p className="font-semibold">Nenhuma máquina na oficina no momento.</p>
            <p className="mt-1 text-xs">Quando chegar uma máquina, toque em Nova entrada.</p>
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
                <p className="truncate text-base font-bold text-foreground">{o.cliente}</p>
                <p className="truncate text-sm text-muted-foreground">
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
                className={`mt-2 text-xs font-semibold ${atrasada(o) ? "text-destructive" : "text-muted-foreground"}`}
              >
                {atrasada(o) ? "Atrasada desde " : "Previsão: "}
                {dataCurta(o.prazo)}
              </p>
            ) : null}
          </Link>
        ))}
      </div>
    </AppShell>
  );
}
