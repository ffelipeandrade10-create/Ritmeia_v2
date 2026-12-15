import { normalizar } from "@/lib/busca-ordem";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  criarCliente,
  criarEquipamento,
  semSerie,
  avisarDuplicata,
  useClientes,
  useEquipamentos,
  type Cliente,
} from "@/lib/clientes-store";
import { fotoDeEntrada, salvarEntrada } from "@/lib/entrada";
import { criarOrdem, usuarioDaOficina } from "@/lib/oficina-store";

export const Route = createFileRoute("/nova")({
  validateSearch: (s: Record<string, unknown>): { cliente?: string; maquina?: string } => ({
    ...(typeof s["cliente"] === "string" ? { cliente: s["cliente"] } : {}),
    ...(typeof s["maquina"] === "string" ? { maquina: s["maquina"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Nova entrada — Ritmeia" },
      {
        name: "description",
        content: "Cadastro rápido de máquina recebida na oficina com ordem de serviço automática.",
      },
      { property: "og:title", content: "Nova entrada — Ritmeia" },
      { property: "og:description", content: "Cadastro rápido de máquina recebida na oficina." },
    ],
  }),
  component: Nova,
});

const campo =
  "w-full rounded-xl border border-input bg-card px-4 py-3 text-base text-foreground outline-none focus:border-accent";
const rotulo = "mb-1 block text-sm font-semibold text-foreground";

const campos = {
  cliente: "",
  tipoMaquina: "",
  problema: "",
  telefone: "",
  marca: "",
  modelo: "",
  serie: "",
  observacoes: "",
  acessorios: "",
  prazo: "",
};
function novoRascunho() {
  return {
    f: { ...campos },
    fotos: [] as string[],
    clienteId: "",
    equipamentoId: "",
    buscaCliente: "",
    salvarMaquina: true,
    requisicaoId: crypto.randomUUID(),
    clienteRequisicaoId: crypto.randomUUID(),
    equipamentoRequisicaoId: crypto.randomUUID(),
    ordemCriadaId: "" as string | undefined,
    divergente: false,
  };
}
function abrirRascunho(chave: string) {
  const novo = novoRascunho();
  try {
    const v = JSON.parse(sessionStorage.getItem(chave) || "null");
    if (
      v &&
      Object.keys(campos).every((k) => typeof v.f?.[k] === "string") &&
      Array.isArray(v.fotos) &&
      v.fotos.length <= 3 &&
      v.fotos.every(
        (x: unknown) => typeof x === "string" && x.startsWith("data:image/jpeg;base64,"),
      ) &&
      [
        "clienteId",
        "equipamentoId",
        "buscaCliente",
        "requisicaoId",
        "clienteRequisicaoId",
        "equipamentoRequisicaoId",
      ].every((k) => typeof v[k] === "string") &&
      typeof v.salvarMaquina === "boolean"
    )
      return v as typeof novo;
  } catch {
    /* A damaged or unavailable draft must not block intake. */
  }
  return novo;
}
function Nova() {
  return (
    <AppShell title="Nova entrada" subtitle="Só três campos obrigatórios">
      <EntradaAutenticada />
    </AppShell>
  );
}
function EntradaAutenticada() {
  const dono = usuarioDaOficina();
  const [versao, reiniciar] = useState(0);
  return dono ? (
    <Formulario
      key={dono + ":" + versao}
      chave={"ritmeia-entrada-v1:" + dono}
      reiniciar={() => reiniciar((v) => v + 1)}
    />
  ) : null;
}
function Formulario({ chave, reiniciar }: { chave: string; reiniciar: () => void }) {
  const navigate = useNavigate();
  const clientes = useClientes();
  const pedido = Route.useSearch().cliente;
  const maquinasSalvas = useEquipamentos();
  const repeticao = Route.useSearch().maquina;
  const anterior = maquinasSalvas.find((m) => m.id === repeticao && m.clienteId === pedido);
  const indicado = clientes.find((c) => c.id === pedido);
  const [inicial] = useState(() => {
    const r = abrirRascunho(chave);
    if (!indicado || Object.values(r.f).some(Boolean) || r.fotos.length) return r;
    return {
      ...r,
      clienteId: indicado.id,
      equipamentoId: anterior?.id ?? "",
      buscaCliente: indicado.nome,
      f: {
        ...r.f,
        cliente: indicado.nome,
        telefone: indicado.telefone ?? "",
        tipoMaquina: anterior?.tipo ?? "",
        marca: anterior?.marca ?? "",
        modelo: anterior?.modelo ?? "",
        serie: anterior?.serie ?? "",
      },
    };
  });
  const equipamentos = useEquipamentos();
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const { requisicaoId } = inicial;
  const [clienteRequisicaoId, setClienteRequisicaoId] = useState(inicial.clienteRequisicaoId);
  const [equipamentoRequisicaoId, setEquipamentoRequisicaoId] = useState(
    inicial.equipamentoRequisicaoId,
  );
  const [divergente, setDivergente] = useState(!!inicial.divergente);
  const [ordemCriadaId, setOrdemCriadaId] = useState(inicial.ordemCriadaId ?? "");
  const [clienteId, setClienteId] = useState(inicial.clienteId);
  const [equipamentoId, setEquipamentoId] = useState(inicial.equipamentoId);
  const [buscaCliente, setBuscaCliente] = useState(inicial.buscaCliente);
  const [salvarMaquina, setSalvarMaquina] = useState(inicial.salvarMaquina);
  const [f, setF] = useState(inicial.f);
  const [fotos, setFotos] = useState<string[]>(inicial.fotos);
  const [preparando, setPreparando] = useState(false);
  const [avisoRascunho, setAvisoRascunho] = useState("");
  const concluido = useRef(false);
  useEffect(() => {
    if (concluido.current) return;
    try {
      sessionStorage.setItem(
        chave,
        JSON.stringify({
          f,
          fotos,
          clienteId,
          equipamentoId,
          buscaCliente,
          salvarMaquina,
          requisicaoId,
          clienteRequisicaoId,
          equipamentoRequisicaoId,
          ordemCriadaId,
          divergente,
        }),
      );
    } catch {
      setAvisoRascunho("Não foi possível guardar o rascunho nesta aba.");
    }
  }, [
    chave,
    f,
    fotos,
    clienteId,
    equipamentoId,
    buscaCliente,
    salvarMaquina,
    requisicaoId,
    clienteRequisicaoId,
    equipamentoRequisicaoId,
    ordemCriadaId,
    divergente,
  ]);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    if (k === "telefone") setClienteRequisicaoId(crypto.randomUUID());
    if (["tipoMaquina", "marca", "modelo", "serie"].includes(k))
      setEquipamentoRequisicaoId(crypto.randomUUID());
    setF((p) => ({ ...p, [k]: e.target.value }));
  };

  const selecionado = clientes.find((cliente) => cliente.id === clienteId);
  const sugestoes = useMemo(() => {
    const termo = normalizar(buscaCliente);
    if (!termo || clienteId) return [];
    const digitos = /^[+()0-9 .-]+$/.test(termo) ? termo.replace(/\D/g, "") : "";
    return clientes
      .filter((cliente) => {
        const texto = [cliente.nome, cliente.telefone, cliente.documento]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("pt-BR");
        return (
          normalizar(texto).includes(termo) ||
          (!!digitos &&
            [cliente.telefone, cliente.documento].some((valor) =>
              valor?.replace(/\D/g, "").includes(digitos),
            ))
        );
      })
      .slice(0, 6);
  }, [buscaCliente, clienteId, clientes]);

  const maquinas = useMemo(
    () => equipamentos.filter((equipamento) => equipamento.clienteId === clienteId),
    [clienteId, equipamentos],
  );

  function selecionarCliente(cliente: Cliente) {
    setEquipamentoRequisicaoId(crypto.randomUUID());
    setClienteId(cliente.id);
    setErro("");
    setBuscaCliente(cliente.nome);
    setEquipamentoId("");
    setF((p) => ({
      ...p,
      cliente: cliente.nome,
      telefone: cliente.telefone ?? "",
      tipoMaquina: "",
      marca: "",
      modelo: "",
      serie: "",
    }));
  }

  function trocarCliente(value: string) {
    setClienteRequisicaoId(crypto.randomUUID());
    setEquipamentoRequisicaoId(crypto.randomUUID());
    setBuscaCliente(value);
    setErro("");
    if (!clienteId && !equipamentoId) {
      setF((p) => ({ ...p, cliente: value }));
      return;
    }
    setClienteId("");
    setEquipamentoId("");
    setF((p) => ({
      ...p,
      cliente: value,
      telefone: "",
      tipoMaquina: "",
      marca: "",
      modelo: "",
      serie: "",
    }));
  }

  function selecionarMaquina(id: string) {
    setEquipamentoId(id);
    if (!id) {
      setF((p) => ({ ...p, tipoMaquina: "", marca: "", modelo: "", serie: "" }));
      return;
    }
    const maquina = equipamentos.find((equipamento) => equipamento.id === id);
    if (!maquina) return;
    setF((p) => ({
      ...p,
      tipoMaquina: maquina.tipo,
      marca: maquina.marca ?? "",
      modelo: maquina.modelo ?? "",
      serie: maquina.serie ?? "",
    }));
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.cliente.trim() || !f.tipoMaquina.trim() || !f.problema.trim()) {
      const faltou = !f.cliente.trim()
        ? "busca-cliente"
        : !f.tipoMaquina
          ? "tipo-maquina"
          : "problema";
      document.getElementById(faltou)?.focus();
      setErro("Preencha o nome, o tipo de máquina e o problema para salvar.");
      return;
    }
    if (!clienteId && /^[+()0-9 ./-]+$/.test(f.cliente.trim())) {
      setErro("Escolha o cadastro na lista ou informe o nome do novo cliente.");
      document.getElementById("busca-cliente")?.focus();
      return;
    }
    if (divergente || salvando || preparando) return;
    setSalvando(true);
    setErro("");
    try {
      let ordemId = ordemCriadaId;
      if (!ordemId) {
        let clienteVinculadoId = clienteId;
        if (!clienteVinculadoId) {
          const dados = {
            nome: f.cliente.trim(),
            telefone: f.telefone.trim() || undefined,
          };
          if (!avisarDuplicata(dados.telefone)) return;
          const cliente = await criarCliente(dados, clienteRequisicaoId);
          if (cliente.nome !== dados.nome || (cliente.telefone ?? "") !== (dados.telefone ?? ""))
            throw Error(
              "Este cadastro já existe com dados diferentes. Escolha o cliente na lista.",
            );
          clienteVinculadoId = cliente.id;
          setClienteId(cliente.id);
          setClienteRequisicaoId(crypto.randomUUID());
        }

        let maquinaVinculadaId = equipamentoId;
        if (!maquinaVinculadaId && salvarMaquina) {
          const maquina = await criarEquipamento(
            clienteVinculadoId,
            {
              tipo: f.tipoMaquina.trim(),
              marca: f.marca.trim() || undefined,
              modelo: f.modelo.trim() || undefined,
              serie: semSerie.test(f.serie.trim()) ? undefined : f.serie.trim() || undefined,
            },
            equipamentoRequisicaoId,
          );
          maquinaVinculadaId = maquina.id;
          setEquipamentoId(maquina.id);
          setEquipamentoRequisicaoId(crypto.randomUUID());
        }

        const nova = await criarOrdem(
          {
            cliente: f.cliente.trim(),
            clienteId: clienteVinculadoId,
            equipamentoId: maquinaVinculadaId || undefined,
            tipoMaquina: f.tipoMaquina.trim(),
            problema: f.problema.trim(),
            telefone: f.telefone.trim() || undefined,
            marca: f.marca.trim() || undefined,
            modelo: f.modelo.trim() || undefined,
            serie: semSerie.test(f.serie.trim()) ? undefined : f.serie.trim() || undefined,
            observacoes: f.observacoes.trim() || undefined,
            prazo: f.prazo ? new Date(f.prazo + "T12:00:00").toISOString() : undefined,
          },
          requisicaoId,
        );
        ordemId = nova.id;
        setOrdemCriadaId(nova.id);
        if (
          nova.clienteId !== clienteVinculadoId ||
          nova.equipamentoId !== (maquinaVinculadaId || undefined) ||
          (nova.telefone ?? "") !== f.telefone.trim() ||
          (nova.observacoes ?? "") !== f.observacoes.trim() ||
          (nova.marca ?? "") !== f.marca.trim() ||
          (nova.modelo ?? "") !== f.modelo.trim() ||
          (nova.serie ?? "") !== (semSerie.test(f.serie.trim()) ? "" : f.serie.trim()) ||
          (nova.prazo ? Date.parse(nova.prazo) : 0) !==
            (f.prazo ? new Date(f.prazo + "T12:00:00").getTime() : 0) ||
          nova.cliente !== f.cliente.trim() ||
          nova.tipoMaquina !== f.tipoMaquina.trim() ||
          nova.problema !== f.problema.trim()
        ) {
          setDivergente(true);
          throw new Error(
            `Esta entrada já tinha sido salva como ${nova.numero}. Abra a ordem para corrigir os dados.`,
          );
        }
      }
      await salvarEntrada(ordemId, { acessorios: f.acessorios.trim(), fotos });
      concluido.current = true;
      try {
        sessionStorage.removeItem(chave);
      } catch {
        /* storage unavailable */
      }
      navigate({ to: "/ordem/$id", params: { id: ordemId } });
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Falha ao salvar a ordem.");
    } finally {
      setSalvando(false);
    }
  }

  const tipos = [
    "Motosserra",
    "Roçadeira",
    "Gerador",
    "Cortador de grama",
    "Motobomba",
    "Lavadora de alta pressão",
    "Máquina agrícola",
    "Outro",
  ];

  return (
    <form onSubmit={salvar} className="mx-auto max-w-2xl space-y-5">
      {indicado &&
        (inicial.clienteId !== indicado.id ||
          (repeticao && inicial.equipamentoId !== repeticao)) && (
          <p role="alert" className="rounded-xl bg-warning/20 p-4">
            Existe uma entrada em andamento. Termine ou descarte o rascunho antes de começar a
            entrada de {indicado.nome}.
          </p>
        )}
      <p className="text-sm text-muted-foreground">
        Preencha os campos com <strong>*</strong>. Fotos e acessórios podem ser incluídos depois.
      </p>
      <fieldset className="min-w-0 space-y-5" disabled={!!ordemCriadaId || salvando}>
        <section className="rounded-2xl border border-border bg-card p-4 shadow-[0_3px_14px_rgba(31,35,40,0.025)] sm:p-5">
          <div className="mb-3">
            <h2 className="text-lg font-extrabold tracking-tight">1. Quem trouxe a máquina?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              No piloto, use um código como Ficha A-042. Deixe nomes, contatos, documentos e fotos
              de clientes fora do sistema.
            </p>{" "}
          </div>

          <div className="relative">
            <label className={rotulo} htmlFor="busca-cliente">
              Nome do cliente *
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-10 left-4 h-5 w-5 text-muted-foreground"
            />
            <input
              id="busca-cliente"
              required
              className={campo + " pl-11"}
              autoComplete="off"
              value={buscaCliente}
              onChange={(e) => trocarCliente(e.target.value)}
              placeholder="Ex.: João Pereira"
            />
            {sugestoes.length ? (
              <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-border bg-card shadow-xl">
                {sugestoes.map((cliente) => (
                  <button
                    key={cliente.id}
                    type="button"
                    onClick={() => selecionarCliente(cliente)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-border px-4 py-3 text-left last:border-b-0 hover:bg-secondary"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{cliente.nome}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {cliente.telefone || cliente.documento || "Sem contato"}
                      </span>
                    </span>
                    <span className="text-xs font-bold text-accent">Usar</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {!clienteId && /^[+()0-9 ./-]+$/.test(buscaCliente.trim()) && (
            <p className="mt-2 text-sm font-semibold">
              Escolha o cliente na lista. Para cadastrar alguém novo, digite o nome no lugar do
              número.
            </p>
          )}
          {selecionado ? (
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-success/10 p-3 text-sm">
              <Check className="h-5 w-5 shrink-0 text-success" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{selecionado.nome}</p>
                <p className="truncate text-xs text-muted-foreground">
                  Cadastro salvo · {selecionado.telefone || "sem telefone"}
                </p>
              </div>
              <Link
                to="/cliente/$id"
                params={{ id: selecionado.id }}
                className="shrink-0 text-xs font-bold text-accent"
              >
                Ver cadastro
              </Link>
            </div>
          ) : buscaCliente.trim() && !/^[+()0-9 ./-]+$/.test(buscaCliente.trim()) ? (
            <div className="mt-3 rounded-xl bg-secondary/60 p-3 text-sm">
              <p className="flex items-center gap-2 font-bold">
                <UserPlus className="h-4 w-4" /> Novo cliente
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                “{buscaCliente.trim()}” será salvo no cadastro ao criar a OS.
              </p>
              <label className="mt-3 block">
                <span className={rotulo}>Telefone</span>
                <input
                  className={campo}
                  inputMode="tel"
                  value={f.telefone}
                  onChange={set("telefone")}
                  placeholder="Opcional, mas ajuda a localizar depois"
                />
              </label>
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-[0_3px_14px_rgba(31,35,40,0.025)] sm:p-5">
          <div className="mb-3">
            <h2 className="text-lg font-extrabold tracking-tight">2. Qual é a máquina?</h2>{" "}
          </div>

          {clienteId && maquinas.length ? (
            <div className="mb-4">
              <label className={rotulo} htmlFor="maquina-cadastrada">
                Máquina já cadastrada
              </label>
              <select
                id="maquina-cadastrada"
                className={campo}
                value={equipamentoId}
                onChange={(e) => selecionarMaquina(e.target.value)}
              >
                <option value="">Cadastrar outra máquina nesta OS</option>
                {maquinas.map((maquina) => (
                  <option key={maquina.id} value={maquina.id}>
                    {maquina.apelido ? maquina.apelido + " · " : ""}
                    {maquina.tipo}
                    {maquina.marca ? " · " + maquina.marca : ""}
                    {maquina.modelo ? " " + maquina.modelo : ""}
                    {maquina.serie ? " · Série " + maquina.serie : ""}
                  </option>
                ))}
              </select>
              {equipamentoId ? (
                <p className="mt-2 text-xs text-success">
                  Dados preenchidos a partir da máquina salva no cadastro.
                </p>
              ) : null}
            </div>
          ) : null}

          <div>
            <div>
              <label className={rotulo} htmlFor="tipo-maquina">
                Tipo de máquina *
              </label>
              <select
                id="tipo-maquina"
                required
                className={campo}
                value={f.tipoMaquina}
                onChange={set("tipoMaquina")}
              >
                <option value="">Selecione</option>
                {f.tipoMaquina && !tipos.includes(f.tipoMaquina) && (
                  <option value={f.tipoMaquina}>{f.tipoMaquina}</option>
                )}
                {tipos.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <details
              className="mt-2"
              open={Boolean(
                inicial.f.marca || inicial.f.modelo || inicial.f.serie || equipamentoId,
              )}
            >
              <summary className="text-sm text-accent py-3 font-bold cursor-pointer">
                Marca, modelo e número de série
              </summary>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={rotulo} htmlFor="marca">
                    Marca
                  </label>
                  <input className={campo} id="marca" value={f.marca} onChange={set("marca")} />
                </div>
                <div>
                  <label className={rotulo} htmlFor="modelo">
                    Modelo
                  </label>
                  <input className={campo} id="modelo" value={f.modelo} onChange={set("modelo")} />
                </div>
                <div>
                  <label className={rotulo} htmlFor="serie">
                    Número de série
                  </label>
                  <input className={campo} id="serie" value={f.serie} onChange={set("serie")} />
                </div>
              </div>
            </details>
          </div>
          {!equipamentoId ? (
            <label className="mt-2 flex cursor-pointer items-start gap-3 py-2">
              <input
                type="checkbox"
                checked={salvarMaquina}
                onChange={(e) => setSalvarMaquina(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
              />
              <span>
                <span className="block text-sm font-bold">
                  Salvar máquina no cadastro do cliente
                </span>
              </span>
            </label>
          ) : null}
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-[0_3px_14px_rgba(31,35,40,0.025)] sm:p-5">
          <div className="mb-3">
            <h2 className="text-lg font-extrabold tracking-tight">3. O que aconteceu?</h2>{" "}
          </div>
          <div className="space-y-4">
            <div>
              <label className={rotulo} htmlFor="problema">
                Problema relatado *
              </label>
              <textarea
                id="problema"
                required
                className={campo}
                rows={3}
                value={f.problema}
                onChange={set("problema")}
                placeholder="O que o cliente relatou"
              />
            </div>
            <details open={Boolean(inicial.f.prazo || inicial.f.observacoes)}>
              <summary className="text-accent font-bold cursor-pointer text-sm py-3">
                Prazo e observações
              </summary>
              <div className="mb-3">
                <label className={rotulo} htmlFor="prazo">
                  Prazo de conclusão
                </label>
                <input
                  className={campo}
                  type="date"
                  id="prazo"
                  value={f.prazo}
                  onChange={set("prazo")}
                />
              </div>
              <div>
                <label className={rotulo} htmlFor="observacoes">
                  Observações
                </label>
                <textarea
                  className={campo}
                  rows={2}
                  id="observacoes"
                  value={f.observacoes}
                  onChange={set("observacoes")}
                />
              </div>
            </details>
          </div>
        </section>
      </fieldset>
      <details
        className="space-y-3 rounded-2xl border bg-card px-4 py-1"
        open={Boolean(inicial.f.acessorios || inicial.fotos.length || ordemCriadaId)}
      >
        <summary className="py-3 cursor-pointer font-bold">Fotos e acessórios</summary>
        <label className={rotulo}>
          Acessórios entregues
          <textarea
            className={campo}
            maxLength={1500}
            value={f.acessorios}
            onChange={set("acessorios")}
            placeholder="Ex.: lâmina e cinto"
          />
        </label>
        <label className={rotulo}>
          Fotos da entrada (até 3)
          <input
            className={campo}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={preparando || salvando || fotos.length === 3}
            onChange={async (e) => {
              const arquivos = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (arquivos.length + fotos.length > 3) {
                setErro("Escolha até três fotos no total.");
                return;
              }
              setPreparando(true);
              setErro("");
              try {
                const convertidas: string[] = [];
                for (const arquivo of arquivos) convertidas.push(await fotoDeEntrada(arquivo));
                setFotos((v) => [...v, ...convertidas]);
              } catch (error) {
                setErro(
                  error instanceof Error ? error.message : "Não foi possível preparar a foto.",
                );
              } finally {
                setPreparando(false);
              }
            }}
          />
        </label>
        {fotos.map((src, i) => (
          <div key={i} className="flex items-center gap-3">
            <img src={src} alt={`Foto selecionada ${i + 1}`} className="w-20" />
            <button
              type="button"
              disabled={preparando || salvando}
              onClick={() => setFotos((v) => v.filter((_, j) => i !== j))}
            >
              Remover foto {i + 1}
            </button>
          </div>
        ))}
      </details>
      <p role="status" className="text-sm text-muted-foreground">
        {avisoRascunho ||
          (preparando
            ? "Preparando fotos…"
            : "O rascunho fica nesta aba até salvar a entrada ou sair da conta.")}
      </p>
      {ordemCriadaId ? (
        <div className="rounded-xl bg-warning/20 p-4 text-sm">
          {divergente ? (
            <p>
              Os dados salvos são diferentes deste rascunho. Abra a ordem para conferir e
              complementar as fotos.
            </p>
          ) : (
            <p>
              A ordem já foi criada. Este botão agora salva só as fotos e os acessórios. Outras
              correções devem ser feitas na própria ordem. Para começar outra entrada, toque em
              Descartar rascunho.
            </p>
          )}
          <Link
            to="/ordem/$id"
            params={{ id: ordemCriadaId }}
            className="inline-flex min-h-11 items-center font-bold underline"
          >
            Abrir a ordem criada
          </Link>
        </div>
      ) : null}
      {erro ? (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {erro}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={divergente || salvando || preparando}
        className="min-h-14 w-full rounded-2xl bg-accent px-4 py-4 text-base font-extrabold text-accent-foreground shadow-sm disabled:opacity-50 active:opacity-90"
      >
        {salvando
          ? "Salvando entrada…"
          : ordemCriadaId
            ? "Salvar fotos e acessórios"
            : "Salvar entrada"}
      </button>
      <p className="pb-4 text-center text-xs text-muted-foreground">
        O número da OS, a data e a hora são gerados automaticamente.
      </p>
      {(Object.values(f).some(Boolean) || fotos.length > 0) && (
        <button
          type="button"
          className="block mx-auto min-h-11 font-semibold text-muted-foreground"
          disabled={salvando || preparando}
          onClick={() => {
            if (!window.confirm("Descartar os dados e as fotos deste rascunho?")) return;
            try {
              sessionStorage.removeItem(chave);
            } catch {
              setErro("Não foi possível apagar o rascunho nesta aba.");
              return;
            }
            reiniciar();
          }}
        >
          Descartar rascunho
        </button>
      )}
    </form>
  );
}
