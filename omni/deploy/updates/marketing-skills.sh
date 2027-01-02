#!/usr/bin/env bash
# Adds the marketing craft notes to the studio's skills. One new file; nothing else is changed. Safe to run again.
main() {
set -euo pipefail
ROOT=${STUDIO:-/opt/trinity-omni}
[ -d "$ROOT/deploy" ] || { echo "The studio is not on this computer ($(hostname)). Nothing was changed. Run this on the server where the studio is installed."; exit 1; }
cd "$ROOT/deploy"
export COMPOSE_PROGRESS=quiet
URL=https://raw.githubusercontent.com/trinityaistudio88/trinity-internal-style-studio/6a824ab6e5492e023943789b6a75188fa7939b29/omni/library/files/marketing-craft.skill
files=(-f docker-compose.yml); if grep -Eq '^N8N_NETWORK=.+' .env; then files+=(-f docker-compose.n8n.yml); fi
dc() { docker compose --env-file .env "${files[@]}" "$@" < /dev/null; }
start() { dc build --quiet gateway && dc up -d --no-build --wait gateway worker; }
dest="$ROOT/library/files/marketing-craft.skill"
if [ -e "$dest" ]; then echo "The marketing skills are already in."; exit 0; fi
[ -d "$ROOT/library/files" ] || { echo "The studio's skill folder is missing. Nothing was changed."; exit 1; }
t=$(mktemp)
curl -fsSL "$URL" -o "$t"
echo "738823eb1e82311627c93a3c9e16460ba4522717777384d1107580139711dcf6  $t" | sha256sum -c --quiet || { echo "The download does not match. Nothing was changed."; exit 1; }
install -m 644 "$t" "$dest"; rm -f "$t"
if ! start; then rm -f "$dest"; start || true; echo "The studio did not start with the new file, so it was removed."; exit 1; fi
echo "MARKETING SKILLS ARE IN."
}
main "$@"
