"""Compare the clean local baseline with the read-only hosted catalog manifest.

Run only after `supabase db reset --version 202612100001 --no-seed` on
the unlinked `nmcnpm-s3-local` stack. Never connects to the hosted database.
"""
import json
import argparse
import re
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--manifest', type=Path, required=True,
                    help='Path to manifest from pinned archive commit')
MANIFEST = json.loads(parser.parse_args().manifest.read_text())
CONTAINER = 'supabase_db_nmcnpm-s3-local'
SCHEMAS = "n.nspname IN ('public','app_private')"


def rows(query):
    sql = f"SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM ({query}) t;"
    result = subprocess.run(
        ['docker', 'exec', '-i', CONTAINER, 'psql', '-At', '-v', 'ON_ERROR_STOP=1',
         '-U', 'postgres', '-d', 'postgres'], input=sql, text=True,
        capture_output=True, check=True)
    return json.loads(result.stdout)


QUERIES = {
    'relations': f"""SELECT n.nspname schema_name,c.relname name,c.relkind::text relkind,
      c.relrowsecurity rls_enabled,c.relforcerowsecurity rls_forced,
      pg_get_userbyid(c.relowner) owner FROM pg_class c
      JOIN pg_namespace n ON n.oid=c.relnamespace WHERE {SCHEMAS}
      AND c.relkind IN ('r','v','m','S','p')""",
    'table_attributes': f"""SELECT n.nspname schema_name,c.relname table_name,a.attname column_name,
      format_type(a.atttypid,a.atttypmod) sql_type,a.attnotnull not_null,
      a.attidentity::text identity_kind,a.attgenerated::text generated_kind,
      pg_get_expr(d.adbin,d.adrelid) default_expr,a.attnum position
      FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
      WHERE {SCHEMAS} AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped""",
    'constraints_all': f"""SELECT n.nspname schema_name,c.relname table_name,k.conname name,
      k.contype::text type,pg_get_constraintdef(k.oid) definition
      FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace WHERE {SCHEMAS}""",
    'indexes_all': """SELECT schemaname schema_name,tablename table_name,indexname name,
      indexdef definition FROM pg_indexes WHERE schemaname IN ('public','app_private')""",
    'policies_all': """SELECT schemaname schema_name,tablename table_name,policyname name,
      permissive,roles::text roles,cmd,qual,with_check
      FROM pg_policies WHERE schemaname IN ('public','app_private')""",
    'trigger_definitions': f"""SELECT n.nspname schema_name,c.relname table_name,t.tgname name,
      pg_get_triggerdef(t.oid) definition FROM pg_trigger t
      JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE {SCHEMAS} AND NOT t.tgisinternal""",
    'functions': f"""SELECT n.nspname schema_name,p.proname name,
      pg_get_function_identity_arguments(p.oid) args,pg_get_function_result(p.oid) result,
      p.prosecdef security_definer,md5(pg_get_functiondef(p.oid)) definition_md5
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE {SCHEMAS}""",
    'function_definitions': f"""SELECT n.nspname schema_name,p.proname name,
      pg_get_function_identity_arguments(p.oid) args,pg_get_functiondef(p.oid) definition
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE {SCHEMAS}""",
    'function_acl': f"""SELECT n.nspname schema_name,p.proname name,
      pg_get_function_identity_arguments(p.oid) args,p.proacl::text acl
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE {SCHEMAS}""",
    'sequence_acl': f"""SELECT n.nspname schema_name,c.relname name,c.relacl::text acl
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE {SCHEMAS} AND c.relkind='S'""",
    'grants': """SELECT table_name,grantee,array_agg(privilege_type ORDER BY privilege_type) privileges
      FROM information_schema.role_table_grants WHERE table_schema='public'
      AND grantee IN ('anon','authenticated','service_role') GROUP BY table_name,grantee""",
    'private_grants': """SELECT table_schema schema_name,table_name,grantee,privilege_type
      FROM information_schema.role_table_grants WHERE table_schema='app_private'
      AND grantee IN ('anon','authenticated','service_role')""",
}


def canonical(items, name):
    result = []
    for original in items:
        row = dict(original)
        if name == 'constraints_all' and row['name'] == 'restaurant_coordinates':
            # PG 17.11 and 17.12 print redundant parentheses differently.
            row['definition'] = re.sub(r'[()\s]', '', row['definition'])
        if name == 'functions':
            row.pop('definition_md5')  # Full definitions compared below, normalizing CRLF.
        if name == 'function_definitions':
            row['definition'] = row['definition'].replace('\r\n', '\n')
        if name in ('function_acl', 'sequence_acl'):
            if row['acl']:
                row['acl'] = sorted(row['acl'].strip('{}').split(','))
            elif name == 'function_acl':
                row['acl'] = sorted(['=X/postgres', 'postgres=X/postgres'])
            else:
                row['acl'] = ['postgres=rwU/postgres']
        result.append(json.dumps(row, sort_keys=True, ensure_ascii=False))
    return sorted(result)


assert MANIFEST['project_ref'] == 'zccymzcmljwqurdgfvul'
expected = dict(MANIFEST)
expected['constraints_all'] = expected['constraints'] + expected['private_constraints']
expected['indexes_all'] = expected['indexes'] + expected['private_indexes']
expected['policies_all'] = expected['policies'] + expected['private_policies']
failures = []
for name, query in QUERIES.items():
    actual = rows(query)
    wanted = expected[name]
    left, right = set(canonical(wanted, name)), set(canonical(actual, name))
    if left != right:
        failures.append((name, len(wanted), len(actual), len(left-right), len(right-left),
                         sorted(left-right)[:2], sorted(right-left)[:2]))
    else:
        print(f'PASS {name}: {len(wanted)} objects')
if failures:
    for item in failures:
        print('DIFF %s: hosted=%s local=%s hosted_only=%s local_only=%s' % item[:5])
        print('  hosted sample:', *item[5], sep='\n    ')
        print('  local sample:', *item[6], sep='\n    ')
    raise SystemExit(1)
print('PASS hosted baseline catalog parity (local only)')
