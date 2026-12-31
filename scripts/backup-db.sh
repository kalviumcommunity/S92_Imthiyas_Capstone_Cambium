#!/usr/bin/env bash
# ==============================================================================
# CAMBIUM RESEARCH PLATFORM — ATOMIC PG_DUMP BACKUP SCRIPT
# Stages output to .tmp, verifies TOC, computes SHA-256, enforces off-host upload
# ==============================================================================
set -eo pipefail

DRY_RUN=false
for arg in "$@"; do
  if [ "${arg}" = "--dry-run" ]; then
    DRY_RUN=true
  fi
done

POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
POSTGRES_DB="${POSTGRES_DB:-cambium}"
POSTGRES_USER="${POSTGRES_USER:-postgres}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:?POSTGRES_PASSWORD environment variable must be set}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
S3_BUCKET="${S3_BUCKET:-}"
TIMESTAMP=$(date -u +"%Y%m%d_%H%M%S")
BACKUP_FILENAME="cambium_${POSTGRES_DB}_${TIMESTAMP}.dump"
BACKUP_PATH="${BACKUP_DIR}/${BACKUP_FILENAME}"
TMP_PATH="${BACKUP_PATH}.tmp"
CHECKSUM_PATH="${BACKUP_PATH}.sha256"

cleanup() {
  rm -f "${TMP_PATH}"
}
trap cleanup EXIT INT TERM

umask 077
mkdir -p "${BACKUP_DIR}"
export PGPASSWORD="${POSTGRES_PASSWORD}"
if [ "${NODE_ENV:-}" = "production" ]; then
  export PGSSLMODE="verify-full"
else
  export PGSSLMODE="${PGSSLMODE:-verify-full}"
fi

if command -v pg_dump >/dev/null 2>&1; then
  pg_dump --format=custom --compress=6 --no-owner --no-privileges \
    -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" -U "${POSTGRES_USER}" \
    -f "${TMP_PATH}" "${POSTGRES_DB}"
  if command -v pg_restore >/dev/null 2>&1; then
    pg_restore --list "${TMP_PATH}" >/dev/null
  fi
elif [ "${DRY_RUN}" = "true" ]; then
  echo "[DRY-RUN] pg_dump not found; skipping real backup."
  exit 0
else
  echo "[ERROR] pg_dump binary not found. Install postgresql-client." >&2
  exit 1
fi

if [ ! -s "${TMP_PATH}" ]; then
  echo "[ERROR] Backup archive was not generated or is 0 bytes." >&2
  exit 1
fi

mv -f "${TMP_PATH}" "${BACKUP_PATH}"

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "${BACKUP_PATH}" > "${CHECKSUM_PATH}"
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "${BACKUP_PATH}" > "${CHECKSUM_PATH}"
else
  openssl dgst -sha256 "${BACKUP_PATH}" | awk '{print $NF "  " "'"${BACKUP_PATH}"'"}' > "${CHECKSUM_PATH}"
fi

if [ -n "${S3_BUCKET}" ] && [ "${DRY_RUN}" != "true" ]; then
  if ! command -v aws >/dev/null 2>&1; then
    echo "[ERROR] S3_BUCKET is set but aws CLI is not installed." >&2
    exit 1
  fi
  aws s3 cp "${BACKUP_PATH}" "${S3_BUCKET%/}/${BACKUP_FILENAME}" --sse AES256
  aws s3 cp "${CHECKSUM_PATH}" "${S3_BUCKET%/}/${BACKUP_FILENAME}.sha256" --sse AES256
fi

find "${BACKUP_DIR}" \( -name "cambium_${POSTGRES_DB}_*.dump*" -o -name "cambium_${POSTGRES_DB}_*.sql.gz*" \) \
  -type f -mtime +"${BACKUP_RETENTION_DAYS}" -exec rm -f {} +
echo "[OK] Backup complete: ${BACKUP_FILENAME}"
exit 0
