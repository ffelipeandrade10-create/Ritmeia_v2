import { createPortal, flushSync } from "react-dom";
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fotoDeEntrada, lerEntrada, type Anexos } from "@/lib/entrada";
import { dataHora, type Ordem } from "@/lib/oficina-store";

export function ComprovanteEntrada({ ordem }: { ordem: Ordem }) {
  const [etiqueta, mostrar] = useState(false);
  const [anexos, setAnexos] = useState<Anexos | null | undefined>();
  const [erro, setErro] = useState("");
  const [extras, definir] = useState<(Anexos & { id: string; criado_em: string })[]>([]);
  const [ocupado, bloquear] = useState(false);
  const [falha, avisar] = useState("");
  const [pedido, renovar] = useState(() => crypto.randomUUID());
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let ativo = true;
    Promise.all([
      lerEntrada(ordem.id),
      supabase.from("entrada_complementos").select("*").eq("ordem_id", ordem.id).order("criado_em"),
    ]).then(
      ([v, r]) => {
        if (ativo) {
          setAnexos(v);
          if (r.error) setErro("Complementos indisponíveis.");
          else definir(Array.isArray(r.data) ? r.data : []);
        }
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
        disabled={anexos === undefined && !erro}
        onClick={() => window.print()}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 font-semibold print:hidden"
      >
        <Printer className="h-4 w-4" />{" "}
        {erro ? "Imprimir sem os anexos indisponíveis" : "Imprimir comprovante de entrada"}
      </button>
      <button
        type="button"
        className="min-h-12 rounded-xl border px-4 font-semibold print:hidden"
        onClick={() => {
          flushSync(() => mostrar(true));
          document.body.setAttribute("data-etiqueta", "");
          try {
            window.print();
          } finally {
            document.body.removeAttribute("data-etiqueta");
            mostrar(false);
          }
        }}
      >
        Imprimir etiqueta
      </button>
      {etiqueta &&
        createPortal(
          <div id="etiqueta-maquina" className="hidden">
            <strong style={{ fontSize: "22pt" }}>{ordem.numero}</strong>
            <p>{[ordem.tipoMaquina, ordem.marca, ordem.modelo].filter(Boolean).join(" ")}</p>
            {ordem.serie && <p>Série {ordem.serie}</p>}
            <p>Entrada em {dataHora(ordem.criadaEm)}</p>
          </div>,
          document.body,
        )}
      <style>{`@media print {body[data-etiqueta]>:not(#etiqueta-maquina){display:none!important}body[data-etiqueta]>#etiqueta-maquina{display:block!important;overflow-wrap:anywhere;color:black;background:white;width:72mm;max-width:100%;padding:3mm;border:1px dashed black;break-inside:avoid}}`}</style>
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
          {anexos === undefined
            ? erro
              ? "Não foi possível consultar"
              : "Aguardando carregamento"
            : anexos?.acessorios || "Sem registro"}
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
        {erro && <p>Comprovante parcial. Anexos indisponíveis.</p>}
        {extras.map((e) => (
          <div key={e.id} className="border-t mt-3 pt-2">
            <strong>Complemento de {dataHora(e.criado_em)}</strong>
            <p>{e.acessorios}</p>
            <div className="flex gap-2">
              {e.fotos.map((src, i) => (
                <img
                  src={src}
                  key={i}
                  alt={"Foto complementar " + (i + 1)}
                  className="w-1/4 object-contain"
                />
              ))}
            </div>
          </div>
        ))}
        <div className="hidden print:block">
          <p className="mt-8">Assinatura do cliente: __________________________________</p>
          <p className="mt-8">Assinatura da oficina: __________________________________</p>
          <p className="mt-4 text-sm">
            Comprovante de entrada. Não é nota fiscal nem confirmação de pagamento.
          </p>
          <p className="text-xs mt-2">
            A oficina usa seus dados para acompanhar o serviço e o pagamento. Para consultar,
            corrigir ou solicitar exclusão, procure a oficina pelo contato do atendimento.
          </p>
        </div>
      </article>
      {ordem.status !== "Entregue" && (
        <details className="print:hidden">
          <summary className="font-semibold cursor-pointer py-2">
            Complementar fotos ou acessórios
          </summary>
          <form
            className="grid gap-3 rounded-xl border p-3"
            onChange={() => renovar(crypto.randomUUID())}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const dados = new FormData(form);
              const acessorios = String(dados.get("acessorios") || "").trim();
              const arquivos = dados
                .getAll("fotos")
                .filter((a): a is File => a instanceof File && a.size > 0);
              if (arquivos.length > 3 || (!acessorios && !arquivos.length)) {
                avisar("Informe um acessório ou até três fotos.");
                return;
              }
              bloquear(true);
              avisar("");
              try {
                const fotos: string[] = [];
                for (const a of arquivos) fotos.push(await fotoDeEntrada(a));
                const r = await supabase
                  .from("entrada_complementos")
                  .insert({ id: pedido, ordem_id: ordem.id, acessorios, fotos });
                if (r.error && r.error.code !== "23505")
                  throw Error("Falha ao salvar. Confira a conexão e tente novamente.");
                form.reset();
                renovar(crypto.randomUUID());
                setErro("");
                setTentativa((v) => v + 1);
                avisar("Complemento salvo.");
              } catch (err) {
                avisar(err instanceof Error ? err.message : "Confira os arquivos.");
              } finally {
                bloquear(false);
              }
            }}
          >
            <label>
              Acessórios adicionais
              <textarea
                className="block w-full rounded border p-2"
                name="acessorios"
                disabled={ocupado}
                maxLength={1500}
              />
            </label>
            <label>
              Fotos adicionais
              <input
                name="fotos"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                disabled={ocupado}
                className="block w-full"
              />
            </label>
            <button className="bg-primary rounded-xl text-primary-foreground" disabled={ocupado}>
              Salvar complemento
            </button>
            <p role="status">{falha}</p>
          </form>
        </details>
      )}
    </>
  );
}
