"""Prepare an isolated local runtime. No hosted configuration is read."""
from pathlib import Path
import secrets,json
runtime=Path(__file__).resolve().parents[2]/'_qa08-b01-runtime'
runtime.mkdir(exist_ok=True)
marker=runtime/'owner.json'
if marker.exists():
    assert json.loads(marker.read_text())['owner']=='QA08-B01'
    print('Existing QA08-B01 runtime; credentials preserved')
    raise SystemExit(0)
assert not list(runtime.iterdir()),'Refusing a nonempty unowned runtime directory'
password=secrets.token_hex(24);jwt=secrets.token_hex(32)
(runtime/'.env').write_text(f'QA_PG_PASSWORD={password}\nQA_JWT_SECRET={jwt}\n',encoding='utf-8')
(runtime/'compose.yaml').write_text('''name: nmcnpm-qa08-b01-20261211
services:
  db:
    image: postgres:17-alpine
    environment:
      POSTGRES_PASSWORD: ${QA_PG_PASSWORD}
      POSTGRES_DB: qa08
    ports: ["127.0.0.1:55438:5432"]
    tmpfs: [/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d qa08"]
      interval: 2s
      timeout: 3s
      retries: 30
  auth:
    image: supabase/gotrue:v2.199.0
    environment:
      GOTRUE_API_HOST: 0.0.0.0
      GOTRUE_API_PORT: 9999
      API_EXTERNAL_URL: http://127.0.0.1:55991/auth/v1
      GOTRUE_DB_DRIVER: postgres
      GOTRUE_DB_DATABASE_URL: postgres://postgres:${QA_PG_PASSWORD}@db:5432/qa08?search_path=auth
      GOTRUE_SITE_URL: http://127.0.0.1:55994
      GOTRUE_DISABLE_SIGNUP: "false"
      GOTRUE_JWT_SECRET: ${QA_JWT_SECRET}
      GOTRUE_JWT_AUD: authenticated
      GOTRUE_JWT_DEFAULT_GROUP_NAME: authenticated
      GOTRUE_JWT_ADMIN_ROLES: service_role
      GOTRUE_JWT_EXP: "3600"
      GOTRUE_EXTERNAL_EMAIL_ENABLED: "true"
      GOTRUE_MAILER_AUTOCONFIRM: "true"
      GOTRUE_RATE_LIMIT_EMAIL_SENT: "100"
    ports: ["127.0.0.1:55992:9999"]
    depends_on:
      db: {condition: service_healthy}
  rest:
    image: postgrest/postgrest:v14.18
    environment:
      PGRST_DB_URI: postgres://authenticator:${QA_PG_PASSWORD}@db:5432/qa08
      PGRST_DB_SCHEMAS: public
      PGRST_DB_ANON_ROLE: anon
      PGRST_JWT_SECRET: ${QA_JWT_SECRET}
      PGRST_SERVER_PORT: "3000"
    ports: ["127.0.0.1:55993:3000"]
    depends_on:
      db: {condition: service_healthy}
''',encoding='utf-8')
(runtime/'bootstrap.sql').write_text(f'''CREATE SCHEMA IF NOT EXISTS auth;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD '{password}';
GRANT anon,authenticated,service_role TO authenticator;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
    nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
    nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role')
$$;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.role() TO anon,authenticated,service_role;
''',encoding='utf-8')
marker.write_text(json.dumps({'owner':'QA08-B01','project':'nmcnpm-qa08-b01-20261211','syntheticOnly':True,'hostedAccess':False})+'\n',encoding='utf-8')
print('Prepared QA08-B01 local-only runtime; secrets omitted')
