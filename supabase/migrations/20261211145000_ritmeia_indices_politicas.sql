ALTER POLICY "Dono gerencia suas ordens" ON public.ordens
  USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER POLICY "Dono consulta suas cobrancas" ON public.cobrancas
  USING (user_id = (SELECT auth.uid()));

ALTER POLICY "Dono cria cobrancas para suas ordens" ON public.cobrancas
  WITH CHECK (user_id = (SELECT auth.uid()) AND status = 'aguardando'
    AND informada_em IS NULL AND confirmada_em IS NULL AND EXISTS (
    SELECT 1 FROM public.ordens o WHERE o.id = ordem_id AND o.user_id = (SELECT auth.uid())
  ));

ALTER POLICY "Dono gerencia seus clientes" ON public.clientes
  USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER POLICY "Dono gerencia seus equipamentos" ON public.equipamentos
  USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER POLICY "Dono le seus documentos fiscais" ON public.documentos_fiscais
  USING ((SELECT auth.uid()) = user_id);

CREATE INDEX cobrancas_ordem_id_fk_idx ON public.cobrancas (ordem_id);

CREATE INDEX documentos_fiscais_cliente_id_fk_idx ON public.documentos_fiscais (cliente_id, user_id);

CREATE INDEX documentos_fiscais_ordem_id_fk_idx ON public.documentos_fiscais (ordem_id, user_id);

CREATE INDEX equipamentos_cliente_id_fk_idx ON public.equipamentos (cliente_id, user_id);

CREATE INDEX ordens_cliente_id_fk_idx ON public.ordens (cliente_id, user_id);

CREATE INDEX ordens_equipamento_id_fk_idx ON public.ordens (equipamento_id, user_id);
