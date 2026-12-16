import { useState } from "react";
import { Copy, ExternalLink, Building2, ChevronDown } from "lucide-react";
import { separar } from "@/lib/fechamento";
import { moeda, type Ordem } from "@/lib/oficina-store";
import { useCliente } from "@/lib/clientes-store";
import { formatarCnpj } from "@/lib/recibo";

export function EmissaoManual({ ordem }: { ordem: Ordem }) {
  const cliente = useCliente(ordem.clienteId ?? "");
  const { servicos } = separar(ordem);
  if (servicos <= 0) return null;
  const documento = cliente?.documento ?? "";
  const salvo = documento.replace(/[./\s-]/g, "").length === 14 ? documento : "";
  return (
    <Guia
      key={JSON.stringify([ordem.id, ordem.clienteId, salvo, ordem.itens])}
      ordem={ordem}
      salvo={salvo}
      nome={cliente?.nome || ordem.cliente}
    />
  );
}

function Guia({ ordem, salvo, nome }: { ordem: Ordem; salvo: string; nome: string }) {
  const { servicos, pecas } = separar(ordem);
  const [entrada, digitar] = useState(() => formatarCnpj(salvo) || salvo);
  const [aviso, avisar] = useState({ campo: "", texto: "" });
  const cnpj = formatarCnpj(entrada);
  const descricao = ordem.itens
    .filter((i) => i.tipo === "Mão de obra")
    .map((i) => i.descricao.trim())
    .filter(Boolean)
    .join(" · ");
  const valor = servicos.toFixed(2).replace(".", ",");
  async function copiar(campo: string, texto: string, mensagem: string) {
    try {
      await navigator.clipboard.writeText(texto);
      avisar({ campo, texto: mensagem });
    } catch {
      avisar({ campo, texto: "Toque no campo e use Copiar no aparelho." });
    }
  }
  const avisoDe = (campo: string) =>
    aviso.campo === campo ? (
      <p role="status" className="text-sm font-medium text-accent">
        {aviso.texto}
      </p>
    ) : null;
  const botao =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 font-bold border bg-card text-accent disabled:opacity-50";
  const numero =
    "inline-grid place-items-center w-7 h-7 mr-2 rounded-full bg-primary text-primary-foreground text-sm";
  return (
    <details className="group rounded-2xl border border-accent/40 bg-card px-4 scroll-mt-24 [overflow-wrap:anywhere]">
      <summary className="flex cursor-pointer items-center gap-3 py-4 font-bold list-none">
        <Building2 aria-hidden size={22} className="shrink-0 text-accent" />
        <span className="flex-1">
          Nota de serviço para empresa
          <span className="block text-sm font-normal text-muted-foreground">
            Guia do MEI · {moeda(servicos)} em serviços
          </span>
        </span>
        <ChevronDown aria-hidden className="shrink-0 group-open:rotate-180" size={20} />
      </summary>
      <div className="space-y-4 pb-4">
        <p className="text-sm">
          Abra o portal em outra aba, entre com Gov.br e escolha{" "}
          <strong>Emissão Simplificada</strong>. Volte aqui para copiar cada campo.
        </p>
        <a
          href="https://www.nfse.gov.br/EmissorNacional/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 p-3 bg-primary text-primary-foreground font-bold rounded-xl"
        >
          Abrir emissor nacional <ExternalLink size={16} />
        </a>
        <details className="rounded-xl bg-secondary px-3 text-sm">
          <summary className="py-3 font-bold cursor-pointer">
            Primeira vez ou serviço fora da lista?
          </summary>
          <ol className="list-decimal pl-5 pb-3 space-y-2">
            <li>
              No portal, entre em <strong>Configurações</strong> e confira o valor aproximado dos
              tributos com o contador.
            </li>
            <li>
              Em <strong>Serviços Favoritos</strong>, cadastre o serviço com o código e a descrição
              corretos. Escolha um apelido fácil de reconhecer.
            </li>
            <li>
              Nas próximas notas, selecione esse favorito. Use a emissão completa se a simplificada
              não atender ao serviço.
            </li>
          </ol>
        </details>
        <div className="space-y-2">
          <h3 className="font-bold">
            <span className={numero}>1</span>Quem contratou?
          </h3>
          <p>{nome}</p>
          <label className="block text-sm font-semibold">
            CNPJ da empresa cliente
            <input
              autoComplete="off"
              value={entrada}
              onChange={(e) => {
                digitar(e.target.value);
                avisar({ campo: "", texto: "" });
              }}
              onFocus={(e) => e.currentTarget.select()}
              maxLength={18}
              placeholder="00.000.000/0000-00"
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-base font-normal uppercase"
            />
          </label>
          {entrada && !cnpj && (
            <p className="text-destructive text-sm" role="alert">
              Confira os 14 caracteres e os dígitos do CNPJ.
            </p>
          )}
          <p className="text-sm">
            {salvo && cnpj && cnpj === formatarCnpj(salvo)
              ? "Do cadastro do cliente. "
              : "O que digitar aqui fica só nesta tela. "}
            Confira a razão social que o portal mostrar.
          </p>
          <button
            type="button"
            className={botao}
            disabled={!cnpj}
            onClick={() =>
              cnpj &&
              copiar(
                "cnpj",
                cnpj.replace(/[^A-Z0-9]/g, ""),
                "CNPJ copiado. Cole em CPF/CNPJ do Cliente.",
              )
            }
          >
            <Copy size={16} />
            Copiar CNPJ
          </button>
          {avisoDe("cnpj")}
        </div>
        <div className="space-y-2 border-t pt-3">
          <h3 className="font-bold">
            <span className={numero}>2</span>Qual foi o serviço?
          </h3>
          <p className="text-sm">
            Em <strong>Serviço prestado</strong>, escolha o favorito que corresponde ao trabalho
            abaixo.
          </p>
          <textarea
            aria-label="Descrição dos serviços"
            readOnly
            value={descricao}
            onFocus={(e) => e.currentTarget.select()}
            rows={2}
            className="block w-full rounded-lg bg-secondary p-2 text-base"
          />
          <button
            type="button"
            disabled={!descricao}
            className="flex items-center gap-2 text-accent font-semibold text-sm"
            onClick={() => copiar("descricao", descricao, "Descrição copiada.")}
          >
            <Copy size={15} />
            Copiar descrição
          </button>
          {avisoDe("descricao")}
        </div>
        <div className="space-y-2 border-t pt-3">
          <h3 className="font-bold">
            <span className={numero}>3</span>Qual o valor?
          </h3>
          <p className="font-bold">Serviços · {moeda(servicos)}</p>
          {pecas > 0 && (
            <p className="text-sm">Os {moeda(pecas)} de peças ficaram fora deste valor.</p>
          )}
          <div className="flex gap-2">
            <input
              aria-label="Valor do serviço prestado"
              readOnly
              className="block min-w-0 flex-1 bg-secondary rounded-lg p-2 text-base"
              onFocus={(e) => e.currentTarget.select()}
              value={valor}
            />
            <button
              type="button"
              className={botao}
              onClick={() => copiar("valor", valor, "Valor dos serviços copiado.")}
            >
              <Copy size={16} />
              Copiar valor
            </button>
          </div>
          {avisoDe("valor")}
        </div>
        <p className="rounded-xl bg-secondary p-3 text-sm">
          <strong>Antes de emitir no portal</strong>, confira empresa, serviço e valor. Veja se já
          existe nota para essa ordem. Após a emissão, baixe o PDF e o XML no portal.
        </p>
        <p className="text-sm text-muted-foreground">
          O Ritmeia não transmite nem confirma a emissão. Nunca emita no portal real com dados de
          teste.
        </p>
      </div>
    </details>
  );
}
