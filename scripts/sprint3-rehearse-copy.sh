#!/usr/bin/env bash
# Apply Sprint 3 migrations to a named local restored copy only.
set -euo pipefail
umask 077
export LC_ALL=C
shopt -s nullglob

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
migrations=("$repo_root"/supabase/migrations/*.sql)
if [[ "${migrations[0]:-}" != "$repo_root/supabase/migrations/202612100001_hosted_baseline.sql" ]]; then
  printf 'Expected the hosted baseline as the first migration file.\n' >&2
  exit 2
fi
versions=()
previous_version=''
for migration in "${migrations[@]}"; do
  name=$(basename "$migration" .sql)
  version=${name%%_*}
  if [[ ! "$version" =~ ^[0-9]{12}([0-9]{2})?$ || "$version" == "$previous_version" ]]; then
    printf 'Invalid or duplicate migration version: %s\n' "$name" >&2
    exit 2
  fi
  versions+=("$version")
  previous_version=$version
done

history=$("${psql[@]}" -At -c \
  "select string_agg(version,',' order by version) from supabase_migrations.schema_migrations")
IFS=, read -r -a applied_versions <<< "$history"
if [[ -z "$history" ]]; then
  printf 'The restored copy needs a verified baseline marker before rehearsal.\n' >&2
  exit 2
fi
for index in "${!applied_versions[@]}"; do
  if [[ "${applied_versions[index]}" != "${versions[index]:-}" ]]; then
    printf 'Migration history is not a contiguous prefix of this branch: %s\n' "$history" >&2
    exit 2
  fi
done

mkdir -p "$evidence_dir/$copy_db"
result_dir="$evidence_dir/$copy_db"
"${psql[@]}" -At -f /dev/stdin < "$repo_root/supabase/tests/sprint3_counts.sql" > "$result_dir/before-counts.json"
printf 'version\tstarted_utc\tseconds\n' > "$result_dir/durations.tsv"
previous="$result_dir/before-counts.json"

for ((index = ${#applied_versions[@]}; index < ${#migrations[@]}; index++)); do
  migration=${migrations[index]}
  name=$(basename "$migration" .sql)
  version=${versions[index]}
  step=$(printf '%03d' "$((index + 1))")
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
"${psql[@]}" -f /dev/stdin > "$result_dir/follow-up-contract.log" <<'SQL'
BEGIN READ ONLY;
DO $$
DECLARE
  legacy_profile regprocedure := to_regprocedure('public.update_own_profile(text,text,text)');
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.cam_xuc'::regclass
      AND attname = 'loai_cam_xuc' AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'Like-only schema still has loai_cam_xuc';
  END IF;
  IF legacy_profile IS NOT NULL AND (
    has_function_privilege('anon', legacy_profile, 'EXECUTE')
    OR has_function_privilege('authenticated', legacy_profile, 'EXECUTE')
    OR has_function_privilege('service_role', legacy_profile, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Legacy profile RPC is still callable by an API role';
  END IF;
END;
$$;
COMMIT;
SQL
printf 'PASS local copy migration chain: %s\n' "$copy_db"
