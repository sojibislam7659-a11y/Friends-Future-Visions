-- Defense in depth for internal-only private tables.
-- Both tables have no direct table grants for anon/authenticated/service_role.
-- The password guard is accessed only by SECURITY DEFINER trigger functions
-- owned by postgres; the archived pg_net response table is retained as history.
ALTER TABLE private.password_rotation_guards ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.pg_net_http_response_archive_20261126 ENABLE ROW LEVEL SECURITY;

-- The archive's id values were verified non-null and unique across all 360 rows.
ALTER TABLE private.pg_net_http_response_archive_20261126
  ALTER COLUMN id SET NOT NULL;

ALTER TABLE private.pg_net_http_response_archive_20261126
  ADD CONSTRAINT pg_net_http_response_archive_20261126_pkey PRIMARY KEY (id);
