BEGIN;
INSERT INTO public.ordens(id,user_id,cliente,tipo_maquina,problema)
VALUES ('7d000000-0000-4000-8000-000000000001','7d000000-0000-4000-8000-000000000002','Cliente fictício','Roçadeira','Teste');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','7d000000-0000-4000-8000-000000000002',true);
INSERT INTO public.entrada_comprovantes VALUES ('7d000000-0000-4000-8000-000000000001','Cinto',ARRAY[]::text[]);
DO $$ BEGIN
IF (SELECT count(*) FROM public.entrada_comprovantes WHERE acessorios='Cinto') <> 1 THEN RAISE EXCEPTION 'Recibo ausente'; END IF;
IF has_table_privilege('anon','public.entrada_comprovantes','SELECT') THEN RAISE EXCEPTION 'Leitura anônima'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','7d000000-0000-4000-8000-000000000003',true);
DO $$ BEGIN
IF EXISTS(SELECT 1 FROM public.entrada_comprovantes) THEN RAISE EXCEPTION 'Leitura cruzada'; END IF;
END $$;
ROLLBACK;
