#!/bin/sh
set -eu

: "${POCKETBASE_SUPERUSER_EMAIL:?Set the PocketBase service account email}"
: "${POCKETBASE_SUPERUSER_PASSWORD:?Set the PocketBase service account password}"

# Ensure the configured service account exists before serving.
/usr/local/bin/pocketbase superuser upsert "$POCKETBASE_SUPERUSER_EMAIL" "$POCKETBASE_SUPERUSER_PASSWORD" \
    --dir=/app/pb_data --migrationsDir=/app/pb_migrations --automigrate=false

exec /usr/local/bin/pocketbase "$@"
