-- Read-only inventory after DB15 + 202611290001. Run with SQL Editor/postgres.
SELECT n.nspname AS schema_name,c.relname AS table_name,c.relrowsecurity AS rls_enabled,
 c.relforcerowsecurity AS force_rls
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('public','app_private') AND c.relkind='r' ORDER BY 1,2;
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname IN ('public','app_private') ORDER BY 1,2,3;
SELECT n.nspname,c.relname,t.tgname,pg_get_triggerdef(t.oid) AS definition
FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE NOT t.tgisinternal AND n.nspname IN ('public','app_private') ORDER BY 1,2,3;
SELECT grantee,table_schema,table_name,privilege_type FROM information_schema.table_privileges
WHERE grantee IN ('anon','authenticated','service_role','PUBLIC')
 AND table_schema IN ('public','app_private') ORDER BY 2,3,1,4;
SELECT rolname,rolsuper,rolbypassrls FROM pg_roles
WHERE rolname IN ('anon','authenticated','service_role');
-- No client table should have rls_enabled=false. anon/authenticated must not
-- have BYPASSRLS or superuser. service_role deliberately bypasses row policies.
-- Compare policy bodies and triggers with checked-in migrations; presence alone
-- does not prove deployed access is correct. Exercise roles in a test project.
