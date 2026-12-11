-- Explicitly deny API-role access to internal private tables.
-- SECURITY DEFINER trigger functions owned by postgres continue to work because
-- the table owner bypasses RLS. No direct table grants are added.
CREATE POLICY password_rotation_guards_api_deny
  ON private.password_rotation_guards
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

CREATE POLICY pg_net_http_response_archive_api_deny
  ON private.pg_net_http_response_archive_20261126
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
