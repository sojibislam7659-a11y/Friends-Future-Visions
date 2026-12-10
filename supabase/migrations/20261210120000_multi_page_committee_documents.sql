-- Support one active multi-file Rules document set with ordered page images/PDFs.
-- Existing published deed is preserved as page 1 in its own group.

ALTER TABLE public.committee_documents
  ADD COLUMN IF NOT EXISTS document_group_id uuid,
  ADD COLUMN IF NOT EXISTS page_order integer;

UPDATE public.committee_documents
SET document_group_id = COALESCE(document_group_id, id),
    page_order = COALESCE(page_order, 1);

ALTER TABLE public.committee_documents
  ALTER COLUMN document_group_id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN document_group_id SET NOT NULL,
  ALTER COLUMN page_order SET DEFAULT 1,
  ALTER COLUMN page_order SET NOT NULL;

ALTER TABLE public.committee_documents
  ADD CONSTRAINT committee_documents_page_order_positive
  CHECK (page_order BETWEEN 1 AND 30);

DROP INDEX IF EXISTS public.committee_documents_one_current_per_type;

CREATE INDEX IF NOT EXISTS committee_documents_current_page_order_idx
  ON public.committee_documents (doc_type, page_order, created_at, id)
  WHERE is_current = true;

CREATE OR REPLACE FUNCTION private.set_current_committee_document_batch(p_document_ids uuid[])
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_group_id uuid := gen_random_uuid();
  v_count integer;
BEGIN
  IF NOT (SELECT private.is_super_admin()) THEN
    RAISE EXCEPTION 'Super Admin permission required' USING ERRCODE = '42501';
  END IF;

  IF p_document_ids IS NULL
     OR cardinality(p_document_ids) < 1
     OR cardinality(p_document_ids) > 30 THEN
    RAISE EXCEPTION 'Select between 1 and 30 document pages';
  END IF;

  IF (SELECT count(DISTINCT id) FROM unnest(p_document_ids) AS input(id))
     <> cardinality(p_document_ids) THEN
    RAISE EXCEPTION 'Duplicate document IDs are not allowed';
  END IF;

  -- Serialize publication so two concurrent replacements cannot interleave.
  PERFORM pg_advisory_xact_lock(hashtextextended('committee_documents:deed', 0));

  SELECT count(*) INTO v_count
  FROM public.committee_documents d
  WHERE d.id = ANY (p_document_ids)
    AND d.doc_type = 'deed'
    AND d.uploaded_by = (SELECT auth.uid())
    AND d.is_current = false;

  IF v_count <> cardinality(p_document_ids) THEN
    RAISE EXCEPTION 'One or more selected pages are missing or not owned by this Super Admin';
  END IF;

  UPDATE public.committee_documents
  SET is_current = false
  WHERE doc_type = 'deed' AND is_current = true;

  UPDATE public.committee_documents d
  SET is_current = true,
      document_group_id = v_group_id,
      page_order = selected.page_order::integer
  FROM unnest(p_document_ids) WITH ORDINALITY AS selected(id, page_order)
  WHERE d.id = selected.id;

  RETURN v_group_id;
END;
$function$;

REVOKE ALL ON FUNCTION private.set_current_committee_document_batch(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.set_current_committee_document_batch(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION private.set_current_committee_document_batch(uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_current_committee_document_batch(p_document_ids uuid[])
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.set_current_committee_document_batch(p_document_ids);
$function$;

REVOKE ALL ON FUNCTION public.set_current_committee_document_batch(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_current_committee_document_batch(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_current_committee_document_batch(uuid[]) TO authenticated;

-- Preserve compatibility for any older client still publishing one page.
CREATE OR REPLACE FUNCTION private.set_current_committee_document(p_document_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM private.set_current_committee_document_batch(ARRAY[p_document_id]);
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_current_committee_document(p_document_id uuid)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.set_current_committee_document(p_document_id);
$function$;
