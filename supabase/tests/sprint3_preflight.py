"""Read-only local migration filename/history validation; no remote connection."""
from pathlib import Path
import re

files = sorted(Path(__file__).resolve().parents[1].joinpath('migrations').glob('*.sql'))
assert files, 'No migrations'
versions = []
for path in files:
    match = re.fullmatch(r'(\d{12}|\d{14})_[a-z][a-z0-9_]*\.sql', path.name)
    assert match, f'Invalid CLI migration filename: {path.name}'
    versions.append(match.group(1))
assert len(versions) == len(set(versions)), 'Duplicate migration version'
assert versions == sorted(versions), 'Migration order mismatch'
print('PASS migration filenames/versions:', ', '.join(versions))
