-- Keep the first-login password prompt available until the member actually
-- skips it or completes the password change. The old implementation marked
-- the prompt as seen before rendering, so closing the tab could permanently
-- suppress a prompt the member never saw.
--
-- Keep the RPC name for compatibility with already deployed clients. It now
-- checks eligibility only; dismiss_first_login_password_prompt() remains the
-- only operation that records the prompt as seen.
CREATE OR REPLACE FUNCTION private.claim_first_login_password_prompt()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.members m ON m.auth_user_id = p.id
    WHERE p.id = v_user_id
      AND p.role = 'member'
      AND p.must_change_password = true
      AND p.password_change_prompt_seen_at IS NULL
      AND m.status = 'active'
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.claim_first_login_password_prompt() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.claim_first_login_password_prompt() TO authenticated;

-- Public RPC remains a narrow invoker wrapper; the private implementation
-- validates auth.uid() and does not mutate the profile.
CREATE OR REPLACE FUNCTION public.claim_first_login_password_prompt()
RETURNS boolean
LANGUAGE sql
SET search_path TO ''
AS $function$
  SELECT private.claim_first_login_password_prompt();
$function$;

REVOKE ALL ON FUNCTION public.claim_first_login_password_prompt() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_first_login_password_prompt() TO authenticated;

-- This function is invoked only by the existing table trigger. It is not an
-- RPC endpoint and does not need direct execution rights for API roles.
REVOKE ALL ON FUNCTION private.assign_payment_receipt_no() FROM PUBLIC, anon, authenticated;
