#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${1:-/root/unicorn-final}"
BACKUP_DIR="${APP_DIR}/backups"
TS="$(date +%Y%m%d-%H%M%S)"
ARCHIVE="${BACKUP_DIR}/unicorn-backup-${TS}.tar.gz"

mkdir -p "${BACKUP_DIR}"

tar -czf "${ARCHIVE}" \
  -C "${APP_DIR}" \
  --exclude='./node_modules' \
  --exclude='./logs' \
  --exclude='./backups' \
  --exclude='./.env' \
  .

# keep last 5 backups
ls -1t "${BACKUP_DIR}"/unicorn-backup-*.tar.gz 2>/dev/null | tail -n +6 | xargs -r rm -f

echo "Backup created: ${ARCHIVE}"

# Backup marker for the Revenue Guardian / dead-man heartbeat: written only
# after a successful archive, so its mtime is honest evidence of last backup.
MARKER_FILE="${ZEUS_BACKUP_MARKER_FILE:-${BACKUP_DIR}/.last-backup-marker}"
printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(basename "${ARCHIVE}")" > "${MARKER_FILE}"
echo "Backup marker: ${MARKER_FILE}"
