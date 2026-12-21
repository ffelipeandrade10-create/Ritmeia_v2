import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { somarReais } from "./dinheiro";

export const STATUSES = [
  "Recebida",
  "Em diagnóstico",
  "Aguardando aprovação",
  "Aguardando peças",
  "Em manutenção",
  "Pronta",
  "Entregue",
] as const;

export type Status = (typeof STATUSES)[number];

export type Pagamento = {
  id: string;
  valor: number;
  forma: "Pix" | "Dinheiro" | "Cartão";
  data: string;
};

export type Item = {
  pecaId?: string;
  id: string;
  descricao: string;
  tipo: "Peça" | "Mão de obra";
  valor: number;
};

export type Evento = {
  garantia?: { ate: string; cobertura: string } | null;
  orcamento?: string;
  data: string;
  texto: string;
};

export type Ordem = {
  id: string;
  numero: string;
  revisao: number;
  cliente: string;
  clienteId?: string | undefined;
  equipamentoId?: string | undefined;
  telefone?: string | undefined;
  tipoMaquina: string;
  marca?: string | undefined;
  modelo?: string | undefined;
  serie?: string | undefined;
  problema: string;
  observacoes?: string | undefined;
  prazo?: string | undefined;
  status: Status;
  criadaEm: string;
  concluidaEm?: string | undefined;
  entregueEm?: string | undefined;
  historico: Evento[];
  itens: Item[];
  pagamentos: Pagamento[];
  estornos?: (Pagamento & { quando: string; motivo: string })[];
};

const uid = () => crypto.randomUUID();

type Row = {
  id: string;
  numero: string;
  revisao: number;
  cliente: string;
  cliente_id: string | null;
  equipamento_id: string | null;
  telefone: string | null;
  tipo_maquina: string;
  marca: string | null;
  modelo: string | null;
  serie: string | null;
  problema: string;
  observacoes: string | null;
  prazo: string | null;
  status: string;
  criada_em: string;
  concluida_em: string | null;
  entregue_em: string | null;
  historico: unknown;
  itens: unknown;
  pagamentos: unknown;
  estornos?: unknown;
};

const u = (v: string | null) => v ?? undefined;

function fromRow(r: Row): Ordem {
  return {
    id: r.id,
    numero: r.numero,
    revisao: r.revisao,
    cliente: r.cliente,
    clienteId: u(r.cliente_id),
    equipamentoId: u(r.equipamento_id),
    telefone: u(r.telefone),
    tipoMaquina: r.tipo_maquina,
    marca: u(r.marca),
    modelo: u(r.modelo),
    serie: u(r.serie),
    problema: r.problema,
    observacoes: u(r.observacoes),
    prazo: u(r.prazo),
    status: r.status as Status,
    criadaEm: r.criada_em,
    concluidaEm: u(r.concluida_em),
    entregueEm: u(r.entregue_em),
    historico: (r.historico as Evento[]) ?? [],
    itens: (r.itens as Item[]) ?? [],
    estornos: (r.estornos ?? []) as NonNullable<Ordem["estornos"]>,
    pagamentos: (r.pagamentos as Pagamento[]) ?? [],
  };
}

function toRow(o: Ordem) {
  return {
    id: o.id,
    numero: o.numero,
    cliente: o.cliente,
    cliente_id: o.clienteId || null,
    equipamento_id: o.equipamentoId || null,
    telefone: o.telefone || null,
    tipo_maquina: o.tipoMaquina,
    marca: o.marca || null,
    modelo: o.modelo || null,
    serie: o.serie || null,
    problema: o.problema,
    observacoes: o.observacoes || null,
    prazo: o.prazo || null,
    status: o.status,
    criada_em: o.criadaEm,
    concluida_em: o.concluidaEm || null,
    entregue_em: o.entregueEm || null,
    historico: o.historico,
    itens: o.itens,
    pagamentos: o.pagamentos,
  };
}

let state: Ordem[] = [];
let carregamentoVersao = 0;
let sessaoVersao = 0;
let usuarioAtivo: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

