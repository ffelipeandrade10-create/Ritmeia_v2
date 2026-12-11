CREATE TABLE public.fornecedores (
 id uuid PRIMARY KEY, user_id uuid NOT NULL DEFAULT auth.uid(), nome text NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 160),
 contato text NOT NULL DEFAULT '' CHECK(length(contato)<=200), UNIQUE(id,user_id), UNIQUE(user_id,nome)
);
CREATE TABLE public.pecas_estoque (
 id uuid PRIMARY KEY, user_id uuid NOT NULL DEFAULT auth.uid(), nome text NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 160),
 minimo integer NOT NULL CHECK(minimo>=0), saldo integer NOT NULL DEFAULT 0 CHECK(saldo>=0),
 custo_medio numeric(16,6) NOT NULL DEFAULT 0 CHECK(custo_medio>=0), UNIQUE(id,user_id), UNIQUE(user_id,nome)
);
CREATE TABLE public.movimentos_estoque (
 id uuid PRIMARY KEY, user_id uuid NOT NULL DEFAULT auth.uid(), peca_id uuid NOT NULL, fornecedor_id uuid,
 tipo text NOT NULL CHECK(tipo IN ('entrada','saida')), quantidade integer NOT NULL CHECK(quantidade>0),
 custo_unitario numeric(16,6) NOT NULL CHECK(custo_unitario>=0 AND custo_unitario<1000000000),
 criado_em timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(peca_id,user_id) REFERENCES public.pecas_estoque(id,user_id),
 FOREIGN KEY(fornecedor_id,user_id) REFERENCES public.fornecedores(id,user_id)
);
CREATE TABLE public.despesas_oficina (
 id uuid PRIMARY KEY, user_id uuid NOT NULL DEFAULT auth.uid(), descricao text NOT NULL CHECK(length(trim(descricao)) BETWEEN 1 AND 200),
 valor numeric(14,2) NOT NULL CHECK(valor>0 AND valor<1000000000000), dia date NOT NULL
);
CREATE INDEX movimentos_usuario_data ON public.movimentos_estoque(user_id,criado_em DESC,id);
CREATE INDEX movimentos_peca ON public.movimentos_estoque(peca_id,user_id);
CREATE INDEX movimentos_fornecedor ON public.movimentos_estoque(fornecedor_id,user_id);
CREATE INDEX despesas_usuario_data ON public.despesas_oficina(user_id,dia);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['fornecedores','pecas_estoque','movimentos_estoque','despesas_oficina'] LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated',t);
   EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
   EXECUTE format('CREATE POLICY registros_da_oficina ON public.%I TO authenticated USING (user_id=(select auth.uid())) WITH CHECK (user_id=(select auth.uid()))',t);
 END LOOP;
END $$;
GRANT INSERT(id,nome,contato) ON public.fornecedores TO authenticated;
GRANT INSERT(id,nome,minimo) ON public.pecas_estoque TO authenticated;
GRANT INSERT(id,descricao,valor,dia) ON public.despesas_oficina TO authenticated;

-- Each request has one immutable ledger entry and one corresponding stock update.
CREATE FUNCTION public.ritmeia_movimentar_estoque(p_id uuid,p_peca uuid,p_tipo text,p_quantidade integer,p_custo numeric,p_fornecedor uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE dono uuid:=auth.uid(); p public.pecas_estoque; m public.movimentos_estoque; custo numeric; novo integer;
BEGIN
 IF dono IS NULL OR p_id IS NULL OR p_quantidade IS NULL OR p_quantidade<=0 OR p_tipo IS NULL OR p_tipo NOT IN ('entrada','saida') THEN RAISE EXCEPTION 'Movimento inválido'; END IF;
 SELECT * INTO p FROM public.pecas_estoque WHERE id=p_peca AND user_id=dono FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Peça indisponível'; END IF;
 SELECT * INTO m FROM public.movimentos_estoque WHERE id=p_id AND user_id=dono;
 IF FOUND THEN
   IF m.peca_id=p_peca AND m.tipo=p_tipo AND m.quantidade=p_quantidade AND m.fornecedor_id IS NOT DISTINCT FROM p_fornecedor AND (p_tipo='saida' OR m.custo_unitario=p_custo) THEN RETURN; END IF;
   RAISE EXCEPTION 'Identificador já utilizado';
 END IF;
 IF p_tipo='entrada' THEN
   IF p_custo IS NULL OR p_custo<0 OR p_custo>=1000000000 OR p_custo<>round(p_custo,2) THEN RAISE EXCEPTION 'Custo inválido'; END IF;
   custo:=p_custo; novo:=p.saldo+p_quantidade;
 ELSE
   IF p_quantidade>p.saldo OR p_fornecedor IS NOT NULL THEN RAISE EXCEPTION 'Saldo insuficiente ou saída inválida'; END IF;
   custo:=p.custo_medio; novo:=p.saldo-p_quantidade;
 END IF;
 INSERT INTO public.movimentos_estoque(id,user_id,peca_id,fornecedor_id,tipo,quantidade,custo_unitario)
 VALUES(p_id,dono,p_peca,p_fornecedor,p_tipo,p_quantidade,custo);
 UPDATE public.pecas_estoque SET saldo=novo,custo_medio=CASE WHEN p_tipo='entrada' THEN (p.saldo*p.custo_medio+p_quantidade*custo)/novo ELSE p.custo_medio END WHERE id=p.id;
END $$;
REVOKE ALL ON FUNCTION public.ritmeia_movimentar_estoque(uuid,uuid,text,integer,numeric,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ritmeia_movimentar_estoque(uuid,uuid,text,integer,numeric,uuid) TO authenticated;
