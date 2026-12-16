-- Ritmeia Oficina, após oficina_diaria. Executar em uma única transação.
-- user_id continua sendo a chave de isolamento, agora identifica a oficina.
-- O UUID da primeira oficina coincide com o da conta para preservar os dados.
CREATE TABLE ritmeia_privado.oficinas(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 titular uuid NOT NULL, nome text NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 100),
 criada_em timestamptz NOT NULL DEFAULT now(), ultimo_numero bigint NOT NULL DEFAULT 0,
 UNIQUE(titular,nome)
);
CREATE TABLE ritmeia_privado.configuracao(
 unica boolean PRIMARY KEY DEFAULT true CHECK(unica), cadastro boolean NOT NULL DEFAULT false,
 captcha text, administrador uuid, CHECK(NOT cadastro OR coalesce(length(trim(captcha)),0)>10)
);
INSERT INTO ritmeia_privado.configuracao DEFAULT VALUES;
CREATE TABLE ritmeia_privado.exclusoes(
 titular uuid PRIMARY KEY, solicitado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ritmeia_privado.oficinas ENABLE ROW LEVEL SECURITY;
ALTER TABLE ritmeia_privado.configuracao ENABLE ROW LEVEL SECURITY;
ALTER TABLE ritmeia_privado.exclusoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ritmeia_privado.oficinas,ritmeia_privado.configuracao,ritmeia_privado.exclusoes FROM PUBLIC,anon,authenticated;

INSERT INTO ritmeia_privado.oficinas(id,titular,nome,ultimo_numero)
 SELECT u.id,u.id,coalesce(p.nome,'Minha oficina'),
 coalesce((SELECT max(substring(o.numero from '^OS-([0-9]+)$')::bigint) FROM public.ordens o WHERE o.user_id=u.id),0)
 FROM auth.users u LEFT JOIN public.perfil_oficina p ON p.user_id=u.id WHERE u.email_confirmed_at IS NOT NULL;

CREATE FUNCTION ritmeia_privado.inscrever() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.email_confirmed_at IS NOT NULL THEN
 INSERT INTO ritmeia_privado.oficinas(id,titular,nome)
 VALUES(NEW.id,NEW.id,coalesce(nullif(left(trim(NEW.raw_user_meta_data->>'oficina'),100),''),'Minha oficina'))
 ON CONFLICT(id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.inscrever() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ritmeia_confirmacao AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
 FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.inscrever();

CREATE OR REPLACE FUNCTION ritmeia_privado.acesso_por_convite() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.invited_at IS NULL AND NOT EXISTS(SELECT FROM ritmeia_privado.configuracao WHERE cadastro)
 THEN RAISE EXCEPTION 'Cadastro por convite da oficina'; END IF;
 RETURN NEW;
END $$;
DO $$BEGIN
 IF NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND tgname='ritmeia_oficina')
 THEN RAISE EXCEPTION 'Instale somente no projeto Oficina com cadastro protegido'; END IF;
END$$;

CREATE FUNCTION ritmeia_privado.pessoa() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT u.id FROM auth.users u WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL
 AND NOT EXISTS(SELECT FROM ritmeia_privado.exclusoes WHERE titular=u.id)
$$;
CREATE FUNCTION ritmeia_privado.atual() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT id FROM ritmeia_privado.oficinas
 WHERE titular=ritmeia_privado.pessoa() AND id=coalesce(
 nullif(nullif(current_setting('request.headers',true),'')::jsonb->>'x-ritmeia-oficina','')::uuid,auth.uid())
$$;
REVOKE ALL ON FUNCTION ritmeia_privado.atual(),ritmeia_privado.pessoa() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION ritmeia_privado.atual(),ritmeia_privado.pessoa() TO authenticated;

-- Reescreve somente as regras e funções de negócio conhecidas, sem trocar auth.uid().
DO $$
DECLARE r record; alvo text; sql text;
BEGIN
 FOR r IN SELECT tablename,policyname,qual,with_check FROM pg_policies WHERE schemaname='public'
 AND tablename IN ('ordens','clientes','equipamentos','entrada_comprovantes','entrada_complementos','cobrancas','documentos_fiscais','pecas_estoque','movimentos_estoque','fornecedores','despesas_oficina','equipe_convites','perfil_oficina','piloto_eventos') LOOP
 sql:=format('ALTER POLICY %I ON public.%I',r.policyname,r.tablename);
 IF r.qual IS NOT NULL THEN sql:=sql||' USING ('||replace(r.qual,'auth.uid()','ritmeia_privado.atual()')||')'; END IF;
 IF r.with_check IS NOT NULL THEN sql:=sql||' WITH CHECK ('||replace(r.with_check,'auth.uid()','ritmeia_privado.atual()')||')'; END IF;
 EXECUTE sql;
 END LOOP;
 FOR r IN SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public'
 AND column_default='auth.uid()' AND (column_name='user_id' OR (table_name='perfil_oficina' AND column_name='id') OR (table_name='equipe_convites' AND column_name='dono')) LOOP
 EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT ritmeia_privado.atual()',r.table_name,r.column_name);
 END LOOP;
 FOR r IN SELECT proname,pg_get_functiondef(oid) AS def FROM pg_proc WHERE pronamespace IN ('public'::regnamespace,'ritmeia_privado'::regnamespace)
 AND (proname LIKE 'oficinia_%' OR proname LIKE 'ritmeia_%' OR proname IN ('estornar_pagamento','reverter','usar_peca','fechar','fila_tecnica'))
 AND prokind='f' AND prosrc LIKE '%auth.uid()%' LOOP
 alvo:=CASE WHEN r.proname IN ('ritmeia_fila','fila_tecnica','ritmeia_status_tecnico','ritmeia_aceitar_convite') THEN 'ritmeia_privado.pessoa()' ELSE 'ritmeia_privado.atual()' END;
 EXECUTE replace(r.def,'auth.uid()',alvo);
 END LOOP;
END $$;
ALTER POLICY meus_vinculos ON public.equipe_membros USING
 (dono=(SELECT ritmeia_privado.atual()) OR membro=(SELECT ritmeia_privado.pessoa()));
CREATE OR REPLACE FUNCTION public.oficinia_numero_os() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n text;
BEGIN
 IF NEW.user_id IS DISTINCT FROM ritmeia_privado.atual() THEN RAISE EXCEPTION 'Confira a oficina'; END IF;
 UPDATE ritmeia_privado.oficinas SET ultimo_numero=ultimo_numero+1 WHERE id=NEW.user_id
 RETURNING ultimo_numero::text INTO STRICT n;
 NEW.numero:='OS-'||lpad(n,greatest(4,length(n)),'0');
 NEW.pagamentos:='[]'::jsonb;
 RETURN NEW;
END $$;

CREATE FUNCTION ritmeia_privado.conta() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('oficinas',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'nome',coalesce(p.nome,o.nome)) ORDER BY o.criada_em,o.id)
 FROM ritmeia_privado.oficinas o LEFT JOIN public.perfil_oficina p ON p.id=o.id WHERE o.titular=ritmeia_privado.pessoa()),'[]'::jsonb),
 'exclusao',EXISTS(SELECT FROM ritmeia_privado.exclusoes WHERE titular=auth.uid()),
 'admin',CASE WHEN administrador=ritmeia_privado.pessoa() THEN jsonb_build_object(
 'oficinas',(SELECT count(*) FROM ritmeia_privado.oficinas),'contas',(SELECT count(DISTINCT titular) FROM ritmeia_privado.oficinas),
 'exclusoes',(SELECT count(*) FROM ritmeia_privado.exclusoes),'ultimaCopia',(SELECT max(dia) FROM ritmeia_privado.copias)) END)
 FROM ritmeia_privado.configuracao
