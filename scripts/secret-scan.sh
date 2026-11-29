#!/usr/bin/env bash
# Fail if the tracked tree looks like it contains secrets or real health data.
# Fixtures must stay synthetic (see the SYNTHETIC header check).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

fail=0

if git rev-parse --is-inside-work-tree >/dev/null 2>&1 && [ -n "$(git rev-parse --verify HEAD 2>/dev/null || true)" ]; then
  files=$(git ls-files)
else
  files=$(find . -type f -not -path './node_modules/*' -not -path './.git/*' -not -path './dist/*' -not -path './coverage/*')
fi

# Patterns for credentials. Do not use real tokens in this repo, including tests.
patterns=(
  'github_pat_'
  'ghp_[A-Za-z0-9]{20,}'
  'GOCSPX-'
  'ya29\.'
  '-----BEGIN (RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----'
  'xox[baprs]-'
  'AIza[0-9A-Za-z_-]{20,}'
  '"refresh_token"[[:space:]]*:[[:space:]]*"1//'
  '"client_secret"[[:space:]]*:[[:space:]]*"GOCSPX'
)

while IFS= read -r f; do
  [ -z "$f" ] && continue
  f="${f#./}"
  [ -f "$f" ] || continue
  case "$f" in
    scripts/secret-scan.sh|README.md) continue ;;
  esac
  for pat in "${patterns[@]}"; do
    if grep -E -I -n -H -- "$pat" "$f" >/dev/null 2>&1; then
      echo "SECRET SCAN FAIL: $f matched /$pat/"
      grep -E -I -n -H -- "$pat" "$f" || true
      fail=1
    fi
  done
done <<< "$files"

# Synthetic fixture marker
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    test/fixtures/*)
      if ! grep -q "SYNTHETIC FIXTURE" "$f"; then
        echo "SECRET SCAN FAIL: $f is missing the SYNTHETIC FIXTURE marker"
        fail=1
      fi
      ;;
  esac
done <<< "$files"

if [ "$fail" -ne 0 ]; then
  echo "secret-scan failed"
  exit 1
fi
echo "secret-scan passed"
