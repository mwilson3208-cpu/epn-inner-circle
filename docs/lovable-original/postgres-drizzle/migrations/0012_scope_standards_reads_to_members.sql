DROP POLICY IF EXISTS "read standards" ON public.standards_documents;
CREATE POLICY "read standards" ON public.standards_documents FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'member') OR public.has_role(auth.uid(), 'chapter_leader') OR public.is_admin(auth.uid()));