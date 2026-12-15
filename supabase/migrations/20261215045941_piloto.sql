-- Estornos preservam o recibo e nunca movimentam dinheiro no banco.
ALTER TABLE public.ordens ADD COLUMN estornos jsonb NOT NULL DEFAULT '[]';
CREATE FUNCTION ritmeia_privado.validar_estorno() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   IF OLD.estornos <> '[]' THEN RAISE EXCEPTION 'Ordem com estorno deve ser preservada'; END IF;
   RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN NEW.estornos:='[]'; END IF;
 IF EXISTS(SELECT FROM jsonb_array_elements(NEW.pagamentos) p JOIN jsonb_array_elements(NEW.estornos) e ON e->>'id'=p->>'id')
 THEN RAISE EXCEPTION 'Este lançamento já foi estornado'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.validar_estorno() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validar_estorno BEFORE INSERT OR UPDATE OF pagamentos,estornos OR DELETE ON public.ordens
 FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.validar_estorno();

CREATE FUNCTION ritmeia_privado.estornar_pagamento(p_ordem uuid,p_id text,p_motivo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.ordens; recibo jsonb;
BEGIN
 SELECT * INTO STRICT o FROM public.ordens WHERE id=p_ordem AND user_id=auth.uid() FOR UPDATE;
 IF EXISTS(SELECT FROM jsonb_array_elements(o.estornos) e WHERE e->>'id'=p_id) THEN RETURN; END IF;
 IF COALESCE(length(trim(p_motivo)),0) NOT BETWEEN 3 AND 160 THEN RAISE EXCEPTION 'Informe o motivo do estorno'; END IF;
 SELECT p INTO STRICT recibo FROM jsonb_array_elements(o.pagamentos) p WHERE p->>'id'=p_id;
 UPDATE public.ordens SET
 pagamentos=COALESCE((SELECT jsonb_agg(p ORDER BY i) FROM jsonb_array_elements(o.pagamentos) WITH ORDINALITY a(p,i) WHERE p->>'id' IS DISTINCT FROM p_id),'[]'),
 estornos=o.estornos||jsonb_build_array(recibo||jsonb_build_object('quando',now(),'motivo',trim(p_motivo))),
 historico=o.historico||jsonb_build_array(jsonb_build_object('data',now(),'texto','Estorno de R$ '||replace(to_char((recibo->>'valor')::numeric,'FM999999999999990.00'),'.',',')||' via '||(recibo->>'forma')||' · '||trim(p_motivo)))
 WHERE id=o.id AND user_id=auth.uid();
END $$;
CREATE FUNCTION public.ritmeia_estornar_pagamento(p_ordem uuid,p_id text,p_motivo text) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ritmeia_privado.estornar_pagamento(p_ordem,p_id,p_motivo)$$;
REVOKE ALL ON FUNCTION ritmeia_privado.estornar_pagamento(uuid,text,text), public.ritmeia_estornar_pagamento(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION ritmeia_privado.estornar_pagamento(uuid,text,text), public.ritmeia_estornar_pagamento(uuid,text,text) TO authenticated;

CREATE TABLE public.piloto_eventos(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(),
 criado_em timestamptz NOT NULL DEFAULT now(), categoria text NOT NULL CHECK(categoria IN ('erro','sugestao','falha','caixa')),
 tela text NOT NULL CHECK(length(tela) BETWEEN 1 AND 32), detalhe text NOT NULL CHECK(length(detalhe) BETWEEN 1 AND 600));
CREATE INDEX piloto_usuario ON public.piloto_eventos(user_id,criado_em);
ALTER TABLE public.piloto_eventos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.piloto_eventos FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT(categoria,tela,detalhe) ON public.piloto_eventos TO authenticated;
CREATE POLICY meus_eventos ON public.piloto_eventos FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE POLICY criar_eventos ON public.piloto_eventos FOR INSERT TO authenticated WITH CHECK(user_id=(SELECT auth.uid()) AND categoria<>'caixa');
-- Confere o movimento no servidor antes de guardar cada versão do fechamento.
CREATE FUNCTION ritmeia_privado.fechar(p_dia date,p_valores jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE totais jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_dia IS NULL OR p_dia>(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'Dia inválido'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::text),p_dia-date '2000-01-01');
 WITH movimentos AS (
 SELECT p->>'forma' forma,(p->>'valor')::numeric valor,(p->>'data')::timestamptz instante
 FROM public.ordens o CROSS JOIN LATERAL jsonb_array_elements(o.pagamentos||o.estornos) p WHERE o.user_id=auth.uid()
 UNION ALL SELECT e->>'forma',-(e->>'valor')::numeric,(e->>'quando')::timestamptz
 FROM public.ordens o CROSS JOIN LATERAL jsonb_array_elements(o.estornos) e WHERE o.user_id=auth.uid())
 SELECT jsonb_build_object('Pix',coalesce(sum(valor) FILTER(WHERE forma='Pix'),0),'Dinheiro',coalesce(sum(valor) FILTER(WHERE forma='Dinheiro'),0),'Cartão',coalesce(sum(valor) FILTER(WHERE forma='Cartão'),0),'movimentos',count(*))
 INTO totais FROM movimentos WHERE (instante AT TIME ZONE 'America/Sao_Paulo')::date=p_dia;
 IF totais IS DISTINCT FROM p_valores THEN RAISE EXCEPTION 'O caixa mudou. Atualize antes de fechar.'; END IF;
 IF (SELECT detalhe::jsonb FROM public.piloto_eventos WHERE user_id=auth.uid() AND categoria='caixa' AND tela=p_dia::text ORDER BY criado_em DESC LIMIT 1) IS DISTINCT FROM totais THEN
 INSERT INTO public.piloto_eventos(categoria,tela,detalhe) VALUES('caixa',p_dia::text,totais::text);
 END IF;
END $$;
CREATE FUNCTION public.ritmeia_fechar(p_dia date,p_valores jsonb) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ritmeia_privado.fechar(p_dia,p_valores)$$;
REVOKE ALL ON FUNCTION ritmeia_privado.fechar(date,jsonb), public.ritmeia_fechar(date,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION ritmeia_privado.fechar(date,jsonb), public.ritmeia_fechar(date,jsonb) TO authenticated;

-- Cópias do aplicativo, isoladas da API. Apenas o administrador executa e lê.
CREATE TABLE ritmeia_privado.copias(dia date PRIMARY KEY, criada timestamptz DEFAULT now(), dados jsonb NOT NULL, resumo text NOT NULL);
ALTER TABLE ritmeia_privado.copias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ritmeia_privado.copias FROM PUBLIC,anon,authenticated;
CREATE FUNCTION ritmeia_privado.copiar() RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; pacote jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(13895531);
 IF (SELECT count(*) FROM ritmeia_privado.copias)>=8 THEN RETURN; END IF;
 SELECT jsonb_build_object('tables',jsonb_build_object(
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
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.copiar() FROM PUBLIC,anon,authenticated;
