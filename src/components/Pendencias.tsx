import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { moeda, saldo, useOrdens } from "@/lib/oficina-store";
import { somarReais } from "@/lib/dinheiro";
export function Pendencias() {
  const ordens = useOrdens();
  const entregues = ordens.filter((o) => o.status === "Entregue" && saldo(o) > 0);
  const [baixo, contar] = useState(0);
  useEffect(() => {
    let ativo = true;
    async function consultar() {
      let n = 0;
      for (let inicio = 0; ativo; inicio += 500) {
        const { error, data } = await supabase
          .from("pecas_estoque")
          .select("id,saldo,minimo")
          .order("id")
          .range(inicio, inicio + 499);
        if (!ativo) return;
        if (error || !Array.isArray(data)) throw Error();
        n += data.filter((p) => p.saldo <= p.minimo).length;
        if (data.length < 500) {
          contar(n);
          return;
        }
      }
    }
    void consultar().catch(() => {
      if (ativo) contar(-1);
    });
    return () => {
      ativo = false;
    };
  }, [ordens]);
  if (!baixo && !entregues.length) return null;
  return (
    <div className="mb-3 divide-y rounded-xl bg-secondary px-4 font-semibold">
      {entregues.length > 0 && (
        <Link className="block py-3" to="/financeiro" hash="saldos">
          Entregues com saldo ({entregues.length}) · {moeda(somarReais(entregues.map(saldo)))} →
        </Link>
      )}
      {baixo !== 0 && (
        <Link className="block py-3" to="/estoque">
          {baixo < 0 ? "Estoque indisponível. Conferir" : "Repor estoque (" + baixo + ")"} →
        </Link>
      )}
    </div>
  );
}
