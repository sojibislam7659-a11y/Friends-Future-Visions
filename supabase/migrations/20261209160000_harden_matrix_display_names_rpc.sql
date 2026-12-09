-- Keep the matrix display-name API as an invoker wrapper.
-- The privileged read remains isolated in the private schema and enforces
-- active-member or AAL2 Super Admin authorization before returning names.

CREATE OR REPLACE FUNCTION private.get_matrix_member_display_names()
RETURNS TABLE(member_id uuid, member_no text, display_name text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT (SELECT private.is_super_admin()) AND NOT EXISTS (
    SELECT 1
    FROM public.members m
    WHERE m.auth_user_id = (SELECT auth.uid())
      AND m.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Active member access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    m.id,
    m.member_no,
    COALESCE(
      NULLIF(BTRIM(m.matrix_display_name), ''),
      NULLIF(SPLIT_PART(BTRIM(m.full_name), ' ', 1), ''),
      'Member'
    )
  FROM public.members m
  WHERE m.status = 'active'
  ORDER BY m.member_no;
END;
$function$;

REVOKE ALL ON FUNCTION private.get_matrix_member_display_names() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.get_matrix_member_display_names() FROM anon;
GRANT EXECUTE ON FUNCTION private.get_matrix_member_display_names() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_matrix_member_display_names()
RETURNS TABLE(member_id uuid, member_no text, display_name text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT * FROM private.get_matrix_member_display_names();
$function$;

REVOKE ALL ON FUNCTION public.get_matrix_member_display_names() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_matrix_member_display_names() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_matrix_member_display_names() TO authenticated;
