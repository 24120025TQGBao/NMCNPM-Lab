#!/usr/bin/env bash
# Apply Sprint 3 migrations to a named local restored copy only.
set -euo pipefail
umask 077

if [[ $# -ne 2 || ! "$1" =~ ^s3_(hosted|rollback)_copy_[0-9]{14}$ ]]; then
  printf 'Usage: bash scripts/sprint3-rehearse-copy.sh s3_hosted_copy_YYYYMMDDHHMMSS /private/tmp/private-evidence-dir\n' >&2
  exit 2
fi
copy_db=$1
evidence_dir=$2
repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
evidence_dir=$(cd "$evidence_dir" && pwd)
if [[ "$evidence_dir" == "$repo_root" || "$evidence_dir" == "$repo_root/"* ]]; then
  printf 'Evidence must stay outside the repository.\n' >&2
  exit 2
fi
container=supabase_db_nmcnpm-s3-local
psql=(docker exec -i -e 'PGOPTIONS=-c lock_timeout=5s -c statement_timeout=60s' "$container" psql -h /var/run/postgresql -U supabase_admin -d "$copy_db" -X -v ON_ERROR_STOP=1)
history=$(docker exec "$container" psql -h /var/run/postgresql -U supabase_admin -d "$copy_db" -X -At -c \
  "select string_agg(version,',' order by version) from supabase_migrations.schema_migrations")
if [[ "$history" != 202612100001 ]]; then
  printf 'Expected only baseline marker in the local copy; found: %s\n' "$history" >&2
  exit 2
fi

mkdir -p "$evidence_dir/$copy_db"
result_dir="$evidence_dir/$copy_db"
"${psql[@]}" -At -f /dev/stdin < "$repo_root/supabase/tests/sprint3_counts.sql" > "$result_dir/before-counts.json"
printf 'version\tstarted_utc\tseconds\n' > "$result_dir/durations.tsv"
previous="$result_dir/before-counts.json"

for migration in "$repo_root"/supabase/migrations/20261210000[2-5]_*.sql \
  "$repo_root"/supabase/migrations/20261210044605_*.sql \
  "$repo_root"/supabase/migrations/20261210131208_*.sql \
  "$repo_root"/supabase/migrations/202612110001_post_comments_read_reply.sql \
  "$repo_root"/supabase/migrations/202612130001_categories_service_role_read.sql; do
  name=$(basename "$migration" .sql)
  version=${name%%_*}
  step=${version: -3}
  if [[ "$version" == 20261210044605 ]]; then step=006; fi
  if [[ "$version" == 20261210131208 ]]; then step=007; fi
  if [[ "$version" == 202612110001 ]]; then step=008; fi
  if [[ "$version" == 202612130001 ]]; then step=009; fi
  started=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  before=$(python3 -c 'import time; print(time.monotonic())')
  "${psql[@]}" -f /dev/stdin < "$migration" > "$result_dir/$name.log" 2>&1
  after=$(python3 -c 'import time; print(time.monotonic())')
  seconds=$(python3 -c 'import sys; print(f"{float(sys.argv[2])-float(sys.argv[1]):.3f}")' "$before" "$after")
  docker exec "$container" psql -h /var/run/postgresql -U supabase_admin -d "$copy_db" -X -v ON_ERROR_STOP=1 \
    -c "insert into supabase_migrations.schema_migrations(version,name) values ('$version','${name#*_}')" \
    >> "$result_dir/$name.log" 2>&1
  current="$result_dir/$version-counts.json"
  "${psql[@]}" -At -f /dev/stdin < "$repo_root/supabase/tests/sprint3_counts.sql" > "$current"
  python3 "$repo_root/supabase/tests/compare_sprint3_counts.py" "$previous" "$current" \
    --step "$step" >> "$result_dir/$name.log"
  printf '%s\t%s\t%s\n' "$version" "$started" "$seconds" | tee -a "$result_dir/durations.tsv"
  previous="$current"
done

"${psql[@]}" -f /dev/stdin < "$repo_root/supabase/tests/sprint3_postflight.sql" \
  > "$result_dir/postflight.log"
"${psql[@]}" -f /dev/stdin < "$repo_root/supabase/tests/sprint3_secure_post_recipe_rpc.sql" \
  > "$result_dir/secure-post-rpc.log"
"${psql[@]}" -f /dev/stdin < "$repo_root/supabase/tests/sprint3_post_interactions_contract.sql" \
  > "$result_dir/post-interactions-contract.log"
printf 'PASS local copy migration chain: %s\n' "$copy_db"
