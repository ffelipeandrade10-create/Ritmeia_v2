import { useState } from "react";

// Classificador de vizinho mais próximo por similaridade de cosseno.
// Apenas vocabulário de operação. Nenhuma consulta é armazenada ou enviada.
const exemplos = {
  atrasos: ["atrasos atrasadas atrasados atraso vencida vencidas vencidos venceram prazo prazos"],
  retirada: ["retirada retirar retiradas prontas prontos pronta pronto buscar finalizadas"],
  diagnostico: ["diagnostico diagnosticos avaliar avaliacao recebidas recebida triagem"],
  manutencao: ["manutencao conserto consertos reparo reparos consertando"],
  pecas: ["pecas peca componentes reposicao"],
};
type Tema = keyof typeof exemplos;
const palavras = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/[a-z]+/g),
  );
const rotulos: Record<Tema, string> = {
  atrasos: "Serviços atrasados",
  retirada: "Prontas para retirada",
  diagnostico: "Aguardando diagnóstico",
  manutencao: "Em manutenção",
  pecas: "Aguardando peças",
};
function classificar(texto: string) {
  const termos = palavras(texto);
  const pontos = (Object.keys(exemplos) as Tema[])
    .map((tema) => {
      const treino = palavras(exemplos[tema].join(" "));
      const comuns = [...termos].filter((t) => treino.has(t)).length;
      return { tema, peso: comuns / Math.sqrt(Math.max(1, termos.size) * treino.size) };
    })
    .filter((t) => t.peso > 0)
    .sort((a, b) => b.peso - a.peso);
  return pontos;
}
export function AssistenteLocal({ totais }: { totais: Record<Tema, number> }) {
  const [consulta, consultar] = useState("");
  const resultados = classificar(consulta);
  return (
    <details
      className="mt-5 border-t pt-4"
      onToggle={(e) => {
        if (!e.currentTarget.open) consultar("");
      }}
    >
      <summary className="cursor-pointer font-bold">Assistente local</summary>
      <p className="my-2 text-sm">
        Consulte os totais desta oficina por assunto. A pergunta fica neste navegador. O assistente
        não altera registros.
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          consultar(String(new FormData(e.currentTarget).get("pergunta")).trim());
        }}
      >
        <input
          name="pergunta"
          aria-label="Pergunta sobre as ordens"
          placeholder="Quantas estão prontas?"
          className="min-w-0 flex-1 rounded-xl border bg-background p-3"
          required
          maxLength={160}
          autoComplete="off"
          onChange={() => consultar("")}
        />
        <button className="rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">
          Consultar
        </button>
      </form>
      <div className="mt-3" role="status">
        {consulta &&
          (resultados.length
            ? resultados.map(({ tema }) => (
                <p key={tema}>
                  {rotulos[tema]} · <strong>{totais[tema]}</strong>
                </p>
              ))
            : "Pergunte sobre atrasos, retirada, diagnóstico, manutenção ou peças.")}
      </div>
    </details>
  );
}
