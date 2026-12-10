#!/usr/bin/env bash
# Read-only hosted backup. Run interactively from Terminal; never pass secrets as arguments.
set -euo pipefail
set +x
umask 077

project_ref=zccymzcmljwqurdgfvul
container=supabase_db_nmcnpm-s3-local
repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
output_root=${SPRINT3_BACKUP_ROOT:-/private/tmp}

if [[ ! -t 0 ]]; then
  printf 'Run this script in an interactive Terminal.\n' >&2
  exit 2
fi
if [[ "$output_root" == "$repo_root" || "$output_root" == "$repo_root/"* ]]; then
  printf 'Backup destination must be outside the repository.\n' >&2
  exit 2
fi
command -v docker >/dev/null
command -v openssl >/dev/null
command -v shasum >/dev/null
docker inspect "$container" >/dev/null

read -r -p 'Session Pooler host (from Supabase Connect): ' PGHOST
read -r -p 'Session Pooler user (from Supabase Connect): ' PGUSER
if [[ "$PGHOST" != *.pooler.supabase.com || "$PGUSER" != *".$project_ref" ]]; then
  printf 'Host or user does not match this project Session Pooler.\n' >&2
  exit 2
fi
export PGHOST PGUSER PGPORT=5432 PGDATABASE=postgres PGSSLMODE=require PGCONNECT_TIMEOUT=15
export PGOPTIONS='-c default_transaction_read_only=on'
read -r -s -p 'PostgreSQL password (hidden): ' PGPASSWORD
printf '\n'
export PGPASSWORD
read -r -s -p 'New backup encryption passphrase (hidden): ' SPRINT3_BACKUP_PASSPHRASE
printf '\n'
read -r -s -p 'Repeat encryption passphrase (hidden): ' confirmation
printf '\n'
if [[ -z "$SPRINT3_BACKUP_PASSPHRASE" || "$SPRINT3_BACKUP_PASSPHRASE" != "$confirmation" ]]; then
  printf 'Encryption passphrases do not match.\n' >&2
  exit 2
fi
unset confirmation
export SPRINT3_BACKUP_PASSPHRASE

docker_env=(-e PGHOST -e PGUSER -e PGPORT -e PGDATABASE -e PGSSLMODE -e PGCONNECT_TIMEOUT -e PGOPTIONS -e PGPASSWORD)
version=$(docker exec "${docker_env[@]}" "$container" psql -X -At -v ON_ERROR_STOP=1 -c 'show server_version')
printf 'Connected to PostgreSQL %s; pg_dump client: ' "$version"
docker exec "$container" pg_dump --version

mkdir -p "$output_root"
backup_dir=$(mktemp -d "$output_root/nmcnpm-s3-hosted-XXXXXX")
chmod 700 "$backup_dir"
full_part="$backup_dir/full.dump.enc.part"
schema_part="$backup_dir/application-schema.sql.enc.part"
cleanup() {
  rm -f "$full_part" "$schema_part"
  unset PGPASSWORD SPRINT3_BACKUP_PASSPHRASE
}
trap cleanup EXIT

printf 'Creating encrypted full logical backup (read-only on hosted DB)...\n'
docker exec "${docker_env[@]}" "$container" pg_dump --format=custom --dbname=postgres |
  openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt \
    -pass env:SPRINT3_BACKUP_PASSPHRASE -out "$full_part"
mv "$full_part" "$backup_dir/full.dump.enc"

printf 'Creating independent encrypted application schema dump...\n'
docker exec "${docker_env[@]}" "$container" pg_dump --schema-only --no-owner \
  --schema=public --schema=app_private --dbname=postgres |
  openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt \
    -pass env:SPRINT3_BACKUP_PASSPHRASE -out "$schema_part"
mv "$schema_part" "$backup_dir/application-schema.sql.enc"

printf 'Checking archive can be decrypted and read by pg_restore...\n'
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
  -pass env:SPRINT3_BACKUP_PASSPHRASE -in "$backup_dir/full.dump.enc" |
  docker exec -i "$container" pg_restore --list > "$backup_dir/full.toc"

shasum -a 256 "$backup_dir/full.dump.enc" "$backup_dir/application-schema.sql.enc" \
  > "$backup_dir/checksums.sha256"
printf 'PASS encrypted backup and archive read. Directory: %s\n' "$backup_dir"
printf 'Send only the directory path and PASS/failure category; never send secrets or dump contents.\n'
