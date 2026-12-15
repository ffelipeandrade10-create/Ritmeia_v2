import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { lerEntrada, type Anexos } from "@/lib/entrada";
import { dataHora, type Ordem } from "@/lib/oficina-store";

export function ComprovanteEntrada({ ordem }: { ordem: Ordem }) {
  const [anexos, setAnexos] = useState<Anexos | null | undefined>();
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let ativo = true;
    lerEntrada(ordem.id).then(
      (v) => {
        if (ativo) setAnexos(v);
      },
      () => {
        if (ativo) setErro("Falha ao carregar acessórios e fotos.");
      },
    );
    return () => {
      ativo = false;
    };
  }, [ordem.id, tentativa]);
  return (
    <>
      {erro && (
        <p role="alert">
          {erro}{" "}
          <button
            type="button"
            onClick={() => {
              setErro("");
              setTentativa((n) => n + 1);
            }}
          >
            Tentar novamente
          </button>
        </p>
      )}
      <button
        type="button"
        disabled={anexos === undefined}
        onClick={() => window.print()}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 font-semibold print:hidden"
      >
        <Printer className="h-4 w-4" /> Imprimir comprovante de entrada
      </button>
      <style>{`@media print {
      body:has(#comprovante-entrada) :is(nav,aside,header) {display:none!important}
      body:has(#comprovante-entrada) main *:not(:has(#comprovante-entrada)):not(#comprovante-entrada):not(#comprovante-entrada *) {display:none!important}
      #comprovante-entrada {display:block!important;color:black;background:white;overflow-wrap:anywhere}
      #comprovante-entrada img {max-height:36mm;max-width:30%;object-fit:contain;break-inside:avoid}
    }`}</style>
      <article id="comprovante-entrada" className="rounded-xl border p-4">
        <div className="hidden print:block">
          <h1 className="text-xl font-bold">Comprovante de entrada — Ritmeia</h1>
          <p>Ordem: {ordem.numero}</p>
          <p>Entrada: {dataHora(ordem.criadaEm)}</p>
          <p>Cliente: {ordem.cliente}</p>
          <p>Telefone: {ordem.telefone || "Não informado"}</p>
          <p>
            Equipamento: {[ordem.tipoMaquina, ordem.marca, ordem.modelo].filter(Boolean).join(" ")}
          </p>
          <p>Número de série: {ordem.serie || "Não informado"}</p>
          <p>Problema relatado: {ordem.problema}</p>
          <p>Observações: {ordem.observacoes || "—"}</p>
          <p>
            Previsão:{" "}
            {ordem.prazo ? new Date(ordem.prazo).toLocaleDateString("pt-BR") : "A definir"}
          </p>
        </div>
        <p className="whitespace-pre-line">
          <strong>Acessórios entregues</strong> ·{" "}
          {anexos === undefined ? "Aguardando carregamento" : anexos?.acessorios || "Sem registro"}
        </p>
        {!!anexos?.fotos.length && (
          <div className="mt-2 flex gap-2">
            {anexos.fotos.map((src, i) => (
              <img
                key={i}
                src={src}
                alt={`Foto de entrada ${i + 1}`}
                className="w-1/4 rounded object-contain"
              />
            ))}
          </div>
        )}
        <div className="hidden print:block">
          <p className="mt-8">Assinatura do cliente: __________________________________</p>
          <p className="mt-8">Assinatura da oficina: __________________________________</p>
          <p className="mt-4 text-sm">
            Comprovante de entrada. Não é nota fiscal nem confirmação de pagamento.
          </p>
        </div>
      </article>
    </>
  );
}
