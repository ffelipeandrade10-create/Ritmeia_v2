import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { RitmeiaBrand } from "./RitmeiaBrand";
export type Consulta =
  | { valido: false }
  | { valido: true; emissor: string; numero: string; valor: number; emitido: string };
export function ValidarRecibo({ chave }: { chave: string }) {
  const [estado, exibir] = useState<Consulta | "erro" | "carregando" | "ausente">("carregando");
  const [rodada, repetir] = useState(0);
  useEffect(() => {
    let ativo = true;
    async function verificar() {
      if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(chave)) return exibir("ausente");
      exibir("carregando");
      try {
        const { data, error } = await supabase.rpc("ritmeia_verificar_recibo", { p_chave: chave });
        if (error) throw error;
        if (ativo) exibir(data ?? "ausente");
      } catch {
        if (ativo) exibir("erro");
      }
    }
    void verificar();
    return () => {
      ativo = false;
    };
  }, [chave, rodada]);
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <RitmeiaBrand />
      <section
        className="mt-6 rounded-xl bg-card p-6 border space-y-4 [overflow-wrap:anywhere]"
        aria-live="polite"
      >
        {estado === "carregando" ? (
          <p>Conferindo recibo…</p>
        ) : estado === "erro" ? (
          <>
            <p>Não foi possível consultar agora.</p>
            <button className="font-bold min-h-12" onClick={() => repetir((n) => n + 1)}>
              Tentar novamente
            </button>
          </>
        ) : estado === "ausente" ? (
          <h1>Recibo não encontrado. Confira o link com a oficina.</h1>
        ) : !estado.valido ? (
          <h1>Recibo invalidado. Peça uma nova via à oficina.</h1>
        ) : (
          <>
            <h1 className="text-xl font-bold">Recibo vigente</h1>
            <p>{estado.emissor}</p>
            <p className="font-bold text-3xl">
              {estado.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
            </p>
            <p>
              {estado.numero} ·{" "}
              {new Date(estado.emitido).toLocaleDateString("pt-BR", {
                timeZone: "America/Sao_Paulo",
              })}
            </p>
            <p>Compare esses quatro dados com o recibo. Se houver diferença, consulte a oficina.</p>
          </>
        )}
        <p className="border-t pt-3 text-sm">Comprovante de pagamento sem valor fiscal.</p>
      </section>
    </main>
  );
}