// Uma gravação confirmada invalida qualquer fotografia iniciada antes dela.
let gravacao = 0;
function confirmarLinha(linha: Ordem, incluir = false) {
  gravacao++;
  const existe = state.some((o) => o.id === linha.id);
  if (!existe && incluir) state = [linha, ...state];
  else state = state.map((o) => (o.id === linha.id && o.revisao <= linha.revisao ? linha : o));
  emit();
}

export async function loadOrdens(): Promise<void> {
  if (typeof window === "undefined") return;
  const versao = ++carregamentoVersao;
  const usuarioDaConsulta = usuarioAtivo;
  const mudou = () => versao !== carregamentoVersao || usuarioDaConsulta !== usuarioAtivo;
  const pagina = 500;
  tentativas: for (let tentativa = 0; tentativa < 3; tentativa++) {
    const marco = gravacao;
    const todas: Row[] = [];
    const ids = new Set<string>();
    // O cursor usa a data completa do banco, inclusive microssegundos. Valide
    // uma segunda vez só IDs e revisões quando há mais de uma página.
    for (const conferir of [false, true]) {
      if (conferir && todas.length < pagina) break;
      let cursor: Pick<Row, "criada_em" | "id"> | undefined;
      let quantidade = 0;
      for (;;) {
        let consulta = supabase
          .from("ordens")
          .select(conferir ? "id,criada_em,revisao" : "*", { count: "exact" })
          .order("criada_em", { ascending: false })
          .order("id", { ascending: false });
        if (cursor) {
          const data = cursor.criada_em;
          consulta = consulta.or(
            `criada_em.lt.${data},and(criada_em.eq.${data},id.lt.${cursor.id})`,
          );
        }
        const resposta = await consulta.range(0, pagina - 1);
        if (mudou()) return;
        if (marco !== gravacao) continue tentativas;
        if (resposta.error || !resposta.data)
          throw Error("Falha ao carregar ordens. Confira a internet e tente novamente.");
        const lote = resposta.data as unknown as Row[];
        if (!cursor && resposta.count != null) {
          if (conferir && resposta.count !== todas.length) continue tentativas;
          if (lote.length < pagina && lote.length !== resposta.count) continue tentativas;
        }
        for (const linha of lote) {
          if (conferir) {
            const anterior = todas[quantidade];
            if (!anterior || anterior.id !== linha.id || anterior.revisao !== linha.revisao)
              continue tentativas;
          } else {
            if (ids.has(linha.id)) continue tentativas;
            ids.add(linha.id);
            todas.push(linha);
          }
          quantidade++;
        }
        if (lote.length < pagina) break;
        cursor = lote[lote.length - 1];
      }
      if (quantidade !== todas.length) continue tentativas;
    }
    const anteriores = new Map(state.map((o) => [o.id, o]));
    state = todas.map((linha) => {
      const anterior = anteriores.get(linha.id);
      if (anterior && anterior.revisao > linha.revisao) return anterior;
      const nova = fromRow(linha);
      return anterior && JSON.stringify(anterior) === JSON.stringify(nova) ? anterior : nova;
    });
    emit();
    return;
  }
  throw Error("As ordens mudaram durante a consulta. Atualize antes de conferir o saldo.");
}

export function limparOrdens() {
  ++carregamentoVersao;
  ++sessaoVersao;
  usuarioAtivo = null;
  requisicoesPagamento.clear();
  pendentesItem.clear();
  state = [];
  emit();
}

