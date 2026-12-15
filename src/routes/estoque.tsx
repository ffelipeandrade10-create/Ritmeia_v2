import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { moeda, total, useOrdens } from "@/lib/oficina-store";
import { lerReais } from "@/lib/dinheiro";
export const Route = createFileRoute("/estoque")({
  component: () => (
    <AppShell title="Estoque e custos">
      <Estoque />
    </AppShell>
  ),
});
type T = Database["public"]["Tables"];
type Operacao = "entrada" | "saida" | "peca" | "fornecedor" | "despesa";
const campo = "block w-full rounded-xl border bg-background px-3 py-2";
const bloco = "space-y-3 rounded-2xl border bg-card p-4";
function diaLocal(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
async function listar<R>(
  pagina: (inicio: number, fim: number) => PromiseLike<{ data: R[] | null; error: unknown }>,
) {
  const dados: R[] = [];
  for (let i = 0; ; i += 500) {
    const { data, error } = await pagina(i, i + 499);
    if (error || !data) throw new Error("Falha ao carregar os registros.");
    dados.push(...data);
    if (data.length < 500) return dados;
  }
}
function Estoque() {
  const ordens = useOrdens();
  const [pecas, setPecas] = useState<T["pecas_estoque"]["Row"][]>([]);
  const [fornecedores, setFornecedores] = useState<T["fornecedores"]["Row"][]>([]);
  const [movs, setMovs] = useState<T["movimentos_estoque"]["Row"][]>([]);
  const [despesas, setDespesas] = useState<T["despesas_oficina"]["Row"][]>([]);
  const [mes, setMes] = useState(() => diaLocal(new Date()).slice(0, 7));
  const [acao, setAcao] = useState<Operacao>("peca"),
    [versao, reler] = useState(0),
    [ocupado, setOcupado] = useState(false),
    [carregando, setCarregando] = useState(true),
    [erro, setErro] = useState(""),
    [aviso, setAviso] = useState("");
  const [falhaCarga, setFalhaCarga] = useState(false);
  const pedido = useRef({ assinatura: "", id: "" });
  const bloqueado = useRef(false);
  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setFalhaCarga(false);
    setErro("");
    const [ano, m] = mes.split("-").map(Number);
    if (!ano || !m) return;
    const inicio = new Date(ano, m - 1, 1),
      fim = new Date(ano, m, 1);
    Promise.all([
      listar((i, f) =>
        supabase.from("pecas_estoque").select("*").order("nome").order("id").range(i, f),
      ),
      listar((i, f) =>
        supabase.from("fornecedores").select("*").order("nome").order("id").range(i, f),
      ),
      listar((i, f) =>
        supabase
          .from("movimentos_estoque")
          .select("*")
          .gte("criado_em", inicio.toISOString())
          .lt("criado_em", fim.toISOString())
          .order("criado_em", { ascending: false })
          .order("id")
          .range(i, f),
      ),
      listar((i, f) =>
        supabase
          .from("despesas_oficina")
          .select("*")
          .gte("dia", diaLocal(inicio))
          .lt("dia", diaLocal(fim))
          .order("dia", { ascending: false })
          .order("id")
          .range(i, f),
      ),
    ])
      .then(([p, f, m, d]) => {
        if (ativo) {
          setPecas(p);
          setFornecedores(f);
          setMovs(m);
          setDespesas(d);
        }
      })
      .catch(() => {
        if (ativo) setFalhaCarga(true);
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [mes, versao]);
  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (bloqueado.current || carregando || falhaCarga) return;
    const form = e.currentTarget,
      fd = new FormData(form),
      v = (k: string) => String(fd.get(k) ?? "").trim(),
      assinatura = JSON.stringify([acao, ...fd.entries()]);
    if (pedido.current.assinatura !== assinatura)
      pedido.current = { assinatura, id: crypto.randomUUID() };
    const id = pedido.current.id;
    bloqueado.current = true;
    setOcupado(true);
    setErro("");
    setAviso("");
    try {
      const valor = acao === "entrada" || acao === "despesa" ? lerReais(v("valor")) : 0;
      if (!Number.isFinite(valor) || (acao === "despesa" && valor <= 0))
        throw new Error("Informe o valor em reais, por exemplo 1.250,00.");
      let result;
      if (acao === "peca")
        result = await supabase
          .from("pecas_estoque")
          .upsert(
            { id, nome: v("nome"), minimo: Number(v("minimo")) },
            { onConflict: "id", ignoreDuplicates: true },
          );
      else if (acao === "fornecedor")
        result = await supabase
          .from("fornecedores")
          .upsert(
            { id, nome: v("nome"), contato: v("contato") },
            { onConflict: "id", ignoreDuplicates: true },
          );
      else if (acao === "despesa")
        result = await supabase
          .from("despesas_oficina")
          .upsert(
            { id, descricao: v("nome"), dia: v("dia"), valor },
            { onConflict: "id", ignoreDuplicates: true },
          );
      else
        result = await supabase.rpc("ritmeia_movimentar_estoque", {
          p_id: id,
          p_peca: v("peca"),
          p_tipo: acao,
          p_quantidade: Number(v("quantidade")),
          p_custo: valor,
          p_fornecedor: v("fornecedor") || null,
        });
      if (result.error) {
        if (result.error.code === "23505") throw new Error("Já existe um cadastro com esse nome.");
        throw new Error(
          result.error.code === "P0001"
            ? result.error.message
            : "Não foi possível confirmar o registro. Confira os dados e tente novamente.",
        );
      }
      pedido.current = { assinatura: "", id: "" };
      form.reset();
      setMes(acao === "despesa" ? v("dia").slice(0, 7) : diaLocal(new Date()).slice(0, 7));
      setAviso("Registro salvo.");
      reler((n) => n + 1);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Falha na conexão.");
    } finally {
      bloqueado.current = false;
      setOcupado(false);
    }
  }
  const porPeca = new Map(pecas.map((p) => [p.id, p.nome]));
  const porFornecedor = new Map(fornecedores.map((f) => [f.id, f.nome]));
  const receita = ordens
    .filter((o) => {
      const d = o.concluidaEm || o.entregueEm;
      return (
        (o.status === "Pronta" || o.status === "Entregue") &&
        d &&
        diaLocal(new Date(d)).startsWith(mes)
      );
    })
    .reduce((s, o) => s + total(o), 0);
  const custo = movs
    .filter((x) => (x.estorno_de ? x.tipo === "entrada" : x.tipo === "saida"))
    .reduce((s, x) => s + (x.estorno_de ? -1 : 1) * x.quantidade * x.custo_unitario, 0);
  const gastos = despesas.reduce((s, x) => s + x.valor, 0),
    resultado = receita - custo - gastos;
  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      {falhaCarga && (
        <div role="alert" className={bloco}>
          Falha ao carregar o estoque.{" "}
          <button type="button" className="font-bold" onClick={() => reler((n) => n + 1)}>
            Tentar novamente
          </button>
        </div>
      )}
      <section className={bloco}>
        <h2 className="font-bold text-lg">O que você quer registrar?</h2>
        <label>
          <span className="sr-only">Operação</span>
          <select
            className={campo}
            value={acao}
            disabled={ocupado}
            onChange={(e) => {
              setAcao(e.target.value as Operacao);
              setErro("");
              setAviso("");
            }}
          >
            <option value="peca">Cadastrar peça</option>
            <option value="fornecedor">Cadastrar fornecedor</option>
            <option value="entrada">Entrada de peças</option>
            <option value="saida">Saída de peças</option>
            <option value="despesa">Registrar despesa</option>
          </select>
        </label>
        <p className="text-sm text-muted-foreground">
          {
            {
              peca: "Primeiro cadastre a peça. Depois escolha Entrada de peças para informar a quantidade.",
              fornecedor: "Salve os dados de quem vende as peças para a oficina.",
              entrada: "Informe quantas peças chegaram e o preço de cada uma.",
              saida:
                "Registre as peças usadas no serviço. Peças retiradas diretamente na ordem já foram descontadas.",
              despesa:
                "Inclua gastos como aluguel e luz. Não repita o custo das peças lançadas no estoque.",
            }[acao]
          }
        </p>
        <form key={acao} onSubmit={salvar} className="space-y-2">
          {["peca", "fornecedor", "despesa"].includes(acao) && (
            <label>
              {acao === "despesa" ? "Descrição" : "Nome"}
              <input name="nome" className={campo} required maxLength={160} />
            </label>
          )}
          {acao === "peca" && (
            <label>
              Estoque mínimo
              <input
                name="minimo"
                type="number"
                min="0"
                step="1"
                defaultValue="0"
                required
                className={campo}
              />
            </label>
          )}
          {acao === "fornecedor" && (
            <label>
              Contato
              <input name="contato" maxLength={200} className={campo} />
            </label>
          )}
          {(acao === "entrada" || acao === "saida") && (
            <>
              <label>
                Peça
                <select name="peca" required defaultValue="" className={campo}>
                  <option value="" disabled>
                    Selecione uma peça
                  </option>
                  {pecas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome} · {p.saldo} em estoque
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Quantidade
                <input
                  type="number"
                  name="quantidade"
                  min="1"
                  step="1"
                  required
                  className={campo}
                />
              </label>
            </>
          )}
          {acao === "entrada" && (
            <label>
              Fornecedor
              <select name="fornecedor" className={campo}>
                <option value="">Sem fornecedor informado</option>
                {fornecedores.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(acao === "entrada" || acao === "despesa") && (
            <label>
              {acao === "entrada" ? "Custo por unidade (R$)" : "Valor da despesa (R$)"}
              <input
                name="valor"
                inputMode="decimal"
                placeholder="Ex.: 1.250,00"
                required
                className={campo}
              />
            </label>
          )}
          {acao === "despesa" && (
            <label>
              Data da despesa
              <input
                className={campo}
                type="date"
                name="dia"
                defaultValue={diaLocal(new Date())}
                required
              />
            </label>
          )}
          <button
            className="min-h-11 rounded-xl bg-accent px-4 font-bold text-accent-foreground"
            disabled={ocupado || carregando || falhaCarga}
          >
            Salvar lançamento
          </button>
        </form>
        {erro && (
          <p role="alert">
            {erro} <button onClick={() => reler((n) => n + 1)}>Atualizar</button>
          </p>
        )}
        {aviso && <p role="status">{aviso}</p>}
      </section>
      <section hidden={carregando || falhaCarga} className={bloco}>
        <h2 className="font-bold">Peças e reposição</h2>
        {pecas.length === 0 ? (
          <p>Nenhuma peça cadastrada.</p>
        ) : (
          pecas.map((p) => (
            <p key={p.id}>
              {p.nome} · {p.saldo} un. · mínimo {p.minimo}{" "}
              {p.saldo <= p.minimo && <strong>· Repor estoque</strong>}
            </p>
          ))
        )}
      </section>
      <section className={bloco}>
        <h2 className="font-bold">Resultado operacional estimado</h2>
        <label>
          Mês de referência
          <input
            value={mes}
            onChange={(e) => {
              if (e.target.value) setMes(e.target.value);
            }}
            type="month"
            className={campo}
          />
        </label>
        {falhaCarga ? (
          <p>Resultado indisponível.</p>
        ) : carregando ? (
          <p>Carregando…</p>
        ) : (
          <>
            <p>Valor das OS concluídas no mês: {moeda(receita)}</p>
            <p>Custo das peças que saíram do estoque: {moeda(custo)}</p>
            <p>Despesas lançadas: {moeda(gastos)}</p>
            <p>
              <strong>Resultado: {moeda(resultado)}</strong> · Margem:{" "}
              {receita
                ? ((resultado / receita) * 100).toLocaleString("pt-BR", {
                    maximumFractionDigits: 1,
                  }) + "%"
                : "sem receita no período"}
            </p>
          </>
        )}
      </section>
      <section hidden={carregando || falhaCarga} className={bloco}>
        <h2 className="font-bold">Movimentos do mês</h2>
        {movs.length === 0 ? (
          <p>Nenhuma movimentação.</p>
        ) : (
          movs.map((x) => (
            <p key={x.id}>
              {new Date(x.criado_em).toLocaleDateString("pt-BR")} ·{" "}
              {x.tipo === "saida" ? "Saída" : "Entrada"} · {porPeca.get(x.peca_id)} · {x.quantidade}{" "}
              un. × {moeda(x.custo_unitario)}{" "}
              {x.estorno_de ? (
                " · Estorno"
              ) : x.estornado ? (
                " · Estornado"
              ) : x.ordem_id ? (
                " · Retirada na ordem"
              ) : (
                <button
                  className="px-2 font-bold underline"
                  disabled={ocupado}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Estornar este movimento de " +
                          x.quantidade +
                          " unidade(s) de " +
                          porPeca.get(x.peca_id) +
                          "?",
                      )
                    )
                      return;
                    setOcupado(true);
                    try {
                      const r = await supabase.rpc("ritmeia_estornar", { p_movimento: x.id });
                      if (r.error)
                        window.alert(
                          r.error.code === "P0001" ? r.error.message : "Não foi possível estornar.",
                        );
                      else reler((n) => n + 1);
                    } finally {
                      setOcupado(false);
                    }
                  }}
                >
                  Estornar
                </button>
              )}
              {x.fornecedor_id && "· " + (porFornecedor.get(x.fornecedor_id) ?? "")}
            </p>
          ))
        )}
        <h3 className="font-bold">Despesas do mês</h3>
        {despesas.length === 0 ? (
          <p>Nenhuma despesa.</p>
        ) : (
          despesas.map((d) => (
            <p key={d.id}>
              {d.dia.split("-").reverse().join("/")} · {d.descricao} · {moeda(d.valor)}
            </p>
          ))
        )}
      </section>
      <details hidden={carregando || falhaCarga} className={bloco}>
        <summary>Fornecedores ({fornecedores.length})</summary>
        {fornecedores.map((f) => (
          <p key={f.id}>
            {f.nome} · {f.contato || "Sem contato informado"}
          </p>
        ))}
      </details>
    </div>
  );
}
