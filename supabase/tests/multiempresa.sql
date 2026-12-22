-- Somente no banco efêmero, após as migrações anteriores.
BEGIN;
CREATE TABLE auth.users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, created_at timestamptz DEFAULT now(), last_sign_in_at timestamptz, deleted_at timestamptz, invited_at timestamptz, email_confirmed_at timestamptz,raw_user_meta_data jsonb);
CREATE FUNCTION ritmeia_privado.acesso_por_convite() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER ritmeia_oficina BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.acesso_por_convite();
\ir ../releases/multiempresa.sql
\ir ../releases/gestor.sql
\ir ../releases/pagamento_revisao.sql
\ir ../releases/administracao.sql
\ir ../releases/recibos.sql
SET LOCAL ROLE anon;
DO $$ BEGIN IF public.ritmeia_cadastro()->>'aberto'<>'false' OR has_function_privilege(current_user,'public.ritmeia_conta()','execute') THEN RAISE EXCEPTION 'cadastro'; END IF; END $$;
RESET ROLE;
DO $$BEGIN
 BEGIN INSERT INTO auth.users DEFAULT VALUES; RAISE EXCEPTION 'cadastro deveria estar fechado';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'Cadastro por convite%' THEN RAISE; END IF; END;
END$$;
UPDATE ritmeia_privado.configuracao SET captcha='apenas-teste-local',cadastro=true,administrador='11111111-1111-4111-8111-111111111111';
INSERT INTO auth.users(id,email_confirmed_at,raw_user_meta_data) VALUES
 ('11111111-1111-4111-8111-111111111111',now(),'{"oficina":"Oficina A"}'),
 ('22222222-2222-4222-8222-222222222222',now(),'{"oficina":"Oficina B","admin":true}'),
 ('33333333-3333-4333-8333-333333333333',null,'{}');
UPDATE auth.users SET email=CASE WHEN id::text LIKE '2222%' THEN 'gestor@example.org' ELSE 'outro@example.org' END;
SET LOCAL ROLE authenticated;
DO $$
DECLARE recibo jsonb; revisao_inicial bigint; pg uuid:=gen_random_uuid(); a uuid:='11111111-1111-4111-8111-111111111111';b uuid:='22222222-2222-4222-8222-222222222222';
 filial uuid; v uuid; os uuid; numero_os text; conv uuid; errado uuid; p uuid:=gen_random_uuid();
