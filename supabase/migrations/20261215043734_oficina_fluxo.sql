-- Changes are additive. Keep historical intake records and archived customer data.
CREATE SCHEMA IF NOT EXISTS ritmeia_privado;
REVOKE ALL ON SCHEMA ritmeia_privado FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA ritmeia_privado TO authenticated;
ALTER TABLE public.clientes ADD COLUMN unido_a uuid,
 ADD CONSTRAINT cliente_destino_fk FOREIGN KEY(unido_a,user_id) REFERENCES public.clientes(id,user_id);
CREATE INDEX clientes_destino_idx ON public.clientes(unido_a,user_id);
CREATE OR REPLACE FUNCTION public.ritmeia_unir(p_origem uuid,p_destino uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a public.clientes; b public.clientes; dono uuid:=auth.uid();
BEGIN
 IF dono IS NULL OR p_origem=p_destino THEN RAISE EXCEPTION 'Selecione dois cadastros'; END IF;
 PERFORM 1 FROM public.clientes WHERE id IN (p_origem,p_destino) AND user_id=dono ORDER BY id FOR UPDATE;
 SELECT * INTO STRICT a FROM public.clientes WHERE id=p_origem AND user_id=dono AND unido_a IS NULL;
 SELECT * INTO STRICT b FROM public.clientes WHERE id=p_destino AND user_id=dono AND unido_a IS NULL;
 IF a.documento IS NOT NULL OR EXISTS(SELECT 1 FROM public.documentos_fiscais WHERE cliente_id=p_origem)
 THEN RAISE EXCEPTION 'Mantenha como principal o cadastro com documento fiscal. Não una dois cadastros fiscais.'; END IF;
 IF nullif(regexp_replace(a.telefone,'[^0-9]','','g'),'') IS NULL OR
 regexp_replace(a.telefone,'[^0-9]','','g') IS DISTINCT FROM regexp_replace(b.telefone,'[^0-9]','','g')
 THEN RAISE EXCEPTION 'Confira os telefones antes de unir'; END IF;
 UPDATE public.equipamentos SET cliente_id=b.id WHERE cliente_id=a.id AND user_id=dono;
 UPDATE public.ordens SET cliente_id=b.id,
  cliente=CASE WHEN status='Entregue' THEN cliente ELSE b.nome END,
  telefone=CASE WHEN status='Entregue' THEN telefone ELSE b.telefone END,
  historico=historico||jsonb_build_array(jsonb_build_object('data',now(),'texto','Cadastros unificados','origem',a.id))
  WHERE cliente_id=a.id AND user_id=dono;
 UPDATE public.clientes SET unido_a=b.id WHERE user_id=dono AND (id=a.id OR unido_a=a.id);
END $$;

CREATE FUNCTION public.ritmeia_atualizar_contato(p_cliente uuid) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 UPDATE public.ordens o SET cliente=c.nome,telefone=c.telefone,
 historico=o.historico||jsonb_build_array(jsonb_build_object('data',now(),'texto','Contato atualizado pelo cadastro'))
 FROM public.clientes c WHERE c.id=p_cliente AND c.user_id=auth.uid() AND c.unido_a IS NULL
 AND o.user_id=c.user_id AND o.cliente_id=c.id AND o.status<>'Entregue'
 AND (o.cliente,o.telefone) IS DISTINCT FROM (c.nome,c.telefone);
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;

CREATE TABLE public.entrada_complementos(
 id uuid PRIMARY KEY, ordem_id uuid NOT NULL REFERENCES public.ordens(id) ON DELETE CASCADE,
 criado_em timestamptz NOT NULL DEFAULT now(), acessorios text NOT NULL CHECK(length(acessorios)<=1500),
 fotos text[] NOT NULL DEFAULT '{}' CHECK(cardinality(fotos)<=3 AND coalesce(array_ndims(fotos),1)=1
 AND array_position(fotos,NULL) IS NULL AND octet_length(array_to_string(fotos,''))<=1000000
 AND array_to_string(fotos,'|') ~ '^($|data:image/jpeg;base64,[A-Za-z0-9+/=]+(\|data:image/jpeg;base64,[A-Za-z0-9+/=]+){0,2})$'),
 CHECK(length(trim(acessorios))>0 OR cardinality(fotos)>0));
CREATE INDEX entrada_complementos_ordem ON public.entrada_complementos(ordem_id,criado_em);
ALTER TABLE public.entrada_complementos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.entrada_complementos FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT(id,ordem_id,acessorios,fotos) ON public.entrada_complementos TO authenticated;
CREATE POLICY complementos_proprios ON public.entrada_complementos TO authenticated
 USING(EXISTS(SELECT 1 FROM public.ordens o WHERE o.id=ordem_id AND o.user_id=(SELECT auth.uid())))
 WITH CHECK(EXISTS(SELECT 1 FROM public.ordens o WHERE o.id=ordem_id AND o.user_id=(SELECT auth.uid()) AND o.status<>'Entregue'));

-- A technical queue supplements the original projection. Hide numbers and contact/money lines.
CREATE FUNCTION ritmeia_privado.fila_tecnica(p_dono uuid,p_inicio integer)
RETURNS TABLE(id uuid,numero text,tipo_maquina text,prazo timestamptz,status text,revisao bigint,problema text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT q.*,CASE WHEN m.funcao='tecnico' THEN
 CASE WHEN o.problema ~* '(R\$|[0-9]|@|preço|pagamento|reais|pix|valor|orçamento|telefone|cliente)' THEN 'Relato restrito. Consulte o responsável.'
 ELSE left(o.problema,500) END END
 FROM public.ritmeia_fila(p_dono,p_inicio) q JOIN public.ordens o ON o.id=q.id
 JOIN public.equipe_membros m ON m.dono=o.user_id AND m.membro=auth.uid()
 WHERE o.user_id=p_dono ORDER BY o.prazo NULLS LAST,o.criada_em,o.id
$$;
CREATE FUNCTION public.ritmeia_fila_tecnica(p_dono uuid,p_inicio integer)
RETURNS TABLE(id uuid,numero text,tipo_maquina text,prazo timestamptz,status text,revisao bigint,problema text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT * FROM ritmeia_privado.fila_tecnica(p_dono,p_inicio)
$$;

ALTER TABLE public.movimentos_estoque ADD COLUMN ordem_id uuid, ADD COLUMN estorno_de uuid UNIQUE REFERENCES public.movimentos_estoque(id),
 ADD COLUMN estornado boolean NOT NULL DEFAULT false;
CREATE INDEX movimentos_ordem_idx ON public.movimentos_estoque(ordem_id,user_id);
CREATE FUNCTION ritmeia_privado.reverter(p_movimento uuid,p_ordem uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.movimentos_estoque; p public.pecas_estoque; dono uuid:=auth.uid(); novo integer; custo numeric;
BEGIN
 IF dono IS NULL THEN RAISE EXCEPTION 'Entre novamente'; END IF;
 SELECT * INTO STRICT m FROM public.movimentos_estoque WHERE id=p_movimento AND user_id=dono FOR UPDATE;
 IF m.estorno_de IS NOT NULL OR m.ordem_id IS DISTINCT FROM p_ordem THEN RAISE EXCEPTION 'Remova a peça na própria ordem'; END IF;
 IF m.estornado THEN RETURN; END IF;
 SELECT * INTO STRICT p FROM public.pecas_estoque WHERE id=m.peca_id AND user_id=dono FOR UPDATE;
 IF m.tipo='entrada' THEN
  IF EXISTS(SELECT 1 FROM public.movimentos_estoque x WHERE x.peca_id=p.id AND x.user_id=dono AND x.tipo='saida' AND NOT x.estornado AND x.estorno_de IS NULL AND x.criado_em>=m.criado_em)
  THEN RAISE EXCEPTION 'Estorne as saídas posteriores antes de desfazer a entrada'; END IF;
  novo:=p.saldo-m.quantidade;
  IF novo<0 THEN RAISE EXCEPTION 'Saldo insuficiente para estornar'; END IF;
  custo:=CASE WHEN novo=0 THEN 0 ELSE greatest(0,(p.saldo*p.custo_medio-m.quantidade*m.custo_unitario)/novo) END;
 ELSE
  novo:=p.saldo+m.quantidade;
  custo:=(p.saldo*p.custo_medio+m.quantidade*m.custo_unitario)/novo;
 END IF;
 INSERT INTO public.movimentos_estoque(id,user_id,peca_id,tipo,quantidade,custo_unitario,estorno_de,ordem_id)
 VALUES(gen_random_uuid(),dono,p.id,CASE WHEN m.tipo='entrada' THEN 'saida' ELSE 'entrada' END,m.quantidade,m.custo_unitario,m.id,p_ordem);
 UPDATE public.pecas_estoque SET saldo=novo,custo_medio=custo WHERE id=p.id AND user_id=dono;
 UPDATE public.movimentos_estoque SET estornado=true WHERE id=m.id AND user_id=dono;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.reverter(uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION ritmeia_privado.estornar(p_movimento uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT ritmeia_privado.reverter(p_movimento,NULL) $$;
CREATE FUNCTION public.ritmeia_estornar(p_movimento uuid) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ritmeia_privado.estornar(p_movimento) $$;

CREATE FUNCTION ritmeia_privado.usar_peca(p_id uuid,p_ordem uuid,p_revisao bigint,p_peca uuid,p_valor numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.ordens; nome text; dono uuid:=auth.uid();
BEGIN
 IF dono IS NULL OR p_valor IS NULL OR p_valor<0 OR p_valor>=1000000000 OR round(p_valor,2)<>p_valor THEN RAISE EXCEPTION 'Preço inválido'; END IF;
 SELECT * INTO STRICT o FROM public.ordens WHERE id=p_ordem AND user_id=dono FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.movimentos_estoque WHERE id=p_id AND user_id=dono AND ordem_id=p_ordem AND peca_id=p_peca AND NOT estornado) THEN RETURN; END IF;
 IF o.revisao IS DISTINCT FROM p_revisao OR o.status='Entregue' THEN RAISE EXCEPTION 'Confira a etapa e atualize a ordem'; END IF;
 IF EXISTS(SELECT 1 FROM public.movimentos_estoque WHERE id=p_id) THEN RAISE EXCEPTION 'Movimento já utilizado'; END IF;
 PERFORM public.ritmeia_movimentar_estoque(p_id,p_peca,'saida',1,0);
 UPDATE public.movimentos_estoque SET ordem_id=p_ordem WHERE id=p_id AND user_id=dono;
 SELECT p.nome INTO STRICT nome FROM public.pecas_estoque p WHERE p.id=p_peca AND p.user_id=dono;
 UPDATE public.ordens SET itens=itens||jsonb_build_array(jsonb_build_object('id',p_id,'descricao',nome,'valor',p_valor,'tipo','Peça','pecaId',p_peca)),
 historico=historico||jsonb_build_array(jsonb_build_object('data',now(),'texto','Peça retirada do estoque: '||nome))
 WHERE id=p_ordem AND user_id=dono;
END $$;
CREATE FUNCTION public.ritmeia_usar_peca(p_id uuid,p_ordem uuid,p_revisao bigint,p_peca uuid,p_valor numeric)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT ritmeia_privado.usar_peca(p_id,p_ordem,p_revisao,p_peca,p_valor)
$$;
CREATE FUNCTION ritmeia_privado.devolver_pecas() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE mov uuid;
BEGIN
 FOR mov IN SELECT m.id FROM public.movimentos_estoque m WHERE m.ordem_id=OLD.id AND m.user_id=OLD.user_id
 AND m.estorno_de IS NULL AND NOT m.estornado AND (TG_OP='DELETE' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.itens) i WHERE i->>'id'=m.id::text))
 LOOP PERFORM ritmeia_privado.reverter(mov,OLD.id); END LOOP;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION ritmeia_privado.devolver_pecas() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ritmeia_devolver_pecas AFTER DELETE OR UPDATE OF itens ON public.ordens FOR EACH ROW EXECUTE FUNCTION ritmeia_privado.devolver_pecas();
DO $$
DECLARE f text;
BEGIN
 FOREACH f IN ARRAY ARRAY['public.ritmeia_unir(uuid,uuid)','public.ritmeia_atualizar_contato(uuid)','public.ritmeia_fila_tecnica(uuid,integer)','ritmeia_privado.fila_tecnica(uuid,integer)','public.ritmeia_estornar(uuid)','ritmeia_privado.estornar(uuid)','public.ritmeia_usar_peca(uuid,uuid,bigint,uuid,numeric)','ritmeia_privado.usar_peca(uuid,uuid,bigint,uuid,numeric)'] LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon',f);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f);
 END LOOP;
END $$;
