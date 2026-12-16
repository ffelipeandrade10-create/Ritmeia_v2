BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','eeeeeeee-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
INSERT INTO public.perfil_oficina(nome,localidade) VALUES('Oficina fictícia','Teste');
UPDATE public.perfil_oficina SET nome='Teste 2',revisao=2 WHERE revisao=1;
DO $$BEGIN IF NOT EXISTS(SELECT FROM public.perfil_oficina WHERE revisao=2) THEN RAISE EXCEPTION 'Perfil não atualizado';END IF;END$$;
SELECT set_config('request.jwt.claim.sub','eeeeeeee-bbbb-4aaa-8aaa-aaaaaaaaaaaa',true);
DO $$BEGIN IF EXISTS(SELECT FROM public.perfil_oficina) THEN RAISE EXCEPTION 'Perfil indevido'; END IF;END$$;
RESET ROLE;
INSERT INTO ritmeia_privado.copias(dia,dados,resumo)
 SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date-n,'{}'::jsonb,'qa' FROM generate_series(1,12) n;
SELECT ritmeia_privado.copiar();
SELECT ritmeia_privado.copiar();
DO $$BEGIN
 IF (SELECT count(*) FROM ritmeia_privado.copias)<>9 OR NOT EXISTS(
 SELECT FROM ritmeia_privado.copias WHERE dia=(now() AT TIME ZONE 'America/Sao_Paulo')::date
 AND resumo=encode(sha256(convert_to(dados::text,'UTF8')),'hex')
 AND jsonb_array_length(dados->'tables'->'perfil_oficina')=1)
 THEN RAISE EXCEPTION 'Rotação ou integridade incorreta';END IF;
END$$;
ROLLBACK;
