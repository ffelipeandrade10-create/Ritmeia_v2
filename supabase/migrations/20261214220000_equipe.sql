-- Every owner keeps the original private tables. A shared queue exposes only
-- service number, equipment type, date and status, without personal or financial data.
CREATE TABLE public.equipe_convites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dono uuid NOT NULL DEFAULT auth.uid(),
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 60),
  funcao text NOT NULL CHECK (funcao IN ('consulta','tecnico')),
  resumo bytea NOT NULL UNIQUE,
  expira timestamptz NOT NULL DEFAULT (now()+interval '30 minutes')
);
CREATE INDEX convites_dono ON public.equipe_convites(dono);
CREATE TABLE public.equipe_membros (
  dono uuid NOT NULL,
  membro uuid NOT NULL,
  nome text NOT NULL,
  funcao text NOT NULL CHECK (funcao IN ('consulta','tecnico')),
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dono,membro),
  CHECK (dono<>membro)
);
CREATE INDEX equipes_por_membro ON public.equipe_membros(membro);
ALTER TABLE public.equipe_convites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipe_membros ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.equipe_convites,public.equipe_membros FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,dono,nome,funcao,expira),DELETE ON public.equipe_convites TO authenticated;
GRANT SELECT,DELETE ON public.equipe_membros TO authenticated;
CREATE POLICY convites_do_dono ON public.equipe_convites TO authenticated
  USING (dono=(SELECT auth.uid()));
CREATE POLICY meus_vinculos ON public.equipe_membros TO authenticated
  USING (dono=(SELECT auth.uid()) OR membro=(SELECT auth.uid()));

CREATE FUNCTION public.ritmeia_convidar(p_nome text,p_funcao text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE codigo uuid:=gen_random_uuid(); titular uuid:=auth.uid();
BEGIN
  IF titular IS NULL THEN RAISE EXCEPTION 'Entre novamente'; END IF;
  DELETE FROM public.equipe_convites WHERE dono=titular AND expira<=now();
  INSERT INTO public.equipe_convites(dono,nome,funcao,resumo)
    VALUES(titular,btrim(p_nome),p_funcao,sha256(convert_to(codigo::text,'UTF8')));
  RETURN codigo;
END $$;

CREATE FUNCTION public.ritmeia_aceitar_convite(p_codigo uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE convite public.equipe_convites; pessoa uuid:=auth.uid();
BEGIN
  DELETE FROM public.equipe_convites
    WHERE resumo=sha256(convert_to(p_codigo::text,'UTF8')) AND expira>now() AND dono<>pessoa
    RETURNING * INTO convite;
  IF NOT FOUND OR pessoa IS NULL THEN RAISE EXCEPTION 'Convite inválido ou vencido'; END IF;
  INSERT INTO public.equipe_membros(dono,membro,nome,funcao)
    VALUES(convite.dono,pessoa,convite.nome,convite.funcao);
END $$;

CREATE FUNCTION public.ritmeia_fila(p_dono uuid,p_inicio integer DEFAULT 0)
RETURNS TABLE(id uuid, numero text, tipo_maquina text, prazo timestamptz, status text, revisao bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT o.id,o.numero,o.tipo_maquina,o.prazo,o.status,o.revisao
 FROM public.ordens o JOIN public.equipe_membros m ON m.dono=o.user_id
 WHERE m.membro=auth.uid() AND o.user_id=p_dono AND o.status<>'Entregue'
 ORDER BY o.prazo NULLS LAST,o.criada_em,o.id LIMIT 50 OFFSET greatest(0,p_inicio)
$$;

CREATE FUNCTION public.ritmeia_status_tecnico(p_dono uuid,p_ordem uuid,p_revisao bigint,p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE profissional public.equipe_membros;
BEGIN
  SELECT * INTO profissional FROM public.equipe_membros
    WHERE dono=p_dono AND membro=auth.uid() AND funcao='tecnico' FOR SHARE;
  IF NOT FOUND OR p_status IS NULL OR p_status NOT IN ('Em diagnóstico','Aguardando aprovação','Aguardando peças','Em manutenção','Pronta') THEN
    RAISE EXCEPTION 'Alteração não permitida';
  END IF;
  UPDATE public.ordens SET status=p_status,
    concluida_em=CASE WHEN p_status='Pronta' THEN now() ELSE NULL END,
    historico=historico||jsonb_build_array(jsonb_build_object('data',now(),'texto',profissional.nome||' alterou o status para '||p_status,'responsavel',profissional.membro))
    WHERE id=p_ordem AND user_id=p_dono AND revisao=p_revisao AND status NOT IN ('Entregue',p_status);
  IF NOT FOUND THEN RAISE EXCEPTION 'Atualize a fila antes de alterar a ordem'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.ritmeia_convidar(text,text),public.ritmeia_aceitar_convite(uuid),
  public.ritmeia_fila(uuid,integer),public.ritmeia_status_tecnico(uuid,uuid,bigint,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ritmeia_convidar(text,text),public.ritmeia_aceitar_convite(uuid),
  public.ritmeia_fila(uuid,integer),public.ritmeia_status_tecnico(uuid,uuid,bigint,text) TO authenticated;

-- Preserve all digits after the first 9,999 orders.
CREATE OR REPLACE FUNCTION public.oficinia_numero_os()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n text:=nextval('public.oficinia_os_seq'::regclass)::text;
BEGIN
 NEW.numero:='OS-'||lpad(n,greatest(4,length(n)),'0');
 NEW.pagamentos:='[]'::jsonb;
 RETURN NEW;
END $$;
