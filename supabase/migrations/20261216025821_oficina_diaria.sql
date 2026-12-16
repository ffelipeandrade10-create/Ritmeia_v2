CREATE TABLE public.perfil_oficina (
 id uuid PRIMARY KEY DEFAULT auth.uid(),
 user_id uuid NOT NULL DEFAULT auth.uid() UNIQUE CHECK(id=user_id),
 nome text NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 100),
 localidade text NOT NULL CHECK(length(trim(localidade)) BETWEEN 1 AND 90),
 cnpj text NOT NULL DEFAULT '' CHECK(length(cnpj)<=18),
 logo text NOT NULL DEFAULT '' CHECK(length(logo)<=330000 AND (logo='' OR logo LIKE 'data:image/jpeg;base64,%')),
 revisao integer NOT NULL DEFAULT 1 CHECK(revisao>0)
);
ALTER TABLE public.perfil_oficina ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.perfil_oficina FROM anon,authenticated,PUBLIC;
GRANT SELECT,INSERT,UPDATE(nome,localidade,cnpj,logo,revisao) ON public.perfil_oficina TO authenticated;
CREATE POLICY perfil_proprio ON public.perfil_oficina FOR ALL TO authenticated
USING (user_id=(SELECT auth.uid())) WITH CHECK (user_id=(SELECT auth.uid()));

CREATE OR REPLACE FUNCTION ritmeia_privado.copiar() RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; pacote jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(13895531);
 IF EXISTS(SELECT FROM ritmeia_privado.copias WHERE dia=hoje) THEN RETURN; END IF;
 SELECT jsonb_build_object('tables',jsonb_build_object(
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
