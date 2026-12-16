import { useEffect, useRef, useState } from "react";
type Turnstile = {
  render: (node: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
let carregamento: Promise<Turnstile> | undefined;
function carregar() {
  if (!carregamento)
    carregamento = new Promise<Turnstile>((resolve, reject) => {
      const el = document.createElement("script");
      el.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      el.async = true;
      el.onload = () => {
        const api = (window as Window & { turnstile?: Turnstile }).turnstile;
        if (api) resolve(api);
        else reject(Error());
      };
      el.onerror = () => reject(Error());
      document.head.appendChild(el);
    }).catch((err) => {
      carregamento = undefined;
      throw err;
    });
  return carregamento;
}
export function Verificacao({
  chave,
  confirmar,
}: {
  chave: string;
  confirmar: (valor: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [falhou, falhar] = useState(false),
    [vez, repetir] = useState(0);
  useEffect(() => {
    let ativo = true,
      limpar: (() => void) | undefined;
    confirmar("");
    const erro = () => {
      if (ativo) {
        confirmar("");
        falhar(true);
      }
    };
    void carregar()
      .then((api) => {
        if (!ativo || !ref.current) return;
        const id = api.render(ref.current, {
          sitekey: chave,
          theme: "light",
          size: "flexible",
          callback: (token: string) => {
            if (ativo) {
              confirmar(token);
              falhar(false);
            }
          },
          "error-callback": erro,
          "expired-callback": () => {
            if (ativo) confirmar("");
          },
        });
        limpar = () => api.remove(id);
      })
      .catch(erro);
    return () => {
      ativo = false;
      limpar?.();
    };
  }, [chave, confirmar, vez]);
  return (
    <div>
      <div ref={ref} />
      {falhou && (
        <button
          type="button"
          onClick={() => {
            falhar(false);
            repetir((n) => n + 1);
          }}
        >
          Tentar verificação novamente
        </button>
      )}
    </div>
  );
}
