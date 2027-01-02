#!/usr/bin/env bash
# Connects the owner's accounts. Run it yourself, in a terminal on the server or with: ssh -t root@<server> <this file>
# Keys you type stay hidden and go only into deploy/.env. Press Enter to skip a step. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")"
[ -t 0 ] || { echo "Run this in a terminal (with ssh, add -t)." >&2; exit 1; }
[ -f .env ] || { echo "deploy/.env is missing." >&2; exit 1; }
files=(-f docker-compose.yml); grep -Eq '^N8N_NETWORK=.+' .env && files+=(-f docker-compose.n8n.yml)
export COMPOSE_PROGRESS=quiet
dc() { docker compose --env-file .env "${files[@]}" "$@"; }
save() { # name, value: replaces one line of .env and keeps the rest
  local t; t=$(mktemp ./.env.XXXXXX); chmod 600 "$t"
  grep -v "^$1=" .env > "$t" || true
  printf '%s=%s\n' "$1" "$2" >> "$t"; mv "$t" .env
}
ask() { local v; read -rsp "$1" v; echo >&2; printf '%s' "$v" | tr -d '[:space:]'; }
confirm() { # provider, evidence: marks a sign-in as checked, as the owner
  dc exec -T -e P="$1" -e E="$2" gateway node -e "fetch('http://127.0.0.1:8787/api/providers/verify',{method:'POST',headers:{authorization:'Bearer '+process.env.TRI_OWNER_TOKEN,'content-type':'application/json'},body:JSON.stringify({provider:process.env.P,evidence:process.env.E})}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
}

echo; echo "1 of 5  Claude"
read -rp "Sign in to Claude now? [y/N] " a
if [[ $a == [yY]* ]]; then
  echo "Open the link it shows, approve, and paste the code back. Then copy the long token it prints."
  dc exec worker claude setup-token || true
  t=$(ask "Paste the token here (hidden): ")
  if [ -n "$t" ]; then
    save CLAUDE_CODE_OAUTH_TOKEN "$t"; dc up -d --no-build worker
    if dc exec -T worker claude -p "Reply with the word ready" < /dev/null > /dev/null; then confirm claude-code "setup-token, live reply" && echo "Claude works." || echo "Claude answered, but the studio did not record it. Run this again."
    else echo "Claude did not answer. Run this again to try once more."; fi
  fi
fi

echo; echo "2 of 5  ChatGPT, for pictures"
read -rp "Sign in to ChatGPT now? [y/N] " a
if [[ $a == [yY]* ]]; then
  if dc exec worker codex login --device-auth && dc exec -T worker codex login status; then confirm codex-image "codex login" && echo "ChatGPT is signed in." || echo "Signed in, but the studio did not record it. Run this again."
  else echo "ChatGPT is not signed in yet. Run this again to try once more."; fi
fi

echo; echo "3 of 5  Gemini, the backup for pictures"
read -rp "Sign in to Gemini now? [y/N] " a
if [[ $a == [yY]* ]]; then
  # Extra paid credits stay off, and it may only write in the studio's work folder.
  dc exec -T worker sh -c 'f=$HOME/.gemini/antigravity-cli/settings.json; mkdir -p "$(dirname "$f")"; [ -f "$f" ] || printf %s "{\"useG1Credits\":false,\"permissions\":{\"allow\":[\"write_file(/data/work)\"]}}" > "$f"'
  echo "Open the link it shows, sign in with Google, paste the code back, then leave with /quit."
  if dc exec worker agy && dc exec -T worker agy --print-timeout 2m -p "Reply with the word ready" < /dev/null > /dev/null; then confirm gemini-image "agy sign-in, live reply" && echo "Gemini is signed in." || echo "Signed in, but the studio did not record it. Run this again."
  else echo "Gemini is not signed in yet. ChatGPT works without it."; fi
fi

echo; echo "4 of 5  GoHighLevel, for posting"
g=$(ask "Private integration token (hidden, Enter to skip): ")
if [ -n "$g" ]; then
  l=$(ask "Location ID: ")
  if [ -n "$l" ]; then
    save GHL_TOKEN "$g"; save GHL_LOCATION_ID "$l"; dc up -d --no-build --wait gateway
    dc exec -T gateway node -e "fetch('http://127.0.0.1:8787/api/accounts/sync',{method:'POST',headers:{authorization:'Bearer '+process.env.TRI_OWNER_TOKEN}}).then(async r=>{console.log(r.ok?'GoHighLevel answered. Social accounts found: '+(JSON.stringify(await r.json()).match(/\"platform\"/g)||[]).length:'GoHighLevel refused: '+await r.text())})"
  else echo "Skipped: both the token and the location are needed."; fi
fi

echo; echo "5 of 5  LTX, for real motion in reels. This one costs money."
echo "It is used only when a request says \"with LTX\", at about \$0.78 for each clip of up to 6 seconds."
k=$(ask "LTX API key (hidden, Enter to skip): ")
if [ -n "$k" ]; then
  read -rp "Most it may spend in one month, in whole dollars (0 keeps it off): " m
  if [[ $m =~ ^[0-9]{1,4}$ ]]; then save LTX_API_KEY "$k"; save LTX_MONTHLY_USD "$m"; dc up -d --no-build worker; echo "Saved. LTX stops at \$$m a month."
  else echo "Skipped: the limit must be a whole number."; fi
fi

echo; read -rp "Show your studio key, to sign in to the page? [y/N] " a
if [[ $a == [yY]* ]]; then echo "Keep it in a password manager and never paste it in a chat:"; sed -n 's/^TRI_OWNER_TOKEN=//p' .env; fi
