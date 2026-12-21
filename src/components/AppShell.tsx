import { Privacidade } from "@/components/Privacidade";
import { MinhaConta } from "./MinhaConta";
import {
  type Conta,
  multi,
  comoGestor,
  oficinaDaRequisicao,
  trocarEmpresa,
  escolherNestaAba,
  escolhaTemporaria,
  iniciarEmpresa,
  pessoaDaSessao,
  sairDaEmpresa,
} from "@/lib/empresa";
import { Conexao, Relatar } from "./Piloto";
import { Link } from "@tanstack/react-router";
import {
  Home,
  ClipboardList,
  CalendarDays,
  Wallet,
  Users,
  Plus,
  LogOut,
  Menu,
  X,
  Boxes,
  UsersRound,
  RefreshCw,
} from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, createContext, useContext, useEffect, useState, useRef } from "react";
import { loadOrdens, limparOrdens, selecionarUsuario } from "@/lib/oficina-store";
import { loadClientes, limparClientes, selecionarUsuarioClientes } from "@/lib/clientes-store";
import { supabase } from "@/integrations/supabase/client";
import { RitmeiaBrand, RitmeiaSymbol } from "@/components/RitmeiaBrand";

const nav = [
  { to: "/", label: "Início", icon: Home },
  { to: "/ordens", label: "Ordens", icon: ClipboardList },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/financeiro", label: "Financeiro", icon: Wallet },
] as const;

const atalhos = [
  ...nav,
  { to: "/estoque", label: "Estoque e custos", icon: Boxes },
  { to: "/equipe", label: "Equipe", icon: UsersRound },
] as const;
function irParaLogin() {
  const next = window.location.pathname + window.location.search;
  window.location.href = "/login?next=" + encodeURIComponent(next);
}

