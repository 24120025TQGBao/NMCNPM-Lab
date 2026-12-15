"""Check non-destructive migration row-count invariants from two JSON snapshots."""
import argparse
import json
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('before', type=Path)
parser.add_argument('after', type=Path)
parser.add_argument('--step', choices=['001', '002', '003', '004', '005', '006', '007', '008', '009'], required=True)
args = parser.parse_args()
a = json.loads(args.before.read_text())
b = json.loads(args.after.read_text())
assert a['database'] == b['database'], 'different databases'
for key in ('users', 'restrictions', 'reactions', 'reports', 'raw_crawler'):
    assert a[key] == b[key], f'{key} changed: {a[key]} → {b[key]}'
print(f'PASS step {args.step}: row-count invariants')
