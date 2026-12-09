-- Read-only verification for matrix display-name RPC hardening.
DO $verify$
DECLARE
  v_public_definer boolean;
  v_private_definer boolean;
  v_public_config text[];
  v_private_config text[];
  v_private_def text;
BEGIN
  SELECT prosecdef, proconfig
  INTO v_public_definer, v_public_config
  FROM pg_proc
  WHERE oid = 'public.get_matrix_member_display_names()'::regprocedure;

  SELECT prosecdef, proconfig, pg_get_functiondef(oid)
  INTO v_private_definer, v_private_config, v_private_def
  FROM pg_proc
  WHERE oid = 'private.get_matrix_member_display_names()'::regprocedure;

  IF v_public_definer IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Public matrix wrapper must be SECURITY INVOKER';
  END IF;
  IF v_private_definer IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Private matrix helper must be SECURITY DEFINER';
  END IF;
  IF NOT ('search_path=""' = ANY(COALESCE(v_public_config, ARRAY[]::text[])))
     OR NOT ('search_path=""' = ANY(COALESCE(v_private_config, ARRAY[]::text[]))) THEN
    RAISE EXCEPTION 'Both matrix functions must pin an empty search_path';
  END IF;
  IF NOT has_function_privilege('authenticated','public.get_matrix_member_display_names()','EXECUTE')
     OR has_function_privilege('anon','public.get_matrix_member_display_names()','EXECUTE')
     OR NOT has_function_privilege('authenticated','private.get_matrix_member_display_names()','EXECUTE')
     OR has_function_privilege('anon','private.get_matrix_member_display_names()','EXECUTE') THEN
    RAISE EXCEPTION 'Matrix function grants are not restricted to authenticated users';
  END IF;
  IF position('auth.uid' in lower(v_private_def)) = 0
     OR position('private.is_super_admin' in lower(v_private_def)) = 0
     OR position('status' in lower(v_private_def)) = 0 THEN
    RAISE EXCEPTION 'Private matrix helper is missing its authorization checks';
  END IF;
END;
$verify$;

SELECT 'matrix display-name wrapper and grants verified' AS verification_result;
