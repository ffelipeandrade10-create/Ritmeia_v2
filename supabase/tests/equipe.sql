BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); terceiro uuid:=gen_random_uuid();
 os uuid:=gen_random_uuid(); convite uuid; v bigint;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 INSERT INTO public.ordens(id,cliente,tipo_maquina,problema) VALUES(os,'Fictício','Gerador','Teste');
 convite:=public.ritmeia_convidar('Cancelado','consulta');
 DELETE FROM public.equipe_convites WHERE dono=a AND nome='Cancelado';
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 BEGIN
  PERFORM public.ritmeia_aceitar_convite(convite);
  RAISE EXCEPTION 'Convite cancelado aceito' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 convite:=public.ritmeia_convidar('Consulta','consulta');
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 PERFORM public.ritmeia_aceitar_convite(convite);
 IF EXISTS (SELECT 1 FROM public.ordens WHERE id=os) OR NOT EXISTS (SELECT 1 FROM public.ritmeia_fila(a) WHERE id=os)
 THEN RAISE EXCEPTION 'Falha de isolamento da fila'; END IF;
 BEGIN
  PERFORM public.ritmeia_status_tecnico(a,os,0,'Pronta');
  RAISE EXCEPTION 'Leitor alterou OS' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',terceiro::text,true);
 BEGIN
  PERFORM public.ritmeia_aceitar_convite(convite);
  RAISE EXCEPTION 'Convite reutilizado' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 IF EXISTS (SELECT 1 FROM public.ritmeia_fila(a)) THEN RAISE EXCEPTION 'Fila visível sem convite'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 convite:=public.ritmeia_convidar('Técnico','tecnico');
 PERFORM set_config('request.jwt.claim.sub',terceiro::text,true);
 PERFORM public.ritmeia_aceitar_convite(convite);
 SELECT revisao INTO STRICT v FROM public.ritmeia_fila(a) WHERE id=os;
 PERFORM public.ritmeia_status_tecnico(a,os,v,'Em manutenção');
 BEGIN
  PERFORM public.ritmeia_status_tecnico(a,os,v,'Pronta');
  RAISE EXCEPTION 'Atualização desatualizada aceita' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN
  PERFORM public.ritmeia_status_tecnico(a,os,v+1,'Entregue');
  RAISE EXCEPTION 'Entrega indevida' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 IF NOT EXISTS(SELECT 1 FROM public.ordens WHERE id=os AND status='Em manutenção' AND historico->-1->>'responsavel'=terceiro::text)
 THEN RAISE EXCEPTION 'Histórico ausente'; END IF;
 DELETE FROM public.equipe_membros WHERE dono=a AND membro=terceiro;
 PERFORM set_config('request.jwt.claim.sub',terceiro::text,true);
 IF EXISTS(SELECT 1 FROM public.ritmeia_fila(a)) THEN RAISE EXCEPTION 'Revogação sem efeito'; END IF;
END $$;
ROLLBACK;
