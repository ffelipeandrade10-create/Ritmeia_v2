-- Somente após multiempresa e gestor. A consulta externa não recebe dados do cliente.
ALTER TABLE public.perfil_oficina ADD COLUMN endereco text NOT NULL DEFAULT '' CHECK(length(endereco)<=140),
 ADD COLUMN contato text NOT NULL DEFAULT '' CHECK(length(contato)<=30);
GRANT UPDATE(endereco,contato) ON public.perfil_oficina TO authenticated;
CREATE TABLE ritmeia_privado.recibos(
 chave uuid PRIMARY KEY DEFAULT gen_random_uuid(), oficina uuid NOT NULL, ordem uuid NOT NULL,
 via integer NOT NULL, numero text NOT NULL, emissor text NOT NULL, perfil integer NOT NULL,
 valor numeric NOT NULL CHECK(valor>0), emitido timestamptz NOT NULL DEFAULT now(), invalidado timestamptz,
 UNIQUE(oficina,ordem,via),UNIQUE(oficina,numero)
);
CREATE UNIQUE INDEX recibo_vigente ON ritmeia_privado.recibos(oficina,ordem) WHERE invalidado IS NULL;
ALTER TABLE ritmeia_privado.recibos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ritmeia_privado.recibos FROM PUBLIC,anon,authenticated;
CREATE FUNCTION ritmeia_privado.invalidar_recibo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' OR NEW.status NOT IN ('Pronta','Entregue')
 OR (NEW.pagamentos,NEW.itens,NEW.cliente,NEW.tipo_maquina,NEW.marca,NEW.modelo,NEW.numero,NEW.user_id)
 IS DISTINCT FROM (OLD.pagamentos,OLD.itens,OLD.cliente,OLD.tipo_maquina,OLD.marca,OLD.modelo,OLD.numero,OLD.user_id)
 OR (SELECT h->'garantia' FROM jsonb_array_elements(NEW.historico) WITH ORDINALITY t(h,n) WHERE h?'garantia' ORDER BY n DESC LIMIT 1)
 IS DISTINCT FROM (SELECT h->'garantia' FROM jsonb_array_elements(OLD.historico) WITH ORDINALITY t(h,n) WHERE h?'garantia' ORDER BY n DESC LIMIT 1) THEN
 UPDATE ritmeia_privado.recibos SET invalidado=now() WHERE oficina=OLD.user_id AND ordem=OLD.id AND invalidado IS NULL;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.invalidar_recibo() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER conferir_recibo AFTER UPDATE OR DELETE ON public.ordens FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.invalidar_recibo();

CREATE FUNCTION ritmeia_privado.recibo(p_ordem uuid,p_revisao bigint,p_perfil integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE dono uuid:=ritmeia_privado.atual(); o public.ordens; p public.perfil_oficina; r ritmeia_privado.recibos; total numeric; proxima int;
BEGIN
 SELECT * INTO STRICT o FROM public.ordens WHERE user_id=dono AND id=p_ordem FOR UPDATE;
 SELECT * INTO STRICT p FROM public.perfil_oficina WHERE user_id=dono FOR SHARE;
 SELECT sum((i->>'valor')::numeric) INTO total FROM jsonb_array_elements(o.itens) i;
 IF o.revisao IS DISTINCT FROM p_revisao OR p.revisao IS DISTINCT FROM p_perfil OR o.status NOT IN ('Pronta','Entregue')
 OR coalesce(total,0)<=0 OR total IS DISTINCT FROM (SELECT sum((v->>'valor')::numeric) FROM jsonb_array_elements(o.pagamentos) v)
 OR EXISTS(SELECT FROM jsonb_array_elements(o.pagamentos) v WHERE coalesce((v->>'valor')::numeric,0)<=0 OR v->>'data' IS NULL)
 THEN RAISE EXCEPTION 'Confira a ordem e a quitação'; END IF;
 SELECT * INTO r FROM ritmeia_privado.recibos WHERE oficina=dono AND ordem=o.id AND invalidado IS NULL;
 IF NOT FOUND OR r.perfil<>p.revisao THEN
 UPDATE ritmeia_privado.recibos SET invalidado=now() WHERE chave=r.chave;
 SELECT coalesce(max(via),0)+1 INTO proxima FROM ritmeia_privado.recibos WHERE oficina=dono AND ordem=o.id;
 INSERT INTO ritmeia_privado.recibos(oficina,ordem,via,numero,emissor,perfil,valor)
 VALUES(dono,o.id,proxima,'R-'||o.numero||'-'||proxima,p.nome,p.revisao,total) RETURNING * INTO r;
 END IF;
 RETURN jsonb_build_object('numero',r.numero,'chave',r.chave,'emitido',r.emitido,'valor',r.valor);
END $$;
CREATE FUNCTION public.ritmeia_recibo(p_ordem uuid,p_revisao bigint,p_perfil integer) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.recibo(p_ordem,p_revisao,p_perfil) $$;
CREATE FUNCTION ritmeia_privado.lista_recibos() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('numero',numero,'ordem',ordem,'valor',valor,'emitido',emitido,'invalidado',invalidado) ORDER BY emitido DESC,via DESC),'[]') FROM ritmeia_privado.recibos WHERE oficina=ritmeia_privado.atual()
$$;
CREATE FUNCTION public.ritmeia_recibos() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.lista_recibos() $$;
REVOKE ALL ON FUNCTION public.ritmeia_recibo(uuid,bigint,integer),ritmeia_privado.recibo(uuid,bigint,integer),public.ritmeia_recibos(),ritmeia_privado.lista_recibos() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ritmeia_recibo(uuid,bigint,integer),ritmeia_privado.recibo(uuid,bigint,integer),public.ritmeia_recibos(),ritmeia_privado.lista_recibos() TO authenticated;
CREATE FUNCTION public.ritmeia_verificar_recibo(p_chave uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN invalidado IS NOT NULL THEN '{"valido":false}'::jsonb ELSE jsonb_build_object('valido',true,'numero',numero,'emissor',emissor,'valor',valor,'emitido',emitido) END FROM ritmeia_privado.recibos WHERE chave=p_chave
$$;
REVOKE ALL ON FUNCTION public.ritmeia_verificar_recibo(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ritmeia_verificar_recibo(uuid) TO anon,authenticated;
CREATE OR REPLACE FUNCTION ritmeia_privado.copiar() RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; pacote jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(13895531);
 IF EXISTS(SELECT FROM ritmeia_privado.copias WHERE dia=hoje) THEN RETURN; END IF;
 SELECT jsonb_build_object('tables',jsonb_build_object(
 'recibos',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM ritmeia_privado.recibos t),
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
