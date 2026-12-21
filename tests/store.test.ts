import { beforeEach, expect, mock, test } from "bun:test";

// Isolate store business logic from network calls and React's rendering runtime.
let rows: Record<string, unknown>[] = [];
let deferRange = false;
let finishRange: ((response: { data: Record<string, unknown>[]; error: null }) => void) | null =
  null;
let pagamentoConfirmado = false;
let rpcShouldFail = false;
let deferInsert = false;
let finishInsert: ((response: { data: Record<string, unknown>; error: null }) => void) | null =
  null;
let errorFromPage = -1;
const rpcIds: string[] = [];
const row = (i: number) => ({
  id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`,
  numero: `OS-${String(i).padStart(4, "0")}`,
  revisao: 0,
  cliente: `Teste ${i}`,
  telefone: null,
  tipo_maquina: "Motosserra",
  marca: null,
  modelo: null,
  serie: null,
  problema: "Teste",
  observacoes: null,
  prazo: null,
  status: "Recebida",
  criada_em: "2026-09-27T12:00:00.000Z",
  concluida_em: null,
  entregue_em: null,
  historico: [],
  itens: [{ id: "item", descricao: "Peça", tipo: "Peça", valor: 100 }],
  pagamentos: [],
});

let patchable: Record<string, unknown> | null = null,
  gravacoes = 0;
const fakeSupabase = {
  from(table: string) {
    if (table !== "ordens") throw new Error("Unexpected table: " + table);
    let depois = "";
    return {
      insert(_item: Record<string, unknown>) {
        return this;
      },
      eq() {
        return this;
      },
      update(campos: Record<string, unknown>) {
        gravacoes++;
        patchable = { ...patchable, ...campos, revisao: gravacoes };
        return this;
      },
      maybeSingle() {
        return Promise.resolve(
          gravacoes === 1
            ? { data: null, error: { message: "Resposta perdida" } }
            : { data: structuredClone(patchable), error: null },
        );
      },
      single() {
        if (patchable) return Promise.resolve({ data: structuredClone(patchable), error: null });
        if (!deferInsert) return Promise.resolve({ data: row(1), error: null });
        deferInsert = false;
        return new Promise<{ data: Record<string, unknown>; error: null }>((resolve) => {
          finishInsert = resolve;
        });
      },
      select() {
        return this;
      },
      order() {
        return this;
      },
      or(filtro: string) {
        depois = filtro.split("id.lt.")[1]!.replace(")", "");
        return this;
      },
      range(start: number, end: number) {
        const base = depois ? rows.filter((r) => String(r["id"]) >= depois).length : 0;
        start += base;
        end += base;
        if (start === errorFromPage)
          return Promise.resolve({ data: null, error: { message: "Falha de rede" } });
        if (deferRange) {
          deferRange = false;
          return new Promise<{ data: Record<string, unknown>[]; error: null }>((resolve) => {
            finishRange = resolve;
          });
        }
        return Promise.resolve({ data: rows.slice(start, end + 1), error: null });
      },
    };
  },
  async rpc(_name: string, args: { p_pagamento_id: string }) {
    rpcIds.push(args.p_pagamento_id);
    if (rpcShouldFail) return { data: null, error: { message: "Falha temporária" } };
    if (pagamentoConfirmado)
      return {
        data: {
          ...row(1),
          revisao: 1,
          pagamentos: [
            { id: args.p_pagamento_id, valor: 40, forma: "Pix", data: "2026-12-20T12:00:00Z" },
          ],
        },
        error: null,
      };
    return { data: row(1), error: null };
  },
};
mock.module("@/integrations/supabase/client", () => ({ supabase: fakeSupabase }));
mock.module("react", () => ({
  useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
}));

// The store is imported only AFTER module mocks have been registered.
const store = await import("../src/lib/oficina-store");

beforeEach(() => {
  pagamentoConfirmado = false;
  patchable = null;
  gravacoes = 0;
  rows = [];
  deferRange = false;
  finishRange = null;
  rpcShouldFail = false;
  deferInsert = false;
  finishInsert = null;
  errorFromPage = -1;
  rpcIds.length = 0;
  store.limparOrdens();
  Object.assign(globalThis, { window: {} });
});

test("loads every page, not only Supabase's first 1,000 rows", async () => {
  store.selecionarUsuario("user-a");
  rows = Array.from({ length: 1201 }, (_, i) => row(2000 - i));
  await store.loadOrdens();
  expect(store.useOrdens()).toHaveLength(1201);
});

test("ignores an old account's database reply after logout", async () => {
  store.selecionarUsuario("user-a");
  deferRange = true;
  const loading = store.loadOrdens();
  store.limparOrdens();
  if (!finishRange) throw new Error("Expected delayed network response");
  finishRange({ data: [row(1)], error: null });
  await loading;
  expect(store.useOrdens()).toHaveLength(0);
});

test("does not expose a newly created order after switching accounts mid-request", async () => {
  store.selecionarUsuario("user-a");
  deferInsert = true;
  const creating = store.criarOrdem({
    cliente: "Auditoria",
    tipoMaquina: "Gerador",
    problema: "Não funciona",
  });
  store.selecionarUsuario("user-b");
  if (!finishInsert) throw new Error("Expected delayed order creation");
  finishInsert({ data: row(1), error: null });
  await expect(creating).rejects.toThrow("sessão mudou");
  expect(store.useOrdens()).toHaveLength(0);
});

test("does not display a partial list when later pagination fails", async () => {
  store.selecionarUsuario("user-a");
  rows = [row(1)];
  await store.loadOrdens();
  rows = Array.from({ length: 701 }, (_, i) => row(2000 - i));
  errorFromPage = 500;
  await expect(store.loadOrdens()).rejects.toThrow("Falha ao carregar");
  expect(store.useOrdens()).toHaveLength(1);
});

test("retries uncertain payment with same ID and clears it on account switch", async () => {
  store.selecionarUsuario("user-a");
  rpcShouldFail = true;
  await expect(store.registrarPagamento(row(1).id, 10, "Pix")).rejects.toThrow();
  rpcShouldFail = false;
  await store.registrarPagamento(row(1).id, 10, "Pix");
  expect(rpcIds).toHaveLength(2);
  expect(rpcIds[0]).toBe(rpcIds[1]);

  store.selecionarUsuario("user-b");
  await store.registrarPagamento(row(1).id, 10, "Pix");
  expect(rpcIds[2]).not.toBe(rpcIds[0]);
});

test("rejects invalid money before touching the RPC", async () => {
  store.selecionarUsuario("user-a");
  await expect(store.registrarPagamento(row(1).id, 0.001, "Pix")).rejects.toThrow();
  await expect(store.registrarPagamento(row(1).id, -1, "Pix")).rejects.toThrow();
  expect(rpcIds).toHaveLength(0);
});

test("prazo sem horário vale até o final do dia e não inclui máquinas prontas", async () => {
  store.selecionarUsuario("user-a");
  rows = [row(1)];
  await store.loadOrdens();
  const ordem = store.useOrdens()[0];
  const dia = new Date();
  dia.setHours(0, 0, 0, 0);
  expect(store.atrasada({ ...ordem, prazo: dia.toISOString() })).toBe(false);
  dia.setDate(dia.getDate() - 1);
  expect(store.atrasada({ ...ordem, prazo: dia.toISOString() })).toBe(true);
  expect(store.atrasada({ ...ordem, prazo: dia.toISOString(), status: "Pronta" })).toBe(false);
});

test("pagamento incerto conserva o identificador ao reabrir a conta na mesma aba", async () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k),
      setItem: (k: string, v: string) => map.set(k, v),
      removeItem: (k: string) => map.delete(k),
    },
  });
  try {
    store.selecionarUsuario("qa-a");
    rpcShouldFail = true;
    await expect(store.registrarPagamento(row(1).id, 10, "Pix")).rejects.toThrow();
    store.limparOrdens();
    store.selecionarUsuario("qa-a");
    rpcShouldFail = false;
    await store.registrarPagamento(row(1).id, 10, "Pix");
    expect(rpcIds[0]).toBe(rpcIds[1]);
    expect(map.size).toBe(0);
  } finally {
    if (old) Object.defineProperty(globalThis, "sessionStorage", old);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});

test("resposta perdida, repetição intencional, desfazer e garantia", async () => {
  store.selecionarUsuario("user-a");
  const ordem = { ...row(1), itens: [], pagamentos: [], status: "Pronta" };
  patchable = ordem;
  rows = [ordem];
  await store.loadOrdens();
  const item = { tipo: "Peça" as const, descricao: "Filtro", valor: 80 };
  await expect(store.adicionarItem(ordem.id, item, 0)).rejects.toThrow();
  await store.adicionarItem(ordem.id, item, 0);
  const atual = () => store.useOrdens()[0]!;
  expect(store.total(atual())).toBe(80);
  expect(gravacoes).toBe(1);
  const outro = await store.adicionarItem(ordem.id, item, 1);
  expect(store.total(atual())).toBe(160);
  await store.removerItem(ordem.id, outro, 2);
  expect(store.total(atual())).toBe(80);
  await store.registrarGarantia(atual(), { ate: "2027-05-12", cobertura: "Filtro" });
  expect(atual().historico.at(-1)?.garantia?.cobertura).toBe("Filtro");
});

function responderLeitura(data: Record<string, unknown>[]) {
  if (!finishRange) throw Error("Leitura não iniciada");
  finishRange({ data, error: null });
}
test("Pix confirmado não regride quando a resposta anterior chega depois", async () => {
  store.selecionarUsuario("user-a");
  rows = [row(1)];
  await store.loadOrdens();
  deferRange = true;
  const leitura = store.loadOrdens();
  pagamentoConfirmado = true;
  await store.registrarPagamento(row(1).id, 40, "Pix", 0);
  responderLeitura([row(1)]);
  await leitura;
  const os = store.useOrdens()[0]!;
  expect(store.pago(os)).toBe(40);
  expect(store.saldo(os)).toBe(60);
  expect(os.pagamentos).toHaveLength(1);
  rows = [{ ...row(1), revisao: 1, pagamentos: os.pagamentos }];
  await store.loadOrdens();
  expect(store.saldo(store.useOrdens()[0]!)).toBe(60);
  deferRange = true;
  const outra = store.loadOrdens();
  const antigas = rows;
  rows = [{ ...row(1), revisao: 2 }];
  pagamentoConfirmado = false;
  await store.estornarPagamento(os.id, os.pagamentos[0]!.id, "Teste");
  responderLeitura(antigas);
  await outra;
  expect(store.saldo(store.useOrdens()[0]!)).toBe(100);
});
for (const n of [499, 500, 501, 1201]) {
  for (const operacao of ["inserir", "remover"]) {
    test(operacao + " entre páginas de " + n + " ordens", async () => {
      store.selecionarUsuario("qa");
      rows = Array.from({ length: n }, (_, i) => row(n - i));
      const pagina = rows.slice(0, 500);
      deferRange = true;
      const leitura = store.loadOrdens();
      if (operacao === "inserir") rows.unshift({ ...row(n + 1), itens: [{ valor: 700 }] });
      else rows.shift();
      responderLeitura(pagina);
      await leitura;
      const verificar = (quantidade: number, soma: number) => {
        const lista = store.useOrdens();
        expect(lista.length).toBe(quantidade);
        expect(new Set(lista.map((o) => o.id)).size).toBe(quantidade);
        expect(lista.reduce((s, o) => s + store.total(o), 0)).toBe(soma);
      };
      const esperado = 100 * n + (operacao === "inserir" ? 700 : -100);
      if (n < 500) verificar(n, n * 100);
      else verificar(rows.length, esperado);
      await store.loadOrdens();
      verificar(rows.length, esperado);
    });
  }
}
test("dados repetidos nunca substituem a última leitura íntegra", async () => {
  store.selecionarUsuario("qa");
  rows = [row(1)];
  await store.loadOrdens();
  rows = [row(2), row(2)];
  await expect(store.loadOrdens()).rejects.toThrow("mudaram");
  expect(store.useOrdens()[0]!.id).toBe(row(1).id);
});

test("retomar a aba não desfaz uma edição confirmada e rejeita edição antiga", async () => {
  store.selecionarUsuario("qa");
  rows = [row(1)];
  patchable = row(1);
  await store.loadOrdens();
  deferRange = true;
  const pendente = store.loadOrdens();
  gravacoes = 1;
  await store.editarOrdem(row(1).id, { problema: "Revisado" }, 0);
  responderLeitura([row(1)]);
  await pendente;
  expect(store.useOrdens()[0]!.problema).toBe("Revisado");
  await expect(store.editarOrdem(row(1).id, { problema: "Sobrepor" }, 0)).rejects.toThrow("mudou");
});
