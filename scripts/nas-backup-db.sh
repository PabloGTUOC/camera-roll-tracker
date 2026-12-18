#!/usr/bin/env bash
set -euo pipefail
umask 077

CONTAINER="${CONTAINER:-camera-roll-db}"
DB_NAME="${DB_NAME:-camera_roll_tracker}"
PRIMARY_DIR="${PRIMARY_DIR:-/srv/dev-disk-by-uuid-cccff270-64d8-4abd-bd78-a4bfdea7493b/docker-data/camera-roll-tracker/backups}"
SECONDARY_MOUNT="${SECONDARY_MOUNT:-/srv/remotemount/MyCloudNAS}"
SECONDARY_DIR="${SECONDARY_DIR:-$SECONDARY_MOUNT/camera-roll-tracker-backups}"
KEEP="${KEEP:-12}"
LOG_FILE="${LOG_FILE:-/var/log/camera-roll-backup.log}"
COPY_TIMEOUT="${COPY_TIMEOUT:-120}"
LOCK_FILE="${LOCK_FILE:-/run/camera-roll-backup.lock}"

DRY_RUN=0

usage() {
  cat <<EOF
Usage: $(basename "$0") [--help] [--dry-run]

Weekly MySQL backup for $DB_NAME in container $CONTAINER.

Options:
  --dry-run   Run dump and verification to a temporary file, print what would
              be kept/deleted in each directory, remove temp file, and exit.
  --help      Show this help message and exit.
EOF
}

for arg in "$@"; do
  case "$arg" in
    --help)
      usage
      exit 0
      ;;
    --dry-run)
      DRY_RUN=1
      ;;
    *)
      echo "Unknown option: $arg" >&2
      usage >&2
      exit 1
      ;;
  esac
done

ERRORS=()

log() {
  if [[ "$DRY_RUN" -eq 1 ]]; then
    return 0
  fi
  local ts
  ts="$(date '+%Y-%m-%d %H:%M:%S')"
  printf '[%s] %s\n' "$ts" "$1" >> "$LOG_FILE"
}

trim_log() {
  if [[ "$DRY_RUN" -eq 1 ]] || [[ ! -f "$LOG_FILE" ]]; then
    return 0
  fi
  local size
  size="$(wc -c < "$LOG_FILE")"
  if [[ "$size" -gt 1048576 ]]; then
    tail -n 500 "$LOG_FILE" > "${LOG_FILE}.tmp"
    mv "${LOG_FILE}.tmp" "$LOG_FILE"
  fi
}

record_error() {
  local msg="$1"
  ERRORS+=("$msg")
  log "ERROR: $msg"
}

list_matching_backups() {
  local dir="$1"
  local timeout_secs="${2:-0}"
  if [[ "$timeout_secs" -gt 0 ]]; then
    timeout "$timeout_secs" test -d "$dir" || return $?
    timeout "$timeout_secs" find "$dir" -maxdepth 1 -type f -regextype posix-extended \
      -regex ".*/${DB_NAME}-[0-9]{8}-[0-9]{6}\.sql\.gz" | sort
  else
    [[ -d "$dir" ]] || return 0
    find "$dir" -maxdepth 1 -type f -regextype posix-extended \
      -regex ".*/${DB_NAME}-[0-9]{8}-[0-9]{6}\.sql\.gz" | sort
  fi
}

rotate_dir() {
  local dir="$1"
  local timeout_secs="${2:-0}"
  local listing
  if ! listing="$(list_matching_backups "$dir" "$timeout_secs")"; then
    return 1
  fi

  local files=()
  while IFS= read -r line; do
    [[ -n "$line" ]] && files+=("$line")
  done <<< "$listing"

  local count="${#files[@]}"
  if [[ "$count" -gt "$KEEP" ]]; then
    local to_delete=$((count - KEEP))
    local i
    for ((i = 0; i < to_delete; i++)); do
      if [[ "$timeout_secs" -gt 0 ]]; then
        timeout "$timeout_secs" rm -f "${files[$i]}" || return 1
      else
        rm -f "${files[$i]}"
      fi
      log "Rotated out old backup: ${files[$i]}"
    done
  fi

  if [[ "$timeout_secs" -gt 0 ]]; then
    timeout "$timeout_secs" find "$dir" -maxdepth 1 -type f -name ".${DB_NAME}-*.tmp" -mtime +1 -delete 2>/dev/null || return 1
  else
    find "$dir" -maxdepth 1 -type f -name ".${DB_NAME}-*.tmp" -mtime +1 -delete 2>/dev/null || true
  fi
}

