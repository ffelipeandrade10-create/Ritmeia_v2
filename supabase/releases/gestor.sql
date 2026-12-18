-- Aplicar uma vez, em transação, depois de multiempresa.sql.
ALTER TABLE public.equipe_convites DROP CONSTRAINT equipe_convites_funcao_check,
 ADD CONSTRAINT equipe_convites_funcao_check CHECK (funcao IN ('consulta','tecnico','gestor'));
ALTER TABLE public.equipe_membros DROP CONSTRAINT equipe_membros_funcao_check,
 ADD CONSTRAINT equipe_membros_funcao_check CHECK (funcao IN ('consulta','tecnico','gestor'));

-- Preserva a validação exclusiva do titular para administração.
CREATE FUNCTION ritmeia_privado.propria() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT id FROM ritmeia_privado.oficinas
 WHERE titular=ritmeia_privado.pessoa() AND id=coalesce(
 nullif(nullif(current_setting('request.headers',true),'')::jsonb->>'x-ritmeia-oficina','')::uuid,auth.uid())
$$;
REVOKE ALL ON FUNCTION ritmeia_privado.propria() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION ritmeia_privado.propria() TO authenticated;
CREATE OR REPLACE FUNCTION ritmeia_privado.atual() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT o.id FROM ritmeia_privado.oficinas o
 WHERE o.id=coalesce(nullif(nullif(current_setting('request.headers',true),'')::jsonb->>'x-ritmeia-oficina','')::uuid,auth.uid())
 AND (o.titular=ritmeia_privado.pessoa() OR EXISTS (
 SELECT FROM public.equipe_membros m WHERE m.dono=o.id AND m.membro=ritmeia_privado.pessoa() AND m.funcao='gestor'))
 AND NOT EXISTS (SELECT FROM ritmeia_privado.exclusoes x WHERE x.titular=o.titular)
$$;
REVOKE ALL ON FUNCTION ritmeia_privado.atual() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION ritmeia_privado.atual() TO authenticated;

ALTER POLICY convites_do_dono ON public.equipe_convites USING (dono=(SELECT ritmeia_privado.propria()));
ALTER POLICY meus_vinculos ON public.equipe_membros USING
 (dono=(SELECT ritmeia_privado.propria()) OR membro=(SELECT ritmeia_privado.pessoa()));