BEGIN
 PERFORM set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
 IF ritmeia_privado.atual() IS NOT NULL THEN RAISE EXCEPTION 'sem confirmação'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 IF public.ritmeia_conta()->'admin'->>'contas'<>'2' THEN RAISE EXCEPTION 'painel'; END IF;
 IF has_function_privilege('anon','public.ritmeia_painel(text,uuid,bigint)','execute') OR jsonb_array_length(public.ritmeia_painel('listar',null,null)->'usuarios')<>3 THEN RAISE EXCEPTION 'cadastros'; END IF;
 BEGIN PERFORM public.ritmeia_painel('suspender',a,0); RAISE EXCEPTION 'auto suspensão'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 BEGIN PERFORM public.ritmeia_painel('listar',null,null); RAISE EXCEPTION 'lista exposta'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.ritmeia_painel('fechar',null,0); RAISE EXCEPTION 'controle exposto'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM public.ritmeia_painel('suspender',b,0);
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 IF ritmeia_privado.atual() IS NOT NULL OR public.ritmeia_conta()->>'semAcesso'<>'true' THEN RAISE EXCEPTION 'suspensão'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM public.ritmeia_painel('revisar',b,1);
 PERFORM public.ritmeia_painel('cancelar',b,2);
 PERFORM public.ritmeia_painel('reativar',b,3);
 PERFORM public.ritmeia_painel('teste',b,4);
 PERFORM public.ritmeia_painel('fechar',null,5);
 IF public.ritmeia_cadastro()->>'aberto'<>'false' THEN RAISE EXCEPTION 'fechar'; END IF;
 IF jsonb_array_length(public.ritmeia_painel('abrir',null,6)->'historico')<>7 THEN RAISE EXCEPTION 'auditoria'; END IF;
 INSERT INTO public.clientes(nome) VALUES ('Teste A');
 INSERT INTO public.ordens(cliente,tipo_maquina,problema) VALUES('A','Gerador','Relato') RETURNING numero INTO numero_os;
 IF numero_os<>'OS-0001' THEN RAISE EXCEPTION 'numero inicial'; END IF;
 filial:=public.ritmeia_nova_oficina('Filial');
 IF filial IS NULL OR filial=a OR public.ritmeia_nova_oficina('Filial')<>filial THEN RAISE EXCEPTION 'filial'; END IF;
 PERFORM set_config('request.headers',json_build_object('x-ritmeia-oficina',filial)::text,true);
 IF EXISTS(SELECT FROM public.clientes) OR EXISTS(SELECT FROM public.ordens) THEN RAISE EXCEPTION 'misturou filiais'; END IF;
 INSERT INTO public.ordens(cliente,tipo_maquina,problema,itens) VALUES('Filial','Gerador','Problema','[{"valor":80,"tipo":"Peça","descricao":"Filtro"}]') RETURNING id,numero,user_id INTO os,numero_os,v;
 IF v<>filial OR numero_os<>'OS-0001' THEN RAISE EXCEPTION 'numero da filial'; END IF;
 INSERT INTO public.pecas_estoque(id,nome,minimo) VALUES(p,'Filtro',1);
 PERFORM public.ritmeia_movimentar_estoque(gen_random_uuid(),p,'entrada',2,30);
 SELECT revisao INTO revisao_inicial FROM public.ordens WHERE id=os;
 PERFORM public.ritmeia_receber(os,pg,40,'Pix',revisao_inicial);
 PERFORM public.ritmeia_receber(os,pg,40,'Pix',revisao_inicial);
 BEGIN
   PERFORM public.ritmeia_receber(os,gen_random_uuid(),40,'Pix',revisao_inicial);
   RAISE EXCEPTION 'Pagamento com revisão antiga';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'Ordem alterada antes%' THEN RAISE; END IF; END;
 INSERT INTO public.perfil_oficina(id,user_id,nome,localidade) VALUES(filial,filial,'Oficina QA','São Lourenço');
 BEGIN PERFORM public.ritmeia_recibo(os,(SELECT revisao FROM public.ordens WHERE id=os),1); RAISE EXCEPTION 'parcial emitido';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'Confira a ordem%' THEN RAISE; END IF; END;
 errado:=public.ritmeia_convidar_gestor('Outro','outro@example.org');
 conv:=public.ritmeia_convidar_gestor('João',' Gestor@example.org ');
 BEGIN PERFORM public.ritmeia_entrar_equipe(conv); RAISE EXCEPTION 'aceitou e-mail errado';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'Confira o convite%' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 BEGIN PERFORM public.ritmeia_entrar_equipe(errado); RAISE EXCEPTION 'outra conta aceitou';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'Confira o convite%' THEN RAISE; END IF; END;
 IF public.ritmeia_entrar_equipe(conv) IS DISTINCT FROM filial THEN RAISE EXCEPTION 'convite'; END IF;
 IF NOT EXISTS(SELECT FROM jsonb_array_elements(public.ritmeia_conta()->'oficinas') o WHERE o->>'id'=filial::text AND o->>'gestor'='true') THEN RAISE EXCEPTION 'acesso compartilhado'; END IF;
 IF EXISTS(SELECT FROM public.equipe_convites) THEN RAISE EXCEPTION 'viu convite'; END IF;
 DELETE FROM public.equipe_convites;
 IF FOUND THEN RAISE EXCEPTION 'cancelou convite'; END IF;
 INSERT INTO public.clientes(nome) VALUES ('Balcão') RETURNING user_id INTO v;
 IF v<>filial OR EXISTS(SELECT FROM public.clientes WHERE nome='Teste A') THEN RAISE EXCEPTION 'cliente'; END IF;
 INSERT INTO public.ordens(cliente,tipo_maquina,problema) VALUES ('Balcão','Motor','Não liga') RETURNING id INTO v;
 DELETE FROM public.ordens WHERE id=v;
 PERFORM public.ritmeia_movimentar_estoque(gen_random_uuid(),p,'entrada',1,30);
 PERFORM public.ritmeia_receber(os,gen_random_uuid(),40,'Pix',(SELECT revisao FROM public.ordens WHERE id=os));
 UPDATE public.ordens SET status='Entregue' WHERE id=os;
 IF NOT EXISTS(SELECT FROM public.ordens WHERE id=os AND status='Entregue' AND jsonb_array_length(pagamentos)=2)
 OR NOT EXISTS(SELECT FROM public.ritmeia_atividade() WHERE nome='João' AND acao='Pagamento ou estorno') THEN RAISE EXCEPTION 'entrega ou atividade'; END IF;
 UPDATE public.ordens SET status='Pronta' WHERE id=os;
 SELECT revisao INTO revisao_inicial FROM public.ordens WHERE id=os;
 recibo:=public.ritmeia_recibo(os,revisao_inicial,1);
 IF public.ritmeia_recibo(os,revisao_inicial,1) IS DISTINCT FROM recibo OR jsonb_array_length(public.ritmeia_recibos())<>1 THEN RAISE EXCEPTION 'duplicado'; END IF;
 IF public.ritmeia_verificar_recibo((recibo->>'chave')::uuid) IS DISTINCT FROM jsonb_build_object('valido',true,'numero',recibo->>'numero','emissor','Oficina QA','valor',80,'emitido',recibo->>'emitido') THEN RAISE EXCEPTION 'consulta'; END IF;
 IF public.ritmeia_verificar_recibo(gen_random_uuid()) IS NOT NULL OR has_function_privilege('anon','public.ritmeia_recibos()','execute') THEN RAISE EXCEPTION 'privacidade'; END IF;
 PERFORM public.ritmeia_estornar_pagamento(os,pg::text,'Ajuste de teste');
 IF public.ritmeia_verificar_recibo((recibo->>'chave')::uuid)->>'valido' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'estorno'; END IF;
 PERFORM public.ritmeia_receber(os,gen_random_uuid(),40,'Pix',(SELECT revisao FROM public.ordens WHERE id=os));
 IF public.ritmeia_recibo(os,(SELECT revisao FROM public.ordens WHERE id=os),1)->>'numero' IS DISTINCT FROM 'R-OS-0001-2' THEN RAISE EXCEPTION 'segunda via'; END IF;
 BEGIN PERFORM public.ritmeia_convidar('X','tecnico'); RAISE EXCEPTION 'convidou técnico';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'Sem permissão' THEN RAISE; END IF; END;
 BEGIN PERFORM public.ritmeia_convidar_gestor('X','x@example.org'); RAISE EXCEPTION 'convidou gestor';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'Confira o acesso%' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 IF NOT EXISTS(SELECT FROM public.clientes WHERE nome='Balcão') THEN RAISE EXCEPTION 'sem compartilhamento'; END IF;
 DELETE FROM public.equipe_membros WHERE membro=b AND dono=filial;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 IF ritmeia_privado.atual() IS NOT NULL OR EXISTS(SELECT FROM public.ritmeia_atividade()) OR public.ritmeia_recibos()<>'[]'::jsonb THEN RAISE EXCEPTION 'revogação'; END IF;
 BEGIN PERFORM public.ritmeia_entrar_equipe(conv); RAISE EXCEPTION 'convite reutilizado';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'Confira o convite%' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 UPDATE public.ordens SET status='Em manutenção' WHERE id=os;
 conv:=public.ritmeia_convidar('Técnico','tecnico');
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 IF ritmeia_privado.atual() IS NOT NULL OR EXISTS(SELECT FROM public.ordens) OR EXISTS(SELECT FROM public.pecas_estoque) THEN RAISE EXCEPTION 'oficina indevida'; END IF;
 PERFORM set_config('request.headers','{}',true);
 IF public.ritmeia_conta()->>'admin' IS NOT NULL THEN RAISE EXCEPTION 'admin indevido'; END IF;
 INSERT INTO public.ordens(cliente,tipo_maquina,problema) VALUES('B','Gerador','Relato') RETURNING numero INTO numero_os;
 IF numero_os<>'OS-0001' THEN RAISE EXCEPTION 'numero B'; END IF;
 PERFORM public.ritmeia_aceitar_convite(conv);
 IF (SELECT count(*) FROM public.ritmeia_fila_tecnica(filial,0))<>1 OR EXISTS(SELECT FROM public.ordens WHERE id=os) THEN RAISE EXCEPTION 'fila'; END IF;
 PERFORM public.ritmeia_status_tecnico(filial,os,(SELECT revisao FROM public.ritmeia_fila_tecnica(filial,0)),'Pronta');
 PERFORM public.ritmeia_encerrar('EXCLUIR MINHA CONTA');
 IF EXISTS(SELECT FROM public.ordens) OR EXISTS(SELECT FROM public.ritmeia_fila_tecnica(filial,0)) THEN RAISE EXCEPTION 'encerramento'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.headers',json_build_object('x-ritmeia-oficina',filial)::text,true);
 IF NOT EXISTS(SELECT FROM public.ordens WHERE id=os AND status='Pronta' AND jsonb_array_length(pagamentos)=2) THEN RAISE EXCEPTION 'pagamento na filial'; END IF;
