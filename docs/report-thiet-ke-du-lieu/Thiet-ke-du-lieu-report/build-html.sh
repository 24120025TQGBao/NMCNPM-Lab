#!/usr/bin/env sh
set -eu
report_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
python3 "$report_dir/build_report_html.py"
