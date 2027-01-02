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
yes "AI Manager" dc exec -T gateway test -f src/budget.ts
yes "LTX key saved" set_ LTX_API_KEY
yes "Gemini key saved" set_ GEMINI_API_KEY
yes "RelayModels key saved" set_ RELAY_API_KEY
yes "Neokens key saved" set_ NEOKENS_API_KEY
dc exec -T gateway node --disable-warning=ExperimentalWarning -e '
const { DatabaseSync } = require("node:sqlite"), d = new DatabaseSync("/data/trinity.db", { readOnly: true })
const say = (a, b) => console.log(a.padEnd(26), b), q = (s) => { try { return d.prepare(s).all() } catch { return [] } }
say("Claude skills loaded", q("select count(*) n from skills where kind=\u0027technique\u0027")[0]?.n ?? 0)
const set = (id) => JSON.parse(q("select value from studio_settings where id=\u0027" + id + "\u0027")[0]?.value ?? "{}"), on = set("ai_connected"), off = set("ai_manager").on ?? {}, models = set("ai_models")
// The paid services are run by the AI Manager, so its own state is shown and not the label they started with.
const paid = { "ltx-video": "LTX video", "gemini-api": "Gemini pictures", relaymodels: "RelayModels", neokens: "Neokens" }
for (const p of q("select provider,status from provider_connections order by provider")) if (!paid[p.provider]) say("Connection " + p.provider, ["openai-api", "generative-video"].includes(p.provider) && p.status === "BLOCKED" ? "LOCKED ON PURPOSE" : p.status)
for (const [p, name] of Object.entries(paid)) say(name, !on[p] ? "NOT READY (no key or no prices)" : off[p] === false ? "SWITCHED OFF" : "READY" + (models[p]?.length ? ", " + models[p].length + " models" : ""))
const w = JSON.parse(q("select value from studio_settings where id=\u0027research\u0027")[0]?.value ?? "{}"); say("Accounts to watch", (w.accounts ?? []).length)
say("Paid AI this month", "$" + (q("select coalesce(sum(coalesce(cost_usd,reserved_usd)),0) n from paid_calls where month=\u0027" + new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 7) + "\u0027")[0]?.n ?? 0).toFixed(2)); say("Jobs", q("select status,count(*) n from production_jobs group by status").map((x) => x.n + " " + x.status).join(", ") || "none yet")
' || echo "The studio records could not be read."
}
main
