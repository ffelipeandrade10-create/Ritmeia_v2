# Várias oficinas por conta

## Publicação

A branch fase16-oficinas testa o código sem publicar na oficina. O teste de banco usa uma transação descartável com dois titulares, uma filial e uma conta sem confirmação. A versão final usa a mesma integração da branch oficina-netlify. O aplicativo antigo não entende a seleção de filiais.

1. Confira o backup e o projeto. Aplique supabase/releases/multiempresa.sql uma vez, em transação, após oficina_diaria e o bloqueio inicial de scripts/oficina-fim.sql. Não rode o teste descartável no Supabase real.
2. Verifique que a consulta pública ritmeia_cadastro retorna aberto=false. Publique o código após os testes. A versão nova precisa dessas funções de banco.
3. Mantenha o e-mail confirmado obrigatório, o login anônimo desligado e o único retorno HTTPS em /login. Configure SMTP transacional com remetente validado no provedor. Confirme a entrega e o retorno de um convite e da recuperação de senha em contas autorizadas. Não armazene credenciais neste repositório.
4. Crie um widget Turnstile para ritmeia-oficina.netlify.app. Salve o segredo apenas na proteção de autenticação do Supabase. A coluna captcha em ritmeia_privado.configuracao recebe somente a chave pública do widget. Ao configurar, mantenha cadastro=false. Confira login e recuperação com a proteção ativa antes de abrir.
5. O administrador é definido pelo UUID confirmado em ritmeia_privado.configuracao.administrador. Use somente o titular escolhido pelo responsável pelo Ritmeia. Não confie em metadados de cadastro para conceder o papel. O painel mostra apenas contagens e data da cópia.
6. Ative cadastro em ritmeia_privado.configuracao apenas após validar SMTP, confirmação e CAPTCHA no servidor. Para suspender novas inscrições, defina cadastro=false e preserve o CAPTCHA se estiver ativo. Convites e logins existentes continuam disponíveis. Para testar o fluxo público antes da abertura geral, use uma instalação separada com configurações equivalentes.

## Operação

O nome da oficina abre o seletor. Cada nova oficina começa vazia na OS-0001. Cada aba conserva sua seleção. Um mesmo e-mail pode abrir até dez oficinas durante o piloto. Uma conta nova não recebe acesso a nenhuma oficina já existente pelo nome ou CNPJ. O responsável convida uma conta pelo menu Equipe. Consulta vê a fila e técnico pode alterar etapas. Acesso a pagamentos e dados de clientes permanece com o titular da oficina.

Em Minhas oficinas, exporte separadamente os dados de cada unidade. A cópia interna inclui o vínculo dos titulares e contadores de OS em oficinas e as solicitações em exclusoes. Restaure essas duas coleções no esquema ritmeia_privado. A cópia não recria usuários do Auth. Preserve o controle paralelo e acompanhe volume e integridade das cópias, especialmente ao adicionar fotos.

Solicitar exclusão suspende o acesso a todas as unidades da conta e remove vínculos e convites. A solicitação permanece em ritmeia_privado.exclusoes para análise do administrador. Antes da remoção definitiva, valide o solicitante, identifique obrigações de guarda, trate usuários do Auth e registros conforme o caso e documente o resultado. O botão não promete apagar dados históricos nem cópias instantaneamente.
