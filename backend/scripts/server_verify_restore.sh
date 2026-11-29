#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/var/backups/padel_companion}"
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

if [ -z "$PGDATABASE" ] && [ -n "$DATABASE_URL" ]; then
  PGDATABASE="$(printf '%s' "$DATABASE_URL" | sed -n 's#^.*/\([^/?]*\).*$#\1#p')"
fi

if [ -z "$PGDATABASE" ]; then
  echo "PGDATABASE or DATABASE_URL is required" >&2
  exit 1
fi

case "$PGDATABASE" in
  ''|*[!A-Za-z0-9_.-]*)
    echo "Invalid PGDATABASE name: $PGDATABASE" >&2
    exit 1
    ;;
esac

latest_backup="$(find "$BACKUP_DIR" -type f -name "${PGDATABASE}_*.dump" | sort | tail -n 1)"

if [ -z "${latest_backup:-}" ]; then
  echo "No backup found in $BACKUP_DIR" >&2
  exit 1
fi

docker exec -i "$DB_CONTAINER" pg_restore --list >/dev/null < "$latest_backup"

echo "Restore verification passed: $latest_backup"
