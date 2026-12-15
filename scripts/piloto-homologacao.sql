-- Executar apenas no projeto de homologação do piloto.
-- Não interfere no login e na recuperação das contas existentes.
CREATE FUNCTION ritmeia_privado.somente_convidados() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.invited_at IS NULL THEN RAISE EXCEPTION 'Piloto fechado para novas inscrições'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.somente_convidados() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ritmeia_piloto BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.somente_convidados();
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('ritmeia-copia-piloto','0 5 * * *','select ritmeia_privado.copiar()');
SELECT ritmeia_privado.copiar();