function horaAgora() {
  return new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
function useDadosDaOficina() {
  const [conta, definirConta] = useState<Conta | null>(null);
  const [pronto, setPronto] = useState(false);
  const [erroCarga, setErroCarga] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [avisoAtualizacao, setAvisoAtualizacao] = useState(false);
  const [hora, marcar] = useState("");
  const [atualizando, atualizar] = useState(false);
  const sequencia = useRef(0);
  const sincronizando = useRef(false);
  const sincronizar = useCallback(async () => {
    if (sincronizando.current) return;
    sincronizando.current = true;
    const n = ++sequencia.current;
    atualizar(true);
    try {
      if (comoGestor()) {
        const r = await supabase.rpc("ritmeia_conta");
        if (r.error || !r.data) throw Error();
        if (!r.data.oficinas.some((o) => o.id === oficinaDaRequisicao() && o.gestor)) {
          window.location.replace("/");
          return;
        }
      }
      await Promise.all([loadOrdens(), loadClientes()]);
      if (n === sequencia.current) {
        marcar(horaAgora());
        setAvisoAtualizacao(false);
      }
    } catch {
      if (n === sequencia.current) setAvisoAtualizacao(true);
    } finally {
      sincronizando.current = false;
      if (n === sequencia.current) atualizar(false);
    }
  }, []);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregando(true);
      setErroCarga("");
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session) {
          if (ativo) irParaLogin();
          return;
        }
        if (!ativo) return;
        const titular = data.session.user.id;
        let oficina = titular;
        if (multi) {
          const r = await supabase.rpc("ritmeia_conta");
          if (!ativo) return;
          if (r.error || !r.data) throw Error("Falha ao consultar as oficinas. Confira a conexão.");
          oficina = iniciarEmpresa(titular, r.data);
          definirConta(r.data);
          if (!oficina) return;
        }
        selecionarUsuario(oficina);
        selecionarUsuarioClientes(oficina);
        await Promise.all([loadOrdens(), loadClientes()]);
        if (ativo) {
          setPronto(true);
          marcar(horaAgora());
          setAvisoAtualizacao(false);
        }
      } catch (error) {
        if (ativo)
          setErroCarga(error instanceof Error ? error.message : "Falha ao carregar ordens.");
      } finally {
        if (ativo) setCarregando(false);
      }
    }
    void carregar();
    const { data } = supabase.auth.onAuthStateChange((e, session) => {
      if (e === "SIGNED_OUT") {
        try {
          for (const key of Object.keys(sessionStorage))
            if (
              key.startsWith("ritmeia-empresa:") ||
              key.startsWith("ritmeia-item-v1:") ||
              key.startsWith("ritmeia-entrada-v1:") ||
              key.startsWith("ritmeia-pgto-v1:")
            )
              sessionStorage.removeItem(key);
        } catch {
          /* Storage may be disabled. */
        }

        sairDaEmpresa();
        definirConta(null);
        setPronto(false);
        limparOrdens();
        limparClientes();
        irParaLogin();
      } else if (e === "SIGNED_IN" && session) {
        if (multi) {
          if (pessoaDaSessao() && pessoaDaSessao() !== session.user.id) {
            sairDaEmpresa();
            limparOrdens();
            limparClientes();
            setPronto(false);
            window.location.replace("/");
          }
          return;
        }
        const mudouOrdens = selecionarUsuario(session.user.id);
        const mudouClientes = selecionarUsuarioClientes(session.user.id);
        if (mudouOrdens || mudouClientes) {
          setPronto(false);
          atualizar(false);
          setTentativa((n) => n + 1);
        }
      }
    });
    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, [tentativa]);

  useEffect(() => {
    if (!pronto) return;

    let ultimaAtualizacao = 0;

    // Uma falha aqui só avisa: a tela continua aberta para não perder o que foi digitado.
    const atualizarAoRetomar = () => {
      if (document.visibilityState !== "visible") return;
      const agora = Date.now();
      if (agora - ultimaAtualizacao < 5_000) return;
      ultimaAtualizacao = agora;

      void sincronizar();
    };
    const timer = window.setInterval(atualizarAoRetomar, 60000);
    window.addEventListener("online", sincronizar);
    window.addEventListener("focus", atualizarAoRetomar);
    document.addEventListener("visibilitychange", atualizarAoRetomar);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", sincronizar);
      window.removeEventListener("focus", atualizarAoRetomar);
      document.removeEventListener("visibilitychange", atualizarAoRetomar);
    };
  }, [pronto, sincronizar]);

  return {
    conta,
    pronto,
    erroCarga,
    carregando,
    avisoAtualizacao,
    sincronizar,
    hora,
    atualizando,
    setTentativa,
  };
}
const Dados = createContext<ReturnType<typeof useDadosDaOficina> | null>(null);
export function OficinaCompartilhada({ children }: { children: ReactNode }) {
  const estado = useDadosDaOficina();
  return (
    <Dados.Provider value={estado}>
      {estado.pronto && <Conexao />}
      {multi && !estado.pronto ? (
        <main className="max-w-md p-6 mx-auto mt-12">
          <h1 className="font-bold text-xl mb-4">Ritmeia</h1>
          {estado.erroCarga ? (
            <div role="alert">
              <p>{estado.erroCarga}</p>
              <button
                type="button"
                className="min-h-12 font-semibold"
                onClick={() => estado.setTentativa((n) => n + 1)}
              >
                Tentar novamente
              </button>
              <button
                type="button"
                className="min-h-12 ml-4"
                onClick={() => void supabase.auth.signOut({ scope: "local" })}
              >
                Sair da conta
              </button>
            </div>
          ) : estado.conta && !estado.carregando && !oficinaDaRequisicao() ? (
            <div className="space-y-3">
              <h2 className="font-semibold">Onde você vai trabalhar?</h2>
              {estado.conta.oficinas.map((o) => (
                <button
                  key={o.id}
                  className="block w-full rounded-xl border bg-card p-4 text-left font-semibold"
                  onClick={() =>
                    trocarEmpresa(o.id, () => {
                      escolherNestaAba(o.id);
                      estado.setTentativa((n) => n + 1);
                    })
                  }
                >
                  {o.nome}
                  <span className="block text-sm font-normal">
                    {o.gestor ? "Compartilhada · Gestor" : "Minha oficina"}
                  </span>
                </button>
              ))}
              <button onClick={() => void supabase.auth.signOut({ scope: "local" })}>
                Sair da conta
              </button>
            </div>
          ) : (
            <p role="status">Abrindo sua oficina…</p>
          )}
        </main>
      ) : (
        children
      )}
    </Dados.Provider>
  );
}
export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const menu = useRef<HTMLDialogElement>(null);
  const estado = useContext(Dados);
  if (!estado) throw Error("Tela fora da área da oficina");
  const {
    pronto,
    erroCarga,
    carregando,
    avisoAtualizacao,
    sincronizar,
    hora,
    atualizando,
    setTentativa,
  } = estado;
  const sair = () => supabase.auth.signOut();

  return (
    <div className="min-h-screen bg-background md:flex">
      <a
        href="#conteudo-principal"
        className="sr-only z-50 rounded-lg bg-accent px-4 py-3 font-bold text-accent-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Pular para o conteúdo
      </a>
      <aside className="hidden overflow-y-auto w-[206px] lg:w-[234px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-4 py-6 text-sidebar-foreground md:sticky md:top-0 md:flex md:h-screen">
        <Link
          to="/"
          className="flex items-center gap-3 rounded-2xl px-3 py-3"
          aria-label="Ritmeia — ir para o início"
        >
          <RitmeiaBrand className="[&_img]:rounded-[22%] [&_img]:ring-1 [&_img]:ring-white/30" />
        </Link>
        <p className="mb-2 mt-4 px-4 text-xs font-bold uppercase tracking-[0.15em] text-sidebar-foreground/75">
          Oficina
        </p>
        <nav aria-label="Menu principal" className="flex flex-col gap-1">
          {atalhos.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/" }}
              className="flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-primary data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-primary"
            >
              <n.icon className="h-5 w-5 shrink-0" strokeWidth={1.9} />
              {n.label}
            </Link>
          ))}
        </nav>
        {title !== "Início" && title !== "Nova entrada" && (
          <Link
            to="/nova"
            className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-sidebar-primary px-3 py-3 text-sm font-extrabold text-sidebar-primary-foreground shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-primary"
          >
            <Plus className="h-5 w-5" /> Nova entrada
          </Link>
        )}{" "}
        <div className="mt-4 border-t border-sidebar-border pt-5">
          <p className="px-4 text-xs text-sidebar-foreground/75">Minha conta</p>
          <button
            type="button"
            onClick={sair}
            className="mt-2 flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold text-sidebar-foreground/80 hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-primary"
          >
            <LogOut className="h-5 w-5" /> Sair da conta
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 border-b border-border bg-card/95 px-4 py-3 backdrop-blur-lg sm:px-6 md:px-8 md:py-5">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center text-foreground md:hidden">
              <RitmeiaSymbol className="h-9 w-9" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-accent md:hidden">
                Ritmeia
              </p>
              <h1 className="truncate text-lg font-extrabold tracking-tight text-foreground sm:text-xl md:text-2xl">
                {title}
              </h1>
              {subtitle ? (
                <p className="truncate text-sm text-muted-foreground">{subtitle}</p>
              ) : null}
            </div>
            {title !== "Nova entrada" && title !== "Início" && !title.startsWith("OS-") && (
              <Link
                to="/nova"
                aria-label="Nova entrada"
                className="md:hidden inline-flex min-h-11 min-w-11 items-center justify-center bg-accent text-accent-foreground rounded-lg"
              >
                <Plus size={21} />
              </Link>
            )}
            <button
              type="button"
              onClick={() => menu.current?.showModal()}
              aria-haspopup="dialog"
              className="flex items-center gap-2 min-h-11 px-3 rounded-xl bg-secondary font-bold text-sm md:hidden"
            >
              <Menu size={19} /> Menu
            </button>
            <dialog
              ref={menu}
              aria-labelledby="menu-titulo"
              className="m-auto max-h-[90dvh] w-[min(92vw,24rem)] rounded-3xl bg-card text-foreground p-4 shadow-xl backdrop:bg-black/40"
            >
              <div className="flex items-center justify-between mb-2">
                <h2 id="menu-titulo" className="text-xl font-bold">
                  Menu da oficina
                </h2>
                <button
                  type="button"
                  className="inline-flex items-center min-h-11 p-2 gap-2 text-sm"
                  onClick={() => menu.current?.close()}
                >
                  <X size={18} /> Fechar
                </button>
              </div>
              <Link
                to="/nova"
                onClick={() => menu.current?.close()}
                className="mb-2 flex items-center gap-3 rounded-xl bg-accent px-4 min-h-12 font-bold text-accent-foreground"
              >
                <Plus size={20} />
                Nova entrada
              </Link>
              {atalhos.map((n) => (
                <Link
                  key={n.to}
                  to={n.to}
                  onClick={() => menu.current?.close()}
                  activeOptions={{ exact: n.to === "/" }}
                  className="flex items-center min-h-12 gap-3 px-4 font-semibold rounded-xl data-[status=active]:bg-secondary"
                >
                  <n.icon size={20} />
                  {n.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  menu.current?.close();
                  void sair();
                }}
                className="w-full flex items-center gap-3 min-h-12 px-4 border-t text-muted-foreground mt-2"
              >
                <LogOut size={20} />
                Sair da conta
              </button>
            </dialog>
          </div>
        </header>
        <main
          id="conteudo-principal"
          className="min-w-0 flex-1 px-4 pb-32 pt-1 sm:px-6 md:px-8 md:pb-10 md:pt-2"
        >
          <div className="mx-auto w-full max-w-6xl">
            {erroCarga ? (
              <div
                role="alert"
                className="mb-5 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive"
              >
                <p>{erroCarga}</p>
                <button
                  type="button"
                  className="mt-3 min-h-11 rounded-xl border border-destructive/40 px-4 py-2 font-semibold"
                  onClick={() => setTentativa((n) => n + 1)}
                >
                  Tentar novamente
                </button>
                {multi && (
                  <button className="ml-3 min-h-11" onClick={sair}>
                    Sair da conta
                  </button>
                )}
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-2 mb-2 print:hidden">
              {pronto && estado.conta && <MinhaConta conta={estado.conta} />}
              {pronto && !avisoAtualizacao && (
                <button
                  type="button"
                  aria-label={"Atualizar ordens e clientes · " + hora}
                  className="flex gap-2 items-center shrink-0 text-sm font-medium min-h-11 text-muted-foreground hover:text-accent"
                  onClick={sincronizar}
                  disabled={atualizando}
                >
                  <RefreshCw size={15} className={atualizando ? "animate-spin" : ""} />
                  {atualizando ? "Atualizando…" : "Atualizar · " + hora}
                </button>
              )}
            </div>
            {escolhaTemporaria() && (
              <p role="status" className="mb-3 text-sm">
                O navegador bloqueou o armazenamento. Sua escolha vale até recarregar a página.
              </p>
            )}
            {avisoAtualizacao ? (
              <div role="status" className="mb-5 rounded-2xl border bg-secondary p-4 text-sm">
                <p>
                  O que aparece na tela pode estar desatualizado. Atualize e confira o saldo antes
                  de cobrar ou repetir um pagamento.
                </p>
                <button
                  type="button"
                  className="mt-2 min-h-11 rounded-xl border border-input bg-card px-4 font-semibold"
                  onClick={sincronizar}
                  disabled={atualizando}
                >
                  Tentar novamente
                </button>
              </div>
            ) : null}
            {carregando ? (
              <div role="status" className="space-y-3" aria-live="polite">
                <p className="text-sm text-muted-foreground">
                  Abrindo a oficina… Na primeira visita do dia, o servidor pode demorar um pouco.
                </p>
                <div className="h-24 animate-pulse rounded-2xl bg-secondary" />
                <div className="h-24 animate-pulse rounded-2xl bg-secondary" />
              </div>
            ) : null}
            {pronto && !erroCarga && !carregando ? (
              <>
                {children}
                <footer className="print:hidden mt-8 border-t pt-3">
                  <Relatar />
                  <Privacidade />
                  <p className="text-xs text-muted-foreground">
                    Confira o caixa com o controle da oficina.
                  </p>
                </footer>
              </>
            ) : null}
          </div>
        </main>
      </div>

      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border bg-card/95 px-1 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 shadow-[0_-12px_32px_rgba(15,23,42,0.07)] backdrop-blur-xl md:hidden"
      >
        {nav.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === "/" }}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-xs font-semibold text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-ring data-[status=active]:bg-secondary data-[status=active]:text-accent"
          >
            <n.icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
