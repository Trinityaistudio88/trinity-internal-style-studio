#!/usr/bin/env bash
# Connects the paid AI services the owner allowed. Run it yourself: ssh -t root@<server> "bash /opt/trinity-omni/deploy/connect-ai.sh"
# Keys stay hidden and go only into deploy/.env. Checking a key is free. Press Enter to skip a service. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")"
[ -t 0 ] || { echo "Run this in a terminal (with ssh, add -t)." >&2; exit 1; }
[ -f .env ] || { echo "deploy/.env is missing." >&2; exit 1; }
files=(-f docker-compose.yml); if grep -Eq '^N8N_NETWORK=.+' .env; then files+=(-f docker-compose.n8n.yml); fi
export COMPOSE_PROGRESS=quiet
dc() { docker compose --env-file .env "${files[@]}" "$@"; }
save() { local t; t=$(mktemp ./.env.XXXXXX); chmod 600 "$t"; grep -v "^$1=" .env > "$t" || true; printf '%s=%s\n' "$1" "$2" >> "$t"; mv "$t" .env; }
key() { # name: asks for a key without showing it
  k=""; read -rsp "$1 key (hidden, Enter to skip): " k; echo; k=$(printf '%s' "$k" | tr -d '[:space:]')
  [ -n "$k" ] || { echo "Skipped."; return 1; }
  [[ $k =~ ^[A-Za-z0-9_.:/+=-]+$ ]] || { echo "That does not look like a key. Nothing was saved."; return 1; }
}
check() { KEY="$k" BASE="${base:-}" dc exec -T -e KEY -e BASE gateway node --disable-warning=ExperimentalWarning src/budget.ts check "$1" < /dev/null 2>&1; }
new=""
echo; echo "1 of 4  LTX video"
if key LTX; then if out=$(check ltx-video); then save LTX_API_KEY "$k"; new=1; echo "LTX accepts the key."; else echo "Not saved. $out"; fi; fi
echo; echo "2 of 4  Gemini pictures"
if key Gemini; then if out=$(check gemini-api); then save GEMINI_API_KEY "$k"; new=1; echo "Gemini accepts the key."; else echo "Not saved. $out"; fi; fi
text() { # title, provider, setting prefix, address
  local list
  key "$1" || return 0
  base=$4; if ! list=$(check "$2"); then echo "Not saved. $list"; return 0; fi
  # The manager chooses the model by itself, so an earlier single choice is cleared.
  save "$3_API_KEY" "$k"; save "$3_BASE_URL" "$base"; for x in MODEL PRICE_IN PRICE_OUT; do save "$3_$x" ""; done
  new=1; echo "$1 accepts the key. The AI Manager picks the model for each job."
}
echo; echo "3 of 4  RelayModels"; text RelayModels relaymodels RELAY https://api.relaymodels.com/v1
echo; echo "4 of 4  Neokens"; text Neokens neokens NEOKENS https://api.v2.neokens.com/v1
echo
[ -n "$new" ] || echo "No new key. Starting with the keys saved before."
dc up -d --no-build --wait gateway < /dev/null
echo "CONNECTED. Open More, then AI Manager, in the studio."
