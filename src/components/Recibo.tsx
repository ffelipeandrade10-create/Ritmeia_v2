import type { Registro } from "@/lib/pdf-recibo";
import qrcode from "qrcode-generator";
import { nomeDaEmpresa, multi } from "@/lib/empresa";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { linkWhatsApp } from "@/lib/whatsapp";
import { ReceiptText, Printer, Copy, MessageCircle } from "lucide-react";
import { usuarioDaOficina, moeda, total, type Ordem, conferirRecibo } from "@/lib/oficina-store";
import { fotoDeEntrada } from "@/lib/entrada";
import { supabase } from "@/integrations/supabase/client";
import { textoGarantia, formatarCnpj, quitada } from "@/lib/recibo";

const inicial = {
  nome: "",
  cnpj: "",
  local: "São Lourenço – MG",
  endereco: "",
  contato: "",
  logo: "",
};
type Perfil = typeof inicial;
function ler(chave: string) {
  try {
    const p = JSON.parse(localStorage.getItem(chave) ?? "null") as Perfil | null;
    if (
      p &&
      typeof p.nome === "string" &&
      typeof p.local === "string" &&
      typeof p.cnpj === "string" &&
      typeof p.logo === "string" &&
      (!p.logo || p.logo.startsWith("data:image/jpeg;base64,"))
    )
      return { ...p, endereco: p.endereco || "", contato: p.contato || "" };
  } catch {
    /* navegador sem armazenamento */
  }
  return multi ? { ...inicial, nome: nomeDaEmpresa(), local: "" } : inicial;
}
const campo = "w-full rounded-lg p-2 border bg-card text-base";
export function Recibo({ ordem: o }: { ordem: Ordem }) {
  const conta = usuarioDaOficina();
  return conta ? <Painel key={conta} chave={"ritmeia-oficina-v1:" + conta} o={o} /> : null;
}
function Painel({ chave, o }: { chave: string; o: Ordem }) {
  const [perfil, salvar] = useState(() => ler(chave));
  const [edicao, editar] = useState(perfil);
  const [config, configurar] = useState(!perfil.nome);
  const [erro, avisar] = useState("");
  const [ocupado, ocupar] = useState(false);
  const ref = useRef<HTMLDetailsElement>(null);
  const pronto = quitada(o);
  const conta = usuarioDaOficina();
  const [versao, definir] = useState<number | null>(null);
  const [falha, falhou] = useState(false);
  const [tentativa, repetir] = useState(0);
  useEffect(() => {
    if (!conta) return;
    let ativo = true;
    async function buscar(id: string) {
      try {
        const { data, error } = await supabase
          .from("perfil_oficina")
          .select("*")
          .eq("user_id", id)
          .limit(1);
        if (!ativo || usuarioDaOficina() !== id) return;
        const r = data?.[0];
        if (error || !Array.isArray(data) || (r && r.user_id !== id)) throw Error();
        if (r) {
          const p = {
            nome: r.nome,
            local: r.localidade,
            cnpj: r.cnpj,
            logo: r.logo,
            endereco: r.endereco || "",
            contato: r.contato || "",
          };
          salvar(p);
          editar(p);
          configurar(false);
        } else configurar(true);
        definir(r?.revisao ?? 0);
      } catch {
        if (ativo) falhou(true);
      }
    }
    void buscar(conta);
    return () => {
      ativo = false;
    };
  }, [conta, tentativa]);
  const [registro, registrar] = useState<
    (Registro & { id: string; rev: number; perfil: number; imagem: string; url: string }) | null
  >(null);
  const [erroRegistro, problema] = useState(false),
    [novaConsulta, consultar] = useState(0);
  const via =
    registro &&
    registro.id === o.id &&
    registro.rev === o.revisao &&
    registro.perfil === versao &&
    pronto
      ? registro
      : null;
  useEffect(() => {
    if (!multi || !pronto || !versao || !conta) return;
    let ativo = true;
    const v = versao;
    async function gerar() {
      problema(false);
      registrar(null);
      try {
        const { data, error } = await supabase.rpc("ritmeia_recibo", {
          p_ordem: o.id,
          p_revisao: o.revisao,
          p_perfil: v,
        });
        if (error || !data?.chave || data.valor !== total(o)) throw Error();
        const url = location.origin + "/login#recibo=" + data.chave;
        const qr = qrcode(0, "M");
        qr.addData(url);
        qr.make();
        if (ativo && usuarioDaOficina() === conta)
          registrar({
            ...data,
            url,
            imagem: qr.createDataURL(4, 16),
            id: o.id,
            rev: o.revisao,
            perfil: v,
          });
      } catch {
        if (ativo) problema(true);
      }
    }
    void gerar();
    return () => {
      ativo = false;
    };
  }, [pronto, versao, conta, o, novaConsulta]);
  const anterior = useRef(pronto);
  const [mensagem, informar] = useState("");
  async function entregar(acao: "pdf" | "imprimir" | "copiar" | "whatsapp") {
    if (!pronto || ocupado || !perfil.nome || !perfil.local) return;
    ocupar(true);
    avisar("");
    informar("");
    try {
      await conferirRecibo(o);
      if (!ref.current?.open) return;
      if (multi) {
        if (!via || !versao) throw Error();
        const { data, error } = await supabase.rpc("ritmeia_recibo", {
          p_ordem: o.id,
          p_revisao: o.revisao,
          p_perfil: versao,
        });
        if (error || data?.chave !== via.chave || usuarioDaOficina() !== conta) throw Error();
      }
      if (acao === "pdf" && via) {
        const { montarPdf } = await import("@/lib/pdf-recibo");
        const arquivo = await montarPdf(o, perfil, via, via.url);
        await conferirRecibo(o);
        if (!ref.current?.open || usuarioDaOficina() !== conta) return;
        const href = URL.createObjectURL(
          new Blob([new Uint8Array(arquivo)], { type: "application/pdf" }),
        );
        const a = document.createElement("a");
        a.href = href;
        a.download = "Recibo-" + via.numero + ".pdf";
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 60000);
        informar("PDF gerado. Confira os downloads do aparelho.");
        return;
      }
      if (acao === "imprimir") {
        document.body.setAttribute("data-imprimir-recibo", "");
        try {
          window.print();
        } finally {
          document.body.removeAttribute("data-imprimir-recibo");
        }
        return;
      }
      const texto = [
        "RECIBO DE PAGAMENTO · SEM VALOR FISCAL",
        via
          ? via.numero +
            " · " +
            new Date(via.emitido).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
          : "",
        perfil.nome,
        perfil.endereco,
        perfil.contato,
        perfil.cnpj ? "CNPJ " + perfil.cnpj : "",
        perfil.local,
        o.numero + " · " + [o.tipoMaquina, o.marca, o.modelo].filter(Boolean).join(" "),
        "Recebemos de " + o.cliente + " a quantia de " + moeda(total(o)) + ".",
        ...o.itens.map((i) => i.tipo + " · " + i.descricao + " — " + moeda(i.valor)),
        ...o.pagamentos.map(
          (p) =>
            new Date(p.data).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) +
            " · " +
            p.forma +
            " — " +
            moeda(p.valor),
        ),
        textoGarantia(o),
        "Total pago: " + moeda(total(o)),
        via ? "Conferir recibo " + via.url : "",
        "Este recibo não substitui a nota fiscal.",
      ]
        .filter(Boolean)
        .join("\n");
      if (acao === "copiar") {
        try {
          await navigator.clipboard.writeText(texto);
          informar("Recibo copiado. Cole na conversa do cliente.");
        } catch {
          avisar("O navegador não permitiu copiar. Use a opção de impressão para salvar em PDF.");
        }
        return;
      }
      const link = linkWhatsApp(o.telefone, texto);
      if (link.length > 6000) {
        avisar("Recibo muito longo para o link. Copie o texto ou salve em PDF.");
        return;
      }
      const a = document.createElement("a");
      a.href = link;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.click();
      informar("Confira o contato antes de enviar. Se a conversa não abriu, copie o recibo.");
    } catch {
      avisar("Não foi possível confirmar a quitação. Atualize a ordem e confira os pagamentos.");
    } finally {
      ocupar(false);
    }
  }
  useEffect(() => {
    if (pronto && !anterior.current && ref.current) {
      ref.current.open = true;
      ref.current.scrollIntoView({ block: "start" });
    } else if (!pronto && anterior.current && ref.current) {
      ref.current.open = false;
      informar("");
      avisar("");
    }
    anterior.current = pronto;
  }, [pronto]);
  const folha = (
    <article className="bg-white text-slate-950 p-4 rounded-lg text-sm space-y-4 [overflow-wrap:anywhere]">
      <div className="flex items-center gap-3 border-b-2 border-slate-900 pb-4">
        {perfil.logo && (
          <img className="object-contain w-16 h-16" alt="Logotipo da oficina" src={perfil.logo} />
        )}
        <div>
          <p className="text-lg font-bold">{perfil.nome}</p>
          {perfil.cnpj && <p>CNPJ {perfil.cnpj}</p>}
          <p>{perfil.endereco}</p>
          <p>{perfil.local}</p>
          <p>{perfil.contato}</p>
        </div>
      </div>
      <div>
        <p className="font-bold text-xl">Recibo de pagamento</p>
        {via && (
          <p>
            {via.numero} ·{" "}
            {new Date(via.emitido).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
          </p>
        )}
        <p className="font-semibold">{o.numero} · Sem valor fiscal</p>
      </div>
      <p>
        Recebemos de <strong>{o.cliente}</strong> o valor de <strong>{moeda(total(o))}</strong> pela
        ordem acima, referente a {[o.tipoMaquina, o.marca, o.modelo].filter(Boolean).join(" ")}.
      </p>
      <div className="divide-y">
        {o.itens.map((i) => (
          <div key={i.id} className="flex justify-between gap-3 py-2 break-inside-avoid">
            <span>
              {i.tipo} · {i.descricao}
            </span>
            <span className="shrink-0">{moeda(i.valor)}</span>
          </div>
        ))}
      </div>
      <div className="border-y border-slate-400 py-3 break-inside-avoid">
        {o.pagamentos.map((p) => (
          <p key={p.id} className="flex justify-between gap-2">
            <span>
              {new Date(p.data).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} ·{" "}
              {p.forma}
            </span>
            <span className="shrink-0">{moeda(p.valor)}</span>
          </p>
        ))}
        <p className="mt-3 flex justify-between font-bold text-base">
          <span>Total pago</span>
          <span>{moeda(total(o))}</span>
        </p>
      </div>
      {textoGarantia(o) && <p>{textoGarantia(o)}</p>}
      {via && (
        <div className="flex gap-2 items-center break-inside-avoid">
          <img alt="QR Code do recibo" width={120} height={120} src={via.imagem} />
          <a className="underline" href={via.url} target="_blank" rel="noreferrer">
            Verificar recibo
          </a>
        </div>
      )}
      <div className="pt-10 text-center break-inside-avoid">
        <p className="border-t border-slate-500 pt-2">Assinatura do responsável</p>
        <p className="mt-3 text-xs">Este recibo não substitui a nota fiscal.</p>
      </div>
    </article>
  );
  return (
    <details open={pronto} className="rounded-xl border bg-card px-4 scroll-mt-24" ref={ref}>
      <summary className="cursor-pointer py-3 font-bold">
        <ReceiptText className="inline mr-2" size={19} />
        {pronto ? "Recibo disponível" : "Recibo de pagamento"}
        {pronto && (
          <span className="block text-sm font-normal text-muted-foreground">
            Quitado · {moeda(total(o))} · Sem valor fiscal
          </span>
        )}
      </summary>
      <div className="pb-4 space-y-3">
        {!pronto && (
          <p className="text-sm">
            O recibo aparece quando a máquina estiver pronta ou entregue e o valor total estiver
            pago.
          </p>
        )}
        {versao === null ? (
          falha ? (
            <button
              type="button"
              onClick={() => {
                falhou(false);
                repetir((n) => n + 1);
              }}
            >
              Dados da oficina indisponíveis. Tentar de novo
            </button>
          ) : (
            <p>Consultando a oficina…</p>
          )
        ) : config ? (
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const cnpj = edicao.cnpj.trim() ? formatarCnpj(edicao.cnpj) : "";
              if (cnpj === null) return avisar("Confira os dígitos do CNPJ.");
              if (!edicao.nome.trim() || !edicao.local.trim())
                return avisar("Informe a oficina e a cidade.");
              const p = { ...edicao, nome: edicao.nome.trim(), cnpj, local: edicao.local.trim() };
              if (!conta || ocupado || usuarioDaOficina() !== conta) return;
              ocupar(true);
              try {
                const campos = {
                  nome: p.nome,
                  cnpj: p.cnpj,
                  logo: p.logo,
                  localidade: p.local,
                  ...(multi ? { endereco: p.endereco.trim(), contato: p.contato.trim() } : {}),
                  revisao: versao + 1,
                };
                const tabela = supabase.from("perfil_oficina");
                const gravar = versao
                  ? tabela.update(campos).eq("id", conta).eq("revisao", versao)
                  : tabela.insert({ ...campos, id: conta, user_id: conta });
                const { data, error } = await gravar.select("revisao").single();
                if (error || !data || usuarioDaOficina() !== conta) throw Error();
                definir(data.revisao);
                try {
                  localStorage.removeItem(chave);
                } catch {
                  /* perfil já sincronizado */
                }
              } catch {
                return avisar(
                  "Não foi possível confirmar os dados. Confira a conexão ou reabra a ordem para consultar alterações de outro aparelho.",
                );
              } finally {
                ocupar(false);
              }
              salvar(p);
              editar(p);
              configurar(false);
              avisar("");
            }}
          >
            <p className="text-sm">
              Para gerar o recibo, informe o nome da oficina e a cidade. Ao salvar, os dados e o
              logotipo ficam disponíveis nos aparelhos conectados à mesma conta.
            </p>
            <label>
              Nome da oficina
              <input
                className={campo}
                required
                maxLength={100}
                value={edicao.nome}
                onChange={(e) => editar({ ...edicao, nome: e.target.value })}
              />
            </label>
            <label>
              CNPJ (opcional)
              <input
                className={campo}
                maxLength={18}
                value={edicao.cnpj}
                onChange={(e) => editar({ ...edicao, cnpj: e.target.value })}
              />
            </label>
            <label>
              Cidade e estado
              <input
                className={campo}
                required
                maxLength={90}
                value={edicao.local}
                onChange={(e) => editar({ ...edicao, local: e.target.value })}
              />
            </label>
            {multi && (
              <>
                <label>
                  Endereço da oficina (opcional)
                  <input
                    className={campo}
                    value={edicao.endereco}
                    maxLength={140}
                    onChange={(e) => editar({ ...edicao, endereco: e.target.value })}
                  />
                </label>
                <label>
                  Telefone da oficina (opcional)
                  <input
                    className={campo}
                    type="tel"
                    value={edicao.contato}
                    maxLength={30}
                    onChange={(e) => editar({ ...edicao, contato: e.target.value })}
                  />
                </label>
              </>
            )}
            <label>
              Logotipo (opcional)
              <input
                className="block max-w-full text-sm"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={ocupado}
                onChange={async (e) => {
                  const file = e.currentTarget.files?.[0];
                  if (!file) return;
                  ocupar(true);
                  avisar("");
                  try {
                    const logo = await fotoDeEntrada(file);
                    editar((p) => ({ ...p, logo }));
                  } catch {
                    avisar("Escolha uma imagem PNG, JPG ou WebP menor que 12 MB.");
                  } finally {
                    ocupar(false);
                  }
                }}
              />
            </label>
            {edicao.logo && (
              <div className="flex gap-2">
                <img
                  className="w-20 h-16 object-contain"
                  alt="Prévia do logotipo"
                  src={edicao.logo}
                />
                <button
                  disabled={ocupado}
                  type="button"
                  onClick={() => editar({ ...edicao, logo: "" })}
                >
                  Remover logotipo
                </button>
              </div>
            )}
            <button
              disabled={ocupado}
              className="rounded-xl bg-primary text-primary-foreground font-bold"
            >
              Salvar dados da oficina
            </button>
            {perfil.nome && perfil.local && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => {
                  editar(perfil);
                  configurar(false);
                  avisar("");
                }}
              >
                Cancelar
              </button>
            )}
          </form>
        ) : (
          <>
            {pronto &&
              multi &&
              !via &&
              (erroRegistro ? (
                <button
                  type="button"
                  className="min-h-12 font-bold"
                  onClick={() => consultar((n) => n + 1)}
                >
                  Recibo indisponível. Tentar novamente
                </button>
              ) : (
                <p role="status">Preparando recibo…</p>
              ))}
            {pronto && (!multi || via) && (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  {via && (
                    <button
                      disabled={ocupado}
                      className="min-h-12 rounded-xl bg-primary text-primary-foreground font-bold"
                      onClick={() => entregar("pdf")}
                    >
                      Baixar PDF
                    </button>
                  )}
                  <button
                    disabled={ocupado}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl border font-bold px-2 order-last sm:col-span-2"
                    onClick={() => entregar("imprimir")}
                  >
                    <Printer size={18} />
                    Imprimir ou salvar em PDF
                  </button>
                  <button
                    disabled={ocupado}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl border text-accent font-bold"
                    onClick={() => entregar("whatsapp")}
                  >
                    <MessageCircle size={18} />
                    Recibo pelo WhatsApp
                  </button>
                  <button
                    disabled={ocupado}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl border font-semibold"
                    onClick={() => entregar("copiar")}
                  >
                    <Copy size={18} />
                    Copiar recibo
                  </button>
                  {o.itens.some((i) => i.tipo === "Mão de obra" && i.valor > 0) && (
                    <a
                      href="https://www.nfse.gov.br/EmissorNacional/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-12 rounded-xl border items-center text-center justify-center font-bold"
                    >
                      Emitir NFS-e no portal oficial ↗
                    </a>
                  )}
                </div>
                <p role="status" className="text-sm text-muted-foreground">
                  {ocupado
                    ? "Conferindo pagamento…"
                    : mensagem || "O WhatsApp abre o recibo em texto para você conferir e enviar."}
                </p>
                {erro && (
                  <p role="alert" className="text-destructive">
                    {erro}
                  </p>
                )}
                {folha}
                {createPortal(
                  <div id="recibo-para-impressao" className="hidden">
                    <style>{`@media print {
 body[data-imprimir-recibo] > :not(#recibo-para-impressao){display:none!important}
 body[data-imprimir-recibo] > #recibo-para-impressao{display:block!important}
 }`}</style>
                    {folha}
                  </div>,
                  document.body,
                )}
              </>
            )}
            <button
              disabled={ocupado}
              className="text-accent font-semibold"
              onClick={() => {
                avisar("");
                informar("");
                configurar(true);
              }}
            >
              Editar dados da oficina
            </button>
          </>
        )}
        {erro && (config || !pronto) && (
          <p role="alert" className="text-destructive">
            {erro}
          </p>
        )}
      </div>
    </details>
  );
}
