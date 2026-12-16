import { useState, useEffect } from "react";
import { listarDocumentosDaOrdem, prepararNfse, type DocumentoFiscal } from "@/lib/nfse-store";
import { carregarNfseReadiness, emitirNfseRemota, type NfseReadiness } from "@/lib/nfse-client";
import { moeda, type Ordem } from "@/lib/oficina-store";
import { baixar, separar } from "@/lib/fechamento";

function Documento({ d }: { d: DocumentoFiscal }) {
  const oficial = d.ambiente === "producao";
  const emitida = d.status === "emitido";
  const [orientar, mostrar] = useState(false);
  const [msg, avisar] = useState("");
  const pdf =
    d.pdf_url && /^https:\/\/(?:www\.)?nfse\.gov\.br\//i.test(d.pdf_url) ? d.pdf_url : null;
  return (
    <li className="space-y-2 py-3">
      <p className="font-bold">
        {oficial ? "Produção" : "Teste"} · {d.numero_nfse ? "NFS-e " + d.numero_nfse : "Serviço"} ·{" "}
        {moeda(Number(d.valor_servicos))}
      </p>
      <p>
        {new Date(d.emitido_em || d.criado_em).toLocaleDateString("pt-BR", {
          timeZone: "America/Sao_Paulo",
        })}{" "}
        · {d.status === "cancelado" && !d.emitido_em ? "rascunho substituído" : d.status}
      </p>
      {d.chave_acesso && <p className="break-all">Chave de acesso: {d.chave_acesso}</p>}
      {(emitida || d.emitido_em) && (
        <div className="flex flex-wrap items-center gap-3 text-accent font-bold">
          {d.xml_nfse && (
            <button
              onClick={() =>
                baixar(
                  (oficial ? "NFSe-" : "TESTE-NFSe-") + d.id + ".xml",
                  new Blob([d.xml_nfse!], { type: "application/xml" }),
                )
              }
            >
              Baixar XML
            </button>
          )}
          {pdf ? (
            <a href={pdf} rel="noreferrer" target="_blank">
              Abrir PDF do emissor
            </a>
          ) : oficial && d.chave_acesso ? (
            <a href="https://www.nfse.gov.br/consultapublica" target="_blank" rel="noreferrer">
              Consultar DANFSe no portal
            </a>
          ) : null}
          {emitida && <button onClick={() => mostrar(!orientar)}>Como cancelar</button>}
        </div>
      )}
      {orientar && (
        <div className="text-sm space-y-2">
          <p>
            O estorno no caixa não cancela a nota. Confirme o prazo e o motivo com o contador.
            Solicite o cancelamento no emissor de origem e guarde o protocolo. Este painel não
            transmite o pedido nem confirma cancelamentos externos.
          </p>
          {oficial && d.provedor === "nacional" && (
            <a
              className="underline"
              href="https://www.nfse.gov.br/EmissorNacional/"
              target="_blank"
              rel="noreferrer"
            >
              Abrir emissor nacional
            </a>
          )}
          <button
            className="block font-semibold"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  [oficial ? "NFS-e" : "Teste NFS-e", d.numero_nfse, d.chave_acesso, d.protocolo]
                    .filter(Boolean)
                    .join(" · "),
                );
                avisar("Referências copiadas.");
              } catch {
                avisar("Copie os dados acima manualmente.");
              }
            }}
          >
            Copiar referências
          </button>
          {msg}
        </div>
      )}
    </li>
  );
}
export function NfsePreparation({ ordem }: { ordem: Ordem }) {
  const [docs, guardar] = useState<DocumentoFiscal[]>([]);
  const [config, definir] = useState<NfseReadiness | null>(null);
  const [estado, mudar] = useState<"lendo" | "ok" | "erro">("lendo");
  const [erro, avisar] = useState("");
  const [ocupado, ocupar] = useState(false);
  const [versao, atualizar] = useState(0);
  useEffect(() => {
    let ativo = true;
    mudar("lendo");
    void Promise.all([listarDocumentosDaOrdem(ordem.id), carregarNfseReadiness().catch(() => null)])
      .then(([lista, c]) => {
        if (ativo) {
          guardar(lista);
          definir(c);
          mudar("ok");
        }
      })
      .catch(() => {
        if (ativo) mudar("erro");
      });
    return () => {
      ativo = false;
    };
  }, [ordem.id, versao]);
  const atual = docs.find((d) => d.status !== "cancelado" && d.ambiente === "homologacao");
  const diferente = atual && atual.ordem_revisao !== ordem.revisao;
  const finalizada = ["Pronta", "Entregue"].includes(ordem.status);
  const pronto = finalizada && config?.ready && config.ambiente === "homologacao";
  const bloqueado = docs.some(
    (d) => d.status === "emitido" || (d.status === "enviando" && d.id !== atual?.id),
  );
  const consulta = atual?.status === "enviando" || atual?.erro_codigo === "NETWORK";
  async function agir(enviar: boolean) {
    if (ocupado || bloqueado || estado !== "ok") return;
    if (
      enviar &&
      (!pronto ||
        !atual ||
        (diferente && !consulta) ||
        !window.confirm(
          consulta
            ? "Consultar a tentativa anterior sem retransmitir?"
            : "Transmitir uma NFS-e de teste de " +
                moeda(atual.valor_servicos) +
                "? As peças ficam fora desta transmissão.",
        ))
    )
      return;
    ocupar(true);
    avisar("");
    try {
      if (enviar && atual) await emitirNfseRemota(atual.id);
      else await prepararNfse(ordem.id, crypto.randomUUID());
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Confira o histórico antes de tentar de novo.");
    } finally {
      mudar("lendo");
      atualizar((n) => n + 1);
      ocupar(false);
    }
  }
  return (
    <section className="space-y-2 text-sm">
      <h3 className="font-bold">NFS-e</h3>
      {estado === "lendo" ? (
        <p role="status">Consultando histórico…</p>
      ) : estado === "erro" ? (
        <p role="alert">Histórico indisponível. Emissão bloqueada.</p>
      ) : (
        <>
          {separar(ordem).servicos > 0 && (
            <>
              {atual && ["rascunho", "pronto"].includes(atual.status) && (
                <div className="rounded-lg bg-secondary p-3">
                  <strong>Rascunho fiscal preparado · Homologação</strong>
                  <p>Serviços: {moeda(Number(atual.valor_servicos))}</p>
                  <p>Peças separadas: {moeda(Number(atual.valor_pecas))}</p>
                  {diferente && <p>A OS mudou depois que este rascunho foi preparado.</p>}
                </div>
              )}
              {!finalizada ? (
                <p>
                  A transmissão de teste só fica disponível após a conclusão e a configuração do
                  emissor. Use dados fictícios.
                </p>
              ) : (
                !pronto && (
                  <p>
                    Transmissão automática pelo Ritmeia desativada. Faltam a validação fiscal da
                    oficina e a configuração do emissor. Use apenas cadastros fictícios para testar
                    o rascunho.
                  </p>
                )
              )}
              {bloqueado ? (
                <p>
                  Já existe uma nota emitida ou em processamento. Confira o histórico antes de
                  continuar.
                </p>
              ) : !atual || (diferente && !consulta) ? (
                atual?.tentativas ? (
                  <p>
                    Já houve uma tentativa com outra versão da ordem. Consulte o emissor antes de
                    alterar o documento.
                  </p>
                ) : (
                  <button
                    className="rounded-lg border font-bold w-full"
                    disabled={ocupado}
                    onClick={() => agir(false)}
                  >
                    {atual
                      ? "Atualizar rascunho fiscal"
                      : finalizada
                        ? "Salvar rascunho de NFS-e"
                        : "Preparar NFS-e"}
                  </button>
                )
              ) : (
                <button
                  disabled={!pronto || ocupado}
                  className="w-full font-bold rounded-lg border disabled:opacity-60"
                  onClick={() => agir(true)}
                >
                  {consulta ? "Consultar tentativa anterior" : "Emitir NFS-e de teste"}
                </button>
              )}
            </>
          )}
          {docs.length > 0 && (
            <>
              <h3 className="font-bold">Histórico de NFS-e</h3>
              <ul className="divide-y">
                {docs.map((d) => (
                  <Documento key={d.id} d={d} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
      <button
        disabled={ocupado || estado === "lendo"}
        onClick={() => {
          avisar("");
          atualizar((n) => n + 1);
        }}
        className="text-accent font-bold"
      >
        Atualizar histórico fiscal
      </button>
    </section>
  );
}
