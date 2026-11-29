#!/usr/bin/env bash
# 6 PM IST: today's post to KiraayaSense's own social accounts (lib/social).
# Installed as a cron job (12:30 UTC) by deploy/deploy.sh; safe to run by hand.
# Add "dry" as the first argument to see what would be posted without posting.
set -euo pipefail
APP_DIR=/home/kiraaya/app
SECRET=$(grep -E '^CRON_SECRET=' "$APP_DIR/.env" | head -1 | cut -d= -f2- | tr -d '"')
Q=""; [ "${1:-}" = "dry" ] && Q="?dry=1"
echo "$(date -u +%FT%TZ) $(curl -fsS -m 300 -X POST -H "Authorization: Bearer $SECRET" "http://127.0.0.1:3000/api/cron/social-post$Q")"
