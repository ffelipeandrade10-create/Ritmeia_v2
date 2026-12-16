-- Banco da oficina. Não aplicar sobre a homologação.
CREATE FUNCTION ritmeia_privado.acesso_por_convite() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.invited_at IS NULL THEN RAISE EXCEPTION 'Cadastro por convite da oficina'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.acesso_por_convite() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ritmeia_oficina BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.acesso_por_convite();
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND rowsecurity)<>16
 OR EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND (NOT relrowsecurity OR has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')))
 THEN RAISE EXCEPTION 'Verifique o isolamento das tabelas da oficina'; END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('ritmeia-copia-oficina','0 5 * * *','select ritmeia_privado.copiar()');
SELECT ritmeia_privado.copiar();
