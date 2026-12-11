BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000001',true);
INSERT INTO public.pecas_estoque(id,nome,minimo) VALUES('72000000-0000-4000-8000-000000000002','Peça fictícia',1);
DO $$
DECLARE p uuid:='72000000-0000-4000-8000-000000000002'; m uuid:=gen_random_uuid();
BEGIN
 PERFORM public.ritmeia_movimentar_estoque(m,p,'entrada',3,10);
 PERFORM public.ritmeia_movimentar_estoque(m,p,'entrada',3,10);
 PERFORM public.ritmeia_movimentar_estoque(gen_random_uuid(),p,'entrada',3,20);
 PERFORM public.ritmeia_movimentar_estoque(gen_random_uuid(),p,'saida',5,0);
 IF NOT EXISTS(SELECT 1 FROM public.pecas_estoque WHERE id=p AND saldo=1 AND custo_medio=15) THEN RAISE EXCEPTION 'Saldo/custo incorreto'; END IF;
 BEGIN
  PERFORM public.ritmeia_movimentar_estoque(gen_random_uuid(),p,'saida',2,0);
  RAISE EXCEPTION 'Saída excessiva aceita' USING ERRCODE='23514';
 EXCEPTION WHEN raise_exception THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000003',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.pecas_estoque) OR EXISTS(SELECT 1 FROM public.movimentos_estoque) THEN RAISE EXCEPTION 'Oficinas misturadas'; END IF; END $$;
ROLLBACK;
