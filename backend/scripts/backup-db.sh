#!/usr/bin/env bash
# Backs up the portal schema to backups/<schema>-<timestamp>.dump (pg_dump custom format).
# Uses DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS, DB_SCHEMA. Keeps KEEP_DAYS (default 14) days.
set -euo pipefail
: "${DB_PASS:?DB_PASS is not set}"
OUT_DIR="${1:-$(dirname "$0")/../backups}"
SCHEMA="${DB_SCHEMA:-dennys_ops}"
mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/$SCHEMA-$(date +%Y%m%d-%H%M%S).dump"
PGPASSWORD="$DB_PASS" pg_dump --host "${DB_HOST:-localhost}" --port "${DB_PORT:-5432}" \
  --username "${DB_USER:-postgres}" --dbname "${DB_NAME:-hospitality_expense}" \
  --schema "$SCHEMA" --format custom --no-owner --file "$FILE"
echo "Backup written: $FILE"
find "$OUT_DIR" -name "$SCHEMA-*.dump" -mtime +"${KEEP_DAYS:-14}" -print -delete