/** Clears previous-account data before another authenticated account can see the UI. */
export function selecionarUsuario(id: string): boolean {
  if (usuarioAtivo === id) return false;
  limparOrdens();
  usuarioAtivo = id;
  return true;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const getSnapshot = () => state;
const EMPTY: Ordem[] = [];
const getServerSnapshot = () => EMPTY;

export function usuarioDaOficina() {
  return usuarioAtivo;
}

export function useOrdens() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useOrdem(id: string) {
  return useOrdens().find((o) => o.id === id);
}

const alteracoesEmAndamento = new Set<string>();

async function update(id: string, fn: (o: Ordem) => Ordem): Promise<void> {
  if (alteracoesEmAndamento.has(id)) {
    throw new Error("Aguarde a alteração anterior terminar.");
  }
  alteracoesEmAndamento.add(id);
  const usuarioDaOperacao = usuarioAtivo;
  const versaoDaOperacao = sessaoVersao;
  try {
    const { data, error } = await supabase.from("ordens").select("*").eq("id", id).single();
    if (error || !data) throw new Error("Não foi possível consultar a ordem. Confira a conexão.");
    const atual = fromRow(data as Row);
    if (usuarioDaOperacao !== usuarioAtivo || versaoDaOperacao !== sessaoVersao)
      throw Error("Sessão alterada. Abra a ordem novamente.");
    const alterada = fn(atual);
    if (alterada === atual) {
      confirmarLinha(atual);
      return;
    }
    // Only mutable nonfinancial fields; never overwrite payments during a concurrent edit.
    const { data: salva, error: erroSalvar } = await supabase
      .from("ordens")
      .update({
        cliente: alterada.cliente,
        telefone: alterada.telefone ?? null,
        tipo_maquina: alterada.tipoMaquina,
        marca: alterada.marca ?? null,
        modelo: alterada.modelo ?? null,
        serie: alterada.serie ?? null,
        problema: alterada.problema,
        observacoes: alterada.observacoes ?? null,
        prazo: alterada.prazo ?? null,
        status: alterada.status,
        concluida_em: alterada.concluidaEm ?? null,
        entregue_em: alterada.entregueEm ?? null,
        historico: alterada.historico,
        itens: alterada.itens,
      })
      .eq("id", id)
      .eq("revisao", atual.revisao)
      .select("*")
      .maybeSingle();
    if (erroSalvar || !salva) {
      throw new Error(
        "A ordem foi alterada em outro dispositivo ou a gravação falhou. Atualize a tela e confira os dados.",
      );
    }
    if (usuarioDaOperacao !== usuarioAtivo || versaoDaOperacao !== sessaoVersao) {
      throw new Error("A sessão mudou durante a operação. Entre novamente e confira a ordem.");
    }
    confirmarLinha(fromRow(salva as Row));
  } finally {
    alteracoesEmAndamento.delete(id);
  }
}

export async function criarOrdem(
  dados: Pick<
    Ordem,
    | "cliente"
    | "clienteId"
    | "equipamentoId"
    | "telefone"
    | "tipoMaquina"
    | "marca"
    | "modelo"
    | "serie"
    | "problema"
    | "observacoes"
    | "prazo"
  >,
  requisicaoId: string = uid(),
): Promise<Ordem> {
  const usuarioDaOperacao = usuarioAtivo;
  const versaoDaOperacao = sessaoVersao;
  const agora = new Date().toISOString();
  const nova: Ordem = {
    ...dados,
    id: requisicaoId,
    numero: "",
    revisao: 0,
    status: "Recebida",
    criadaEm: agora,
    historico: [{ data: agora, texto: "Ordem criada" }],
    itens: [],
    pagamentos: [],
  };
  const { numero: _numeroIgnorado, ...semNumero } = toRow(nova);
  const { data, error } = await supabase.from("ordens").insert(semNumero).select("*").single();
  let salva = data;
  if (error && error.code === "23505") {
    // Retry with the same ID after a lost response: find the previously saved OS.
    const repetida = await supabase.from("ordens").select("*").eq("id", requisicaoId).maybeSingle();
    if (!repetida.error && repetida.data) salva = repetida.data;
  }
  if (!salva) {
    throw new Error(
      "Não foi possível confirmar a criação. Confira a lista de OS antes de tentar novamente.",
    );
  }
  if (usuarioDaOperacao !== usuarioAtivo || versaoDaOperacao !== sessaoVersao) {
    throw new Error(
      "A sessão mudou durante a criação. Entre novamente e confira a lista de ordens.",
    );
  }
  const confirmada = fromRow(salva as Row);
  confirmarLinha(confirmada, true);
  return confirmada;
}

export async function alterarStatus(id: string, status: Status, revisao?: number) {
  const agora = new Date().toISOString();
  await update(id, (o) => {
    if (revisao !== undefined && o.revisao !== revisao)
      throw Error("A ordem mudou. Atualize antes de confirmar a etapa.");
    const hist = [...o.historico];
    if (status === "Aguardando aprovação") {
      if (!o.itens.length) throw Error("Inclua os itens antes de enviar o orçamento.");
      hist.push({
        data: agora,
        texto: "Orçamento enviado · " + moeda(total(o)),
        orcamento: JSON.stringify(o.itens),
      } as Evento);
    } else if (status === "Pronta") {
      hist.push({ data: agora, texto: "Serviço concluído — máquina pronta para retirada" });
    } else {
      hist.push({ data: agora, texto: `Status alterado para ${status}` });
    }
    return {
      ...o,
      status,
      // Desfazer uma entrega marcada por engano não muda a data em que o serviço ficou pronto.
      concluidaEm:
        status === "Pronta" && !(o.status === "Entregue" && o.concluidaEm) ? agora : o.concluidaEm,
      entregueEm: status === "Entregue" ? agora : undefined,
      historico: hist,
    };
  });
}

export async function editarOrdem(id: string, dados: Partial<Ordem>, revisaoAberta?: number) {
  const agora = new Date().toISOString();
  await update(id, (o) => {
    if (revisaoAberta !== undefined && o.revisao !== revisaoAberta)
      throw new Error(
        "A ordem mudou depois que você abriu a edição. Copie o que digitou, feche e abra de novo.",
      );
    return {
      ...o,
      ...dados,
      historico: [...o.historico, { data: agora, texto: "Dados da ordem atualizados" }],
    };
  });
}

export function orcamentoVigente(o: Ordem) {
  return (
    o.status === "Aguardando aprovação" &&
    [...o.historico].reverse().find((h) => h.orcamento)?.orcamento === JSON.stringify(o.itens)
  );
}
export async function aprovarOrcamento(id: string, revisao: number) {
  await update(id, (o) => {
    if (o.revisao !== revisao || !orcamentoVigente(o))
      throw Error("Orçamento alterado. Confira e registre o novo envio antes de aprovar.");
    return {
      ...o,
      status: "Em manutenção",
      historico: [
        ...o.historico,
        {
          data: new Date().toISOString(),
          texto: "Orçamento aprovado pelo cliente · " + moeda(total(o)),
        },
      ],
    };
  });
}
export async function usarPeca(o: Ordem, peca: string, valor: number, id: string) {
  const { error } = await supabase.rpc("ritmeia_usar_peca", {
    p_id: id,
    p_ordem: o.id,
    p_revisao: o.revisao,
    p_peca: peca,
    p_valor: valor,
  });
  if (error)
    throw Error(
      error.code === "P0001"
        ? error.message
        : "Não foi possível confirmar a saída. Confira a ordem e o estoque.",
    );
  await loadOrdens();
}

const pendentesItem = new Map<string, string>();

export async function adicionarItem(id: string, item: Omit<Item, "id">, revisao?: number) {
  const conta = usuarioAtivo,
    versao = sessaoVersao;
  const assinatura = new TextEncoder().encode(
    JSON.stringify([item.descricao.trim(), item.tipo, Math.round(item.valor * 100)]),
  );
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", assinatura)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  if (!conta || versao !== sessaoVersao) throw Error("Sessão alterada. Confira a ordem.");
  const chave = "ritmeia-item-v1:" + conta + ":" + id + ":" + hash;
  let pedido = pendentesItem.get(chave);
  try {
    pedido ??= sessionStorage.getItem(chave) ?? undefined;
  } catch {
    /* memória */
  }
  const itemId = pedido ?? uid();
  pendentesItem.set(chave, itemId);
  try {
    sessionStorage.setItem(chave, itemId);
  } catch {
    /* memória */
  }
  await update(id, (o) => {
    if (o.itens.some((i) => i.id === itemId)) return o;
    if (o.status === "Entregue") throw Error("Desfaça a entrega antes de alterar os itens.");
    if (revisao !== undefined && revisao !== o.revisao)
      throw Error("A ordem mudou. Atualize e confira os itens antes de continuar.");
    return {
      ...o,
      itens: [...o.itens, { ...item, id: itemId }],
      historico: [
        ...o.historico,
        { data: new Date().toISOString(), texto: item.tipo + " adicionada: " + item.descricao },
      ],
    };
  });
  pendentesItem.delete(chave);
  try {
    sessionStorage.removeItem(chave);
  } catch {
    /* memória */
  }
  return itemId;
}

export async function registrarGarantia(ordem: Ordem, garantia: Evento["garantia"]) {
  await update(ordem.id, (o) => {
    if (o.revisao !== ordem.revisao || !["Pronta", "Entregue"].includes(o.status))
      throw Error("Confira a etapa e atualize a ordem.");
    if (
      garantia &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(garantia.ate) ||
        !garantia.cobertura.trim() ||
        garantia.cobertura.length > 240)
    )
      throw Error("Confira a data e a cobertura.");
    const texto = garantia
      ? "Garantia informada até " +
        garantia.ate.split("-").reverse().join("/") +
        " · " +
        garantia.cobertura
      : "Anotação de garantia removida";
    return {
      ...o,
      historico: [
        ...o.historico,
        { data: new Date().toISOString(), texto, garantia: garantia ?? null },
      ],
    };
  });
}

