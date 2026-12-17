import { useRef } from "react";

export function Privacidade() {
  const aviso = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="min-h-11 text-sm underline underline-offset-4"
        onClick={() => aviso.current?.showModal()}
      >
        Privacidade e dados
      </button>
      <dialog
        ref={aviso}
        aria-labelledby="titulo-privacidade"
        className="m-auto max-h-[85dvh] w-[92vw] max-w-lg rounded-xl bg-card text-card-foreground backdrop:bg-black/50"
      >
        <header className="sticky top-0 flex items-center justify-between border-b bg-card px-4">
          <h2 id="titulo-privacidade" className="font-bold">
            Privacidade e dados
          </h2>
          <button
            type="button"
            className="min-h-12 px-2 font-semibold underline"
            onClick={() => aviso.current?.close()}
          >
            Fechar
          </button>
        </header>
        <section className="space-y-3 p-4 text-sm leading-relaxed">
          <h3 className="font-semibold">Atendimento da oficina</h3>
          <p>
            A oficina que recebeu a máquina decide quais dados registrar. Usa nome, contato, dados
            da máquina e histórico do serviço para identificar o pedido, enviar o orçamento,
            acompanhar o conserto e conferir pagamentos.
          </p>
          <p>
            Registre só o necessário. Fotos são opcionais. Evite rostos e documentos. Nunca registre
            senhas ou dados de cartão. Confira o destinatário antes de enviar mensagens pelo
            WhatsApp.
          </p>
          <h3 className="font-semibold">Acesso e armazenamento</h3>
          <p>
            A equipe acessa os dados conforme suas permissões. O Ritmeia usa dados da conta e
            registros técnicos para manter o acesso, proteger o sistema e resolver falhas. Usamos
            Supabase para contas e dados, Netlify para hospedagem, Brevo para e-mails de acesso e
            Cloudflare para verificar acessos. Pode haver processamento fora do Brasil.
          </p>
          <p>
            O navegador pode guardar a sessão e rascunhos. Saia da conta em aparelhos
            compartilhados. Proteja cópias baixadas e impressos.
          </p>
          <h3 className="font-semibold">Prazos e pedidos</h3>
          <p>
            A oficina deve revisar os registros e manter apenas os necessários ao atendimento, às
            garantias e às obrigações legais. Encerrar a conta gera um pedido de exclusão. A remoção
            não é imediata. Cópias de segurança podem preservar registros anteriores.
          </p>
          <p>
            Para consultar ou corrigir dados, pedir exclusão quando aplicável ou saber com quem
            foram compartilhados, procure a oficina pelo contato do atendimento. Para assuntos da
            conta, procure o responsável pelo Ritmeia que forneceu o acesso. Não envie senhas ou
            códigos.
          </p>
          <p>Atualizado em 16/12/2026.</p>
        </section>
      </dialog>
    </>
  );
}