$$;
CREATE FUNCTION public.ritmeia_conta() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.conta() $$;
CREATE FUNCTION ritmeia_privado.nova_oficina(p_nome text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE titular_id uuid:=ritmeia_privado.pessoa(); nova uuid;
BEGIN
 IF titular_id IS NULL OR length(trim(p_nome)) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Confira o nome'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(titular_id::text,0));
 SELECT id INTO nova FROM ritmeia_privado.oficinas WHERE titular=titular_id AND lower(nome)=lower(trim(p_nome));
 IF nova IS NOT NULL THEN RETURN nova; END IF;
 IF (SELECT count(*) FROM ritmeia_privado.oficinas WHERE titular=titular_id)>=10 THEN RAISE EXCEPTION 'Limite do piloto'; END IF;
 INSERT INTO ritmeia_privado.oficinas(titular,nome) VALUES(titular_id,trim(p_nome)) RETURNING id INTO nova;
 RETURN nova;
END $$;
CREATE FUNCTION public.ritmeia_nova_oficina(p_nome text) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.nova_oficina(p_nome) $$;
CREATE FUNCTION ritmeia_privado.encerrar(p_confirmacao text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE pessoa uuid:=ritmeia_privado.pessoa();
BEGIN
 IF pessoa IS NULL OR p_confirmacao IS DISTINCT FROM 'EXCLUIR MINHA CONTA' THEN RAISE EXCEPTION 'Confirmação necessária'; END IF;
 INSERT INTO ritmeia_privado.exclusoes(titular) VALUES(pessoa);
 DELETE FROM public.equipe_convites WHERE dono IN (SELECT id FROM ritmeia_privado.oficinas WHERE titular=pessoa);
 DELETE FROM public.equipe_membros WHERE membro=pessoa OR dono IN (SELECT id FROM ritmeia_privado.oficinas WHERE titular=pessoa);
END $$;
CREATE FUNCTION public.ritmeia_encerrar(p_confirmacao text) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.encerrar(p_confirmacao) $$;
DO $$ DECLARE f text;
BEGIN
 FOREACH f IN ARRAY ARRAY['ritmeia_privado.conta()','public.ritmeia_conta()','ritmeia_privado.nova_oficina(text)','public.ritmeia_nova_oficina(text)','ritmeia_privado.encerrar(text)','public.ritmeia_encerrar(text)'] LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon',f);
 EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f);
 END LOOP;
END $$;
CREATE FUNCTION public.ritmeia_cadastro() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('aberto',cadastro,'captcha',captcha) FROM ritmeia_privado.configuracao
$$;
REVOKE ALL ON FUNCTION public.ritmeia_cadastro() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ritmeia_cadastro() TO anon,authenticated;
CREATE OR REPLACE FUNCTION ritmeia_privado.copiar() RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; pacote jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(13895531);
 IF EXISTS(SELECT FROM ritmeia_privado.copias WHERE dia=hoje) THEN RETURN; END IF;
 SELECT jsonb_build_object('tables',jsonb_build_object(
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
REVOKE ALL ON FUNCTION ritmeia_privado.copiar() FROM PUBLIC,anon,authenticated;
