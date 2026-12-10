-- Read-only verification of multi-page committee Rules document support.
DO $verify$
DECLARE
  v_columns integer;
  v_unique_current boolean;
  v_batch_definer boolean;
  v_wrapper_definer boolean;
BEGIN
  SELECT count(*) INTO v_columns
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'committee_documents'
    AND column_name IN ('document_group_id','page_order');

  IF v_columns <> 2 THEN
    RAISE EXCEPTION 'Rules document batch columns are missing';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public'
      AND tablename='committee_documents'
      AND indexname='committee_documents_one_current_per_type'
  ) INTO v_unique_current;

  IF v_unique_current THEN
    RAISE EXCEPTION 'Single-current-document index must be removed for multi-page documents';
  END IF;

  SELECT prosecdef INTO v_batch_definer
  FROM pg_proc
  WHERE oid='private.set_current_committee_document_batch(uuid[])'::regprocedure;

  SELECT prosecdef INTO v_wrapper_definer
  FROM pg_proc
  WHERE oid='public.set_current_committee_document_batch(uuid[])'::regprocedure;

  IF v_batch_definer IS DISTINCT FROM true OR v_wrapper_definer IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Batch publisher must use private SECURITY DEFINER helper and public SECURITY INVOKER wrapper';
  END IF;

  IF has_function_privilege('anon','public.set_current_committee_document_batch(uuid[])','EXECUTE')
     OR has_function_privilege('anon','private.set_current_committee_document_batch(uuid[])','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.set_current_committee_document_batch(uuid[])','EXECUTE') THEN
    RAISE EXCEPTION 'Batch publisher grants are not restricted correctly';
  END IF;
END;
$verify$;

SELECT 'multi-page Rules document schema and RPC verified' AS verification_result;
