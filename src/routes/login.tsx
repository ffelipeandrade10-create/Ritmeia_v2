import { ValidarRecibo } from "@/components/ValidarRecibo";
import { Privacidade } from "@/components/Privacidade";
import { Verificacao } from "@/components/Verificacao";
import { multi } from "@/lib/empresa";
import { createFileRoute } from "@tanstack/react-router";
import { isAuthError, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { RitmeiaBrand } from "@/components/RitmeiaBrand";
import { supabase } from "@/integrations/supabase/client";
import { safeNext } from "@/lib/safe-next";

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({ next: safeNext(s["next"]) }),
  head: () => ({
    meta: [
      { title: "Entrar — Ritmeia" },
      { name: "description", content: "Acesse sua operação na Ritmeia." },
      { property: "og:title", content: "Entrar — Ritmeia" },
      { property: "og:description", content: "Acesse o sistema de gestão da sua oficina." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Login,
});

function Login() {
  const chave = window.location.hash;
  if (chave.startsWith("#recibo=")) return <ValidarRecibo chave={chave.slice(8)} />;
  return <Entrada />;
}
function Entrada() {
  const { next } = Route.useSearch();
  const [recuperacao, recuperar] = useState<"pedir" | "trocar" | null>(null);
  const [confirmacao, confirmar] = useState("");
  const [email, setEmail] = useState("");
  const [mostrar, alternar] = useState(false);
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ativar, ativacao] = useState(false);
  const [espera, aguardar] = useState(0);
  useEffect(() => {
    if (!espera) return;
    const timer = window.setTimeout(() => aguardar(espera - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [espera]);
  const [criando, criar] = useState(false),
    [nome, nomear] = useState(""),
    [oficina, nomeOficina] = useState("");
  const [politica, definir] = useState<{ aberto: boolean; captcha: string | null } | null>(
    multi ? null : { aberto: false, captcha: null },
  );
  const [indisponivel, avisar] = useState(false),
    [tentativa, repetir] = useState(0);
  const [token, validar] = useState(""),
    [rodada, renovar] = useState(0);
  const bloquear = busy || !politica || Boolean(politica.captcha && !token);
  function reset() {
    validar("");
    renovar((n) => n + 1);
  }
  useEffect(() => {
    if (!multi) return;
    let ativo = true;
    async function buscar() {
      try {
        const { data, error } = await supabase.rpc("ritmeia_cadastro");
        if (!ativo) return;
        if (error || !data || typeof data.aberto !== "boolean" || (data.aberto && !data.captcha))
          throw Error();
        definir(data);
      } catch {
        if (ativo) avisar(true);
      }
    }
    void buscar();
    return () => {
      ativo = false;
    };
  }, [tentativa]);
  const verificacao = politica?.captcha ? (
    <Verificacao key={rodada} chave={politica.captcha} confirmar={validar} />
  ) : null;
  const aviso = indisponivel ? (
    <button
      type="button"
      onClick={() => {
        avisar(false);
        repetir((n) => n + 1);
      }}
    >
      Falha de conexão. Tentar novamente
    </button>
  ) : null;
  const googleAtivo = import.meta.env["VITE_GOOGLE_AUTH_ENABLED"] === "true";

  useEffect(() => {
    let active = true;
    const convite = new URLSearchParams(window.location.hash.slice(1)).get("convite");
    if (convite && /^[a-f0-9-]{36}$/i.test(convite)) {
      try {
        sessionStorage.setItem("ritmeia-convite", convite);
        history.replaceState(history.state, "", location.pathname + location.search);
      } catch {
        setMsg("O navegador não guardou o convite. Cole o código na tela Equipe.");
      }
    }
    // O Supabase pode emitir INITIAL_SESSION antes de PASSWORD_RECOVERY.
    const retorno = new URLSearchParams(window.location.hash.slice(1));
    if (retorno.has("error") || retorno.has("error_code")) {
      setMsg(
        "Link inválido ou vencido. Abra o e-mail mais recente. Para ativar a conta, toque em Não recebi a confirmação. Para trocar a senha, use Esqueci a senha.",
      );
      history.replaceState(history.state, "", location.pathname + location.search);
    }
    const retornoDeSenha = retorno.get("type") === "recovery";
    const primeiroAcesso = retorno.get("type") === "invite" ? retorno.get("access_token") : null;
    let trocando = false;
    const { data } = supabase.auth.onAuthStateChange((evento, session) => {
      if (
        active &&
        session &&
        (evento === "PASSWORD_RECOVERY" ||
          (primeiroAcesso &&
            primeiroAcesso === session.access_token &&
            (evento === "SIGNED_IN" || evento === "INITIAL_SESSION")))
      ) {
        trocando = true;
        setSenha("");
        setMsg(null);
        recuperar("trocar");
        return;
      }
      if (trocando || (retornoDeSenha && evento === "INITIAL_SESSION")) return;
      if (active && session) {
        active = false;
        let destino = next;
        try {
          if (sessionStorage.getItem("ritmeia-convite")) destino = "/equipe";
        } catch {
          /* optional */
        }
        window.location.replace(destino);
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [next]);

  function abrirAtivacao() {
    criar(false);
    setSenha("");
    confirmar("");
    alternar(false);
    setMsg(null);
    ativacao(true);
  }

  async function reenviar(e: React.FormEvent) {
    e.preventDefault();
    if (bloquear || espera || !politica?.aberto || !token) return;
    setBusy(true);
    setMsg(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { captchaToken: token, emailRedirectTo: window.location.origin + "/login" },
      });
      if (error) throw error;
      aguardar(60);
      setMsg(
        "Se a conta aguarda confirmação, você receberá outro e-mail. Abra somente o link mais recente.",
      );
    } catch (error) {
      if (isAuthError(error) && error.status === 429) {
        aguardar(60);
        setMsg("Muitas tentativas. Aguarde um pouco antes de pedir outro e-mail.");
      } else {
        setMsg("Não foi possível pedir o reenvio. Confira a conexão e tente de novo.");
      }
    } finally {
      reset();
      setBusy(false);
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (bloquear) return;
    if (criando && (!nome.trim() || !oficina.trim() || senha !== confirmacao)) {
      setMsg(
        senha !== confirmacao
          ? "As senhas precisam ser iguais."
          : "Informe seu nome e o da oficina.",
      );
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const credentials = { email: email.trim(), password: senha };
      if (criando && politica?.aberto) {
        const { error } = await supabase.auth.signUp({
          ...credentials,
          options: {
            captchaToken: token,
            emailRedirectTo: window.location.origin + "/login",
            data: { nome: nome.trim(), oficina: oficina.trim() },
          },
        });
        if (error) throw error;
        abrirAtivacao();
        aguardar(60);
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({
        ...credentials,
        ...(token ? { options: { captchaToken: token } } : {}),
      });
      if (error) throw error;
    } catch (error) {
      if (isAuthError(error) && error.code === "invalid_credentials") {
        setMsg(
          "E-mail ou senha incorretos. Se for seu primeiro acesso, abra o link do e-mail mais recente.",
        );
      } else if (isAuthError(error) && error.code === "email_not_confirmed") {
        if (politica?.aberto) abrirAtivacao();
        setMsg("Confirme seu e-mail pelo link recebido antes de entrar.");
      } else if (isAuthError(error) && error.status === 429) {
        setMsg("Muitas tentativas. Aguarde um pouco antes de tentar de novo.");
      } else if (isAuthRetryableFetchError(error) || error instanceof TypeError) {
        setMsg("Não foi possível conectar ao Ritmeia. Confira sua conexão e tente de novo.");
      } else {
        setMsg(
          criando
            ? "Cadastro não confirmado. Confira seus dados ou tente novamente mais tarde."
            : "Não foi possível entrar agora. Tente de novo.",
        );
      }
    } finally {
      reset();
      setBusy(false);
    }
  }

  async function google() {
    if (!googleAtivo) return;
    sessionStorage.setItem("ritmeia-next", next);
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + "/login?next=" + encodeURIComponent(next),
      },
    });
    if (error) setMsg("Não foi possível entrar com Google.");
    setBusy(false);
  }

  if (recuperacao) {
    const troca = recuperacao === "trocar";
    return (
      <main className="mx-auto max-w-md p-5">
        <form
          className="mt-10 grid gap-4 rounded-2xl border bg-card p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMsg(null);
            try {
              if (troca) {
                if (senha !== confirmacao) {
                  setMsg("As senhas precisam ser iguais.");
                  return;
                }
                const { error } = await supabase.auth.updateUser({ password: senha });
                if (error) {
                  setMsg(
                    "Não foi possível trocar a senha. Confira a nova senha ou solicite outro link.",
                  );
                  return;
                }
                setSenha("");
                confirmar("");
                window.location.replace("/");
              } else {
                const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
                  ...(token ? { captchaToken: token } : {}),
                  redirectTo: window.location.origin + "/login",
                });
                setMsg(
                  error
                    ? "Não foi possível solicitar o link agora. Tente novamente em alguns minutos."
                    : "Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.",
                );
              }
            } catch {
              setMsg("Confira a conexão e tente de novo.");
            } finally {
              reset();
              setBusy(false);
            }
          }}
        >
          <RitmeiaBrand />
          <h1 className="font-bold text-xl">{troca ? "Criar nova senha" : "Recuperar senha"}</h1>
          {troca ? (
            <>
              <label>
                Nova senha
                <input
                  type="password"
                  className="block w-full border rounded-xl px-3"
                  autoComplete="new-password"
                  minLength={10}
                  placeholder="Pelo menos 10 caracteres"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
              </label>
              <label>
                Repita a nova senha
                <input
                  type="password"
                  className="block w-full border rounded-xl px-3"
                  autoComplete="new-password"
                  required
                  value={confirmacao}
                  onChange={(e) => confirmar(e.target.value)}
                />
              </label>
            </>
          ) : (
            <label>
              E-mail cadastrado
              <input
                className="block w-full border rounded-xl px-3"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          {!troca && (
            <>
              {aviso}
              {verificacao}
            </>
          )}
          {msg && <p role="status">{msg}</p>}
          <button
            disabled={troca ? busy : bloquear}
            className="rounded-xl bg-accent text-accent-foreground font-bold"
          >
            {troca ? "Salvar nova senha" : "Enviar link de recuperação"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (troca) {
                await supabase.auth.signOut({ scope: "local" });
                window.location.replace("/login");
                return;
              }
              setMsg(null);
              reset();
              recuperar(null);
            }}
          >
            Voltar ao login
          </button>
        </form>
      </main>
    );
  }
  if (ativar && politica?.aberto)
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-4">
        <section className="min-w-0 w-full max-w-md border-t-4 border-accent bg-card py-7 px-4 sm:p-9 shadow-sm">
          <RitmeiaBrand />
          <h1 className="mt-6 text-xl font-bold">Confira seu e-mail para ativar a conta</h1>
          <p className="my-3 text-sm leading-relaxed">
            Procure por <strong>Ritmeia</strong> na caixa de entrada e no spam. Abra a mensagem mais
            recente e toque em <strong>Ativar minha conta</strong>.
          </p>
          <form className="flex flex-col gap-3" onSubmit={reenviar}>
            <label htmlFor="destino" className="text-sm font-semibold">
              E-mail do cadastro
            </label>
            <input
              type="email"
              autoComplete="email"
              required
              id="destino"
              disabled={busy}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setMsg(null);
              }}
              className="min-w-0 h-12 rounded-xl border px-3 text-base bg-background"
            />
            <p className="text-sm text-muted-foreground">
              Não chegou? Confira o endereço acima. Se digitou errado ao criar a conta, refaça o
              cadastro com o e-mail correto.
            </p>
            {verificacao}
            {msg && (
              <p role="status" className="text-sm font-semibold">
                {msg}
              </p>
            )}
            <button
              disabled={bloquear || espera > 0}
              className="min-h-12 rounded-xl border font-bold disabled:opacity-60"
            >
              {busy ? "Aguarde…" : espera ? "Reenviar em " + espera + " s" : "Reenviar confirmação"}
            </button>
          </form>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              ativacao(false);
              setMsg(null);
              reset();
            }}
            className="mt-3 w-full min-h-12 rounded-xl bg-accent text-accent-foreground font-bold"
          >
            Voltar para entrar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              ativacao(false);
              criar(true);
              setMsg(null);
              reset();
            }}
            className="mt-2 min-h-12 w-full font-semibold"
          >
            Refazer cadastro
          </button>
        </section>
      </main>
    );
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <div className="w-full max-w-md border-t-4 border-accent bg-card py-7 px-4 sm:p-9 shadow-sm">
        <div className="mb-7">
          <RitmeiaBrand />
          <h1
            aria-label={criando ? "Ritmeia · Criar conta" : "Ritmeia · Entrar na oficina"}
            className="mt-6 text-xl font-bold tracking-tight"
          >
            {criando ? "Criar conta" : "Entrar na oficina"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {criando
              ? "Sua conta começa com uma oficina vazia. Você vai receber um e-mail de confirmação."
              : politica?.aberto
                ? "Entre com seu e-mail e senha ou crie uma conta grátis."
                : "No primeiro acesso, abra o convite recebido por e-mail para criar a senha."}
          </p>
        </div>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          {criando && (
            <>
              <label className="font-semibold text-sm">
                Seu nome
                <input
                  className="block mt-1 rounded-xl w-full h-12 px-3 border bg-background font-normal text-base"
                  autoComplete="name"
                  required
                  maxLength={90}
                  onChange={(e) => nomear(e.target.value)}
                  value={nome}
                />
              </label>
              <label className="font-semibold text-sm">
                Nome da oficina
                <input
                  className="block mt-1 rounded-xl w-full h-12 px-3 border bg-background font-normal text-base"
                  autoComplete="organization"
                  required
                  maxLength={100}
                  onChange={(e) => nomeOficina(e.target.value)}
                  value={oficina}
                />
              </label>
            </>
          )}
          <label htmlFor="email" className="text-sm font-semibold">
            E-mail
          </label>
          <input
            id="email"
            type="email"
            required
            aria-label="E-mail"
            autoComplete="email"
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 rounded-xl border border-input bg-background px-3 text-base"
          />
          <div className="flex items-center justify-between">
            <label htmlFor="senha" className="text-sm font-semibold">
              Senha
            </label>
            <button
              className="text-accent font-bold text-sm min-h-11 px-2"
              type="button"
              aria-pressed={mostrar}
              onClick={() => alternar(!mostrar)}
            >
              {mostrar ? "Ocultar senha" : "Mostrar senha"}
            </button>
          </div>
          <input
            id="senha"
            type={mostrar ? "text" : "password"}
            required
            minLength={criando ? 10 : 6}
            aria-label="Senha"
            autoComplete={criando ? "new-password" : "current-password"}
            placeholder="Sua senha"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="h-12 rounded-xl border border-input bg-background px-3 text-base"
          />
          {criando && (
            <>
              <p className="text-sm">Use pelo menos 10 caracteres.</p>
              <label className="text-sm font-semibold">
                Repita a senha
                <input
                  type={mostrar ? "text" : "password"}
                  className="block mt-1 rounded-xl w-full h-12 px-3 border bg-background font-normal text-base"
                  autoComplete="new-password"
                  required
                  value={confirmacao}
                  onChange={(e) => confirmar(e.target.value)}
                />
              </label>
              <p className="text-sm">
                Seu nome, e-mail e oficina identificam a conta. A verificação contra robôs usa o
                Cloudflare Turnstile. Toque no nome da oficina para baixar seus dados ou solicitar a
                exclusão da conta em Opções avançadas.
              </p>
            </>
          )}
          {aviso}
          {verificacao}
          {msg && (
            <p role="alert" className="text-sm text-muted-foreground">
              {msg}
            </p>
          )}
          <button
            disabled={bloquear}
            className="h-12 rounded-xl bg-accent font-bold text-accent-foreground disabled:opacity-60"
          >
            {busy ? "Aguarde…" : criando ? "Criar conta" : "Entrar"}
          </button>
        </form>

        {politica?.aberto && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              criar(!criando);
              setSenha("");
              confirmar("");
              setMsg(null);
              reset();
            }}
            className="mt-3 min-h-12 border w-full font-bold rounded-xl"
          >
            {criando ? "Voltar para entrar" : "Criar conta grátis"}
          </button>
        )}
        {!criando && (
          <button
            className="mt-2 min-h-11 w-full font-semibold text-accent"
            type="button"
            disabled={busy}
            onClick={() => {
              setMsg(null);
              setSenha("");
              reset();
              recuperar("pedir");
            }}
          >
            Esqueci a senha
          </button>
        )}
        {!criando && politica?.aberto && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              abrirAtivacao();
              reset();
            }}
            className="w-full min-h-11 font-semibold"
          >
            Não recebi a confirmação
          </button>
        )}
        <div className="text-center">
          <Privacidade />
        </div>
        {googleAtivo ? (
          <button
            type="button"
            onClick={() => void google()}
            disabled={busy}
            className="mt-3 h-12 w-full rounded-xl border border-input bg-background font-medium disabled:opacity-60"
          >
            Continuar com Google
          </button>
        ) : null}
      </div>
    </main>
  );
}
