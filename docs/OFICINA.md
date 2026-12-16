# Ritmeia Oficina

A versão da oficina usa a branch oficina-netlify. A homologação no Render permanece separada. Não importe clientes, usuários nem fotos de teste.

## Ativação

1. Na Netlify Free, importe somente a branch oficina-netlify como principal do projeto. Desative deploy previews, branch deploys e alterações automáticas de framework. Mantenha o comando de compilação e a pasta dist do netlify.toml.
2. Configure SUPABASE_URL e VITE_SUPABASE_URL com a URL do projeto Ritmeia Oficina. Use a mesma chave publicável desse projeto em SUPABASE_PUBLISHABLE_KEY e VITE_SUPABASE_PUBLISHABLE_KEY. As variáveis sem prefixo devem estar disponíveis também nas funções. Não configure chave administrativa, certificado fiscal nem serviços de emissão.
3. No Supabase da oficina, configure Site URL para o endereço HTTPS publicado com caminho /login e autorize somente o retorno /login desse domínio. Confira a recuperação de senha antes do uso. O acesso inicial é por convite do administrador em Authentication → Users. O cadastro público é recusado. O envio padrão pode restringir destinatários. Verifique a entrega ou use SMTP próprio.
4. Convide primeiro o responsável. Depois de criar a senha, ele entra na sua conta e usa Equipe para compartilhar a fila com outra conta já cadastrada. O técnico vê o relato e altera etapas. Consulta só acompanha. Nenhum dos dois opera o caixa nem cadastra clientes para o titular. Não compartilhe senhas.
5. Verifique o login e a recuperação em navegador separado, o funcionamento de /api/health, a emissão desativada em /api/nfse/status e os acessos da equipe. Confira que os totais iniciais estão zerados. Teste impressão na impressora local antes da primeira entrega.

## Rotina do piloto

Mantenha o controle anterior durante a primeira semana. Registre o mínimo necessário, confira o destinatário antes de compartilhar documentos e use o emissor oficial para a nota. No fim do dia, compare o caixa com o controle paralelo. Pause alterações e use Financeiro → Cópia protegida. Baixe e confira o arquivo, guarde-o fora do servidor e mantenha a senha em local separado. Veja a recuperação local em FASE13.md. A cópia da conta não inclui usuários, acessos de equipe nem documentos fiscais.

A cópia interna roda às 05h UTC e fica no mesmo banco. O limite por pacote é 16 MiB. Verifique a última execução diariamente, especialmente ao anexar fotos. Se falhar, preserve a última cópia conferida e use o controle paralelo. Acompanhe também os créditos da Netlify. Se o sistema parar, anote os lançamentos fora do Ritmeia e confira os existentes antes de repetir.

## Banco

O banco novo já recebeu em uma única transação oficina-inicio.sql, as 16 migrações em ordem até 20261216025821 e oficina-fim.sql. Não execute a instalação inicial novamente. Para mudanças futuras, aplique somente migrações posteriores depois de conferir o backup. Não use o script de homologação aqui.
