-- Oficina multiempresa. A consulta respeita as políticas do usuário autenticado.
CREATE FUNCTION public.ritmeia_receber(p_ordem uuid,p_pagamento_id uuid,p_valor numeric,p_forma text,p_revisao bigint)
RETURNS public.ordens LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE atual public.ordens;
BEGIN
 SELECT * INTO atual FROM public.ordens WHERE id=p_ordem FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Confira a oficina e a ordem'; END IF;
 -- Uma repetição do mesmo pedido é validada pela rotina original dentro da trava.
 IF atual.revisao IS DISTINCT FROM p_revisao AND NOT EXISTS (
   SELECT FROM jsonb_array_elements(atual.pagamentos) p WHERE p->>'id'=p_pagamento_id::text
 ) THEN RAISE EXCEPTION 'Ordem alterada antes do pagamento'; END IF;
 RETURN public.oficinia_registrar_pagamento(p_ordem,p_pagamento_id,p_valor,p_forma);
END $$;
REVOKE ALL ON FUNCTION public.ritmeia_receber(uuid,uuid,numeric,text,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ritmeia_receber(uuid,uuid,numeric,text,bigint) TO authenticated;
