#!/usr/bin/env bash
# Connects Instagram research. Run it yourself: ssh -t root@<server> "bash /opt/trinity-omni/deploy/connect-instagram.sh"
# The key you paste stays hidden and goes only into deploy/.env. It is used to read public posts, never to post.
set -euo pipefail
cd "$(dirname "$0")"
[ -t 0 ] || { echo "Run this in a terminal (with ssh, add -t)." >&2; exit 1; }
[ -f .env ] || { echo "deploy/.env is missing." >&2; exit 1; }
files=(-f docker-compose.yml); grep -Eq '^N8N_NETWORK=.+' .env && files+=(-f docker-compose.n8n.yml)
export COMPOSE_PROGRESS=quiet
dc() { docker compose --env-file .env "${files[@]}" "$@"; }
save() { local t; t=$(mktemp ./.env.XXXXXX); chmod 600 "$t"; grep -v "^$1=" .env > "$t" || true; printf '%s=%s\n' "$1" "$2" >> "$t"; mv "$t" .env; }
read -rsp "Paste the Instagram access key from Meta (hidden, Enter to stop): " k; echo; k=$(printf '%s' "$k" | tr -d '[:space:]')
[ -n "$k" ] || { echo "Nothing was changed."; exit 0; }
[[ $k =~ ^[A-Za-z0-9_|.-]+$ ]] || { echo "That does not look like a Meta key. Nothing was changed."; exit 1; }
if ! list=$(META_TOKEN="$k" dc exec -T -e META_TOKEN gateway node --disable-warning=ExperimentalWarning src/research.ts find < /dev/null 2>&1); then echo "Meta refused this key: $list"; echo "Nothing was changed."; exit 1; fi
[ -n "$list" ] || { echo "This key sees no Instagram business or creator account linked to a Facebook Page. Nothing was changed."; exit 1; }
mapfile -t rows <<< "$list"; n=1
if [ "${#rows[@]}" -gt 1 ]; then for i in "${!rows[@]}"; do echo "$((i + 1))  @${rows[$i]#* }"; done; read -rp "Which one is yours? Number: " n; fi
[[ $n =~ ^[0-9]+$ ]] && [ "$n" -ge 1 ] && [ "$n" -le "${#rows[@]}" ] || { echo "Not a choice. Nothing was changed."; exit 1; }
row=${rows[$((n - 1))]}; ig=${row%% *}; [[ $ig =~ ^[0-9]+$ ]] || { echo "Unexpected answer from Meta. Nothing was changed."; exit 1; }
save META_TOKEN "$k"; save META_IG_USER "$ig"; dc up -d --no-build --wait gateway < /dev/null
echo "INSTAGRAM IS CONNECTED as @${row#* }. Open Research in the studio and add the accounts to watch."
