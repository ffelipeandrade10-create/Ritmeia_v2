# Homologação com dados fictícios

O cenário de entrada usa uma roçadeira, um cliente fictício, uma foto de teste e dois acessórios. A navegação saiu de Nova entrada para Ordens e voltou antes de salvar. O navegador recuperou os campos e a foto e abriu a OS após a gravação. As impressões de celular (390 px) e desktop (1365 px) produziram PDFs A4 de uma página com OS, cliente, acessórios, foto e assinaturas. O navegador confirmou o manifesto, o service worker ativo e a ausência de URLs de clientes, ordens e financeiro no cache de páginas.

A verificação contínua inclui esse fluxo no Chromium, os testes de isolamento de registros de entrada em PostgreSQL e a restauração de um arquivo pg_dump em outro banco. O teste de restauração compara os dados públicos e executa o teste de permissões novamente no banco restaurado.

Nesta fase corrigimos o preparo das fotos em TypeScript e a incompatibilidade entre versões de pg_dump e PostgreSQL no teste de restauração. O commit b2a20ec passou por build, lint, banco, contêiner e navegador antes da publicação em homologação. O teste de celular usou uma janela emulada no Chromium.

Na homologação, a segunda conta não conseguiu consultar os dados da primeira. Em uma OS fictícia de R$ 100, o aviso de R$ 60 manteve o recebimento em zero. A confirmação manual e duas requisições simultâneas do mesmo lançamento de R$ 20 resultaram em R$ 80 recebidos. O backup lógico das sete tabelas públicas foi restaurado em um PostgreSQL isolado e as linhas foram comparadas, incluindo a foto. A recuperação das contas de autenticação do provedor fica fora desse teste.
