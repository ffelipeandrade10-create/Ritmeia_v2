import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { usuarioDaOficina } from "@/lib/oficina-store";
import { abrir, coletar, proteger } from "@/lib/copia";

async function ler(conta: string) {
  return coletar(conta, async (t, inicio) => {
    const { data, error, count } = await supabase
      .from(t)
      .select("*", { count: "exact" })
      .order(t === "entrada_comprovantes" ? "ordem_id" : "id")
      .range(inicio, inicio + 49);
    if (error || !data || count === null || usuarioDaOficina() !== conta)
      throw Error("Falha ao ler");
    return { linhas: data, total: count };
  });
}
export function CopiaProtegida() {
  const [verificar, modo] = useState(false),
    [ocupado, esperar] = useState(false),
    [aviso, avisar] = useState("");
  const senha = useRef<HTMLInputElement>(null),
    repetir = useRef<HTMLInputElement>(null),
    arquivo = useRef<HTMLInputElement>(null);
  return (
    <details
      id="copia"
      className="mt-3 scroll-mt-36"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          e.currentTarget.querySelector("form")?.reset();
          avisar("");
        }
      }}
    >
      <summary className="font-semibold py-2 cursor-pointer">Cópia protegida</summary>
      <p className="text-sm">
        Esta cópia inclui 12 tabelas, com clientes, ordens, pagamentos e estoque. Ficam de fora
        contas de acesso, equipe, convites, documentos fiscais e o histórico de atividade da equipe.
      </p>
      <p className="text-sm mt-2">
        Pause os lançamentos. Salve os dados desta conta em local privado e confira o arquivo.
        Guarde a senha separada. Sem ela não há como abrir a cópia.
      </p>
      <form
        className="grid gap-3 mt-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (ocupado) return;
          const conta = usuarioDaOficina(),
            segredo = senha.current?.value ?? "",
            file = arquivo.current?.files?.[0];
          if (!conta || segredo.trim().length < 12)
            return avisar("Use uma senha com pelo menos 12 caracteres.");
          if (!verificar && segredo !== repetir.current?.value)
            return avisar("As senhas precisam ser iguais.");
          esperar(true);
          avisar(verificar ? "Conferindo…" : "Preparando a cópia…");
          const form = e.currentTarget;
          try {
            if (verificar) {
              if (!file || file.size > 128 * 1024 * 1024) throw Error();
              const copia = await abrir(new Uint8Array(await file.arrayBuffer()), segredo);
              if (copia.conta !== conta || usuarioDaOficina() !== conta) throw Error();
              avisar(
                "Cópia conferida. " +
                  new Date(copia.data).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) +
                  " (Brasília) · Ordens: " +
                  copia.dados.ordens.length +
                  " · Clientes: " +
                  copia.dados.clientes.length +
                  ". Nenhum registro foi alterado.",
              );
            } else {
              const dados = await ler(conta);
              if (JSON.stringify(dados) !== JSON.stringify(await ler(conta))) throw Error();
              const data = new Date().toISOString();
              const bytes = await proteger({ conta, data, dados }, segredo);
              if (usuarioDaOficina() !== conta || bytes.length > 128 * 1024 * 1024) throw Error();
              const link = document.createElement("a");
              link.href = URL.createObjectURL(new Blob([bytes]));
              link.download = "Ritmeia-" + data.replace(/:/g, "-") + ".ritmeia";
              link.click();
              setTimeout(() => URL.revokeObjectURL(link.href), 60000);
              modo(true);
              avisar("Confira agora o arquivo baixado.");
            }
            form.reset();
          } catch {
            avisar(
              verificar
                ? "Confira a senha e escolha um arquivo válido desta conta."
                : "Não foi possível gerar a cópia. Confira a conexão, pause as alterações e tente de novo.",
            );
          } finally {
            esperar(false);
          }
        }}
      >
        <fieldset disabled={ocupado} className="grid gap-2 min-w-0">
          {verificar && (
            <label>
              Arquivo da oficina
              <input
                required
                className="block max-w-full"
                type="file"
                accept=".ritmeia"
                ref={arquivo}
                onChange={() => avisar("")}
              />
            </label>
          )}
          <label>
            Senha da cópia
            <input
              className="block border p-2 rounded-lg w-full"
              required
              minLength={12}
              type="password"
              autoComplete="new-password"
              ref={senha}
              placeholder="Mínimo de 12 caracteres"
            />
          </label>
          {!verificar && (
            <label>
              Repita a senha
              <input
                className="block border p-2 rounded-lg w-full"
                required
                type="password"
                autoComplete="new-password"
                ref={repetir}
              />
            </label>
          )}
          <button className="bg-primary text-primary-foreground rounded-lg font-bold">
            {verificar ? "Conferir arquivo" : "Baixar cópia protegida"}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.form?.reset();
              modo(!verificar);
              avisar("");
            }}
          >
            {verificar ? "Criar outra cópia" : "Já tenho uma cópia"}
          </button>
        </fieldset>
        <p role="status">{aviso}</p>
      </form>
    </details>
  );
}
