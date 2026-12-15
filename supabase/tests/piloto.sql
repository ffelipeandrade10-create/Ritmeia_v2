BEGIN;
DO $$
DECLARE dono uuid:=gen_random_uuid(); os uuid; recibo uuid; dia date; esperado jsonb; forma text;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',dono::text,true);
 FOR i IN 1..7 LOOP
 dia:=(now() AT TIME ZONE 'America/Sao_Paulo')::date-7+i;
 forma:=(ARRAY['Pix','Dinheiro','Cartão'])[(i-1)%3+1];
 os:=gen_random_uuid();recibo:=gen_random_uuid();
 SET LOCAL ROLE authenticated;
 INSERT INTO public.ordens(id,cliente,tipo_maquina,problema) VALUES(os,'Teste '||i,'Gerador','Fictício');
 UPDATE public.ordens SET itens='[{"valor":1250,"tipo":"Peça","descricao":"Motor"}]',status='Aguardando aprovação' WHERE id=os;
 UPDATE public.ordens SET status='Em manutenção' WHERE id=os;
 PERFORM public.oficinia_registrar_pagamento(os,recibo,1250,forma);
 IF i=1 THEN
 PERFORM public.ritmeia_estornar_pagamento(os,recibo::text,'Forma incorreta');
 PERFORM public.ritmeia_estornar_pagamento(os,recibo::text,'Forma incorreta');
 BEGIN
 PERFORM public.oficinia_registrar_pagamento(os,recibo,1250,forma);
 RAISE EXCEPTION 'Repetição indevida' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 PERFORM public.oficinia_registrar_pagamento(os,gen_random_uuid(),1250,forma);
 END IF;
 UPDATE public.ordens SET status='Pronta' WHERE id=os;
 UPDATE public.ordens SET status='Entregue' WHERE id=os;
 RESET ROLE;
 -- Apenas na massa de teste dentro da transação, simular os dias anteriores.
 UPDATE public.ordens SET pagamentos=jsonb_set(pagamentos,'{0,data}',to_jsonb(dia::text||'T12:00:00-03:00')),
 estornos=CASE WHEN i=1 THEN jsonb_set(jsonb_set(estornos,'{0,data}',to_jsonb(dia::text||'T10:00:00-03:00')),'{0,quando}',to_jsonb(dia::text||'T11:00:00-03:00')) ELSE estornos END
 WHERE id=os;
 SET LOCAL ROLE authenticated;
 esperado:=jsonb_build_object('Pix',0,'Cartão',0,'Dinheiro',0,'movimentos',CASE WHEN i=1 THEN 3 ELSE 1 END)||jsonb_build_object(forma,1250);
 PERFORM public.ritmeia_fechar(dia,esperado);
 PERFORM public.ritmeia_fechar(dia,esperado);
 RESET ROLE;
 END LOOP;
 SET LOCAL ROLE authenticated;
 IF (SELECT count(*) FROM public.piloto_eventos WHERE categoria='caixa')<>7 THEN RAISE EXCEPTION 'Fechamentos'; END IF;
 BEGIN
 PERFORM public.ritmeia_fechar(dia,'{}');
 RAISE EXCEPTION 'Caixa divergente' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 INSERT INTO public.piloto_eventos(categoria,tela,detalhe) VALUES('sugestao','ordens','Teste');
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 IF EXISTS(SELECT FROM public.piloto_eventos) THEN RAISE EXCEPTION 'Separação de oficinas'; END IF;
 BEGIN
 PERFORM public.ritmeia_estornar_pagamento(os,recibo::text,'Incorreto');
 RAISE EXCEPTION 'Estorno de outra conta';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 RESET ROLE;
END $$;
ROLLBACK;
