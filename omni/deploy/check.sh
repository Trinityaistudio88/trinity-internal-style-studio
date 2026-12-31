#!/usr/bin/env bash
# Says what is installed and connected in the studio. Changes nothing and never shows a key, so the result is safe to share.
main() {
set -uo pipefail
cd "${STUDIO:-/opt/trinity-omni}/deploy" 2>/dev/null || { echo "The studio is not installed on this server."; exit 1; }
[ -f .env ] || { echo "deploy/.env is missing."; exit 1; }
files=(-f docker-compose.yml); if grep -Eq '^N8N_NETWORK=.+' .env; then files+=(-f docker-compose.n8n.yml); fi
dc() { docker compose --env-file .env "${files[@]}" "$@" < /dev/null 2>/dev/null; }
say() { printf '%-26s %s\n' "$1" "$2"; }
yes() { if "${@:2}" > /dev/null 2>&1; then say "$1" YES; else say "$1" NO; fi; }
set_() { grep -Eq "^$1=.+" .env; }
echo "STUDIO CHECK"
yes "Studio running" dc exec -T gateway node -e "fetch('http://127.0.0.1:8787/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
yes "Worker running" dc exec -T worker true
# Looks inside the running program, not only at the files on the server.
yes "Picture checker" dc exec -T worker test -f src/photo.ts
yes "Skills and research" dc exec -T gateway test -f src/research.ts
yes "Automatic posting code" dc exec -T gateway test -f src/sender.ts
yes "Claude answers" dc exec -T worker timeout 90 claude -p "Reply with the word ready"
yes "ChatGPT signed in" dc exec -T worker codex login status
yes "GoHighLevel key saved" set_ GHL_TOKEN
yes "Instagram key saved" set_ META_TOKEN
dc exec -T gateway node --disable-warning=ExperimentalWarning -e '
const { DatabaseSync } = require("node:sqlite"), d = new DatabaseSync("/data/trinity.db", { readOnly: true })
const say = (a, b) => console.log(a.padEnd(26), b), q = (s) => { try { return d.prepare(s).all() } catch { return [] } }
say("Claude skills loaded", q("select count(*) n from skills where kind=\u0027technique\u0027")[0]?.n ?? 0)
for (const p of q("select provider,status from provider_connections order by provider")) say("Connection " + p.provider, p.status)
const w = JSON.parse(q("select value from studio_settings where id=\u0027research\u0027")[0]?.value ?? "{}"); say("Accounts to watch", (w.accounts ?? []).length)
say("Jobs", q("select status,count(*) n from production_jobs group by status").map((x) => x.n + " " + x.status).join(", ") || "none yet")
' || echo "The studio records could not be read."
}
main
