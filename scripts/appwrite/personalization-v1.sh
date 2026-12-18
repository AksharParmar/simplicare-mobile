#!/usr/bin/env bash
# Adds the personalization fields to the `medications` collection and makes
# `dosage` optional (supplements can leave the amount blank). Every change is
# additive or loosens a rule, so builds already in users' hands keep working.
#
# Run this BEFORE shipping an app build that sends these fields: Appwrite
# rejects writes containing attributes it doesn't know.
#
#   scripts/appwrite/personalization-v1.sh          # apply
#   scripts/appwrite/personalization-v1.sh --dry    # print the commands only
set -euo pipefail
cd "$(dirname "$0")/../.."

env_val() { grep "^$1=" .env.local | cut -d= -f2- | tr -d '"\r '; }
DB=$(env_val EXPO_PUBLIC_APPWRITE_DB_ID)
COL=$(env_val EXPO_PUBLIC_APPWRITE_MEDS_COLLECTION_ID)
[[ -n "$DB" && -n "$COL" ]] || { echo "Missing DB / meds collection IDs in .env.local" >&2; exit 1; }

DRY=${1:-}
run() {
  echo "+ appwrite databases $*"
  [[ "$DRY" == "--dry" ]] && return 0
  # Re-running is safe: an attribute that already exists is reported and skipped.
  if ! out=$(appwrite databases "$@" --database-id "$DB" --collection-id "$COL" 2>&1); then
    if grep -qi "already exists" <<<"$out"; then echo "  (already exists, skipped)"; else echo "$out" >&2; exit 1; fi
  fi
}

run create-enum-attribute    --key kind      --elements medication supplement --required false
run create-boolean-attribute --key asNeeded  --required false
run create-string-attribute  --key endDate   --size 10 --required false
run create-integer-attribute --key weekdays  --min 0 --max 6 --required false --array true
run create-boolean-attribute --key followUp  --required false
# Sent by the app since the per-med reminder toggle, but never added to the
# collection, so any cloud save that set it was rejected.
run create-boolean-attribute --key notify    --required false
run update-string-attribute  --key dosage    --required false --xdefault ""

echo "Done. Attributes build in the background; check they show 'available':"
echo "  appwrite databases list-attributes --database-id $DB --collection-id $COL"
