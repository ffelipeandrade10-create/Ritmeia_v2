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

Aplique a migração piloto e, apenas na homologação Supabase, scripts/piloto-homologacao.sql. Para encerrar a restrição de cadastros, remova o gatilho ritmeia_piloto de auth.users após decisão do responsável. Monitore cron.job_run_details e a última linha de ritmeia_privado.copias. O agendamento usa 05h UTC. A cópia lógica mantém a primeira cópia e as oito mais recentes no próprio banco e rejeita pacotes acima de 16 MiB. Confira os limites durante o piloto. Antes de usar dados reais, providencie também uma cópia independente, protegida e testada fora do projeto, incluindo um plano de recuperação de contas. Autenticação não está na cópia de dados da oficina. O Excel cobre cinco abas operacionais, sem fotos. Consulte os eventos de falha e os relatos em piloto_eventos. Falhas de execução são agrupadas por minuto no navegador e registram apenas tela e categoria. Não há transmissão de relatos para serviços externos.

## Semana de uso em paralelo

Após o ensaio fictício, registre os serviços e valores do dia com códigos de ficha, sem dados que identifiquem clientes. Não inclua telefone, documentos, fotos, número de série identificável ou nomes nos campos livres. Mantenha o controle habitual como referência, inclusive para contato e recibos. Só o responsável lança no caixa da conta. Outras contas não compartilham o financeiro. Verifique privacidade, hospedagem e recuperação antes de ampliar o uso.

No final do dia, pause as alterações, confira Pix, dinheiro, cartão e estornos. Feche o caixa. Em Financeiro → Cópia protegida, escolha uma senha exclusiva, baixe o arquivo em local privado fora do serviço e use Conferir arquivo. Compare as quantidades. Guarde a senha separada. O Excel não tem proteção por senha.

A cópia inclui 12 tabelas da conta, com perfil da oficina, anexos, estoque, cobranças e eventos. Exclui autenticação, equipe, convites e fiscal. O navegador compara duas leituras e interrompe se detectar diferença. Não é uma transação única. Limite do arquivo de 128 MiB. Se falhar, mantenha o controle paralelo e preserve a última cópia válida.

Para recuperar os dados em JSON, use uma máquina privada com Node 24, Bash e a pasta do projeto. O JSON contém dados em claro. Escolha um diretório protegido e remova o arquivo temporário após a conferência.

```bash
read -rs -p 'Senha da cópia ' senha
printf '%s' "$senha" | node scripts/abrir-copia.mjs arquivo.ritmeia recuperado.json
unset senha
```

Compare a conta, a data, o número das ordens e o caixa com os registros independentes. O comando não sobrescreve arquivos nem importa no banco. Em caso de perda, suspenda lançamentos e valide a restauração em ambiente isolado antes de voltar a operar.

## Conferência fiscal da ordem concluída

A tela de ordens prontas e entregues separa os serviços das peças. O WhatsApp abre um resumo para revisão, sem anexos e sem envio automático. O recibo depende da quitação integral. Para o PDF do recibo, selecione Salvar em PDF na impressão.

O rascunho de NFS-e usa os serviços da ordem e exige cliente vinculado, documento, cidade e UF. Teste apenas com registros fictícios. As peças são exportadas para conferência. Não há transmissão de NF-e ou NFC-e estadual. O histórico mostra o que está registrado no Ritmeia e não sincroniza cancelamentos externos. O XML só fica disponível quando foi retornado pelo emissor e armazenado. Um PDF fiscal depende do emissor. Não use a prévia como documento fiscal.

O envio nacional permanece desativado. A rota aceita somente homologação e exige também NFSE_OFICINA_USER_ID correspondente ao titular do certificado configurado no servidor. Não reutilize esse certificado entre oficinas. Antes de testar a comunicação externa, valide o enquadramento, o emissor competente e o cadastro fiscal com o contador. Em caso de resposta incerta, consulte a tentativa antes de qualquer nova transmissão. Não gere outro rascunho para contornar uma pendência.

Em Financeiro, o relatório mensal separa ordens por conclusão, movimentos por data e documentos por criação, emissão ou atualização. A aba de testes não entra no faturamento. Confira os documentos externos com o emissor e guarde os arquivos oficiais separadamente.

### Emissão manual com Gov.br

Na ordem pronta ou entregue, abra **Nota de serviço para empresa**. Para uma ordem com mão de obra, copie a descrição e o valor dos serviços. As peças ficam separadas. O atalho abre o emissor nacional em outra aba, sem enviar dados da ordem. A autenticação e a emissão ocorrem no portal. Confira se a nota já existe antes de emiti-la e guarde os arquivos oficiais. Notas externas não aparecem automaticamente no histórico nem no relatório do Ritmeia. Não transmita dados fictícios ao emissor real.

### Recibo no balcão

Ao concluir e quitar a ordem, confira o recibo que aparece no início da tela. Na primeira vez, informe o nome da oficina. O CNPJ e a imagem da marca são opcionais. Use Imprimir ou salvar em PDF para a versão com logotipo. Copiar recibo e Recibo pelo WhatsApp geram uma versão em texto sem dados internos. Confira o destinatário e a mensagem antes de enviar. O recibo comprova o pagamento e não substitui o documento fiscal exigido pelo cliente ou pela legislação. Durante o piloto, use dados fictícios e não envie mensagens de teste a clientes.

Para PJ, use o guia de três passos na ordem pronta ou entregue que contenha mão de obra. O primeiro campo aproveita o CNPJ vinculado ao cliente. Confira a razão social no portal, pois a validação local só verifica o formato e os dígitos. Um número digitado no guia não altera o cadastro. A lista de peças e o histórico de teste ficam em **Peças e histórico fiscal**. No primeiro acesso, confira as configurações de tributos e cadastre o serviço favorito no portal oficial.