END$$;
RESET ROLE;
SELECT ritmeia_privado.copiar();
DO $$BEGIN IF NOT EXISTS(SELECT FROM ritmeia_privado.copias WHERE jsonb_array_length(dados->'tables'->'oficinas')=3) THEN RAISE EXCEPTION 'backup'; END IF;END $$;
DO $check$
DECLARE pacote jsonb; chave text; origem regclass; divergiu boolean;
BEGIN
 SELECT dados INTO STRICT pacote FROM ritmeia_privado.copias
 WHERE dia=(now() AT TIME ZONE 'America/Sao_Paulo')::date
 AND resumo=encode(sha256(convert_to(dados::text,'UTF8')),'hex');
 IF (SELECT count(*) FROM jsonb_object_keys(pacote->'tables'))<>20 OR
 (pacote->'seq') IS DISTINCT FROM (SELECT jsonb_build_object('last_value',last_value,'is_called',is_called) FROM public.oficinia_os_seq)
 THEN RAISE EXCEPTION 'Pacote incompleto'; END IF;
 FOR chave IN SELECT jsonb_object_keys(pacote->'tables') LOOP
   origem:=format('%I.%I',CASE WHEN chave IN ('oficinas','exclusoes','atividade','recibos') THEN 'ritmeia_privado' ELSE 'public' END,chave)::regclass;
   EXECUTE format('CREATE TEMP TABLE recuperada (LIKE %s)',origem);
   EXECUTE format('INSERT INTO pg_temp.recuperada SELECT * FROM jsonb_populate_recordset(NULL::%s,$1)',origem) USING pacote->'tables'->chave;
   EXECUTE format('SELECT EXISTS(
      (SELECT to_jsonb(t) FROM %1$s t EXCEPT ALL SELECT to_jsonb(r) FROM pg_temp.recuperada r)
      UNION ALL
      (SELECT to_jsonb(r) FROM pg_temp.recuperada r EXCEPT ALL SELECT to_jsonb(t) FROM %1$s t))',origem) INTO divergiu;
   IF divergiu THEN RAISE EXCEPTION 'Restauração divergente em %',chave; END IF;
   DROP TABLE pg_temp.recuperada;
 END LOOP;
END $check$;
ROLLBACK;
