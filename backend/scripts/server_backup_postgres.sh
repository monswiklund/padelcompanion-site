#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/var/backups/padel_companion}"
RETENTION_DAYS="${RETENTION_DAYS:-21}"
DB_CONTAINER="${DB_CONTAINER:-vad_hander_db}"
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname "$0")" && pwd)"
ENV_FILE="${ENV_FILE:-$SCRIPT_DIR/../.env}"

read_env_value() {
  key="$1"
  if [ ! -f "$ENV_FILE" ]; then
    return 0
  fi
  val="$(awk -F= -v key="$key" '$1 ~ "^[[:space:]]*" key "[[:space:]]*$" { print substr($0, index($0, "=") + 1) }' "$ENV_FILE" | tail -n 1)"
  val="$(printf '%s' "$val" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
  case "$val" in
    \"*\") val="${val#\"}"; val="${val%\"}" ;;
    \'*\') val="${val#\'}"; val="${val%\'}" ;;
  esac
  printf '%s' "$val" | sed 's/\$\$/\$/g'
}

DATABASE_URL="${DATABASE_URL:-$(read_env_value DATABASE_URL)}"
PGDATABASE="${PGDATABASE:-$(read_env_value PGDATABASE)}"
PGUSER="${PGUSER:-$(read_env_value PGUSER)}"
PGPASSWORD="${PGPASSWORD:-$(read_env_value PGPASSWORD)}"

if [ -n "$DATABASE_URL" ]; then
  if [ -z "$PGDATABASE" ]; then
    PGDATABASE="$(printf '%s' "$DATABASE_URL" | sed -n 's#^.*/\([^/?]*\).*$#\1#p')"
  fi
  PGDATABASE="${PGDATABASE:-padel_companion_site}"
else
  if [ -z "$PGDATABASE" ] || [ -z "$PGUSER" ] || [ -z "$PGPASSWORD" ]; then
    echo "DATABASE_URL or (PGDATABASE, PGUSER, and PGPASSWORD) are required" >&2
    exit 1
  fi
fi

case "$PGDATABASE" in
  ''|*[!A-Za-z0-9_.-]*)
    echo "Invalid PGDATABASE name: $PGDATABASE" >&2
    exit 1
    ;;
esac

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

tmp_file="$BACKUP_DIR/.${PGDATABASE}_${timestamp}.dump.tmp"
final_file="$BACKUP_DIR/${PGDATABASE}_${timestamp}.dump"
tmp_env="$(mktemp)"
chmod 600 "$tmp_env"

cleanup() {
  rm -f "${tmp_env:-}" "${tmp_file:-}"
}
trap cleanup EXIT INT TERM

if [ -n "$DATABASE_URL" ]; then
  printf 'DATABASE_URL=%s\n' "$(printf '%s' "$DATABASE_URL" | tr -d '\r\n')" > "$tmp_env"
  docker exec --env-file "$tmp_env" "$DB_CONTAINER" pg_dump -Fc "$DATABASE_URL" > "$tmp_file"
else
  printf 'PGPASSWORD=%s\n' "$(printf '%s' "$PGPASSWORD" | tr -d '\r\n')" > "$tmp_env"
  docker exec --env-file "$tmp_env" "$DB_CONTAINER" pg_dump -U "$PGUSER" -d "$PGDATABASE" -Fc > "$tmp_file"
fi

mv "$tmp_file" "$final_file"
chmod 600 "$final_file"

# Verify archive table of contents over stdin so no temporary dump is written inside the container.
docker exec -i "$DB_CONTAINER" pg_restore --list >/dev/null < "$final_file"

find "$BACKUP_DIR" -type f -name "${PGDATABASE}_*.dump" -mtime +"$RETENTION_DAYS" -delete

echo "Backup created: $final_file"
