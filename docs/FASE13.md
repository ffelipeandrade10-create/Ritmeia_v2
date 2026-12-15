# Piloto de sete dias

Use a homologação gratuita, com dados fictícios e uma conta por pessoa. O responsável entra com sua conta já cadastrada. Para novas contas, o administrador envia um convite pelo Supabase antes do vínculo em Equipe. Nunca compartilhe senhas. A fila técnica exibe o relato da máquina. Não escreva nomes, contatos ou valores no relato.

1. Abra a oficina no celular. Cadastre duas entradas, uma sem número de série. Faça uma impressão.
2. Busque por telefone e repita o atendimento. Confira o texto do orçamento sem enviar a cliente real.
3. Lance uma peça com **Usar peça do estoque**. A baixa é automática apenas por esse caminho. Confira a devolução ao remover a peça.
4. Registre recebimentos fictícios em Pix, cartão e dinheiro. Estorne um erro e registre o valor correto. Estorno não faz devolução bancária.
5. Compare as telas do responsável e do técnico. Simule edição simultânea.
6. Interrompa a rede enquanto digita, volte e confira o que ficou salvo. Teste a entrega com saldo em aberto.
7. Compare os totais do caixa, da planilha e das anotações independentes. Reúna os relatos e decida sobre a próxima etapa.

Todo dia, confira Financeiro → Caixa do dia, feche e baixe a planilha. Cada fechamento é uma conferência, sem bloquear novos lançamentos. Se houver alteração, confira outra vez. Use o rodapé para registrar problemas. Suspenda o teste se faltar registro, aparecer outro cadastro ou houver diferença de saldo.

## Operação

Aplique a migração piloto e, apenas na homologação Supabase, scripts/piloto-homologacao.sql. Para encerrar a restrição de cadastros, remova o gatilho ritmeia_piloto de auth.users após decisão do responsável. Monitore cron.job_run_details e a última linha de ritmeia_privado.copias. O agendamento usa 05h UTC. A cópia lógica mantém até oito dias no próprio banco e rejeita pacotes acima de 16 MiB. Confira os limites durante o piloto. Antes de usar dados reais, providencie também uma cópia independente, protegida e testada fora do projeto, incluindo um plano de recuperação de contas. Autenticação não está na cópia de dados da oficina. O Excel cobre cinco abas operacionais, sem fotos. Consulte os eventos de falha e os relatos em piloto_eventos. Falhas de execução são agrupadas por minuto no navegador e registram apenas tela e categoria. Não há transmissão de relatos para serviços externos.
