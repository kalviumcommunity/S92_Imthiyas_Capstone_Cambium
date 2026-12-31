#!/usr/bin/env bash
# ==============================================================================
# CAMBIUM RESEARCH PLATFORM — VERIFIED DATABASE RESTORATION SCRIPT
# Mandatory SHA-256 verification + safety confirmation for non-local targets
# ==============================================================================
set -eo pipefail

DRY_RUN=false
ALLOW_UNVERIFIED=false
CONFIRM_TARGET=""
BACKUP_FILE=""
for arg in "$@"; do
  case "${arg}" in
    --dry-run|--verify-only) DRY_RUN=true ;;
    --allow-unverified) ALLOW_UNVERIFIED=true ;;
    --confirm-target=*) CONFIRM_TARGET="${arg#--confirm-target=}" ;;
    *) [ -z "${BACKUP_FILE}" ] && BACKUP_FILE="${arg}" ;;
  esac
done

POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
POSTGRES_DB="${POSTGRES_DB:-cambium}"
POSTGRES_USER="${POSTGRES_USER:-postgres}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:?POSTGRES_PASSWORD environment variable must be set}"

if [ -z "${BACKUP_FILE}" ] || [ ! -f "${BACKUP_FILE}" ]; then
  echo "[ERROR] Usage: ./scripts/restore-db.sh <path-to-backup.dump|.sql.gz> [--confirm-target=DB] [--verify-only]" >&2
  exit 1
fi

CHECKSUM_FILE="${BACKUP_FILE}.sha256"
if [ -f "${CHECKSUM_FILE}" ]; then
  EXPECTED_HASH=$(awk '{print $1}' "${CHECKSUM_FILE}")
  if command -v sha256sum >/dev/null 2>&1; then
    ACTUAL_HASH=$(sha256sum "${BACKUP_FILE}" | awk '{print $1}')
  else
    ACTUAL_HASH=$(shasum -a 256 "${BACKUP_FILE}" | awk '{print $1}')
  fi
  if [ "${EXPECTED_HASH}" != "${ACTUAL_HASH}" ]; then
    echo "[ERROR] SHA-256 checksum mismatch! Archive corrupted or tampered." >&2
    exit 1
  fi
elif [ "${ALLOW_UNVERIFIED}" != "true" ]; then
  echo "[ERROR] Missing ${CHECKSUM_FILE}. Refusing unverified restore (pass --allow-unverified for local dev)." >&2
  exit 1
fi

if [ "${DRY_RUN}" = "true" ]; then
  case "${BACKUP_FILE}" in
    *.dump) pg_restore --list "${BACKUP_FILE}" >/dev/null ;;
    *.sql.gz) gunzip -t "${BACKUP_FILE}" ;;
  esac
  echo "[OK] Archive verified (no database modified)."
  exit 0
fi

if [ "${NODE_ENV:-}" = "production" ] || { [ "${POSTGRES_HOST}" != "localhost" ] && [ "${POSTGRES_HOST}" != "127.0.0.1" ]; }; then
  if [ "${CONFIRM_TARGET}" != "${POSTGRES_DB}" ]; then
    echo "[ERROR] Production or non-local restore requires --confirm-target=${POSTGRES_DB}" >&2
    exit 1
  fi
fi

export PGPASSWORD="${POSTGRES_PASSWORD}"
if [ "${NODE_ENV:-}" = "production" ]; then
  export PGSSLMODE="verify-full"
else
  export PGSSLMODE="${PGSSLMODE:-verify-full}"
fi
case "${BACKUP_FILE}" in
  *.dump)
    pg_restore --single-transaction --exit-on-error --no-owner --no-privileges \
      --clean --if-exists -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" \
      -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" "${BACKUP_FILE}"
    ;;
  *.sql.gz)
    gunzip -c "${BACKUP_FILE}" | psql --single-transaction -v ON_ERROR_STOP=1 \
      -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"
    ;;
  *)
    echo "[ERROR] Unsupported archive extension: ${BACKUP_FILE}" >&2
    exit 1
    ;;
esac
echo "[OK] Database restored from ${BACKUP_FILE}"
exit 0
