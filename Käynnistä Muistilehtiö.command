#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export SCRATCHPAD_DRIVE_HELPER="${SCRATCHPAD_DRIVE_HELPER:-$root/scripts/drive}"
export SCRATCHPAD_CALENDAR_TOKEN_HELPER="${SCRATCHPAD_CALENDAR_TOKEN_HELPER:-$root/scripts/calendar-token}"
export SCRATCHPAD_CALENDAR_CONNECT_HELPER="${SCRATCHPAD_CALENDAR_CONNECT_HELPER:-$root/scripts/connect-calendar}"
export SCRATCHPAD_ODOO_TEST_HELPER="${SCRATCHPAD_ODOO_TEST_HELPER:-$root/scripts/odoo-test-read}"
export SCRATCHPAD_ODOO_COMMIT_HELPER="${SCRATCHPAD_ODOO_COMMIT_HELPER:-$root/scripts/odoo-test-commit}"
echo "Muistilehtiö http://${SCRATCHPAD_ADDR:-127.0.0.1:18765}"
exec "$root/scratchpad"
