-- Immutable intake snapshot. Images are fetched only when opening the order.
CREATE TABLE public.entrada_comprovantes (
  ordem_id uuid PRIMARY KEY REFERENCES public.ordens(id) ON DELETE CASCADE,
  acessorios text NOT NULL CHECK (length(acessorios) <= 1500),
  fotos text[] NOT NULL DEFAULT '{}' CHECK (
    cardinality(fotos) <= 3 AND coalesce(array_ndims(fotos), 1) = 1
    AND array_position(fotos, NULL) IS NULL
    AND octet_length(array_to_string(fotos, '')) <= 1000000
    AND array_to_string(fotos, '|') ~ '^($|data:image/jpeg;base64,[A-Za-z0-9+/=]+(\|data:image/jpeg;base64,[A-Za-z0-9+/=]+){0,2})$'
  )
);
ALTER TABLE public.entrada_comprovantes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.entrada_comprovantes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.entrada_comprovantes TO authenticated;
CREATE POLICY entrada_propria_leitura ON public.entrada_comprovantes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.ordens o WHERE o.id = ordem_id AND o.user_id = (SELECT auth.uid())));
CREATE POLICY entrada_propria_criacao ON public.entrada_comprovantes FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.ordens o WHERE o.id = ordem_id AND o.user_id = (SELECT auth.uid())));
