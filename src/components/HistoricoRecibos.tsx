import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { moeda, usuarioDaOficina } from "@/lib/oficina-store";
export type LinhaRecibo = {
  ordem: string;
  numero: string;
  valor: number;
  emitido: string;
  invalidado: string | null;
};
export function HistoricoRecibos() {
  const [dados, mostrar] = useState<LinhaRecibo[]>([]),
    [msg, avisar] = useState(""),
    [busca, filtrar] = useState("");
  async function carregar() {
    const id = usuarioDaOficina();
    mostrar([]);
    avisar("Consultando recibos…");
    try {
      const { data, error } = await supabase.rpc("ritmeia_recibos");
      if (error || !Array.isArray(data) || !id || usuarioDaOficina() !== id) throw Error();
      mostrar(data);
      avisar(data.length ? "" : "Nenhum recibo registrado.");
    } catch {
      avisar("Falha ao carregar. Feche e abra o histórico para tentar novamente.");
    }
  }
  const lista = dados.filter((r) => r.numero.toLowerCase().includes(busca.trim().toLowerCase()));
  return (
    <details
      className="mb-4 rounded-xl bg-card px-4 border"
      onToggle={(e) => {
        if (e.currentTarget.open) void carregar();
      }}
    >
      <summary className="py-3 cursor-pointer font-bold">Histórico de recibos</summary>
      {msg && (
        <p role="status" className="pb-3">
          {msg}
        </p>
      )}
      {dados.length > 0 && (
        <>
          <input
            type="search"
            aria-label="Buscar recibo"
            placeholder="Número do recibo ou da OS"
            className="p-3 rounded-xl border w-full mb-3"
            value={busca}
            onChange={(e) => filtrar(e.target.value)}
          />
          <div className="max-h-80 overflow-y-auto">
            {!lista.length && <p>Nenhum resultado.</p>}
            {lista.map((r) => (
              <div key={r.numero} className="py-3 border-t">
                <strong>
                  {r.numero} · {moeda(r.valor)}
                </strong>
                <p className="text-sm">
                  {new Date(r.emitido).toLocaleDateString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}{" "}
                  · {r.invalidado ? "Invalidado" : "Vigente"}
                </p>
                {!r.invalidado && (
                  <Link
                    to="/ordem/$id"
                    params={{ id: r.ordem }}
                    hash="documentos"
                    className="inline-block py-3 text-accent font-bold"
                  >
                    Abrir recibo
                  </Link>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </details>
  );
}
