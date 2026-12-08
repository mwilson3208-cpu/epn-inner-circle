DROP POLICY IF EXISTS "read industries" ON public.industries;
CREATE POLICY "read industries" ON public.industries FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL AND (is_active OR public.is_admin(auth.uid())));
REVOKE SELECT ON public.industries FROM anon;

DROP POLICY IF EXISTS "read standards" ON public.standards_documents;
CREATE POLICY "read standards" ON public.standards_documents FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL);
REVOKE SELECT ON public.standards_documents FROM anon;