preview_rotation() {
  local label="$1"
  local dir="$2"
  local new_name="$3"
  local timeout_secs="${4:-0}"

  echo "[$label] $dir"
  if [[ "$timeout_secs" -gt 0 ]]; then
    if ! timeout "$timeout_secs" test -d "$dir" 2>/dev/null; then
      echo "  Directory does not exist yet (or timed out); would create and keep $new_name"
      return 0
    fi
  elif [[ ! -d "$dir" ]]; then
    echo "  Directory does not exist yet; would create and keep $new_name"
    return 0
  fi

  local listing
  if ! listing="$(list_matching_backups "$dir" "$timeout_secs" 2>/dev/null)"; then
    echo "  Timed out listing backups in $dir"
    return 0
  fi

  local files=()
  while IFS= read -r line; do
    [[ -n "$line" ]] && files+=("$line")
  done <<< "$listing"
  files+=("$dir/$new_name")

  # Re-sort with the simulated new file
  local sorted=()
  while IFS= read -r line; do
    [[ -n "$line" ]] && sorted+=("$line")
  done < <(printf '%s\n' "${files[@]}" | sort)

  local count="${#sorted[@]}"
  local delete_count=0
  if [[ "$count" -gt "$KEEP" ]]; then
    delete_count=$((count - KEEP))
  fi

  local i
  for ((i = 0; i < count; i++)); do
    if [[ "$i" -lt "$delete_count" ]]; then
      echo "  DELETE: ${sorted[$i]}"
    else
      echo "  KEEP:   ${sorted[$i]}"
    fi
  done
}

if [[ "$DRY_RUN" -eq 0 ]]; then
  mkdir -p "$(dirname "$LOG_FILE")"
  trim_log
fi

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  log "ERROR: Another backup instance is already running."
  echo "Backup failed: another instance is already running." >&2
  exit 1
fi

TS="$(date +%Y%m%d-%H%M%S)"
FILENAME="${DB_NAME}-${TS}.sql.gz"
DUMP_ERR="$(mktemp)"

cleanup() {
  rm -f "$DUMP_ERR"
  if [[ "$DRY_RUN" -eq 1 ]] && [[ -n "${TMP_FILE:-}" ]]; then
    rm -f "$TMP_FILE"
  fi
}
trap cleanup EXIT

if [[ "$DRY_RUN" -eq 1 ]]; then
  TMP_FILE="$(mktemp "/tmp/.${DB_NAME}-${TS}.XXXXXX.sql.gz.tmp")"
else
  mkdir -p "$PRIMARY_DIR"
  chmod 700 "$PRIMARY_DIR"
  TMP_FILE="$PRIMARY_DIR/.${FILENAME}.tmp"
  log "Starting backup of $DB_NAME from $CONTAINER."
fi

# Dump and compress
PRIMARY_OK=1
if ! docker exec "$CONTAINER" sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --databases "$1"' _ "$DB_NAME" 2>"$DUMP_ERR" | gzip -9 > "$TMP_FILE"; then
  err_detail="$(tr '\n' ' ' < "$DUMP_ERR" | sed 's/[[:space:]]\+/ /g')"
  rm -f "$TMP_FILE"
  record_error "mysqldump failed${err_detail:+: $err_detail}"
  PRIMARY_OK=0
fi

