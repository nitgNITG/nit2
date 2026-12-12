#!/usr/bin/env bash
# Install or update the NIT daily reports on the NIT server.
#   sudo bash install.sh        (run from a folder holding these files and node_modules)
#
# Creates the system user nit-reports, copies the code and config.json to
# /opt/nit-daily-reports, keeps an existing .env and state/, installs the
# systemd service and timer and reloads systemd. It does NOT turn the timer on:
# do that after the dry run is approved (see README). The first time, .env is
# started from the PayPoints report's .env (same Gmail and token) when there is one.
# Touches nothing else (no nginx, no website, no other service).
set -euo pipefail

APP=/opt/nit-daily-reports
USER_NAME=nit-reports
OLD_ENV=/opt/paypoints-daily-report/.env
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }
[ -d "$SRC/node_modules/nodemailer" ] || { echo "node_modules missing: run npm ci --omit=dev in $SRC first." >&2; exit 1; }

if ! id "$USER_NAME" >/dev/null 2>&1; then
  useradd --system --user-group --home "$APP" --no-create-home --shell /usr/sbin/nologin "$USER_NAME"
  echo "Created user $USER_NAME"
fi

mkdir -p "$APP" "$APP/state"
for f in send-daily-reports.mjs report.mjs clickup.mjs config.json package.json package-lock.json README.md .env.example; do
  install -m 644 "$SRC/$f" "$APP/$f"
done
rm -rf "$APP/node_modules"
cp -a "$SRC/node_modules" "$APP/node_modules"

if [ ! -f "$APP/.env" ]; then
  if [ -f "$SRC/.env" ]; then
    cp "$SRC/.env" "$APP/.env"
  elif [ -f "$OLD_ENV" ]; then
    grep -E '^(CLICKUP_TOKEN|MAIL_HOST|MAIL_PORT|MAIL_USER|MAIL_PASS|GITHUB_TOKEN)=' "$OLD_ENV" > "$APP/.env" || true
    # Same Gmail account, new sender name.
    user="$(grep -E '^MAIL_USER=' "$OLD_ENV" | cut -d= -f2- | tr -d '"' || true)"
    echo "MAIL_FROM=\"NIT Reports <${user}>\"" >> "$APP/.env"
    echo "Started $APP/.env from $OLD_ENV. Check that CLICKUP_TOKEN sees every project (Ahmed's token is safest)."
  else
    cp "$APP/.env.example" "$APP/.env"
    echo "Started $APP/.env: fill CLICKUP_TOKEN and MAIL_*."
  fi
else
  echo "Kept the existing $APP/.env"
fi
chown -R "$USER_NAME:$USER_NAME" "$APP"
chmod 750 "$APP"
chmod 600 "$APP/.env"

install -m 644 "$SRC/systemd/nit-daily-reports.service" /etc/systemd/system/nit-daily-reports.service
install -m 644 "$SRC/systemd/nit-daily-reports.timer" /etc/systemd/system/nit-daily-reports.timer
systemctl daemon-reload

echo
echo "Installed in $APP. Next:"
echo "  1. sudo -u $USER_NAME bash -c 'cd $APP && node --env-file=.env send-daily-reports.mjs --dry-run --out /tmp/nit-preview'"
echo "  2. after approval: sudo systemctl disable --now paypoints-report.timer   (it is replaced by this)"
echo "                     sudo systemctl enable --now nit-daily-reports.timer"
