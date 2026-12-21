-- Aplicar após gestor.sql. O administrador é atribuído fora do aplicativo.
CREATE TABLE ritmeia_privado.gestao_contas (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 instante timestamptz NOT NULL DEFAULT clock_timestamp(),
 operador uuid NOT NULL, alvo uuid, acao text NOT NULL CHECK(acao IN ('suspender','reativar','teste','normal','abrir','fechar','revisar','cancelar'))
);
CREATE INDEX gestao_alvo ON ritmeia_privado.gestao_contas(alvo,seq DESC);
ALTER TABLE ritmeia_privado.gestao_contas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ritmeia_privado.gestao_contas FROM PUBLIC,anon,authenticated;

CREATE FUNCTION ritmeia_privado.situacao(p_id uuid,p_acoes text[]) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT acao FROM ritmeia_privado.gestao_contas WHERE alvo=p_id AND acao=ANY(p_acoes) ORDER BY seq DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION ritmeia_privado.situacao(uuid,text[]) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION ritmeia_privado.pessoa() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT u.id FROM auth.users u WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
 AND NOT EXISTS(SELECT FROM ritmeia_privado.exclusoes WHERE titular=u.id)
 AND ritmeia_privado.situacao(u.id,ARRAY['suspender','reativar']) IS DISTINCT FROM 'suspender'
$$;
CREATE OR REPLACE FUNCTION public.ritmeia_conta() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT ritmeia_privado.conta() || jsonb_build_object('semAcesso',ritmeia_privado.pessoa() IS NULL)
$$;
CREATE FUNCTION ritmeia_privado.proteger_admin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT FROM ritmeia_privado.configuracao WHERE administrador=NEW.titular) THEN RAISE EXCEPTION 'Transfira a administração primeiro'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.proteger_admin() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER preservar_admin BEFORE INSERT ON ritmeia_privado.exclusoes FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.proteger_admin();

CREATE FUNCTION ritmeia_privado.painel(p_acao text,p_id uuid,p_versao bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE eu uuid:=ritmeia_privado.pessoa(); aberto boolean; suspensa boolean;
BEGIN
 IF eu IS NULL OR NOT EXISTS(SELECT FROM ritmeia_privado.configuracao WHERE administrador=eu) THEN
 RAISE EXCEPTION 'Acesso restrito' USING ERRCODE='42501'; END IF;
 SELECT cadastro INTO STRICT aberto FROM ritmeia_privado.configuracao WHERE administrador=eu FOR UPDATE;
 IF p_acao IS DISTINCT FROM 'listar' THEN
 IF p_versao IS DISTINCT FROM (SELECT coalesce(max(seq),0) FROM ritmeia_privado.gestao_contas) THEN RAISE EXCEPTION 'Atualize o painel'; END IF;
 IF p_acao IN ('abrir','fechar') AND p_id IS NULL THEN
 aberto:=(p_acao='abrir');
 UPDATE ritmeia_privado.configuracao SET cadastro=aberto WHERE administrador=eu;
 ELSIF p_acao IN ('suspender','reativar','teste','normal','revisar','cancelar') AND p_id<>eu
 AND EXISTS(SELECT FROM auth.users WHERE id=p_id AND deleted_at IS NULL)
 AND NOT EXISTS(SELECT FROM ritmeia_privado.exclusoes WHERE titular=p_id) THEN
 suspensa:=coalesce(ritmeia_privado.situacao(p_id,ARRAY['suspender','reativar'])='suspender',false);
 IF (p_acao='revisar' AND NOT suspensa) OR (p_acao='reativar' AND ritmeia_privado.situacao(p_id,ARRAY['revisar','cancelar'])='revisar') THEN RAISE EXCEPTION 'Confira a suspensão e a revisão'; END IF;
 ELSE RAISE EXCEPTION 'Operação indisponível' USING ERRCODE='42501'; END IF;
 INSERT INTO ritmeia_privado.gestao_contas(operador,alvo,acao) VALUES(eu,p_id,p_acao);
 END IF;
 RETURN jsonb_build_object('aberto',aberto,'versao',(SELECT coalesce(max(seq),0) FROM ritmeia_privado.gestao_contas),
 'falhas',(SELECT count(*) FROM public.piloto_eventos WHERE categoria IN ('erro','falha') AND criado_em>now()-interval '7 days'),
 'historico',(SELECT coalesce(jsonb_agg(h ORDER BY h.seq DESC),'[]') FROM (
 SELECT g.seq,g.instante,g.acao,u.email FROM ritmeia_privado.gestao_contas g LEFT JOIN auth.users u ON u.id=g.alvo ORDER BY seq DESC LIMIT 10) h),
 'usuarios',(SELECT coalesce(jsonb_agg(jsonb_build_object(
 'id',u.id,'nome',left(u.raw_user_meta_data->>'nome',90),'email',u.email,'admin',u.id=eu,
 'criada',u.created_at,'ultimo',u.last_sign_in_at,'confirmada',u.email_confirmed_at IS NOT NULL,
 'exclusao',EXISTS(SELECT FROM ritmeia_privado.exclusoes x WHERE x.titular=u.id),
 'suspensa',coalesce(ritmeia_privado.situacao(u.id,ARRAY['suspender','reativar'])='suspender',false),
 'teste',coalesce(ritmeia_privado.situacao(u.id,ARRAY['teste','normal'])='teste',false),
 'revisao',coalesce(ritmeia_privado.situacao(u.id,ARRAY['revisar','cancelar'])='revisar',false),
 'oficinas',(SELECT coalesce(jsonb_agg(coalesce(p.nome,o.nome) ORDER BY o.criada_em),'[]') FROM ritmeia_privado.oficinas o LEFT JOIN public.perfil_oficina p ON p.id=o.id WHERE o.titular=u.id)
 ) ORDER BY u.created_at DESC,u.id),'[]') FROM auth.users u WHERE u.deleted_at IS NULL AND u.email IS NOT NULL));
END $$;
CREATE FUNCTION public.ritmeia_painel(p_acao text,p_id uuid,p_versao bigint) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.painel(p_acao,p_id,p_versao) $$;
REVOKE ALL ON FUNCTION public.ritmeia_painel(text,uuid,bigint),ritmeia_privado.painel(text,uuid,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ritmeia_painel(text,uuid,bigint),ritmeia_privado.painel(text,uuid,bigint) TO authenticated;