CREATE OR REPLACE FUNCTION public.ritmeia_convidar(p_nome text,p_funcao text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE codigo uuid:=gen_random_uuid(); titular uuid:=ritmeia_privado.propria();
BEGIN
 IF titular IS NULL OR p_funcao NOT IN ('consulta','tecnico') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
 DELETE FROM public.equipe_convites WHERE dono=titular AND expira<=now();
 INSERT INTO public.equipe_convites(dono,nome,funcao,resumo)
 VALUES(titular,btrim(p_nome),p_funcao,sha256(convert_to(codigo::text,'UTF8')));
 RETURN codigo;
END $$;

CREATE FUNCTION ritmeia_privado.convidar_gestor(p_nome text,p_email text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE codigo uuid:=gen_random_uuid(); titular uuid:=ritmeia_privado.propria();
BEGIN
 IF titular IS NULL OR coalesce(trim(p_email),'') NOT LIKE '_%@_%' THEN RAISE EXCEPTION 'Confira o acesso e o e-mail'; END IF;
 DELETE FROM public.equipe_convites WHERE dono=titular AND expira<=now();
 INSERT INTO public.equipe_convites(dono,nome,funcao,resumo)
 VALUES(titular,btrim(p_nome),'gestor',sha256(convert_to(codigo::text||':'||lower(trim(p_email)),'UTF8')));
 RETURN codigo;
END $$;
CREATE FUNCTION public.ritmeia_convidar_gestor(p_nome text,p_email text) RETURNS uuid
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.convidar_gestor(p_nome,p_email) $$;

CREATE FUNCTION ritmeia_privado.entrar_equipe(p_codigo uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE convite public.equipe_convites; pessoa uuid:=ritmeia_privado.pessoa(); email_confirmado text;
BEGIN
 SELECT lower(trim(u.email)) INTO email_confirmado FROM auth.users u WHERE u.id=pessoa;
 DELETE FROM public.equipe_convites c WHERE c.expira>now()
 AND c.resumo=sha256(convert_to(p_codigo::text||CASE WHEN c.funcao='gestor' THEN ':'||email_confirmado ELSE '' END,'UTF8'))
 AND EXISTS(SELECT FROM ritmeia_privado.oficinas o WHERE o.id=c.dono AND o.titular<>pessoa)
 RETURNING * INTO convite;
 IF NOT FOUND THEN RAISE EXCEPTION 'Confira o convite e a conta'; END IF;
 INSERT INTO public.equipe_membros(dono,membro,nome,funcao) VALUES(convite.dono,pessoa,convite.nome,convite.funcao);
 IF convite.funcao='gestor' THEN RETURN convite.dono; END IF;
 RETURN NULL;
END $$;
CREATE FUNCTION public.ritmeia_entrar_equipe(p_codigo uuid) RETURNS uuid
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.entrar_equipe(p_codigo) $$;
CREATE OR REPLACE FUNCTION public.ritmeia_aceitar_convite(p_codigo uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN PERFORM ritmeia_privado.entrar_equipe(p_codigo); END $$;

CREATE OR REPLACE FUNCTION ritmeia_privado.conta() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('oficinas',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'nome',coalesce(p.nome,o.nome),'gestor',o.titular<>ritmeia_privado.pessoa()) ORDER BY o.criada_em,o.id)
 FROM ritmeia_privado.oficinas o LEFT JOIN public.perfil_oficina p ON p.id=o.id WHERE (o.titular=ritmeia_privado.pessoa()
 OR EXISTS (SELECT FROM public.equipe_membros m WHERE m.dono=o.id AND m.membro=ritmeia_privado.pessoa() AND m.funcao='gestor'))
 AND NOT EXISTS(SELECT FROM ritmeia_privado.exclusoes x WHERE x.titular=o.titular)),'[]'::jsonb),
 'exclusao',EXISTS(SELECT FROM ritmeia_privado.exclusoes WHERE titular=auth.uid()),
 'admin',CASE WHEN administrador=ritmeia_privado.pessoa() THEN jsonb_build_object(
 'oficinas',(SELECT count(*) FROM ritmeia_privado.oficinas),'contas',(SELECT count(DISTINCT titular) FROM ritmeia_privado.oficinas),
 'exclusoes',(SELECT count(*) FROM ritmeia_privado.exclusoes),'ultimaCopia',(SELECT max(dia) FROM ritmeia_privado.copias)) END)
 FROM ritmeia_privado.configuracao
$$;

-- Histórico separado, sem dados de clientes, textos livres da ordem ou valores.
CREATE TABLE ritmeia_privado.atividade(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, oficina uuid NOT NULL, pessoa uuid NOT NULL,
 nome text NOT NULL, quando timestamptz NOT NULL DEFAULT clock_timestamp(), recurso text NOT NULL,
 registro text, acao text NOT NULL
);
CREATE INDEX atividade_oficina ON ritmeia_privado.atividade(oficina,id DESC);
ALTER TABLE ritmeia_privado.atividade ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ritmeia_privado.atividade FROM PUBLIC,anon,authenticated;
CREATE FUNCTION ritmeia_privado.registrar_atividade() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ator uuid:=auth.uid(); linha jsonb; alvo uuid; apelido text; evento text;
BEGIN
 IF ator IS NULL THEN RETURN NULL; END IF;
 IF TG_OP='DELETE' THEN linha:=to_jsonb(OLD); ELSE linha:=to_jsonb(NEW); END IF;
 alvo:=coalesce(linha->>'user_id',linha->>'dono')::uuid;
 IF alvo IS NULL THEN SELECT user_id INTO alvo FROM public.ordens WHERE id=(linha->>'ordem_id')::uuid; END IF;
 IF alvo IS NULL THEN RETURN NULL; END IF;
 SELECT m.nome INTO apelido FROM public.equipe_membros m WHERE m.dono=alvo AND m.membro=ator;
 evento:=CASE TG_OP WHEN 'DELETE' THEN 'Exclusão' WHEN 'UPDATE' THEN 'Alteração' ELSE 'Cadastro' END;
 IF TG_TABLE_NAME='ordens' AND TG_OP='UPDATE' THEN
   IF OLD.pagamentos IS DISTINCT FROM NEW.pagamentos THEN evento:='Pagamento ou estorno';
   ELSIF OLD.status IS DISTINCT FROM NEW.status THEN evento:='Etapa alterada'; END IF;
 END IF;
 INSERT INTO ritmeia_privado.atividade(oficina,pessoa,nome,recurso,registro,acao)
 VALUES(alvo,ator,coalesce(apelido,CASE WHEN EXISTS(SELECT FROM ritmeia_privado.oficinas WHERE id=alvo AND titular=ator) THEN 'Proprietário' ELSE 'Membro' END),
 TG_ARGV[0],coalesce(linha->>'numero',linha->>'id',linha->>'ordem_id',linha->>'membro'),evento);
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.registrar_atividade() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE r record;
BEGIN
 FOR r IN SELECT * FROM (VALUES ('ordens','Ordem'),('clientes','Cliente'),('equipamentos','Máquina'),
 ('pecas_estoque','Peça'),('movimentos_estoque','Movimento'),('fornecedores','Fornecedor'),
 ('despesas_oficina','Despesa'),('cobrancas','Cobrança'),('perfil_oficina','Perfil'),('documentos_fiscais','Documento fiscal'),
 ('entrada_comprovantes','Entrada'),('entrada_complementos','Complemento'),('equipe_membros','Equipe'),('equipe_convites','Convite')) v(tabela,nome)
 LOOP EXECUTE format('CREATE TRIGGER atividade AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.registrar_atividade(%L)',r.tabela,r.nome); END LOOP;
