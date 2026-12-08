CREATE OR REPLACE FUNCTION public.resolve_member_industry(_chapter uuid, _industry uuid DEFAULT null, _name text DEFAULT null)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result uuid; normalized text; seat public.industry_seats%rowtype;
BEGIN
  PERFORM public.assert_chapter_manager(_chapter);
  IF _name IS NOT NULL THEN
    PERFORM public.assert_admin();
    normalized := regexp_replace(btrim(_name), '\s+', ' ', 'g');
    IF normalized = '' THEN RAISE EXCEPTION 'New industry name is required'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(lower(normalized),0));
    SELECT id INTO result FROM public.industries
      WHERE lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))=lower(normalized)
      ORDER BY is_active DESC, created_at, id LIMIT 1;
    IF result IS NULL THEN
      result := public.save_industry(null, normalized, null);
    ELSE
      -- Merged names reuse the current master industry rather than creating duplicates.
      WHILE EXISTS(SELECT 1 FROM public.industries WHERE id=result AND merged_into IS NOT NULL) LOOP
        SELECT merged_into INTO result FROM public.industries WHERE id=result;
      END LOOP;
    END IF;
  ELSE
    result := _industry;
  END IF;
  SELECT * INTO seat FROM public.industry_seats WHERE chapter_id=_chapter AND industry_id=result FOR UPDATE;
  IF seat.id IS NULL THEN RAISE EXCEPTION 'That industry has no open seat in the chosen chapter'; END IF;
  IF seat.status <> 'open' THEN RAISE EXCEPTION 'That industry seat is % in the chosen chapter. Choose an open seat; no member was created.', seat.status; END IF;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.resolve_member_industry(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.resolve_member_industry(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_assign_open_member(_user uuid,_chapter uuid,_industry uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE seat public.industry_seats%rowtype;
BEGIN
  PERFORM public.assert_chapter_manager(_chapter);
  SELECT * INTO seat FROM public.industry_seats WHERE chapter_id=_chapter AND industry_id=_industry FOR UPDATE;
  IF seat.id IS NULL OR seat.status <> 'open' THEN RAISE EXCEPTION 'That industry seat is no longer open in the chosen chapter. No member was added.'; END IF;
  RETURN public.admin_assign_member(_user,_chapter,_industry);
END $$;
REVOKE ALL ON FUNCTION public.admin_assign_open_member(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_open_member(uuid,uuid,uuid) TO authenticated;