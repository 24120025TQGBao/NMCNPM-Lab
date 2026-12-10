#!/usr/bin/env bash
# Restore an encrypted hosted dump into a new local database only.
set -euo pipefail
set +x
umask 077

if [[ $# -ne 1 || ! -t 0 ]]; then
  printf 'Usage (interactive Terminal): bash scripts/sprint3-restore-hosted-copy.sh /private/tmp/nmcnpm-s3-hosted-...\n' >&2
  exit 2
fi
backup_dir=$(cd "$1" && pwd)
repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
if [[ "$backup_dir" == "$repo_root" || "$backup_dir" == "$repo_root/"* ]]; then
  printf 'Backup directory must be outside the repository.\n' >&2
  exit 2
fi
[[ -f "$backup_dir/full.dump.enc" && -f "$backup_dir/application-schema.sql.enc" && -f "$backup_dir/checksums.sha256" ]]
command -v docker >/dev/null
command -v openssl >/dev/null
command -v shasum >/dev/null
container=supabase_db_nmcnpm-s3-local
local_superuser=supabase_admin
docker inspect "$container" >/dev/null

(cd "$backup_dir" && shasum -a 256 -c checksums.sha256)
read -r -s -p 'Backup encryption passphrase (hidden): ' SPRINT3_BACKUP_PASSPHRASE
printf '\n'
export SPRINT3_BACKUP_PASSPHRASE
trap 'unset SPRINT3_BACKUP_PASSPHRASE' EXIT

copy_db="s3_hosted_copy_$(date -u +%Y%m%d%H%M%S)"
docker exec "$container" createdb -h /var/run/postgresql -U "$local_superuser" -T template0 "$copy_db"
printf 'Restoring into local database %s only...\n' "$copy_db"
if ! openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
  -pass env:SPRINT3_BACKUP_PASSPHRASE -in "$backup_dir/full.dump.enc" |
  docker exec -i "$container" pg_restore -h /var/run/postgresql -U "$local_superuser" \
    --dbname="$copy_db" --single-transaction --exit-on-error \
    > "$backup_dir/restore.log" 2>&1; then
  printf 'Restore failed; local copy %s retained for diagnosis. See %s/restore.log.\n' "$copy_db" "$backup_dir" >&2
  exit 1
fi

openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
  -pass env:SPRINT3_BACKUP_PASSPHRASE -in "$backup_dir/application-schema.sql.enc" \
  -out "$backup_dir/hosted-schema.sql"
docker exec "$container" pg_dump -h /var/run/postgresql -U "$local_superuser" \
  --dbname="$copy_db" --schema-only --no-owner \
  --schema=public --schema=app_private > "$backup_dir/restored-schema.sql"

if python3 "$repo_root/supabase/tests/compare_schema_dumps.py" \
  "$backup_dir/hosted-schema.sql" "$backup_dir/restored-schema.sql" \
  > "$backup_dir/schema-diff.log" 2>&1; then
  printf 'PASS independent schema diff for public/app_private.\n'
else
  printf 'Schema diff needs review; see %s/schema-diff.log.\n' "$backup_dir"
fi

docker exec "$container" psql -h /var/run/postgresql -U "$local_superuser" -d "$copy_db" \
  -X -At -v ON_ERROR_STOP=1 -c \
  "select 'users='||(select count(*) from public.nguoi_dung)||', restrictions='||(select count(*) from public.han_che_an_uong)||', reports='||(select count(*) from public.bao_cao)"
printf 'RESTORE_COMPLETE copy_db=%s backup_dir=%s\n' "$copy_db" "$backup_dir"
printf 'Send only this RESTORE_COMPLETE line and diff status; do not send dump contents or passphrase.\n'
