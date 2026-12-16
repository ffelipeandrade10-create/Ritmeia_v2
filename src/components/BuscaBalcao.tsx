import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Search, Plus, ArrowRight } from "lucide-react";
import { useOrdens } from "@/lib/oficina-store";
import { useClientes, useEquipamentos } from "@/lib/clientes-store";
import { filtroDeBuscaOrdem, normalizar, numeroBusca } from "@/lib/busca-ordem";

export function BuscaBalcao() {
  const [busca, digitar] = useState("");
  const termo = normalizar(busca);
  const ordens = useOrdens(),
    clientes = useClientes(),
    maquinas = useEquipamentos();
  const filtro = filtroDeBuscaOrdem(termo);
  const numero = numeroBusca(termo);
  const lista = termo ? ordens.filter(filtro) : [];
  if (numero)
    lista.sort(
      (a, b) => Number(numeroBusca(b.numero) === numero) - Number(numeroBusca(a.numero) === numero),
    );
  lista.splice(5);
  const ids = new Set(
    termo
      ? maquinas
          .filter((m) =>
            normalizar([m.tipo, m.apelido, m.marca, m.modelo, m.serie].join(" ")).includes(termo),
          )
          .map((m) => m.clienteId)
      : [],
  );
  const digitos = /^[+()0-9 .-]*$/.test(termo) ? termo.replace(/\D/g, "") : "";
  const pessoas = termo
    ? clientes
        .filter(
          (c) =>
            ids.has(c.id) ||
            normalizar(c.nome).includes(termo) ||
            (digitos && c.telefone?.replace(/\D/g, "").includes(digitos)),
        )
        .slice(0, 4)
    : [];
  return (
    <div className="mb-3">
      <div className="flex flex-col-reverse sm:flex-row gap-3">
        <label className="flex flex-1 items-center gap-3 px-3 bg-card border border-input rounded-lg min-w-0 focus-within:ring-2 ring-accent">
          <Search className="shrink-0 text-muted-foreground" size={20} />
          <input
            type="search"
            aria-label="Busca geral"
            placeholder="Nome, telefone, máquina ou OS"
            className="min-h-12 w-full focus-visible:outline-none"
            value={busca}
            onChange={(e) => digitar(e.target.value)}
          />
        </label>
        <Link
          to="/nova"
          className="inline-flex items-center justify-center gap-2 min-h-14 text-lg px-6 rounded-lg bg-accent text-accent-foreground font-bold"
        >
          <Plus size={20} />
          Nova entrada
        </Link>
      </div>
      {termo && (
        <div className="bg-card border divide-y rounded-lg mt-2" aria-label="Resultados da busca">
          {lista.map((o) => (
            <Link
              className="block p-3 hover:bg-secondary"
              key={o.id}
              to="/ordem/$id"
              params={{ id: o.id }}
            >
              <strong>
                {o.numero} · {o.cliente}
              </strong>
              <p className="text-sm">
                {o.tipoMaquina} · {o.status}
              </p>
            </Link>
          ))}
          {pessoas.map((c) => (
            <Link
              className="block p-3 hover:bg-secondary"
              key={c.id}
              to="/cliente/$id"
              params={{ id: c.id }}
            >
              Ficha de {c.nome} · {c.telefone || "sem telefone"}
            </Link>
          ))}
          {!pessoas.length && !lista.length && (
            <p role="status" className="p-3">
              Nenhum resultado. Tente parte do nome ou do número.
            </p>
          )}
        </div>
      )}
      <Link
        to="/ordens"
        className="inline-flex items-center gap-1 min-h-11 font-semibold text-sm text-accent"
      >
        Buscar uma ordem
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}
