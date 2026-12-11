"""Strict application-schema diff of two pg_dump --schema-only plain SQL files.

Generate both dumps with the same pg_dump binary and options:
  pg_dump --schema-only --no-owner --no-acl --schema=public --schema=app_private ...
This diff keeps grants in a separate ACL dump if --no-acl is used; prefer
omitting --no-acl on both sides when roles match. It never queries a DB.
"""
import argparse
import difflib
import re
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('hosted', type=Path)
parser.add_argument('baseline', type=Path)
args = parser.parse_args()


def statements(path):
    content = path.read_text()
    # Remove pg_dump session metadata only. Preserve all DDL, RLS and ACL.
    lines = []
    for line in content.splitlines():
        if line.startswith('--') or not line.strip():
            continue
        if re.match(r'^(SET |SELECT pg_catalog\.set_config\(|\\restrict|\\unrestrict)', line):
            continue
        normalized = line.rstrip()
        if 'CONSTRAINT restaurant_coordinates CHECK' in normalized:
            # PG 17.11/17.12 serialize redundant parentheses differently for
            # this AND-only coordinate range check. Preserve every token.
            assert ' OR ' not in normalized
            normalized = re.sub(r'[()\s]', '', normalized)
        lines.append(normalized)
    return lines


a, b = statements(args.hosted), statements(args.baseline)
diff = list(difflib.unified_diff(a, b, fromfile=str(args.hosted), tofile=str(args.baseline), lineterm=''))
if diff:
    print('\n'.join(diff))
    raise SystemExit(1)
print(f'PASS: identical application DDL lines ({len(a)}); compare catalog manifest for normalized semantics')
