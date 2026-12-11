import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://friends-future-visions.sojibislam7659.workers.dev",
  "https://development-friends-future-visions-dev.sojibislam7659.workers.dev"
]);
const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin)
    ? origin
    : "https://friends-future-visions.sojibislam7659.workers.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Vary": "Origin"
});

function tokenAal(token: string): string {
  try {
    const payload = token.split(".")[1];
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return JSON.parse(decoded).aal || "aal1";
  } catch { return "aal1"; }
}

Deno.serve(async (req: Request) => {
  const headers = corsHeaders(req.headers.get("origin"));
  const json = (body: object, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Server configuration unavailable" }, 500);
  const bearer = req.headers.get("Authorization") || "";
  const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
  if (!token) return json({ error: "Authentication required" }, 401);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401);
  if (tokenAal(token) !== "aal2") return json({ error: "Super Admin MFA verification required" }, 403);
  const actorId = authData.user.id;
  const { data: actor, error: actorError } = await admin
    .from("profiles").select("role").eq("id", actorId).maybeSingle();
  if (actorError || actor?.role !== "super_admin")
    return json({ error: "Super Admin permission required" }, 403);

  let input: { action?: string; member_id?: string; confirmation?: string };
  try { input = await req.json(); }
  catch { return json({ error: "Invalid JSON body" }, 400); }
  const memberId = String(input.member_id || "").trim();
  const action = String(input.action || "");
  if (!memberId || !["preview", "remove", "disable"].includes(action))
    return json({ error: "Valid member_id and action are required" }, 400);

  const { data: member, error: memberError } = await admin.from("members")
    .select("id,member_no,full_name,status,auth_user_id,email,profile_photo_path,nominee_photo_path,member_identity_document_path,nominee_nid_path")
    .eq("id", memberId).maybeSingle();
  if (memberError) return json({ error: "Could not load member record" }, 500);
  if (!member) return json({ error: "Member record not found; it may already be removed." }, 404);
  if (!member.member_no || !member.full_name) return json({ error: "Member record is missing its identity fields; manual review is required." }, 409);
  if (member.auth_user_id === actorId) return json({ error: "You cannot remove your own Super Admin account." }, 403);

  const { data: preflight, error: preflightError } = await admin.rpc("member_removal_preflight", {
    p_member_id: memberId, p_actor_id: actorId
  });
  if (preflightError) return json({ error: "Removal safety check failed: " + preflightError.message }, 500);
  if (!preflight?.success) return json({ error: preflight?.error || "Member safety check failed." }, 404);

  if (action === "preview" && !preflight.can_remove) {
    return json({
      success: true, can_remove: false, member_no: member.member_no,
      full_name: member.full_name, blockers: preflight.blockers || []
    });
  }

  if (action === "disable") {
    if (String(input.confirmation || "").trim() !== member.member_no)
      return json({ error: "Second confirmation failed: Member ID does not match." }, 400);
    const blockers = preflight.blockers || [];
    const critical = blockers.filter((item: { code: string }) =>
      ["SUPER_ADMIN", "SHARED_AUTH", "UNLINKED_LOGIN"].includes(item.code)
    );
    if (critical.length) return json({
      error: "This account cannot be disabled safely until the account-link or role issue is resolved.",
      blockers: critical
    }, 409);

    const { error: statusError } = await admin.from("members")
      .update({ status: "inactive" }).eq("id", memberId);
    if (statusError) return json({ error: "Could not disable member access: " + statusError.message }, 500);

    if (member.auth_user_id) {
      const { error: banError } = await admin.auth.admin.updateUserById(member.auth_user_id, {
        ban_duration: "876000h"
      });
      if (banError) return json({
        error: "Member status is inactive and app access is blocked, but the Auth ban could not be applied. Retry Disable Login. " + banError.message,
        partial: true
      }, 500);
    }
    return json({
      success: true, disabled: true, member_no: member.member_no,
      auth_banned: Boolean(member.auth_user_id), data_preserved: true
    });
  }

  const pathsByBucket = new Map<string, Set<string>>();
  const addPath = (bucket: string, path: string | null | undefined) => {
    if (!path) return;
    if (!pathsByBucket.has(bucket)) pathsByBucket.set(bucket, new Set<string>());
    pathsByBucket.get(bucket)!.add(path);
  };
  addPath("member-profile-photos", member.profile_photo_path);
  addPath("member-private-documents", member.nominee_photo_path);
  addPath("member-private-documents", member.member_identity_document_path);
  addPath("member-private-documents", member.nominee_nid_path);

  const { data: documents, error: documentsError } = await admin.from("member_private_documents")
    .select("id,storage_path").eq("member_id", memberId);
  if (documentsError) return json({ error: "Could not inspect member document storage: " + documentsError.message }, 500);
  for (const doc of documents || []) addPath("member-private-documents", doc.storage_path);

  if (member.auth_user_id) {
    let offset = 0;
    const pageSize = 1000;
    while (true) {
      const { data: ownedObjects, error: ownedError } = await admin.rpc("member_removal_storage_objects", {
        p_member_id: memberId, p_actor_id: actorId
      }).range(offset, offset + pageSize - 1);
      if (ownedError) return json({ error: "Could not inspect owned Storage objects: " + ownedError.message }, 500);
      for (const object of ownedObjects || []) addPath(object.bucket_id, object.name);
      if (!ownedObjects || ownedObjects.length < pageSize) break;
      offset += pageSize;
    }
  }
  const fileCount = [...pathsByBucket.values()].reduce((sum, paths) => sum + paths.size, 0);

  if (action === "preview") {
    return json({
      success: true, can_remove: true, member_no: member.member_no,
      full_name: member.full_name, status: member.status, file_count: fileCount,
      has_login: Boolean(member.auth_user_id), blockers: []
    });
  }

  if (!preflight.can_remove)
    return json({ error: "Hard deletion is blocked by protected financial or shared records. Use the Disable Login action to preserve records.", blockers: preflight.blockers || [] }, 409);
  if (String(input.confirmation || "").trim() !== member.member_no)
    return json({ error: "Second confirmation failed: Member ID does not match." }, 400);

  const { data: finalCheck, error: finalCheckError } = await admin.rpc("member_removal_preflight", {
    p_member_id: memberId, p_actor_id: actorId
  });
  if (finalCheckError || !finalCheck?.can_remove)
    return json({ error: finalCheckError?.message || "Member now has protected records; removal was stopped.", blockers: finalCheck?.blockers || [] }, 409);

  const { error: deactivateError } = await admin.rpc("member_removal_deactivate", {
    p_member_id: memberId, p_actor_id: actorId
  });
  if (deactivateError)
    return json({ error: "Member was not removed: " + deactivateError.message }, 409);

  for (const [bucket, paths] of pathsByBucket.entries()) {
    const batch = [...paths];
    for (let i = 0; i < batch.length; i += 100) {
      const { error } = await admin.storage.from(bucket).remove(batch.slice(i, i + 100));
      if (error) return json({
        error: "Member login has been disabled, but Storage cleanup failed for " + bucket + ". Retry Remove Member to finish. " + error.message,
        partial: true
      }, 500);
    }
  }

  const { error: personalCleanupError } = await admin.rpc("member_removal_cleanup_personal", {
    p_member_id: memberId, p_actor_id: actorId
  });
  if (personalCleanupError) return json({
    error: "Login is disabled and member files are cleaned, but personal database cleanup failed. Retry Remove Member. " + personalCleanupError.message,
    partial: true
  }, 500);

  const authUserId = member.auth_user_id;
  if (authUserId) {
    const { error: deleteAuthError } = await admin.auth.admin.deleteUser(authUserId);
    if (deleteAuthError) {
      const { data: stillThere } = await admin.auth.admin.getUserById(authUserId);
      if (stillThere?.user) return json({
        error: "Member access is disabled and files are cleaned, but Login account removal failed. Retry Remove Member. " + deleteAuthError.message,
        partial: true
      }, 500);
    }
  }

  const { data: finalized, error: finalizeError } = await admin.rpc("member_removal_finalize", {
    p_member_id: memberId, p_auth_user_id: authUserId, p_actor_id: actorId
  });
  if (finalizeError || !finalized?.success)
    return json({
      error: "Login and personal files are removed, but final Member record cleanup failed. Retry Remove Member. " + (finalizeError?.message || "Finalization failed."),
      partial: true
    }, 500);

  return json({
    success: true, removed: true, member_no: member.member_no,
    deleted_files: fileCount, auth_account_removed: Boolean(authUserId)
  });
});
