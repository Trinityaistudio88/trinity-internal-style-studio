#!/usr/bin/env bash
# Copies the TRI workflows into the n8n on this server and gives n8n the studio's limited key. Every schedule stays off.
# Only "TRI Shared: Studio connection" is switched on, because n8n refuses to call a workflow that is off. It cannot start by itself.
# Run on the server after the studio is up with docker-compose.n8n.yml: ./n8n-install.sh <n8n container, default trinity-n8n>
# Safe to run again: it updates the same workflows. It replaces changes made to them in n8n and switches their schedules off.
set -euo pipefail
cd "$(dirname "$0")"
n8n="${1:-trinity-n8n}"
gateway=$(docker compose --env-file .env -f docker-compose.yml -f docker-compose.n8n.yml ps -q gateway)
[ -n "$gateway" ] || { echo "The studio is not running." >&2; exit 1; }
docker exec "$n8n" node -e "fetch('http://omni-gateway:8787/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" || { echo "$n8n cannot reach the studio. Nothing was changed." >&2; exit 1; }
work="/tmp/tri-install-$$"
clean() { docker exec "$gateway" rm -rf "$work" || true; docker exec "$n8n" rm -rf "$work" || true; }
trap clean EXIT
# The key goes from the studio's container to n8n's container and is never shown or kept on the server's disk.
docker exec "$gateway" mkdir -m 700 "$work"; docker exec "$n8n" mkdir -m 700 "$work"
tar -C ../n8n -cf - . | docker exec -i "$gateway" tar --no-same-owner -C "$work" -xf -
docker exec "$gateway" node --disable-warning=ExperimentalWarning "$work/install.ts" "$work/ready"
for f in credentials workflows; do docker exec "$gateway" cat "$work/ready/$f.json" | docker exec -i "$n8n" sh -c "umask 077; cat > $work/$f.json"; done
cli() { docker exec "$n8n" n8n "$@" 2>&1 | grep -v telemetry | grep -E "^(Successfully|Publishing|An error|Error|[0-9A-Za-z]{16}$)" || true; }
cli import:credentials --input="$work/credentials.json"
cli import:workflow --input="$work/workflows.json"
cli publish:workflow --id=1MvFhtdge8tXd1h6
[ "$(docker exec "$n8n" n8n list:workflow 2>/dev/null | grep -c "|TRI")" = 25 ] || { echo "Not every workflow arrived. Look in n8n." >&2; exit 1; }
echo "Switched on now:"; docker exec "$n8n" n8n list:workflow --active=true 2>/dev/null | grep "|"
