-- Somente no banco novo, na mesma transação das migrações e do fechamento.
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_tables WHERE schemaname='public') OR EXISTS(SELECT FROM auth.users)
 THEN RAISE EXCEPTION 'Use um projeto vazio para a oficina'; END IF;
END $$;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