# Verify gzip integrity and mysqldump footer
if [[ "$PRIMARY_OK" -eq 1 ]]; then
  if ! gzip -t "$TMP_FILE" 2>"$DUMP_ERR"; then
    err_detail="$(tr '\n' ' ' < "$DUMP_ERR" | sed 's/[[:space:]]\+/ /g')"
    rm -f "$TMP_FILE"
    record_error "gzip verification failed${err_detail:+: $err_detail}"
    PRIMARY_OK=0
  fi
fi

if [[ "$PRIMARY_OK" -eq 1 ]]; then
  last_line="$(gzip -dc "$TMP_FILE" | tail -n 1 || true)"
  if [[ "$last_line" != *"-- Dump completed"* ]]; then
    rm -f "$TMP_FILE"
    record_error "Dump verification failed: missing '-- Dump completed' footer"
    PRIMARY_OK=0
  fi
fi

if [[ "$DRY_RUN" -eq 1 ]]; then
  if [[ "$PRIMARY_OK" -eq 0 ]]; then
    printf 'Dry-run failed:\n' >&2
    printf ' - %s\n' "${ERRORS[@]}" >&2
    exit 1
  fi
  echo "Dry-run dump and verification succeeded ($(wc -c < "$TMP_FILE" | tr -d ' ') bytes)."
  preview_rotation "Primary" "$PRIMARY_DIR" "$FILENAME"
  if timeout 10 mountpoint -q "$SECONDARY_MOUNT"; then
    preview_rotation "Secondary" "$SECONDARY_DIR" "$FILENAME" "$COPY_TIMEOUT"
  else
    echo "[Secondary] $SECONDARY_MOUNT is not mounted (or timed out); secondary copy would be skipped."
  fi
  exit 0
fi

if [[ "$PRIMARY_OK" -eq 1 ]]; then
  FINAL_FILE="$PRIMARY_DIR/$FILENAME"
  mv "$TMP_FILE" "$FINAL_FILE"
  chmod 600 "$FINAL_FILE"
  file_size="$(wc -c < "$FINAL_FILE" | tr -d ' ')"
  log "Primary backup saved: $FINAL_FILE (${file_size} bytes)."
  rotate_dir "$PRIMARY_DIR"

  # Secondary copy
  if timeout 10 mountpoint -q "$SECONDARY_MOUNT"; then
    SEC_TMP="$SECONDARY_DIR/.${FILENAME}.tmp"
    SEC_FINAL="$SECONDARY_DIR/$FILENAME"
    if timeout "$COPY_TIMEOUT" mkdir -p "$SECONDARY_DIR" 2>"$DUMP_ERR" \
      && timeout "$COPY_TIMEOUT" cp "$FINAL_FILE" "$SEC_TMP" 2>"$DUMP_ERR" \
      && timeout "$COPY_TIMEOUT" mv "$SEC_TMP" "$SEC_FINAL" 2>"$DUMP_ERR"; then
      timeout "$COPY_TIMEOUT" chmod 600 "$SEC_FINAL" 2>/dev/null || true
      log "Secondary backup saved: $SEC_FINAL."
      if ! rotate_dir "$SECONDARY_DIR" "$COPY_TIMEOUT"; then
        record_error "Secondary rotation in $SECONDARY_DIR failed or timed out"
      fi
    else
      err_detail="$(tr '\n' ' ' < "$DUMP_ERR" | sed 's/[[:space:]]\+/ /g')"
      timeout "$COPY_TIMEOUT" rm -f "$SEC_TMP" 2>/dev/null || true
      record_error "Secondary copy to $SECONDARY_DIR failed${err_detail:+: $err_detail}"
    fi
  else
    record_error "Secondary mount $SECONDARY_MOUNT is not mounted (or timed out)"
  fi
fi

trim_log

if [[ "${#ERRORS[@]}" -gt 0 ]]; then
  printf 'Camera Roll Tracker backup completed with errors:\n' >&2
  printf ' - %s\n' "${ERRORS[@]}" >&2
  exit 1
fi

exit 0