END $$;
CREATE FUNCTION ritmeia_privado.atividade_recente() RETURNS TABLE(quando timestamptz,nome text,recurso text,registro text,acao text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT a.quando,a.nome,a.recurso,a.registro,a.acao FROM ritmeia_privado.atividade a
 WHERE a.oficina=ritmeia_privado.atual() ORDER BY a.id DESC LIMIT 100
$$;
CREATE FUNCTION public.ritmeia_atividade() RETURNS TABLE(quando timestamptz,nome text,recurso text,registro text,acao text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM ritmeia_privado.atividade_recente() $$;
DO $$ DECLARE f text;
BEGIN
 FOREACH f IN ARRAY ARRAY['ritmeia_privado.conta()','ritmeia_privado.convidar_gestor(text,text)','public.ritmeia_convidar_gestor(text,text)','ritmeia_privado.entrar_equipe(uuid)','public.ritmeia_entrar_equipe(uuid)','ritmeia_privado.atividade_recente()','public.ritmeia_atividade()'] LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon',f);
 EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION ritmeia_privado.copiar() RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; pacote jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(13895531);
 IF EXISTS(SELECT FROM ritmeia_privado.copias WHERE dia=hoje) THEN RETURN; END IF;
 SELECT jsonb_build_object('tables',jsonb_build_object(
 'atividade',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM ritmeia_privado.atividade t),
 'oficinas',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM ritmeia_privado.oficinas t),
 'exclusoes',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM ritmeia_privado.exclusoes t),
 'perfil_oficina',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.perfil_oficina t),
 'clientes',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.clientes t),
 'equipamentos',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.equipamentos t),
 'ordens',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.ordens t),
 'cobrancas',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.cobrancas t),
 'documentos_fiscais',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.documentos_fiscais t),
 'nfse_dps_contadores',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.nfse_dps_contadores t),
 'entrada_comprovantes',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.entrada_comprovantes t),
 'fornecedores',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.fornecedores t),
 'pecas_estoque',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.pecas_estoque t),
 'movimentos_estoque',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.movimentos_estoque t),
 'despesas_oficina',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.despesas_oficina t),
 'equipe_convites',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.equipe_convites t),
 'equipe_membros',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.equipe_membros t),
 'entrada_complementos',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.entrada_complementos t),
 'piloto_eventos',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.piloto_eventos t)),
 'seq',(SELECT jsonb_build_object('last_value',last_value,'is_called',is_called) FROM public.oficinia_os_seq)) INTO pacote;
 IF octet_length(pacote::text)>16777216 THEN RAISE EXCEPTION 'Cópia acima de 16 MiB. Exportar externamente.'; END IF;
 INSERT INTO ritmeia_privado.copias(dia,dados,resumo) VALUES(hoje,pacote,encode(sha256(convert_to(pacote::text,'UTF8')),'hex')) ON CONFLICT(dia) DO NOTHING;
 IF EXISTS (SELECT FROM ritmeia_privado.copias WHERE dia=hoje AND resumo=encode(sha256(convert_to(dados::text,'UTF8')),'hex')) THEN
   -- Preserve a cópia inicial da implantação e as oito datas mais recentes.
   DELETE FROM ritmeia_privado.copias WHERE dia IN
     (SELECT dia FROM ritmeia_privado.copias ORDER BY dia DESC OFFSET 8)
     AND dia<>(SELECT min(dia) FROM ritmeia_privado.copias);
 END IF;
END $$;
