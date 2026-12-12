# NIT daily reports (ClickUp task P10)

Every day at **20:00 Cairo time** the NIT server reads ClickUp and sends:

- **to each project's manager**: the project report (status, tasks, what changed in the
  last 24 hours, who updated their task status, risks, what's needed tomorrow);
- **to each employee with work**: one personal email with all their projects
  (✅ done in the last 24h, ⏳ still open, 📅 needed tomorrow). It opens with
  whether they updated their tasks' status today (counted: a task moved to
  in progress / blocked / in review / ready to deploy; done is the manager's).

A **project = a Folder in Team Space**. A new Folder is picked up on its own.
Spec: `pm/daily-reports-spec.md` in nit2. This replaces the PayPoints-only
report (`paypoints-report`, PP-F5).

## Five lines of how-to (`config.json`)

1. **Add a project:** create its Folder in Team Space. Nothing else, unless it needs a name, `pm`, `deadline`, `tag` or `github_repo` under `projects.<folder id>`.
2. **Leave a project out:** add its folder id to `exclude_folders` (or `"paused": true` under `projects.<id>`).
3. **Stop someone's personal email:** `"personal_email": false` under `people.<ClickUp user id>` (also leaves them out of the status-update lines).
4. **Show a nicer name:** `people.<id>.name`.
5. **After any change:** copy `config.json` to `/opt/nit-daily-reports/` (or rerun `install.sh`). No restart needed.

## On the server

- Folder `/opt/nit-daily-reports`, system user `nit-reports`, no login.
- Secrets in `/opt/nit-daily-reports/.env` (`chmod 600`): `CLICKUP_TOKEN`, `MAIL_*`, optional `GITHUB_TOKEN`. Never committed.
- `state/` keeps each day's task statuses (7 days) and the no-update streaks. Only a full real run writes it.
- **Gmail port 465 is blocked on this server; use 587.**

Install or update, from any machine with SSH to the server: `bash ops/daily-reports/deploy.sh <user>@nitg-eg.com`. It copies the files, runs `npm ci --omit=dev` and `sudo bash install.sh`, then a dry run. It leaves the timer off. The first install starts `.env` from the PayPoints report's one (same Gmail and token).

```bash
# Look at every email without sending
sudo -u nit-reports bash -c 'cd /opt/nit-daily-reports && node --env-file=.env send-daily-reports.mjs --dry-run --out /tmp/nit-preview'

# Send only one person's emails, or send everything to one test address
sudo -u nit-reports bash -c 'cd /opt/nit-daily-reports && node --env-file=.env send-daily-reports.mjs --only someone@example.com'
sudo -u nit-reports bash -c 'cd /opt/nit-daily-reports && node --env-file=.env send-daily-reports.mjs --to someone@example.com'

# Run it as the timer does, and read the log
systemctl start nit-daily-reports.service
journalctl -u nit-daily-reports -n 80

# When it runs next / stop it
systemctl list-timers | grep nit-daily
systemctl disable --now nit-daily-reports.timer
```

## When something fails

- ClickUp can't be read: one email «التقارير فشلت: <السبب>» to the default managers, nothing to the employees.
- One email fails: the others still go; the failed ones are tried once more after 5 minutes, then the run exits 1.
- No statuses from yesterday (first run): ClickUp's time-in-status is used; if that is off too, the status-update part says it isn't available today.

Tests: `tests/dailyReports.test.ts` in nit2 (`npm test`).