export async function removerItem(id: string, itemId: string, revisao?: number) {
  const agora = new Date().toISOString();
  await update(id, (o) => {
    const removido = o.itens.find((i) => i.id === itemId);
    if (!removido) return o;
    if (o.status === "Entregue" || (revisao !== undefined && revisao !== o.revisao))
      throw Error("Confira a etapa e atualize a ordem antes de remover.");
    if (somarReais(o.itens.filter((i) => i.id !== itemId).map((i) => i.valor)) < pago(o))
      throw Error(
        "O novo total ficaria menor que o valor pago. Confira os recebimentos antes de remover.",
      );
    return {
      ...o,
      itens: o.itens.filter((i) => i.id !== itemId),
      historico: [
        ...o.historico,
        { data: agora, texto: `Item removido: ${removido.descricao} (${moeda(removido.valor)})` },
      ],
    };
  });
}

const pagamentosEmAndamento = new Set<string>();
const requisicoesPagamento = new Map<
  string,
  { id: string; valor: number; forma: Pagamento["forma"] }
>();

/** The RPC locks the OS row, validates its balance in the database and deduplicates by request UUID. */
export async function registrarPagamento(
  id: string,
  valor: number,
  forma: Pagamento["forma"],
  revisao?: number,
): Promise<void> {
  if (
    !Number.isFinite(valor) ||
    valor <= 0 ||
    Math.abs(valor * 100 - Math.round(valor * 100)) > 1e-7 ||
    !["Pix", "Dinheiro", "Cartão"].includes(forma)
  ) {
    throw new Error("Informe um valor positivo com até duas casas decimais e uma forma válida.");
  }
  if (pagamentosEmAndamento.has(id) || alteracoesEmAndamento.has(id)) {
    throw new Error("Aguarde a operação anterior terminar.");
  }
  const chave =
    "ritmeia-pgto-v1:" + usuarioAtivo + ":" + id + ":" + Math.round(valor * 100) + ":" + forma;
  let tentativa: string | null = null;
  try {
    tentativa = sessionStorage.getItem(chave);
  } catch {
    /* sessão sem armazenamento */
  }
  const anterior = requisicoesPagamento.get(id);
  const pagamentoId =
    anterior && anterior.valor === valor && anterior.forma === forma
      ? anterior.id
      : tentativa || uid();
  if (state.find((o) => o.id === id)?.pagamentos.some((p) => p.id === pagamentoId)) {
    requisicoesPagamento.delete(id);
    try {
      sessionStorage.removeItem(chave);
    } catch {
      /* apenas memória */
    }
    throw Error("Este recebimento já aparece na ordem. Confira o histórico antes de lançar outro.");
  }
  try {
    sessionStorage.setItem(chave, pagamentoId);
  } catch {
    /* apenas memória */
  }
  requisicoesPagamento.set(id, { id: pagamentoId, valor, forma });
  pagamentosEmAndamento.add(id);
  const usuarioDaOperacao = usuarioAtivo;
  const versaoDaOperacao = sessaoVersao;
  try {
    const args = { p_ordem: id, p_pagamento_id: pagamentoId, p_valor: valor, p_forma: forma };
    const { data, error } =
      revisao !== undefined
        ? await supabase.rpc("ritmeia_receber", { ...args, p_revisao: revisao })
        : await supabase.rpc("oficinia_registrar_pagamento", args);
    if (error || !data) {
      if (error?.message?.includes("Ordem alterada antes")) {
        if (versaoDaOperacao === sessaoVersao) await loadOrdens();
        throw Error(
          "A ordem mudou em outro aparelho. Confira os pagamentos e o saldo antes de continuar.",
        );
      }
      const pendente = error?.message?.includes("cobranças pendentes");
      throw new Error(
        pendente
          ? "Há cobrança aguardando confirmação. Cancele-a ou confira o recebimento antes de lançar outro pagamento."
          : "Não foi possível confirmar o lançamento. Confira a OS antes de tentar novamente.",
      );
    }
    if (usuarioDaOperacao !== usuarioAtivo || versaoDaOperacao !== sessaoVersao) {
      throw new Error(
        "A sessão mudou durante o pagamento. Entre novamente e confira os lançamentos.",
      );
    }
    const confirmada = fromRow(data as Row);
    confirmarLinha(confirmada);
    requisicoesPagamento.delete(id);
    try {
      sessionStorage.removeItem(chave);
    } catch {
      /* apenas memória */
    }
  } finally {
    pagamentosEmAndamento.delete(id);
  }
}

