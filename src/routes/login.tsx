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
  const { next } = Route.useSearch();
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [recuperacao, recuperar] = useState<"pedir" | "trocar" | null>(null);
  const [confirmacao, confirmar] = useState("");
  const [email, setEmail] = useState("");
  const [mostrar, alternar] = useState(false);
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
    const retornoDeSenha =
      new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    let trocando = false;
    const { data } = supabase.auth.onAuthStateChange((evento, session) => {
      if (active && evento === "PASSWORD_RECOVERY" && session) {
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

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const credentials = { email: email.trim(), password: senha };
      const { data, error } =
        modo === "entrar"
          ? await supabase.auth.signInWithPassword(credentials)
          : await supabase.auth.signUp({
              ...credentials,
              options: { emailRedirectTo: window.location.origin + next },
            });
      if (error) throw error;
      if (modo === "criar" && !data.session) {
        setMsg("Enviamos um link para seu e-mail. Confirme para entrar.");
      }
    } catch (error) {
      if (isAuthError(error) && error.code === "invalid_credentials") {
        setMsg("E-mail ou senha incorretos.");
      } else if (isAuthError(error) && error.code === "email_not_confirmed") {
        setMsg("Confirme seu e-mail pelo link recebido antes de entrar.");
      } else if (isAuthError(error) && error.status === 429) {
        setMsg("Muitas tentativas. Aguarde um pouco antes de tentar de novo.");
      } else if (isAuthRetryableFetchError(error) || error instanceof TypeError) {
        setMsg("Não foi possível conectar ao Ritmeia. Confira sua conexão e tente de novo.");
      } else {
        setMsg(
          modo === "entrar"
            ? "Não foi possível entrar agora. Tente de novo."
            : "Não foi possível criar a conta. Confira os dados e tente de novo.",
        );
      }
    } finally {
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
                  minLength={6}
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
          {msg && <p role="status">{msg}</p>}
          <button disabled={busy} className="rounded-xl bg-accent text-accent-foreground font-bold">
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
              recuperar(null);
            }}
          >
            Voltar ao login
          </button>
        </form>
      </main>
    );
  }
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <div
        aria-hidden="true"
        className="absolute -left-20 top-16 h-64 w-64 rounded-full bg-accent/8 blur-3xl"
      />
      <div className="relative w-full max-w-sm rounded-[28px] border border-border bg-card p-6 text-card-foreground shadow-[0_24px_70px_rgba(31,35,40,0.10)] sm:p-7">
        <div className="mb-7">
          <RitmeiaBrand />
          <h1 className="sr-only">Ritmeia</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {modo === "entrar"
              ? "Entre para acompanhar os serviços da sua oficina."
              : "Crie a conta da sua oficina com e-mail e senha."}
          </p>
        </div>
        <form onSubmit={enviar} className="flex flex-col gap-3">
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
            minLength={6}
            aria-label="Senha"
            autoComplete={modo === "entrar" ? "current-password" : "new-password"}
            placeholder={modo === "entrar" ? "Sua senha" : "Mínimo de 6 caracteres"}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="h-12 rounded-xl border border-input bg-background px-3 text-base"
          />
          {msg && (
            <p role="alert" className="text-sm text-muted-foreground">
              {msg}
            </p>
          )}
          <button
            disabled={busy}
            className="h-12 rounded-xl bg-accent font-bold text-accent-foreground disabled:opacity-60"
          >
            {busy ? "Aguarde…" : modo === "entrar" ? "Entrar" : "Criar conta"}
          </button>
        </form>
        {modo === "entrar" && (
          <button
            className="mt-2 w-full font-semibold text-accent"
            type="button"
            disabled={busy}
            onClick={() => {
              setMsg(null);
              setSenha("");
              recuperar("pedir");
            }}
          >
            Esqueci a senha
          </button>
        )}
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
        <button
          disabled={busy}
          onClick={() => {
            setMsg(null);
            setModo(modo === "entrar" ? "criar" : "entrar");
          }}
          className="mt-4 min-h-11 w-full rounded-xl text-sm font-medium text-muted-foreground hover:bg-secondary"
        >
          {modo === "entrar" ? "Não tem conta? Criar agora" : "Já tenho conta"}
        </button>
      </div>
    </main>
  );
}
