import { useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { separar } from "@/lib/fechamento";
import { moeda, type Ordem } from "@/lib/oficina-store";

export function EmissaoManual({ ordem }: { ordem: Ordem }) {
  const { servicos, pecas } = separar(ordem);
  const [aviso, avisar] = useState("");
  if (servicos <= 0) return null;
  const descricao = ordem.itens
    .filter((i) => i.tipo === "Mão de obra")
    .map((i) => i.descricao.trim())
    .filter(Boolean)
    .join(" · ");
  const valor = servicos.toFixed(2).replace(".", ",");
  async function copiar(texto: string, mensagem: string) {
    try {
      await navigator.clipboard.writeText(texto);
      avisar(mensagem);
    } catch {
      avisar("Selecione o texto do campo e use Copiar no aparelho.");
    }
  }
  return (
    <div className="space-y-3 rounded-xl border p-3">
      <h3 className="font-bold">Emitir NFS-e com Gov.br</h3>
      <p className="text-sm">
        Serviços · {moeda(servicos)}
        {pecas > 0 ? " · Peças à parte" : ""}
      </p>
      <label className="block text-sm font-semibold">
        Descrição dos serviços
        <textarea
          readOnly
          value={descricao}
          onFocus={(e) => e.currentTarget.select()}
          rows={2}
          className="block w-full rounded-lg bg-secondary p-2 text-base font-normal"
        />
      </label>
      <button
        type="button"
        disabled={!descricao}
        className="flex items-center gap-2 text-accent font-bold"
        onClick={() => copiar(descricao, "Descrição copiada.")}
      >
        <Copy size={16} />
        Copiar descrição
      </button>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-semibold min-w-0 flex-1">
          Valor (R$)
          <input
            readOnly
            className="block bg-secondary rounded-lg p-2 w-full text-base"
            onFocus={(e) => e.currentTarget.select()}
            value={valor}
          />
        </label>
        <button
          type="button"
          className="flex gap-2 items-center text-accent font-bold"
          onClick={() => copiar(valor, "Valor dos serviços copiado.")}
        >
          <Copy size={16} />
          Copiar valor
        </button>
      </div>
      <p className="text-sm" role="status">
        {aviso}
      </p>
      <p className="text-sm">
        O portal oficial abre em outra aba. Entre com Gov.br, verifique se já existe nota para este
        serviço e confira os dados antes de emitir. Nunca emita uma nota real com dados de teste.
      </p>
      <a
        href="https://www.nfse.gov.br/EmissorNacional/"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 p-3 bg-primary text-primary-foreground font-bold rounded-xl"
      >
        Abrir emissor nacional <ExternalLink size={16} />
      </a>
      <p className="text-sm text-muted-foreground">
        A emissão é manual. O Ritmeia não envia dados ao portal nem registra automaticamente a nota
        emitida lá.
      </p>
    </div>
  );
}