export async function excluirOrdem(id: string): Promise<void> {
  if (alteracoesEmAndamento.has(id) || pagamentosEmAndamento.has(id)) {
    throw new Error("Aguarde a operação anterior terminar.");
  }
  alteracoesEmAndamento.add(id);
  const usuarioDaOperacao = usuarioAtivo;
  const versaoDaOperacao = sessaoVersao;
  try {
    const { data, error } = await supabase.from("ordens").delete().eq("id", id).select("id");
    if (error || !data || data.length !== 1) {
      throw new Error("A exclusão não foi confirmada no banco. Tente novamente.");
    }
    if (usuarioDaOperacao !== usuarioAtivo || versaoDaOperacao !== sessaoVersao) {
      throw new Error("A sessão mudou durante a exclusão. Entre novamente e confira a lista.");
    }
    gravacao++;
    state = state.filter((o) => o.id !== id);
    emit();
  } finally {
    alteracoesEmAndamento.delete(id);
  }
}

export const total = (o: Ordem) => somarReais(o.itens.map((i) => i.valor));
export const pago = (o: Ordem) => somarReais(o.pagamentos.map((p) => p.valor));
export const saldo = (o: Ordem) => somarReais([total(o), -pago(o)]);

export const moeda = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const dataHora = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

export const dataCurta = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—";

