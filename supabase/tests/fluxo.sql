BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
 dono uuid:=gen_random_uuid(); outro uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
 eq uuid:=gen_random_uuid(); os uuid:=gen_random_uuid(); p uuid:=gen_random_uuid();
 m uuid:=gen_random_uuid(); saida uuid:=gen_random_uuid(); v bigint; convite uuid;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',dono::text,true);
 INSERT INTO public.clientes(id,nome,telefone) VALUES(c,'QA Antigo','(35) 90000-0010'),(d,'QA Novo','35900000010');
 INSERT INTO public.equipamentos(id,cliente_id,tipo) VALUES(eq,c,'Gerador');
 INSERT INTO public.ordens(id,cliente_id,equipamento_id,cliente,tipo_maquina,problema)
 VALUES(os,c,eq,'Teste','Gerador','Motor não liga');
 PERFORM public.ritmeia_atualizar_contato(c);
 IF NOT EXISTS(SELECT 1 FROM public.ordens WHERE id=os AND cliente='QA Antigo') THEN RAISE EXCEPTION 'Contato'; END IF;
 PERFORM public.ritmeia_unir(c,d);
 IF NOT EXISTS(SELECT 1 FROM public.ordens WHERE id=os AND cliente_id=d AND cliente='QA Novo') OR NOT EXISTS(SELECT 1 FROM public.equipamentos WHERE id=eq AND cliente_id=d) THEN RAISE EXCEPTION 'União'; END IF;
 INSERT INTO public.entrada_complementos(id,ordem_id,acessorios) VALUES(gen_random_uuid(),os,'Capa');
 INSERT INTO public.pecas_estoque(id,nome,minimo) VALUES(p,'Teste fluxo',0);
 PERFORM public.ritmeia_movimentar_estoque(m,p,'entrada',2,10);
 SELECT revisao INTO v FROM public.ordens WHERE id=os;
 PERFORM public.ritmeia_usar_peca(saida,os,v,p,1250);
 PERFORM public.ritmeia_usar_peca(saida,os,v,p,1250);
 IF (SELECT saldo FROM public.pecas_estoque WHERE id=p)<>1 OR NOT EXISTS(SELECT 1 FROM public.ordens WHERE id=os AND jsonb_array_length(itens)=1 AND (itens->0->>'valor')::numeric=1250) THEN RAISE EXCEPTION 'Baixa'; END IF;
 BEGIN
  PERFORM public.ritmeia_estornar(saida);
  RAISE EXCEPTION 'Saída vinculada aceita' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 UPDATE public.ordens SET itens='[]' WHERE id=os;
 IF (SELECT saldo FROM public.pecas_estoque WHERE id=p)<>2 THEN RAISE EXCEPTION 'Devolução'; END IF;
 PERFORM public.ritmeia_estornar(m); PERFORM public.ritmeia_estornar(m);
 IF (SELECT saldo FROM public.pecas_estoque WHERE id=p)<>0 THEN RAISE EXCEPTION 'Estorno'; END IF;
 convite:=public.ritmeia_convidar('QA','tecnico');
 PERFORM set_config('request.jwt.claim.sub',outro::text,true);
 PERFORM public.ritmeia_aceitar_convite(convite);
 IF NOT EXISTS(SELECT 1 FROM public.ritmeia_fila_tecnica(dono,0) WHERE id=os AND problema='Motor não liga') OR EXISTS(SELECT 1 FROM public.entrada_complementos WHERE ordem_id=os) THEN RAISE EXCEPTION 'Fila'; END IF;
 PERFORM set_config('request.jwt.claim.sub',dono::text,true);
 UPDATE public.ordens SET problema='Preço R$ 50' WHERE id=os;
 PERFORM set_config('request.jwt.claim.sub',outro::text,true);
 IF EXISTS(SELECT 1 FROM public.ritmeia_fila_tecnica(dono,0) WHERE id=os AND problema LIKE '%50%') THEN RAISE EXCEPTION 'Valor compartilhado'; END IF;
END $$;
ROLLBACK;
