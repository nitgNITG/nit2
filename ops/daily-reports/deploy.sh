#!/usr/bin/env bash
# Copy the daily reports to the NIT server, install them and make a dry run.
# The timer stays off until you turn it on (the last lines printed say how).
#   bash ops/daily-reports/deploy.sh <user>@nitg-eg.com
# Needs SSH to the server and sudo there. Touches only /opt/nit-daily-reports
# and the nit-daily-reports systemd units (see install.sh).
set -euo pipefail

TARGET="${1:?usage: bash ops/daily-reports/deploy.sh <user>@nitg-eg.com}"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STAGE=/tmp/nit-daily-reports-src
# One SSH connection for every step, so a password (if any) is asked once.
SSHO=(-o ControlMaster=auto -o "ControlPath=/tmp/nit-deploy-%r@%h:%p" -o ControlPersist=5m)
FILES=(send-daily-reports.mjs report.mjs clickup.mjs config.json package.json package-lock.json README.md .env.example install.sh)

ssh "${SSHO[@]}" "$TARGET" "rm -rf $STAGE && mkdir -p $STAGE/systemd"
scp "${SSHO[@]}" "${FILES[@]/#/$SRC/}" "$TARGET:$STAGE/"
scp "${SSHO[@]}" "$SRC"/systemd/nit-daily-reports.{service,timer} "$TARGET:$STAGE/systemd/"

ssh -t "${SSHO[@]}" "$TARGET" "set -e
cd $STAGE
npm ci --omit=dev --no-audit --no-fund
sudo bash install.sh
sudo rm -rf /tmp/nit-preview
sudo -u nit-reports bash -c 'cd /opt/nit-daily-reports && node --env-file=.env send-daily-reports.mjs --dry-run --out /tmp/nit-preview'
echo
echo 'Dry run done: the emails are in /tmp/nit-preview on the server (nothing was sent).'
echo 'Send yourself everything as a test:'
echo \"  sudo -u nit-reports bash -c 'cd /opt/nit-daily-reports && node --env-file=.env send-daily-reports.mjs --to ahmed.ncit@gmail.com'\"
echo 'Then switch over (the old PayPoints-only report stops, this one starts at 20:00):'
echo '  sudo systemctl disable --now paypoints-report.timer && sudo systemctl enable --now nit-daily-reports.timer'"
