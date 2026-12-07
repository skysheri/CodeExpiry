#!/usr/bin/env bash
set -euo pipefail
# Paths are supplied as data, never interpolated into shell code.
fail() { printf '%s\n' 'Invalid workspace input or scan error.' >&2; exit 2; }
workspace="$(realpath -e -- "${GITHUB_WORKSPACE:?}")" || fail
inside() {
  local value="$1" resolved
  [[ -n "$value" && "$value" != /* ]] || fail
  resolved="$(realpath -e -- "$workspace/$value" 2>/dev/null)" || fail
  [[ "$resolved" == "$workspace" || "$resolved" == "$workspace/"* ]] || fail
  printf '%s' "$resolved"
}
root="$(inside "${INPUT_ROOT:?}")" || fail
[[ -d "$root" && "${INPUT_WARNING_DAYS:?}" =~ ^[0-9]+$ && "${INPUT_MAX_RENEWALS:?}" =~ ^[0-9]+$ ]] || fail
status=0
node "${GITHUB_ACTION_PATH:?}/src/cli.js" "$root" --warning-days "$INPUT_WARNING_DAYS" --max-renewals "$INPUT_MAX_RENEWALS" >/dev/null 2>&1 || status=$?
case "$status" in
  0) printf '%s\n' 'No blocking expiration markers.' ;;
  1) printf '%s\n' 'Expired, invalid or over-budget markers found.' >&2 ;;
  *) fail ;;
esac
exit "$status"
