-- Secure, double-confirmed member removal with financial-history protection.
-- Only the server-side service-role Edge Function may call these RPCs.

CREATE OR REPLACE FUNCTION private.audit_admin_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  old_data jsonb;
  new_data jsonb;
  entity_id text;
  removal_mode boolean := coalesce(current_setting('app.member_removal', true), '') = 'on';
BEGIN
  -- Preserve the record identifier even when the data snapshots are redacted.
  IF TG_OP IN ('UPDATE','INSERT') THEN entity_id := to_jsonb(NEW)->>'id'; END IF;
  IF TG_OP = 'DELETE' THEN entity_id := to_jsonb(OLD)->>'id'; END IF;
  IF entity_id IS NULL THEN
    IF TG_OP = 'DELETE' THEN entity_id := to_jsonb(OLD)->>'member_id';
    ELSE entity_id := to_jsonb(NEW)->>'member_id'; END IF;
  END IF;
  IF removal_mode AND TG_TABLE_NAME NOT IN ('members','profiles') THEN
    entity_id := NULL;
  END IF;

  IF NOT removal_mode THEN
    IF TG_OP IN ('UPDATE','DELETE') THEN old_data := to_jsonb(OLD); END IF;
    IF TG_OP IN ('INSERT','UPDATE') THEN new_data := to_jsonb(NEW); END IF;
  END IF;

  -- Never retain personal snapshots for hard-deleted member/auth profile rows.
  IF TG_OP = 'DELETE' AND TG_TABLE_NAME IN ('members','profiles') THEN
    old_data := NULL;
    new_data := NULL;
  END IF;

  INSERT INTO public.admin_change_audit
    (table_name, record_id, operation, old_record, new_record, changed_by)
  VALUES
    (TG_TABLE_NAME, entity_id, TG_OP, old_data, new_data, (SELECT auth.uid()));

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.member_removal_preflight(
  p_member_id uuid,
  p_actor_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  m record;
  v_blockers jsonb := '[]'::jsonb;
  n bigint;
  v_auth_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='super_admin') THEN
    RAISE EXCEPTION 'Super Admin permission required' USING ERRCODE='42501';
  END IF;

  SELECT id, member_no, full_name, email, status, auth_user_id
    INTO m FROM public.members WHERE id=p_member_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success',false,'error','Member record not found');
  END IF;
  v_auth_id := m.auth_user_id;

  IF v_auth_id IS NOT NULL THEN
    IF v_auth_id = p_actor_id THEN
      RAISE EXCEPTION 'Super Admin cannot remove their own account' USING ERRCODE='42501';
    END IF;
    IF EXISTS (SELECT 1 FROM public.profiles WHERE id=v_auth_id AND role='super_admin') THEN
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','SUPER_ADMIN','count',1,'message','Super Admin account cannot be removed here.'));
    END IF;
    SELECT count(*) INTO n FROM public.members WHERE auth_user_id=v_auth_id AND id<>p_member_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','SHARED_AUTH','count',n,'message','This Login account is linked to another member record.')); END IF;
  END IF;

  SELECT count(*) INTO n FROM public.profiles p
    WHERE lower(p.email)=lower(m.email)
      AND (v_auth_id IS NULL OR p.id<>v_auth_id);
  IF n>0 THEN
    v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','UNLINKED_LOGIN','count',n,'message','A separate login profile uses this member email but is not linked to this member. Resolve the account link before removal.'));
  END IF;

  SELECT count(*) INTO n FROM public.financial_transactions WHERE member_id=p_member_id;
  IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','FINANCIAL_TRANSACTIONS','count',n,'message','Financial transactions exist; keep the ledger and disable access instead.')); END IF;
  SELECT count(*) INTO n FROM public.payment_submissions WHERE member_id=p_member_id;
  IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','PAYMENT_SUBMISSIONS','count',n,'message','Payment submissions exist; preserve the payment history and disable access instead.')); END IF;

  IF v_auth_id IS NOT NULL THEN
    SELECT count(*) INTO n FROM private.contribution_matrix_operations WHERE created_by=v_auth_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','MATRIX_OPERATIONS','count',n,'message','This account created shared contribution-matrix operations; reassign them before removal.')); END IF;
    SELECT count(*) INTO n FROM public.committee_documents WHERE uploaded_by=v_auth_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','COMMITTEE_DOCUMENTS','count',n,'message','This account uploaded shared committee documents; reassign them before removal.')); END IF;
    SELECT count(*) INTO n FROM public.committee_proofs WHERE uploaded_by=v_auth_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','COMMITTEE_PROOFS','count',n,'message','This account uploaded shared committee proofs; reassign them before removal.')); END IF;
    SELECT count(*) INTO n FROM public.committee_rules WHERE updated_by=v_auth_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','COMMITTEE_RULES','count',n,'message','This account last edited committee rules; reassign the audit owner before removal.')); END IF;
    SELECT count(*) INTO n FROM public.financial_postings WHERE created_by=v_auth_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','FINANCIAL_POSTINGS','count',n,'message','This account created financial postings; preserve the audit trail and reassign first.')); END IF;
    SELECT count(*) INTO n FROM public.financial_transactions WHERE created_by=v_auth_id OR updated_by=v_auth_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','FINANCIAL_ACTOR','count',n,'message','This account created or edited financial transactions; preserve the ledger audit trail and reassign first.')); END IF;
    SELECT count(*) INTO n FROM public.member_contribution_rates WHERE created_by=v_auth_id AND member_id<>p_member_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','CONTRIBUTION_RATE_ACTOR','count',n,'message','This account set contribution rates for other members; reassign first.')); END IF;
    SELECT count(*) INTO n FROM public.member_private_documents WHERE owner_user_id=v_auth_id AND member_id<>p_member_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','OTHER_MEMBER_DOCUMENTS','count',n,'message','This account owns documents belonging to another member; reassign first.')); END IF;
    SELECT count(*) INTO n FROM public.member_private_documents WHERE reviewed_by=v_auth_id AND member_id<>p_member_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','DOCUMENT_REVIEW_AUDIT','count',n,'message','This account reviewed another member’s private documents; reassign first.')); END IF;
    SELECT count(*) INTO n FROM public.notices WHERE created_by=v_auth_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','NOTICES','count',n,'message','This account created committee notices; reassign first.')); END IF;
    SELECT count(*) INTO n FROM public.payment_methods WHERE updated_by=v_auth_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','PAYMENT_METHODS','count',n,'message','This account last edited payment settings; reassign first.')); END IF;
    SELECT count(*) INTO n FROM public.payment_submissions WHERE (submitted_by=v_auth_id OR reviewed_by=v_auth_id) AND member_id<>p_member_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','PAYMENT_REVIEW_AUDIT','count',n,'message','This account submitted or reviewed another member’s payment; preserve the audit trail and reassign first.')); END IF;
    SELECT count(*) INTO n FROM public.profile_change_requests WHERE (submitted_by=v_auth_id OR reviewed_by=v_auth_id) AND member_id<>p_member_id;
    IF n>0 THEN v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','PROFILE_REVIEW_AUDIT','count',n,'message','This account submitted or reviewed another member’s profile change; reassign first.')); END IF;
  END IF;

  RETURN jsonb_build_object(
    'success',true,
    'can_remove',jsonb_array_length(v_blockers)=0,
    'member_id',m.id,
    'member_no',m.member_no,
    'full_name',m.full_name,
    'status',m.status,
    'auth_user_id',v_auth_id,
    'blockers',v_blockers
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.member_removal_storage_objects(
  p_member_id uuid,
  p_actor_id uuid
)
RETURNS TABLE(bucket_id text, name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_auth_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='super_admin') THEN
    RAISE EXCEPTION 'Super Admin permission required' USING ERRCODE='42501';
  END IF;
  SELECT auth_user_id INTO v_auth_id FROM public.members WHERE id=p_member_id;
  IF v_auth_id IS NULL THEN RETURN; END IF;
  RETURN QUERY
    SELECT o.bucket_id::text, o.name::text
    FROM storage.objects o
    WHERE o.owner_id=v_auth_id::text;
END;
$function$;

CREATE OR REPLACE FUNCTION public.member_removal_deactivate(
  p_member_id uuid,
  p_actor_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  m record;
  check_result jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='super_admin') THEN
    RAISE EXCEPTION 'Super Admin permission required' USING ERRCODE='42501';
  END IF;
  SELECT id, auth_user_id INTO m FROM public.members WHERE id=p_member_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Member record not found'; END IF;
  check_result := public.member_removal_preflight(p_member_id,p_actor_id);
  IF coalesce((check_result->>'can_remove')::boolean,false)=false THEN
    RAISE EXCEPTION 'Member removal blocked by financial or shared records: %', check_result->'blockers';
  END IF;

  PERFORM set_config('app.member_removal','on',true);
  UPDATE public.members SET status='inactive' WHERE id=p_member_id;
  UPDATE public.admin_change_audit SET old_record=NULL,new_record=NULL
    WHERE table_name='members' AND record_id=p_member_id::text;
  IF m.auth_user_id IS NOT NULL THEN
    UPDATE public.admin_change_audit SET old_record=NULL,new_record=NULL
      WHERE table_name='profiles' AND record_id=m.auth_user_id::text;
  END IF;
  RETURN jsonb_build_object('success',true,'status','inactive');
END;
$function$;

CREATE OR REPLACE FUNCTION public.member_removal_cleanup_personal(
  p_member_id uuid,
  p_actor_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_status text;
  check_result jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='super_admin') THEN
    RAISE EXCEPTION 'Super Admin permission required' USING ERRCODE='42501';
  END IF;
  SELECT status INTO v_status FROM public.members WHERE id=p_member_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Member record not found'; END IF;
  IF v_status<>'inactive' THEN RAISE EXCEPTION 'Member must be inactive before personal cleanup'; END IF;
  check_result := public.member_removal_preflight(p_member_id,p_actor_id);
  IF coalesce((check_result->>'can_remove')::boolean,false)=false THEN
    RAISE EXCEPTION 'Member removal became blocked during cleanup: %', check_result->'blockers';
  END IF;

  PERFORM set_config('app.member_removal','on',true);
  UPDATE public.admin_change_audit SET old_record=NULL,new_record=NULL,record_id=NULL
    WHERE table_name='member_private_documents'
      AND record_id IN (SELECT id::text FROM public.member_private_documents WHERE member_id=p_member_id);
  UPDATE public.admin_change_audit SET old_record=NULL,new_record=NULL,record_id=NULL
    WHERE table_name='profile_change_requests'
      AND record_id IN (SELECT id::text FROM public.profile_change_requests WHERE member_id=p_member_id);
  UPDATE public.admin_change_audit SET old_record=NULL,new_record=NULL,record_id=NULL
    WHERE table_name='member_contribution_rates'
      AND record_id IN (SELECT id::text FROM public.member_contribution_rates WHERE member_id=p_member_id);

  DELETE FROM public.member_private_documents WHERE member_id=p_member_id;
  DELETE FROM public.profile_change_requests WHERE member_id=p_member_id;
  DELETE FROM public.member_contribution_rates WHERE member_id=p_member_id;
  RETURN jsonb_build_object('success',true,'personal_records_cleaned',true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.member_removal_finalize(
  p_member_id uuid,
  p_auth_user_id uuid,
  p_actor_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  m record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='super_admin') THEN
    RAISE EXCEPTION 'Super Admin permission required' USING ERRCODE='42501';
  END IF;
  SELECT id,status INTO m FROM public.members WHERE id=p_member_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success',true,'already_removed',true); END IF;
  IF m.status<>'inactive' THEN RAISE EXCEPTION 'Member must be inactive before final removal'; END IF;
  IF EXISTS (SELECT 1 FROM public.financial_transactions WHERE member_id=p_member_id)
     OR EXISTS (SELECT 1 FROM public.payment_submissions WHERE member_id=p_member_id) THEN
    RAISE EXCEPTION 'Financial records appeared during removal; member record was preserved';
  END IF;
  PERFORM set_config('app.member_removal','on',true);
  DELETE FROM public.members WHERE id=p_member_id;
  IF p_auth_user_id IS NOT NULL THEN DELETE FROM public.profiles WHERE id=p_auth_user_id; END IF;
  UPDATE public.admin_change_audit SET old_record=NULL,new_record=NULL,record_id=NULL
    WHERE (table_name='members' AND record_id=p_member_id::text)
       OR (table_name='profiles' AND record_id=p_auth_user_id::text);
  IF p_auth_user_id IS NOT NULL THEN
    UPDATE public.admin_change_audit SET changed_by=NULL WHERE changed_by=p_auth_user_id;
  END IF;
  RETURN jsonb_build_object('success',true,'removed',true);
END;
$function$;

REVOKE ALL ON FUNCTION public.member_removal_preflight(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.member_removal_storage_objects(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.member_removal_deactivate(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.member_removal_cleanup_personal(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.member_removal_finalize(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_removal_preflight(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.member_removal_storage_objects(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.member_removal_deactivate(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.member_removal_cleanup_personal(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.member_removal_finalize(uuid,uuid,uuid) TO service_role;