export const atrasada = (o: Ordem) =>
  !!o.prazo &&
  new Date(o.prazo).getTime() < new Date().setHours(0, 0, 0, 0) &&
  o.status !== "Pronta" &&
  o.status !== "Entregue";

export async function estornarPagamento(ordem: string, id: string, motivo: string) {
  const { error } = await supabase.rpc("ritmeia_estornar_pagamento", {
    p_ordem: ordem,
    p_id: id,
    p_motivo: motivo,
  });
  if (error) throw Error("Estorno sem confirmação. Confira a ordem e tente novamente.");
  await loadOrdens();
}

export async function conferirRecibo(ordem: Ordem) {
  const versao = sessaoVersao;
  const { data, error } = await supabase.from("ordens").select("*").eq("id", ordem.id).single();
  if (
    error ||
    !data ||
    versao !== sessaoVersao ||
    data.user_id !== usuarioAtivo ||
    data.id !== ordem.id ||
    data.revisao !== ordem.revisao ||
    data.status !== ordem.status ||
    JSON.stringify(data.pagamentos) !== JSON.stringify(ordem.pagamentos) ||
    JSON.stringify(data.itens) !== JSON.stringify(ordem.itens) ||
    state.find((o) => o.id === ordem.id) !== ordem
  )
    throw Error("Atualize a ordem.");
}
