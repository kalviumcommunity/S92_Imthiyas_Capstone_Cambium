#!/usr/bin/env bash
# ==============================================================================
# CAMBIUM RESEARCH PLATFORM — DAILY AUTOMATED BACKUP CRON JOB
# Uses flock overlap prevention and optional failure webhook notification.
# ==============================================================================
set -eo pipefail

APP_DIR="${CAMBIUM_DIR:-/var/www/cambium}"
LOG_FILE="${BACKUP_LOG_FILE:-/var/log/cambium-backup.log}"
LOCK_FILE="${BACKUP_LOCK_FILE:-/tmp/cambium-backup.lock}"

notify_failure() {
  local exit_code=$?
  local msg="[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Backup FAILED (exit ${exit_code})."
  echo "${msg}" >> "${LOG_FILE}"
  if [ -n "${BACKUP_ALERT_WEBHOOK_URL:-}" ] && command -v curl >/dev/null 2>&1; then
    curl -fsS -X POST -H "Content-Type: application/json" \
      -d "{\"event\":\"cambium_backup_failed\",\"exitCode\":${exit_code}}" \
      "${BACKUP_ALERT_WEBHOOK_URL}" >/dev/null 2>&1 || true
  fi
  exit "${exit_code}"
}
trap notify_failure ERR

if command -v flock >/dev/null 2>&1; then
  exec 9>"${LOCK_FILE}"
  if ! flock -n 9; then
    echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Previous backup still running; skipping overlap." >> "${LOG_FILE}"
    exit 0
  fi
fi

echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Starting Cambium daily automated database backup..." >> "${LOG_FILE}"
cd "${APP_DIR}"
node scripts/backup-db.mjs >> "${LOG_FILE}" 2>&1
echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Backup completed cleanly." >> "${LOG_FILE}"
